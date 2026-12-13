'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, Check, Plus, SlidersHorizontal, Sparkles, Star } from 'lucide-react';
import type { MediaItem } from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import {
  DEMO_ANCHOR_MS,
  formatCountdown,
  STATUS_META,
  toProfileHref,
  toTitleHref,
} from '@/lib/status';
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
    isConfigured,
    isDemoMode,
    authUserId,
    profile,
    entries,
    mediaMap,
    stats,
    heatmap,
    trendingAnime,
    seasonalAnime,
    topRatedAnime,
    airingSchedule,
    incrementEntryProgress,
    openQuickTrack,
    getEntryForMedia,
  } = useKiroku();

  const hasAccount = Boolean(authUserId) || isDemoMode;

  const [heroIdx, setHeroIdx] = useState(0);
  const [activeTab, setActiveTab] = useState<CatalogTab>('trending');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [nowMs, setNowMs] = useState(DEMO_ANCHOR_MS);

  useEffect(() => {
    if (mounted) setNowMs(Date.now());
  }, [mounted]);

  const continueWatching = useMemo(
    () =>
      entries
        .filter((e) => e.status === 'watching')
        .map((e) => ({ entry: e, media: e.media ?? mediaMap[e.mediaId] }))
        .filter((x): x is { entry: typeof x.entry; media: MediaItem } => Boolean(x.media)),
    [entries, mediaMap],
  );

  // Command-Center Hero prioritizes up to 2 Up-Next watching titles + live trending
  const heroItems = useMemo<MediaItem[]>(() => {
    const watchingMedia = continueWatching
      .map((x) => x.media)
      .filter((m) => Boolean(m.backdropUrl || m.posterUrl))
      .slice(0, 2);

    const liveTrending = dedupeMedia(trendingAnime).filter((m) =>
      Boolean(m.backdropUrl || m.posterUrl),
    );

    const combined = dedupeMedia([...watchingMedia, ...liveTrending, ...Object.values(mediaMap)]);
    const withArt = combined.filter((m) => Boolean(m.backdropUrl || m.posterUrl));
    if (withArt.length >= 3) return withArt.slice(0, 3);
    return combined.slice(0, 3);
  }, [continueWatching, mediaMap, trendingAnime]);

  const activeHero = heroItems[heroIdx % Math.max(1, heroItems.length)] ?? heroItems[0];
  const heroEntry = activeHero ? getEntryForMedia(activeHero.id) : undefined;
  const heroHue = activeHero?.accentColor || 'var(--k-accent)';
  const heroTotal = activeHero?.totalUnits ?? Math.max(1, heroEntry?.progress ?? 1);
  const heroPct = heroEntry ? Math.min(100, Math.round((heroEntry.progress / heroTotal) * 100)) : 0;

  // Mini 14-day Taste Pulse bars
  const last14Days = useMemo(() => heatmap.weeks.flat().slice(-14), [heatmap.weeks]);
  const maxDayEps = Math.max(1, ...last14Days.map((d) => d.episodes));
  const last14TotalEps = last14Days.reduce((sum, d) => sum + d.episodes, 0);

  // Upcoming Airing Timeline (tracked shows first, max 5 crisp rows)
  const airingTimeline = useMemo(() => {
    const trackedIds = new Set(entries.map((e) => e.mediaId));
    const slots: Array<{
      mediaId: string;
      title: string;
      episode: number | null;
      airingAt: string | null;
      isTracked: boolean;
    }> = [];
    const seen = new Set<string>();

    for (const s of airingSchedule) {
      if (seen.has(s.mediaId)) continue;
      seen.add(s.mediaId);
      slots.push({
        mediaId: s.mediaId,
        title: s.title,
        episode: s.episode,
        airingAt: s.airingAt,
        isTracked: trackedIds.has(s.mediaId),
      });
    }

    const releasingFallback = dedupeMedia([
      ...continueWatching.map((x) => x.media),
      ...trendingAnime,
      ...seasonalAnime,
      ...Object.values(mediaMap),
    ]).filter((m) => Boolean(m.nextAiringAt || m.airingStatus === 'RELEASING'));

    for (const m of releasingFallback) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      slots.push({
        mediaId: m.id,
        title: m.title,
        episode: m.nextAiringEp ?? null,
        airingAt: m.nextAiringAt ?? null,
        isTracked: trackedIds.has(m.id),
      });
    }

    return slots
      .sort((a, b) => Number(b.isTracked) - Number(a.isTracked))
      .slice(0, 5);
  }, [airingSchedule, continueWatching, entries, mediaMap, seasonalAnime, trendingAnime]);

  // Catalog Shelf (full-width tracker grid, strictly deduplicated)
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

  return (
    <div className="space-y-9">
      {/* 1. Command-Center Bento: Left Spotlight/Up-Next Hero + Right Taste Pulse & Airing Timeline */}
      <section
        aria-label="Watch Command Center"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        {/* Left 8 cols: Up Next / Spotlight Hero */}
        {activeHero && (
          <div className="lg:col-span-8 relative overflow-hidden rounded-[20px] border border-[var(--k-border)] min-h-[370px] sm:min-h-[420px] flex flex-col justify-between bg-[var(--k-bg)]">
            <div className="absolute inset-0">
              <PosterArtwork
                mediaId={activeHero.id}
                title={activeHero.title}
                imageUrl={activeHero.backdropUrl ?? activeHero.posterUrl}
                landscape
              />
            </div>
            <div className="absolute inset-0 hero-vignette" />

            {/* Top Hero Bar: Tracker Context + Slide Switcher */}
            <div className="relative z-10 p-5 sm:p-7 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span
                  className={`px-2.5 py-1 rounded-full border backdrop-blur-md font-semibold uppercase tracking-wider ${
                    heroEntry?.status === 'watching'
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : 'bg-white/10 border-white/15 text-white'
                  }`}
                >
                  {heroEntry?.status === 'watching' ? 'Up Next · Watching' : 'Spotlight'}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-[var(--k-text-2)]">
                  {activeHero.format ?? 'TV'}
                  {activeHero.totalUnits ? ` · ${activeHero.totalUnits} EP` : ''}
                </span>
                {(heroEntry?.score ?? activeHero.externalScore) != null && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/45 backdrop-blur-md border border-white/10 text-amber-300 font-semibold">
                    <Star className="w-3 h-3 fill-amber-300 text-amber-300" aria-hidden="true" />
                    {(heroEntry?.score ?? activeHero.externalScore)?.toFixed(1)}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {heroItems.map((item, idx) => {
                  const active = idx === heroIdx % heroItems.length;
                  const num = String(idx + 1).padStart(2, '0');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setHeroIdx(idx)}
                      aria-label={`Spotlight ${num}: ${item.title}`}
                      className={`px-2.5 py-1 rounded-full text-xs font-mono font-semibold transition cursor-pointer ${
                        active
                          ? 'bg-white text-[#07090F] shadow-sm'
                          : 'bg-black/45 backdrop-blur-md text-[var(--k-text-2)] border border-white/15 hover:text-white'
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Hero Content */}
            <div className="relative z-10 p-5 sm:p-8 pt-0 space-y-3.5 max-w-2xl">
              {activeHero.studiosOrNetworks?.[0] && (
                <div className="text-xs font-mono uppercase tracking-wider text-[var(--k-text-2)]">
                  {activeHero.studiosOrNetworks[0]}
                  {activeHero.releaseYear ? ` · ${activeHero.releaseYear}` : ''}
                </div>
              )}

              <h1
                className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.05]"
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

              {heroEntry && (
                <div className="max-w-sm space-y-1.5 pt-0.5">
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--k-text-2)]">
                    <span>{STATUS_META[heroEntry.status].label}</span>
                    <span>
                      EP {heroEntry.progress} / {activeHero.totalUnits ?? '?'}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--k-accent)] transition-all duration-300"
                      style={{ width: `${heroPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void incrementEntryProgress(activeHero, 1)}
                  className="px-5 py-2.5 rounded-full bg-[var(--k-accent-solid)] hover:opacity-90 text-white text-xs sm:text-sm font-semibold transition cursor-pointer tabular-nums shadow-lg"
                >
                  +1 Ep ({heroEntry?.progress ?? 0}/{activeHero.totalUnits ?? '?'})
                </button>
                <button
                  type="button"
                  onClick={() => openQuickTrack(activeHero, heroEntry)}
                  className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/15 text-white text-xs sm:text-sm font-medium transition cursor-pointer"
                >
                  Quick Track
                </button>
                <Link
                  href={toTitleHref(activeHero.id)}
                  className="px-4 py-2.5 rounded-full bg-black/40 hover:bg-white/15 backdrop-blur-md border border-white/15 text-[var(--k-text)] text-xs sm:text-sm font-medium transition"
                >
                  Details →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Right 4 cols: Two Stacked Bento Command Tiles */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          {/* Tile A: Taste Pulse (Account Chronicle or Sign-In Prompt) */}
          {!hasAccount && isConfigured ? (
            <div className="bento-tile rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-[var(--k-accent)] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--k-text)]">
                    Your Watch Chronicle
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-[var(--k-alt)] border border-[var(--k-border)] text-[10px] font-mono text-[var(--k-text-2)]">
                  Synced
                </span>
              </div>

              <p className="text-xs sm:text-sm text-[var(--k-text-2)] leading-relaxed">
                Track episodes in one click, curate themed collections, and share your 52-week
                anime heatmap across web &amp; mobile.
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href="/login"
                  className="px-4 py-2 rounded-full bg-[var(--k-accent-solid)] hover:opacity-90 text-white text-xs font-semibold transition"
                >
                  Sign In / Create Account →
                </Link>
                <Link
                  href={toProfileHref('hello')}
                  className="px-3.5 py-2 rounded-full bg-[var(--k-alt)] border border-[var(--k-border)] text-xs font-medium text-[var(--k-text-2)] hover:text-[var(--k-text)] transition"
                >
                  Sample (@hello)
                </Link>
              </div>
            </div>
          ) : (
            <div className="bento-tile rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Sparkles className="w-4 h-4 text-[var(--k-accent)] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--k-text)]">
                    Taste Pulse
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--k-accent-soft)] text-[var(--k-accent)] text-[11px] font-mono truncate">
                    @{profile.username}
                  </span>
                </div>
                <Link
                  href={toProfileHref(profile.username)}
                  className="text-xs font-semibold text-[var(--k-accent)] hover:underline shrink-0"
                >
                  Chronicle →
                </Link>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[var(--k-alt)] border border-[var(--k-border)] p-3">
                  <div className="text-[10px] font-mono uppercase text-[var(--k-text-3)]">Watching</div>
                  <div className="text-xl font-bold tabular-nums mt-0.5 text-[var(--k-text)]">
                    {stats.watchingTitles}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-alt)] border border-[var(--k-border)] p-3">
                  <div className="text-[10px] font-mono uppercase text-[var(--k-text-3)]">Completed</div>
                  <div className="text-xl font-bold tabular-nums mt-0.5 text-[var(--k-text)]">
                    {stats.completedTitles}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--k-alt)] border border-[var(--k-border)] p-3">
                  <div className="text-[10px] font-mono uppercase text-[var(--k-text-3)]">Mean</div>
                  <div className="text-xl font-bold tabular-nums mt-0.5 text-[var(--k-accent)]">
                    {stats.meanScore != null ? stats.meanScore.toFixed(1) : '—'}
                  </div>
                </div>
              </div>

              {/* 14-Day Watch Velocity Sparkline */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[var(--k-text-2)]">
                  <span>14-day watch activity</span>
                  <span className="font-mono tabular-nums text-[var(--k-text)]">
                    {last14TotalEps} ep {isDemoMode ? '· Demo' : ''}
                  </span>
                </div>
                <div className="flex items-end gap-1 h-9 pt-1">
                  {last14Days.map((day) => {
                    const pct =
                      day.episodes === 0 ? 14 : Math.max(24, Math.round((day.episodes / maxDayEps) * 100));
                    return (
                      <div
                        key={day.date}
                        title={`${day.date}: ${day.episodes} ep`}
                        className="flex-1 h-full flex items-end"
                      >
                        <div
                          className="w-full rounded-sm transition-all"
                          style={{
                            height: `${pct}%`,
                            backgroundColor: day.episodes > 0 ? 'var(--k-accent)' : 'var(--k-subtle)',
                            opacity: day.episodes > 0 ? 0.9 : 0.75,
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tile B: Weekly Airing Timeline */}
          <div className="bento-tile flex-1 rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[var(--k-accent)]" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--k-text)]">
                  Airing Timeline
                </span>
              </div>
              <Link
                href="/schedule"
                className="text-xs font-semibold text-[var(--k-accent)] hover:underline"
              >
                Schedule →
              </Link>
            </div>

            <div className="divide-y divide-[var(--k-border)]/70">
              {airingTimeline.map((slot) => {
                const countdown = formatCountdown(slot.airingAt, nowMs);
                return (
                  <Link
                    key={slot.mediaId}
                    href={toTitleHref(slot.mediaId)}
                    className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3 group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        aria-hidden="true"
                        className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          slot.isTracked
                            ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                            : 'bg-[var(--k-text-3)]'
                        }`}
                      />
                      <span className="text-xs font-medium text-[var(--k-text)] group-hover:text-[var(--k-accent)] truncate transition">
                        {slot.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[11px] tabular-nums">
                      {slot.episode != null && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--k-alt)] border border-[var(--k-border)] text-[var(--k-text-2)]">
                          E{slot.episode}
                        </span>
                      )}
                      <span className="text-[var(--k-text-3)] w-16 text-right">
                        {countdown ?? 'TBA'}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 2. Active Watch Deck */}
      {continueWatching.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-[var(--k-text)]">
              Continue Watching
            </h2>
            <Link
              href="/library"
              className="text-xs font-semibold text-[var(--k-accent)] hover:underline"
            >
              Open Library →
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {continueWatching.slice(0, 4).map(({ entry, media }) => {
              const total = media.totalUnits ?? Math.max(1, entry.progress);
              const pct = Math.min(100, Math.round((entry.progress / total) * 100));
              const countdown = formatCountdown(media.nextAiringAt, nowMs);
              return (
                <div
                  key={entry.id}
                  className="bento-tile rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-3 flex items-center gap-3"
                >
                  <Link
                    href={toTitleHref(media.id)}
                    className="w-12 h-[68px] rounded-lg overflow-hidden border border-[var(--k-border)] shrink-0 block"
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
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--k-text-2)] tabular-nums mt-0.5">
                      <span>
                        EP {entry.progress}/{media.totalUnits ?? '?'}
                      </span>
                      {countdown && (
                        <span className="text-emerald-400 truncate">· {countdown}</span>
                      )}
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--k-subtle)] mt-2 overflow-hidden">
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

      {/* 3. Full-Width Discovery & Tracking Catalog */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Anime catalog tabs"
              className="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--k-surface)] border border-[var(--k-border)]"
            >
              {(
                [
                  { id: 'trending', label: 'Trending' },
                  { id: 'seasonal', label: 'This Season' },
                  { id: 'topRated', label: 'Top Rated' },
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
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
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

            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--k-surface)] border border-[var(--k-border)] text-xs text-[var(--k-text-2)]">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--k-accent)]" aria-hidden="true" />
              <select
                aria-label="Filter by genre"
                value={selectedGenre}
                onChange={(e) => setSelectedGenre(e.target.value)}
                className="bg-transparent text-xs font-medium text-[var(--k-text)] focus:outline-none cursor-pointer"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g} className="bg-[var(--k-surface)] text-[var(--k-text)]">
                    {g === 'All' ? 'All Genres' : g}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <span className="text-xs font-mono text-[var(--k-text-3)] tabular-nums">
            {displayedCatalog.length} anime
            {selectedGenre !== 'All' ? ` · ${selectedGenre}` : ''}
          </span>
        </div>

        {displayedCatalog.length === 0 ? (
          <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-3">
            <p className="text-sm text-[var(--k-text-2)]">
              No titles found for <span className="font-semibold text-[var(--k-text)]">{selectedGenre}</span> in this shelf.
            </p>
            <button
              type="button"
              onClick={() => setSelectedGenre('All')}
              className="px-4 py-2 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer"
            >
              Reset Genre Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {displayedCatalog.map((item) => {
              const entry = getEntryForMedia(item.id);
              const score = entry?.score ?? item.externalScore;
              const hue = item.accentColor || 'var(--k-accent)';
              return (
                <div
                  key={item.id}
                  className="k-poster-card group flex flex-col gap-2"
                  style={{ '--hover-hue': hue } as React.CSSProperties}
                >
                  <div className="relative aspect-[2/3] rounded-[var(--k-radius)] overflow-hidden border border-[var(--k-border)] bg-[var(--k-surface)]">
                    <Link href={toTitleHref(item.id)} className="block h-full w-full">
                      <PosterArtwork
                        mediaId={item.id}
                        title={item.title}
                        imageUrl={item.posterUrl}
                        className="k-poster-img"
                      />
                    </Link>

                    {/* Top-left Tracker Status Badge (when tracked) OR Format Badge */}
                    {entry ? (
                      <span
                        className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-sm text-[10px] font-mono font-semibold tabular-nums"
                        style={{ color: STATUS_META[entry.status].color }}
                      >
                        {STATUS_META[entry.status].icon} {entry.progress}/{item.totalUnits ?? '?'}
                      </span>
                    ) : (
                      <span className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-[10px] font-mono font-semibold uppercase text-slate-200 tabular-nums">
                        {item.format ?? 'TV'}
                      </span>
                    )}

                    {/* Top-right Quick-Track Toggle */}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        openQuickTrack(item, entry);
                      }}
                      aria-label={entry ? `Edit ${item.title}` : `Track ${item.title}`}
                      title={entry ? `Update (${entry.progress}/${item.totalUnits ?? '?'})` : 'Track Anime'}
                      className={`k-quick-track absolute top-2 right-2 z-10 w-8 h-8 rounded-full backdrop-blur-md border text-white flex items-center justify-center cursor-pointer ${
                        entry
                          ? 'opacity-100 bg-[var(--k-accent-solid)]/90 border-white/25'
                          : 'bg-black/65 hover:bg-[var(--k-accent-solid)] border-white/20'
                      }`}
                    >
                      {entry ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>

                    {/* Bottom Telemetry Bar */}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black/85 via-black/35 to-transparent flex items-center justify-between gap-1.5 text-[11px] font-mono">
                      <span className="text-amber-300 font-semibold tabular-nums">
                        {score != null ? `★ ${score.toFixed(1)}` : item.releaseYear ?? '—'}
                      </span>
                      <span className="text-slate-300 tabular-nums">
                        {item.totalUnits ? `${item.totalUnits} ep` : item.releaseYear ?? ''}
                      </span>
                    </div>
                  </div>

                  <Link
                    href={toTitleHref(item.id)}
                    className="text-xs sm:text-sm font-semibold leading-snug line-clamp-1 k-card-title"
                  >
                    {item.title}
                  </Link>
                  <div className="text-[11px] text-[var(--k-text-2)] line-clamp-1">
                    {item.genres.slice(0, 2).join(' · ') || item.releaseYear || 'Anime'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
