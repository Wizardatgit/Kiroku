import { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ENTRY_STATUSES,
  type EntryStatus,
  type TrackerEntry,
} from '@kiroku/shared';
import { MediaPoster } from '../../src/components/MediaPoster';
import { useKiroku } from '../../src/store';
import { FONT_SERIF, MIN_TOUCH_TARGET, useTheme } from '../../src/theme';
import {
  formatMediaTypeLabel,
  formatProgressText,
  getTitleHref,
} from '../../src/utils/format';

type StatusFilter = 'all' | EntryStatus;

export default function LibraryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, statusMeta } = useTheme();
  const { entries, incrementEntry, openQuickTrack } = useKiroku();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: 0,
      watching: 0,
      completed: 0,
      plan: 0,
      paused: 0,
      dropped: 0,
    };
    for (const entry of entries) {
      counts.all += 1;
      counts[entry.status] += 1;
    }
    return counts;
  }, [entries]);

  const filteredEntries = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (statusFilter !== 'all' && entry.status !== statusFilter) return false;
      if (needle) {
        const title = entry.media?.title.toLowerCase() ?? '';
        if (!title.includes(needle)) return false;
      }
      return true;
    });
  }, [entries, statusFilter, query]);

  const renderRow = ({ item }: { item: TrackerEntry }) => {
    const media = item.media;
    if (!media) return null;

    const meta = statusMeta[item.status];
    const ratio =
      media.totalUnits && media.totalUnits > 0
        ? Math.min(1, item.progress / media.totalUnits)
        : item.status === 'completed'
          ? 1
          : 0.25;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${media.title}`}
        onPress={() => router.push(getTitleHref(media))}
        style={[
          styles.rowCard,
          { backgroundColor: colors.surface, borderColor: colors.hairline },
        ]}
      >
        <MediaPoster uri={media.posterUrl} title={media.title} width={56} height={84} borderRadius={8} />

        <View style={styles.rowBody}>
          <Text numberOfLines={2} style={[styles.rowTitle, { color: colors.textPrimary }]}>
            {media.title}
          </Text>

          <View style={styles.rowBadges}>
            <Text style={[styles.statusBadge, { color: meta.color }]}>
              {meta.glyph} {meta.label}
            </Text>
            <Text style={[styles.rowMeta, { color: colors.textSecondary }]}>
              · {formatMediaTypeLabel(media.mediaType)}
              {item.score != null ? ` · ★ ${item.score}` : ''}
            </Text>
          </View>

          <View style={styles.progressRow}>
            <View style={[styles.progressTrack, { backgroundColor: colors.subtle }]}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${Math.round(ratio * 100)}%`, backgroundColor: colors.accent },
                ]}
              />
            </View>
            <Text style={[styles.progressCount, { color: colors.textSecondary }]}>
              {formatProgressText(item.progress, media.totalUnits)}
            </Text>
          </View>
        </View>

        <View style={styles.rowActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Quick track ${media.title}`}
            onPress={(e) => {
              e.stopPropagation();
              void Haptics.selectionAsync();
              openQuickTrack(media);
            }}
            style={[
              styles.tuneBtn,
              { backgroundColor: colors.subtle, borderColor: colors.hairline },
            ]}
          >
            <Ionicons name="options-outline" size={18} color={colors.textPrimary} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Plus one for ${media.title}`}
            onPress={(e) => {
              e.stopPropagation();
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              void incrementEntry(media, 1);
            }}
            style={[styles.plusBtn, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.plusBtnText, { color: colors.accentTextOnFill }]}>+1</Text>
          </Pressable>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Text style={[styles.pageTitle, { color: colors.textPrimary }]}>Library</Text>
        <Text style={[styles.totalBadge, { color: colors.textSecondary }]}>
          {filteredEntries.length} titles
        </Text>
      </View>

      {/* Status tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterStrip}
        style={styles.stripContainer}
      >
        {(['all', ...ENTRY_STATUSES] as StatusFilter[]).map((statusKey) => {
          const selected = statusFilter === statusKey;
          const label = statusKey === 'all' ? 'All' : statusMeta[statusKey].label;
          const glyph = statusKey === 'all' ? '' : `${statusMeta[statusKey].glyph} `;
          return (
            <Pressable
              key={statusKey}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => {
                void Haptics.selectionAsync();
                setStatusFilter(statusKey);
              }}
              style={[
                styles.pill,
                {
                  backgroundColor: selected ? colors.subtle : colors.canvas,
                  borderColor: selected ? colors.accentSoft : colors.hairline,
                },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  { color: selected ? colors.textPrimary : colors.textSecondary },
                ]}
              >
                {glyph}
                {label} ({statusCounts[statusKey]})
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Inline filter */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.surface, borderColor: colors.hairline },
        ]}
      >
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Filter your library..."
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.textPrimary }]}
        />
        {query.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear filter"
            onPress={() => setQuery('')}
            style={styles.clearBtn}
          >
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={filteredEntries}
        keyExtractor={(item) => item.id}
        renderItem={renderRow}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 8,
          paddingBottom: insets.bottom + 104,
          gap: 10,
        }}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={[styles.emptyCard, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No matching titles</Text>
            <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
              Switch filters or use Search to add new anime.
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
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  pageTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 30,
    fontWeight: '700',
  },
  totalBadge: {
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  stripContainer: {
    flexGrow: 0,
    marginBottom: 8,
  },
  filterStrip: {
    paddingHorizontal: 16,
    gap: 8,
  },
  pill: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillText: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  searchBox: {
    marginHorizontal: 16,
    marginBottom: 8,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    paddingVertical: 8,
  },
  clearBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowBody: {
    flex: 1,
    gap: 6,
  },
  rowTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 21,
  },
  rowBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  statusBadge: {
    fontSize: 12,
    fontWeight: '700',
  },
  rowMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressCount: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  rowActions: {
    flexDirection: 'row',
    gap: 6,
  },
  tuneBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusBtnText: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    padding: 20,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
    marginTop: 12,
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
