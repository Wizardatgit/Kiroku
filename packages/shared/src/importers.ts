import { buildMediaId } from './schemas.ts';
import type { EntryStatus, ImportRow, MediaItem } from './types.ts';

const STATUS_PRIORITY: Record<EntryStatus, number> = {
  completed: 5,
  watching: 4,
  paused: 3,
  dropped: 2,
  plan: 1,
};

const ENTITY_MAP: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
};

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (_, entity: string) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      const code = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    }
    if (entity.startsWith('#')) {
      const code = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    }
    return ENTITY_MAP[entity] ?? _;
  });
}

export function cleanSynopsis(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const text = decodeEntities(
    raw
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/p>/gi, '\n')
      .replace(/<[^>]+>/g, ''),
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > 0 ? text : null;
}

export function mapAniListStatus(status: string | null | undefined): EntryStatus {
  switch ((status ?? '').toUpperCase()) {
    case 'CURRENT':
    case 'REPEATING':
      return 'watching';
    case 'COMPLETED':
      return 'completed';
    case 'PAUSED':
      return 'paused';
    case 'DROPPED':
      return 'dropped';
    case 'PLANNING':
    default:
      return 'plan';
  }
}

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf]+/g, ' ')
    .trim();
}

function normalizeTenPointScore(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  const scaled = num > 10 ? num / 10 : num;
  return Math.min(10, Math.max(0, Math.round(scaled * 10) / 10));
}

function pickHigherStatus(a: EntryStatus, b: EntryStatus): EntryStatus {
  return STATUS_PRIORITY[b] > STATUS_PRIORITY[a] ? b : a;
}

export function deduplicateImportRows(rows: ImportRow[]): ImportRow[] {
  const byKey = new Map<string, ImportRow>();

  for (const row of rows) {
    const key = row.mediaId
      ? `id:${row.mediaId}`
      : row.malId
        ? `mal:${row.malId}`
        : `${row.mediaType}:${normalizeTitleKey(row.title)}:${row.releaseYear ?? ''}`;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...row });
      continue;
    }

    byKey.set(key, {
      ...existing,
      source: row.source,
      externalId: row.externalId ?? existing.externalId ?? null,
      malId: row.malId ?? existing.malId ?? null,
      mediaId: row.mediaId ?? existing.mediaId ?? null,
      releaseYear: row.releaseYear ?? existing.releaseYear ?? null,
      status: pickHigherStatus(existing.status, row.status),
      progress: Math.max(existing.progress, row.progress),
      score: row.score ?? existing.score ?? null,
      isFavorite: Boolean(existing.isFavorite || row.isFavorite),
      notes: row.notes || existing.notes || null,
      media: row.media ?? existing.media,
    });
  }

  return Array.from(byKey.values());
}

interface RawAniListMediaLike {
  id?: number;
  idMal?: number | null;
  title?: { english?: string | null; romaji?: string | null; native?: string | null } | null;
  description?: string | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  bannerImage?: string | null;
  episodes?: number | null;
  duration?: number | null;
  genres?: string[] | null;
  seasonYear?: number | null;
  startDate?: { year?: number | null } | null;
  averageScore?: number | null;
  format?: string | null;
  status?: string | null;
}

interface RawAniListEntryLike {
  status?: string | null;
  progress?: number | null;
  score?: number | null;
  notes?: string | null;
  media?: RawAniListMediaLike | null;
}

