import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import { initHistory } from '@/lib/history';
import { t } from '@/lib/strings';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="diabstep.db" onInit={initHistory}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerTitleAlign: 'center',
          headerTintColor: colors.ink,
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background },
        }}>
        <Stack.Screen name="index" options={{ title: t.appName }} />
        {/* Hidden here, not from inside the screen, so the default header never flashes before the camera. */}
        <Stack.Screen name="capture" options={{ title: t.captureTitle, headerShown: false }} />
        <Stack.Screen name="result" options={{ title: t.resultTitle, headerBackVisible: false, gestureEnabled: false }} />
        <Stack.Screen name="history" options={{ title: t.history }} />
        <Stack.Screen name="check/[id]" options={{ title: t.checkTitle }} />
        <Stack.Screen name="compare" options={{ title: t.compareTitle }} />
        <Stack.Screen name="tips" options={{ title: t.tipsTitle }} />
      </Stack>
    </SQLiteProvider>
  );
}
