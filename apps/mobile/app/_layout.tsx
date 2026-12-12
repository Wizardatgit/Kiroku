import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QuickTrackSheet } from '../src/components/QuickTrackSheet';
import { KirokuProvider, useKiroku } from '../src/store';
import { useTheme } from '../src/theme';

function RootNavigator() {
  const { colors, reduceMotion } = useTheme();
  const {
    quickTrackMedia,
    closeQuickTrack,
    entryByMediaId,
    saveEntry,
    removeEntry,
  } = useKiroku();

  const activeEntry = quickTrackMedia ? entryByMediaId.get(quickTrackMedia.id) : undefined;

  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
          animation: reduceMotion ? 'none' : 'default',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="title/[source]/[id]" options={{ headerShown: false }} />
      </Stack>
      <QuickTrackSheet
        visible={quickTrackMedia !== null}
        media={quickTrackMedia}
        entry={activeEntry}
        onClose={closeQuickTrack}
        onSave={saveEntry}
        onRemove={removeEntry}
      />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <KirokuProvider>
        <RootNavigator />
      </KirokuProvider>
    </SafeAreaProvider>
  );
}
