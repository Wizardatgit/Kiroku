import {
  createClient,
  type SupabaseClient,
  type SupabaseClientOptions,
} from '@supabase/supabase-js';
import { deduplicateImportRows } from './importers.ts';
import { UpdateProfileInputSchema, UpsertEntryInputSchema } from './schemas.ts';
import {
  buildActivityHeatmap,
  computeSeasonCumulativeProgress,
  computeTasteStats,
} from './stats.ts';
import type {
  ActivityLog,
  Collection,
  CollectionItem,
  EntryStatus,
  ImportRow,
  MediaItem,
  MediaSource,
  MediaType,
  Profile,
  PublicProfileData,
  SeasonInfo,
  TrackerEntry,
  UpdateProfileInput,
  UpsertEntryInput,
} from './types.ts';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string | null;
          bio: string | null;
          avatar_url: string | null;
          banner_url: string | null;
          is_public: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name?: string | null;
          bio?: string | null;
          avatar_url?: string | null;
          banner_url?: string | null;
          is_public?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          display_name?: string | null;
          bio?: string | null;
          avatar_url?: string | null;
          banner_url?: string | null;
          is_public?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      media_cache: {
        Row: {
          id: string;
          source: MediaSource;
          media_type: MediaType;
          title: string;
          synopsis: string | null;
          poster_url: string | null;
          backdrop_url: string | null;
          total_units: number | null;
          runtime_mins: number | null;
          genres: string[];
          release_year: number | null;
          next_airing_at: string | null;
          next_airing_ep: number | null;
          updated_at: string;
        };
        Insert: {
          id: string;
          source: MediaSource;
          media_type: MediaType;
          title: string;
          synopsis?: string | null;
          poster_url?: string | null;
          backdrop_url?: string | null;
          total_units?: number | null;
          runtime_mins?: number | null;
          genres?: string[];
          release_year?: number | null;
          next_airing_at?: string | null;
          next_airing_ep?: number | null;
          updated_at?: string;
        };
        Update: {
          source?: MediaSource;
          media_type?: MediaType;
          title?: string;
          synopsis?: string | null;
          poster_url?: string | null;
          backdrop_url?: string | null;
          total_units?: number | null;
          runtime_mins?: number | null;
          genres?: string[];
          release_year?: number | null;
          next_airing_at?: string | null;
          next_airing_ep?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      entries: {
        Row: {
          id: string;
          user_id: string;
          media_id: string;
          status: EntryStatus;
          progress: number;
          score: number | null;
          is_favorite: boolean;
          notes: string | null;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          media_id: string;
          status: EntryStatus;
          progress?: number;
          score?: number | null;
          is_favorite?: boolean;
          notes?: string | null;
          updated_at?: string;
        };
        Update: {
          status?: EntryStatus;
          progress?: number;
          score?: number | null;
          is_favorite?: boolean;
          notes?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'entries_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'entries_media_id_fkey';
            columns: ['media_id'];
            isOneToOne: false;
            referencedRelation: 'media_cache';
            referencedColumns: ['id'];
          },
        ];
      };
      activity_logs: {
        Row: {
          id: string;
          user_id: string;
          media_id: string;
          delta: number;
          new_progress: number;
          logged_on: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          media_id: string;
          delta: number;
          new_progress: number;
          logged_on?: string;
          created_at?: string;
        };
        Update: {
          delta?: number;
          new_progress?: number;
          logged_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'activity_logs_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'activity_logs_media_id_fkey';
            columns: ['media_id'];
            isOneToOne: false;
            referencedRelation: 'media_cache';
            referencedColumns: ['id'];
          },
        ];
      };
      collections: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          description: string | null;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          description?: string | null;
          sort_order?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string | null;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'collections_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      collection_items: {
        Row: {
          id: string;
          collection_id: string;
          entry_id: string;
          position: number;
          added_at: string;
        };
        Insert: {
          id?: string;
          collection_id: string;
          entry_id: string;
          position?: number;
          added_at?: string;
        };
        Update: {
          position?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'collection_items_collection_id_fkey';
            columns: ['collection_id'];
            isOneToOne: false;
            referencedRelation: 'collections';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'collection_items_entry_id_fkey';
            columns: ['entry_id'];
            isOneToOne: false;
            referencedRelation: 'entries';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
  };
}

