'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronRight, Play, Plus, Star } from 'lucide-react';
import type { MediaItem } from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { DEMO_ANCHOR_MS, formatCountdown, STATUS_META, toTitleHref } from '@/lib/status';
import { PosterArtwork } from '@/components/PosterArtwork';

type CatalogTab = 'trending' | 'seasonal' | 'topRated';

const GENRES = [
  'All',
  'Action',
  'Adventure',
  'Comedy',
  'Drama',
  'Fantasy',
  'Mystery',
  'Romance',
  'Sci-Fi',
  'Slice of Life',
  'Thriller',
] as const;

function dedupeMedia(items: MediaItem[]): MediaItem[] {
  const seen = new Set<string>();
  const out: MediaItem[] = [];
  for (const item of items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export default function DiscoverPage() {
  const {
    mounted,
    entries,
    mediaMap,
    trendingAnime,
    seasonalAnime,
    topRatedAnime,
    airingSchedule,
    incrementEntryProgress,
    openQuickTrack,
    getEntryForMedia,
    isDemoMode,
  } = useKiroku();

  const [heroIdx, setHeroIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<CatalogTab>('trending');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [nowMs, setNowMs] = useState(DEMO_ANCHOR_MS);

  useEffect(() => {
    if (mounted) setNowMs(Date.now());
  }, [mounted]);

  const heroItems = useMemo<MediaItem[]>(() => {
    const liveWithArtwork = dedupeMedia(trendingAnime).filter((m) =>
      Boolean(m.backdropUrl || m.posterUrl),
    );
    if (liveWithArtwork.length >= 3) {
      return liveWithArtwork.slice(0, 3);
    }
    const preferredIds = ['anilist:176496', 'anilist:154587', 'anilist:161645'];
    const seeded = preferredIds
      .map((id) => mediaMap[id])
      .filter((m): m is MediaItem => Boolean(m));
    const fallbackPool = dedupeMedia([...liveWithArtwork, ...seeded, ...Object.values(mediaMap)]).filter(
      (m) => Boolean(m.backdropUrl || m.posterUrl),
    );
    if (fallbackPool.length > 0) return fallbackPool.slice(0, 3);
    return Object.values(mediaMap).slice(0, 3);
  }, [mediaMap, trendingAnime]);

  const activeHero = heroItems[heroIdx % Math.max(1, heroItems.length)] ?? heroItems[0];
  const heroEntry = activeHero ? getEntryForMedia(activeHero.id) : undefined;
  const heroHue = activeHero?.accentColor || 'var(--k-accent)';

  const continueWatching = useMemo(
    () =>
      entries
        .filter((e) => e.status === 'watching')
        .map((e) => ({ entry: e, media: e.media ?? mediaMap[e.mediaId] }))
        .filter((x): x is { entry: typeof x.entry; media: MediaItem } => Boolean(x.media)),
    [entries, mediaMap],
  );

  const trendingCatalog = useMemo(() => {
    const source = trendingAnime.length > 0 ? trendingAnime : Object.values(mediaMap);
    return dedupeMedia(source);
  }, [mediaMap, trendingAnime]);

  const visibleTrendingIds = useMemo(
    () => new Set(trendingCatalog.slice(0, 12).map((m) => m.id)),
    [trendingCatalog],
  );

  const seasonalCatalog = useMemo(() => {
    const source =
      seasonalAnime.length > 0
        ? seasonalAnime
        : Object.values(mediaMap).filter(
            (m) => m.airingStatus === 'RELEASING' || (m.releaseYear ?? 0) >= 2024,
          );
    const unique = dedupeMedia(source);
    if (selectedGenre === 'All') {
      const filtered = unique.filter((m) => !visibleTrendingIds.has(m.id));
      return filtered.length > 0 ? filtered : unique;
    }
    return unique;
  }, [mediaMap, seasonalAnime, selectedGenre, visibleTrendingIds]);

  const topRatedCatalog = useMemo(() => {
    const source =
      topRatedAnime.length > 0
        ? topRatedAnime
        : [...Object.values(mediaMap)].sort(
            (a, b) => (b.externalScore ?? 0) - (a.externalScore ?? 0),
          );
    return dedupeMedia(source);
  }, [mediaMap, topRatedAnime]);

  const displayedCatalog = useMemo(() => {
    const raw =
      activeTab === 'trending'
        ? trendingCatalog
        : activeTab === 'seasonal'
          ? seasonalCatalog
          : topRatedCatalog;

    const genreFiltered =
      selectedGenre === 'All'
        ? raw
        : raw.filter((item) =>
            item.genres.some((g) => g.toLowerCase() === selectedGenre.toLowerCase()),
          );

    return genreFiltered.slice(0, 12);
  }, [activeTab, seasonalCatalog, selectedGenre, topRatedCatalog, trendingCatalog]);

  const topAiringSideList = useMemo(() => {
    const trackedIds = new Set(entries.map((e) => e.mediaId));
    const list: Array<{
      mediaId: string;
      title: string;
      episode: number | null;
      airingAt: string | null;
      bannerUrl: string | null;
      accentColor: string | null;
      score: number | null;
      format: string | null;
      isTracked: boolean;
    }> = [];
    const seen = new Set<string>();

    for (const slot of airingSchedule) {
      if (seen.has(slot.mediaId)) continue;
      seen.add(slot.mediaId);
      const cached = mediaMap[slot.mediaId];
      list.push({
        mediaId: slot.mediaId,
        title: slot.title,
        episode: slot.episode,
        airingAt: slot.airingAt,
        bannerUrl: cached?.backdropUrl ?? cached?.posterUrl ?? slot.posterUrl,
        accentColor: cached?.accentColor ?? null,
        score: cached?.externalScore ?? null,
        format: cached?.format ?? 'TV',
        isTracked: trackedIds.has(slot.mediaId),
      });
    }

    const fallbackReleasing = dedupeMedia([
      ...continueWatching.filter((x) => x.media.nextAiringAt || x.media.airingStatus === 'RELEASING').map((x) => x.media),
      ...trendingAnime.filter((m) => m.airingStatus === 'RELEASING' || Boolean(m.nextAiringAt)),
      ...seasonalAnime.filter((m) => m.airingStatus === 'RELEASING' || Boolean(m.nextAiringAt)),
      ...Object.values(mediaMap).filter((m) => m.airingStatus === 'RELEASING' || Boolean(m.nextAiringAt)),
    ]);

    for (const media of fallbackReleasing) {
      if (seen.has(media.id)) continue;
      seen.add(media.id);
      list.push({
        mediaId: media.id,
        title: media.title,
        episode: media.nextAiringEp ?? null,
        airingAt: media.nextAiringAt ?? null,
        bannerUrl: media.backdropUrl ?? media.posterUrl,
        accentColor: media.accentColor ?? null,
        score: media.externalScore ?? null,
        format: media.format ?? 'TV',
        isTracked: trackedIds.has(media.id),
      });
    }

    return list.slice(0, 8);
  }, [airingSchedule, continueWatching, entries, mediaMap, seasonalAnime, trendingAnime]);

  return (
    <div className="space-y-8">
      {/* Miruro × Liquid Cinema Hero Spotlight */}
      {activeHero && (
        <section className="relative overflow-hidden rounded-[22px] border border-[var(--k-border)] min-h-[370px] sm:min-h-[430px] flex items-end bg-[var(--k-bg)]">
          <div className="absolute inset-0">
            <PosterArtwork
              mediaId={activeHero.id}
              title={activeHero.title}
              imageUrl={activeHero.backdropUrl ?? activeHero.posterUrl}
              landscape
            />
          </div>
          <div className="absolute inset-0 hero-vignette" />

          <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3.5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 font-bold uppercase tracking-wider text-white">
                  {activeHero.format ?? 'TV'}
                </span>
                {activeHero.totalUnits != null && (
                  <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 font-semibold text-[var(--k-text)] tabular-nums">
                    {activeHero.totalUnits} EP
                  </span>
                )}
                {(heroEntry?.score ?? activeHero.externalScore) != null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-amber-300 font-semibold tabular-nums">
                    <Star className="w-3 h-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                    {(heroEntry?.score ?? activeHero.externalScore)?.toFixed(1)}
                  </span>
                )}
                {activeHero.runtimeMins != null && (
                  <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[var(--k-text-2)] tabular-nums">
                    {activeHero.runtimeMins}m
                  </span>
                )}
                {isDemoMode && (
                  <span className="px-2.5 py-1 rounded-full bg-[var(--k-accent-soft)] border border-[var(--k-accent)]/30 text-[11px] font-medium text-[var(--k-accent)]">
                    Live AniList
                  </span>
                )}
              </div>

              <h1
                className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06]"
                style={{
                  backgroundImage: `linear-gradient(45deg, ${heroHue}, #ffffff)`,
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  backgroundClip: 'text',
                }}
              >
                {activeHero.title}
              </h1>

              {activeHero.synopsis && (
                <p className="text-xs sm:text-sm text-[var(--k-text-2)] leading-relaxed line-clamp-2 max-w-xl">
                  {activeHero.synopsis}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void incrementEntryProgress(activeHero, 1)}
                  className="px-5 py-2.5 rounded-full bg-[var(--k-accent-solid)] hover:opacity-90 text-white text-xs sm:text-sm font-semibold transition cursor-pointer tabular-nums shadow-lg"
                >
                  +1 Ep ({heroEntry?.progress ?? 0}/{activeHero.totalUnits ?? '?'})
                </button>
                <Link
                  href={toTitleHref(activeHero.id)}
                  className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 text-white text-xs sm:text-sm font-medium transition"
                >
                  Details →
                </Link>
              </div>
            </div>

            {/* 01 / 02 / 03 Slide Switcher Pills */}
            <div className="flex items-center gap-2 self-start lg:self-end">
              {heroItems.map((item, idx) => {
                const active = idx === heroIdx % heroItems.length;
                const slideNum = String(idx + 1).padStart(2, '0');
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    aria-label={`Spotlight ${slideNum}: ${item.title}`}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-white text-[#07090F] shadow-md'
                        : 'bg-black/45 backdrop-blur-md text-[var(--k-text-2)] border border-white/15 hover:border-white/35 hover:text-white'
                    }`}
                  >
                    <span>{slideNum}</span>
                    {active && (
                      <span className="hidden sm:inline font-sans font-semibold max-w-[110px] truncate">
                        {item.title}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Edge-Faded Genre Strip */}
      <section aria-label="Genre filter" className="relative">
        <div className="genre-fade-mask flex items-center gap-2 overflow-x-auto no-scrollbar px-3 py-1">
          {GENRES.map((genre) => {
            const active = selectedGenre === genre;
            return (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-[var(--k-accent-solid)] border-transparent text-white font-semibold shadow-sm'
                    : 'bg-[var(--k-surface)] border-[var(--k-border)] text-[var(--k-text-2)] hover:text-[var(--k-text)] hover:border-[var(--k-accent)]/50'
                }`}
              >
                {genre}
              </button>
            );
          })}
        </div>
      </section>

      {/* Asymmetric 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Tabbed Catalog Grid */}
        <div className="lg:col-span-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Anime catalog tabs"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--k-surface)] border border-[var(--k-border)]"
            >
              {(
                [
                  { id: 'trending', label: 'TRENDING' },
                  { id: 'seasonal', label: 'SEASONAL' },
                  { id: 'topRated', label: 'TOP RATED' },
                ] as const
              ).map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold tracking-wider transition cursor-pointer ${
                      active
                        ? 'bg-[var(--k-accent-solid)] text-white shadow-sm'
                        : 'text-[var(--k-text-2)] hover:text-[var(--k-text)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <span className="text-xs text-[var(--k-text-3)] tabular-nums">
              {displayedCatalog.length} titles
              {selectedGenre !== 'All' ? ` · ${selectedGenre}` : ''}
            </span>
          </div>

          {displayedCatalog.length === 0 ? (
            <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-3">
              <p className="text-sm text-[var(--k-text-2)]">
                No titles found for <span className="font-semibold text-[var(--k-text)]">{selectedGenre}</span> in this tab.
              </p>
              <button
                type="button"
                onClick={() => setSelectedGenre('All')}
                className="px-4 py-2 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer"
              >
                Show All Genres
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
              {displayedCatalog.map((item) => {
                const entry = getEntryForMedia(item.id);
                const score = entry?.score ?? item.externalScore;
                const hue = item.accentColor || 'var(--k-accent)';
                return (
                  <div
                    key={item.id}
                    className="m-grid-card group flex flex-col gap-2"
                    style={{ '--hover-hue': hue } as React.CSSProperties}
                  >
                    <div className="relative aspect-[2/3] rounded-[var(--k-radius)] overflow-hidden border border-[var(--k-border)] bg-[var(--k-surface)]">
                      <Link href={toTitleHref(item.id)} className="block h-full w-full">
                        <PosterArtwork
                          mediaId={item.id}
                          title={item.title}
                          imageUrl={item.posterUrl}
                          className="m-poster-img"
                        />
                      </Link>

                      {/* Top-left format + episode capsule */}
                      <span className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-sm text-[10px] font-bold uppercase tracking-wider text-white tabular-nums">
                        {item.format ?? 'TV'}
                        {item.totalUnits ? ` · ${item.totalUnits} EP` : ''}
                      </span>

                      {/* Top-right frosted quick-track + button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          openQuickTrack(item, entry);
                        }}
                        aria-label={entry ? `Edit ${item.title}` : `Track ${item.title}`}
                        title={entry ? `Tracked (${entry.progress}/${item.totalUnits ?? '?'})` : 'Quick Track'}
                        className="m-hover-plus absolute top-2.5 right-2.5 z-10 w-8 h-8 rounded-full bg-black/65 hover:bg-[var(--k-accent-solid)] backdrop-blur-md border border-white/20 text-white flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>

                      {/* Center play badge */}
                      <Link
                        href={toTitleHref(item.id)}
                        aria-label={`Open ${item.title}`}
                        className="m-hover-play pointer-events-none absolute inset-0 flex items-center justify-center"
                      >
                        <span className="w-11 h-11 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow-xl">
                          <Play className="w-4 h-4 fill-white ml-0.5" aria-hidden="true" />
                        </span>
                      </Link>

                      {/* Bottom score / status bar */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/85 via-black/40 to-transparent flex items-center justify-between gap-1.5 text-[11px]">
                        {score != null ? (
                          <span className="font-semibold text-amber-300 tabular-nums">
                            ★ {score.toFixed(1)}
                          </span>
                        ) : (
                          <span className="text-slate-300">{item.releaseYear ?? '—'}</span>
                        )}
                        {entry && (
                          <span
                            className="px-1.5 py-0.5 rounded bg-black/60 font-semibold tabular-nums"
                            style={{ color: STATUS_META[entry.status].color }}
                          >
                            {entry.progress}/{item.totalUnits ?? '?'}
                          </span>
                        )}
                      </div>
                    </div>

                    <Link
                      href={toTitleHref(item.id)}
                      className="text-xs sm:text-sm font-semibold leading-snug line-clamp-1 m-card-title"
                    >
                      {item.title}
                    </Link>
                    <div className="text-[11px] text-[var(--k-text-2)] line-clamp-1">
                      {item.genres.slice(0, 2).join(' · ') || `${item.releaseYear ?? 'Anime'}`}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Continue Watching + TOP AIRING SideList */}
        <aside className="lg:col-span-4 space-y-6">
          {continueWatching.length > 0 && (
            <section className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--k-text-2)]">
                  Continue Watching
                </h2>
                <Link
                  href="/library"
                  className="text-xs font-semibold text-[var(--k-accent)] hover:underline"
                >
                  Library →
                </Link>
              </div>
              <div className="space-y-2.5">
                {continueWatching.slice(0, 4).map(({ entry, media }) => {
                  const total = media.totalUnits ?? Math.max(1, entry.progress);
                  const pct = Math.min(100, Math.round((entry.progress / total) * 100));
                  return (
                    <div
                      key={entry.id}
                      className="rounded-xl bg-[var(--k-alt)] border border-[var(--k-border)] p-2.5 flex items-center gap-3"
                    >
                      <Link
                        href={toTitleHref(media.id)}
                        className="w-11 h-14 rounded-lg overflow-hidden border border-[var(--k-border)] shrink-0 block"
                      >
                        <PosterArtwork
                          mediaId={media.id}
                          title={media.title}
                          imageUrl={media.posterUrl}
                        />
                      </Link>
                      <Link href={toTitleHref(media.id)} className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-semibold truncate text-[var(--k-text)]">
                          {media.title}
                        </div>
                        <div className="text-[11px] text-[var(--k-text-2)] tabular-nums mt-0.5">
                          EP {entry.progress} / {media.totalUnits ?? '?'}
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[var(--k-subtle)] mt-1.5 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[var(--k-accent)] transition-all duration-300"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </Link>
                      <button
                        type="button"
                        onClick={() => void incrementEntryProgress(media, 1)}
                        aria-label={`Add one episode to ${media.title}`}
                        className="shrink-0 w-9 h-9 rounded-full bg-[var(--k-accent-solid)] hover:opacity-90 text-white text-xs font-bold flex items-center justify-center cursor-pointer tabular-nums"
                      >
                        +1
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Miruro TOP AIRING SideList */}
          <section className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--k-text)]">
                <ChevronRight className="w-3.5 h-3.5 text-[var(--k-accent)]" aria-hidden="true" />
                TOP AIRING
              </h2>
              <Link
                href="/schedule"
                className="text-xs font-semibold text-[var(--k-accent)] hover:underline"
              >
                Schedule →
              </Link>
            </div>

            <div className="space-y-2.5">
              {topAiringSideList.map((item) => {
                const countdown = formatCountdown(item.airingAt, nowMs);
                const sideHue = item.accentColor || 'var(--k-accent)';
                return (
                  <Link
                    key={item.mediaId}
                    href={toTitleHref(item.mediaId)}
                    style={{ '--side-hue': sideHue } as React.CSSProperties}
                    className="m-side-card block rounded-xl bg-[var(--k-alt)] border border-[var(--k-border)] hover:border-[var(--k-accent)]/50 p-3"
                  >
                    {item.bannerUrl && (
                      <div className="m-side-banner">
                        <img
                          src={item.bannerUrl}
                          alt=""
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                    <div className="relative z-10 space-y-1.5 max-w-[78%]">
                      <div className="flex items-center gap-2 text-[11px] font-mono">
                        <span
                          aria-hidden="true"
                          className="w-2 h-2 rounded-full bg-[#aaff00] shadow-[0_0_8px_#aaff00] shrink-0"
                        />
                        <span className="font-semibold text-[#aaff00]">
                          {item.episode ? `EP ${item.episode}` : 'AIRING'}
                        </span>
                        {countdown && (
                          <span className="text-[var(--k-text-2)] tabular-nums truncate">
                            {countdown}
                          </span>
                        )}
                      </div>

                      <div className="text-xs sm:text-sm font-semibold line-clamp-1 m-side-title">
                        {item.title}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-[var(--k-text-3)] tabular-nums">
                        <span>{item.format ?? 'TV'}</span>
                        {item.score != null && (
                          <span className="text-amber-300 font-semibold">
                            ★ {item.score.toFixed(1)}
                          </span>
                        )}
                        {item.isTracked && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--k-accent-soft)] text-[var(--k-accent)] font-sans font-semibold text-[10px]">
                            Tracked
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
