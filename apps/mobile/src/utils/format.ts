import { parseMediaId, type MediaItem, type MediaType } from '@kiroku/shared';

export function formatCountdown(seconds: number): string {
  if (seconds <= 0) return 'Airing';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

export function formatAiringTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatDayHeading(isoString: string, now: Date = new Date()): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Upcoming';

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfTarget - startOfToday) / 86_400_000);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatDayKey(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'unknown';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMediaTypeLabel(_mediaType?: MediaType): string {
  return 'Anime';
}

export function formatProgressText(progress: number, totalUnits: number | null): string {
  return totalUnits != null && totalUnits > 0 ? `${progress}/${totalUnits}` : `${progress}`;
}

export function getTitleHref(
  mediaOrId: Pick<MediaItem, 'id' | 'source' | 'mediaType'> | string,
): {
  pathname: '/title/[source]/[id]';
  params: { source: string; id: string };
} {
  if (typeof mediaOrId === 'string') {
    const parsed = parseMediaId(mediaOrId);
    if (parsed) {
      return {
        pathname: '/title/[source]/[id]',
        params: {
          source: parsed.source,
          id: String(parsed.externalId),
        },
      };
    }
    return {
      pathname: '/title/[source]/[id]',
      params: { source: 'anilist', id: mediaOrId },
    };
  }

  const parsed = parseMediaId(mediaOrId.id);
  return {
    pathname: '/title/[source]/[id]',
    params: {
      source: mediaOrId.source,
      id: String(parsed?.externalId ?? mediaOrId.id),
    },
  };
}
