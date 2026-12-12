import { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AiringItem } from '@kiroku/shared';
import { MediaPoster } from '../../src/components/MediaPoster';
import { useKiroku } from '../../src/store';
import { FONT_SERIF, MIN_TOUCH_TARGET, useTheme } from '../../src/theme';
import {
  formatAiringTime,
  formatCountdown,
  formatDayHeading,
  formatDayKey,
  getTitleHref,
} from '../../src/utils/format';

interface ScheduleSection {
  title: string;
  data: AiringItem[];
}

export default function ScheduleScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, statusMeta } = useTheme();
  const { airingSchedule, entryByMediaId, refreshFeed } = useKiroku();

  const [onlyWatching, setOnlyWatching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshFeed();
    } finally {
      setRefreshing(false);
    }
  }, [refreshFeed]);

  const sections: ScheduleSection[] = useMemo(() => {
    const filtered = onlyWatching
      ? airingSchedule.filter((item) => {
          const entry = entryByMediaId.get(item.mediaId);
          return entry?.status === 'watching' || entry?.status === 'plan';
        })
      : airingSchedule;

    const grouped = new Map<string, ScheduleSection>();
    const now = new Date();
    for (const slot of filtered) {
      const key = formatDayKey(slot.airingAt);
      const existing = grouped.get(key);
      if (existing) {
        existing.data.push(slot);
      } else {
        grouped.set(key, {
          title: formatDayHeading(slot.airingAt, now),
          data: [slot],
        });
      }
    }
    return Array.from(grouped.values());
  }, [airingSchedule, entryByMediaId, onlyWatching]);

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Text style={[styles.pageTitle, { color: colors.textPrimary }]}>Schedule</Text>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: onlyWatching }}
          onPress={() => {
            void Haptics.selectionAsync();
            setOnlyWatching((v) => !v);
          }}
          style={[
            styles.togglePill,
            {
              backgroundColor: onlyWatching ? colors.accent : colors.surface,
              borderColor: onlyWatching ? colors.accent : colors.hairline,
            },
          ]}
        >
          <Text
            style={[
              styles.toggleText,
              { color: onlyWatching ? colors.accentTextOnFill : colors.textPrimary },
            ]}
          >
            {onlyWatching ? 'My Watching' : 'All Airing'}
          </Text>
        </Pressable>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={(item, idx) => `${item.mediaId}-${item.episode}-${idx}`}
        stickySectionHeadersEnabled={false}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accentSoft}
          />
        }
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 104,
          gap: 10,
        }}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              {section.title}
            </Text>
            <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>
              {section.data.length} episodes
            </Text>
          </View>
        )}
        renderItem={({ item }) => {
          const tracked = entryByMediaId.get(item.mediaId);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${item.title} episode ${item.episode}`}
              onPress={() => router.push(getTitleHref(item.mediaId))}
              style={[
                styles.rowCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
              ]}
            >
              <View style={styles.timeColumn}>
                <Text style={[styles.airTime, { color: colors.textPrimary }]}>
                  {formatAiringTime(item.airingAt)}
                </Text>
                <Text style={[styles.countdown, { color: colors.accentSoft }]}>
                  {formatCountdown(item.timeUntilSeconds)}
                </Text>
              </View>

              <MediaPoster
                uri={item.posterUrl}
                title={item.title}
                width={46}
                height={69}
                borderRadius={8}
              />

              <View style={styles.rowBody}>
                <Text numberOfLines={2} style={[styles.rowTitle, { color: colors.textPrimary }]}>
                  {item.title}
                </Text>
                <View style={styles.metaLine}>
                  <Text style={[styles.episodeText, { color: colors.textSecondary }]}>
                    Episode {item.episode}
                    {item.totalUnits ? ` of ${item.totalUnits}` : ''}
                  </Text>
                  {tracked ? (
                    <Text
                      style={[
                        styles.trackedBadge,
                        { color: statusMeta[tracked.status].color },
                      ]}
                    >
                      · {statusMeta[tracked.status].glyph} {statusMeta[tracked.status].label}
                    </Text>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
            ]}
          >
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              {onlyWatching ? 'No tracked shows airing this week' : 'Loading weekly schedule'}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
              {onlyWatching
                ? 'Switch to All Airing to browse upcoming anime releases.'
                : 'Pull to refresh to fetch the latest AniList airing countdowns.'}
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 30,
    fontWeight: '700',
  },
  togglePill: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  toggleText: {
    fontSize: 14,
    fontWeight: '600',
  },
  sectionHeader: {
    paddingTop: 14,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 20,
    fontWeight: '700',
  },
  sectionCount: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  rowCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  timeColumn: {
    width: 68,
    gap: 3,
  },
  airTime: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  countdown: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowBody: {
    flex: 1,
    gap: 4,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  metaLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  episodeText: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  trackedBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    marginTop: 16,
    padding: 20,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 21,
  },
});
