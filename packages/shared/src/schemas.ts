import { z } from 'zod';

export const MEDIA_SOURCES = ['anilist'] as const;
export const MEDIA_TYPES = ['anime'] as const;
export const ENTRY_STATUSES = ['watching', 'completed', 'plan', 'paused', 'dropped'] as const;

export const MediaSourceSchema = z.enum(MEDIA_SOURCES);
export const MediaTypeSchema = z.enum(MEDIA_TYPES);
export const EntryStatusSchema = z.enum(ENTRY_STATUSES);

export const SeasonInfoSchema = z.object({
  seasonNumber: z.number().int().nonnegative(),
  name: z.string(),
  episodeCount: z.number().int().nonnegative(),
  airDate: z.string().nullable(),
  posterUrl: z.string().nullable(),
  overview: z.string().nullable(),
});

export const EpisodeItemSchema = z.object({
  id: z.string(),
  seasonNumber: z.number().int().nonnegative(),
  episodeNumber: z.number().int().nonnegative(),
  title: z.string(),
  synopsis: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  airDate: z.string().nullable(),
  runtimeMins: z.number().int().nonnegative().nullable(),
  url: z.string().nullable().optional(),
});

export const EpisodeGuideSchema = z.object({
  mediaId: z.string(),
  seasons: z.array(SeasonInfoSchema),
  seasonNumber: z.number().int().nonnegative(),
  episodes: z.array(EpisodeItemSchema),
});

export const MediaItemSchema = z.object({
  id: z.string().min(1),
  source: MediaSourceSchema,
  mediaType: MediaTypeSchema,
  title: z.string().min(1),
  synopsis: z.string().nullable(),
  posterUrl: z.string().nullable(),
  backdropUrl: z.string().nullable(),
  accentColor: z.string().nullable().optional(),
  totalUnits: z.number().int().nonnegative().nullable(),
  runtimeMins: z.number().int().nonnegative().nullable(),
  genres: z.array(z.string()),
  releaseYear: z.number().int().nullable(),
  nextAiringAt: z.string().nullable(),
  nextAiringEp: z.number().int().nonnegative().nullable(),
  externalScore: z.number().min(0).max(10).nullable().optional(),
  format: z.string().nullable().optional(),
  airingStatus: z.string().nullable().optional(),
  studiosOrNetworks: z.array(z.string()).optional(),
  seasons: z.array(SeasonInfoSchema).optional(),
});

export const TrackerEntrySchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  mediaId: z.string().min(1),
  status: EntryStatusSchema,
  progress: z.number().int().nonnegative(),
  score: z.number().min(0).max(10).nullable(),
  isFavorite: z.boolean(),
  notes: z.string().nullable(),
  updatedAt: z.string(),
  media: MediaItemSchema.optional(),
});

export const UpsertEntryInputSchema = z.object({
  userId: z.string().min(1),
  mediaId: z.string().min(1),
  status: EntryStatusSchema,
  progress: z.number().int().nonnegative().default(0),
  score: z.number().min(0).max(10).nullable().optional(),
  isFavorite: z.boolean().optional(),
  notes: z.string().nullable().optional(),
});

export const ProfileSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(2),
  displayName: z.string().nullable(),
  bio: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  bannerUrl: z.string().nullable(),
  isPublic: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const UpdateProfileInputSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2)
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/),
  displayName: z.string().trim().max(60).nullable().optional(),
  bio: z.string().trim().max(280).nullable().optional(),
  isPublic: z.boolean().optional(),
});

export const ActivityLogSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  mediaId: z.string().min(1),
  delta: z.number().int(),
  newProgress: z.number().int().nonnegative(),
  loggedOn: z.string(),
  createdAt: z.string(),
});

export const AiringItemSchema = z.object({
  mediaId: z.string().min(1),
  externalId: z.number().int().positive(),
  title: z.string().min(1),
  posterUrl: z.string().nullable(),
  backdropUrl: z.string().nullable(),
  episode: z.number().int().nonnegative(),
  airingAt: z.string(),
  timeUntilSeconds: z.number().int(),
  genres: z.array(z.string()),
  totalUnits: z.number().int().nonnegative().nullable(),
});

