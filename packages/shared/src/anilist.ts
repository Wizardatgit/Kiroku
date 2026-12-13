import { cleanSynopsis, parseAniListExport } from './importers.ts';
import { buildMediaId, parseNumericExternalId } from './schemas.ts';
import type { AiringItem, EpisodeItem, ImportRow, MediaItem } from './types.ts';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';
const ANIZIP_ENDPOINT = 'https://api.ani.zip/mappings?anilist_id=';
const ANILIST_CACHE_TTL_MS = 60_000;

const anilistResponseCache = new Map<string, { expiresAt: number; data: unknown }>();
const anilistInFlight = new Map<string, Promise<unknown>>();

const ANILIST_MEDIA_FIELDS = `
  id
  isAdult
  title { english romaji native }
  description(asHtml: false)
  coverImage { extraLarge large color }
  bannerImage
  episodes
  duration
  genres
  seasonYear
  startDate { year }
  averageScore
  format
  status
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { airingAt episode }
`;

export interface AniListRequestOptions {
  fetchImpl?: typeof fetch;
}

interface RawAniListMedia {
  id: number;
  isAdult?: boolean | null;
  title?: { english?: string | null; romaji?: string | null; native?: string | null } | null;
  description?: string | null;
  coverImage?: { extraLarge?: string | null; large?: string | null; color?: string | null } | null;
  bannerImage?: string | null;
  episodes?: number | null;
  duration?: number | null;
  genres?: string[] | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null } | null;
  averageScore?: number | null;
  format?: string | null;
  status?: string | null;
  studios?: { nodes?: Array<{ name?: string | null }> | null } | null;
  nextAiringEpisode?: { airingAt?: number | null; episode?: number | null } | null;
  streamingEpisodes?: Array<{
    title?: string | null;
    thumbnail?: string | null;
    url?: string | null;
  }> | null;
  recommendations?: {
    nodes?: Array<{ mediaRecommendation?: RawAniListMedia | null }> | null;
  } | null;
}

async function anilistQuery<T>(
  query: string,
  variables: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const useCache = fetchImpl === fetch;
  const cacheKey = useCache ? `${query}::${JSON.stringify(variables)}` : '';

  if (useCache) {
    const cached = anilistResponseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existing = anilistInFlight.get(cacheKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const run = (async () => {
    const response = await fetchImpl(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ query, variables }),
    });

    const payload = (await response.json()) as {
      data?: T;
      errors?: Array<{ message?: string }>;
    };

    if (!response.ok || payload.errors?.length) {
      const reason = payload.errors?.map((e) => e.message).filter(Boolean).join('; ');
      throw new Error(reason || `AniList request failed (${response.status})`);
    }
    if (!payload.data) {
      throw new Error('AniList response contained no data');
    }
    if (useCache) {
      anilistResponseCache.set(cacheKey, {
        expiresAt: Date.now() + ANILIST_CACHE_TTL_MS,
        data: payload.data,
      });
    }
    return payload.data;
  })();

  if (useCache) {
    anilistInFlight.set(cacheKey, run);
  }
  try {
    return await run;
  } finally {
    if (useCache) anilistInFlight.delete(cacheKey);
  }
}

export function normalizeAniListMedia(raw: RawAniListMedia): MediaItem {
  const title = raw.title?.english || raw.title?.romaji || raw.title?.native || 'Untitled';
  const nextAt = raw.nextAiringEpisode?.airingAt
    ? new Date(raw.nextAiringEpisode.airingAt * 1000).toISOString()
    : null;
  const externalScore =
    raw.averageScore != null ? Math.round((raw.averageScore / 10) * 10) / 10 : null;

  return {
    id: buildMediaId('anilist', 'anime', raw.id),
    source: 'anilist',
    mediaType: 'anime',
    title,
    synopsis: cleanSynopsis(raw.description),
    posterUrl: raw.coverImage?.extraLarge ?? raw.coverImage?.large ?? null,
    backdropUrl: raw.bannerImage ?? null,
    accentColor: raw.coverImage?.color ?? null,
    totalUnits: raw.episodes ?? null,
    runtimeMins: raw.duration ?? null,
    genres: (raw.genres ?? []).filter((g): g is string => Boolean(g)),
    releaseYear: raw.seasonYear ?? raw.startDate?.year ?? null,
    nextAiringAt: nextAt,
    nextAiringEp: raw.nextAiringEpisode?.episode ?? null,
    externalScore,
    format: raw.format ?? null,
    airingStatus: raw.status ?? null,
    studiosOrNetworks: (raw.studios?.nodes ?? [])
      .map((s) => s.name)
      .filter((name): name is string => Boolean(name)),
  };
}

