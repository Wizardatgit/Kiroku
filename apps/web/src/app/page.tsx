'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { MediaItem } from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { DEMO_ANCHOR_MS, formatCountdown, STATUS_META, toTitleHref } from '@/lib/status';
import { PosterArtwork } from '@/components/PosterArtwork';

export default function DiscoverPage() {
  const {
    mounted,
    entries,
    mediaMap,
    trendingAnime,
    seasonalAnime,
    airingSchedule,
    incrementEntryProgress,
    getEntryForMedia,
    isDemoMode,
  } = useKiroku();

  const [heroIdx, setHeroIdx] = useState(0);
  const [nowMs, setNowMs] = useState(DEMO_ANCHOR_MS);

  useEffect(() => {
    if (mounted) setNowMs(Date.now());
  }, [mounted]);

  const heroItems = useMemo<MediaItem[]>(() => {
    const preferredIds = ['anilist:176496', 'anilist:154587', 'anilist:161645'];
    const seeded = preferredIds
      .map((id) => mediaMap[id])
      .filter((m): m is MediaItem => Boolean(m));
    if (trendingAnime.length > 0 && seeded.length > 0) {
      return [trendingAnime[0], seeded[1] ?? trendingAnime[1], seeded[2] ?? trendingAnime[2]].filter(
        Boolean,
      );
    }
    return seeded.length > 0 ? seeded : Object.values(mediaMap).slice(0, 3);
  }, [mediaMap, trendingAnime]);

  const activeHero = heroItems[heroIdx % Math.max(1, heroItems.length)] ?? heroItems[0];
  const heroEntry = activeHero ? getEntryForMedia(activeHero.id) : undefined;

  const continueWatching = useMemo(
    () =>
      entries
        .filter((e) => e.status === 'watching')
        .map((e) => ({ entry: e, media: e.media ?? mediaMap[e.mediaId] }))
        .filter((x): x is { entry: typeof x.entry; media: MediaItem } => Boolean(x.media)),
    [entries, mediaMap],
  );

  const countdownStrip = useMemo(() => {
    const trackedIds = new Set(entries.map((e) => e.mediaId));
    const fromSchedule = airingSchedule.map((a) => ({
      mediaId: a.mediaId,
      title: a.title,
      episode: a.episode,
      airingAt: a.airingAt,
      isTracked: trackedIds.has(a.mediaId),
    }));

    const localAiring = continueWatching
      .filter((x) => x.media.nextAiringAt)
      .map((x) => ({
        mediaId: x.media.id,
        title: x.media.title,
        episode: x.media.nextAiringEp ?? x.entry.progress + 1,
        airingAt: x.media.nextAiringAt as string,
        isTracked: true,
      }));

    const merged = new Map<string, (typeof localAiring)[number]>();
    for (const item of [...localAiring, ...fromSchedule]) {
      if (!merged.has(item.mediaId)) merged.set(item.mediaId, item);
    }

    return Array.from(merged.values())
      .sort((a, b) => Number(b.isTracked) - Number(a.isTracked))
      .slice(0, 10);
  }, [airingSchedule, continueWatching, entries]);

  const animeRail = useMemo(() => {
    if (trendingAnime.length > 0) return trendingAnime.slice(0, 6);
    return Object.values(mediaMap).slice(0, 6);
  }, [mediaMap, trendingAnime]);

  const seasonalRail = useMemo(() => {
    if (seasonalAnime.length > 0) return seasonalAnime.slice(0, 6);
    return Object.values(mediaMap)
      .filter((m) => m.airingStatus === 'RELEASING' || (m.releaseYear ?? 0) >= 2024)
      .slice(0, 6);
  }, [mediaMap, seasonalAnime]);

  return (
    <div className="space-y-9">
      {activeHero && (
        <section className="relative overflow-hidden rounded-3xl border border-[var(--k-border)] min-h-[360px] sm:min-h-[420px] flex items-end bg-[#0A0B0E]">
          <div className="absolute inset-0">
            <PosterArtwork
              mediaId={activeHero.id}
              title={activeHero.title}
              imageUrl={activeHero.backdropUrl ?? activeHero.posterUrl}
              landscape
            />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0B0E] via-[#0A0B0E]/70 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0B0E]/95 via-[#0A0B0E]/55 to-transparent" />

          <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-xl space-y-3 text-white">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-white/15 font-semibold uppercase tracking-wider text-blue-300">
                  {activeHero.format ?? 'TV'}
                </span>
                {(heroEntry?.score ?? activeHero.externalScore) != null && (
                  <span className="text-amber-300 font-semibold tabular-nums">
                    ★ {(heroEntry?.score ?? activeHero.externalScore)?.toFixed(1)}
                  </span>
                )}
                <span className="text-slate-300">
                  {[
                    activeHero.studiosOrNetworks?.[0],
                    activeHero.releaseYear,
                    activeHero.totalUnits ? `${activeHero.totalUnits} Ep` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
                {isDemoMode && (
                  <span className="px-2 py-0.5 rounded-full bg-white/10 text-[11px] text-slate-300">
                    Demo + Live AniList
                  </span>
                )}
              </div>

              <h1 className="font-editorial text-3xl sm:text-5xl leading-none text-white">
                {activeHero.title}
              </h1>

              {activeHero.synopsis && (
                <p className="text-sm text-slate-300 leading-relaxed line-clamp-2">
                  {activeHero.synopsis}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => void incrementEntryProgress(activeHero, 1)}
                  className="px-5 py-2.5 rounded-full bg-[#3B6EF5] hover:bg-[#2F5FE0] text-white text-xs sm:text-sm font-semibold transition cursor-pointer tabular-nums"
                >
                  +1 Progress ({heroEntry?.progress ?? 0}/{activeHero.totalUnits ?? '?'})
                </button>
                <Link
                  href={toTitleHref(activeHero.id)}
                  className="px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs sm:text-sm font-medium transition"
                >
                  Show Preview & Episodes →
                </Link>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {heroItems.map((item, idx) => {
                const active = idx === heroIdx % heroItems.length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setHeroIdx(idx)}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-white text-slate-900 font-semibold'
                        : 'bg-black/45 text-slate-300 border border-white/15 hover:bg-black/65'
                    }`}
                  >
                    {item.format ?? 'TV'} · {item.title.split(':')[0].split(' ').slice(0, 2).join(' ')}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Continue Watching Rail */}
      <section>
        <div className="flex items-center justify-between mb-3.5">
          <h2 className="text-lg font-semibold tracking-tight">Continue Watching</h2>
          <Link
            href="/library"
            className="text-xs font-medium text-[var(--k-accent-soft)] hover:underline"
          >
            View Library →
          </Link>
        </div>
        {continueWatching.length === 0 ? (
          <div className="rounded-2xl bg-[var(--k-surface)] border border-[var(--k-border)] p-8 text-center text-sm text-[var(--k-text-2)]">
            No titles currently in Watching. Press <kbd className="font-semibold">⌘K</kbd> to start tracking.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {continueWatching.map(({ entry, media }) => {
              const total = media.totalUnits ?? Math.max(1, entry.progress);
              const pct = Math.min(100, Math.round((entry.progress / total) * 100));
              const countdown = formatCountdown(media.nextAiringAt, nowMs);
              return (
                <div
                  key={entry.id}
                  className="poster-hover rounded-2xl bg-[var(--k-surface)] border border-[var(--k-border)] p-3 flex flex-col gap-3"
                >
                  <Link
                    href={toTitleHref(media.id)}
                    className="relative aspect-video rounded-xl overflow-hidden border border-[var(--k-border)] block"
                  >
                    <PosterArtwork
                      mediaId={media.id}
                      title={media.title}
                      imageUrl={media.backdropUrl ?? media.posterUrl}
                      landscape
                    />
                    {(media.format || media.releaseYear) && (
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                        {media.format ?? media.releaseYear}
                      </span>
                    )}
                    {countdown && (
                      <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[11px] font-medium text-emerald-300 tabular-nums">
                        Ep {media.nextAiringEp ?? entry.progress + 1} · {countdown}
                      </span>
                    )}
                  </Link>

                  <div className="flex items-center justify-between gap-2">
                    <Link href={toTitleHref(media.id)} className="min-w-0 flex-1">
                      <div className="text-sm font-semibold truncate text-[var(--k-text)]">
                        {media.title}
                      </div>
                      <div className="text-xs text-[var(--k-text-2)] tabular-nums mt-0.5">
                        EP {entry.progress} / {media.totalUnits ?? '?'}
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
                      className="shrink-0 w-11 h-11 rounded-full bg-[var(--k-accent)] hover:opacity-90 text-white text-xs font-bold flex items-center justify-center cursor-pointer tabular-nums"
                    >
                      +1
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Airing Countdowns Strip */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold tracking-tight">Airing Countdowns</h2>
          <Link
            href="/schedule"
            className="text-xs font-medium text-[var(--k-accent-soft)] hover:underline"
          >
            Full Calendar →
          </Link>
        </div>
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
          {countdownStrip.map((slot) => {
            const localDay = mounted
              ? new Date(slot.airingAt).toLocaleDateString(undefined, {
                  weekday: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : slot.airingAt.slice(0, 10);
            return (
              <Link
                key={`${slot.mediaId}-${slot.episode}`}
                href={toTitleHref(slot.mediaId)}
                className="shrink-0 text-left rounded-xl bg-[var(--k-surface)] border border-[var(--k-border)] px-4 py-3 hover:border-[var(--k-accent)] transition min-w-[225px]"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--k-accent-soft)]">
                  <span>{localDay}</span>
                  {slot.isTracked && <span className="text-emerald-400">Watching</span>}
                </div>
                <div className="text-sm font-semibold truncate mt-0.5 text-[var(--k-text)]">
                  {slot.title}
                </div>
                <div className="text-xs text-[var(--k-text-2)] tabular-nums mt-1">
                  Ep {slot.episode} · {formatCountdown(slot.airingAt, nowMs)}
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Trending Anime Rail */}
      <MediaPosterRail title="Trending Anime" items={animeRail} getEntry={getEntryForMedia} />

      {/* Current Season Anime Rail */}
      <MediaPosterRail
        title="Current Season Anime"
        items={seasonalRail}
        getEntry={getEntryForMedia}
      />
    </div>
  );
}

function MediaPosterRail({
  title,
  items,
  getEntry,
}: {
  title: string;
  items: MediaItem[];
  getEntry: (id: string) => ReturnType<ReturnType<typeof useKiroku>['getEntryForMedia']>;
}) {
  return (
    <section>
      <h2 className="text-lg font-semibold tracking-tight mb-3.5">{title}</h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
        {items.map((item) => {
          const entry = getEntry(item.id);
          const score = entry?.score ?? item.externalScore;
          return (
            <Link
              key={item.id}
              href={toTitleHref(item.id)}
              className="poster-hover flex flex-col gap-2"
            >
              <div className="relative aspect-[2/3] rounded-xl overflow-hidden border border-[var(--k-border)] bg-[var(--k-surface)]">
                <PosterArtwork mediaId={item.id} title={item.title} imageUrl={item.posterUrl} />
                {(item.format || item.releaseYear) && (
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold uppercase tracking-wider text-blue-300">
                    {item.format ?? item.releaseYear}
                  </span>
                )}
                {score != null && (
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 text-[11px] font-semibold text-amber-300 tabular-nums">
                    ★ {score.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="text-xs sm:text-sm font-semibold leading-snug line-clamp-1 text-[var(--k-text)]">
                {item.title}
              </div>
              <div className="text-xs text-[var(--k-text-2)] tabular-nums">
                {entry
                  ? `${entry.progress}/${item.totalUnits ?? '?'} · ${STATUS_META[entry.status].shortLabel}`
                  : `${item.releaseYear ?? '—'} · ${item.genres.slice(0, 2).join(', ')}`}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
