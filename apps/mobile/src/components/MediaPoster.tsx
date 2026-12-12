import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '../theme';

interface MediaPosterProps {
  uri: string | null | undefined;
  title?: string;
  width: number;
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Consistent 2:3 or 16:9 media artwork container with clean solid fallback.
 */
export function MediaPoster({
  uri,
  title,
  width,
  height,
  borderRadius = 10,
  style,
}: MediaPosterProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.frame,
        {
          width,
          height,
          borderRadius,
          backgroundColor: colors.subtle,
          borderColor: colors.hairline,
        },
        style,
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={180}
        />
      ) : (
        <View style={styles.placeholder}>
          <Text
            numberOfLines={2}
            style={[styles.placeholderText, { color: colors.textMuted }]}
          >
            {title ?? 'Kiroku'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  placeholderText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
});
