import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MediaItemSchema,
  ProfileStatsSchema,
  TrackerEntrySchema,
  UpdateProfileInputSchema,
  addCollectionItem,
  buildActivityHeatmap,
  buildMediaId,
  computeSeasonCumulativeProgress,
  computeTasteStats,
  createCollection,
  deduplicateImportRows,
  deleteCollection,
  fetchUserAnimeList,
  getAiringSchedule,
  getAnimeDetail,
  getAnimeEpisodesAndRecommendations,
  getPublicProfileData,
  getTrendingAndSeasonal,
  importEntriesBatch,
  incrementProgress,
  markSeasonWatched,
  parseAniListExport,
  parseMalXml,
  parseMediaId,
  removeCollectionItem,
  searchAnime,
  upsertEntry,
  upsertProfile,
  type ActivityLog,
  type KirokuSupabaseClient,
  type MediaItem,
  type TrackerEntry,
} from '../src/index.ts';

function mockFetch(handler: (url: string, init?: RequestInit) => unknown): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const body = handler(url, init);
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
}

test('canonical media IDs and Zod schemas validate cleanly', () => {
  assert.equal(buildMediaId('anilist', 'anime', 154587), 'anilist:154587');
  assert.deepEqual(parseMediaId('anilist:154587'), {
    source: 'anilist',
    mediaType: 'anime',
    externalId: 154587,
  });
  assert.equal(parseMediaId('tmdb:tv:95396'), null);
  assert.equal(parseMediaId('invalid:id'), null);

  const media = MediaItemSchema.parse({
    id: 'anilist:154587',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Frieren: Beyond Journey’s End',
    synopsis: 'An elf mage reflects on mortality.',
    posterUrl: 'https://example.com/poster.jpg',
    backdropUrl: 'https://example.com/banner.jpg',
    totalUnits: 28,
    runtimeMins: 24,
    genres: ['Adventure', 'Drama', 'Fantasy'],
    releaseYear: 2023,
    nextAiringAt: null,
    nextAiringEp: null,
  });

  const entry = TrackerEntrySchema.parse({
    id: 'entry-1',
    userId: 'user-1',
    mediaId: media.id,
    status: 'completed',
    progress: 28,
    score: 9.5,
    isFavorite: true,
    notes: 'Masterpiece',
    updatedAt: '2026-12-01T10:00:00.000Z',
    media,
  });
  assert.equal(entry.score, 9.5);

  const validProfile = UpdateProfileInputSchema.parse({
    username: '  esh_v-1  ',
    displayName: '  Esh  ',
    bio: '  Anime enjoyer  ',
    isPublic: true,
  });
  assert.equal(validProfile.username, 'esh_v-1');
  assert.equal(validProfile.displayName, 'Esh');
  assert.equal(validProfile.bio, 'Anime enjoyer');

  assert.throws(() => UpdateProfileInputSchema.parse({ username: 'a' }));
  assert.throws(() => UpdateProfileInputSchema.parse({ username: 'a'.repeat(33) }));
  assert.throws(() => UpdateProfileInputSchema.parse({ username: 'bad name!' }));
  assert.throws(() =>
    UpdateProfileInputSchema.parse({ username: 'valid_user', displayName: 'x'.repeat(61) }),
  );
  assert.throws(() =>
    UpdateProfileInputSchema.parse({ username: 'valid_user', bio: 'x'.repeat(281) }),
  );
});