export type KirokuSupabaseClient = SupabaseClient<Database>;

export function createKirokuSupabaseClient(
  url: string,
  anonKey: string,
  options?: SupabaseClientOptions<'public'>,
): KirokuSupabaseClient {
  return createClient<Database>(url, anonKey, options);
}

type ProfileRow = Database['public']['Tables']['profiles']['Row'];
type MediaRow = Database['public']['Tables']['media_cache']['Row'];
type EntryRow = Database['public']['Tables']['entries']['Row'];
type ActivityLogRow = Database['public']['Tables']['activity_logs']['Row'];
type CollectionRow = Database['public']['Tables']['collections']['Row'];
type CollectionItemRow = Database['public']['Tables']['collection_items']['Row'];

export function mapProfileRow(row: ProfileRow): Profile {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    bannerUrl: row.banner_url,
    isPublic: row.is_public,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapMediaRow(row: MediaRow): MediaItem {
  return {
    id: row.id,
    source: row.source,
    mediaType: row.media_type,
    title: row.title,
    synopsis: row.synopsis,
    posterUrl: row.poster_url,
    backdropUrl: row.backdrop_url,
    totalUnits: row.total_units,
    runtimeMins: row.runtime_mins,
    genres: row.genres ?? [],
    releaseYear: row.release_year,
    nextAiringAt: row.next_airing_at,
    nextAiringEp: row.next_airing_ep,
  };
}

export function mapEntryRow(row: EntryRow, media?: MediaRow | null): TrackerEntry {
  return {
    id: row.id,
    userId: row.user_id,
    mediaId: row.media_id,
    status: row.status,
    progress: row.progress,
    score: row.score == null ? null : Number(row.score),
    isFavorite: row.is_favorite,
    notes: row.notes,
    updatedAt: row.updated_at,
    media: media ? mapMediaRow(media) : undefined,
  };
}

export function mapActivityLogRow(row: ActivityLogRow): ActivityLog {
  return {
    id: row.id,
    userId: row.user_id,
    mediaId: row.media_id,
    delta: row.delta,
    newProgress: row.new_progress,
    loggedOn: row.logged_on,
    createdAt: row.created_at,
  };
}

function toMediaCacheInsert(media: MediaItem): Database['public']['Tables']['media_cache']['Insert'] {
  return {
    id: media.id,
    source: media.source,
    media_type: media.mediaType,
    title: media.title,
    synopsis: media.synopsis,
    poster_url: media.posterUrl,
    backdrop_url: media.backdropUrl,
    total_units: media.totalUnits,
    runtime_mins: media.runtimeMins,
    genres: media.genres,
    release_year: media.releaseYear,
    next_airing_at: media.nextAiringAt,
    next_airing_ep: media.nextAiringEp,
  };
}

export async function getProfileByUsername(
  client: KirokuSupabaseClient,
  username: string,
): Promise<Profile | null> {
  const escaped = username.trim().replace(/[\\%_]/g, '\\$&');
  if (!escaped) return null;

  const { data, error } = await client
    .from('profiles')
    .select('*')
    .ilike('username', escaped)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ? mapProfileRow(data) : null;
}

export async function upsertProfile(
  client: KirokuSupabaseClient,
  input: UpdateProfileInput & {
    id: string;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
  },
): Promise<Profile> {
  const validated = UpdateProfileInputSchema.parse({
    username: input.username,
    displayName: input.displayName,
    bio: input.bio,
    isPublic: input.isPublic,
  });

  const { data, error } = await client
    .from('profiles')
    .upsert(
      {
        id: input.id,
        username: validated.username,
        display_name: validated.displayName ?? null,
        bio: validated.bio ?? null,
        avatar_url: input.avatarUrl ?? null,
        banner_url: input.bannerUrl ?? null,
        is_public: validated.isPublic ?? true,
      },
      { onConflict: 'id' },
    )
    .select('*')
    .single();

  if (error) {
    if (error.code === '23505' || error.message.includes('idx_profiles_username_lower')) {
      throw new Error('That username is already taken.');
    }
    throw new Error(error.message);
  }
  return mapProfileRow(data);
}

export async function upsertMediaCache(
  client: KirokuSupabaseClient,
  media: MediaItem | MediaItem[],
): Promise<MediaItem[]> {
  const items = Array.isArray(media) ? media : [media];
  if (items.length === 0) return [];

  const deduped = Array.from(new Map(items.map((m) => [m.id, m])).values());
  const { data, error } = await client
    .from('media_cache')
    .upsert(deduped.map(toMediaCacheInsert), { onConflict: 'id' })
    .select('*');

  if (error) throw new Error(error.message);
  return (data ?? []).map(mapMediaRow);
}

export async function getEntriesByUserId(
  client: KirokuSupabaseClient,
  userId: string,
  options: { status?: EntryStatus } = {},
): Promise<TrackerEntry[]> {
  let query = client
    .from('entries')
    .select('*, media_cache(*)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false });

  if (options.status) {
    query = query.eq('status', options.status);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const joined = (row as EntryRow & { media_cache?: MediaRow | null }).media_cache ?? null;
    return mapEntryRow(row, joined);
  });
}

export async function upsertEntry(
  client: KirokuSupabaseClient,
  input: UpsertEntryInput,
  media?: MediaItem,
  options: { logActivity?: boolean } = {},
): Promise<TrackerEntry> {
  const parsed = UpsertEntryInputSchema.parse(input);

  if (media) {
    await upsertMediaCache(client, media);
  }

  const shouldLog = options.logActivity !== false;
  let previousProgress = 0;

  if (shouldLog) {
    const { data: existing, error: fetchErr } = await client
      .from('entries')
      .select('progress')
      .eq('user_id', parsed.userId)
      .eq('media_id', parsed.mediaId)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);
    previousProgress = existing?.progress ?? 0;
  }

  const nextProgress = parsed.progress;
  const payload: Database['public']['Tables']['entries']['Insert'] = {
    user_id: parsed.userId,
    media_id: parsed.mediaId,
    status: parsed.status,
    progress: nextProgress,
  };
  if (parsed.score !== undefined) payload.score = parsed.score;
  if (parsed.isFavorite !== undefined) payload.is_favorite = parsed.isFavorite;
  if (parsed.notes !== undefined) payload.notes = parsed.notes;

  const { data, error } = await client
    .from('entries')
    .upsert(payload, { onConflict: 'user_id,media_id' })
    .select('*, media_cache(*)')
    .single();

  if (error) throw new Error(error.message);

  const delta = nextProgress - previousProgress;
  if (shouldLog && delta > 0) {
    const { error: logErr } = await client.from('activity_logs').insert({
      user_id: parsed.userId,
      media_id: parsed.mediaId,
      delta,
      new_progress: nextProgress,
    });
    if (logErr) throw new Error(logErr.message);
  }

  const joined = (data as EntryRow & { media_cache?: MediaRow | null }).media_cache ?? null;
  return mapEntryRow(data, joined);
}

