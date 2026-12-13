'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  addCollectionItem,
  buildActivityHeatmap,
  computeSeasonCumulativeProgress,
  computeTasteStats,
  createCollection,
  createKirokuSupabaseClient,
  deduplicateImportRows,
  deleteCollection,
  deleteEntry,
  getAiringSchedule,
  getEntriesByUserId,
  getProfileByUsername,
  getTrendingAndSeasonal,
  getUserCollections,
  importEntriesBatch,
  incrementProgress,
  markSeasonWatched,
  removeCollectionItem,
  UpdateProfileInputSchema,
  upsertEntry,
  upsertProfile,
  type ActivityHeatmap,
  type ActivityLog,
  type AiringItem,
  type Collection,
  type EntryStatus,
  type ImportRow,
  type KirokuSupabaseClient,
  type MediaItem,
  type Profile,
  type ProfileStats,
  type SeasonInfo,
  type TrackerEntry,
  type UpsertEntryInput,
} from '@kiroku/shared';
import {
  buildSeedActivityLogs,
  DEMO_COLLECTIONS,
  DEMO_ENTRIES,
  DEMO_MEDIA_MAP,
  DEMO_PROFILE,
  DEMO_USER_ID,
} from './demoData';
import { DEMO_ANCHOR_ISO } from './status';

const STORAGE_KEY = 'kiroku_demo_state_v3';
const THEME_STORAGE_KEY = 'kiroku_dark_theme';

export type DarkTheme = 'liquid' | 'navy';

const GUEST_PROFILE: Profile = {
  id: '',
  username: 'guest',
  displayName: 'Guest',
  bio: null,
  avatarUrl: null,
  bannerUrl: null,
  isPublic: true,
  createdAt: DEMO_ANCHOR_ISO,
  updatedAt: DEMO_ANCHOR_ISO,
};

function mergeMediaItem(prev: MediaItem | undefined, next: MediaItem): MediaItem {
  if (!prev) return next;
  const resolvedAiringStatus = next.airingStatus ?? prev.airingStatus;
  const isReleasing = !resolvedAiringStatus || resolvedAiringStatus === 'RELEASING';
  return {
    ...prev,
    ...next,
    synopsis: next.synopsis ?? prev.synopsis,
    posterUrl: next.posterUrl ?? prev.posterUrl,
    backdropUrl: next.backdropUrl ?? prev.backdropUrl,
    accentColor: next.accentColor ?? prev.accentColor,
    totalUnits: next.totalUnits ?? prev.totalUnits,
    runtimeMins: next.runtimeMins ?? prev.runtimeMins,
    releaseYear: next.releaseYear ?? prev.releaseYear,
    nextAiringAt: isReleasing ? (next.nextAiringAt ?? prev.nextAiringAt) : null,
    nextAiringEp: isReleasing ? (next.nextAiringEp ?? prev.nextAiringEp) : null,
    externalScore: next.externalScore ?? prev.externalScore,
    format: next.format ?? prev.format,
    airingStatus: resolvedAiringStatus,
    genres: next.genres.length > 0 ? next.genres : prev.genres,
    studiosOrNetworks: next.studiosOrNetworks?.length
      ? next.studiosOrNetworks
      : prev.studiosOrNetworks,
    seasons: next.seasons?.length ? next.seasons : prev.seasons,
  };
}

interface PersistedDemoState {
  entries: TrackerEntry[];
  mediaMap: Record<string, MediaItem>;
  activityLogs: ActivityLog[];
  collections: Collection[];
  profile: Profile;
}

export type UpdateProfileResult =
  | { ok: true; profile: Profile }
  | { ok: false; error: string };