test('computeTasteStats calculates watch time, breakdowns, mean score, and 0-10 histogram', () => {
  const mediaMap: Record<string, MediaItem> = {
    'anilist:154587': {
      id: 'anilist:154587',
      source: 'anilist',
      mediaType: 'anime',
      title: 'Frieren',
      synopsis: null,
      posterUrl: null,
      backdropUrl: null,
      totalUnits: 28,
      runtimeMins: 24,
      genres: ['Fantasy', 'Drama'],
      releaseYear: 2023,
      nextAiringAt: null,
      nextAiringEp: null,
    },
    'anilist:11061': {
      id: 'anilist:11061',
      source: 'anilist',
      mediaType: 'anime',
      title: 'Hunter x Hunter (2011)',
      synopsis: null,
      posterUrl: null,
      backdropUrl: null,
      totalUnits: 148,
      runtimeMins: 24,
      genres: ['Action', 'Adventure'],
      releaseYear: 2011,
      nextAiringAt: null,
      nextAiringEp: null,
    },
    'anilist:21519': {
      id: 'anilist:21519',
      source: 'anilist',
      mediaType: 'anime',
      title: 'Your Name.',
      synopsis: null,
      posterUrl: null,
      backdropUrl: null,
      totalUnits: 1,
      runtimeMins: 106,
      genres: ['Drama', 'Romance'],
      releaseYear: 2016,
      nextAiringAt: null,
      nextAiringEp: null,
    },
  };

  const entries: TrackerEntry[] = [
    {
      id: 'e1',
      userId: 'u1',
      mediaId: 'anilist:154587',
      status: 'completed',
      progress: 28,
      score: 9.5,
      isFavorite: true,
      notes: null,
      updatedAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'e2',
      userId: 'u1',
      mediaId: 'anilist:21519',
      status: 'completed',
      progress: 1,
      score: 9,
      isFavorite: true,
      notes: null,
      updatedAt: '2026-12-02T00:00:00Z',
    },
    {
      id: 'e3',
      userId: 'u1',
      mediaId: 'anilist:11061',
      status: 'watching',
      progress: 10,
      score: null,
      isFavorite: false,
      notes: null,
      updatedAt: '2026-12-03T00:00:00Z',
    },
  ];

  const stats = ProfileStatsSchema.parse(computeTasteStats(entries, mediaMap));

  assert.equal(stats.totalTitles, 3);
  assert.equal(stats.completedTitles, 2);
  assert.equal(stats.watchingTitles, 1);
  assert.equal(stats.totalEpisodes, 39);
  // 28*24 (672) + 1*106 (106) + 10*24 (240) = 1018 mins -> 0.7 days
  assert.equal(stats.watchMinutes, 1018);
  assert.equal(stats.watchDays, 0.7);
  assert.equal(stats.meanScore, 9.25);
  assert.deepEqual(Object.keys(stats.byMediaType), ['anime']);
  assert.equal(stats.byMediaType.anime.count, 3);
  assert.equal(stats.byMediaType.anime.episodes, 39);
  assert.equal(stats.byMediaType.anime.watchMinutes, 1018);
  assert.equal(stats.topGenres[0].genre, 'Drama');
  assert.equal(stats.topGenres[0].count, 2);
  assert.equal(stats.scoreDistribution[9].count, 1);
  assert.equal(stats.scoreDistribution[10].count, 1); // 9.5 rounds to bucket 10

  const empty = computeTasteStats([], {});
  assert.equal(empty.totalTitles, 0);
  assert.equal(empty.meanScore, null);

  const seasons = [
    { seasonNumber: 0, name: 'Specials', episodeCount: 1, airDate: null, posterUrl: null, overview: null },
    { seasonNumber: 1, name: 'Season 1', episodeCount: 12, airDate: null, posterUrl: null, overview: null },
    { seasonNumber: 2, name: 'Season 2', episodeCount: 12, airDate: null, posterUrl: null, overview: null },
  ];
  assert.equal(computeSeasonCumulativeProgress(seasons, 1, 0), 12);
  assert.equal(computeSeasonCumulativeProgress(seasons, 2, 15), 24);
  assert.equal(computeSeasonCumulativeProgress(seasons, 1, 20), 20);
});

