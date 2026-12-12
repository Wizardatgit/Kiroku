import { parseMediaId } from './schemas.ts';
import type {
  ActivityHeatmap,
  ActivityLog,
  EntryStatus,
  HeatmapDay,
  MediaItem,
  MediaType,
  ProfileStats,
  SeasonInfo,
  TrackerEntry,
} from './types.ts';

function lookupMedia(
  mediaMap: Record<string, MediaItem> | Map<string, MediaItem>,
  mediaId: string,
): MediaItem | undefined {
  return mediaMap instanceof Map ? mediaMap.get(mediaId) : mediaMap[mediaId];
}

export function computeTasteStats(
  entries: TrackerEntry[],
  mediaMap: Record<string, MediaItem> | Map<string, MediaItem>,
): ProfileStats {
  const byStatus: Record<EntryStatus, number> = {
    watching: 0,
    completed: 0,
    plan: 0,
    paused: 0,
    dropped: 0,
  };

  const byMediaType: Record<MediaType, { count: number; episodes: number; watchMinutes: number }> =
    {
      anime: { count: 0, episodes: 0, watchMinutes: 0 },
    };

  const scoreDistribution = Array.from({ length: 11 }, (_, bucket) => ({
    bucket,
    label: String(bucket),
    count: 0,
  }));

  const genreBuckets = new Map<string, { count: number; scoreSum: number; scoreCount: number }>();

  let totalEpisodes = 0;
  let watchMinutes = 0;
  let scoreSum = 0;
  let scoreCount = 0;

  for (const entry of entries) {
    byStatus[entry.status] += 1;

    const media = entry.media ?? lookupMedia(mediaMap, entry.mediaId);
    const mediaType: MediaType =
      media?.mediaType ?? parseMediaId(entry.mediaId)?.mediaType ?? 'anime';

    const episodes = Math.max(0, entry.progress);
    const entryMinutes = episodes * (media?.runtimeMins ?? 0);

    totalEpisodes += episodes;
    watchMinutes += entryMinutes;

    const bucket = byMediaType[mediaType] ?? byMediaType.anime;
    bucket.count += 1;
    bucket.episodes += episodes;
    bucket.watchMinutes += entryMinutes;

    if (entry.score != null && Number.isFinite(entry.score)) {
      scoreSum += entry.score;
      scoreCount += 1;
      const bucket = Math.min(10, Math.max(0, Math.round(entry.score)));
      scoreDistribution[bucket].count += 1;
    }

    for (const genre of media?.genres ?? []) {
      const acc = genreBuckets.get(genre) ?? { count: 0, scoreSum: 0, scoreCount: 0 };
      acc.count += 1;
      if (entry.score != null && Number.isFinite(entry.score)) {
        acc.scoreSum += entry.score;
        acc.scoreCount += 1;
      }
      genreBuckets.set(genre, acc);
    }
  }

  const topGenres = Array.from(genreBuckets.entries())
    .map(([genre, acc]) => ({
      genre,
      count: acc.count,
      meanScore:
        acc.scoreCount > 0 ? Math.round((acc.scoreSum / acc.scoreCount) * 10) / 10 : null,
    }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre));

  return {
    totalTitles: entries.length,
    completedTitles: byStatus.completed,
    watchingTitles: byStatus.watching,
    totalEpisodes,
    watchMinutes,
    watchDays: Math.round((watchMinutes / 1440) * 10) / 10,
    meanScore: scoreCount > 0 ? Math.round((scoreSum / scoreCount) * 100) / 100 : null,
    byStatus,
    byMediaType,
    topGenres,
    scoreDistribution,
  };
}

function toUtcDate(input?: string | Date): Date {
  if (!input) {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }
  if (input instanceof Date) {
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate()));
  }
  const isoDay = input.slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay);
  if (!match) {
    throw new Error(`Invalid date for heatmap: ${input}`);
  }
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function formatUtcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

export interface HeatmapOptions {
  weeks?: number;
  endDate?: string | Date;
}

export function buildActivityHeatmap(
  logs: Array<Pick<ActivityLog, 'loggedOn' | 'delta'>>,
  weeksOrOptions: number | HeatmapOptions = 52,
): ActivityHeatmap {
  const opts = typeof weeksOrOptions === 'number' ? { weeks: weeksOrOptions } : weeksOrOptions;
  const totalWeeks = Math.max(1, Math.trunc(opts.weeks ?? 52));
  const endUtc = toUtcDate(opts.endDate);
  const endWeekSunday = addUtcDays(endUtc, -endUtc.getUTCDay());
  const startSunday = addUtcDays(endWeekSunday, -(totalWeeks - 1) * 7);

  const startDate = formatUtcDay(startSunday);
  const endDate = formatUtcDay(endUtc);

  const byDay = new Map<string, { count: number; episodes: number }>();
  for (const log of logs) {
    const day = log.loggedOn.slice(0, 10);
    if (day < startDate || day > endDate) continue;
    const acc = byDay.get(day) ?? { count: 0, episodes: 0 };
    acc.count += 1;
    acc.episodes += Math.max(0, log.delta);
    byDay.set(day, acc);
  }

  let maxMetric = 0;
  for (const acc of byDay.values()) {
    const metric = acc.episodes > 0 ? acc.episodes : acc.count;
    if (metric > maxMetric) maxMetric = metric;
  }

  const weeks: HeatmapDay[][] = [];
  let totalEvents = 0;
  let totalEpisodes = 0;
  let activeDays = 0;

  for (let w = 0; w < totalWeeks; w += 1) {
    const col: HeatmapDay[] = [];
    for (let d = 0; d < 7; d += 1) {
      const cur = addUtcDays(startSunday, w * 7 + d);
      if (cur.getTime() > endUtc.getTime()) break;

      const date = formatUtcDay(cur);
      const acc = byDay.get(date);
      const count = acc?.count ?? 0;
      const episodes = acc?.episodes ?? 0;
      const metric = episodes > 0 ? episodes : count;

      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (count > 0 && maxMetric > 0) {
        level = Math.min(4, Math.max(1, Math.ceil((metric / maxMetric) * 4))) as 1 | 2 | 3 | 4;
      }

      if (count > 0) activeDays += 1;
      totalEvents += count;
      totalEpisodes += episodes;

      col.push({ date, count, episodes, level });
    }
    weeks.push(col);
  }

  return {
    weeks,
    totalEvents,
    totalEpisodes,
    activeDays,
    startDate,
    endDate,
  };
}

export function computeSeasonCumulativeProgress(
  seasons: SeasonInfo[],
  targetSeasonNumber: number,
  currentProgress: number = 0,
): number {
  const regularTotal = seasons
    .filter((s) => s.seasonNumber > 0 && s.seasonNumber <= targetSeasonNumber)
    .reduce((sum, s) => sum + Math.max(0, s.episodeCount), 0);

  const targetTotal =
    targetSeasonNumber === 0
      ? seasons.find((s) => s.seasonNumber === 0)?.episodeCount ?? 0
      : regularTotal;

  return Math.max(Math.max(0, currentProgress), targetTotal);
}
