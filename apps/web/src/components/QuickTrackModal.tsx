'use client';

import React, { useEffect, useState } from 'react';
import { Heart, Trash2, X } from 'lucide-react';
import { ENTRY_STATUSES, type EntryStatus } from '@kiroku/shared';
import { STATUS_META } from '@/lib/status';
import { useKiroku } from '@/lib/store';

export function QuickTrackModal() {
  const { quickTrackTarget, closeQuickTrack, saveTrackerEntry, removeEntry } = useKiroku();

  const media = quickTrackTarget?.media ?? null;
  const existing = quickTrackTarget?.entry ?? null;

  const [status, setStatus] = useState<EntryStatus>('watching');
  const [progress, setProgress] = useState<number>(0);
  const [score, setScore] = useState<number | null>(null);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!media) return;
    setStatus(existing?.status ?? 'watching');
    setProgress(existing?.progress ?? 0);
    setScore(existing?.score ?? null);
    setIsFavorite(existing?.isFavorite ?? false);
    setNotes(existing?.notes ?? '');
  }, [existing, media]);

  if (!media) return null;

  const total = media.totalUnits ?? null;

  function handleStatusChange(next: EntryStatus) {
    setStatus(next);
    if (next === 'completed' && total != null && total > 0) {
      setProgress(total);
    }
  }

  function stepProgress(delta: number) {
    setProgress((prev) => {
      const raw = Math.max(0, prev + delta);
      const clamped = total != null && total > 0 ? Math.min(total, raw) : raw;
      if (total != null && total > 0 && clamped >= total) {
        setStatus('completed');
      } else if (status === 'completed' && total != null && clamped < total) {
        setStatus('watching');
      }
      return clamped;
    });
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!media) return;
    setSaving(true);
    try {
      await saveTrackerEntry(
        {
          mediaId: media.id,
          status,
          progress,
          score,
          isFavorite,
          notes: notes.trim() ? notes.trim() : null,
        },
        media,
      );
      closeQuickTrack();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!existing) return;
    await removeEntry(existing.id);
    closeQuickTrack();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Edit ${media.title}`}
      onClick={closeQuickTrack}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={handleSave}
        onClick={(e) => e.stopPropagation()}
        className="glass-chrome w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl p-6 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--k-accent)]">
              {media.format ?? 'Anime'} · {media.releaseYear ?? '—'}
            </div>
            <h3 className="text-xl sm:text-2xl font-bold tracking-tight leading-tight mt-0.5 text-[var(--k-text)] truncate">
              {media.title}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsFavorite((v) => !v)}
              aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
              className={`w-10 h-10 rounded-full border border-[var(--k-border)] flex items-center justify-center cursor-pointer transition ${
                isFavorite
                  ? 'text-rose-400 bg-rose-500/15 border-rose-500/40'
                  : 'text-[var(--k-text-3)] bg-[var(--k-surface)]'
              }`}
            >
              <Heart className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={closeQuickTrack}
              aria-label="Close modal"
              className="w-10 h-10 rounded-full border border-[var(--k-border)] bg-[var(--k-surface)] flex items-center justify-center text-[var(--k-text-2)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ENTRY_STATUSES.map((st) => {
            const meta = STATUS_META[st];
            const active = status === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => handleStatusChange(st)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition ${
                  active
                    ? 'bg-[var(--k-accent-solid)] text-white border-transparent'
                    : 'bg-[var(--k-surface)] border-[var(--k-border)] text-[var(--k-text-2)]'
                }`}
              >
                {meta.icon} {meta.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between rounded-xl bg-[var(--k-bg)] border border-[var(--k-border)] px-4 py-3">
          <span className="text-xs font-medium text-[var(--k-text-2)]">Episodes</span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => stepProgress(-1)}
              aria-label="Decrease progress"
              className="w-10 h-10 rounded-full bg-[var(--k-subtle)] font-bold text-base cursor-pointer text-[var(--k-text)]"
            >
              −
            </button>
            <span className="text-base font-bold tabular-nums min-w-[68px] text-center text-[var(--k-text)]">
              {progress} / {total ?? '∞'}
            </span>
            <button
              type="button"
              onClick={() => stepProgress(1)}
              aria-label="Increase progress"
              className="w-10 h-10 rounded-full bg-[var(--k-accent-solid)] text-white font-bold text-base cursor-pointer hover:opacity-90"
            >
              +
            </button>
          </div>
        </div>

        <div className="rounded-xl bg-[var(--k-bg)] border border-[var(--k-border)] px-4 py-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--k-text-2)]">Rating (0–10)</span>
            <div className="flex items-center gap-2">
              <span className="font-bold text-amber-400 tabular-nums text-sm">
                ★ {score !== null ? score.toFixed(1) : 'Unrated'}
              </span>
              {score !== null && (
                <button
                  type="button"
                  onClick={() => setScore(null)}
                  className="text-[11px] text-[var(--k-text-3)] hover:text-[var(--k-text)] cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <input
            type="range"
            min="0"
            max="10"
            step="0.5"
            value={score ?? 0}
            onChange={(e) => {
              const v = Number.parseFloat(e.target.value);
              setScore(v > 0 ? v : null);
            }}
            className="w-full accent-[var(--k-accent)]"
          />
        </div>

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Personal notes..."
          className="w-full rounded-xl bg-[var(--k-bg)] border border-[var(--k-border)] px-3.5 py-2.5 text-xs text-[var(--k-text)] placeholder:text-[var(--k-text-3)] focus:outline-none focus:border-[var(--k-accent)]"
        />

        <div className="flex items-center justify-between gap-2 pt-1">
          {existing ? (
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-rose-400 hover:bg-rose-500/10 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeQuickTrack}
              className="px-4 py-2.5 rounded-full text-xs font-medium text-[var(--k-text-2)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 hover:opacity-90"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
