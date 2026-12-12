import type { ComponentProps } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { Tabs } from 'expo-router';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH_TARGET, useTheme } from '../../src/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

interface TabConfig {
  label: string;
  activeIcon: IoniconName;
  inactiveIcon: IoniconName;
}

const TAB_CONFIG: Record<string, TabConfig> = {
  index: { label: 'Discover', activeIcon: 'sparkles', inactiveIcon: 'sparkles-outline' },
  library: { label: 'Library', activeIcon: 'albums', inactiveIcon: 'albums-outline' },
  schedule: { label: 'Schedule', activeIcon: 'calendar', inactiveIcon: 'calendar-outline' },
  profile: { label: 'Profile', activeIcon: 'person', inactiveIcon: 'person-outline' },
  search: { label: 'Search', activeIcon: 'search', inactiveIcon: 'search-outline' },
};

function FloatingLiquidGlassTabBar({ state, navigation }: BottomTabBarProps) {
  const { isDark, colors, useGlass } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomOffset = Math.max(insets.bottom, 12);

  return (
    <View
      pointerEvents="box-none"
      style={[styles.barWrapper, { bottom: bottomOffset }]}
    >
      <View
        style={[
          styles.capsule,
          {
            borderColor: colors.hairline,
            backgroundColor: useGlass ? 'transparent' : colors.glassFallback,
          },
        ]}
      >
        {useGlass ? (
          <BlurView
            intensity={isDark ? 68 : 82}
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
        <View style={styles.tabRow}>
          {state.routes.map((route, index) => {
            const focused = state.index === index;
            const cfg = TAB_CONFIG[route.name] ?? {
              label: route.name,
              activeIcon: 'ellipse',
              inactiveIcon: 'ellipse-outline',
            };

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                void Haptics.selectionAsync();
                navigation.navigate(route.name);
              }
            };

            const tintColor = focused ? colors.accentSoft : colors.textSecondary;

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={cfg.label}
                onPress={onPress}
                style={[
                  styles.tabButton,
                  focused
                    ? {
                        backgroundColor: isDark
                          ? 'rgba(59, 110, 245, 0.16)'
                          : 'rgba(36, 84, 216, 0.10)',
                      }
                    : null,
                ]}
              >
                <Ionicons
                  name={focused ? cfg.activeIcon : cfg.inactiveIcon}
                  size={20}
                  color={tintColor}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    { color: tintColor, fontWeight: focused ? '700' : '500' },
                  ]}
                >
                  {cfg.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <FloatingLiquidGlassTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" options={{ title: 'Discover' }} />
      <Tabs.Screen name="library" options={{ title: 'Library' }} />
      <Tabs.Screen name="schedule" options={{ title: 'Schedule' }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      <Tabs.Screen name="search" options={{ title: 'Search' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barWrapper: {
    position: 'absolute',
    left: 14,
    right: 14,
    alignItems: 'center',
  },
  capsule: {
    width: '100%',
    borderRadius: 30,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOpacity: 0.24,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      },
      android: {
        elevation: 10,
      },
    }),
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 5,
  },
  tabButton: {
    flex: 1,
    minWidth: MIN_TOUCH_TARGET,
    minHeight: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
});
