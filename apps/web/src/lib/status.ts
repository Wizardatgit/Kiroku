import { buildMediaId, parseMediaId, type EntryStatus, type MediaType } from '@kiroku/shared';

export const DEMO_ANCHOR_ISO = '2026-12-12T12:00:00.000Z';
export const DEMO_ANCHOR_MS = Date.parse(DEMO_ANCHOR_ISO);

export const STATUS_META: Record<
  EntryStatus,
  { label: string; shortLabel: string; color: string; icon: string }
> = {
  watching: { label: 'Watching', shortLabel: 'Watching', color: '#34D399', icon: '▶' },
  completed: { label: 'Completed', shortLabel: 'Completed', color: '#60A5FA', icon: '✓' },
  plan: { label: 'Plan to Watch', shortLabel: 'Plan', color: '#A78BFA', icon: '◷' },
  paused: { label: 'Paused', shortLabel: 'Paused', color: '#FBBF24', icon: '❚❚' },
  dropped: { label: 'Dropped', shortLabel: 'Dropped', color: '#F87171', icon: '✕' },
};

export const MEDIA_TYPE_META: Record<MediaType, { label: string; plural: string }> = {
  anime: { label: 'Anime', plural: 'Anime' },
};

export function toTitleHref(mediaId: string): string {
  const parsed = parseMediaId(mediaId);
  if (!parsed) return '/';
  return `/title?id=${parsed.externalId}`;
}

export function toProfileHref(username: string): string {
  return `/u?user=${encodeURIComponent(username)}`;
}

export function parseTitleIdParam(
  idParam: string | null | undefined,
): { source: 'anilist'; mediaType: MediaType; externalId: number; mediaId: string } | null {
  if (!idParam) return null;
  const cleanId = decodeURIComponent(idParam).trim();
  const ext = Number.parseInt(cleanId.replace(/^anilist:/i, ''), 10);
  if (!Number.isInteger(ext) || ext <= 0) return null;
  return {
    source: 'anilist',
    mediaType: 'anime',
    externalId: ext,
    mediaId: buildMediaId('anilist', 'anime', ext),
  };
}

export function parseTitleRouteParams(
  sourceParam: string,
  idParam: string,
): { source: 'anilist'; mediaType: MediaType; externalId: number; mediaId: string } | null {
  const cleanSource = decodeURIComponent(sourceParam).toLowerCase();
  if (cleanSource !== 'anilist') return null;
  return parseTitleIdParam(idParam);
}

export function formatCountdown(
  isoOrSeconds: string | number | null | undefined,
  referenceNowMs: number = DEMO_ANCHOR_MS,
): string | null {
  if (isoOrSeconds == null) return null;
  let diffSec: number;
  if (typeof isoOrSeconds === 'number') {
    diffSec = isoOrSeconds;
  } else {
    const ms = new Date(isoOrSeconds).getTime() - referenceNowMs;
    diffSec = Math.round(ms / 1000);
  }
  if (!Number.isFinite(diffSec) || diffSec <= 0) return 'Airing now';
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  if (days > 0) return `in ${days}d ${hours}h`;
  if (hours > 0) return `in ${hours}h ${mins}m`;
  return `in ${Math.max(1, mins)}m`;
}

export function formatRuntime(mins: number | null | undefined): string {
  if (!mins || mins <= 0) return '—';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}