export type AniListSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

export function getCurrentAniListSeason(date: Date = new Date()): {
  season: AniListSeason;
  seasonYear: number;
} {
  const month = date.getUTCMonth();
  const seasonYear = date.getUTCFullYear();
  if (month <= 2) return { season: 'WINTER', seasonYear };
  if (month <= 5) return { season: 'SPRING', seasonYear };
  if (month <= 8) return { season: 'SUMMER', seasonYear };
  return { season: 'FALL', seasonYear };
}

export async function searchAnime(
  query: string,
  options: AniListRequestOptions & { page?: number; perPage?: number } = {},
): Promise<MediaItem[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const gql = `
    query SearchAnime($search: String!, $page: Int!, $perPage: Int!) {
      Page(page: $page, perPage: $perPage) {
        media(search: $search, type: ANIME, isAdult: false, sort: [SEARCH_MATCH, POPULARITY_DESC]) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
    }
  `;

  const data = await anilistQuery<{ Page?: { media?: RawAniListMedia[] } }>(
    gql,
    { search: trimmed, page: options.page ?? 1, perPage: options.perPage ?? 20 },
    options.fetchImpl,
  );

  return (data.Page?.media ?? []).map(normalizeAniListMedia);
}

export async function getTrendingAndSeasonal(
  options: AniListRequestOptions & {
    page?: number;
    perPage?: number;
    season?: AniListSeason;
    seasonYear?: number;
  } = {},
): Promise<{ trending: MediaItem[]; seasonal: MediaItem[]; topRated: MediaItem[] }> {
  const current = getCurrentAniListSeason();
  const season = options.season ?? current.season;
  const seasonYear = options.seasonYear ?? current.seasonYear;

  const gql = `
    query TrendingAndSeasonal($page: Int!, $perPage: Int!, $season: MediaSeason!, $seasonYear: Int!) {
      trending: Page(page: $page, perPage: $perPage) {
        media(type: ANIME, isAdult: false, sort: [TRENDING_DESC, POPULARITY_DESC]) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
      seasonal: Page(page: $page, perPage: $perPage) {
        media(type: ANIME, isAdult: false, season: $season, seasonYear: $seasonYear, sort: [POPULARITY_DESC]) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
      topRated: Page(page: $page, perPage: $perPage) {
        media(type: ANIME, isAdult: false, sort: [SCORE_DESC, POPULARITY_DESC]) {
          ${ANILIST_MEDIA_FIELDS}
        }
      }
    }
  `;

  const data = await anilistQuery<{
    trending?: { media?: RawAniListMedia[] };
    seasonal?: { media?: RawAniListMedia[] };
    topRated?: { media?: RawAniListMedia[] };
  }>(
    gql,
    { page: options.page ?? 1, perPage: options.perPage ?? 16, season, seasonYear },
    options.fetchImpl,
  );

  return {
    trending: (data.trending?.media ?? []).map(normalizeAniListMedia),
    seasonal: (data.seasonal?.media ?? []).map(normalizeAniListMedia),
    topRated: (data.topRated?.media ?? []).map(normalizeAniListMedia),
  };
}

