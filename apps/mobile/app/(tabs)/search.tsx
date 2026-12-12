import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MediaItem } from '@kiroku/shared';
import { MediaPoster } from '../../src/components/MediaPoster';
import { useKiroku } from '../../src/store';
import { FONT_SERIF, MIN_TOUCH_TARGET, useTheme } from '../../src/theme';
import { formatMediaTypeLabel, getTitleHref } from '../../src/utils/format';

export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, statusMeta } = useTheme();
  const { trending, entryByMediaId, searchUnified, incrementEntry, openQuickTrack } = useKiroku();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<MediaItem[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(() => {
      searchUnified(trimmed)
        .then((items) => {
          if (!cancelled) setResults(items);
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 280);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, searchUnified]);

  const displayedItems = query.trim().length > 0 ? results : trending;

  return (
    <View style={[styles.container, { backgroundColor: colors.canvas, paddingTop: insets.top + 8 }]}>
      <View style={styles.header}>
        <Text style={[styles.pageTitle, { color: colors.textPrimary }]}>Search</Text>
        {searching ? <ActivityIndicator size="small" color={colors.accentSoft} /> : null}
      </View>

      <View
        style={[
          styles.searchBar,
          { backgroundColor: colors.surface, borderColor: colors.hairline },
        ]}
      >
        <Ionicons name="search" size={18} color={colors.textMuted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search anime on AniList..."
          placeholderTextColor={colors.textMuted}
          returnKeyType="search"
          autoCorrect={false}
          style={[styles.searchInput, { color: colors.textPrimary }]}
        />
        {query.length > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search query"
            onPress={() => setQuery('')}
            style={styles.clearBtn}
          >
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <FlatList
        data={displayedItems}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 104,
          gap: 10,
        }}
        ListHeaderComponent={
          query.trim().length === 0 && displayedItems.length > 0 ? (
            <Text style={[styles.subHeading, { color: colors.textSecondary }]}>
              Trending Suggestions
            </Text>
          ) : null
        }
        renderItem={({ item }) => {
          const tracked = entryByMediaId.get(item.id);
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.title}`}
              onPress={() => router.push(getTitleHref(item))}
              onLongPress={() => {
                void Haptics.selectionAsync();
                openQuickTrack(item);
              }}
              style={[
                styles.resultCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
              ]}
            >
              <MediaPoster
                uri={item.posterUrl}
                title={item.title}
                width={52}
                height={78}
                borderRadius={8}
              />

              <View style={styles.resultBody}>
                <Text numberOfLines={2} style={[styles.resultTitle, { color: colors.textPrimary }]}>
                  {item.title}
                </Text>
                <Text style={[styles.resultMeta, { color: colors.textSecondary }]}>
                  {formatMediaTypeLabel(item.mediaType)}
                  {item.releaseYear ? ` · ${item.releaseYear}` : ''}
                  {item.externalScore != null ? ` · ★ ${item.externalScore.toFixed(1)}` : ''}
                </Text>
                {tracked ? (
                  <Text style={[styles.trackedText, { color: statusMeta[tracked.status].color }]}>
                    {statusMeta[tracked.status].glyph} {statusMeta[tracked.status].label} ·{' '}
                    {tracked.progress}
                    {item.totalUnits ? `/${item.totalUnits}` : ''}
                  </Text>
                ) : null}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel={tracked ? `Increment ${item.title}` : `Track ${item.title}`}
                onPress={(e) => {
                  e.stopPropagation();
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  if (tracked) {
                    void incrementEntry(item, 1);
                  } else {
                    openQuickTrack(item);
                  }
                }}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: tracked ? colors.accent : colors.subtle,
                    borderColor: tracked ? colors.accent : colors.hairline,
                  },
                ]}
              >
                {tracked ? (
                  <Text style={[styles.plusOneText, { color: colors.accentTextOnFill }]}>+1</Text>
                ) : (
                  <Ionicons name="add" size={20} color={colors.textPrimary} />
                )}
              </Pressable>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          !searching && query.trim().length > 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: colors.surface, borderColor: colors.hairline },
              ]}
            >
              <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No results</Text>
              <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
                Try another anime title or check your spelling.
              </Text>
            </View>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 30,
    fontWeight: '700',
  },
  searchBar: {
    marginHorizontal: 16,
    marginBottom: 10,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 17,
    paddingVertical: 8,
  },
  clearBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subHeading: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  resultCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  resultBody: {
    flex: 1,
    gap: 4,
  },
  resultTitle: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 21,
  },
  resultMeta: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  trackedText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  actionBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusOneText: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  emptyCard: {
    marginTop: 12,
    padding: 20,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  emptyBody: {
    fontSize: 15,
    lineHeight: 21,
  },
});
