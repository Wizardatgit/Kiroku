import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Platform, useColorScheme } from 'react-native';
import type { EntryStatus } from '@kiroku/shared';

export const MIN_TOUCH_TARGET = 44;
export const FONT_SERIF = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'serif',
});

export interface ThemeColors {
  canvas: string;
  surface: string;
  subtle: string;
  hairline: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentSoft: string;
  accentTextOnFill: string;
  glassFallback: string;
  glassOverlay: string;
  heroScrim: string;
  danger: string;
  heatmap: readonly [string, string, string, string, string];
}

export const DARK_PALETTE: ThemeColors = {
  canvas: '#0A0B0E',
  surface: '#12141A',
  subtle: '#1A1D26',
  hairline: '#262A36',
  textPrimary: '#F3F4F6',
  textSecondary: '#9BA1B0',
  textMuted: '#7E8596',
  accent: '#3B6EF5',
  accentSoft: '#7AA2FF',
  accentTextOnFill: '#FFFFFF',
  glassFallback: '#12141A',
  glassOverlay: 'rgba(18, 20, 26, 0.72)',
  heroScrim: 'rgba(10, 11, 14, 0.76)',
  danger: '#F87171',
  heatmap: ['#1A1D26', '#1E3A8A', '#2563EB', '#3B6EF5', '#7AA2FF'] as const,
};

export const LIGHT_PALETTE: ThemeColors = {
  canvas: '#F7F7F5',
  surface: '#FFFFFF',
  subtle: '#ECECE8',
  hairline: '#DFDFDA',
  textPrimary: '#111318',
  textSecondary: '#525866',
  textMuted: '#656C7A',
  accent: '#2454D8',
  accentSoft: '#2454D8',
  accentTextOnFill: '#FFFFFF',
  glassFallback: '#FFFFFF',
  glassOverlay: 'rgba(255, 255, 255, 0.78)',
  heroScrim: 'rgba(17, 19, 24, 0.72)',
  danger: '#DC2626',
  heatmap: ['#ECECE8', '#DBEAFE', '#93C5FD', '#3B82F6', '#2454D8'] as const,
};

export interface StatusMetaItem {
  label: string;
  glyph: string;
  icon: 'play' | 'checkmark' | 'time-outline' | 'pause' | 'close';
  color: string;
}

const STATUS_DEFS: Record<
  EntryStatus,
  {
    label: string;
    glyph: string;
    icon: StatusMetaItem['icon'];
    darkColor: string;
    lightColor: string;
  }
> = {
  watching: {
    label: 'Watching',
    glyph: '▶',
    icon: 'play',
    darkColor: '#34D399',
    lightColor: '#047857',
  },
  completed: {
    label: 'Completed',
    glyph: '✓',
    icon: 'checkmark',
    darkColor: '#60A5FA',
    lightColor: '#1D4ED8',
  },
  plan: {
    label: 'Plan',
    glyph: '◷',
    icon: 'time-outline',
    darkColor: '#A78BFA',
    lightColor: '#6D28D9',
  },
  paused: {
    label: 'Paused',
    glyph: '❚❚',
    icon: 'pause',
    darkColor: '#FBBF24',
    lightColor: '#B45309',
  },
  dropped: {
    label: 'Dropped',
    glyph: '✕',
    icon: 'close',
    darkColor: '#F87171',
    lightColor: '#B91C1C',
  },
};

export interface AccessibilityPrefs {
  reduceTransparency: boolean;
  reduceMotion: boolean;
}

/**
 * Subscribes to system Reduce Transparency and Reduce Motion preferences.
 */
export function useAccessibilityPrefs(): AccessibilityPrefs {
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceTransparencyEnabled()
      .then((val) => {
        if (active) setReduceTransparency(Boolean(val));
      })
      .catch(() => {});

    AccessibilityInfo.isReduceMotionEnabled()
      .then((val) => {
        if (active) setReduceMotion(Boolean(val));
      })
      .catch(() => {});

    const transparencySub = AccessibilityInfo.addEventListener(
      'reduceTransparencyChanged',
      (val) => setReduceTransparency(Boolean(val)),
    );
    const motionSub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (val) => setReduceMotion(Boolean(val)),
    );

    return () => {
      active = false;
      transparencySub.remove();
      motionSub.remove();
    };
  }, []);

  return { reduceTransparency, reduceMotion };
}

export interface KirokuTheme {
  isDark: boolean;
  colors: ThemeColors;
  statusMeta: Record<EntryStatus, StatusMetaItem>;
  reduceTransparency: boolean;
  reduceMotion: boolean;
  useGlass: boolean;
}

/**
 * Adaptive Light/Dark theme derived strictly from system color scheme & accessibility settings.
 */
export function useTheme(): KirokuTheme {
  const scheme = useColorScheme();
  const isDark = scheme !== 'light';
  const { reduceTransparency, reduceMotion } = useAccessibilityPrefs();

  return useMemo(() => {
    const colors = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const statusMeta = (Object.keys(STATUS_DEFS) as EntryStatus[]).reduce(
      (acc, key) => {
        const def = STATUS_DEFS[key];
        acc[key] = {
          label: def.label,
          glyph: def.glyph,
          icon: def.icon,
          color: isDark ? def.darkColor : def.lightColor,
        };
        return acc;
      },
      {} as Record<EntryStatus, StatusMetaItem>,
    );

    return {
      isDark,
      colors,
      statusMeta,
      reduceTransparency,
      reduceMotion,
      useGlass: Platform.OS === 'ios' && !reduceTransparency,
    };
  }, [isDark, reduceTransparency, reduceMotion]);
}