interface KirokuContextValue {
  mounted: boolean;
  isConfigured: boolean;
  isDemoMode: boolean;
  isLoading: boolean;
  supabase: KirokuSupabaseClient | null;
  authUserId: string | null;
  profile: Profile;
  entries: TrackerEntry[];
  mediaMap: Record<string, MediaItem>;
  activityLogs: ActivityLog[];
  collections: Collection[];
  stats: ProfileStats;
  heatmap: ActivityHeatmap;
  trendingAnime: MediaItem[];
  seasonalAnime: MediaItem[];
  topRatedAnime: MediaItem[];
  airingSchedule: AiringItem[];
  darkTheme: DarkTheme;
  setDarkTheme: (theme: DarkTheme) => void;
  toggleDarkTheme: () => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  quickTrackTarget: { media: MediaItem; entry?: TrackerEntry | null } | null;
  openQuickTrack: (media: MediaItem, entry?: TrackerEntry | null) => void;
  closeQuickTrack: () => void;
  toast: string | null;
  showToast: (msg: string) => void;
  getEntryForMedia: (mediaId: string) => TrackerEntry | undefined;
  rememberMedia: (items: MediaItem | MediaItem[]) => void;
  incrementEntryProgress: (media: MediaItem, delta?: number) => Promise<TrackerEntry | null>;
  saveTrackerEntry: (
    input: Omit<UpsertEntryInput, 'userId'>,
    media: MediaItem,
  ) => Promise<TrackerEntry | null>;
  toggleFavorite: (media: MediaItem) => Promise<void>;
  markSeasonAsWatched: (
    media: MediaItem,
    seasons: SeasonInfo[],
    targetSeasonNumber: number,
  ) => Promise<void>;
  removeEntry: (entryId: string) => Promise<void>;
  commitImportRows: (rows: ImportRow[]) => Promise<{ importedCount: number; skippedCount: number }>;
  updateProfile: (input: {
    username: string;
    displayName: string | null;
    bio: string | null;
    isPublic: boolean;
  }) => Promise<UpdateProfileResult>;
  addCollection: (title: string, description?: string | null) => Promise<Collection | null>;
  removeCollection: (collectionId: string) => Promise<void>;
  toggleCollectionItem: (
    collectionId: string,
    entryId: string,
    entryOverride?: TrackerEntry,
  ) => Promise<void>;
  signOut: () => Promise<void>;
  resetDemoData: () => void;
}

const KirokuContext = createContext<KirokuContextValue | null>(null);

function loadPersistedDemo(): PersistedDemoState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedDemoState>;
    if (!Array.isArray(parsed.entries) || !parsed.mediaMap || !parsed.profile) return null;
    return {
      entries: parsed.entries,
      mediaMap: parsed.mediaMap,
      activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : buildSeedActivityLogs(),
      collections: Array.isArray(parsed.collections) ? parsed.collections : DEMO_COLLECTIONS,
      profile: parsed.profile,
    };
  } catch {
    return null;
  }
}