export async function incrementProgress(
  client: KirokuSupabaseClient,
  params: {
    userId: string;
    mediaId: string;
    delta?: number;
    media?: MediaItem;
  },
): Promise<TrackerEntry> {
  const step = params.delta ?? 1;
  if (params.media) {
    await upsertMediaCache(client, params.media);
  }

  const { data: existing, error: fetchErr } = await client
    .from('entries')
    .select('*, media_cache(*)')
    .eq('user_id', params.userId)
    .eq('media_id', params.mediaId)
    .maybeSingle();

  if (fetchErr) throw new Error(fetchErr.message);

  const joinedMedia =
    (existing as (EntryRow & { media_cache?: MediaRow | null }) | null)?.media_cache ?? null;
  const totalUnits = params.media?.totalUnits ?? joinedMedia?.total_units ?? null;
  const currentProgress = existing?.progress ?? 0;

  let nextProgress = Math.max(0, currentProgress + step);
  if (totalUnits != null && totalUnits > 0) {
    nextProgress = Math.min(totalUnits, nextProgress);
  }

  let nextStatus: EntryStatus = existing?.status ?? 'watching';
  if (totalUnits != null && totalUnits > 0 && nextProgress >= totalUnits) {
    nextStatus = 'completed';
  } else if (
    !existing ||
    (existing.status === 'plan' && step > 0) ||
    (existing.status === 'completed' && step < 0 && totalUnits != null && nextProgress < totalUnits)
  ) {
    nextStatus = 'watching';
  }

  const { data, error } = await client
    .from('entries')
    .upsert(
      {
        user_id: params.userId,
        media_id: params.mediaId,
        status: nextStatus,
        progress: nextProgress,
      },
      { onConflict: 'user_id,media_id' },
    )
    .select('*, media_cache(*)')
    .single();

  if (error) throw new Error(error.message);

  const actualDelta = nextProgress - currentProgress;
  if (actualDelta > 0) {
    const { error: logErr } = await client.from('activity_logs').insert({
      user_id: params.userId,
      media_id: params.mediaId,
      delta: actualDelta,
      new_progress: nextProgress,
    });
    if (logErr) throw new Error(logErr.message);
  }

  const savedMedia = (data as EntryRow & { media_cache?: MediaRow | null }).media_cache ?? null;
  return mapEntryRow(data, savedMedia);
}

