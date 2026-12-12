import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  addCollectionItem,
  buildActivityHeatmap,
  buildMediaId,
  computeSeasonCumulativeProgress,
  computeTasteStats,
  createCollection,
  createKirokuSupabaseClient,
  deleteCollection,
  deleteEntry as deleteSupabaseEntry,
  getAiringSchedule,
  getAnimeDetail,
  getAnimeEpisodesAndRecommendations,
  getEntriesByUserId,
  getTrendingAndSeasonal,
  getUserCollections,
  incrementProgress as incrementSupabaseProgress,
  mapActivityLogRow,
  mapProfileRow,
  markSeasonWatched as markSupabaseSeasonWatched,
  removeCollectionItem,
  searchAnime,
  UpdateProfileInputSchema,
  upsertEntry as upsertSupabaseEntry,
  upsertProfile,
  type ActivityHeatmap,
  type ActivityLog,
  type AiringItem,
  type Collection,
  type CollectionItem,
  type EntryStatus,
  type EpisodeItem,
  type KirokuSupabaseClient,
  type MediaItem,
  type MediaSource,
  type Profile,
  type ProfileStats,
  type SeasonInfo,
  type TrackerEntry,
  type UpdateProfileInput,
} from '@kiroku/shared';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? '';

const memoryAuthFallback = new Map<string, string>();

const secureStoreAdapter = {
  async getItem(key: string): Promise<string | null> {
    try {
      const value = await SecureStore.getItemAsync(key);
      return value ?? memoryAuthFallback.get(key) ?? null;
    } catch {
      return memoryAuthFallback.get(key) ?? null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    memoryAuthFallback.set(key, value);
    try {
      await SecureStore.setItemAsync(key, value);
    } catch {
      // Fallback already populated for oversized values or simulator quirks
    }
  },
  async removeItem(key: string): Promise<void> {
    memoryAuthFallback.delete(key);
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      // Ignore secure store cleanup errors
    }
  },
};

