import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MediaItem } from '@kiroku/shared';
import { MediaPoster } from '../../src/components/MediaPoster';
import { useKiroku } from '../../src/store';
import { FONT_SERIF, MIN_TOUCH_TARGET, useTheme } from '../../src/theme';
import { formatCountdown, formatProgressText, getTitleHref } from '../../src/utils/format';

export default function DiscoverScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, statusMeta } = useTheme();
  const {
    entries,
    entryByMediaId,
    trending,
    seasonal,
    airingSchedule,
    loadingFeed,
    feedError,
    refreshFeed,
    incrementEntry,
    openQuickTrack,
  } = useKiroku();

  const [refreshing, setRefreshing] = useState(false);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshFeed();
    } finally {
      setRefreshing(false);
    }
  }, [refreshFeed]);

  const heroMedia: MediaItem | null = useMemo(() => {
    const withBanner = trending.find((m) => m.backdropUrl || m.posterUrl);
    return withBanner ?? entries[0]?.media ?? null;
  }, [trending, entries]);

  const continueWatching = useMemo(
    () => entries.filter((e) => e.status === 'watching' && e.media),
    [entries],
  );

  const heroEntry = heroMedia ? entryByMediaId.get(heroMedia.id) : undefined;

  const handleQuickPlusOne = (media: MediaItem) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    void incrementEntry(media, 1);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 104 }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.accentSoft}
        />
      }
      showsVerticalScrollIndicator={false}
    >
      {/* Edge-to-edge Cinema Hero */}
      {heroMedia ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open ${heroMedia.title}`}
          onPress={() => router.push(getTitleHref(heroMedia))}
          style={[styles.hero, { height: 390 + insets.top, backgroundColor: colors.surface }]}
        >
          {heroMedia.backdropUrl || heroMedia.posterUrl ? (
            <Image
              source={{ uri: heroMedia.backdropUrl ?? heroMedia.posterUrl ?? undefined }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={220}
            />
          ) : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.heroScrim }]} />

          <View style={[styles.heroTopBar, { paddingTop: insets.top + 10 }]}>
            <View style={[styles.brandPill, { backgroundColor: 'rgba(10, 11, 14, 0.56)' }]}>
              <Text style={styles.brandText}>KIROKU</Text>
            </View>
            {heroMedia.externalScore != null ? (
              <View style={[styles.brandPill, { backgroundColor: 'rgba(10, 11, 14, 0.56)' }]}>
                <Ionicons name="star" size={12} color="#FBBF24" />
                <Text style={styles.heroScoreText}>{heroMedia.externalScore.toFixed(1)}</Text>
              </View>
            ) : null}
          </View>

          <View style={styles.heroBottom}>
            <Text style={styles.heroEyebrow}>
              {heroMedia.genres.slice(0, 3).join(' · ') || 'Featured'}
              {heroMedia.releaseYear ? ` · ${heroMedia.releaseYear}` : ''}
            </Text>
            <Text numberOfLines={2} style={styles.heroTitle}>
              {heroMedia.title}
            </Text>
            {heroMedia.synopsis ? (
              <Text numberOfLines={2} style={styles.heroSynopsis}>
                {heroMedia.synopsis}
              </Text>
            ) : null}

            <View style={styles.heroActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Increment ${heroMedia.title} progress`}
                onPress={(e) => {
                  e.stopPropagation();
                  handleQuickPlusOne(heroMedia);
                }}
                style={[styles.heroPrimaryBtn, { backgroundColor: colors.accent }]}
              >
                <Ionicons name="add" size={20} color="#FFFFFF" />
                <Text style={styles.heroPrimaryText}>
                  {heroEntry
                    ? `+1 (${formatProgressText(heroEntry.progress, heroMedia.totalUnits)})`
                    : 'Start Watching'}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Quick track ${heroMedia.title}`}
                onPress={(e) => {
                  e.stopPropagation();
                  void Haptics.selectionAsync();
                  openQuickTrack(heroMedia);
                }}
                style={[styles.heroSecondaryBtn, { backgroundColor: 'rgba(255,255,255,0.16)' }]}
              >
                <Ionicons name="options-outline" size={18} color="#FFFFFF" />
                <Text style={styles.heroSecondaryText}>Track</Text>
              </Pressable>
            </View>
          </View>
        </Pressable>
      ) : null}

      {feedError ? (
        <View
          style={[
            styles.bannerBox,
            { backgroundColor: colors.surface, borderColor: colors.hairline },
          ]}
        >
          <Text style={[styles.bannerText, { color: colors.textSecondary }]}>{feedError}</Text>
        </View>
      ) : null}

      {/* Continue Watching */}
      {continueWatching.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Continue Watching
            </Text>
            <Text style={[styles.sectionMeta, { color: colors.textSecondary }]}>
              {continueWatching.length} active
            </Text>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {continueWatching.map((entry) => {
              const media = entry.media;
              if (!media) return null;
              const ratio =
                media.totalUnits && media.totalUnits > 0
                  ? Math.min(1, entry.progress / media.totalUnits)
                  : 0.35;

              return (
                <Pressable
                  key={entry.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${media.title}`}
                  onPress={() => router.push(getTitleHref(media))}
                  onLongPress={() => {
                    void Haptics.selectionAsync();
                    openQuickTrack(media);
                  }}
                  style={[
                    styles.continueCard,
                    { backgroundColor: colors.surface, borderColor: colors.hairline },
                  ]}
                >
                  <MediaPoster
                    uri={media.posterUrl}
                    title={media.title}
                    width={64}
                    height={96}
                    borderRadius={8}
                  />
                  <View style={styles.continueBody}>
                    <Text numberOfLines={2} style={[styles.cardTitle, { color: colors.textPrimary }]}>
                      {media.title}
                    </Text>
                    <Text style={[styles.cardStatus, { color: statusMeta[entry.status].color }]}>
                      {statusMeta[entry.status].glyph} {formatProgressText(entry.progress, media.totalUnits)} ep
                    </Text>
                    <View style={[styles.progressTrack, { backgroundColor: colors.subtle }]}>
                      <View
                        style={[
                          styles.progressFill,
                          { width: `${Math.round(ratio * 100)}%`, backgroundColor: colors.accent },
                        ]}
                      />
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Plus one episode for ${media.title}`}
                    onPress={(e) => {
                      e.stopPropagation();
                      handleQuickPlusOne(media);
                    }}
                    style={[styles.plusOneButton, { backgroundColor: colors.accent }]}
                  >
                    <Text style={[styles.plusOneText, { color: colors.accentTextOnFill }]}>+1</Text>
                  </Pressable>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      {/* Airing Countdowns */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Airing Countdowns
          </Text>
          {loadingFeed && airingSchedule.length === 0 ? (
            <ActivityIndicator size="small" color={colors.accentSoft} />
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/(tabs)/schedule')}
              style={styles.seeAllBtn}
            >
              <Text style={[styles.seeAllText, { color: colors.accentSoft }]}>Schedule</Text>
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalList}
        >
          {airingSchedule.slice(0, 12).map((slot) => (
            <Pressable
              key={`${slot.mediaId}-${slot.episode}`}
              accessibilityRole="button"
              accessibilityLabel={`${slot.title} episode ${slot.episode}`}
              onPress={() => router.push(getTitleHref(slot.mediaId))}
              style={[
                styles.airingCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
              ]}
            >
              <View style={styles.airingTop}>
                <View style={[styles.epBadge, { backgroundColor: colors.subtle }]}>
                  <Text style={[styles.epBadgeText, { color: colors.textPrimary }]}>
                    EP {slot.episode}
                  </Text>
                </View>
                <Text style={[styles.countdownText, { color: colors.accentSoft }]}>
                  {formatCountdown(slot.timeUntilSeconds)}
                </Text>
              </View>
              <Text numberOfLines={2} style={[styles.airingTitle, { color: colors.textPrimary }]}>
                {slot.title}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Trending 2:3 Posters */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Trending Anime</Text>
          <Text style={[styles.sectionMeta, { color: colors.textSecondary }]}>AniList Live</Text>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.horizontalList}
        >
          {trending.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.title}`}
              onPress={() => router.push(getTitleHref(item))}
              style={styles.posterCard}
            >
              <MediaPoster
                uri={item.posterUrl}
                title={item.title}
                width={120}
                height={180}
                borderRadius={12}
              />
              <Text numberOfLines={2} style={[styles.posterTitle, { color: colors.textPrimary }]}>
                {item.title}
              </Text>
              <Text style={[styles.posterMeta, { color: colors.textSecondary }]}>
                {item.releaseYear ?? '—'}
                {item.externalScore != null ? ` · ★ ${item.externalScore.toFixed(1)}` : ''}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Seasonal 2:3 Posters */}
      {seasonal.length > 0 ? (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>This Season</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {seasonal.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.title}`}
                onPress={() => router.push(getTitleHref(item))}
                style={styles.posterCard}
              >
                <MediaPoster
                  uri={item.posterUrl}
                  title={item.title}
                  width={120}
                  height={180}
                  borderRadius={12}
                />
                <Text numberOfLines={2} style={[styles.posterTitle, { color: colors.textPrimary }]}>
                  {item.title}
                </Text>
                <Text style={[styles.posterMeta, { color: colors.textSecondary }]}>
                  {item.totalUnits ? `${item.totalUnits} ep` : 'Airing'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  hero: {
    width: '100%',
    justifyContent: 'space-between',
  },
  heroTopBar: {
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  brandText: {
    color: '#F3F4F6',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  heroScoreText: {
    color: '#F3F4F6',
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  heroBottom: {
    paddingHorizontal: 18,
    paddingBottom: 20,
    gap: 8,
  },
  heroEyebrow: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '600',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_SERIF,
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '700',
  },
  heroSynopsis: {
    color: '#E5E7EB',
    fontSize: 17,
    lineHeight: 22,
  },
  heroActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  heroPrimaryBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 18,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  heroSecondaryBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 16,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroSecondaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  bannerBox: {
    marginHorizontal: 16,
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bannerText: {
    fontSize: 14,
  },
  section: {
    marginTop: 24,
    gap: 12,
  },
  sectionHeader: {
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 22,
    fontWeight: '700',
  },
  sectionMeta: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  seeAllBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  seeAllText: {
    fontSize: 14,
    fontWeight: '600',
  },
  horizontalList: {
    paddingHorizontal: 16,
    gap: 12,
  },
  continueCard: {
    width: 268,
    padding: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  continueBody: {
    flex: 1,
    gap: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  cardStatus: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  plusOneButton: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusOneText: {
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  airingCard: {
    width: 172,
    padding: 12,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  airingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  epBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  epBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  countdownText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  airingTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  posterCard: {
    width: 120,
    gap: 6,
  },
  posterTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 18,
  },
  posterMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
