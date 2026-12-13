'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ENTRY_STATUSES, type EntryStatus, type MediaItem } from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { STATUS_META, toTitleHref } from '@/lib/status';
import { PosterArtwork } from '@/components/PosterArtwork';
import { StatusPill } from '@/components/StatusPill';

type StatusFilter = 'all' | EntryStatus;
type SortKey = 'score' | 'progress' | 'title' | 'recent';

export default function LibraryPage() {
  const { isConfigured, isDemoMode, authUserId, entries, mediaMap, incrementEntryProgress, openQuickTrack } =
    useKiroku();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('score');

  const enriched = useMemo(
    () =>
      entries
        .map((entry) => ({
          entry,
          media: entry.media ?? mediaMap[entry.mediaId],
        }))
        .filter((item): item is { entry: typeof item.entry; media: MediaItem } => Boolean(item.media)),
    [entries, mediaMap],
  );

  const statusCounts = useMemo(() => {
    const counts: Record<StatusFilter, number> = {
      all: 0,
      watching: 0,
      completed: 0,
      plan: 0,
      paused: 0,
      dropped: 0,
    };
    for (const { entry } of enriched) {
      counts.all += 1;
      counts[entry.status] += 1;
    }
    return counts;
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched
      .filter(({ entry }) => statusFilter === 'all' || entry.status === statusFilter)
      .filter(
        ({ media }) =>
          !q ||
          media.title.toLowerCase().includes(q) ||
          media.genres.some((g) => g.toLowerCase().includes(q)),
      )
      .sort((a, b) => {
        if (sortBy === 'score') return (b.entry.score ?? 0) - (a.entry.score ?? 0);
        if (sortBy === 'title') return a.media.title.localeCompare(b.media.title);
        if (sortBy === 'recent') return b.entry.updatedAt.localeCompare(a.entry.updatedAt);
        const pctA = a.media.totalUnits ? a.entry.progress / a.media.totalUnits : 0;
        const pctB = b.media.totalUnits ? b.entry.progress / b.media.totalUnits : 0;
        return pctB - pctA;
      });
  }, [enriched, query, sortBy, statusFilter]);

  if (isConfigured && !isDemoMode && !authUserId) {
    return (
      <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-4">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.03em]">
          Sign in to build your anime library
        </h1>
        <p className="text-xs sm:text-sm text-[var(--k-text-2)] max-w-md mx-auto">
          Track episodes across Watching, Completed, Plan to Watch, Paused, and Dropped, and sync
          your chronicle everywhere.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <Link
            href="/login"
            className="px-5 py-2.5 rounded-full bg-[var(--k-accent-solid)] text-white text-xs sm:text-sm font-semibold hover:opacity-90 transition"
          >
            Sign In / Create Account →
          </Link>
          <Link
            href="/"
            className="px-4 py-2.5 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] text-xs sm:text-sm font-medium"
          >
            Browse Discover
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em]">My Anime Library</h1>
        <p className="text-xs sm:text-sm text-[var(--k-text-2)] mt-1 tabular-nums">
          {entries.length} tracked anime · click any title for its episode guide & details
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', ...ENTRY_STATUSES] as const).map((key) => {
            const active = statusFilter === key;
            const meta = key === 'all' ? null : STATUS_META[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition flex items-center gap-1.5 ${
                  active
                    ? 'bg-[var(--k-subtle)] border-[var(--k-accent)] text-[var(--k-text)]'
                    : 'bg-[var(--k-surface)] border-[var(--k-border)] text-[var(--k-text-2)]'
                }`}
              >
                {meta && (
                  <span style={{ color: meta.color }} aria-hidden="true">
                    {meta.icon}
                  </span>
                )}
                <span>{meta ? meta.shortLabel : 'All'}</span>
                <span className="text-[var(--k-accent)] tabular-nums">
                  {statusCounts[key]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter anime..."
            aria-label="Filter library titles"
            className="px-3 py-1.5 rounded-lg text-xs bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)] w-40 sm:w-48"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            aria-label="Sort library"
            className="px-2.5 py-1.5 rounded-lg text-xs bg-[var(--k-surface)] border border-[var(--k-border)] text-[var(--k-text)] cursor-pointer"
          >
            <option value="score">Sort: Score</option>
            <option value="progress">Sort: Progress</option>
            <option value="recent">Sort: Updated</option>
            <option value="title">Sort: Title</option>
          </select>

          <div className="hidden sm:inline-flex rounded-lg bg-[var(--k-surface)] border border-[var(--k-border)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 rounded-md cursor-pointer ${
                viewMode === 'grid' ? 'bg-[var(--k-subtle)] font-semibold' : 'text-[var(--k-text-2)]'
              }`}
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1 rounded-md cursor-pointer ${
                viewMode === 'table' ? 'bg-[var(--k-subtle)] font-semibold' : 'text-[var(--k-text-2)]'
              }`}
            >
              Table
            </button>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center text-sm text-[var(--k-text-2)]">
          No entries match your current filter.
        </div>
      ) : viewMode === 'table' ? (
        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[var(--k-subtle)] text-[11px] uppercase tracking-wider text-[var(--k-text-3)] border-b border-[var(--k-border)]">
                <th className="py-3 px-5">Title</th>
                <th className="py-3 px-4">Format</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Progress</th>
                <th className="py-3 px-4">Score</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--k-border)] text-sm">
              {filtered.map(({ entry, media }) => {
                const canStep = media.totalUnits == null || entry.progress < media.totalUnits;
                const formatBadge = media.format ?? (media.releaseYear ? String(media.releaseYear) : '—');
                return (
                  <tr
                    key={entry.id}
                    className="hover:bg-[var(--k-subtle)]/50 transition"
                  >
                    <td className="py-3.5 px-5 font-medium">
                      <Link href={toTitleHref(media.id)} className="hover:underline">
                        {media.title}
                      </Link>
                      {entry.isFavorite && <span className="text-rose-400 ml-1.5">♥</span>}
                    </td>
                    <td className="py-3.5 px-4 text-xs font-bold uppercase text-[var(--k-accent)] tabular-nums">
                      {formatBadge}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusPill status={entry.status} compact />
                    </td>
                    <td className="py-3.5 px-4 tabular-nums text-[var(--k-text-2)]">
                      {entry.progress} / {media.totalUnits ?? '?'}
                    </td>
                    <td className="py-3.5 px-4 tabular-nums font-semibold text-amber-400">
                      {entry.score != null ? entry.score.toFixed(1) : '—'}
                    </td>
                    <td className="py-3.5 px-5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openQuickTrack(media, entry)}
                        className="px-2.5 py-1 rounded-full bg-[var(--k-subtle)] border border-[var(--k-border)] text-xs font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      {canStep && (
                        <button
                          type="button"
                          onClick={() => void incrementEntryProgress(media, 1)}
                          className="px-3 py-1 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
                        >
                          +1 Ep
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6 gap-4">
          {filtered.map(({ entry, media }) => {
            const canStep = media.totalUnits == null || entry.progress < media.totalUnits;
            const statusMeta = STATUS_META[entry.status];
            const formatBadge = media.format ?? (media.releaseYear ? String(media.releaseYear) : null);
            const hue = media.accentColor || 'var(--k-accent)';
            return (
              <div
                key={entry.id}
                style={{ '--hover-hue': hue } as React.CSSProperties}
                className="m-grid-card flex flex-col gap-2"
              >
                <div className="relative aspect-[2/3] rounded-[var(--k-radius)] overflow-hidden border border-[var(--k-border)] bg-[var(--k-surface)]">
                  <Link href={toTitleHref(media.id)} className="block h-full w-full">
                    <PosterArtwork
                      mediaId={media.id}
                      title={media.title}
                      imageUrl={media.posterUrl}
                      className="m-poster-img"
                    />
                  </Link>
                  {formatBadge && (
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-bold uppercase text-white pointer-events-none tabular-nums">
                      {formatBadge}
                    </span>
                  )}
                  {entry.score != null && (
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 text-[11px] font-semibold text-amber-300 tabular-nums pointer-events-none">
                      ★ {entry.score.toFixed(1)}
                    </span>
                  )}
                  <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openQuickTrack(media, entry)}
                      className="px-2.5 h-9 rounded-full bg-black/75 backdrop-blur-sm border border-white/15 text-white text-[11px] font-semibold cursor-pointer hover:bg-black/90"
                    >
                      Edit
                    </button>
                    {canStep && (
                      <button
                        type="button"
                        onClick={() => void incrementEntryProgress(media, 1)}
                        aria-label={`Add one episode to ${media.title}`}
                        className="w-9 h-9 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-bold shadow-lg cursor-pointer tabular-nums hover:opacity-90"
                      >
                        +1
                      </button>
                    )}
                  </div>
                </div>
                <Link
                  href={toTitleHref(media.id)}
                  className="text-xs sm:text-sm font-semibold line-clamp-1 m-card-title"
                >
                  {media.title}
                </Link>
                <div className="flex items-center justify-between text-xs text-[var(--k-text-2)] tabular-nums">
                  <span>
                    {entry.progress}/{media.totalUnits ?? '?'}
                  </span>
                  <span style={{ color: statusMeta.color }}>
                    {statusMeta.icon} {statusMeta.shortLabel}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
