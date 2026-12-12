import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MediaPoster } from '../../src/components/MediaPoster';
import { useKiroku } from '../../src/store';
import { FONT_SERIF, MIN_TOUCH_TARGET, useTheme } from '../../src/theme';
import { getTitleHref } from '../../src/utils/format';

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isDark, colors, reduceMotion, useGlass } = useTheme();
  const {
    profile,
    entries,
    collections,
    stats,
    heatmap,
    isDemoMode,
    isSupabaseConfigured,
    isAuthenticated,
    updateProfile,
    addCollection,
    removeCollection,
    toggleCollectionItem,
    signInWithPassword,
    signOut,
  } = useKiroku();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submittingAuth, setSubmittingAuth] = useState(false);

  // Edit Profile modal state
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [draftUsername, setDraftUsername] = useState(profile.username);
  const [draftDisplayName, setDraftDisplayName] = useState(profile.displayName ?? '');
  const [draftBio, setDraftBio] = useState(profile.bio ?? '');
  const [draftIsPublic, setDraftIsPublic] = useState(profile.isPublic);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Custom Collections state
  const [newCollectionTitle, setNewCollectionTitle] = useState('');
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [collectionError, setCollectionError] = useState<string | null>(null);

  const favorites = useMemo(
    () => entries.filter((e) => e.isFavorite && e.media),
    [entries],
  );

  // Show the most recent 26 weeks cleanly inside the mobile card, keeping full 52-week stats
  const recentWeeks = useMemo(() => heatmap.weeks.slice(-26), [heatmap.weeks]);

  const shareUrl = `https://kiroku.app/u/${profile.username}`;

  const handleShareProfile = async () => {
    void Haptics.selectionAsync();
    try {
      await Share.share({
        message: `Check out my Kiroku watch log: ${shareUrl}`,
        url: shareUrl,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleSignIn = async () => {
    if (!email.trim() || !password) return;
    setSubmittingAuth(true);
    setAuthError(null);
    try {
      const err = await signInWithPassword(email, password);
      if (err) setAuthError(err);
    } finally {
      setSubmittingAuth(false);
    }
  };

  const openEditProfile = () => {
    void Haptics.selectionAsync();
    setDraftUsername(profile.username);
    setDraftDisplayName(profile.displayName ?? '');
    setDraftBio(profile.bio ?? '');
    setDraftIsPublic(profile.isPublic);
    setProfileError(null);
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    if (savingProfile) return;
    setSavingProfile(true);
    setProfileError(null);
    try {
      const result = await updateProfile({
        username: draftUsername,
        displayName: draftDisplayName || null,
        bio: draftBio || null,
        isPublic: draftIsPublic,
      });
      if (!result.ok) {
        setProfileError(result.error);
        return;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setEditModalVisible(false);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCreateCollection = async () => {
    const trimmed = newCollectionTitle.trim();
    if (!trimmed || creatingCollection) return;
    setCreatingCollection(true);
    setCollectionError(null);
    try {
      await addCollection(trimmed);
      setNewCollectionTitle('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setCollectionError(err instanceof Error ? err.message : 'Unable to create collection.');
    } finally {
      setCreatingCollection(false);
    }
  };

  const initials = (profile.displayName || profile.username || 'K')
    .slice(0, 2)
    .toUpperCase();

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.canvas }]}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: 16,
        paddingBottom: insets.bottom + 104,
        gap: 20,
      }}
      showsVerticalScrollIndicator={false}
    >
      {/* Shareable Profile Header */}
      <View
        style={[
          styles.headerCard,
          { backgroundColor: colors.surface, borderColor: colors.hairline },
        ]}
      >
        <View style={styles.identityRow}>
          <View style={[styles.avatar, { backgroundColor: colors.accent }]}>
            <Text style={[styles.avatarText, { color: colors.accentTextOnFill }]}>{initials}</Text>
          </View>
          <View style={styles.identityBody}>
            <Text style={[styles.displayName, { color: colors.textPrimary }]}>
              {profile.displayName || profile.username}
            </Text>
            <Text style={[styles.username, { color: colors.textSecondary }]}>
              @{profile.username} · {isDemoMode ? 'Demo Mode' : 'Synced'} ·{' '}
              {profile.isPublic ? 'Public' : 'Private'}
            </Text>
          </View>
        </View>

        {profile.bio ? (
          <Text style={[styles.bio, { color: colors.textSecondary }]}>{profile.bio}</Text>
        ) : null}

        <View style={styles.headerActionsRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share public profile link"
            onPress={handleShareProfile}
            style={[
              styles.sharePill,
              { backgroundColor: colors.subtle, borderColor: colors.hairline },
            ]}
          >
            <Ionicons name="link-outline" size={18} color={colors.accentSoft} />
            <Text numberOfLines={1} style={[styles.shareText, { color: colors.textPrimary }]}>
              kiroku.app/u/{profile.username}
            </Text>
            <Ionicons name="share-outline" size={18} color={colors.accentSoft} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit Profile"
            onPress={openEditProfile}
            style={[
              styles.editProfileBtn,
              { backgroundColor: colors.subtle, borderColor: colors.hairline },
            ]}
          >
            <Ionicons name="create-outline" size={18} color={colors.textPrimary} />
            <Text style={[styles.editProfileText, { color: colors.textPrimary }]}>Edit Profile</Text>
          </Pressable>
        </View>
      </View>

      {/* 2x2 Taste Stats */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Taste Stats</Text>
        <View style={styles.statsGrid}>
          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
            ]}
          >
            <Text style={[styles.statValue, { color: colors.textPrimary }]}>
              {stats.totalTitles}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Titles Tracked</Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
            ]}
          >
            <Text style={[styles.statValue, { color: colors.textPrimary }]}>
              {stats.totalEpisodes}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Episodes</Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
            ]}
          >
            <Text style={[styles.statValue, { color: colors.textPrimary }]}>
              {stats.watchDays.toFixed(1)}d
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Watch Time</Text>
          </View>

          <View
            style={[
              styles.statCard,
              { backgroundColor: colors.surface, borderColor: colors.hairline },
            ]}
          >
            <Text style={[styles.statValue, { color: colors.accentSoft }]}>
              {stats.meanScore != null ? stats.meanScore.toFixed(1) : '—'}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Mean Score</Text>
          </View>
        </View>
      </View>

      {/* Compact Activity Heatmap */}
      <View
        style={[
          styles.heatmapCard,
          { backgroundColor: colors.surface, borderColor: colors.hairline },
        ]}
      >
        <View style={styles.heatmapHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Activity</Text>
          <Text style={[styles.heatmapMeta, { color: colors.textSecondary }]}>
            {heatmap.totalEpisodes} ep · {heatmap.activeDays} days
          </Text>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={styles.heatmapColumns}>
            {recentWeeks.map((week, wIdx) => (
              <View key={wIdx} style={styles.heatmapCol}>
                {week.map((day) => (
                  <View
                    key={day.date}
                    style={[
                      styles.heatmapCell,
                      { backgroundColor: colors.heatmap[day.level] },
                    ]}
                  />
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      </View>

      {/* Top Genres */}
      {stats.topGenres.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Top Genres</Text>
          <View style={styles.genreWrap}>
            {stats.topGenres.slice(0, 6).map((g) => (
              <View
                key={g.genre}
                style={[
                  styles.genreChip,
                  { backgroundColor: colors.surface, borderColor: colors.hairline },
                ]}
              >
                <Text style={[styles.genreName, { color: colors.textPrimary }]}>{g.genre}</Text>
                <Text style={[styles.genreCount, { color: colors.accentSoft }]}>{g.count}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {/* Pinned Favorites */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Pinned Favorites</Text>
        {favorites.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.favoritesList}
          >
            {favorites.map((entry) => {
              const media = entry.media;
              if (!media) return null;
              return (
                <Pressable
                  key={entry.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Open favorite ${media.title}`}
                  onPress={() => router.push(getTitleHref(media))}
                  style={styles.favoriteCard}
                >
                  <MediaPoster
                    uri={media.posterUrl}
                    title={media.title}
                    width={110}
                    height={165}
                    borderRadius={12}
                  />
                  <Text
                    numberOfLines={2}
                    style={[styles.favoriteTitle, { color: colors.textPrimary }]}
                  >
                    {media.title}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>
            Heart any anime to pin it here.
          </Text>
        )}
      </View>

      {/* Custom Collections */}
      <View style={styles.section}>
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            Custom Collections
          </Text>
          <Text style={[styles.sectionCountMeta, { color: colors.textSecondary }]}>
            {collections.length} {collections.length === 1 ? 'shelf' : 'shelves'}
          </Text>
        </View>

        <View style={styles.newCollectionRow}>
          <TextInput
            value={newCollectionTitle}
            onChangeText={(val) => {
              setNewCollectionTitle(val);
              if (collectionError) setCollectionError(null);
            }}
            placeholder="+ New Collection"
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            onSubmitEditing={() => void handleCreateCollection()}
            style={[
              styles.newCollectionInput,
              {
                color: colors.textPrimary,
                backgroundColor: colors.surface,
                borderColor: colors.hairline,
              },
            ]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create collection"
            disabled={!newCollectionTitle.trim() || creatingCollection}
            onPress={() => void handleCreateCollection()}
            style={[
              styles.newCollectionBtn,
              {
                backgroundColor: newCollectionTitle.trim() ? colors.accent : colors.subtle,
                opacity: creatingCollection ? 0.65 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.newCollectionBtnText,
                {
                  color: newCollectionTitle.trim()
                    ? colors.accentTextOnFill
                    : colors.textSecondary,
                },
              ]}
            >
              {creatingCollection ? '...' : 'Add'}
            </Text>
          </Pressable>
        </View>

        {collectionError ? (
          <Text style={[styles.inlineError, { color: colors.danger }]}>{collectionError}</Text>
        ) : null}

        {collections.length > 0 ? (
          <View style={styles.collectionsList}>
            {collections.map((col) => {
              const items = col.items ?? [];
              return (
                <View
                  key={col.id}
                  style={[
                    styles.collectionCard,
                    { backgroundColor: colors.surface, borderColor: colors.hairline },
                  ]}
                >
                  <View style={styles.collectionHeader}>
                    <View style={styles.collectionTitleCol}>
                      <Text style={[styles.collectionTitle, { color: colors.textPrimary }]}>
                        {col.title}
                      </Text>
                      <Text style={[styles.collectionMeta, { color: colors.textSecondary }]}>
                        {items.length} tracked anime
                        {col.description ? ` · ${col.description}` : ''}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Delete ${col.title}`}
                      onPress={() => {
                        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                        void removeCollection(col.id);
                      }}
                      style={[
                        styles.deleteShelfBtn,
                        { backgroundColor: colors.subtle, borderColor: colors.hairline },
                      ]}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.danger} />
                    </Pressable>
                  </View>

                  {items.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.shelfItemsRow}
                    >
                      {items.map((item) => {
                        const media = item.entry?.media;
                        if (!media) return null;
                        return (
                          <View
                            key={item.id}
                            style={[
                              styles.shelfAnimeChip,
                              { backgroundColor: colors.subtle, borderColor: colors.hairline },
                            ]}
                          >
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Open ${media.title}`}
                              onPress={() => router.push(getTitleHref(media))}
                              style={styles.shelfAnimeLink}
                            >
                              <MediaPoster
                                uri={media.posterUrl}
                                title={media.title}
                                width={28}
                                height={40}
                                borderRadius={6}
                              />
                              <Text
                                numberOfLines={1}
                                style={[styles.shelfAnimeTitle, { color: colors.textPrimary }]}
                              >
                                {media.title}
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Remove ${media.title} from ${col.title}`}
                              onPress={() => {
                                void Haptics.selectionAsync();
                                void toggleCollectionItem(col.id, item.entryId);
                              }}
                              style={styles.shelfRemoveBtn}
                            >
                              <Ionicons name="close" size={16} color={colors.textSecondary} />
                            </Pressable>
                          </View>
                        );
                      })}
                    </ScrollView>
                  ) : (
                    <Text style={[styles.emptyShelfHint, { color: colors.textMuted }]}>
                      No anime added yet. Open any anime page to toggle it here.
                    </Text>
                  )}
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>
            Create a shelf above to curate your favorite anime.
          </Text>
        )}
      </View>

      {/* Supabase Auth (shown only when Supabase env vars are configured) */}
      {isSupabaseConfigured ? (
        <View
          style={[
            styles.authCard,
            { backgroundColor: colors.surface, borderColor: colors.hairline },
          ]}
        >
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
            {isAuthenticated ? 'Cloud Sync Active' : 'Sign In to Sync'}
          </Text>
          {isAuthenticated ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => void signOut()}
              style={[
                styles.authButton,
                { backgroundColor: colors.subtle, borderColor: colors.hairline },
              ]}
            >
              <Text style={[styles.authButtonText, { color: colors.danger }]}>Sign Out</Text>
            </Pressable>
          ) : (
            <View style={styles.authForm}>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[
                  styles.authInput,
                  {
                    color: colors.textPrimary,
                    backgroundColor: colors.subtle,
                    borderColor: colors.hairline,
                  },
                ]}
              />
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                style={[
                  styles.authInput,
                  {
                    color: colors.textPrimary,
                    backgroundColor: colors.subtle,
                    borderColor: colors.hairline,
                  },
                ]}
              />
              {authError ? (
                <Text style={[styles.authError, { color: colors.danger }]}>{authError}</Text>
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={handleSignIn}
                disabled={submittingAuth}
                style={[styles.authButton, { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.authButtonText, { color: colors.accentTextOnFill }]}>
                  {submittingAuth ? 'Signing In...' : 'Sign In'}
                </Text>
              </Pressable>
            </View>
          )}
        </View>
      ) : null}

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType={reduceMotion ? 'none' : 'slide'}
        onRequestClose={() => setEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditModalVisible(false)}
          />
          <View
            style={[
              styles.modalSheet,
              {
                borderColor: colors.hairline,
                backgroundColor: useGlass ? 'transparent' : colors.surface,
                paddingBottom: Math.max(insets.bottom, 20),
              },
            ]}
          >
            {useGlass ? (
              <BlurView
                intensity={isDark ? 75 : 85}
                tint={isDark ? 'dark' : 'light'}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            {useGlass ? (
              <View
                pointerEvents="none"
                style={[StyleSheet.absoluteFill, { backgroundColor: colors.glassOverlay }]}
              />
            ) : null}

            <View style={styles.modalGrabberRow}>
              <View style={[styles.modalGrabber, { backgroundColor: colors.textMuted }]} />
            </View>

            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>Edit Profile</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close edit profile"
                onPress={() => setEditModalVisible(false)}
                style={[
                  styles.modalCloseBtn,
                  { backgroundColor: colors.subtle, borderColor: colors.hairline },
                ]}
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalForm}
            >
              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Username</Text>
                <TextInput
                  value={draftUsername}
                  onChangeText={setDraftUsername}
                  placeholder="username"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[
                    styles.fieldInput,
                    {
                      color: colors.textPrimary,
                      backgroundColor: colors.subtle,
                      borderColor: colors.hairline,
                    },
                  ]}
                />
                <Text style={[styles.fieldHelper, { color: colors.textMuted }]}>
                  kiroku.app/u/{draftUsername.trim() || '...'}
                </Text>
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
                  Display Name
                </Text>
                <TextInput
                  value={draftDisplayName}
                  onChangeText={setDraftDisplayName}
                  placeholder="Your display name"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.fieldInput,
                    {
                      color: colors.textPrimary,
                      backgroundColor: colors.subtle,
                      borderColor: colors.hairline,
                    },
                  ]}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Bio</Text>
                <TextInput
                  value={draftBio}
                  onChangeText={setDraftBio}
                  placeholder="Favorite genres, studio picks, or watch notes..."
                  placeholderTextColor={colors.textMuted}
                  multiline
                  style={[
                    styles.fieldTextarea,
                    {
                      color: colors.textPrimary,
                      backgroundColor: colors.subtle,
                      borderColor: colors.hairline,
                    },
                  ]}
                />
              </View>

              <View
                style={[
                  styles.switchRow,
                  { backgroundColor: colors.subtle, borderColor: colors.hairline },
                ]}
              >
                <View style={styles.switchTextCol}>
                  <Text style={[styles.switchLabel, { color: colors.textPrimary }]}>
                    Public Profile
                  </Text>
                  <Text style={[styles.switchHelper, { color: colors.textSecondary }]}>
                    Allow anyone with your link to view your anime list
                  </Text>
                </View>
                <Switch
                  value={draftIsPublic}
                  onValueChange={setDraftIsPublic}
                  trackColor={{ false: colors.hairline, true: colors.accent }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {profileError ? (
                <Text style={[styles.inlineError, { color: colors.danger }]}>{profileError}</Text>
              ) : null}
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditModalVisible(false)}
                style={[
                  styles.modalCancelBtn,
                  { backgroundColor: colors.subtle, borderColor: colors.hairline },
                ]}
              >
                <Text style={[styles.modalCancelText, { color: colors.textPrimary }]}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Save profile changes"
                disabled={savingProfile}
                onPress={() => void handleSaveProfile()}
                style={[
                  styles.modalSaveBtn,
                  { backgroundColor: colors.accent, opacity: savingProfile ? 0.7 : 1 },
                ]}
              >
                <Text style={[styles.modalSaveText, { color: colors.accentTextOnFill }]}>
                  {savingProfile ? 'Saving...' : 'Save'}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerCard: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
  },
  identityBody: {
    flex: 1,
    gap: 2,
  },
  displayName: {
    fontFamily: FONT_SERIF,
    fontSize: 24,
    fontWeight: '700',
  },
  username: {
    fontSize: 14,
  },
  bio: {
    fontSize: 17,
    lineHeight: 22,
  },
  sharePill: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  editProfileBtn: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  editProfileText: {
    fontSize: 14,
    fontWeight: '600',
  },
  shareText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  section: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  sectionCountMeta: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 20,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: '48.4%',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  heatmapCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
  },
  heatmapHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  heatmapMeta: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  heatmapColumns: {
    flexDirection: 'row',
    gap: 4,
  },
  heatmapCol: {
    gap: 4,
  },
  heatmapCell: {
    width: 10,
    height: 10,
    borderRadius: 2.5,
  },
  genreWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genreChip: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  genreName: {
    fontSize: 14,
    fontWeight: '600',
  },
  genreCount: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  favoritesList: {
    gap: 12,
  },
  favoriteCard: {
    width: 110,
    gap: 6,
  },
  favoriteTitle: {
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 17,
  },
  emptyHint: {
    fontSize: 15,
  },
  authCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 12,
  },
  authForm: {
    gap: 10,
  },
  authInput: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 17,
  },
  authError: {
    fontSize: 13,
  },
  authButton: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  authButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  newCollectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  newCollectionInput: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  newCollectionBtn: {
    minHeight: MIN_TOUCH_TARGET,
    minWidth: 68,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newCollectionBtnText: {
    fontSize: 15,
    fontWeight: '700',
  },
  inlineError: {
    fontSize: 13,
    fontWeight: '600',
  },
  collectionsList: {
    gap: 12,
  },
  collectionCard: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
  },
  collectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  collectionTitleCol: {
    flex: 1,
    gap: 2,
  },
  collectionTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  collectionMeta: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  deleteShelfBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shelfItemsRow: {
    gap: 8,
  },
  shelfAnimeChip: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingLeft: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    maxWidth: 240,
  },
  shelfAnimeLink: {
    minHeight: MIN_TOUCH_TARGET,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    flexShrink: 1,
  },
  shelfAnimeTitle: {
    fontSize: 14,
    fontWeight: '600',
    maxWidth: 136,
  },
  shelfRemoveBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyShelfHint: {
    fontSize: 13,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
  },
  modalSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    maxHeight: '86%',
    paddingHorizontal: 20,
  },
  modalGrabberRow: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 10,
  },
  modalGrabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    opacity: 0.65,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
  },
  modalTitle: {
    fontFamily: FONT_SERIF,
    fontSize: 22,
    fontWeight: '700',
  },
  modalCloseBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalForm: {
    gap: 14,
    paddingBottom: 16,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  fieldInput: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    fontSize: 17,
  },
  fieldTextarea: {
    minHeight: 84,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    textAlignVertical: 'top',
  },
  fieldHelper: {
    fontSize: 12,
  },
  switchRow: {
    minHeight: 56,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  switchTextCol: {
    flex: 1,
    gap: 2,
  },
  switchLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  switchHelper: {
    fontSize: 13,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 8,
  },
  modalCancelBtn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 16,
    fontWeight: '600',
  },
  modalSaveBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSaveText: {
    fontSize: 17,
    fontWeight: '700',
  },
});
