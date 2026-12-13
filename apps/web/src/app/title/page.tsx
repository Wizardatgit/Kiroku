'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, FolderPlus, Plus } from 'lucide-react';
import {
  getAnimeDetailBundle,
  type EpisodeItem,
  type MediaItem,
  type SeasonInfo,
} from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { buildFallbackEpisodes, DEMO_MEDIA_ITEMS } from '@/lib/demoData';
import {
  DEMO_ANCHOR_MS,
  formatCountdown,
  formatRuntime,
  parseTitleIdParam,
  STATUS_META,
  toTitleHref,
} from '@/lib/status';
import { PosterArtwork } from '@/components/PosterArtwork';

function TitleDetailFallback() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-[380px] rounded-[22px] bg-[var(--k-surface)] border border-[var(--k-border)]" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-44 rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)]"
          />
        ))}
      </div>
    </div>
  );
}

function TitleDetailInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const {
    mounted,
    mediaMap,
    collections,
    rememberMedia,
    getEntryForMedia,
    incrementEntryProgress,
    saveTrackerEntry,
    toggleFavorite,
    markSeasonAsWatched,
    addCollection,
    toggleCollectionItem,
    openQuickTrack,
    showToast,
  } = useKiroku();

  const [nowMs, setNowMs] = useState(DEMO_ANCHOR_MS);
  useEffect(() => {
    if (mounted) setNowMs(Date.now());
  }, [mounted]);

  const idParam = searchParams.get('id');
  const parsed = useMemo(() => parseTitleIdParam(idParam), [idParam]);
  const cachedMedia = parsed ? mediaMap[parsed.mediaId] ?? null : null;

  const [fetchedMedia, setFetchedMedia] = useState<MediaItem | null>(null);
  const [episodes, setEpisodes] = useState<EpisodeItem[]>([]);
  const [recommendations, setRecommendations] = useState<MediaItem[]>([]);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [sortOrder, setSortOrder] = useState<'oldest' | 'newest'>('oldest');
  const [detailsExpanded, setDetailsExpanded] = useState(false);
  const [ratingOpen, setRatingOpen] = useState(false);
  const [collectionsOpen, setCollectionsOpen] = useState(false);
  const [newCollectionTitle, setNewCollectionTitle] = useState('');
  const [collectionBusy, setCollectionBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const media = fetchedMedia ?? cachedMedia;
  const entry = parsed ? getEntryForMedia(parsed.mediaId) : undefined;

  useEffect(() => {
    setFetchedMedia(null);
    setEpisodes([]);
    setSelectedSeason(1);
    setRatingOpen(false);
    setCollectionsOpen(false);
  }, [parsed?.mediaId]);

  useEffect(() => {
    if (!parsed) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    async function loadDetail() {
      if (!parsed) return;
      try {
        const bundle = await getAnimeDetailBundle(parsed.externalId);
        if (cancelled) return;
        const { media: detail, episodes: loadedEpisodes, recommendations: loadedRecs } = bundle;
        if (detail) {
          setFetchedMedia(detail);
          rememberMedia(detail);
        }
        const activeMedia = detail ?? cachedMedia;
        if (loadedEpisodes.length > 0) {
          setEpisodes(loadedEpisodes);
        } else if (activeMedia) {
          setEpisodes(buildFallbackEpisodes(activeMedia, 1));
        }
        if (loadedRecs.length > 0) {
          setRecommendations(loadedRecs);
          rememberMedia(loadedRecs);
        } else {
          setRecommendations(
            DEMO_MEDIA_ITEMS.filter((m) => m.id !== parsed.mediaId).slice(0, 6),
          );
        }
      } catch {
        if (!cancelled && cachedMedia) {
          setEpisodes(buildFallbackEpisodes(cachedMedia, 1));
          setRecommendations(
            DEMO_MEDIA_ITEMS.filter((m) => m.id !== parsed.mediaId).slice(0, 6),
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadDetail();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed?.mediaId]);

  const seasons = useMemo<SeasonInfo[]>(() => {
    if (!media) return [];
    if (media.seasons && media.seasons.length > 0) return media.seasons;
    return [
      {
        seasonNumber: 1,
        name: 'Season 1',
        episodeCount: media.totalUnits ?? Math.max(12, episodes.length),
        airDate: media.releaseYear ? `${media.releaseYear}-01-01` : null,
        posterUrl: media.posterUrl,
        overview: media.synopsis,
      },
    ];
  }, [episodes.length, media]);

  function handleSeasonChange(nextSeasonNum: number) {
    setSelectedSeason(nextSeasonNum);
    if (!media) return;
    setEpisodes(buildFallbackEpisodes(media, nextSeasonNum));
  }

  const seasonOffset = useMemo(() => {
    if (selectedSeason <= 1) return 0;
    return seasons
      .filter((s) => s.seasonNumber > 0 && s.seasonNumber < selectedSeason)
      .reduce((acc, s) => acc + s.episodeCount, 0);
  }, [seasons, selectedSeason]);

  const displayedEpisodes = useMemo(() => {
    const base =
      episodes.length > 0
        ? episodes
        : media
          ? buildFallbackEpisodes(media, selectedSeason)
          : [];
    const sortedAsc = [...base].sort((a, b) => a.episodeNumber - b.episodeNumber);
    const minEp = sortedAsc[0]?.episodeNumber ?? 1;
    const isCourShifted = parsed?.source === 'anilist' && minEp > 1;
    const withTrackIndex = sortedAsc.map((ep, idx) => ({
      ep,
      trackProgress: isCourShifted ? idx + 1 : seasonOffset + ep.episodeNumber,
    }));
    return sortOrder === 'newest' ? [...withTrackIndex].reverse() : withTrackIndex;
  }, [episodes, media, parsed?.source, seasonOffset, selectedSeason, sortOrder]);

  const ratingHistogram = useMemo(() => {
    const base = media?.externalScore ?? 8.5;
    const five = Math.min(88, Math.max(45, Math.round(base * 8.5)));
    const four = Math.round((100 - five) * 0.62);
    const three = Math.round((100 - five) * 0.24);
    const two = Math.round((100 - five) * 0.09);
    const one = Math.max(0, 100 - (five + four + three + two));
    return [five, four, three, two, one];
  }, [media?.externalScore]);

  const memberCollectionIds = useMemo(() => {
    if (!entry) return new Set<string>();
    return new Set(
      collections
        .filter((col) => (col.items ?? []).some((item) => item.entryId === entry.id))
        .map((col) => col.id),
    );
  }, [collections, entry]);

  const distinctThumbCount = useMemo(() => {
    const urls = new Set(displayedEpisodes.map(({ ep }) => ep.thumbnailUrl).filter(Boolean));
    return urls.size;
  }, [displayedEpisodes]);

  const hasDistinctThumbnails =
    displayedEpisodes.length > 0 &&
    distinctThumbCount >= Math.min(2, displayedEpisodes.length) &&
    displayedEpisodes.filter(({ ep }) => Boolean(ep.thumbnailUrl)).length >=
      Math.ceil(displayedEpisodes.length * 0.4);

  if (!parsed) {
    return (
      <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-3">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Invalid Title URL</h1>
        <p className="text-xs sm:text-sm text-[var(--k-text-2)]">
          Missing or invalid anime identifier. Pick any show from Discover to view its guide.
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-[var(--k-accent)] hover:underline">
          Return to Discover →
        </Link>
      </div>
    );
  }

  if (loading && !media) {
    return <TitleDetailFallback />;
  }

  if (!media) {
    return (
      <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-3">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Anime Not Found</h1>
        <p className="text-sm text-[var(--k-text-2)]">
          Could not load metadata for {parsed.mediaId} from AniList.
        </p>
        <Link href="/" className="inline-block text-sm font-semibold text-[var(--k-accent)] hover:underline">
          ← Back to Discover
        </Link>
      </div>
    );
  }

  const currentProgress = entry?.progress ?? 0;
  const statusInfo = STATUS_META[entry?.status ?? 'plan'];
  const countdown = media.airingStatus === 'RELEASING' ? formatCountdown(media.nextAiringAt, nowMs) : null;
  const heroHue = media.accentColor || 'var(--k-accent)';
  const isMovie =
    media.format === 'MOVIE' ||
    (media.totalUnits === 1 && media.format !== 'TV' && displayedEpisodes.length <= 1);
  const isCompleted =
    media.totalUnits != null && media.totalUnits > 0 && currentProgress >= media.totalUnits;

  async function ensureEntryExists() {
    if (entry) return entry;
    if (!media) return null;
    return saveTrackerEntry(
      {
        mediaId: media.id,
        status: 'plan',
        progress: 0,
        score: null,
        isFavorite: false,
        notes: null,
      },
      media,
    );
  }

  async function handleToggleCollection(collectionId: string) {
    if (collectionBusy) return;
    setCollectionBusy(true);
    try {
      const targetEntry = await ensureEntryExists();
      if (!targetEntry) return;
      await toggleCollectionItem(collectionId, targetEntry.id, targetEntry);
    } finally {
      setCollectionBusy(false);
    }
  }

  async function handleCreateCollectionInPopover(e: React.FormEvent) {
    e.preventDefault();
    const title = newCollectionTitle.trim();
    if (!title || collectionBusy) return;
    setCollectionBusy(true);
    try {
      const created = await addCollection(title);
      if (!created) return;
      setNewCollectionTitle('');
      const targetEntry = await ensureEntryExists();
      if (targetEntry) {
        await toggleCollectionItem(created.id, targetEntry.id, targetEntry);
      }
    } finally {
      setCollectionBusy(false);
    }
  }

  async function toggleEpisodeWatched(globalEp: number) {
    if (!media) return;
    const nextProgress = currentProgress === globalEp ? Math.max(0, globalEp - 1) : globalEp;
    const nextStatus =
      media.totalUnits != null && media.totalUnits > 0 && nextProgress >= media.totalUnits
        ? 'completed'
        : nextProgress > 0 && (!entry || entry.status === 'plan' || entry.status === 'completed')
          ? 'watching'
          : (entry?.status ?? 'watching');

    await saveTrackerEntry(
      {
        mediaId: media.id,
        status: nextStatus,
        progress: nextProgress,
        score: entry?.score ?? null,
        isFavorite: entry?.isFavorite ?? false,
        notes: entry?.notes ?? null,
      },
      media,
    );
  }

  async function handleShare() {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    if (url && typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(url).catch(() => {});
    }
    showToast('Copied show link!');
  }

  return (
    <div className="space-y-8">
      {/* Miruro × Crunchyroll Full-Bleed Hero */}
      <section className="relative rounded-[22px] border border-[var(--k-border)] bg-[var(--k-bg)]">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[22px]">
          <div className="absolute inset-0 md:left-1/4">
            <PosterArtwork
              mediaId={media.id}
              title={media.title}
              imageUrl={media.backdropUrl ?? media.posterUrl}
              landscape
            />
          </div>
          <div className="absolute inset-0 hero-vignette" />
        </div>

        <div className="relative z-10 p-6 sm:p-10 space-y-5 text-white">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 text-xs font-semibold cursor-pointer"
          >
            ← Back
          </button>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-md font-bold uppercase tracking-wider text-white">
              {media.format ?? 'Anime'}
            </span>
            {media.releaseYear && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/10 backdrop-blur-md font-semibold text-[var(--k-text)] tabular-nums">
                {media.releaseYear}
              </span>
            )}
            <span className="text-[var(--k-text-2)]">{media.genres.join(' · ')}</span>
          </div>

          <h1
            className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06] max-w-3xl"
            style={{
              backgroundImage: `linear-gradient(45deg, ${heroHue}, #ffffff)`,
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              backgroundClip: 'text',
            }}
          >
            {media.title}
          </h1>

          {/* Rating Row + Interactive Popover */}
          <div className="relative flex flex-wrap items-center gap-4 text-sm">
            <button
              type="button"
              onClick={() => setRatingOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 font-semibold text-amber-300 hover:underline cursor-pointer tabular-nums"
            >
              <span>★ {media.externalScore != null ? media.externalScore.toFixed(1) : '—'}</span>
              <span className="text-[var(--k-text-2)] font-normal text-xs">Community ▾</span>
            </button>
            <span className="text-[var(--k-text-3)]">·</span>
            <button
              type="button"
              onClick={() => openQuickTrack(media, entry)}
              className="text-xs sm:text-sm font-semibold text-[var(--k-accent)] hover:underline cursor-pointer tabular-nums"
            >
              Your Rating: {entry?.score != null ? `★ ${entry.score.toFixed(1)} / 10` : 'Rate Now'}
            </button>

            {ratingOpen && (
              <div className="glass-chrome absolute top-8 left-0 z-30 w-72 rounded-2xl p-4 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--k-text)]">Rating Breakdown</span>
                  <span className="text-[var(--k-text-3)] tabular-nums">ANILIST avg</span>
                </div>
                {[5, 4, 3, 2, 1].map((stars, idx) => {
                  const pct = ratingHistogram[idx] ?? 0;
                  return (
                    <div key={stars} className="flex items-center gap-2 text-xs">
                      <span className="w-8 text-amber-300 tabular-nums">{stars}★</span>
                      <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--k-accent-solid)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right text-[var(--k-text-2)] tabular-nums">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Primary Action Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isMovie ? (
              <button
                type="button"
                onClick={() =>
                  currentProgress >= 1
                    ? openQuickTrack(media, entry)
                    : void saveTrackerEntry(
                        {
                          mediaId: media.id,
                          status: 'completed',
                          progress: 1,
                          score: entry?.score ?? null,
                          isFavorite: entry?.isFavorite ?? false,
                          notes: entry?.notes ?? null,
                        },
                        media,
                      )
                }
                className="px-5 py-2.5 rounded-full bg-[var(--k-accent-solid)] hover:opacity-90 text-white text-xs sm:text-sm font-semibold cursor-pointer tabular-nums transition shadow-lg"
              >
                {currentProgress >= 1 ? '✓ Movie Watched' : 'Mark Movie Watched'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  isCompleted ? openQuickTrack(media, entry) : void incrementEntryProgress(media, 1)
                }
                className={`px-5 py-2.5 rounded-full text-white text-xs sm:text-sm font-semibold cursor-pointer tabular-nums transition shadow-lg ${
                  isCompleted
                    ? 'bg-emerald-600/90 hover:bg-emerald-600'
                    : 'bg-[var(--k-accent-solid)] hover:opacity-90'
                }`}
              >
                {isCompleted
                  ? `✓ Completed (${currentProgress} / ${media.totalUnits})`
                  : `+1 Episode (E${Math.min(media.totalUnits ?? currentProgress + 1, currentProgress + 1)} / ${
                      media.totalUnits ?? '?'
                    })`}
              </button>
            )}

            <button
              type="button"
              onClick={() => openQuickTrack(media, entry)}
              className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-medium cursor-pointer transition"
              style={{ color: statusInfo.color }}
            >
              {statusInfo.icon} {entry ? statusInfo.label : 'Track Title'} ▾
            </button>

            <button
              type="button"
              onClick={() => void toggleFavorite(media)}
              className={`px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-medium cursor-pointer transition ${
                entry?.isFavorite ? 'text-rose-400' : 'text-white'
              }`}
            >
              {entry?.isFavorite ? '♥ Favorited' : '♡ Favorite'}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setCollectionsOpen((v) => !v)}
                aria-expanded={collectionsOpen}
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border backdrop-blur-md text-xs sm:text-sm font-medium cursor-pointer transition ${
                  memberCollectionIds.size > 0
                    ? 'bg-[var(--k-accent-soft)] border-[var(--k-accent)]/60 text-white'
                    : 'bg-white/10 hover:bg-white/20 border-white/15 text-white'
                }`}
              >
                <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Collections{memberCollectionIds.size > 0 ? ` (${memberCollectionIds.size})` : ''}
                </span>
              </button>

              {collectionsOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setCollectionsOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="glass-chrome absolute top-12 left-0 z-30 w-72 max-w-[calc(100vw-3rem)] rounded-2xl p-3.5 shadow-2xl space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--k-text)]">Add to Collection</span>
                      <span className="text-[11px] text-[var(--k-text-3)]">
                        {entry ? 'Synced' : 'Auto-adds to Plan'}
                      </span>
                    </div>

                    <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                      {collections.length === 0 ? (
                        <div className="py-2 text-xs text-[var(--k-text-2)]">
                          No collections yet. Create one below.
                        </div>
                      ) : (
                        collections.map((col) => {
                          const checked = memberCollectionIds.has(col.id);
                          return (
                            <button
                              key={col.id}
                              type="button"
                              disabled={collectionBusy}
                              onClick={() => void handleToggleCollection(col.id)}
                              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white/10 text-left transition cursor-pointer disabled:opacity-60"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                  className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition ${
                                    checked
                                      ? 'bg-[var(--k-accent-solid)] border-[var(--k-accent-solid)] text-white'
                                      : 'border-white/30 bg-white/5'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                                </span>
                                <span className="text-xs font-medium text-[var(--k-text)] truncate">
                                  {col.title}
                                </span>
                              </div>
                              <span className="text-[11px] text-[var(--k-text-3)] tabular-nums shrink-0">
                                {col.items?.length ?? 0}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <form
                      onSubmit={(e) => void handleCreateCollectionInPopover(e)}
                      className="flex items-center gap-1.5 pt-2 border-t border-[var(--k-border)]"
                    >
                      <input
                        type="text"
                        value={newCollectionTitle}
                        onChange={(e) => setNewCollectionTitle(e.target.value)}
                        placeholder="+ New collection"
                        maxLength={60}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-[var(--k-bg)] border border-[var(--k-border)] text-xs text-[var(--k-text)] placeholder:text-[var(--k-text-3)] focus:outline-none focus:border-[var(--k-accent)]"
                      />
                      <button
                        type="submit"
                        disabled={collectionBusy || !newCollectionTitle.trim()}
                        aria-label="Create collection"
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Add
                      </button>
                    </form>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 text-xs sm:text-sm font-medium cursor-pointer transition"
            >
              Share
            </button>
          </div>

          {/* Collapsible 2-Column Synopsis & Specs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-white/10">
            <div className="space-y-2">
              <p
                className={`text-xs sm:text-sm text-[var(--k-text-2)] leading-relaxed ${
                  detailsExpanded ? '' : 'line-clamp-2'
                }`}
              >
                {media.synopsis || 'No synopsis available.'}
              </p>
              <button
                type="button"
                onClick={() => setDetailsExpanded((v) => !v)}
                className="text-xs font-bold uppercase tracking-wider text-[var(--k-accent)] hover:underline cursor-pointer"
              >
                {detailsExpanded ? 'Fewer Details ▴' : 'More Details ▾'}
              </button>
            </div>

            <div className="text-xs space-y-1.5 text-[var(--k-text-2)]">
              <div>
                <span className="text-[var(--k-text-3)]">Studio:</span>{' '}
                {media.studiosOrNetworks?.join(', ') || '—'}
              </div>
              <div>
                <span className="text-[var(--k-text-3)]">Runtime:</span>{' '}
                {formatRuntime(media.runtimeMins)}
                {isMovie ? '' : ' per ep'}
              </div>
              <div>
                <span className="text-[var(--k-text-3)]">Status:</span> {media.airingStatus ?? '—'}
              </div>
              {countdown && (
                <div className="text-emerald-300 font-semibold tabular-nums">
                  Next Release: Ep {media.nextAiringEp ?? '?'} · {countdown}
                </div>
              )}
              {detailsExpanded && (
                <div className="pt-1 text-[var(--k-text-3)]">
                  Personal Notes:{' '}
                  <span className="text-[var(--k-text)]">
                    {entry?.notes || 'None yet — click status or rating to add.'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Feature Film Tracking Summary OR Anime Episode Guide */}
      {isMovie ? (
        <section className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-mono uppercase tracking-wider text-[var(--k-accent)]">
              Feature Film
            </div>
            <h2 className="text-lg font-semibold text-[var(--k-text)]">{media.title}</h2>
            <p className="text-xs text-[var(--k-text-2)]">
              {formatRuntime(media.runtimeMins)} runtime ·{' '}
              {currentProgress >= 1 ? 'Logged as watched in your chronicle' : 'Not logged yet'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                void saveTrackerEntry(
                  {
                    mediaId: media.id,
                    status: currentProgress >= 1 ? 'plan' : 'completed',
                    progress: currentProgress >= 1 ? 0 : 1,
                    score: entry?.score ?? null,
                    isFavorite: entry?.isFavorite ?? false,
                    notes: entry?.notes ?? null,
                  },
                  media,
                )
              }
              className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition ${
                currentProgress >= 1
                  ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-300'
                  : 'bg-[var(--k-accent-solid)] text-white hover:opacity-90'
              }`}
            >
              {currentProgress >= 1 ? '✓ Watched (Click to reset)' : 'Mark Movie Watched'}
            </button>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {seasons.length > 1 ? (
                <select
                  value={selectedSeason}
                  onChange={(e) => handleSeasonChange(Number.parseInt(e.target.value, 10))}
                  aria-label="Select season"
                  className="px-3.5 py-2 rounded-xl text-sm font-semibold bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text)] cursor-pointer"
                >
                  {seasons.map((s) => (
                    <option key={s.seasonNumber} value={s.seasonNumber}>
                      {s.name} ({s.episodeCount} Ep)
                    </option>
                  ))}
                </select>
              ) : (
                <div className="px-3.5 py-2 rounded-xl text-sm font-semibold bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text)]">
                  Episodes ({displayedEpisodes.length})
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSortOrder((s) => (s === 'oldest' ? 'newest' : 'oldest'))}
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text-2)] hover:text-[var(--k-text)] cursor-pointer transition"
              >
                Sort: {sortOrder === 'oldest' ? 'Oldest First' : 'Newest First'}
              </button>
              <button
                type="button"
                onClick={() => void markSeasonAsWatched(media, seasons, selectedSeason)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--k-subtle)] border border-[var(--k-border)] text-[var(--k-accent)] hover:border-[var(--k-accent)] cursor-pointer transition"
              >
                ✓ Mark Season as Watched
              </button>
            </div>
          </div>

          {hasDistinctThumbnails ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {displayedEpisodes.map(({ ep, trackProgress }) => {
                const watched = currentProgress >= trackProgress;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => void toggleEpisodeWatched(trackProgress)}
                    className="ep-card group text-left cursor-pointer rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] hover:border-[var(--k-accent)]/50 overflow-hidden flex flex-col transition"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[var(--k-alt)]">
                      {ep.thumbnailUrl ? (
                        <PosterArtwork
                          mediaId={media.id}
                          title={ep.title}
                          imageUrl={ep.thumbnailUrl}
                          landscape
                          episodeBadge={ep.episodeNumber}
                        />
                      ) : (
                        <div className="h-full w-full flex flex-col items-center justify-center bg-[var(--k-alt)] text-[var(--k-text-3)]">
                          <span className="font-mono text-lg font-bold text-[var(--k-text-2)]">
                            E{String(ep.episodeNumber).padStart(2, '0')}
                          </span>
                          <span className="text-[11px]">No screencap yet</span>
                        </div>
                      )}
                      <span
                        className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/80 text-[11px] font-semibold ${
                          watched ? 'text-emerald-300' : 'text-slate-300'
                        }`}
                      >
                        {watched ? '✓ Watched' : 'Unwatched'}
                      </span>
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-black/80 text-[11px] font-semibold text-white tabular-nums">
                        {ep.runtimeMins ? `${ep.runtimeMins}m` : '24m'}
                      </span>

                      <div className="ep-hover z-10 absolute inset-0 bg-[#07090F]/95 backdrop-blur-md p-3.5 flex flex-col justify-between">
                        <div className="text-[11px] text-slate-300 tabular-nums">
                          {ep.airDate ? `Aired ${ep.airDate}` : `Episode ${ep.episodeNumber}`}
                        </div>
                        <p className="text-xs text-slate-100 line-clamp-3 leading-relaxed">
                          {ep.synopsis || `Episode ${ep.episodeNumber} of ${media.title}.`}
                        </p>
                        <div className="text-xs font-bold text-[var(--k-accent)]">
                          {watched ? '✓ Click to unmark' : 'Click to mark watched'}
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 space-y-1.5 flex-1 flex flex-col justify-between w-full">
                      <div>
                        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--k-text-3)] truncate">
                          {media.title}
                        </div>
                        <div className="text-sm font-semibold leading-snug mt-0.5 line-clamp-1 text-[var(--k-text)]">
                          E{ep.episodeNumber} · {ep.title}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-xs pt-1">
                        <span className="text-[var(--k-text-2)] tabular-nums">
                          {ep.airDate ?? '—'}
                        </span>
                        <span
                          className={`font-semibold ${
                            watched ? 'text-emerald-400' : 'text-[var(--k-accent)]'
                          }`}
                        >
                          {watched ? 'Watched ✓' : 'Mark Watched'}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {displayedEpisodes.map(({ ep, trackProgress }) => {
                const watched = currentProgress >= trackProgress;
                return (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => void toggleEpisodeWatched(trackProgress)}
                    className={`text-left cursor-pointer rounded-[var(--k-radius)] border p-3.5 flex items-center justify-between gap-3 transition ${
                      watched
                        ? 'bg-[var(--k-accent-soft)]/50 border-[var(--k-accent)]/40'
                        : 'bg-[var(--k-surface)] border-[var(--k-border)] hover:border-[var(--k-accent)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-xl font-mono text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                          watched
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            : 'bg-[var(--k-alt)] text-[var(--k-text)] border border-[var(--k-border)]'
                        }`}
                      >
                        E{String(ep.episodeNumber).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-semibold text-[var(--k-text)] truncate">
                          {ep.title}
                        </div>
                        <div className="text-[11px] font-mono text-[var(--k-text-2)] tabular-nums mt-0.5">
                          {ep.airDate ?? `${ep.runtimeMins ?? 24}m`}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 text-xs font-semibold ${
                        watched ? 'text-emerald-400' : 'text-[var(--k-accent)]'
                      }`}
                    >
                      {watched ? '✓ Watched' : 'Mark'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* More Like This Rail (2:3 Portraits) */}
      {recommendations.length > 0 && (
        <section>
          <h2 className="text-lg font-bold tracking-tight mb-3.5">More Like This</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {recommendations.slice(0, 6).map((rel) => {
              const relEntry = getEntryForMedia(rel.id);
              const relScore = relEntry?.score ?? rel.externalScore;
              const hue = rel.accentColor || 'var(--k-accent)';
              return (
                <Link
                  key={rel.id}
                  href={toTitleHref(rel.id)}
                  style={{ '--hover-hue': hue } as React.CSSProperties}
                  className="m-grid-card flex flex-col gap-2"
                >
                  <div className="relative aspect-[2/3] rounded-[var(--k-radius)] overflow-hidden border border-[var(--k-border)] bg-[var(--k-surface)]">
                    <PosterArtwork
                      mediaId={rel.id}
                      title={rel.title}
                      imageUrl={rel.posterUrl}
                      className="m-poster-img"
                    />
                    {(rel.format || rel.releaseYear) && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold uppercase text-white tabular-nums">
                        {rel.format ?? rel.releaseYear}
                      </span>
                    )}
                    {relScore != null && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 text-[11px] font-semibold text-amber-300 tabular-nums">
                        ★ {relScore.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold line-clamp-1 m-card-title">
                    {rel.title}
                  </div>
                  <div className="text-xs text-[var(--k-text-2)] tabular-nums">
                    {relEntry
                      ? `${relEntry.progress}/${rel.totalUnits ?? '?'} · ${STATUS_META[relEntry.status].shortLabel}`
                      : `${rel.releaseYear ?? '—'}`}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

export default function TitleDetailPage() {
  return (
    <Suspense fallback={<TitleDetailFallback />}>
      <TitleDetailInner />
    </Suspense>
  );
}