test('buildActivityHeatmap builds 52-week calendar columns and ignores out-of-window logs', () => {
  const logs: Array<Pick<ActivityLog, 'loggedOn' | 'delta'>> = [
    { loggedOn: '2026-12-12', delta: 2 },
    { loggedOn: '2026-12-12', delta: 4 },
    { loggedOn: '2026-12-10', delta: 1 },
    { loggedOn: '2025-12-14', delta: 3 }, // start Sunday of 52-week window ending Sat 2026-12-12
    { loggedOn: '2024-01-01', delta: 10 }, // outside window
  ];

  const heatmap = buildActivityHeatmap(logs, { weeks: 52, endDate: '2026-12-12' });
  assert.equal(heatmap.weeks.length, 52);
  assert.equal(heatmap.startDate, '2025-12-14');
  assert.equal(heatmap.endDate, '2026-12-12');
  assert.equal(heatmap.weeks[0].length, 7);
  assert.equal(heatmap.weeks[51].length, 7); // 2026-12-12 is Saturday
  assert.equal(heatmap.totalEvents, 4);
  assert.equal(heatmap.totalEpisodes, 10);
  assert.equal(heatmap.activeDays, 3);

  const lastDay = heatmap.weeks[51][6];
  assert.equal(lastDay.date, '2026-12-12');
  assert.equal(lastDay.count, 2);
  assert.equal(lastDay.episodes, 6);
  assert.equal(lastDay.level, 4);
});

test('parseMalXml parses CDATA, entities, statuses, zero scores, and deduplicates', () => {
  const xml = `
    <myanimelist>
      <anime>
        <series_animedb_id>52991</series_animedb_id>
        <series_title><![CDATA[Sousou no Frieren & Friends]]></series_title>
        <my_watched_episodes>28</my_watched_episodes>
        <my_score>10</my_score>
        <my_status>Completed</my_status>
        <my_comments><![CDATA[Peak fantasy]]></my_comments>
      </anime>
      <anime>
        <series_animedb_id>52991</series_animedb_id>
        <series_title><![CDATA[Sousou no Frieren & Friends]]></series_title>
        <my_watched_episodes>12</my_watched_episodes>
        <my_score>0</my_score>
        <my_status>Watching</my_status>
      </anime>
      <anime>
        <series_animedb_id>1535</series_animedb_id>
        <series_title>Death &amp; Note</series_title>
        <my_watched_episodes>10</my_watched_episodes>
        <my_score>0</my_score>
        <my_status>On-Hold</my_status>
      </anime>
      <anime>
        <series_animedb_id>9253</series_animedb_id>
        <series_title>Steins;Gate</series_title>
        <my_watched_episodes>0</my_watched_episodes>
        <my_score>0</my_score>
        <my_status>Plan to Watch</my_status>
      </anime>
    </myanimelist>
  `;

  const rows = parseMalXml(xml);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].title, 'Sousou no Frieren & Friends');
  assert.equal(rows[0].status, 'completed');
  assert.equal(rows[0].progress, 28);
  assert.equal(rows[0].score, 10);
  assert.equal(rows[0].notes, 'Peak fantasy');

  assert.equal(rows[1].title, 'Death & Note');
  assert.equal(rows[1].status, 'paused');
  assert.equal(rows[1].score, null);

  assert.equal(rows[2].status, 'plan');

  const deduped = deduplicateImportRows([
    {
      source: 'mal',
      mediaType: 'anime',
      title: 'Frieren',
      malId: 52991,
      status: 'watching',
      progress: 10,
      score: null,
    },
    {
      source: 'mal',
      mediaType: 'anime',
      title: 'Frieren',
      malId: 52991,
      status: 'completed',
      progress: 28,
      score: 9.5,
    },
  ]);
  assert.equal(deduped.length, 1);
  assert.equal(deduped[0].status, 'completed');
  assert.equal(deduped[0].progress, 28);
  assert.equal(deduped[0].score, 9.5);
});