export async function getAiringSchedule(
  options: AniListRequestOptions & {
    fromEpoch?: number;
    toEpoch?: number;
    page?: number;
    perPage?: number;
  } = {},
): Promise<AiringItem[]> {
  const fromEpoch = options.fromEpoch ?? Math.floor(Date.now() / 1000);
  const toEpoch = options.toEpoch ?? fromEpoch + 7 * 86400;

  const gql = `
    query AiringSchedule($fromEpoch: Int!, $toEpoch: Int!, $page: Int!, $perPage: Int!) {
      Page(page: $page, perPage: $perPage) {
        airingSchedules(airingAt_greater: $fromEpoch, airingAt_lesser: $toEpoch, sort: [TIME]) {
          airingAt
          timeUntilAiring
          episode
          media {
            ${ANILIST_MEDIA_FIELDS}
          }
        }
      }
    }
  `;

  const data = await anilistQuery<{
    Page?: {
      airingSchedules?: Array<{
        airingAt: number;
        timeUntilAiring: number;
        episode: number;
        media?: RawAniListMedia | null;
      }>;
    };
  }>(
    gql,
    { fromEpoch, toEpoch, page: options.page ?? 1, perPage: options.perPage ?? 50 },
    options.fetchImpl,
  );

  const items: AiringItem[] = [];
  for (const slot of data.Page?.airingSchedules ?? []) {
    if (!slot.media || slot.media.isAdult) continue;
    const normalized = normalizeAniListMedia(slot.media);
    items.push({
      mediaId: normalized.id,
      externalId: slot.media.id,
      title: normalized.title,
      posterUrl: normalized.posterUrl,
      backdropUrl: normalized.backdropUrl,
      episode: slot.episode,
      airingAt: new Date(slot.airingAt * 1000).toISOString(),
      timeUntilSeconds: slot.timeUntilAiring,
      genres: normalized.genres,
      totalUnits: normalized.totalUnits,
    });
  }
  return items;
}

export async function getAnimeDetail(
  idOrMediaId: number | string,
  options: AniListRequestOptions = {},
): Promise<MediaItem | null> {
  const id = parseNumericExternalId(idOrMediaId);
  const gql = `
    query AnimeDetail($id: Int!) {
      Media(id: $id, type: ANIME) {
        ${ANILIST_MEDIA_FIELDS}
      }
    }
  `;

  const data = await anilistQuery<{ Media?: RawAniListMedia | null }>(
    gql,
    { id },
    options.fetchImpl,
  );
  return data.Media ? normalizeAniListMedia(data.Media) : null;
}

function parseStreamingEpisodeTitle(
  rawTitle: string | null | undefined,
  fallbackNumber: number,
): { episodeNumber: number; title: string } {
  const text = (rawTitle ?? '').trim();
  if (!text) return { episodeNumber: fallbackNumber, title: `Episode ${fallbackNumber}` };

  const match = /^(?:episode|ep\.?)\s*(\d+)\s*[-–:.]?\s*(.*)$/i.exec(text);
  if (match) {
    const ep = Number.parseInt(match[1], 10);
    const title = match[2].trim() || `Episode ${ep}`;
    return { episodeNumber: ep, title };
  }
  return { episodeNumber: fallbackNumber, title: text };
}

export async function getAnimeEpisodesAndRecommendations(
  idOrMediaId: number | string,
  options: AniListRequestOptions = {},
): Promise<{ episodes: EpisodeItem[]; recommendations: MediaItem[] }> {
  const id = parseNumericExternalId(idOrMediaId);
  const mediaId = buildMediaId('anilist', 'anime', id);

  const gql = `
    query AnimeEpisodesAndRecs($id: Int!) {
      Media(id: $id, type: ANIME) {
        episodes
        duration
        streamingEpisodes {
          title
          thumbnail
          url
        }
        recommendations(sort: [RATING_DESC], page: 1, perPage: 12) {
          nodes {
            mediaRecommendation {
              ${ANILIST_MEDIA_FIELDS}
            }
          }
        }
      }
    }
  `;

  const data = await anilistQuery<{ Media?: (RawAniListMedia & { duration?: number | null }) | null }>(
    gql,
    { id },
    options.fetchImpl,
  );

  const media = data.Media;
  if (!media) return { episodes: [], recommendations: [] };

  const defaultRuntime = media.duration ?? null;
  const episodes: EpisodeItem[] = (media.streamingEpisodes ?? []).map((ep, index) => {
    const parsed = parseStreamingEpisodeTitle(ep.title, index + 1);
    return {
      id: `${mediaId}:ep:${parsed.episodeNumber}`,
      seasonNumber: 1,
      episodeNumber: parsed.episodeNumber,
      title: parsed.title,
      synopsis: null,
      thumbnailUrl: ep.thumbnail ?? null,
      airDate: null,
      runtimeMins: defaultRuntime,
      url: ep.url ?? null,
    };
  });

  const targetCount = Math.max(0, Math.min(media.episodes ?? 0, 200));
  if (episodes.length < targetCount) {
    const existingNumbers = new Set(episodes.map((ep) => ep.episodeNumber));
    for (let epNum = 1; epNum <= targetCount; epNum += 1) {
      if (existingNumbers.has(epNum)) continue;
      episodes.push({
        id: `${mediaId}:ep:${epNum}`,
        seasonNumber: 1,
        episodeNumber: epNum,
        title: `Episode ${epNum}`,
        synopsis: null,
        thumbnailUrl: null,
        airDate: null,
        runtimeMins: defaultRuntime,
        url: null,
      });
    }
  }

  const recommendations: MediaItem[] = [];
  for (const node of media.recommendations?.nodes ?? []) {
    const rec = node.mediaRecommendation;
    if (rec && !rec.isAdult) recommendations.push(normalizeAniListMedia(rec));
  }

  return { episodes, recommendations };
}

