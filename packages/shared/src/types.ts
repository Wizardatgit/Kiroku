import type { z } from 'zod';
import type {
  ActivityHeatmapSchema,
  ActivityLogSchema,
  AiringItemSchema,
  CollectionItemSchema,
  CollectionSchema,
  EntryStatusSchema,
  EpisodeGuideSchema,
  EpisodeItemSchema,
  HeatmapDaySchema,
  ImportRowSchema,
  MediaItemSchema,
  MediaSourceSchema,
  MediaTypeSchema,
  ProfileSchema,
  ProfileStatsSchema,
  SeasonInfoSchema,
  TrackerEntrySchema,
  UpdateProfileInputSchema,
  UpsertEntryInputSchema,
} from './schemas.ts';

export type MediaSource = z.infer<typeof MediaSourceSchema>;
export type MediaType = z.infer<typeof MediaTypeSchema>;
export type EntryStatus = z.infer<typeof EntryStatusSchema>;
export type SeasonInfo = z.infer<typeof SeasonInfoSchema>;
export type EpisodeItem = z.infer<typeof EpisodeItemSchema>;
export type EpisodeGuide = z.infer<typeof EpisodeGuideSchema>;
export type MediaItem = z.infer<typeof MediaItemSchema>;
export type TrackerEntry = z.infer<typeof TrackerEntrySchema>;
export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;
export type UpsertEntryInput = z.infer<typeof UpsertEntryInputSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type ActivityLog = z.infer<typeof ActivityLogSchema>;
export type AiringItem = z.infer<typeof AiringItemSchema>;
export type ProfileStats = z.infer<typeof ProfileStatsSchema>;
export type HeatmapDay = z.infer<typeof HeatmapDaySchema>;
export type ActivityHeatmap = z.infer<typeof ActivityHeatmapSchema>;
export type CollectionItem = z.infer<typeof CollectionItemSchema>;
export type Collection = z.infer<typeof CollectionSchema>;
export type ImportRow = z.infer<typeof ImportRowSchema>;

export interface PublicProfileData {
  profile: Profile;
  entries: TrackerEntry[];
  favorites: TrackerEntry[];
  stats: ProfileStats;
  heatmap: ActivityHeatmap;
  collections: Collection[];
}