test('AniList client and export parser normalize anime search, schedule, detail, episodes, and lists', async () => {
  const sampleMedia = {
    id: 154587,
    isAdult: false,
    title: { english: 'Frieren', romaji: 'Sousou no Frieren' },
    description: 'After a <b>10-year</b> quest.<br>New journey.',
    coverImage: { extraLarge: 'https://img.test/frieren.jpg', color: '#e4a15d' },
    bannerImage: 'https://img.test/frieren-banner.jpg',
    episodes: 28,
    duration: 24,
    genres: ['Adventure', 'Fantasy'],
    seasonYear: 2023,
    averageScore: 93,
    format: 'TV',
    status: 'FINISHED',
    studios: { nodes: [{ name: 'Madhouse' }] },
    nextAiringEpisode: { airingAt: 1700000000, episode: 12 },
  };

  const fetchImpl = mockFetch((_url, init) => {
    const body = JSON.parse(String(init?.body ?? '{}')) as { query: string };
    if (body.query.includes('query SearchAnime')) {
      return { data: { Page: { media: [sampleMedia] } } };
    }
    if (body.query.includes('query TrendingAndSeasonal')) {
      assert.ok(body.query.includes('topRated: Page'));
      assert.ok(body.query.includes('SCORE_DESC'));
      assert.ok(body.query.includes('color'));
      return {
        data: {
          trending: { media: [sampleMedia] },
          seasonal: { media: [sampleMedia] },
          topRated: { media: [sampleMedia, { ...sampleMedia, id: 1, coverImage: { large: 'x' } }] },
        },
      };
    }
    if (body.query.includes('query AiringSchedule')) {
      return {
        data: {
          Page: {
            airingSchedules: [
              { airingAt: 1765570000, timeUntilAiring: 3600, episode: 5, media: sampleMedia },
              {
                airingAt: 1765573600,
                timeUntilAiring: 7200,
                episode: 1,
                media: { ...sampleMedia, id: 999, isAdult: true },
              },
            ],
          },
        },
      };
    }
    if (body.query.includes('query AnimeDetail')) {
      return { data: { Media: sampleMedia } };
    }
    if (body.query.includes('query AnimeEpisodesAndRecs')) {
      return {
        data: {
          Media: {
            duration: 24,
            streamingEpisodes: [
              {
                title: 'Episode 1 - The Journey’s End',
                thumbnail: 'https://img.test/ep1.jpg',
                url: 'https://stream.test/1',
              },
            ],
            recommendations: { nodes: [{ mediaRecommendation: sampleMedia }] },
          },
        },
      };
    }
    return {
      data: {
        User: { favourites: { anime: { nodes: [{ id: 154587 }] } } },
        MediaListCollection: {
          lists: [
            {
              name: 'Completed',
              entries: [
                { status: 'COMPLETED', progress: 28, score: 9.5, notes: 'Loved it', media: sampleMedia },
              ],
            },
            {
              name: 'Favorites Custom',
              entries: [
                { status: 'CURRENT', progress: 10, score: 0, notes: null, media: sampleMedia },
              ],
            },
          ],
        },
      },
    };
  });

  const searched = await searchAnime('frieren', { fetchImpl });
  assert.equal(searched[0].synopsis, 'After a 10-year quest.\nNew journey.');
  assert.equal(searched[0].externalScore, 9.3);

  const { trending, seasonal, topRated } = await getTrendingAndSeasonal({ fetchImpl });
  assert.equal(trending.length, 1);
  assert.equal(seasonal.length, 1);
  assert.equal(trending[0].accentColor, '#e4a15d');
  assert.equal(topRated.length, 2);
  assert.equal(topRated[0].accentColor, '#e4a15d');
  assert.equal(topRated[1].accentColor, null);

  const airing = await getAiringSchedule({ fetchImpl });
  assert.equal(airing.length, 1);
  assert.equal(airing[0].episode, 5);

  const detail = await getAnimeDetail('anilist:154587', { fetchImpl });
  assert.equal(detail?.studiosOrNetworks?.[0], 'Madhouse');

  const { episodes, recommendations } = await getAnimeEpisodesAndRecommendations(154587, {
    fetchImpl,
  });
  assert.equal(episodes[0].episodeNumber, 1);
  assert.equal(episodes[0].title, 'The Journey’s End');
  assert.equal(recommendations.length, 1);

  const imported = await fetchUserAnimeList('esh', { fetchImpl });
  assert.equal(imported.length, 1); // deduplicated across default + custom lists
  assert.equal(imported[0].status, 'completed');
  assert.equal(imported[0].progress, 28);
  assert.equal(imported[0].score, 9.5);
  assert.equal(imported[0].isFavorite, true);

  const directExport = parseAniListExport({
    lists: [
      {
        entries: [{ status: 'PLANNING', progress: 0, score: 85, media: { id: 1, title: { romaji: 'Akira' } } }],
      },
    ],
  });
  assert.equal(directExport[0].score, 8.5);
  assert.equal(directExport[0].status, 'plan');
});