export function parseAniListExport(
  input: string | unknown,
  favoriteIds?: ReadonlySet<number>,
): ImportRow[] {
  const parsed = typeof input === 'string' ? (JSON.parse(input) as unknown) : input;
  if (!parsed || typeof parsed !== 'object') return [];

  if (Array.isArray(parsed)) {
    const directRows: ImportRow[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      if (typeof obj.title === 'string' && typeof obj.status === 'string') {
        directRows.push({
          source: 'anilist',
          mediaType: 'anime',
          title: obj.title,
          externalId: typeof obj.externalId === 'number' ? obj.externalId : null,
          malId: typeof obj.malId === 'number' ? obj.malId : null,
          mediaId: typeof obj.mediaId === 'string' ? obj.mediaId : null,
          releaseYear: typeof obj.releaseYear === 'number' ? obj.releaseYear : null,
          status: mapAniListStatus(obj.status),
          progress: Math.max(0, Math.trunc(Number(obj.progress ?? 0) || 0)),
          score: normalizeTenPointScore(obj.score),
          isFavorite: Boolean(obj.isFavorite),
          notes: typeof obj.notes === 'string' ? obj.notes : null,
        });
      }
    }
    return deduplicateImportRows(directRows);
  }

  const root = parsed as Record<string, unknown>;
  const data = (root.data && typeof root.data === 'object' ? root.data : root) as Record<
    string,
    unknown
  >;
  const collection = (
    data.MediaListCollection && typeof data.MediaListCollection === 'object'
      ? data.MediaListCollection
      : data
  ) as { lists?: Array<{ entries?: RawAniListEntryLike[] }> };

  const lists = Array.isArray(collection.lists) ? collection.lists : [];
  const rows: ImportRow[] = [];

  for (const list of lists) {
    for (const entry of list.entries ?? []) {
      const m = entry.media;
      if (!m || typeof m.id !== 'number') continue;
      const title = m.title?.english || m.title?.romaji || m.title?.native;
      if (!title) continue;

      const mediaId = buildMediaId('anilist', 'anime', m.id);
      const releaseYear = m.seasonYear ?? m.startDate?.year ?? null;
      const media: MediaItem = {
        id: mediaId,
        source: 'anilist',
        mediaType: 'anime',
        title,
        synopsis: cleanSynopsis(m.description),
        posterUrl: m.coverImage?.extraLarge ?? m.coverImage?.large ?? null,
        backdropUrl: m.bannerImage ?? null,
        totalUnits: m.episodes ?? null,
        runtimeMins: m.duration ?? null,
        genres: Array.isArray(m.genres) ? m.genres.filter(Boolean) : [],
        releaseYear,
        nextAiringAt: null,
        nextAiringEp: null,
        externalScore: normalizeTenPointScore(m.averageScore),
        format: m.format ?? null,
        airingStatus: m.status ?? null,
      };

      rows.push({
        source: 'anilist',
        mediaType: 'anime',
        title,
        externalId: m.id,
        malId: m.idMal ?? null,
        mediaId,
        releaseYear,
        status: mapAniListStatus(entry.status),
        progress: Math.max(0, Math.trunc(Number(entry.progress ?? 0) || 0)),
        score: normalizeTenPointScore(entry.score),
        isFavorite: favoriteIds?.has(m.id) ?? false,
        notes: entry.notes?.trim() ? entry.notes.trim() : null,
        media,
      });
    }
  }

  return deduplicateImportRows(rows);
}

function readXmlTag(block: string, tag: string): string {
  const match = new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(block);
  if (!match) return '';
  const raw = match[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(raw);
  return decodeEntities((cdata ? cdata[1] : raw).trim());
}

function mapMalStatus(raw: string): EntryStatus {
  const val = raw.trim().toLowerCase();
  if (val === 'watching' || val === '1') return 'watching';
  if (val === 'completed' || val === '2') return 'completed';
  if (val === 'on-hold' || val === 'on hold' || val === '3') return 'paused';
  if (val === 'dropped' || val === '4') return 'dropped';
  return 'plan';
}

export function parseMalXml(xml: string): ImportRow[] {
  const rows: ImportRow[] = [];
  const animeBlocks = xml.match(/<anime\b[^>]*>[\s\S]*?<\/anime>/gi) ?? [];

  for (const block of animeBlocks) {
    const title = readXmlTag(block, 'series_title');
    if (!title) continue;

    const malIdRaw = Number.parseInt(readXmlTag(block, 'series_animedb_id'), 10);
    const malId = Number.isInteger(malIdRaw) && malIdRaw > 0 ? malIdRaw : null;
    const watchedRaw = Number.parseInt(readXmlTag(block, 'my_watched_episodes'), 10);
    const progress = Number.isInteger(watchedRaw) && watchedRaw >= 0 ? watchedRaw : 0;
    const score = normalizeTenPointScore(readXmlTag(block, 'my_score'));
    const status = mapMalStatus(readXmlTag(block, 'my_status'));
    const notes = readXmlTag(block, 'my_comments') || null;

    rows.push({
      source: 'mal',
      mediaType: 'anime',
      title,
      malId,
      externalId: malId,
      mediaId: null,
      releaseYear: null,
      status,
      progress,
      score,
      isFavorite: false,
      notes,
    });
  }

  return deduplicateImportRows(rows);
}