export async function markSeasonWatched(
  client: KirokuSupabaseClient,
  params: {
    userId: string;
    media: MediaItem;
    seasons: SeasonInfo[];
    targetSeasonNumber: number;
  },
): Promise<TrackerEntry> {
  await upsertMediaCache(client, params.media);

  const { data: existing, error: fetchErr } = await client
    .from('entries')
    .select('progress')
    .eq('user_id', params.userId)
    .eq('media_id', params.media.id)
    .maybeSingle();
  if (fetchErr) throw new Error(fetchErr.message);

  const currentProgress = existing?.progress ?? 0;
  const nextProgress = computeSeasonCumulativeProgress(
    params.seasons,
    params.targetSeasonNumber,
    currentProgress,
  );
  const nextStatus: EntryStatus =
    params.media.totalUnits != null &&
    params.media.totalUnits > 0 &&
    nextProgress >= params.media.totalUnits
      ? 'completed'
      : 'watching';

  return upsertEntry(
    client,
    {
      userId: params.userId,
      mediaId: params.media.id,
      status: nextStatus,
      progress: nextProgress,
    },
    undefined,
    { logActivity: true },
  );
}

export async function deleteEntry(
  client: KirokuSupabaseClient,
  userId: string,
  entryId: string,
): Promise<void> {
  const { error } = await client
    .from('entries')
    .delete()
    .eq('id', entryId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function getUserCollections(
  client: KirokuSupabaseClient,
  userId: string,
  entryById?: ReadonlyMap<string, TrackerEntry>,
): Promise<Collection[]> {
  const { data, error } = await client
    .from('collections')
    .select('*, collection_items(*)')
    .eq('user_id', userId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => {
    const rawItems =
      (row as CollectionRow & { collection_items?: CollectionItemRow[] }).collection_items ?? [];
    const items: CollectionItem[] = rawItems
      .slice()
      .sort((a, b) => a.position - b.position)
      .map((item) => ({
        id: item.id,
        collectionId: item.collection_id,
        entryId: item.entry_id,
        position: item.position,
        addedAt: item.added_at,
        entry: entryById?.get(item.entry_id),
      }));

    return {
      id: row.id,
      userId: row.user_id,
      title: row.title,
      description: row.description,
      sortOrder: row.sort_order,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      items,
    };
  });
}

export async function createCollection(
  client: KirokuSupabaseClient,
  input: { userId: string; title: string; description?: string | null; sortOrder?: number },
): Promise<Collection> {
  const { data, error } = await client
    .from('collections')
    .insert({
      user_id: input.userId,
      title: input.title.trim(),
      description: input.description ?? null,
      sort_order: input.sortOrder ?? 0,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return {
    id: data.id,
    userId: data.user_id,
    title: data.title,
    description: data.description,
    sortOrder: data.sort_order,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    items: [],
  };
}

export async function addCollectionItem(
  client: KirokuSupabaseClient,
  input: { collectionId: string; entryId: string; position?: number },
): Promise<CollectionItem> {
  const { data, error } = await client
    .from('collection_items')
    .upsert(
      {
        collection_id: input.collectionId,
        entry_id: input.entryId,
        position: input.position ?? 0,
      },
      { onConflict: 'collection_id,entry_id' },
    )
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return {
    id: data.id,
    collectionId: data.collection_id,
    entryId: data.entry_id,
    position: data.position,
    addedAt: data.added_at,
  };
}

export async function removeCollectionItem(
  client: KirokuSupabaseClient,
  collectionId: string,
  entryId: string,
): Promise<void> {
  const { error } = await client
    .from('collection_items')
    .delete()
    .eq('collection_id', collectionId)
    .eq('entry_id', entryId);
  if (error) throw new Error(error.message);
}

export async function deleteCollection(
  client: KirokuSupabaseClient,
  userId: string,
  collectionId: string,
): Promise<void> {
  const { error } = await client
    .from('collections')
    .delete()
    .eq('id', collectionId)
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
}

export async function getPublicProfileData(
  client: KirokuSupabaseClient,
  username: string,
): Promise<PublicProfileData | null> {
  const profile = await getProfileByUsername(client, username);
  if (!profile) return null;

  const sinceDate = new Date(Date.now() - 370 * 86_400_000).toISOString().slice(0, 10);

  const [entries, logsRes] = await Promise.all([
    getEntriesByUserId(client, profile.id),
    client
      .from('activity_logs')
      .select('*')
      .eq('user_id', profile.id)
      .gte('logged_on', sinceDate)
      .order('logged_on', { ascending: true }),
  ]);

  if (logsRes.error) throw new Error(logsRes.error.message);

  const logs = (logsRes.data ?? []).map(mapActivityLogRow);
  const mediaMap: Record<string, MediaItem> = {};
  const entryById = new Map<string, TrackerEntry>();
  for (const entry of entries) {
    entryById.set(entry.id, entry);
    if (entry.media) mediaMap[entry.mediaId] = entry.media;
  }

  const collections = await getUserCollections(client, profile.id, entryById);

  return {
    profile,
    entries,
    favorites: entries.filter((e) => e.isFavorite),
    stats: computeTasteStats(entries, mediaMap),
    heatmap: buildActivityHeatmap(logs, 52),
    collections,
  };
}

export async function importEntriesBatch(
  client: KirokuSupabaseClient,
  userId: string,
  rows: ImportRow[],
): Promise<{ importedCount: number; skippedCount: number }> {
  const deduped = deduplicateImportRows(rows);
  const resolved = deduped.filter((r): r is ImportRow & { mediaId: string } => Boolean(r.mediaId));
  const skippedCount = deduped.length - resolved.length;

  if (resolved.length === 0) {
    return { importedCount: 0, skippedCount };
  }

  const mediaItems = resolved
    .map((r) => r.media)
    .filter((m): m is MediaItem => Boolean(m));
  if (mediaItems.length > 0) {
    await upsertMediaCache(client, mediaItems);
  }

  const CHUNK_SIZE = 200;
  for (let i = 0; i < resolved.length; i += CHUNK_SIZE) {
    const chunk = resolved.slice(i, i + CHUNK_SIZE).map((r) => ({
      user_id: userId,
      media_id: r.mediaId,
      status: r.status,
      progress: Math.max(0, Math.trunc(r.progress)),
      score: r.score,
      is_favorite: Boolean(r.isFavorite),
      notes: r.notes ?? null,
    }));

    const { error } = await client
      .from('entries')
      .upsert(chunk, { onConflict: 'user_id,media_id' });
    if (error) throw new Error(error.message);
  }

  return { importedCount: resolved.length, skippedCount };
}
