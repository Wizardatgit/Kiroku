import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ENTRY_STATUSES, type EntryStatus, type MediaItem, type TrackerEntry } from '@kiroku/shared';
import { FONT_SERIF, MIN_TOUCH_TARGET, useTheme } from '../theme';
import { MediaPoster } from './MediaPoster';

interface QuickTrackSheetProps {
  visible: boolean;
  media: MediaItem | null;
  entry: TrackerEntry | undefined;
  onClose: () => void;
  onSave: (payload: {
    media: MediaItem;
    status: EntryStatus;
    progress: number;
    score: number | null;
    isFavorite: boolean;
    notes: string | null;
  }) => Promise<unknown>;
  onRemove?: (entryId: string) => Promise<void>;
}

const SCORE_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function QuickTrackSheet({
  visible,
  media,
  entry,
  onClose,
  onSave,
  onRemove,
}: QuickTrackSheetProps) {
  const { isDark, colors, statusMeta, reduceMotion, useGlass } = useTheme();
  const insets = useSafeAreaInsets();

  const [status, setStatus] = useState<EntryStatus>('watching');
  const [progress, setProgress] = useState<number>(0);
  const [score, setScore] = useState<number | null>(null);
  const [isFavorite, setIsFavorite] = useState<boolean>(false);
  const [notes, setNotes] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    if (!visible || !media) return;
    setStatus(entry?.status ?? 'watching');
    setProgress(entry?.progress ?? 0);
    setScore(entry?.score ?? null);
    setIsFavorite(entry?.isFavorite ?? false);
    setNotes(entry?.notes ?? '');
    setSaving(false);
  }, [visible, media, entry]);

  if (!media) return null;

  const totalUnits = media.totalUnits ?? null;

  const stepProgress = (delta: number) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setProgress((prev) => {
      let next = Math.max(0, prev + delta);
      if (totalUnits != null && totalUnits > 0) {
        next = Math.min(totalUnits, next);
      }
      if (totalUnits != null && totalUnits > 0 && next >= totalUnits) {
        setStatus('completed');
      } else if (status === 'completed' && delta < 0 && totalUnits != null && next < totalUnits) {
        setStatus('watching');
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await onSave({
        media,
        status,
        progress,
        score,
        isFavorite,
        notes: notes.trim() ? notes.trim() : null,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!entry || !onRemove || saving) return;
    setSaving(true);
    try {
      await onRemove(entry.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const sheetBody = (
    <View style={[styles.sheetInner, { paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={styles.grabberRow}>
        <View style={[styles.grabber, { backgroundColor: colors.textMuted }]} />
      </View>

      <View style={styles.headerRow}>
        <MediaPoster uri={media.posterUrl} title={media.title} width={48} height={72} borderRadius={8} />
        <View style={styles.headerText}>
          <Text numberOfLines={2} style={[styles.title, { color: colors.textPrimary }]}>
            {media.title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            {media.releaseYear ? `${media.releaseYear} · ` : ''}
            {totalUnits ? `${totalUnits} ep` : 'Ongoing'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isFavorite ? 'Remove favorite' : 'Mark favorite'}
          onPress={() => {
            void Haptics.selectionAsync();
            setIsFavorite((v) => !v);
          }}
          style={[
            styles.iconButton,
            {
              backgroundColor: colors.subtle,
              borderColor: isFavorite ? colors.danger : colors.hairline,
            },
          ]}
        >
          <Ionicons
            name={isFavorite ? 'heart' : 'heart-outline'}
            size={20}
            color={isFavorite ? colors.danger : colors.textSecondary}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close quick track"
          onPress={onClose}
          style={[styles.iconButton, { backgroundColor: colors.subtle, borderColor: colors.hairline }]}
        >
          <Ionicons name="close" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Status</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
          {ENTRY_STATUSES.map((itemStatus) => {
            const meta = statusMeta[itemStatus];
            const selected = status === itemStatus;
            return (
              <Pressable
                key={itemStatus}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setStatus(itemStatus);
                  if (itemStatus === 'completed' && totalUnits != null && totalUnits > 0) {
                    setProgress(totalUnits);
                  }
                }}
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: selected ? colors.accent : colors.subtle,
                    borderColor: selected ? colors.accent : colors.hairline,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.statusGlyph,
                    { color: selected ? colors.accentTextOnFill : meta.color },
                  ]}
                >
                  {meta.glyph}
                </Text>
                <Text
                  style={[
                    styles.statusLabel,
                    { color: selected ? colors.accentTextOnFill : colors.textPrimary },
                  ]}
                >
                  {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.stepperSection}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Progress</Text>
          <View
            style={[
              styles.stepperBox,
              { backgroundColor: colors.subtle, borderColor: colors.hairline },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Decrease episode progress"
              onPress={() => stepProgress(-1)}
              style={[styles.stepperBtn, { backgroundColor: colors.surface, borderColor: colors.hairline }]}
            >
              <Ionicons name="remove" size={20} color={colors.textPrimary} />
            </Pressable>

            <View style={styles.progressReadout}>
              <Text style={[styles.progressNumber, { color: colors.textPrimary }]}>
                {progress}
                {totalUnits ? ` / ${totalUnits}` : ''}
              </Text>
              <Text style={[styles.progressUnit, { color: colors.textSecondary }]}>
                episodes
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Increase episode progress"
              onPress={() => stepProgress(1)}
              style={[styles.stepperBtn, { backgroundColor: colors.accent, borderColor: colors.accent }]}
            >
              <Ionicons name="add" size={20} color={colors.accentTextOnFill} />
            </Pressable>
          </View>
        </View>

        <View style={styles.scoreSection}>
          <View style={styles.scoreHeader}>
            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Score (0–10)</Text>
            <Text style={[styles.scoreValueText, { color: colors.accentSoft }]}>
              {score == null ? 'Unrated' : `${score} / 10`}
            </Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear score"
              onPress={() => {
                void Haptics.selectionAsync();
                setScore(null);
              }}
              style={[
                styles.scoreChip,
                {
                  backgroundColor: score == null ? colors.accent : colors.subtle,
                  borderColor: score == null ? colors.accent : colors.hairline,
                },
              ]}
            >
              <Text
                style={[
                  styles.scoreChipText,
                  { color: score == null ? colors.accentTextOnFill : colors.textPrimary },
                ]}
              >
                —
              </Text>
            </Pressable>
            {SCORE_OPTIONS.map((val) => {
              const selected = score === val;
              return (
                <Pressable
                  key={val}
                  accessibilityRole="button"
                  accessibilityLabel={`Score ${val}`}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setScore(val);
                  }}
                  style={[
                    styles.scoreChip,
                    {
                      backgroundColor: selected ? colors.accent : colors.subtle,
                      borderColor: selected ? colors.accent : colors.hairline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.scoreChipText,
                      { color: selected ? colors.accentTextOnFill : colors.textPrimary },
                    ]}
                  >
                    {val}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        <View style={styles.notesSection}>
          <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>Notes</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Episode thoughts or rewatch reminder..."
            placeholderTextColor={colors.textMuted}
            multiline
            style={[
              styles.notesInput,
              {
                color: colors.textPrimary,
                backgroundColor: colors.subtle,
                borderColor: colors.hairline,
              },
            ]}
          />
        </View>
      </ScrollView>

      <View style={styles.footerActions}>
        {entry && onRemove ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove from library"
            onPress={handleDelete}
            style={[
              styles.deleteButton,
              { backgroundColor: colors.subtle, borderColor: colors.hairline },
            ]}
          >
            <Ionicons name="trash-outline" size={20} color={colors.danger} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save tracking entry"
          onPress={handleSave}
          disabled={saving}
          style={[
            styles.saveButton,
            { backgroundColor: colors.accent, opacity: saving ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.saveButtonText, { color: colors.accentTextOnFill }]}>
            {saving ? 'Saving...' : 'Save'}
          </Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheetContainer,
            {
              borderColor: colors.hairline,
              backgroundColor: useGlass ? 'transparent' : colors.surface,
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
          {sheetBody}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.52)',
  },
  sheetContainer: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    maxHeight: '82%',
  },
  sheetInner: {
    paddingHorizontal: 20,
  },
  grabberRow: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 10,
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    opacity: 0.65,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 14,
  },
  headerText: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: FONT_SERIF,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  iconButton: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    gap: 16,
    paddingBottom: 16,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statusPill: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusGlyph: {
    fontSize: 13,
    fontWeight: '700',
  },
  statusLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  stepperSection: {},
  stepperBox: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressReadout: {
    alignItems: 'center',
  },
  progressNumber: {
    fontSize: 22,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressUnit: {
    fontSize: 12,
  },
  scoreSection: {},
  scoreHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scoreValueText: {
    fontSize: 14,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginBottom: 8,
  },
  scoreChip: {
    minWidth: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreChipText: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  notesSection: {},
  notesInput: {
    minHeight: 76,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 17,
    textAlignVertical: 'top',
  },
  footerActions: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 8,
  },
  deleteButton: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButton: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonText: {
    fontSize: 17,
    fontWeight: '700',
  },
});
