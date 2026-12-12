import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EpisodeItem, MediaItem, MediaSource, SeasonInfo } from '@kiroku/shared';
import { MediaPoster } from '../../../src/components/MediaPoster';
import { useKiroku } from '../../../src/store';
import { FONT_SERIF, MIN_TOUCH_TARGET, useTheme } from '../../../src/theme';
import { formatMediaTypeLabel, formatProgressText, getTitleHref } from '../../../src/utils/format';

export default function TitleDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, colors, statusMeta, useGlass } = useTheme();
  const params = useLocalSearchParams<{
    source: string;
    id: string;
  }>();

  const source: MediaSource = 'anilist';
  const id = String(params.id ?? '');

  const {
    collections,
    entryByMediaId,
    fetchDetailBundle,
    fetchSeasonEpisodes,
    incrementEntry,
    saveEntry,
    markSeason,
    toggleFavorite,
    toggleCollectionItem,
    openQuickTrack,
  } = useKiroku();

  const [loading, setLoading] = useState(true);
  const [media, setMedia] = useState<MediaItem | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [recommendations, setRecommendations] = useState<MediaItem[]>([]);
  const [seasons, setSeasons] = useState<SeasonInfo[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [loadingSeason, setLoadingSeason] = useState(false);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [epDescending, setEpDescending] = useState(false);
  const [togglingCollectionId, setTogglingCollectionId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchDetailBundle(source, id)
      .then((bundle) => {
        if (!active) return;
        if (bundle) {
          setMedia(bundle.media);
          setEpisodes(bundle.episodes);
          setRecommendations(bundle.recommendations);
          setSeasons(bundle.seasons);
          const firstRegular =
            bundle.seasons.find((s) => s.seasonNumber > 0) ?? bundle.seasons[0];
          setSelectedSeason(firstRegular?.seasonNumber ?? 1);
        } else {
          setMedia(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchDetailBundle, id, source]);

  const handleSelectSeason = useCallback(
    async (seasonNumber: number) => {
      if (!media || seasonNumber === selectedSeason) return;
      void Haptics.selectionAsync();
      setSelectedSeason(seasonNumber);
      setLoadingSeason(true);
      try {
        const nextEpisodes = await fetchSeasonEpisodes(media);
        setEpisodes(nextEpisodes);
      } finally {
        setLoadingSeason(false);
      }
    },
    [fetchSeasonEpisodes, media, selectedSeason],
  );

  const entry = media ? entryByMediaId.get(media.id) : undefined;
  const currentProgress = entry?.progress ?? 0;

  const priorSeasonEpisodesOffset = useMemo(() => {
    if (selectedSeason <= 1) return 0;
    return seasons
      .filter((s) => s.seasonNumber > 0 && s.seasonNumber < selectedSeason)
      .reduce((sum, s) => sum + Math.max(0, s.episodeCount), 0);
  }, [seasons, selectedSeason]);

  const sortedEpisodes = useMemo(() => {
    const list = [...episodes];
    list.sort((a, b) =>
      epDescending ? b.episodeNumber - a.episodeNumber : a.episodeNumber - b.episodeNumber,
    );
    return list;
  }, [episodes, epDescending]);

  const handleToggleEpisode = async (ep: EpisodeItem) => {
    if (!media) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const cumulativeNum =
      selectedSeason === 0 ? ep.episodeNumber : priorSeasonEpisodesOffset + ep.episodeNumber;
    const isWatched = currentProgress >= cumulativeNum;
    const nextProgress = isWatched ? Math.max(0, cumulativeNum - 1) : cumulativeNum;
    const totalUnits = media.totalUnits ?? null;
    const nextStatus =
      totalUnits != null && totalUnits > 0 && nextProgress >= totalUnits
        ? 'completed'
        : 'watching';

    await saveEntry({
      media,
      status: nextStatus,
      progress: nextProgress,
      score: entry?.score ?? null,
      isFavorite: entry?.isFavorite ?? false,
      notes: entry?.notes ?? null,
    });
  };

  const renderFloatingPill = (
    onPress: () => void,
    iconName: 'chevron-back' | 'heart' | 'heart-outline',
    accessibilityLabel: string,
    iconColor: string,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[
        styles.floatingPill,
        {
          borderColor: colors.hairline,
          backgroundColor: useGlass ? 'transparent' : colors.glassFallback,
        },
      ]}
    >
      {useGlass ? (
        <BlurView
          intensity={isDark ? 65 : 80}
          tint={isDark ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {useGlass ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.glassOverlay }]}
        />
      ) : null}
      <Ionicons name={iconName} size={22} color={iconColor} />
    </Pressable>
  );

  if (loading) {
    return (
      <View style={[styles.centerState, { backgroundColor: colors.canvas }]}>
        <ActivityIndicator size="large" color={colors.accentSoft} />
      </View>
    );
  }

  if (!media) {
    return (
      <View
        style={[
          styles.centerState,
          { backgroundColor: colors.canvas, paddingTop: insets.top + 16, paddingHorizontal: 20 },
        ]}
      >
        <Text style={[styles.errorTitle, { color: colors.textPrimary }]}>Title Unavailable</Text>
        <Text style={[styles.errorBody, { color: colors.textSecondary }]}>
          We could not load details for this title right now.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={[styles.backFallbackBtn, { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.backFallbackText, { color: colors.accentTextOnFill }]}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const activeStatus = entry?.status ?? null;
  const activeStatusMeta = activeStatus ? statusMeta[activeStatus] : null;

  const handleToggleCollection = async (collectionId: string) => {
    if (!media || togglingCollectionId) return;
    void Haptics.selectionAsync();
    setTogglingCollectionId(collectionId);
    try {
      let targetEntryId = entry?.id;
      if (!targetEntryId) {
        const created = await saveEntry({
          media,
          status: 'plan',
          progress: 0,
          score: null,
          isFavorite: false,
          notes: null,
        });
        targetEntryId = created.id;
      }
      await toggleCollectionItem(collectionId, targetEntryId);
    } finally {
      setTogglingCollectionId(null);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
      >
        {/* Full-bleed Hero */}
        <View style={[styles.hero, { height: 320 + insets.top, backgroundColor: colors.surface }]}>
          {media.backdropUrl || media.posterUrl ? (
            <Image
              source={{ uri: media.backdropUrl ?? media.posterUrl ?? undefined }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={220}
            />
          ) : null}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.heroScrim }]} />

          <View style={styles.heroOverlay}>
            <MediaPoster
              uri={media.posterUrl}
              title={media.title}
              width={92}
              height={138}
              borderRadius={10}
            />
            <View style={styles.heroTextCol}>
              <Text style={styles.heroEyebrow}>
                {formatMediaTypeLabel(media.mediaType)}
                {media.releaseYear ? ` · ${media.releaseYear}` : ''}
                {media.studiosOrNetworks?.[0] ? ` · ${media.studiosOrNetworks[0]}` : ''}
              </Text>
              <Text numberOfLines={3} style={styles.heroTitle}>
                {media.title}
              </Text>
              <Text style={styles.heroStats}>
                {media.totalUnits ? `${media.totalUnits} Episodes` : 'Ongoing'}
                {media.runtimeMins ? ` · ${media.runtimeMins}m` : ''}
                {media.externalScore != null ? ` · ★ ${media.externalScore.toFixed(1)}` : ''}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.contentPad}>
          {/* Primary +1 CTA & Status/Favorite Pills */}
          <View style={styles.ctaRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Plus one episode"
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                void incrementEntry(media, 1);
              }}
              style={[styles.primaryCta, { backgroundColor: colors.accent }]}
            >
              <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.primaryCtaText}>
                {`+1 Episode (${formatProgressText(currentProgress, media.totalUnits)})`}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Change tracking status and score"
              onPress={() => {
                void Haptics.selectionAsync();
                openQuickTrack(media);
              }}
              style={[
                styles.statusPillBtn,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  { color: activeStatusMeta ? activeStatusMeta.color : colors.textPrimary },
                ]}
              >
                {activeStatusMeta ? `${activeStatusMeta.glyph} ${activeStatusMeta.label}` : 'Track'}
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={entry?.isFavorite ? 'Remove favorite' : 'Favorite title'}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                void toggleFavorite(media);
              }}
              style={[
                styles.favPillBtn,
                {
                  backgroundColor: colors.surface,
                  borderColor: entry?.isFavorite ? colors.danger : colors.hairline,
                },
              ]}
            >
              <Ionicons
                name={entry?.isFavorite ? 'heart' : 'heart-outline'}
                size={20}
                color={entry?.isFavorite ? colors.danger : colors.textPrimary}
              />
            </Pressable>
          </View>

          {/* Collections Toggle Row */}
          <View style={styles.collectionsStripSection}>
            <Text style={[styles.collectionsStripLabel, { color: colors.textSecondary }]}>
              Collections
            </Text>
            {collections.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.collectionsRow}
              >
                {collections.map((col) => {
                  const included = Boolean(
                    entry && (col.items ?? []).some((item) => item.entryId === entry.id),
                  );
                  const busy = togglingCollectionId === col.id;
                  return (
                    <Pressable
                      key={col.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${included ? 'Remove from' : 'Add to'} ${col.title}`}
                      accessibilityState={{ selected: included }}
                      disabled={Boolean(togglingCollectionId)}
                      onPress={() => void handleToggleCollection(col.id)}
                      style={[
                        styles.collectionChip,
                        {
                          backgroundColor: included ? colors.accent : colors.surface,
                          borderColor: included ? colors.accent : colors.hairline,
                          opacity: busy ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Ionicons
                        name={included ? 'checkmark-circle' : 'add-circle-outline'}
                        size={16}
                        color={included ? colors.accentTextOnFill : colors.accentSoft}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.collectionChipText,
                          { color: included ? colors.accentTextOnFill : colors.textPrimary },
                        ]}
                      >
                        {col.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <Text style={[styles.collectionsEmptyHint, { color: colors.textMuted }]}>
                No collections yet. Create shelves on the Profile tab.
              </Text>
            )}
          </View>

          {/* Genres */}
          {media.genres.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.genreRow}
            >
              {media.genres.map((genre) => (
                <View
                  key={genre}
                  style={[
                    styles.genreBadge,
                    { backgroundColor: colors.surface, borderColor: colors.hairline },
                  ]}
                >
                  <Text style={[styles.genreText, { color: colors.textSecondary }]}>{genre}</Text>
                </View>
              ))}
            </ScrollView>
          ) : null}

          {/* Collapsible Synopsis */}
          {media.synopsis ? (
            <View
              style={[
                styles.synopsisCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
              ]}
            >
              <Text
                numberOfLines={synopsisExpanded ? undefined : 3}
                style={[styles.synopsisBody, { color: colors.textPrimary }]}
              >
                {media.synopsis}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setSynopsisExpanded((v) => !v)}
                style={styles.readMoreBtn}
              >
                <Text style={[styles.readMoreText, { color: colors.accentSoft }]}>
                  {synopsisExpanded ? 'Show less' : 'Read more'}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {/* Season Selector + Mark Season + 16:9 Episode Rows */}
          <View style={styles.episodeSection}>
              <View style={styles.episodeHeader}>
                <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Episodes</Text>
                <View style={styles.episodeHeaderActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sort episodes"
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setEpDescending((v) => !v);
                    }}
                    style={[
                      styles.smallActionBtn,
                      { backgroundColor: colors.surface, borderColor: colors.hairline },
                    ]}
                  >
                    <Ionicons
                      name={epDescending ? 'arrow-down' : 'arrow-up'}
                      size={16}
                      color={colors.textPrimary}
                    />
                  </Pressable>

                  {seasons.length > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mark entire season watched"
                      onPress={() => {
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        void markSeason(media, seasons, selectedSeason);
                      }}
                      style={[
                        styles.markSeasonBtn,
                        { backgroundColor: colors.surface, borderColor: colors.accentSoft },
                      ]}
                    >
                      <Ionicons name="checkmark-done" size={16} color={colors.accentSoft} />
                      <Text style={[styles.markSeasonText, { color: colors.accentSoft }]}>
                        Mark Season
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>

              {seasons.length > 1 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.seasonRow}
                >
                  {seasons.map((s) => {
                    const active = s.seasonNumber === selectedSeason;
                    return (
                      <Pressable
                        key={s.seasonNumber}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => void handleSelectSeason(s.seasonNumber)}
                        style={[
                          styles.seasonPill,
                          {
                            backgroundColor: active ? colors.accent : colors.surface,
                            borderColor: active ? colors.accent : colors.hairline,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.seasonPillText,
                            { color: active ? colors.accentTextOnFill : colors.textPrimary },
                          ]}
                        >
                          {s.name} ({s.episodeCount})
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : null}

              {loadingSeason ? (
                <ActivityIndicator size="small" color={colors.accentSoft} />
              ) : sortedEpisodes.length > 0 ? (
                <View style={styles.episodeList}>
                  {sortedEpisodes.map((ep) => {
                    const cumulativeNum =
                      selectedSeason === 0
                        ? ep.episodeNumber
                        : priorSeasonEpisodesOffset + ep.episodeNumber;
                    const watched = currentProgress >= cumulativeNum;

                    return (
                      <View
                        key={ep.id}
                        style={[
                          styles.episodeRow,
                          { backgroundColor: colors.surface, borderColor: colors.hairline },
                        ]}
                      >
                        <View
                          style={[
                            styles.epThumbWrap,
                            { backgroundColor: colors.subtle, borderColor: colors.hairline },
                          ]}
                        >
                          {ep.thumbnailUrl || media.backdropUrl ? (
                            <Image
                              source={{
                                uri: ep.thumbnailUrl ?? media.backdropUrl ?? undefined,
                              }}
                              style={StyleSheet.absoluteFill}
                              contentFit="cover"
                            />
                          ) : null}
                          <View style={styles.epNumberOverlay}>
                            <Text style={styles.epNumberText}>E{ep.episodeNumber}</Text>
                          </View>
                        </View>

                        <View style={styles.epInfo}>
                          <Text
                            numberOfLines={2}
                            style={[styles.epTitle, { color: colors.textPrimary }]}
                          >
                            {ep.title}
                          </Text>
                          <Text style={[styles.epMeta, { color: colors.textSecondary }]}>
                            {ep.runtimeMins ? `${ep.runtimeMins}m` : 'Episode'}
                            {ep.airDate ? ` · ${ep.airDate}` : ''}
                          </Text>
                        </View>

                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={
                            watched
                              ? `Unmark episode ${ep.episodeNumber}`
                              : `Mark episode ${ep.episodeNumber} watched`
                          }
                          accessibilityState={{ checked: watched }}
                          onPress={() => void handleToggleEpisode(ep)}
                          style={[
                            styles.epCheckBtn,
                            {
                              backgroundColor: watched ? colors.accent : colors.subtle,
                              borderColor: watched ? colors.accent : colors.hairline,
                            },
                          ]}
                        >
                          <Ionicons
                            name="checkmark"
                            size={20}
                            color={watched ? colors.accentTextOnFill : colors.textSecondary}
                          />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              ) : (
                <Text style={[styles.noEpisodes, { color: colors.textSecondary }]}>
                  Episode guide is not available yet. Use +1 Episode above to log progress.
                </Text>
              )}
            </View>

          {/* More Like This 2:3 Rail */}
          {recommendations.length > 0 ? (
            <View style={styles.recsSection}>
              <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                More Like This
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.recsRow}
              >
                {recommendations.map((rec) => (
                  <Pressable
                    key={rec.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${rec.title}`}
                    onPress={() => router.push(getTitleHref(rec))}
                    style={styles.recCard}
                  >
                    <MediaPoster
                      uri={rec.posterUrl}
                      title={rec.title}
                      width={116}
                      height={174}
                      borderRadius={12}
                    />
                    <Text numberOfLines={2} style={[styles.recTitle, { color: colors.textPrimary }]}>
                      {rec.title}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Floating Glass Header Pills */}
      <View
        pointerEvents="box-none"
        style={[styles.floatingHeader, { top: insets.top + 8 }]}
      >
        {renderFloatingPill(
          () => router.back(),
          'chevron-back',
          'Go back',
          colors.textPrimary,
        )}
        {renderFloatingPill(
          () => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            void toggleFavorite(media);
          },
          entry?.isFavorite ? 'heart' : 'heart-outline',
          entry?.isFavorite ? 'Remove favorite' : 'Favorite title',
          entry?.isFavorite ? colors.danger : colors.textPrimary,
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  errorTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 24,
    fontWeight: '700',
  },
  errorBody: {
    fontSize: 17,
    textAlign: 'center',
  },
  backFallbackBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 20,
    borderRadius: 22,
    justifyContent: 'center',
  },
  backFallbackText: {
    fontSize: 16,
    fontWeight: '700',
  },
  floatingHeader: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  floatingPill: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  hero: {
    width: '100%',
    justifyContent: 'flex-end',
  },
  heroOverlay: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 14,
  },
  heroTextCol: {
    flex: 1,
    gap: 4,
  },
  heroEyebrow: {
    color: '#D1D5DB',
    fontSize: 12,
    fontWeight: '600',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_SERIF,
    fontSize: 26,
    lineHeight: 30,
    fontWeight: '700',
  },
  heroStats: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  contentPad: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 18,
  },
  ctaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryCta: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statusPillBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusPillText: {
    fontSize: 14,
    fontWeight: '700',
  },
  favPillBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  collectionsStripSection: {
    gap: 8,
  },
  collectionsStripLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  collectionsRow: {
    gap: 8,
  },
  collectionChip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  collectionChipText: {
    fontSize: 14,
    fontWeight: '600',
  },
  collectionsEmptyHint: {
    fontSize: 14,
  },
  genreRow: {
    gap: 8,
  },
  genreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  genreText: {
    fontSize: 12,
    fontWeight: '600',
  },
  synopsisCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 4,
  },
  synopsisBody: {
    fontSize: 17,
    lineHeight: 24,
  },
  readMoreBtn: {
    minHeight: MIN_TOUCH_TARGET,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  readMoreText: {
    fontSize: 15,
    fontWeight: '700',
  },
  episodeSection: {
    gap: 12,
  },
  episodeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 22,
    fontWeight: '700',
  },
  episodeHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallActionBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markSeasonBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  markSeasonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  seasonRow: {
    gap: 8,
  },
  seasonPill: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  seasonPillText: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  episodeList: {
    gap: 10,
  },
  episodeRow: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  epThumbWrap: {
    width: 112,
    height: 63,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
  },
  epNumberOverlay: {
    margin: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: 'rgba(10, 11, 14, 0.78)',
  },
  epNumberText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  epInfo: {
    flex: 1,
    gap: 4,
  },
  epTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  epMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  epCheckBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  noEpisodes: {
    fontSize: 15,
    lineHeight: 22,
  },
  recsSection: {
    gap: 12,
    marginTop: 4,
  },
  recsRow: {
    gap: 12,
  },
  recCard: {
    width: 116,
    gap: 6,
  },
  recTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
  },
});
