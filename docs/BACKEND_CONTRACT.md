# Kiroku Backend & Shared Core Contract

Concise integration reference for `apps/web` (Next.js) and `apps/mobile` (Expo) consuming `@kiroku/shared` and Supabase (`supabase/migrations/0001_init.sql`).

---

## 1. Monorepo & Environment

- **Package:** `@kiroku/shared` (`packages/shared/src/index.ts`, `"type": "module"`).
  - Next.js: add `transpilePackages: ['@kiroku/shared']` in `next.config.*` and extend `../../tsconfig.base.json`.
  - Expo: extend `../../tsconfig.base.json` (already maps `@kiroku/shared` -> `packages/shared/src/index.ts`).
- **Environment variables** (see `.env.example`):
  - Web: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
  - Mobile: `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

---

## 2. Database Schema & RLS (`supabase/migrations/0001_init.sql`)

| Table | Key Columns | RLS Policy Summary |
| --- | --- | --- |
| `profiles` | `id (uuid PK -> auth.users)`, `username (unique)`, `display_name`, `bio`, `avatar_url`, `banner_url`, `is_public (bool default true)`, `created_at`, `updated_at` | Owner full CRUD (`auth.uid() = id`); public `SELECT` where `is_public = true` |
| `media_cache` | `id (text PK)`, `source ('anilist'\|'tmdb' in SQL; V1 uses 'anilist')`, `media_type ('anime'\|'movie'\|'tv' in SQL; V1 uses 'anime')`, `title`, `synopsis`, `poster_url`, `backdrop_url`, `total_units`, `runtime_mins`, `genres (text[])`, `release_year`, `next_airing_at`, `next_airing_ep`, `updated_at` | Public `SELECT`; authenticated `INSERT`/`UPDATE` |
| `entries` | `id`, `user_id`, `media_id -> media_cache`, `status ('watching'\|'completed'\|'plan'\|'paused'\|'dropped')`, `progress`, `score (numeric(3,1) 0..10)`, `is_favorite`, `notes`, `updated_at`, `unique(user_id, media_id)` | Owner full CRUD; public `SELECT` when owner `profiles.is_public = true` |
| `activity_logs` | `id`, `user_id`, `media_id`, `delta`, `new_progress`, `logged_on (date)`, `created_at` | Owner full CRUD; public `SELECT` when owner `profiles.is_public = true` |
| `collections` | `id`, `user_id`, `title`, `description`, `sort_order`, `created_at`, `updated_at` | Owner full CRUD; public `SELECT` when owner `profiles.is_public = true` |
| `collection_items` | `id`, `collection_id -> collections`, `entry_id -> entries`, `position`, `added_at`, `unique(collection_id, entry_id)` | Owner full CRUD (must own both collection & entry); public `SELECT` when owner `profiles.is_public = true` |

**Canonical `media_cache.id` format (V1 Anime-only):**
- AniList anime: `anilist:<id>` (e.g. `anilist:154587`)
  - Note: `0001_init.sql` retains `'tmdb'`, `'movie'`, and `'tv'` check constraints for V2 readiness, while `@kiroku/shared` V1 enforces `MEDIA_SOURCES = ['anilist']` and `MEDIA_TYPES = ['anime']`.

Helpers: `buildMediaId(source, mediaType, externalId)`, `parseMediaId(mediaId)`, `parseNumericExternalId(idOrMediaId)`.

---

## 3. Exported `@kiroku/shared` API

### Types & Zod Schemas (`src/types.ts`, `src/schemas.ts`)
- Constants: `MEDIA_SOURCES`, `MEDIA_TYPES`, `ENTRY_STATUSES`
- Types (+ matching `<Name>Schema` Zod validators):
  - `MediaSource`, `MediaType`, `EntryStatus`
  - `MediaItem`, `TrackerEntry`, `UpsertEntryInput`
  - `Profile`, `UpdateProfileInput`, `ActivityLog`, `PublicProfileData`
  - `AiringItem`, `SeasonInfo`, `EpisodeItem`, `EpisodeGuide`
  - `ProfileStats`, `HeatmapDay`, `ActivityHeatmap`
  - `Collection`, `CollectionItem`, `ImportRow`

### AniList Client (`src/anilist.ts`)
No API key required (`https://graphql.anilist.co`).
- `searchAnime(query, { page?, perPage?, fetchImpl? }) => Promise<MediaItem[]>`
- `getTrendingAndSeasonal({ page?, perPage?, season?, seasonYear?, fetchImpl? }) => Promise<{ trending: MediaItem[]; seasonal: MediaItem[] }>`
- `getAiringSchedule({ fromEpoch?, toEpoch?, page?, perPage?, fetchImpl? }) => Promise<AiringItem[]>`
- `getAnimeDetail(idOrMediaId, { fetchImpl? }) => Promise<MediaItem | null>`
- `getAnimeEpisodesAndRecommendations(idOrMediaId, { fetchImpl? }) => Promise<{ episodes: EpisodeItem[]; recommendations: MediaItem[] }>` (synthesizes numbered `Episode 1..N` items capped at `min(episodes, 200)` when `streamingEpisodes` is empty or shorter than `episodes`)
- `fetchUserAnimeList(username, { fetchImpl? }) => Promise<ImportRow[]>`
- Helpers: `normalizeAniListMedia`, `getCurrentAniListSeason`

