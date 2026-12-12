'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { MediaItem } from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { DEMO_ANCHOR_MS, formatCountdown, toTitleHref } from '@/lib/status';
import { PosterArtwork } from '@/components/PosterArtwork';

interface ScheduleSlot {
  mediaId: string;
  title: string;
  posterUrl: string | null;
  episode: number;
  airingAt: string;
  dayKey: string;
  dayLabel: string;
  localTimeLabel: string;
  isWatching: boolean;
  media?: MediaItem;
}

function getDayBucket(
  iso: string,
  mounted: boolean,
  nowMs: number,
): { dayKey: string; dayLabel: string; timeLabel: string } {
  const date = new Date(iso);
  if (!mounted) {
    const dayKey = iso.slice(0, 10);
    return {
      dayKey,
      dayLabel: dayKey,
      timeLabel: iso.slice(11, 16) + ' UTC',
    };
  }

  const now = new Date(nowMs);
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetStart = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((targetStart - todayStart) / 86_400_000);

  const dayKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const weekday = date.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });
  const dayLabel =
    diffDays === 0 ? `Today · ${weekday}` : diffDays === 1 ? `Tomorrow · ${weekday}` : weekday;
  const timeLabel = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  return { dayKey, dayLabel, timeLabel };
}

export default function SchedulePage() {
  const { mounted, entries, mediaMap, airingSchedule, incrementEntryProgress } = useKiroku();
  const [onlyWatching, setOnlyWatching] = useState(true);
  const [nowMs, setNowMs] = useState(DEMO_ANCHOR_MS);

  useEffect(() => {
    if (mounted) setNowMs(Date.now());
  }, [mounted]);

  const slots = useMemo(() => {
    const entryByMedia = new Map(entries.map((e) => [e.mediaId, e]));
    const combined = new Map<string, ScheduleSlot>();

    for (const entry of entries) {
      const media = entry.media ?? mediaMap[entry.mediaId];
      if (!media?.nextAiringAt) continue;
      const bucket = getDayBucket(media.nextAiringAt, mounted, nowMs);
      combined.set(media.id, {
        mediaId: media.id,
        title: media.title,
        posterUrl: media.posterUrl,
        episode: media.nextAiringEp ?? entry.progress + 1,
        airingAt: media.nextAiringAt,
        dayKey: bucket.dayKey,
        dayLabel: bucket.dayLabel,
        localTimeLabel: bucket.timeLabel,
        isWatching: entry.status === 'watching',
        media,
      });
    }

    for (const item of airingSchedule) {
      if (combined.has(item.mediaId)) continue;
      const entry = entryByMedia.get(item.mediaId);
      const bucket = getDayBucket(item.airingAt, mounted, nowMs);
      combined.set(item.mediaId, {
        mediaId: item.mediaId,
        title: item.title,
        posterUrl: item.posterUrl,
        episode: item.episode,
        airingAt: item.airingAt,
        dayKey: bucket.dayKey,
        dayLabel: bucket.dayLabel,
        localTimeLabel: bucket.timeLabel,
        isWatching: entry?.status === 'watching',
        media: mediaMap[item.mediaId],
      });
    }

    return Array.from(combined.values())
      .filter((slot) => !onlyWatching || slot.isWatching)
      .sort((a, b) => a.airingAt.localeCompare(b.airingAt));
  }, [airingSchedule, entries, mediaMap, mounted, nowMs, onlyWatching]);

  const groupedDays = useMemo(() => {
    const groups = new Map<string, { dayLabel: string; items: ScheduleSlot[] }>();
    for (const slot of slots) {
      const existing = groups.get(slot.dayKey);
      if (existing) {
        existing.items.push(slot);
      } else {
        groups.set(slot.dayKey, { dayLabel: slot.dayLabel, items: [slot] });
      }
    }
    return Array.from(groups.entries());
  }, [slots]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em]">Airing Schedule</h1>
          <p className="text-xs sm:text-sm text-[var(--k-text-2)] mt-1">
            Live AniList & tracked episode countdowns in your local timezone
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOnlyWatching((v) => !v)}
          className={`px-4 py-2 rounded-full text-xs font-semibold border cursor-pointer transition ${
            onlyWatching
              ? 'bg-[var(--k-accent-solid)] text-white border-transparent'
              : 'bg-[var(--k-surface)] border-[var(--k-border)] text-[var(--k-text-2)]'
          }`}
        >
          {onlyWatching ? 'Showing: My Watching Only' : 'Showing: All Airing'}
        </button>
      </div>

      {groupedDays.length === 0 ? (
        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-10 text-center space-y-2">
          <div className="text-sm text-[var(--k-text-2)]">
            No upcoming episodes for your currently watching shows.
          </div>
          {onlyWatching && (
            <button
              type="button"
              onClick={() => setOnlyWatching(false)}
              className="text-xs font-semibold text-[var(--k-accent)] hover:underline cursor-pointer"
            >
              Show all live AniList airing releases →
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groupedDays.map(([dayKey, group]) => (
            <div
              key={dayKey}
              className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-4 space-y-3"
            >
              <div className="flex items-center justify-between border-b border-[var(--k-border)] pb-2.5">
                <span className="font-semibold text-sm">{group.dayLabel}</span>
                <span className="text-xs text-[var(--k-text-3)] tabular-nums">
                  {group.items.length} airing
                </span>
              </div>

              <div className="space-y-2.5">
                {group.items.map((slot) => (
                  <div
                    key={`${slot.mediaId}-${slot.episode}`}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--k-alt)] border border-[var(--k-border)] hover:border-[var(--k-accent)]/50 transition"
                  >
                    <Link
                      href={toTitleHref(slot.mediaId)}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <div className="w-10 h-14 rounded-lg overflow-hidden border border-[var(--k-border)] shrink-0">
                        <PosterArtwork
                          mediaId={slot.mediaId}
                          title={slot.title}
                          imageUrl={slot.posterUrl}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate text-[var(--k-text)]">
                          {slot.title}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[var(--k-accent)] tabular-nums mt-0.5">
                          <span
                            aria-hidden="true"
                            className="w-1.5 h-1.5 rounded-full bg-[#aaff00] shadow-[0_0_6px_#aaff00] shrink-0"
                          />
                          <span>
                            Ep {slot.episode} · {slot.localTimeLabel} (
                            {formatCountdown(slot.airingAt, nowMs)})
                          </span>
                        </div>
                      </div>
                    </Link>

                    {slot.media && (
                      <button
                        type="button"
                        onClick={() => void incrementEntryProgress(slot.media!, 1)}
                        aria-label={`Add one episode to ${slot.title}`}
                        className="shrink-0 w-10 h-10 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-bold cursor-pointer tabular-nums hover:opacity-90"
                      >
                        +1
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