function savePersistedDemo(state: PersistedDemoState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function KirokuProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || '';
  const supabaseAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || '';
  const isConfigured = Boolean(supabaseUrl && supabaseAnon);

  const supabase = useMemo<KirokuSupabaseClient | null>(() => {
    if (!isConfigured) return null;
    return createKirokuSupabaseClient(supabaseUrl, supabaseAnon);
  }, [isConfigured, supabaseUrl, supabaseAnon]);

  const [mounted, setMounted] = useState(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile>(() => (isConfigured ? GUEST_PROFILE : DEMO_PROFILE));
  const [entries, setEntries] = useState<TrackerEntry[]>(() => (isConfigured ? [] : DEMO_ENTRIES));
  const [mediaMap, setMediaMap] = useState<Record<string, MediaItem>>(DEMO_MEDIA_MAP);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() =>
    isConfigured ? [] : buildSeedActivityLogs(),
  );
  const [collectionsRaw, setCollectionsRaw] = useState<Collection[]>(() =>
    isConfigured ? [] : DEMO_COLLECTIONS,
  );

  const [trendingAnime, setTrendingAnime] = useState<MediaItem[]>([]);
  const [seasonalAnime, setSeasonalAnime] = useState<MediaItem[]>([]);
  const [topRatedAnime, setTopRatedAnime] = useState<MediaItem[]>([]);
  const [airingSchedule, setAiringSchedule] = useState<AiringItem[]>([]);
  const [darkTheme, setDarkThemeState] = useState<DarkTheme>('liquid');

  const setDarkTheme = useCallback((next: DarkTheme) => {
    setDarkThemeState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = next;
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  const toggleDarkTheme = useCallback(() => {
    setDarkThemeState((prev) => {
      const next: DarkTheme = prev === 'liquid' ? 'navy' : 'liquid';
      if (typeof document !== 'undefined') {
        document.documentElement.dataset.theme = next;
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        } catch {
          // Ignore storage errors
        }
      }
      return next;
    });
  }, []);

  const [searchOpen, setSearchOpen] = useState(false);
  const [quickTrackTarget, setQuickTrackTarget] = useState<{
    media: MediaItem;
    entry?: TrackerEntry | null;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== 'undefined') {
      const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (storedTheme === 'liquid' || storedTheme === 'navy') {
        setDarkThemeState(storedTheme);
        document.documentElement.dataset.theme = storedTheme;
      } else {
        document.documentElement.dataset.theme = 'liquid';
      }
    }
  }, []);

  // Only true in unconfigured local Demo Mode; configured apps prompt Sign In for guests
  const isDemoMode = !isConfigured;

  const collections = useMemo<Collection[]>(() => {
    const entryById = new Map(entries.map((e) => [e.id, e]));
    return collectionsRaw.map((col) => ({
      ...col,
      items: (col.items ?? []).map((item) => ({
        ...item,
        entry: entryById.get(item.entryId) ?? item.entry,
      })),
    }));
  }, [collectionsRaw, entries]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  const rememberMedia = useCallback((items: MediaItem | MediaItem[]) => {
    const arr = Array.isArray(items) ? items : [items];
    if (arr.length === 0) return;

    const incomingById = new Map<string, MediaItem>();
    for (const item of arr) {
      incomingById.set(item.id, mergeMediaItem(incomingById.get(item.id), item));
    }

    setMediaMap((prev) => {
      const next = { ...prev };
      for (const [id, item] of incomingById) {
        next[id] = mergeMediaItem(prev[id], item);
      }
      return next;
    });

    setEntries((prev) => {
      let changed = false;
      const next = prev.map((entry) => {
        const incoming = incomingById.get(entry.mediaId);
        if (!incoming) return entry;
        const needsBackfill =
          !entry.media ||
          !entry.media.posterUrl ||
          !entry.media.backdropUrl ||
          !entry.media.accentColor;
        if (!needsBackfill) return entry;
        changed = true;
        return {
          ...entry,
          media: mergeMediaItem(entry.media, incoming),
        };
      });
      return changed ? next : prev;
    });
  }, []);

  // Hydrate demo state ONLY when Supabase is unconfigured
  useEffect(() => {
    if (isConfigured) return;
    const saved = loadPersistedDemo();
    if (saved) {
      const mergedMap: Record<string, MediaItem> = { ...DEMO_MEDIA_MAP };
      for (const [id, item] of Object.entries(saved.mediaMap)) {
        mergedMap[id] = mergeMediaItem(DEMO_MEDIA_MAP[id], item);
      }
      const backfilledEntries = saved.entries.map((entry) => {
        const mapped = mergedMap[entry.mediaId];
        if (!mapped) return entry;
        return {
          ...entry,
          media: mergeMediaItem(entry.media, mapped),
        };
      });
      setEntries(backfilledEntries);
      setMediaMap(mergedMap);
      setActivityLogs(saved.activityLogs);
      setCollectionsRaw(saved.collections);
      setProfile(saved.profile);
    }
    setIsLoading(false);
  }, [isConfigured]);

  // Persist demo state changes ONLY in unconfigured Demo Mode
  useEffect(() => {
    if (isConfigured || isLoading) return;
    savePersistedDemo({ entries, mediaMap, activityLogs, collections: collectionsRaw, profile });
  }, [isConfigured, isLoading, entries, mediaMap, activityLogs, collectionsRaw, profile]);

  // Live Supabase auth & data hydration when configured
  useEffect(() => {
    if (!supabase) return;
    let active = true;

    async function loadSessionAndUser(uid: string | null, email?: string | null) {
      if (!supabase || !active) return;
      setAuthUserId(uid);
      if (!uid) {
        setProfile(GUEST_PROFILE);
        setEntries([]);
        setActivityLogs([]);
        setCollectionsRaw([]);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      try {
        const [{ data: profileRow }, userEntries, logsRes] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
          getEntriesByUserId(supabase, uid),
          supabase
            .from('activity_logs')
            .select('*')
            .eq('user_id', uid)
            .gte('logged_on', new Date(Date.now() - 370 * 86_400_000).toISOString().slice(0, 10))
            .order('logged_on', { ascending: true }),
        ]);

        if (!active) return;

        let resolvedProfile: Profile;
        if (profileRow) {
          resolvedProfile = {
            id: profileRow.id,
            username: profileRow.username,
            displayName: profileRow.display_name,
            bio: profileRow.bio,
            avatarUrl: profileRow.avatar_url,
            bannerUrl: profileRow.banner_url,
            isPublic: profileRow.is_public,
            createdAt: profileRow.created_at,
            updatedAt: profileRow.updated_at,
          };
        } else {
          const fallbackUsername =
            (email?.split('@')[0]?.replace(/[^a-zA-Z0-9_-]/g, '') || 'user').toLowerCase() +
            '-' +
            uid.slice(0, 4);
          const existing = await getProfileByUsername(supabase, fallbackUsername);
          resolvedProfile =
            existing ??
            (await upsertProfile(supabase, {
              id: uid,
              username: fallbackUsername,
              displayName: email?.split('@')[0] || 'Kiroku Member',
              isPublic: true,
            }));
        }

        const entryById = new Map<string, TrackerEntry>();
        const nextMedia: Record<string, MediaItem> = {};
        for (const e of userEntries) {
          entryById.set(e.id, e);
          if (e.media) nextMedia[e.mediaId] = e.media;
        }

        const userCollections = await getUserCollections(supabase, uid, entryById);
        const mappedLogs: ActivityLog[] = (logsRes.data ?? []).map((row) => ({
          id: row.id,
          userId: row.user_id,
          mediaId: row.media_id,
          delta: row.delta,
          newProgress: row.new_progress,
          loggedOn: row.logged_on,
          createdAt: row.created_at,
        }));

        if (!active) return;
        setProfile(resolvedProfile);
        setEntries(userEntries);
        setMediaMap((prev) => ({ ...prev, ...nextMedia }));
        setActivityLogs(mappedLogs);
        setCollectionsRaw(userCollections);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load profile';
        showToast(msg);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    supabase.auth.getSession().then(({ data }) => {
      void loadSessionAndUser(data.session?.user?.id ?? null, data.session?.user?.email);
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadSessionAndUser(session?.user?.id ?? null, session?.user?.email);
    });

    return () => {
      active = false;
      authSub.subscription.unsubscribe();
    };
  }, [supabase, showToast]);

  // Live AniList discovery feeds
  useEffect(() => {
    let active = true;
    const nowSec = Math.floor(Date.now() / 1000);

    getTrendingAndSeasonal({ perPage: 16 })
      .then((res) => {
        if (!active) return;
        setTrendingAnime(res.trending);
        setSeasonalAnime(res.seasonal);
        setTopRatedAnime(res.topRated);
        rememberMedia([...res.trending, ...res.seasonal, ...res.topRated]);
      })
      .catch(() => {
        // Fallback smoothly to demo media items
      });

    getAiringSchedule({ fromEpoch: nowSec - 3600, toEpoch: nowSec + 7 * 86400, perPage: 50 })
      .then((items) => {
        if (!active) return;
        setAiringSchedule(items);
      })
      .catch(() => {
        // Ignore live schedule failure in offline mode
      });

    return () => {
      active = false;
    };
  }, [rememberMedia]);

  // Global Cmd+K / Escape shortcut
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
        setQuickTrackTarget(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const getEntryForMedia = useCallback(
    (mediaId: string) => entries.find((e) => e.mediaId === mediaId),
    [entries],
  );

  const requireAuth = useCallback((): boolean => {
    if (isConfigured && !authUserId) {
      showToast('Sign in to track your anime');
      router.push('/login');
      return false;
    }
    return true;
  }, [authUserId, isConfigured, router, showToast]);

  const openQuickTrack = useCallback(
    (media: MediaItem, entry?: TrackerEntry | null) => {
      if (!requireAuth()) return;
      rememberMedia(media);
      setQuickTrackTarget({ media, entry: entry ?? entries.find((e) => e.mediaId === media.id) ?? null });
    },
    [entries, rememberMedia, requireAuth],
  );

  const closeQuickTrack = useCallback(() => {
    setQuickTrackTarget(null);
  }, []);

  const appendLocalLog = useCallback((userId: string, mediaId: string, delta: number, newProgress: number) => {
    if (delta <= 0) return;
    const now = new Date();
    setActivityLogs((prev) => [
      ...prev,
      {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        userId,
        mediaId,
        delta,
        newProgress,
        loggedOn: now.toISOString().slice(0, 10),
        createdAt: now.toISOString(),
      },
    ]);
  }, []);

  const incrementEntryProgress = useCallback(
    async (media: MediaItem, delta: number = 1): Promise<TrackerEntry | null> => {
      if (!requireAuth()) return null;
      rememberMedia(media);
      const existing = entries.find((e) => e.mediaId === media.id);

      if (supabase && authUserId) {
        try {
          const updated = await incrementProgress(supabase, {
            userId: authUserId,
            mediaId: media.id,
            delta,
            media,
          });
          setEntries((prev) => {
            const idx = prev.findIndex((e) => e.mediaId === media.id);
            const enriched: TrackerEntry = { ...updated, media: updated.media ?? media };
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = enriched;
              return next;
            }
            return [enriched, ...prev];
          });
          appendLocalLog(authUserId, media.id, Math.max(0, updated.progress - (existing?.progress ?? 0)), updated.progress);
          showToast(
            updated.status === 'completed'
              ? `Completed ${media.title}!`
              : `${media.title}: ${updated.progress}${media.totalUnits ? ` / ${media.totalUnits}` : ''}`,
          );
          return updated;
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to update progress');
          return null;
        }
      }

      // Demo Mode optimistic update
      const currentProgress = existing?.progress ?? 0;
      const total = media.totalUnits;
      let nextProgress = Math.max(0, currentProgress + delta);
      if (total != null && total > 0) nextProgress = Math.min(total, nextProgress);

      let nextStatus: EntryStatus = existing?.status ?? 'watching';
      if (total != null && total > 0 && nextProgress >= total) {
        nextStatus = 'completed';
      } else if (
        !existing ||
        (existing.status === 'plan' && delta > 0) ||
        (existing.status === 'completed' && delta < 0 && total != null && nextProgress < total)
      ) {
        nextStatus = 'watching';
      }

      const now = new Date().toISOString();
      const nextEntry: TrackerEntry = {
        id: existing?.id ?? `demo-entry-${Date.now()}`,
        userId: DEMO_USER_ID,
        mediaId: media.id,
        status: nextStatus,
        progress: nextProgress,
        score: existing?.score ?? null,
        isFavorite: existing?.isFavorite ?? false,
        notes: existing?.notes ?? null,
        updatedAt: now,
        media,
      };

      setEntries((prev) => {
        const idx = prev.findIndex((e) => e.mediaId === media.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = nextEntry;
          return next;
        }
        return [nextEntry, ...prev];
      });
      appendLocalLog(DEMO_USER_ID, media.id, Math.max(0, nextProgress - currentProgress), nextProgress);
      showToast(
        nextStatus === 'completed'
          ? `Completed ${media.title}!`
          : `${media.title}: ${nextProgress}${total ? ` / ${total}` : ''}`,
      );
      return nextEntry;
    },
    [appendLocalLog, authUserId, entries, rememberMedia, requireAuth, showToast, supabase],
  );

  const saveTrackerEntry = useCallback(
    async (
      input: Omit<UpsertEntryInput, 'userId'>,
      media: MediaItem,
    ): Promise<TrackerEntry | null> => {
      if (!requireAuth()) return null;
      rememberMedia(media);
      const existing = entries.find((e) => e.mediaId === media.id);

      if (supabase && authUserId) {
        try {
          const saved = await upsertEntry(
            supabase,
            { ...input, userId: authUserId },
            media,
            { logActivity: true },
          );
          const enriched: TrackerEntry = { ...saved, media: saved.media ?? media };
          setEntries((prev) => {
            const idx = prev.findIndex((e) => e.mediaId === media.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = enriched;
              return next;
            }
            return [enriched, ...prev];
          });
          appendLocalLog(
            authUserId,
            media.id,
            Math.max(0, enriched.progress - (existing?.progress ?? 0)),
            enriched.progress,
          );
          showToast(`Saved ${media.title}`);
          return enriched;
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to save entry');
          return null;
        }
      }

      const now = new Date().toISOString();
      const nextProgress = Math.max(0, Math.trunc(input.progress ?? 0));
      const nextEntry: TrackerEntry = {
        id: existing?.id ?? `demo-entry-${Date.now()}`,
        userId: DEMO_USER_ID,
        mediaId: media.id,
        status: input.status,
        progress: nextProgress,
        score: input.score !== undefined ? input.score : (existing?.score ?? null),
        isFavorite: input.isFavorite !== undefined ? input.isFavorite : (existing?.isFavorite ?? false),
        notes: input.notes !== undefined ? input.notes : (existing?.notes ?? null),
        updatedAt: now,
        media,
      };
      setEntries((prev) => {
        const idx = prev.findIndex((e) => e.mediaId === media.id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = nextEntry;
          return next;
        }
        return [nextEntry, ...prev];
      });
      appendLocalLog(
        DEMO_USER_ID,
        media.id,
        Math.max(0, nextProgress - (existing?.progress ?? 0)),
        nextProgress,
      );
      showToast(`Saved ${media.title}`);
      return nextEntry;
    },
    [appendLocalLog, authUserId, entries, rememberMedia, requireAuth, showToast, supabase],
  );

  const toggleFavorite = useCallback(
    async (media: MediaItem) => {
      if (!requireAuth()) return;
      const existing = entries.find((e) => e.mediaId === media.id);
      const nextFav = !(existing?.isFavorite ?? false);
      await saveTrackerEntry(
        {
          mediaId: media.id,
          status: existing?.status ?? 'plan',
          progress: existing?.progress ?? 0,
          score: existing?.score ?? null,
          isFavorite: nextFav,
          notes: existing?.notes ?? null,
        },
        media,
      );
      showToast(nextFav ? `Added ${media.title} to Favorites` : `Removed ${media.title} from Favorites`);
    },
    [entries, requireAuth, saveTrackerEntry, showToast],
  );

  const markSeasonAsWatched = useCallback(
    async (media: MediaItem, seasons: SeasonInfo[], targetSeasonNumber: number) => {
      if (!requireAuth()) return;
      rememberMedia(media);
      const existing = entries.find((e) => e.mediaId === media.id);
      if (supabase && authUserId) {
        try {
          const saved = await markSeasonWatched(supabase, {
            userId: authUserId,
            media,
            seasons,
            targetSeasonNumber,
          });
          const enriched: TrackerEntry = { ...saved, media: saved.media ?? media };
          setEntries((prev) => {
            const idx = prev.findIndex((e) => e.mediaId === media.id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = enriched;
              return next;
            }
            return [enriched, ...prev];
          });
          appendLocalLog(
            authUserId,
            media.id,
            Math.max(0, enriched.progress - (existing?.progress ?? 0)),
            enriched.progress,
          );
          showToast(`Marked Season ${targetSeasonNumber} of ${media.title} watched!`);
          return;
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to mark season watched');
          return;
        }
      }

      const nextProgress = computeSeasonCumulativeProgress(
        seasons,
        targetSeasonNumber,
        existing?.progress ?? 0,
      );
      const nextStatus: EntryStatus =
        media.totalUnits != null && media.totalUnits > 0 && nextProgress >= media.totalUnits
          ? 'completed'
          : 'watching';

      await saveTrackerEntry(
        {
          mediaId: media.id,
          status: nextStatus,
          progress: nextProgress,
          score: existing?.score ?? null,
          isFavorite: existing?.isFavorite ?? false,
          notes: existing?.notes ?? null,
        },
        media,
      );
      showToast(`Marked Season ${targetSeasonNumber} of ${media.title} watched!`);
    },
    [appendLocalLog, authUserId, entries, rememberMedia, requireAuth, saveTrackerEntry, showToast, supabase],
  );

  const removeEntry = useCallback(
    async (entryId: string) => {
      if (!requireAuth()) return;
      if (supabase && authUserId) {
        try {
          await deleteEntry(supabase, authUserId, entryId);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to remove entry');
          return;
        }
      }
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      setCollectionsRaw((prev) =>
        prev.map((col) => ({
          ...col,
          items: (col.items ?? []).filter((item) => item.entryId !== entryId),
        })),
      );
      showToast('Removed from library');
    },
    [authUserId, requireAuth, showToast, supabase],
  );

  const commitImportRows = useCallback(
    async (rows: ImportRow[]): Promise<{ importedCount: number; skippedCount: number }> => {
      if (!requireAuth()) return { importedCount: 0, skippedCount: rows.length };
      const deduped = deduplicateImportRows(rows);
      if (supabase && authUserId) {
        const res = await importEntriesBatch(supabase, authUserId, deduped);
        const refreshed = await getEntriesByUserId(supabase, authUserId);
        setEntries(refreshed);
        const nextMedia: Record<string, MediaItem> = {};
        for (const e of refreshed) {
          if (e.media) nextMedia[e.mediaId] = e.media;
        }
        setMediaMap((prev) => ({ ...prev, ...nextMedia }));
        showToast(`Imported ${res.importedCount} entries (${res.skippedCount} skipped)`);
        return res;
      }

      const resolved = deduped.filter((r): r is ImportRow & { mediaId: string } => Boolean(r.mediaId));
      const skippedCount = deduped.length - resolved.length;
      const now = new Date().toISOString();

      const newMedia: Record<string, MediaItem> = {};
      for (const r of resolved) {
        if (r.media) newMedia[r.mediaId] = r.media;
      }
      setMediaMap((prev) => ({ ...prev, ...newMedia }));

      setEntries((prev) => {
        const byMediaId = new Map(prev.map((e) => [e.mediaId, e]));
        for (const r of resolved) {
          const existing = byMediaId.get(r.mediaId);
          byMediaId.set(r.mediaId, {
            id: existing?.id ?? `demo-import-${r.mediaId}`,
            userId: DEMO_USER_ID,
            mediaId: r.mediaId,
            status: r.status,
            progress: Math.max(existing?.progress ?? 0, r.progress),
            score: r.score ?? existing?.score ?? null,
            isFavorite: Boolean(r.isFavorite || existing?.isFavorite),
            notes: r.notes ?? existing?.notes ?? null,
            updatedAt: now,
            media: r.media ?? existing?.media ?? mediaMap[r.mediaId],
          });
        }
        return Array.from(byMediaId.values());
      });

      showToast(`Imported ${resolved.length} entries (${skippedCount} skipped)`);
      return { importedCount: resolved.length, skippedCount };
    },
    [authUserId, mediaMap, requireAuth, showToast, supabase],
  );

  const updateProfile = useCallback(
    async (input: {
      username: string;
      displayName: string | null;
      bio: string | null;
      isPublic: boolean;
    }): Promise<UpdateProfileResult> => {
      const parsed = UpdateProfileInputSchema.safeParse({
        username: input.username,
        displayName: input.displayName?.trim() ? input.displayName : null,
        bio: input.bio?.trim() ? input.bio : null,
        isPublic: input.isPublic,
      });

      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        const msg =
          issue?.path[0] === 'username'
            ? 'Username must be 2–32 characters using letters, numbers, underscores, or hyphens.'
            : (issue?.message ?? 'Invalid profile details.');
        return { ok: false, error: msg };
      }

      const validated = parsed.data;

      if (supabase && authUserId) {
        try {
          const updated = await upsertProfile(supabase, {
            id: authUserId,
            username: validated.username,
            displayName: validated.displayName ?? null,
            bio: validated.bio ?? null,
            isPublic: validated.isPublic ?? true,
            avatarUrl: profile.avatarUrl,
            bannerUrl: profile.bannerUrl,
          });
          setProfile(updated);
          showToast('Profile updated');
          return { ok: true, profile: updated };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Failed to update profile.';
          return { ok: false, error: msg };
        }
      }

      const updated: Profile = {
        ...profile,
        username: validated.username,
        displayName: validated.displayName ?? null,
        bio: validated.bio ?? null,
        isPublic: validated.isPublic ?? true,
        updatedAt: new Date().toISOString(),
      };
      setProfile(updated);
      showToast('Profile updated');
      return { ok: true, profile: updated };
    },
    [authUserId, profile, showToast, supabase],
  );

  const addCollection = useCallback(
    async (title: string, description?: string | null): Promise<Collection | null> => {
      if (!requireAuth()) return null;
      const cleanTitle = title.trim();
      if (!cleanTitle) return null;

      if (supabase && authUserId) {
        try {
          const created = await createCollection(supabase, {
            userId: authUserId,
            title: cleanTitle,
            description: description?.trim() ? description.trim() : null,
            sortOrder: collectionsRaw.length,
          });
          setCollectionsRaw((prev) => [...prev, created]);
          showToast(`Created collection "${cleanTitle}"`);
          return created;
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to create collection');
          return null;
        }
      }

      const now = new Date().toISOString();
      const created: Collection = {
        id: `demo-col-${Date.now()}`,
        userId: DEMO_USER_ID,
        title: cleanTitle,
        description: description?.trim() ? description.trim() : null,
        sortOrder: collectionsRaw.length,
        createdAt: now,
        updatedAt: now,
        items: [],
      };
      setCollectionsRaw((prev) => [...prev, created]);
      showToast(`Created collection "${cleanTitle}"`);
      return created;
    },
    [authUserId, collectionsRaw.length, requireAuth, showToast, supabase],
  );

  const removeCollection = useCallback(
    async (collectionId: string) => {
      if (!requireAuth()) return;
      if (supabase && authUserId) {
        try {
          await deleteCollection(supabase, authUserId, collectionId);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to delete collection');
          return;
        }
      }
      setCollectionsRaw((prev) => prev.filter((c) => c.id !== collectionId));
      showToast('Collection deleted');
    },
    [authUserId, requireAuth, showToast, supabase],
  );

  const toggleCollectionItem = useCallback(
    async (collectionId: string, entryId: string, entryOverride?: TrackerEntry) => {
      if (!requireAuth()) return;
      const targetCol = collectionsRaw.find((c) => c.id === collectionId);
      const alreadyExists = Boolean(
        targetCol?.items?.some((item) => item.entryId === entryId),
      );
      const matchedEntry = entryOverride ?? entries.find((e) => e.id === entryId);

      if (alreadyExists) {
        if (supabase && authUserId) {
          try {
            await removeCollectionItem(supabase, collectionId, entryId);
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Failed to remove from collection');
            return;
          }
        }
        setCollectionsRaw((prev) =>
          prev.map((col) =>
            col.id === collectionId
              ? {
                  ...col,
                  items: (col.items ?? []).filter((item) => item.entryId !== entryId),
                }
              : col,
          ),
        );
        showToast(targetCol ? `Removed from "${targetCol.title}"` : 'Removed from collection');
        return;
      }

      const nextPosition = targetCol?.items?.length ?? 0;
      if (supabase && authUserId) {
        try {
          const added = await addCollectionItem(supabase, {
            collectionId,
            entryId,
            position: nextPosition,
          });
          setCollectionsRaw((prev) =>
            prev.map((col) => {
              if (col.id !== collectionId) return col;
              const items = col.items ?? [];
              if (items.some((i) => i.entryId === entryId)) return col;
              return {
                ...col,
                items: [...items, { ...added, entry: matchedEntry }],
              };
            }),
          );
          showToast(targetCol ? `Added to "${targetCol.title}"` : 'Added to collection');
          return;
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Failed to add to collection');
          return;
        }
      }

      const now = new Date().toISOString();
      setCollectionsRaw((prev) =>
        prev.map((col) => {
          if (col.id !== collectionId) return col;
          const items = col.items ?? [];
          if (items.some((i) => i.entryId === entryId)) return col;
          return {
            ...col,
            items: [
              ...items,
              {
                id: `demo-ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                collectionId,
                entryId,
                position: items.length,
                addedAt: now,
                entry: matchedEntry,
              },
            ],
          };
        }),
      );
      showToast(targetCol ? `Added to "${targetCol.title}"` : 'Added to collection');
    },
    [authUserId, collectionsRaw, entries, requireAuth, showToast, supabase],
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setAuthUserId(null);
      setProfile(GUEST_PROFILE);
      setEntries([]);
      setActivityLogs([]);
      setCollectionsRaw([]);
      showToast('Signed out');
    }
  }, [showToast, supabase]);

  const resetDemoData = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    setEntries(DEMO_ENTRIES);
    setMediaMap(DEMO_MEDIA_MAP);
    setActivityLogs(buildSeedActivityLogs());
    setCollectionsRaw(DEMO_COLLECTIONS);
    setProfile(DEMO_PROFILE);
    showToast('Demo data restored');
  }, [showToast]);

  const stats = useMemo(() => computeTasteStats(entries, mediaMap), [entries, mediaMap]);
  const heatmap = useMemo(
    () =>
      buildActivityHeatmap(activityLogs, {
        weeks: 52,
        endDate: mounted ? undefined : DEMO_ANCHOR_ISO.slice(0, 10),
      }),
    [activityLogs, mounted],
  );

  const value = useMemo<KirokuContextValue>(
    () => ({
      mounted,
      isConfigured,
      isDemoMode,
      isLoading,
      supabase,
      authUserId,
      profile,
      entries,
      mediaMap,
      activityLogs,
      collections,
      stats,
      heatmap,
      trendingAnime,
      seasonalAnime,
      topRatedAnime,
      airingSchedule,
      darkTheme,
      setDarkTheme,
      toggleDarkTheme,
      searchOpen,
      setSearchOpen,
      quickTrackTarget,
      openQuickTrack,
      closeQuickTrack,
      toast,
      showToast,
      getEntryForMedia,
      rememberMedia,
      incrementEntryProgress,
      saveTrackerEntry,
      toggleFavorite,
      markSeasonAsWatched,
      removeEntry,
      commitImportRows,
      updateProfile,
      addCollection,
      removeCollection,
      toggleCollectionItem,
      signOut,
      resetDemoData,
    }),
    [
      mounted,
      isConfigured,
      isDemoMode,
      isLoading,
      supabase,
      authUserId,
      profile,
      entries,
      mediaMap,
      activityLogs,
      collections,
      stats,
      heatmap,
      trendingAnime,
      seasonalAnime,
      topRatedAnime,
      airingSchedule,
      darkTheme,
      setDarkTheme,
      toggleDarkTheme,
      searchOpen,
      quickTrackTarget,
      openQuickTrack,
      closeQuickTrack,
      toast,
      showToast,
      getEntryForMedia,
      rememberMedia,
      incrementEntryProgress,
      saveTrackerEntry,
      toggleFavorite,
      markSeasonAsWatched,
      removeEntry,
      commitImportRows,
      updateProfile,
      addCollection,
      removeCollection,
      toggleCollectionItem,
      signOut,
      resetDemoData,
    ],
  );

  return <KirokuContext.Provider value={value}>{children}</KirokuContext.Provider>;
}

export function useKiroku(): KirokuContextValue {
  const ctx = useContext(KirokuContext);
  if (!ctx) {
    throw new Error('useKiroku must be used inside KirokuProvider');
  }
  return ctx;
}