interface AniZipEpisode {
  episode?: string | number | null;
  episodeNumber?: number | null;
  title?: { en?: string | null; 'x-jat'?: string | null; ja?: string | null } | null;
  airDate?: string | null;
  airDateUtc?: string | null;
  image?: string | null;
  summary?: string | null;
  overview?: string | null;
  runtime?: number | null;
}

interface AniZipMappingResponse {
  episodes?: Record<string, AniZipEpisode | undefined> | null;
}

async function fetchAniZipEpisodes(
  anilistId: number,
  fetchImpl: typeof fetch = fetch,
): Promise<Map<number, AniZipEpisode>> {
  const byNumber = new Map<number, AniZipEpisode>();
  try {
    const res = await fetchImpl(`${ANIZIP_ENDPOINT}${anilistId}`);
    if (!res.ok) return byNumber;
    const payload = (await res.json()) as AniZipMappingResponse;
    for (const [key, ep] of Object.entries(payload.episodes ?? {})) {
      if (!ep) continue;
      const num =
        ep.episodeNumber ??
        (typeof ep.episode === 'number'
          ? ep.episode
          : Number.parseInt(String(ep.episode ?? key), 10));
      if (!Number.isInteger(num) || num <= 0 || byNumber.has(num)) continue;
      byNumber.set(num, ep);
    }
  } catch {
    // Best-effort enrichment only; never fail Show Detail when ani.zip is unavailable
  }
  return byNumber;
}

function buildEpisodeListFromRaw(
  mediaId: string,
  raw: RawAniListMedia,
  aniZipByEp: Map<number, AniZipEpisode>,
): EpisodeItem[] {
  const defaultRuntime = raw.duration ?? null;
  const byEpNum = new Map<number, EpisodeItem>();

  const parsedStreams = (raw.streamingEpisodes ?? []).map((ep, index) => ({
    raw: ep,
    parsed: parseStreamingEpisodeTitle(ep.title, index + 1),
  }));
  const targetCount = Math.max(0, Math.min(raw.episodes ?? 0, 200));
  const minStreamEp =
    parsedStreams.length > 0
      ? Math.min(...parsedStreams.map((s) => s.parsed.episodeNumber))
      : 1;
  // Normalize cour-shifted numbering (e.g. Solo Leveling S2 E13..E25 with episodes=13 -> E1..E13)
  const isCourShifted =
    minStreamEp > 1 && targetCount > 0 && parsedStreams.length <= targetCount + 2;

  parsedStreams.forEach(({ raw: ep, parsed }) => {
    const epNum = isCourShifted
      ? parsed.episodeNumber - (minStreamEp - 1)
      : parsed.episodeNumber;
    const meta = aniZipByEp.get(epNum);
    const zipTitle = meta?.title?.en?.trim() || meta?.title?.['x-jat']?.trim() || null;
    const cleanParsedTitle =
      parsed.title === `Episode ${parsed.episodeNumber}` && zipTitle ? zipTitle : parsed.title;
    byEpNum.set(epNum, {
      id: `${mediaId}:ep:${epNum}`,
      seasonNumber: 1,
      episodeNumber: epNum,
      title: cleanParsedTitle,
      synopsis: meta?.overview?.trim() || meta?.summary?.trim() || null,
      thumbnailUrl: ep.thumbnail ?? meta?.image ?? null,
      airDate: meta?.airDate?.slice(0, 10) || meta?.airDateUtc?.slice(0, 10) || null,
      runtimeMins: meta?.runtime ?? defaultRuntime,
      url: ep.url ?? null,
    });
  });

  for (let epNum = 1; epNum <= targetCount; epNum += 1) {
    if (byEpNum.has(epNum)) continue;
    const meta = aniZipByEp.get(epNum);
    const zipTitle = meta?.title?.en?.trim() || meta?.title?.['x-jat']?.trim() || null;
    byEpNum.set(epNum, {
      id: `${mediaId}:ep:${epNum}`,
      seasonNumber: 1,
      episodeNumber: epNum,
      title: zipTitle || `Episode ${epNum}`,
      synopsis: meta?.overview?.trim() || meta?.summary?.trim() || null,
      thumbnailUrl: meta?.image ?? null,
      airDate: meta?.airDate?.slice(0, 10) || meta?.airDateUtc?.slice(0, 10) || null,
      runtimeMins: meta?.runtime ?? defaultRuntime,
      url: null,
    });
  }

  return Array.from(byEpNum.values()).sort((a, b) => a.episodeNumber - b.episodeNumber);
}