function daysAgoIsoDate(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

const DEMO_USER_ID = 'demo-user';

const DEMO_PROFILE: Profile = {
  id: DEMO_USER_ID,
  username: 'kiroku-demo',
  displayName: 'Kiroku Demo',
  bio: 'Anime seasons, ratings, and curated shelves tracked across devices.',
  avatarUrl: null,
  bannerUrl: null,
  isPublic: true,
  createdAt: new Date(Date.now() - 120 * 86_400_000).toISOString(),
  updatedAt: new Date().toISOString(),
};

const SEED_MEDIA: MediaItem[] = [
  {
    id: 'anilist:154587',
    source: 'anilist',
    mediaType: 'anime',
    title: "Frieren: Beyond Journey's End",
    synopsis:
      'After a ten-year quest to defeat the Demon King, the elven mage Frieren sets off on a new journey to understand humanity.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-n1fmjVj4fXDg.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/154587-iv92Z2o5xC6O.jpg',
    totalUnits: 28,
    runtimeMins: 24,
    genres: ['Adventure', 'Drama', 'Fantasy'],
    releaseYear: 2023,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 9.1,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['MADHOUSE'],
  },
  {
    id: 'anilist:171018',
    source: 'anilist',
    mediaType: 'anime',
    title: 'DAN DA DAN',
    synopsis:
      'When Momo and Okarun wager on whether ghosts or aliens are real, both turn out to be terrifyingly true.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx171018-2ldCj6FJ2xD3.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/171018-6h4k1vR0H7dS.jpg',
    totalUnits: 12,
    runtimeMins: 24,
    genres: ['Action', 'Comedy', 'Sci-Fi', 'Supernatural'],
    releaseYear: 2024,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 8.5,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['Science SARU'],
  },
  {
    id: 'anilist:153518',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Delicious in Dungeon',
    synopsis:
      'Laios and his party cook and eat dungeon monsters to survive as they race to rescue his sister Falin.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx153518-71B0hQ9iL1Q1.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/153518-l3N3mO6eN9f8.jpg',
    totalUnits: 24,
    runtimeMins: 24,
    genres: ['Adventure', 'Comedy', 'Fantasy'],
    releaseYear: 2024,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 8.6,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['TRIGGER'],
  },
  {
    id: 'anilist:1',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Cowboy Bebop',
    synopsis:
      'In 2071, bounty hunter Spike Spiegel and the crew of the Bebop chase criminals across the solar system.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx1-CXtrrkMpJ8Zq.png',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/1-T3PJUjFJyRwg.jpg',
    totalUnits: 26,
    runtimeMins: 24,
    genres: ['Action', 'Adventure', 'Drama', 'Sci-Fi'],
    releaseYear: 1998,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 8.6,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['Sunrise'],
  },
  {
    id: 'anilist:151807',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Solo Leveling',
    synopsis:
      'E-rank hunter Sung Jinwoo awakens a mysterious System that lets him level up without limits.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx151807-it355ZgzquSi.png',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/151807-37A1sM4M8S1m.jpg',
    totalUnits: 12,
    runtimeMins: 24,
    genres: ['Action', 'Adventure', 'Fantasy'],
    releaseYear: 2024,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 8.2,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['A-1 Pictures'],
  },
  {
    id: 'anilist:16498',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Attack on Titan',
    synopsis:
      'Humanity fights for survival behind colossal walls against towering Titans.',
    posterUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx16498-73IhOXpJZiMF.jpg',
    backdropUrl: 'https://s4.anilist.co/file/anilistcdn/media/anime/banner/16498-8jpFCOcDmneX.jpg',
    totalUnits: 25,
    runtimeMins: 24,
    genres: ['Action', 'Drama', 'Fantasy', 'Mystery'],
    releaseYear: 2013,
    nextAiringAt: null,
    nextAiringEp: null,
    externalScore: 8.5,
    format: 'TV',
    airingStatus: 'FINISHED',
    studiosOrNetworks: ['WIT STUDIO'],
  },
];

function createDemoSeedEntries(): TrackerEntry[] {
  const now = Date.now();
  return [
    {
      id: 'demo-entry-1',
      userId: DEMO_USER_ID,
      mediaId: 'anilist:154587',
      status: 'watching',
      progress: 18,
      score: 9.5,
      isFavorite: true,
      notes: 'Golden-hour pacing and quiet grief done right.',
      updatedAt: new Date(now - 3600_000).toISOString(),
      media: SEED_MEDIA[0],
    },
    {
      id: 'demo-entry-2',
      userId: DEMO_USER_ID,
      mediaId: 'anilist:171018',
      status: 'watching',
      progress: 8,
      score: 8.5,
      isFavorite: true,
      notes: 'Relentless animation energy every single episode.',
      updatedAt: new Date(now - 7200_000).toISOString(),
      media: SEED_MEDIA[1],
    },
    {
      id: 'demo-entry-3',
      userId: DEMO_USER_ID,
      mediaId: 'anilist:153518',
      status: 'watching',
      progress: 14,
      score: 9,
      isFavorite: false,
      notes: null,
      updatedAt: new Date(now - 86_400_000).toISOString(),
      media: SEED_MEDIA[2],
    },
    {
      id: 'demo-entry-4',
      userId: DEMO_USER_ID,
      mediaId: 'anilist:1',
      status: 'completed',
      progress: 26,
      score: 10,
      isFavorite: true,
      notes: 'Timeless jazz sci-fi.',
      updatedAt: new Date(now - 5 * 86_400_000).toISOString(),
      media: SEED_MEDIA[3],
    },
    {
      id: 'demo-entry-5',
      userId: DEMO_USER_ID,
      mediaId: 'anilist:151807',
      status: 'completed',
      progress: 12,
      score: 8,
      isFavorite: false,
      notes: null,
      updatedAt: new Date(now - 10 * 86_400_000).toISOString(),
      media: SEED_MEDIA[4],
    },
    {
      id: 'demo-entry-6',
      userId: DEMO_USER_ID,
      mediaId: 'anilist:16498',
      status: 'plan',
      progress: 0,
      score: null,
      isFavorite: false,
      notes: 'Rewatch from episode 1.',
      updatedAt: new Date(now - 14 * 86_400_000).toISOString(),
      media: SEED_MEDIA[5],
    },
  ];
}

function createDemoActivityLogs(): ActivityLog[] {
  const offsets = [0, 1, 2, 4, 6, 8, 11, 14, 15, 19, 24, 28, 33, 41, 49, 58, 67, 75];
  return offsets.map((daysAgo, index) => {
    const day = daysAgoIsoDate(daysAgo);
    return {
      id: `demo-log-${index}`,
      userId: DEMO_USER_ID,
      mediaId: SEED_MEDIA[index % SEED_MEDIA.length].id,
      delta: (index % 3) + 1,
      newProgress: index + 2,
      loggedOn: day,
      createdAt: `${day}T20:00:00.000Z`,
    };
  });
}

function createDemoCollections(demoEntries: TrackerEntry[]): Collection[] {
  const byId = new Map(demoEntries.map((entry) => [entry.id, entry]));
  const now = new Date().toISOString();
  const makeItem = (
    id: string,
    collectionId: string,
    entryId: string,
    position: number,
  ): CollectionItem | null => {
    const entry = byId.get(entryId);
    if (!entry) return null;
    return { id, collectionId, entryId, position, addedAt: now, entry };
  };

  return [
    {
      id: 'demo-col-1',
      userId: DEMO_USER_ID,
      title: 'Comfort & Fantasy',
      description: 'Warm journeys and rich worldbuilding.',
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
      items: [
        makeItem('demo-ci-1', 'demo-col-1', 'demo-entry-1', 0),
        makeItem('demo-ci-2', 'demo-col-1', 'demo-entry-3', 1),
      ].filter((item): item is CollectionItem => item !== null),
    },
    {
      id: 'demo-col-2',
      userId: DEMO_USER_ID,
      title: 'All-Time Action',
      description: 'Standout animation and kinetic fights.',
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
      items: [
        makeItem('demo-ci-3', 'demo-col-2', 'demo-entry-2', 0),
        makeItem('demo-ci-4', 'demo-col-2', 'demo-entry-4', 1),
        makeItem('demo-ci-5', 'demo-col-2', 'demo-entry-5', 2),
      ].filter((item): item is CollectionItem => item !== null),
    },
  ];
}

export type UpdateProfileResult =
  | { ok: true; profile: Profile }
  | { ok: false; error: string };

export interface DetailBundle {
  media: MediaItem;
  episodes: EpisodeItem[];
  recommendations: MediaItem[];
  seasons: SeasonInfo[];
}

export interface SaveEntryPayload {
  media: MediaItem;
  status: EntryStatus;
  progress: number;
  score: number | null;
  isFavorite: boolean;
  notes: string | null;
}

interface KirokuContextValue {
  isSupabaseConfigured: boolean;
  isAuthenticated: boolean;
  isDemoMode: boolean;
  authLoading: boolean;
  userEmail: string | null;
  profile: Profile;
  entries: TrackerEntry[];
  collections: Collection[];
  entryByMediaId: Map<string, TrackerEntry>;
  mediaMap: Record<string, MediaItem>;
  trending: MediaItem[];
  seasonal: MediaItem[];
  airingSchedule: AiringItem[];
  loadingFeed: boolean;
  feedError: string | null;
  stats: ProfileStats;
  heatmap: ActivityHeatmap;
  quickTrackMedia: MediaItem | null;
  openQuickTrack: (media: MediaItem) => void;
  closeQuickTrack: () => void;
  refreshFeed: () => Promise<void>;
  incrementEntry: (media: MediaItem, delta?: number) => Promise<void>;
  saveEntry: (payload: SaveEntryPayload) => Promise<TrackerEntry>;
  markSeason: (
    media: MediaItem,
    seasons: SeasonInfo[],
    targetSeasonNumber: number,
  ) => Promise<void>;
  toggleFavorite: (media: MediaItem) => Promise<void>;
  removeEntry: (entryId: string) => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<UpdateProfileResult>;
  addCollection: (title: string, description?: string | null) => Promise<Collection>;
  removeCollection: (collectionId: string) => Promise<void>;
  toggleCollectionItem: (collectionId: string, entryId: string) => Promise<void>;
  searchUnified: (query: string) => Promise<MediaItem[]>;
  fetchDetailBundle: (source: MediaSource, id: string) => Promise<DetailBundle | null>;
  fetchSeasonEpisodes: (media: MediaItem) => Promise<EpisodeItem[]>;
  signInWithPassword: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const KirokuContext = createContext<KirokuContextValue | null>(null);

function synthesizeAnimeEpisodes(media: MediaItem): EpisodeItem[] {
  const count = Math.min(media.totalUnits ?? 12, 50);
  if (count <= 0) return [];
  const fallbackThumb = media.backdropUrl ?? media.posterUrl ?? null;
  return Array.from({ length: count }, (_, idx) => {
    const epNum = idx + 1;
    return {
      id: `${media.id}:ep:${epNum}`,
      seasonNumber: 1,
      episodeNumber: epNum,
      title: `Episode ${epNum}`,
      synopsis: null,
      thumbnailUrl: fallbackThumb,
      airDate: null,
      runtimeMins: media.runtimeMins ?? 24,
      url: null,
    };
  });
}

export function KirokuProvider({ children }: { children: ReactNode }) {
  const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

  const supabaseRef = useRef<KirokuSupabaseClient | null>(null);
  if (isSupabaseConfigured && !supabaseRef.current) {
    supabaseRef.current = createKirokuSupabaseClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: secureStoreAdapter,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }

  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);

  const [profile, setProfile] = useState<Profile>(DEMO_PROFILE);
  const [entries, setEntries] = useState<TrackerEntry[]>(() => createDemoSeedEntries());
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>(() => createDemoActivityLogs());
  const [rawCollections, setRawCollections] = useState<Collection[]>(() =>
    createDemoCollections(createDemoSeedEntries()),
  );

  const [trending, setTrending] = useState<MediaItem[]>([]);
  const [seasonal, setSeasonal] = useState<MediaItem[]>([]);
  const [airingSchedule, setAiringSchedule] = useState<AiringItem[]>([]);
  const [loadingFeed, setLoadingFeed] = useState<boolean>(true);
  const [feedError, setFeedError] = useState<string | null>(null);

  const [knownMedia, setKnownMedia] = useState<Record<string, MediaItem>>(() => {
    const map: Record<string, MediaItem> = {};
    for (const item of SEED_MEDIA) map[item.id] = item;
    return map;
  });

  const [quickTrackMedia, setQuickTrackMedia] = useState<MediaItem | null>(null);

  const isAuthenticated = Boolean(authUserId && supabaseRef.current);
  const isDemoMode = !isAuthenticated;

  const registerMedia = useCallback((items: MediaItem[]) => {
    if (items.length === 0) return;
    setKnownMedia((prev) => {
      const next = { ...prev };
      for (const item of items) {
        next[item.id] = item;
      }
      return next;
    });
  }, []);

  const loadSupabaseUserData = useCallback(async (client: KirokuSupabaseClient, uid: string, email: string | null) => {
    const sinceDate = daysAgoIsoDate(370);
    const [profileRes, userEntries, logsRes] = await Promise.all([
      client.from('profiles').select('*').eq('id', uid).maybeSingle(),
      getEntriesByUserId(client, uid),
      client
        .from('activity_logs')
        .select('*')
        .eq('user_id', uid)
        .gte('logged_on', sinceDate)
        .order('logged_on', { ascending: true }),
    ]);

    let resolvedProfile: Profile;
    if (profileRes.data) {
      resolvedProfile = mapProfileRow(profileRes.data);
    } else {
      const fallbackName = (email?.split('@')[0] || `user-${uid.slice(0, 6)}`).replace(/[^a-zA-Z0-9_-]/g, '');
      resolvedProfile = await upsertProfile(client, {
        id: uid,
        username: fallbackName || `user-${uid.slice(0, 6)}`,
        displayName: fallbackName || 'Kiroku Member',
        isPublic: true,
      });
    }

    const entryMap = new Map<string, TrackerEntry>(userEntries.map((entry) => [entry.id, entry]));
    const userCollections = await getUserCollections(client, uid, entryMap);

    setProfile(resolvedProfile);
    setEntries(userEntries);
    setRawCollections(userCollections);
    if (!logsRes.error && logsRes.data) {
      setActivityLogs(logsRes.data.map(mapActivityLogRow));
    }

    const loadedMedia: MediaItem[] = [];
    for (const entry of userEntries) {
      if (entry.media) loadedMedia.push(entry.media);
    }
    registerMedia(loadedMedia);
  }, [registerMedia]);

  useEffect(() => {
    const client = supabaseRef.current;
    if (!client) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;
    client.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        const sessionUser = data.session?.user ?? null;
        if (sessionUser) {
          setAuthUserId(sessionUser.id);
          setUserEmail(sessionUser.email ?? null);
          await loadSupabaseUserData(client, sessionUser.id, sessionUser.email ?? null);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });

    const { data: subscription } = client.auth.onAuthStateChange(async (_event, session) => {
      const sessionUser = session?.user ?? null;
      if (sessionUser) {
        setAuthUserId(sessionUser.id);
        setUserEmail(sessionUser.email ?? null);
        await loadSupabaseUserData(client, sessionUser.id, sessionUser.email ?? null).catch(() => {});
      } else {
        const demoEntries = createDemoSeedEntries();
        setAuthUserId(null);
        setUserEmail(null);
        setProfile(DEMO_PROFILE);
        setEntries(demoEntries);
        setActivityLogs(createDemoActivityLogs());
        setRawCollections(createDemoCollections(demoEntries));
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadSupabaseUserData]);

  const refreshFeed = useCallback(async () => {
    setLoadingFeed(true);
    setFeedError(null);
    try {
      const [tsResult, scheduleResult] = await Promise.allSettled([
        getTrendingAndSeasonal({ perPage: 16 }),
        getAiringSchedule({ perPage: 50 }),
      ]);

      const collected: MediaItem[] = [];
      if (tsResult.status === 'fulfilled') {
        setTrending(tsResult.value.trending);
        setSeasonal(tsResult.value.seasonal);
        collected.push(...tsResult.value.trending, ...tsResult.value.seasonal);
      }
      if (scheduleResult.status === 'fulfilled') {
        setAiringSchedule(scheduleResult.value);
      }

      if (tsResult.status === 'rejected' && scheduleResult.status === 'rejected') {
        setFeedError('Could not reach AniList right now. Showing local library.');
      }

      if (collected.length > 0) {
        registerMedia(collected);
      }

      // Refresh seeded demo entries with live AniList metadata if still in Demo Mode
      if (!authUserId) {
        const seedIds = [154587, 171018, 153518];
        const liveDetails = await Promise.allSettled(seedIds.map((id) => getAnimeDetail(id)));
        const freshMap = new Map<string, MediaItem>();
        for (const res of liveDetails) {
          if (res.status === 'fulfilled' && res.value) {
            freshMap.set(res.value.id, res.value);
          }
        }
        if (freshMap.size > 0) {
          registerMedia(Array.from(freshMap.values()));
          setEntries((prev) =>
            prev.map((entry) => {
              const live = freshMap.get(entry.mediaId);
              return live ? { ...entry, media: live } : entry;
            }),
          );
        }
      }
    } catch (err) {
      setFeedError(err instanceof Error ? err.message : 'Unable to refresh feed');
    } finally {
      setLoadingFeed(false);
    }
  }, [authUserId, registerMedia]);

  useEffect(() => {
    void refreshFeed();
  }, [refreshFeed]);

  const mediaMap = useMemo(() => {
    const map: Record<string, MediaItem> = { ...knownMedia };
    for (const entry of entries) {
      if (entry.media) map[entry.mediaId] = entry.media;
    }
    return map;
  }, [knownMedia, entries]);

  const entryByMediaId = useMemo(() => {
    const map = new Map<string, TrackerEntry>();
    for (const entry of entries) {
      map.set(entry.mediaId, entry);
    }
    return map;
  }, [entries]);

  const entryById = useMemo(() => {
    const map = new Map<string, TrackerEntry>();
    for (const entry of entries) {
      map.set(entry.id, entry);
    }
    return map;
  }, [entries]);

  const collections = useMemo(
    () =>
      rawCollections.map((col) => ({
        ...col,
        items: (col.items ?? []).map((item) => {
          const hydrated = entryById.get(item.entryId);
          return hydrated ? { ...item, entry: hydrated } : item;
        }),
      })),
    [rawCollections, entryById],
  );

  const stats = useMemo(() => computeTasteStats(entries, mediaMap), [entries, mediaMap]);
  const heatmap = useMemo(() => buildActivityHeatmap(activityLogs, 52), [activityLogs]);

  const appendDemoActivity = useCallback((mediaId: string, delta: number, newProgress: number) => {
    if (delta <= 0) return;
    const today = daysAgoIsoDate(0);
    setActivityLogs((prev) => [
      ...prev,
      {
        id: `demo-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: DEMO_USER_ID,
        mediaId,
        delta,
        newProgress,
        loggedOn: today,
        createdAt: new Date().toISOString(),
      },
    ]);
  }, []);

  const incrementEntry = useCallback(
    async (media: MediaItem, delta: number = 1) => {
      registerMedia([media]);
      const client = supabaseRef.current;
      if (client && authUserId) {
        const saved = await incrementSupabaseProgress(client, {
          userId: authUserId,
          mediaId: media.id,
          delta,
          media,
        });
        setEntries((prev) => {
          const rest = prev.filter((e) => e.mediaId !== saved.mediaId);
          return [saved, ...rest];
        });
        if (delta > 0) {
          appendDemoActivity(media.id, delta, saved.progress);
        }
        return;
      }

      setEntries((prev) => {
        const existing = prev.find((e) => e.mediaId === media.id);
        const currentProgress = existing?.progress ?? 0;
        const totalUnits = media.totalUnits ?? existing?.media?.totalUnits ?? null;

        let nextProgress = Math.max(0, currentProgress + delta);
        if (totalUnits != null && totalUnits > 0) {
          nextProgress = Math.min(totalUnits, nextProgress);
        }

        let nextStatus: EntryStatus = existing?.status ?? 'watching';
        if (totalUnits != null && totalUnits > 0 && nextProgress >= totalUnits) {
          nextStatus = 'completed';
        } else if (
          !existing ||
          (existing.status === 'plan' && delta > 0) ||
          (existing.status === 'completed' &&
            delta < 0 &&
            totalUnits != null &&
            nextProgress < totalUnits)
        ) {
          nextStatus = 'watching';
        }

        const actualDelta = nextProgress - currentProgress;
        if (actualDelta > 0) {
          appendDemoActivity(media.id, actualDelta, nextProgress);
        }

        const nextEntry: TrackerEntry = {
          id: existing?.id ?? `demo-entry-${media.id}`,
          userId: DEMO_USER_ID,
          mediaId: media.id,
          status: nextStatus,
          progress: nextProgress,
          score: existing?.score ?? null,
          isFavorite: existing?.isFavorite ?? false,
          notes: existing?.notes ?? null,
          updatedAt: new Date().toISOString(),
          media,
        };

        const rest = prev.filter((e) => e.mediaId !== media.id);
        return [nextEntry, ...rest];
      });
    },
    [appendDemoActivity, authUserId, entryByMediaId, registerMedia],
  );

  const saveEntry = useCallback(
    async (payload: SaveEntryPayload): Promise<TrackerEntry> => {
      registerMedia([payload.media]);
      const client = supabaseRef.current;
      if (client && authUserId) {
        const previousProgress = entryByMediaId.get(payload.media.id)?.progress ?? 0;
        const saved = await upsertSupabaseEntry(
          client,
          {
            userId: authUserId,
            mediaId: payload.media.id,
            status: payload.status,
            progress: payload.progress,
            score: payload.score,
            isFavorite: payload.isFavorite,
            notes: payload.notes,
          },
          payload.media,
        );
        const delta = saved.progress - previousProgress;
        if (delta > 0) {
          appendDemoActivity(payload.media.id, delta, saved.progress);
        }
        setEntries((prev) => {
          const rest = prev.filter((e) => e.mediaId !== saved.mediaId);
          return [saved, ...rest];
        });
        return saved;
      }

      const existing = entryByMediaId.get(payload.media.id);
      const prevProgress = existing?.progress ?? 0;
      const delta = payload.progress - prevProgress;
      if (delta > 0) {
        appendDemoActivity(payload.media.id, delta, payload.progress);
      }
      const nextEntry: TrackerEntry = {
        id: existing?.id ?? `demo-entry-${payload.media.id}`,
        userId: DEMO_USER_ID,
        mediaId: payload.media.id,
        status: payload.status,
        progress: payload.progress,
        score: payload.score,
        isFavorite: payload.isFavorite,
        notes: payload.notes,
        updatedAt: new Date().toISOString(),
        media: payload.media,
      };
      setEntries((prev) => {
        const rest = prev.filter((e) => e.mediaId !== payload.media.id);
        return [nextEntry, ...rest];
      });
      return nextEntry;
    },
    [appendDemoActivity, authUserId, entryByMediaId, registerMedia],
  );

  const markSeason = useCallback(
    async (media: MediaItem, seasons: SeasonInfo[], targetSeasonNumber: number) => {
      registerMedia([media]);
      const client = supabaseRef.current;
      if (client && authUserId) {
        const previousProgress = entryByMediaId.get(media.id)?.progress ?? 0;
        const saved = await markSupabaseSeasonWatched(client, {
          userId: authUserId,
          media,
          seasons,
          targetSeasonNumber,
        });
        const delta = saved.progress - previousProgress;
        if (delta > 0) {
          appendDemoActivity(media.id, delta, saved.progress);
        }
        setEntries((prev) => {
          const rest = prev.filter((e) => e.mediaId !== saved.mediaId);
          return [saved, ...rest];
        });
        return;
      }

      setEntries((prev) => {
        const existing = prev.find((e) => e.mediaId === media.id);
        const currentProgress = existing?.progress ?? 0;
        const nextProgress = computeSeasonCumulativeProgress(
          seasons,
          targetSeasonNumber,
          currentProgress,
        );
        const nextStatus: EntryStatus =
          media.totalUnits != null && media.totalUnits > 0 && nextProgress >= media.totalUnits
            ? 'completed'
            : 'watching';

        const delta = nextProgress - currentProgress;
        if (delta > 0) {
          appendDemoActivity(media.id, delta, nextProgress);
        }

        const nextEntry: TrackerEntry = {
          id: existing?.id ?? `demo-entry-${media.id}`,
          userId: DEMO_USER_ID,
          mediaId: media.id,
          status: nextStatus,
          progress: nextProgress,
          score: existing?.score ?? null,
          isFavorite: existing?.isFavorite ?? false,
          notes: existing?.notes ?? null,
          updatedAt: new Date().toISOString(),
          media,
        };
        const rest = prev.filter((e) => e.mediaId !== media.id);
        return [nextEntry, ...rest];
      });
    },
    [appendDemoActivity, authUserId, entryByMediaId, registerMedia],
  );

  const toggleFavorite = useCallback(
    async (media: MediaItem) => {
      const existing = entryByMediaId.get(media.id);
      await saveEntry({
        media,
        status: existing?.status ?? 'plan',
        progress: existing?.progress ?? 0,
        score: existing?.score ?? null,
        isFavorite: !(existing?.isFavorite ?? false),
        notes: existing?.notes ?? null,
      });
    },
    [entryByMediaId, saveEntry],
  );

  const removeEntry = useCallback(
    async (entryId: string) => {
      const client = supabaseRef.current;
      if (client && authUserId) {
        await deleteSupabaseEntry(client, authUserId, entryId);
      }
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      setRawCollections((prev) =>
        prev.map((col) => ({
          ...col,
          items: (col.items ?? []).filter((item) => item.entryId !== entryId),
        })),
      );
    },
    [authUserId],
  );

  const updateProfile = useCallback(
    async (input: UpdateProfileInput): Promise<UpdateProfileResult> => {
      const normalizedInput = {
        username: input.username.trim(),
        displayName: input.displayName?.trim() ? input.displayName.trim() : null,
        bio: input.bio?.trim() ? input.bio.trim() : null,
        isPublic: input.isPublic ?? profile.isPublic,
      };
      const parsed = UpdateProfileInputSchema.safeParse(normalizedInput);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        if (issue?.path[0] === 'username') {
          return {
            ok: false,
            error: 'Username must be 2–32 characters using letters, numbers, _ or -.',
          };
        }
        return { ok: false, error: issue?.message ?? 'Invalid profile details.' };
      }

      const client = supabaseRef.current;
      if (client && authUserId) {
        try {
          const updated = await upsertProfile(client, {
            id: authUserId,
            username: parsed.data.username,
            displayName: parsed.data.displayName ?? null,
            bio: parsed.data.bio ?? null,
            isPublic: parsed.data.isPublic ?? true,
            avatarUrl: profile.avatarUrl,
            bannerUrl: profile.bannerUrl,
          });
          setProfile(updated);
          return { ok: true, profile: updated };
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Unable to update profile.',
          };
        }
      }

      const updated: Profile = {
        ...profile,
        username: parsed.data.username,
        displayName: parsed.data.displayName ?? null,
        bio: parsed.data.bio ?? null,
        isPublic: parsed.data.isPublic ?? profile.isPublic,
        updatedAt: new Date().toISOString(),
      };
      setProfile(updated);
      return { ok: true, profile: updated };
    },
    [authUserId, profile],
  );

  const addCollection = useCallback(
    async (title: string, description?: string | null): Promise<Collection> => {
      const trimmed = title.trim();
      if (!trimmed) {
        throw new Error('Collection title is required.');
      }
      const cleanDesc = description?.trim() ? description.trim() : null;
      const client = supabaseRef.current;
      if (client && authUserId) {
        const created = await createCollection(client, {
          userId: authUserId,
          title: trimmed,
          description: cleanDesc,
          sortOrder: rawCollections.length,
        });
        setRawCollections((prev) => [...prev, created]);
        return created;
      }

      const now = new Date().toISOString();
      const created: Collection = {
        id: `demo-col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: DEMO_USER_ID,
        title: trimmed,
        description: cleanDesc,
        sortOrder: rawCollections.length,
        createdAt: now,
        updatedAt: now,
        items: [],
      };
      setRawCollections((prev) => [...prev, created]);
      return created;
    },
    [authUserId, rawCollections.length],
  );

  const removeCollection = useCallback(
    async (collectionId: string) => {
      const client = supabaseRef.current;
      if (client && authUserId) {
        await deleteCollection(client, authUserId, collectionId);
      }
      setRawCollections((prev) => prev.filter((col) => col.id !== collectionId));
    },
    [authUserId],
  );

  const toggleCollectionItem = useCallback(
    async (collectionId: string, entryId: string) => {
      const target = rawCollections.find((col) => col.id === collectionId);
      if (!target) return;
      const exists = (target.items ?? []).some((item) => item.entryId === entryId);
      const client = supabaseRef.current;

      if (exists) {
        if (client && authUserId) {
          await removeCollectionItem(client, collectionId, entryId);
        }
        setRawCollections((prev) =>
          prev.map((col) =>
            col.id === collectionId
              ? { ...col, items: (col.items ?? []).filter((item) => item.entryId !== entryId) }
              : col,
          ),
        );
        return;
      }

      const position = target.items?.length ?? 0;
      let createdItem: CollectionItem;
      if (client && authUserId) {
        const saved = await addCollectionItem(client, { collectionId, entryId, position });
        createdItem = { ...saved, entry: entryById.get(entryId) };
      } else {
        createdItem = {
          id: `demo-ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          collectionId,
          entryId,
          position,
          addedAt: new Date().toISOString(),
          entry: entryById.get(entryId),
        };
      }

      setRawCollections((prev) =>
        prev.map((col) =>
          col.id === collectionId
            ? { ...col, items: [...(col.items ?? []), createdItem] }
            : col,
        ),
      );
    },
    [authUserId, entryById, rawCollections],
  );

  const searchUnified = useCallback(
    async (query: string): Promise<MediaItem[]> => {
      const trimmed = query.trim().toLowerCase();
      if (!trimmed) return [];

      const localMatches = Object.values(mediaMap).filter((item) =>
        item.title.toLowerCase().includes(trimmed),
      );

      const remoteAnime = await searchAnime(query, { perPage: 16 }).catch(() => []);
      const merged = new Map<string, MediaItem>();
      for (const batch of [remoteAnime, localMatches]) {
        for (const item of batch) {
          if (!merged.has(item.id)) merged.set(item.id, item);
        }
      }

      const results = Array.from(merged.values());
      registerMedia(results);
      return results;
    },
    [mediaMap, registerMedia],
  );

  const fetchDetailBundle = useCallback(
    async (_source: MediaSource, id: string): Promise<DetailBundle | null> => {
      const mediaId = id.startsWith('anilist:') ? id : buildMediaId('anilist', 'anime', Number(id));
      const [detailRes, guideRes] = await Promise.allSettled([
        getAnimeDetail(id),
        getAnimeEpisodesAndRecommendations(id),
      ]);

      const media =
        (detailRes.status === 'fulfilled' ? detailRes.value : null) ?? mediaMap[mediaId] ?? null;
      if (!media) return null;

      registerMedia([media]);

      let episodes = guideRes.status === 'fulfilled' ? guideRes.value.episodes : [];
      const recommendations =
        guideRes.status === 'fulfilled' ? guideRes.value.recommendations : [];
      registerMedia(recommendations);

      if (episodes.length === 0) {
        episodes = synthesizeAnimeEpisodes(media);
      }

      const totalEp = media.totalUnits ?? episodes.length;
      const seasons: SeasonInfo[] =
        totalEp > 0
          ? [
              {
                seasonNumber: 1,
                name: 'Season 1',
                episodeCount: totalEp,
                airDate: media.releaseYear ? `${media.releaseYear}-01-01` : null,
                posterUrl: media.posterUrl,
                overview: media.synopsis,
              },
            ]
          : [];

      return { media, episodes, recommendations, seasons };
    },
    [mediaMap, registerMedia],
  );

  const fetchSeasonEpisodes = useCallback(
    async (media: MediaItem): Promise<EpisodeItem[]> => {
      const res = await getAnimeEpisodesAndRecommendations(media.id).catch(() => ({
        episodes: [],
        recommendations: [],
      }));
      return res.episodes.length > 0 ? res.episodes : synthesizeAnimeEpisodes(media);
    },
    [],
  );

  const signInWithPassword = useCallback(async (email: string, password: string): Promise<string | null> => {
    const client = supabaseRef.current;
    if (!client) return 'Supabase is not configured in environment variables.';
    const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    return error ? error.message : null;
  }, []);

  const signOut = useCallback(async () => {
    const client = supabaseRef.current;
    if (!client) return;
    await client.auth.signOut();
  }, []);

  const openQuickTrack = useCallback((media: MediaItem) => {
    setQuickTrackMedia(media);
  }, []);

  const closeQuickTrack = useCallback(() => {
    setQuickTrackMedia(null);
  }, []);

  const value: KirokuContextValue = {
    isSupabaseConfigured,
    isAuthenticated,
    isDemoMode,
    authLoading,
    userEmail,
    profile,
    entries,
    collections,
    entryByMediaId,
    mediaMap,
    trending,
    seasonal,
    airingSchedule,
    loadingFeed,
    feedError,
    stats,
    heatmap,
    quickTrackMedia,
    openQuickTrack,
    closeQuickTrack,
    refreshFeed,
    incrementEntry,
    saveEntry,
    markSeason,
    toggleFavorite,
    removeEntry,
    updateProfile,
    addCollection,
    removeCollection,
    toggleCollectionItem,
    searchUnified,
    fetchDetailBundle,
    fetchSeasonEpisodes,
    signInWithPassword,
    signOut,
  };

  return <KirokuContext.Provider value={value}>{children}</KirokuContext.Provider>;
}

export function useKiroku(): KirokuContextValue {
  const ctx = useContext(KirokuContext);
  if (!ctx) {
    throw new Error('useKiroku must be used inside KirokuProvider');
  }
  return ctx;
}