export const ProfileStatsSchema = z.object({
  totalTitles: z.number().int().nonnegative(),
  completedTitles: z.number().int().nonnegative(),
  watchingTitles: z.number().int().nonnegative(),
  totalEpisodes: z.number().int().nonnegative(),
  watchMinutes: z.number().nonnegative(),
  watchDays: z.number().nonnegative(),
  meanScore: z.number().min(0).max(10).nullable(),
  byStatus: z.record(EntryStatusSchema, z.number().int().nonnegative()),
  byMediaType: z.record(
    MediaTypeSchema,
    z.object({
      count: z.number().int().nonnegative(),
      episodes: z.number().int().nonnegative(),
      watchMinutes: z.number().nonnegative(),
    }),
  ),
  topGenres: z.array(
    z.object({
      genre: z.string(),
      count: z.number().int().nonnegative(),
      meanScore: z.number().min(0).max(10).nullable(),
    }),
  ),
  scoreDistribution: z.array(
    z.object({
      bucket: z.number().int().min(0).max(10),
      label: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
});

export const HeatmapDaySchema = z.object({
  date: z.string(),
  count: z.number().int().nonnegative(),
  episodes: z.number().int().nonnegative(),
  level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
});

export const ActivityHeatmapSchema = z.object({
  weeks: z.array(z.array(HeatmapDaySchema)),
  totalEvents: z.number().int().nonnegative(),
  totalEpisodes: z.number().int().nonnegative(),
  activeDays: z.number().int().nonnegative(),
  startDate: z.string(),
  endDate: z.string(),
});

export const CollectionItemSchema = z.object({
  id: z.string().min(1),
  collectionId: z.string().min(1),
  entryId: z.string().min(1),
  position: z.number().int().nonnegative(),
  addedAt: z.string(),
  entry: TrackerEntrySchema.optional(),
});

export const CollectionSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().nullable(),
  sortOrder: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
  items: z.array(CollectionItemSchema).optional(),
});

export const ImportRowSchema = z.object({
  source: z.enum(['anilist', 'mal']),
  mediaType: MediaTypeSchema,
  title: z.string().min(1),
  externalId: z.number().int().positive().nullable().optional(),
  malId: z.number().int().positive().nullable().optional(),
  mediaId: z.string().min(1).nullable().optional(),
  releaseYear: z.number().int().nullable().optional(),
  status: EntryStatusSchema,
  progress: z.number().int().nonnegative(),
  score: z.number().min(0).max(10).nullable(),
  isFavorite: z.boolean().optional(),
  notes: z.string().nullable().optional(),
  media: MediaItemSchema.optional(),
});

export function buildMediaId(
  _source: z.infer<typeof MediaSourceSchema>,
  _mediaType: z.infer<typeof MediaTypeSchema>,
  externalId: number,
): string {
  return `anilist:${externalId}`;
}

export function parseMediaId(mediaId: string): {
  source: z.infer<typeof MediaSourceSchema>;
  mediaType: z.infer<typeof MediaTypeSchema>;
  externalId: number;
} | null {
  const anilistMatch = /^anilist:(\d+)$/.exec(mediaId);
  if (anilistMatch) {
    return { source: 'anilist', mediaType: 'anime', externalId: Number(anilistMatch[1]) };
  }
  return null;
}

export function parseNumericExternalId(idOrMediaId: number | string): number {
  if (typeof idOrMediaId === 'number') {
    if (!Number.isInteger(idOrMediaId) || idOrMediaId <= 0) {
      throw new Error(`Invalid external media id: ${idOrMediaId}`);
    }
    return idOrMediaId;
  }
  const parsed = parseMediaId(idOrMediaId);
  if (parsed) return parsed.externalId;
  const numeric = Number(idOrMediaId);
  if (Number.isInteger(numeric) && numeric > 0) return numeric;
  throw new Error(`Invalid media id: ${idOrMediaId}`);
}