test('Supabase repository helpers handle incrementProgress, markSeasonWatched, collections, profile upsert, importEntriesBatch, and public profiles', async () => {
  const store: Record<
    'profiles' | 'media_cache' | 'entries' | 'activity_logs' | 'collections' | 'collection_items',
    Array<Record<string, unknown>>
  > = {
    profiles: [
      {
        id: 'user-1',
        username: 'esh',
        display_name: 'Esh',
        bio: null,
        avatar_url: null,
        banner_url: null,
        is_public: true,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
      },
    ],
    media_cache: [],
    entries: [],
    activity_logs: [],
    collections: [],
    collection_items: [],
  };

  function createMockSupabase(): KirokuSupabaseClient {
    const client = {
      from(table: keyof typeof store) {
        const rows = store[table];
        const filters: Array<(row: Record<string, unknown>) => boolean> = [];
        let pendingOp: 'select' | 'upsert' | 'insert' | 'delete' = 'select';
        let pendingPayload: Array<Record<string, unknown>> = [];
        let onConflict = '';

        const execute = (): {
          data: Array<Record<string, unknown>>;
          error: { code?: string; message: string } | null;
        } => {
          if (pendingOp === 'upsert') {
            if (table === 'profiles') {
              for (const item of pendingPayload) {
                const collision = rows.find(
                  (r) =>
                    r.id !== item.id &&
                    String(r.username ?? '').toLowerCase() ===
                      String(item.username ?? '').toLowerCase(),
                );
                if (collision) {
                  return {
                    data: [],
                    error: {
                      code: '23505',
                      message:
                        'duplicate key value violates unique constraint "idx_profiles_username_lower"',
                    },
                  };
                }
              }
            }
            const keys = onConflict ? onConflict.split(',') : ['id'];
            const saved: Array<Record<string, unknown>> = [];
            for (const item of pendingPayload) {
              const existingIdx = rows.findIndex((r) => keys.every((k) => r[k] === item[k]));
              const record = {
                ...(existingIdx >= 0 ? rows[existingIdx] : { id: `${table}-${rows.length + 1}` }),
                ...item,
                updated_at: '2026-12-12T00:00:00Z',
              };
              if (existingIdx >= 0) rows[existingIdx] = record;
              else rows.push(record);
              saved.push(record);
            }
            return { data: saved, error: null };
          }
          if (pendingOp === 'insert') {
            const inserted: Array<Record<string, unknown>> = [];
            for (const item of pendingPayload) {
              const record = {
                id: `${table}-${rows.length + 1}`,
                logged_on: '2026-12-12',
                created_at: '2026-12-12T00:00:00Z',
                updated_at: '2026-12-12T00:00:00Z',
                added_at: '2026-12-12T00:00:00Z',
                ...item,
              };
              rows.push(record);
              inserted.push(record);
            }
            return { data: inserted, error: null };
          }
          if (pendingOp === 'delete') {
            const removed: Array<Record<string, unknown>> = [];
            for (let i = rows.length - 1; i >= 0; i -= 1) {
              if (filters.every((fn) => fn(rows[i]))) {
                removed.push(rows[i]);
                rows.splice(i, 1);
              }
            }
            return { data: removed, error: null };
          }
          return { data: rows.filter((r) => filters.every((fn) => fn(r))), error: null };
        };

        const enrich = (r: Record<string, unknown>) => {
          if (table === 'entries') {
            return { ...r, media_cache: store.media_cache.find((m) => m.id === r.media_id) ?? null };
          }
          if (table === 'collections') {
            return {
              ...r,
              collection_items: store.collection_items.filter((ci) => ci.collection_id === r.id),
            };
          }
          return r;
        };

        const builder: Record<string, unknown> = {
          select() {
            return builder;
          },
          upsert(payload: Record<string, unknown> | Array<Record<string, unknown>>, opts?: { onConflict?: string }) {
            pendingOp = 'upsert';
            pendingPayload = Array.isArray(payload) ? payload : [payload];
            onConflict = opts?.onConflict ?? '';
            return builder;
          },
          insert(payload: Record<string, unknown> | Array<Record<string, unknown>>) {
            pendingOp = 'insert';
            pendingPayload = Array.isArray(payload) ? payload : [payload];
            return builder;
          },
          delete() {
            pendingOp = 'delete';
            return builder;
          },
          eq(col: string, val: unknown) {
            filters.push((r) => r[col] === val);
            return builder;
          },
          ilike(col: string, val: string) {
            filters.push((r) => String(r[col] ?? '').toLowerCase() === val.toLowerCase());
            return builder;
          },
          gte(col: string, val: string) {
            filters.push((r) => String(r[col] ?? '') >= val);
            return builder;
          },
          order() {
            return builder;
          },
          maybeSingle() {
            const res = execute();
            if (res.error) return Promise.resolve({ data: null, error: res.error });
            return Promise.resolve({ data: res.data.map(enrich)[0] ?? null, error: null });
          },
          single() {
            const res = execute();
            if (res.error) return Promise.resolve({ data: null, error: res.error });
            return Promise.resolve({ data: res.data.map(enrich)[0] ?? null, error: null });
          },
          then(resolve: (val: { data: unknown; error: { code?: string; message: string } | null }) => void) {
            const res = execute();
            if (res.error) {
              resolve({ data: null, error: res.error });
              return;
            }
            resolve({ data: res.data.map(enrich), error: null });
          },
        };
        return builder;
      },
    };
    return client as unknown as KirokuSupabaseClient;
  }

  const supabase = createMockSupabase();
  const animeMedia: MediaItem = {
    id: 'anilist:21',
    source: 'anilist',
    mediaType: 'anime',
    title: 'Sample Seasonal Anime',
    synopsis: null,
    posterUrl: null,
    backdropUrl: null,
    totalUnits: 19,
    runtimeMins: 24,
    genres: ['Action'],
    releaseYear: 2022,
    nextAiringAt: null,
    nextAiringEp: null,
  };
  const seasons = [
    { seasonNumber: 1, name: 'S1', episodeCount: 9, airDate: null, posterUrl: null, overview: null },
    { seasonNumber: 2, name: 'S2', episodeCount: 10, airDate: null, posterUrl: null, overview: null },
  ];

  const firstInc = await incrementProgress(supabase, {
    userId: 'user-1',
    mediaId: animeMedia.id,
    delta: 1,
    media: animeMedia,
  });
  assert.equal(firstInc.progress, 1);
  assert.equal(firstInc.status, 'watching');
  assert.equal(store.activity_logs.length, 1);

  const s1Watched = await markSeasonWatched(supabase, {
    userId: 'user-1',
    media: animeMedia,
    seasons,
    targetSeasonNumber: 1,
  });
  assert.equal(s1Watched.progress, 9);
  assert.equal(s1Watched.status, 'watching');
  assert.equal(store.activity_logs.length, 2);
  assert.equal(store.activity_logs[1].delta, 8);

  const s2Watched = await markSeasonWatched(supabase, {
    userId: 'user-1',
    media: animeMedia,
    seasons,
    targetSeasonNumber: 2,
  });
  assert.equal(s2Watched.progress, 19);
  assert.equal(s2Watched.status, 'completed');

  const reverted = await incrementProgress(supabase, {
    userId: 'user-1',
    mediaId: animeMedia.id,
    delta: -1,
  });
  assert.equal(reverted.progress, 18);
  assert.equal(reverted.status, 'watching');

  const batchResult = await importEntriesBatch(supabase, 'user-1', [
    {
      source: 'anilist',
      mediaType: 'anime',
      title: 'Frieren',
      mediaId: 'anilist:154587',
      status: 'completed',
      progress: 28,
      score: 9.5,
      isFavorite: true,
      media: {
        id: 'anilist:154587',
        source: 'anilist',
        mediaType: 'anime',
        title: 'Frieren',
        synopsis: null,
        posterUrl: null,
        backdropUrl: null,
        totalUnits: 28,
        runtimeMins: 24,
        genres: ['Fantasy'],
        releaseYear: 2023,
        nextAiringAt: null,
        nextAiringEp: null,
      },
    },
    {
      source: 'mal',
      mediaType: 'anime',
      title: 'Unmatched Show',
      mediaId: null,
      status: 'plan',
      progress: 0,
      score: null,
    },
  ]);
  assert.deepEqual(batchResult, { importedCount: 1, skippedCount: 1 });

  const profileData = await getPublicProfileData(supabase, 'esh');
  if (!profileData) assert.fail('Expected public profile data');
  assert.equal(profileData.entries.length, 2);
  assert.equal(profileData.favorites.length, 1);
  assert.equal(profileData.stats.totalEpisodes, 46);

  await assert.rejects(
    () =>
      upsertEntry(supabase, {
        userId: 'user-1',
        mediaId: animeMedia.id,
        status: 'watching',
        progress: 1,
        score: 11,
      }),
    /<=10|at most 10|less than or equal to 10/i,
  );
  await assert.rejects(
    () =>
      upsertEntry(supabase, {
        userId: 'user-1',
        mediaId: animeMedia.id,
        status: 'watching',
        progress: -1,
      }),
    />=0|at least 0|greater than or equal to 0/i,
  );

  // Collections CRUD: createCollection, addCollectionItem, removeCollectionItem, deleteCollection
  const col = await createCollection(supabase, {
    userId: 'user-1',
    title: '  Peak Fantasy  ',
    description: 'Favorites',
  });
  assert.equal(col.title, 'Peak Fantasy');
  assert.equal(store.collections.length, 1);

  const colItem = await addCollectionItem(supabase, {
    collectionId: col.id,
    entryId: reverted.id,
    position: 0,
  });
  assert.equal(colItem.collectionId, col.id);
  assert.equal(store.collection_items.length, 1);

  await removeCollectionItem(supabase, col.id, reverted.id);
  assert.equal(store.collection_items.length, 0);

  // Scoped deleteCollection ignores mismatched userId and deletes matching owner's collection
  await deleteCollection(supabase, 'other-user', col.id);
  assert.equal(store.collections.length, 1);
  await deleteCollection(supabase, 'user-1', col.id);
  assert.equal(store.collections.length, 0);

  // upsertProfile validates inputs and maps Postgres 23505 username conflict
  const updatedProfile = await upsertProfile(supabase, {
    id: 'user-1',
    username: '  esh_updated ',
    displayName: '  Esh V  ',
    bio: '  Tracking anime  ',
    isPublic: true,
  });
  assert.equal(updatedProfile.username, 'esh_updated');
  assert.equal(updatedProfile.displayName, 'Esh V');

  await assert.rejects(
    () =>
      upsertProfile(supabase, {
        id: 'user-1',
        username: 'bad username!',
      }),
  );

  await assert.rejects(
    () =>
      upsertProfile(supabase, {
        id: 'user-2',
        username: 'ESH_UPDATED',
      }),
    /That username is already taken\./,
  );
});

test('getAnimeEpisodesAndRecommendations synthesizes numbered episodes when streamingEpisodes is empty or incomplete', async () => {
  const fetchImpl = mockFetch(() => ({
    data: {
      Media: {
        episodes: 12,
        duration: 24,
        streamingEpisodes: [],
        recommendations: { nodes: [] },
      },
    },
  }));

  const res = await getAnimeEpisodesAndRecommendations(154587, { fetchImpl });
  assert.equal(res.episodes.length, 12);
  assert.equal(res.episodes[0].id, 'anilist:154587:ep:1');
  assert.equal(res.episodes[0].title, 'Episode 1');
  assert.equal(res.episodes[0].runtimeMins, 24);
  assert.equal(res.episodes[11].episodeNumber, 12);
  assert.equal(res.episodes[11].title, 'Episode 12');
});