/**
 * Fetches anime detail, episode metadata/screencaps (AniList + ani.zip), and recommendations
 * in a single AniList GraphQL request to avoid 429 rate-limiting and repeated cover fallbacks.
 */
export async function getAnimeDetailBundle(
  idOrMediaId: number | string,
  options: AniListRequestOptions = {},
): Promise<{
  media: MediaItem | null;
  episodes: EpisodeItem[];
  recommendations: MediaItem[];
}> {
  const id = parseNumericExternalId(idOrMediaId);
  const mediaId = buildMediaId('anilist', 'anime', id);
  const fetchFn = options.fetchImpl ?? fetch;

  const gql = `
    query AnimeDetailBundle($id: Int!) {
      Media(id: $id, type: ANIME) {
        ${ANILIST_MEDIA_FIELDS}
        streamingEpisodes {
          title
          thumbnail
          url
        }
        recommendations(sort: [RATING_DESC], page: 1, perPage: 12) {
          nodes {
            mediaRecommendation {
              ${ANILIST_MEDIA_FIELDS}
            }
          }
        }
      }
    }
  `;

  const [data, aniZipByEp] = await Promise.all([
    anilistQuery<{ Media?: RawAniListMedia | null }>(gql, { id }, fetchFn),
    fetchAniZipEpisodes(id, fetchFn),
  ]);

  const raw = data.Media;
  if (!raw) return { media: null, episodes: [], recommendations: [] };

  const media = normalizeAniListMedia(raw);
  const episodes = buildEpisodeListFromRaw(mediaId, raw, aniZipByEp);
  const recommendations: MediaItem[] = [];
  for (const node of raw.recommendations?.nodes ?? []) {
    const rec = node.mediaRecommendation;
    if (rec && !rec.isAdult) recommendations.push(normalizeAniListMedia(rec));
  }

  return { media, episodes, recommendations };
}

export async function fetchUserAnimeList(
  username: string,
  options: AniListRequestOptions = {},
): Promise<ImportRow[]> {
  const cleanUser = username.trim();
  if (!cleanUser) return [];

  const gql = `
    query UserAnimeList($userName: String!) {
      User(name: $userName) {
        favourites {
          anime(page: 1, perPage: 50) {
            nodes { id }
          }
        }
      }
      MediaListCollection(userName: $userName, type: ANIME) {
        lists {
          name
          entries {
            status
            progress
            score(format: POINT_10_DECIMAL)
            notes
            media {
              id
              idMal
              title { english romaji native }
              description(asHtml: false)
              coverImage { extraLarge large }
              bannerImage
              episodes
              duration
              genres
              seasonYear
              startDate { year }
              averageScore
              format
              status
            }
          }
        }
      }
    }
  `;

  const data = await anilistQuery<{
    User?: { favourites?: { anime?: { nodes?: Array<{ id: number }> } } } | null;
    MediaListCollection?: unknown;
  }>(gql, { userName: cleanUser }, options.fetchImpl);

  const favoriteIds = new Set(
    (data.User?.favourites?.anime?.nodes ?? []).map((n) => n.id),
  );

  return parseAniListExport({ MediaListCollection: data.MediaListCollection }, favoriteIds);
}
