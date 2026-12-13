'use client';

import React, { useState } from 'react';
import {
  deduplicateImportRows,
  fetchUserAnimeList,
  parseMalXml,
  searchAnime,
  type ImportRow,
} from '@kiroku/shared';
import { useKiroku } from '@/lib/store';
import { StatusPill } from '@/components/StatusPill';

export default function ImportPage() {
  const { commitImportRows, showToast } = useKiroku();

  const [anilistUser, setAnilistUser] = useState('');
  const [previewRows, setPreviewRows] = useState<ImportRow[]>([]);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [committing, setCommitting] = useState(false);

  async function handleAniListPreview(e: React.FormEvent) {
    e.preventDefault();
    const clean = anilistUser.trim();
    if (!clean) return;
    setBusyLabel('Fetching AniList list...');
    setStatusMessage(null);
    try {
      const rows = await fetchUserAnimeList(clean);
      setPreviewRows((prev) => deduplicateImportRows([...prev, ...rows]));
      setStatusMessage(`Fetched ${rows.length} AniList entries for @${clean}.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'AniList lookup failed.');
    } finally {
      setBusyLabel(null);
    }
  }

  async function handleMalUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyLabel('Parsing MAL XML & matching titles...');
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = parseMalXml(text);

      // Resolve up to 25 top titles via live AniList search so rows get canonical mediaId
      const resolvedRows: ImportRow[] = [];
      for (const row of parsed.slice(0, 25)) {
        try {
          const hits = await searchAnime(row.title, { perPage: 1 });
          const match = hits[0];
          if (match) {
            resolvedRows.push({
              ...row,
              mediaId: match.id,
              externalId: Number.parseInt(match.id.replace('anilist:', ''), 10) || row.externalId,
              media: match,
            });
          } else {
            resolvedRows.push(row);
          }
        } catch {
          resolvedRows.push(row);
        }
      }
      const remaining = parsed.slice(25);
      const merged = deduplicateImportRows([...previewRows, ...resolvedRows, ...remaining]);
      setPreviewRows(merged);
      const matchedCount = resolvedRows.filter((r) => Boolean(r.mediaId)).length;
      setStatusMessage(
        `Parsed ${parsed.length} MAL entries (${matchedCount} matched to AniList metadata).`,
      );
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to parse MAL XML.');
    } finally {
      setBusyLabel(null);
      e.target.value = '';
    }
  }

  async function handleCommit() {
    if (previewRows.length === 0) return;
    setCommitting(true);
    try {
      const res = await commitImportRows(previewRows);
      setStatusMessage(
        `Import complete: ${res.importedCount} entries saved, ${res.skippedCount} skipped (missing resolved mediaId).`,
      );
      if (res.importedCount > 0) {
        setPreviewRows([]);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Import failed';
      setStatusMessage(msg);
      showToast(msg);
    } finally {
      setCommitting(false);
    }
  }

  const readyCount = previewRows.filter((r) => Boolean(r.mediaId)).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em]">Import History</h1>
        <p className="text-xs sm:text-sm text-[var(--k-text-2)] mt-1">
          Bring your existing anime lists from AniList or MyAnimeList into Kiroku without starting over.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <form
          onSubmit={handleAniListPreview}
          className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 space-y-3"
        >
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--k-accent)]">
            AniList Username Sync
          </div>
          <div className="text-base font-semibold">Sync by Username</div>
          <p className="text-xs text-[var(--k-text-2)]">
            Fetches your public AniList MediaListCollection directly via GraphQL — zero auth tokens
            required.
          </p>
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={anilistUser}
              onChange={(e) => setAnilistUser(e.target.value)}
              placeholder="Enter your AniList username"
              className="flex-1 min-w-0 px-3 py-2 rounded-lg text-xs bg-[var(--k-subtle)] border border-[var(--k-border)] text-[var(--k-text)] focus:outline-none focus:border-[var(--k-accent)]"
            />
            <button
              type="submit"
              disabled={Boolean(busyLabel)}
              className="px-3.5 py-2 rounded-lg bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 hover:opacity-90"
            >
              Preview
            </button>
          </div>
        </form>

        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] p-5 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            MyAnimeList XML
          </div>
          <div className="text-base font-semibold">Upload MAL Export</div>
          <p className="text-xs text-[var(--k-text-2)]">
            Parses <code>animelist.xml</code> locally via <code>parseMalXml</code> and resolves
            matches against AniList.
          </p>
          <label className="block w-full py-2.5 px-3 text-center rounded-xl border border-dashed border-[var(--k-border)] hover:border-[var(--k-accent)] text-xs font-medium text-[var(--k-text-2)] cursor-pointer transition">
            <span>Select .xml file</span>
            <input
              type="file"
              accept=".xml,text/xml"
              onChange={(e) => void handleMalUpload(e)}
              className="sr-only"
            />
          </label>
        </div>
      </div>

      {(busyLabel || statusMessage) && (
        <div className="rounded-xl bg-[var(--k-accent-soft)] border border-[var(--k-accent)]/40 px-4 py-3 text-xs font-medium text-[var(--k-accent)]">
          {busyLabel ?? statusMessage}
        </div>
      )}

      {previewRows.length > 0 && (
        <div className="rounded-[var(--k-radius)] bg-[var(--k-surface)] border border-[var(--k-border)] overflow-hidden">
          <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--k-border)]">
            <div>
              <h2 className="text-base font-semibold">
                Staged Import Preview ({previewRows.length} rows)
              </h2>
              <p className="text-xs text-[var(--k-text-2)] tabular-nums mt-0.5">
                {readyCount} ready to commit · {previewRows.length - readyCount} unresolved
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPreviewRows([])}
                className="px-3.5 py-2 rounded-full text-xs font-medium text-[var(--k-text-2)] border border-[var(--k-border)] cursor-pointer"
              >
                Clear
              </button>
              <button
                type="button"
                disabled={committing || readyCount === 0}
                onClick={() => void handleCommit()}
                className="px-4 py-2 rounded-full bg-[var(--k-accent-solid)] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 hover:opacity-90"
              >
                {committing ? 'Importing...' : `Commit ${readyCount} Entries`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[var(--k-subtle)] text-[11px] uppercase tracking-wider text-[var(--k-text-3)] border-b border-[var(--k-border)]">
                  <th className="py-2.5 px-4">Title</th>
                  <th className="py-2.5 px-4">Source</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Progress</th>
                  <th className="py-2.5 px-4">Score</th>
                  <th className="py-2.5 px-4">Match</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--k-border)] text-xs">
                {previewRows.slice(0, 100).map((row, idx) => (
                  <tr key={`${row.source}-${row.title}-${idx}`}>
                    <td className="py-2.5 px-4 font-medium">{row.title}</td>
                    <td className="py-2.5 px-4 uppercase text-[var(--k-text-2)]">{row.source}</td>
                    <td className="py-2.5 px-4">
                      <StatusPill status={row.status} compact />
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">{row.progress}</td>
                    <td className="py-2.5 px-4 tabular-nums text-amber-400">
                      {row.score != null ? row.score.toFixed(1) : '—'}
                    </td>
                    <td className="py-2.5 px-4 tabular-nums">
                      {row.mediaId ? (
                        <span className="text-emerald-400 font-semibold">{row.mediaId}</span>
                      ) : (
                        <span className="text-[var(--k-text-3)]">Unresolved</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