### Stats & 52-Week Heatmap (`src/stats.ts`)
- `computeTasteStats(entries, mediaMap) => ProfileStats` (totals, watch minutes/days, mean score, `byStatus`, `byMediaType` (`anime` only), `topGenres`, `0–10` `scoreDistribution`)
- `buildActivityHeatmap(logs, weeksOrOptions = 52) => ActivityHeatmap` (52 Sunday–Saturday columns with `count`, `episodes`, and `level: 0 | 1 | 2 | 3 | 4`)
- `computeSeasonCumulativeProgress(seasons, targetSeasonNumber, currentProgress?) => number`

### Importers (`src/importers.ts`)
- `parseAniListExport(input, favoriteIds?) => ImportRow[]`
- `parseMalXml(xml) => ImportRow[]` (`my_score = 0` normalized to `null`)
- `deduplicateImportRows(rows) => ImportRow[]` (merges duplicates across lists)
- Helpers: `cleanSynopsis`, `decodeEntities`, `mapAniListStatus`

### Supabase Repository (`src/supabase.ts`)
- `createKirokuSupabaseClient(url, anonKey, options?) => KirokuSupabaseClient`
- Profiles & Public View:
  - `getProfileByUsername(client, username)`
  - `upsertProfile(client, { id, username, displayName?, bio?, avatarUrl?, bannerUrl?, isPublic? })` (validates `username`, `displayName`, `bio`, `isPublic` with `UpdateProfileInputSchema`; maps Postgres `23505` / `idx_profiles_username_lower` to `'That username is already taken.'`)
  - `getPublicProfileData(client, username) => Promise<PublicProfileData | null>`
- Media & Entries:
  - `upsertMediaCache(client, media)`
  - `getEntriesByUserId(client, userId, { status? })`
  - `upsertEntry(client, input, media?, { logActivity? })` (validates `input` with `UpsertEntryInputSchema`; inserts `activity_logs` when progress increases and `logActivity !== false`)
  - `incrementProgress(client, { userId, mediaId, delta?, media? })` (auto-completes at `totalUnits`, reverts to `'watching'` on decrement below `totalUnits`)
  - `markSeasonWatched(client, { userId, media, seasons, targetSeasonNumber })`
  - `deleteEntry(client, userId, entryId)`
- Collections & Batch Import:
  - `getUserCollections(client, userId, entryById?)`
  - `createCollection(client, { userId, title, description?, sortOrder? })`
  - `deleteCollection(client, userId, collectionId)`
  - `addCollectionItem(client, { collectionId, entryId, position? })`
  - `removeCollectionItem(client, collectionId, entryId)`
  - `importEntriesBatch(client, userId, rows) => Promise<{ importedCount: number; skippedCount: number }>` (note: MAL rows must have `mediaId` and `media` resolved via AniList search before calling `importEntriesBatch`; unresolved rows are counted in `skippedCount`)
