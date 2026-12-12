'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { FolderPlus, Check, Plus } from 'lucide-react';
import {
  getAnimeDetail,
  getAnimeEpisodesAndRecommendations,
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
  parseTitleRouteParams,
  STATUS_META,
  toTitleHref,
} from '@/lib/status';
import { PosterArtwork } from '@/components/PosterArtwork';

export default function TitleDetailPage() {
  const params = useParams<{ source: string; id: string }>();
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

  const parsed = useMemo(
    () => parseTitleRouteParams(params?.source ?? '', params?.id ?? ''),
    [params?.id, params?.source],
  );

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
    if (!parsed) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);

    async function loadDetail() {
      if (!parsed) return;
      try {
        const [detail, epAndRecs] = await Promise.all([
          getAnimeDetail(parsed.externalId),
          getAnimeEpisodesAndRecommendations(parsed.externalId),
        ]);
        if (cancelled) return;
        if (detail) {
          setFetchedMedia(detail);
          rememberMedia(detail);
        }
        const activeMedia = detail ?? cachedMedia;
        if (epAndRecs.episodes.length > 0) {
          setEpisodes(epAndRecs.episodes);
        } else if (activeMedia) {
          setEpisodes(buildFallbackEpisodes(activeMedia, 1));
        }
        if (epAndRecs.recommendations.length > 0) {
          setRecommendations(epAndRecs.recommendations);
          rememberMedia(epAndRecs.recommendations);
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

  if (!parsed) {
    return (
      <div className="rounded-2xl bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-3">
        <h1 className="font-editorial text-3xl">Invalid Title URL</h1>
        <Link href="/" className="text-sm text-[var(--k-accent-soft)] hover:underline">
          Return to Discover →
        </Link>
      </div>
    );
  }

  if (loading && !media) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-[380px] rounded-3xl bg-[var(--k-surface)] border border-[var(--k-border)]" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 rounded-2xl bg-[var(--k-surface)] border border-[var(--k-border)]" />
          ))}
        </div>
      </div>
    );
  }

  if (!media) {
    return (
      <div className="rounded-2xl bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-3">
        <h1 className="font-editorial text-3xl">Anime Not Found</h1>
        <p className="text-sm text-[var(--k-text-2)]">
          Could not load metadata for {parsed.mediaId} from AniList.
        </p>
        <Link href="/" className="inline-block text-sm text-[var(--k-accent-soft)] hover:underline">
          ← Back to Discover
        </Link>
      </div>
    );
  }

  const currentProgress = entry?.progress ?? 0;
  const statusInfo = STATUS_META[entry?.status ?? 'plan'];
  const countdown = formatCountdown(media.nextAiringAt, nowMs);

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
      {/* Crunchyroll-style Full-Bleed Hero */}
      <section className="relative rounded-3xl border border-[var(--k-border)] bg-[#0A0B0E]">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl">
          <div className="absolute inset-0 md:left-1/3">
            <PosterArtwork
              mediaId={media.id}
              title={media.title}
              imageUrl={media.backdropUrl ?? media.posterUrl}
              landscape
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0B0E] via-[#0A0B0E]/75 to-[#0A0B0E]/20" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0B0E] via-[#0A0B0E]/85 to-transparent" />
        </div>

        <div className="relative z-10 p-6 sm:p-10 space-y-5 text-white">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold cursor-pointer"
          >
            ← Back
          </button>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-0.5 rounded bg-white/15 font-bold uppercase tracking-wider text-blue-300">
              {media.format ?? 'Anime'}
            </span>
            {media.releaseYear && (
              <span className="px-2 py-0.5 rounded bg-white/10 font-semibold text-slate-200 tabular-nums">
                {media.releaseYear}
              </span>
            )}
            <span className="text-slate-300">{media.genres.join(' · ')}</span>
          </div>

          <h1 className="font-editorial text-3xl sm:text-5xl leading-none text-white max-w-3xl">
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
              <span className="text-slate-300 font-normal text-xs">Community ▾</span>
            </button>
            <span className="text-slate-500">·</span>
            <button
              type="button"
              onClick={() => openQuickTrack(media, entry)}
              className="text-xs sm:text-sm font-semibold text-blue-300 hover:underline cursor-pointer tabular-nums"
            >
              Your Rating: {entry?.score != null ? `★ ${entry.score.toFixed(1)} / 10` : 'Rate Now'}
            </button>

            {ratingOpen && (
              <div className="absolute top-8 left-0 z-30 w-72 rounded-2xl bg-[#12141A] border border-white/15 p-4 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">Rating Breakdown</span>
                  <span className="text-slate-400 tabular-nums">ANILIST avg</span>
                </div>
                {[5, 4, 3, 2, 1].map((stars, idx) => {
                  const pct = ratingHistogram[idx] ?? 0;
                  return (
                    <div key={stars} className="flex items-center gap-2 text-xs">
                      <span className="w-8 text-amber-300 tabular-nums">{stars}★</span>
                      <div className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full rounded-full bg-[#3B6EF5]" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-right text-slate-300 tabular-nums">{pct}%</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Primary Action Bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void incrementEntryProgress(media, 1)}
              className="px-5 py-2.5 rounded-full bg-[#3B6EF5] hover:bg-[#2F5FE0] text-white text-xs sm:text-sm font-semibold cursor-pointer tabular-nums"
            >
              +1 Episode (E{Math.min(media.totalUnits ?? currentProgress + 1, currentProgress + 1)} /{' '}
              {media.totalUnits ?? '?'})
            </button>

            <button
              type="button"
              onClick={() => openQuickTrack(media, entry)}
              className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs sm:text-sm font-medium cursor-pointer"
              style={{ color: statusInfo.color }}
            >
              {statusInfo.icon} {entry ? statusInfo.label : 'Track Title'} ▾
            </button>

            <button
              type="button"
              onClick={() => void toggleFavorite(media)}
              className={`px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs sm:text-sm font-medium cursor-pointer ${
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
                className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border text-xs sm:text-sm font-medium cursor-pointer transition ${
                  memberCollectionIds.size > 0
                    ? 'bg-[#3B6EF5]/20 border-[#3B6EF5]/60 text-blue-200'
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
                  <div className="absolute top-12 left-0 z-30 w-72 max-w-[calc(100vw-3rem)] rounded-2xl bg-[#12141A] border border-white/15 p-3.5 shadow-2xl space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">Add to Collection</span>
                      <span className="text-[11px] text-slate-400">
                        {entry ? 'Synced' : 'Auto-adds to Plan'}
                      </span>
                    </div>

                    <div className="max-h-44 overflow-y-auto space-y-1 pr-0.5">
                      {collections.length === 0 ? (
                        <div className="py-2 text-xs text-slate-400">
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
                                      ? 'bg-[#3B6EF5] border-[#3B6EF5] text-white'
                                      : 'border-white/30 bg-white/5'
                                  }`}
                                >
                                  {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                                </span>
                                <span className="text-xs font-medium text-white truncate">
                                  {col.title}
                                </span>
                              </div>
                              <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                {col.items?.length ?? 0}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <form
                      onSubmit={(e) => void handleCreateCollectionInPopover(e)}
                      className="flex items-center gap-1.5 pt-2 border-t border-white/10"
                    >
                      <input
                        type="text"
                        value={newCollectionTitle}
                        onChange={(e) => setNewCollectionTitle(e.target.value)}
                        placeholder="+ New collection"
                        maxLength={60}
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#3B6EF5]"
                      />
                      <button
                        type="submit"
                        disabled={collectionBusy || !newCollectionTitle.trim()}
                        aria-label="Create collection"
                        className="px-2.5 py-1.5 rounded-lg bg-[#3B6EF5] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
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
              className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs sm:text-sm font-medium cursor-pointer"
            >
              Share
            </button>
          </div>

          {/* Collapsible 2-Column Synopsis & Specs */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-white/10">
            <div className="space-y-2">
              <p
                className={`text-xs sm:text-sm text-slate-300 leading-relaxed ${
                  detailsExpanded ? '' : 'line-clamp-2'
                }`}
              >
                {media.synopsis || 'No synopsis available.'}
              </p>
              <button
                type="button"
                onClick={() => setDetailsExpanded((v) => !v)}
                className="text-xs font-bold uppercase tracking-wider text-blue-400 hover:underline cursor-pointer"
              >
                {detailsExpanded ? 'Fewer Details ▴' : 'More Details ▾'}
              </button>
            </div>

            <div className="text-xs space-y-1.5 text-slate-300">
              <div>
                <span className="text-slate-400">Studio:</span>{' '}
                {media.studiosOrNetworks?.join(', ') || '—'}
              </div>
              <div>
                <span className="text-slate-400">Runtime:</span>{' '}
                {formatRuntime(media.runtimeMins)} per ep
              </div>
              <div>
                <span className="text-slate-400">Status:</span> {media.airingStatus ?? '—'}
              </div>
              {countdown && (
                <div className="text-emerald-300 font-semibold tabular-nums">
                  Next Release: Ep {media.nextAiringEp ?? '?'} · {countdown}
                </div>
              )}
              {detailsExpanded && (
                <div className="pt-1 text-slate-400">
                  Personal Notes:{' '}
                  <span className="text-white">
                    {entry?.notes || 'None yet — click status or rating to add.'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Anime Episode Guide */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSortOrder((s) => (s === 'oldest' ? 'newest' : 'oldest'))}
              className="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text-2)] cursor-pointer"
            >
              Sort: {sortOrder === 'oldest' ? 'Oldest First' : 'Newest First'}
            </button>
            <button
              type="button"
              onClick={() => void markSeasonAsWatched(media, seasons, selectedSeason)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--k-subtle)] border border-[var(--k-border)] text-[var(--k-accent-soft)] hover:border-[var(--k-accent)] cursor-pointer"
            >
              ✓ Mark Season as Watched
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {displayedEpisodes.map(({ ep, trackProgress }) => {
            const watched = currentProgress >= trackProgress;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => void toggleEpisodeWatched(trackProgress)}
                className="ep-card group text-left cursor-pointer rounded-2xl bg-[var(--k-surface)] border border-[var(--k-border)] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-video w-full overflow-hidden">
                  <PosterArtwork
                    mediaId={media.id}
                    title={ep.title}
                    imageUrl={ep.thumbnailUrl ?? media.backdropUrl ?? media.posterUrl}
                    landscape
                    episodeBadge={ep.episodeNumber}
                  />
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

                  <div className="ep-hover z-10 absolute inset-0 bg-[#0A0B0E]/95 p-3.5 flex flex-col justify-between">
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {ep.airDate ? `Aired ${ep.airDate}` : `Episode ${ep.episodeNumber}`}
                    </div>
                    <p className="text-xs text-slate-200 line-clamp-3 leading-relaxed">
                      {ep.synopsis || `Episode ${ep.episodeNumber} of ${media.title}.`}
                    </p>
                    <div className="text-xs font-bold text-blue-400">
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
                        watched ? 'text-emerald-400' : 'text-[var(--k-accent-soft)]'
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
      </section>

      {/* More Like This Rail (2:3 Portraits) */}
      {recommendations.length > 0 && (
        <section>
          <h2 className="text-lg font-semibold tracking-tight mb-3.5">More Like This</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {recommendations.slice(0, 6).map((rel) => {
              const relEntry = getEntryForMedia(rel.id);
              const relScore = relEntry?.score ?? rel.externalScore;
              return (
                <Link
                  key={rel.id}
                  href={toTitleHref(rel.id)}
                  className="poster-hover flex flex-col gap-2"
                >
                  <div className="relative aspect-[2/3] rounded-xl overflow-hidden border border-[var(--k-border)] bg-[var(--k-surface)]">
                    <PosterArtwork mediaId={rel.id} title={rel.title} imageUrl={rel.posterUrl} />
                    {(rel.format || rel.releaseYear) && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold uppercase text-blue-300 tabular-nums">
                        {rel.format ?? rel.releaseYear}
                      </span>
                    )}
                    {relScore != null && (
                      <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 text-[11px] font-semibold text-amber-300 tabular-nums">
                        ★ {relScore.toFixed(1)}
                      </span>
                    )}
                  </div>
                  <div className="text-xs sm:text-sm font-semibold line-clamp-1 text-[var(--k-text)]">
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
