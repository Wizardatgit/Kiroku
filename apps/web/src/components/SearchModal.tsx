'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, X } from 'lucide-react';
import { searchAnime, type MediaItem } from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { toTitleHref } from '@/lib/status';
import { PosterArtwork } from './PosterArtwork';

export function SearchModal() {
  const router = useRouter();
  const { searchOpen, setSearchOpen, entries, mediaMap, rememberMedia } = useKiroku();
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
      setRemoteResults([]);
    }
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const q = query.trim();
    if (q.length < 2) {
      setRemoteResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const results = await searchAnime(q, { perPage: 10 });
        if (cancelled) return;
        rememberMedia(results);
        setRemoteResults(results);
      } catch {
        if (!cancelled) setRemoteResults([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, rememberMedia, searchOpen]);

  if (!searchOpen) return null;

  const qLower = query.trim().toLowerCase();
  const localPool = Object.values(mediaMap);
  const localMatches = qLower
    ? localPool.filter(
        (m) =>
          m.title.toLowerCase().includes(qLower) ||
          m.genres.some((g) => g.toLowerCase().includes(qLower)),
      )
    : entries
        .slice(0, 8)
        .map((e) => e.media ?? mediaMap[e.mediaId])
        .filter((m): m is MediaItem => Boolean(m));

  const seen = new Set<string>();
  const mergedResults: MediaItem[] = [];
  for (const item of [...localMatches, ...remoteResults]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      mergedResults.push(item);
    }
  }

  function handleSelect(item: MediaItem) {
    rememberMedia(item);
    setSearchOpen(false);
    router.push(toTitleHref(item.id));
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global anime search"
      onClick={() => setSearchOpen(false)}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-chrome w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--k-border)]">
          <Search className="w-4 h-4 text-[var(--k-text-3)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search anime on AniList..."
            className="flex-1 bg-transparent text-sm text-[var(--k-text)] placeholder:text-[var(--k-text-3)] focus:outline-none"
          />
          {loading && (
            <span className="text-xs text-[var(--k-accent-soft)]">Searching...</span>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Close search"
            className="p-1 rounded-lg text-[var(--k-text-3)] hover:text-[var(--k-text)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--k-border)]">
          {mergedResults.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-[var(--k-text-2)]">
              {loading ? 'Searching AniList...' : 'No matching anime found.'}
            </div>
          ) : (
            mergedResults.slice(0, 14).map((item) => {
              const tracked = entries.find((e) => e.mediaId === item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item)}
                  className="w-full text-left flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--k-subtle)]/70 transition cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-14 rounded-lg overflow-hidden border border-[var(--k-border)] shrink-0">
                      <PosterArtwork
                        mediaId={item.id}
                        title={item.title}
                        imageUrl={item.posterUrl}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--k-text)] truncate">
                        {item.title}
                      </div>
                      <div className="text-xs text-[var(--k-text-2)] uppercase mt-0.5 tabular-nums">
                        {item.format ?? 'Anime'} · {item.releaseYear ?? '—'}
                        {tracked ? ` · ${tracked.progress}/${item.totalUnits ?? '?'}` : ''}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[var(--k-accent-soft)]">
                    Open →
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
