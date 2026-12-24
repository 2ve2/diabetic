import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { t } from '@/lib/strings';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  return (
    <>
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
        <Stack.Screen name="capture" options={{ title: t.captureTitle }} />
        <Stack.Screen name="result" options={{ title: t.resultTitle, headerBackVisible: false, gestureEnabled: false }} />
      </Stack>
    </>
  );
}
