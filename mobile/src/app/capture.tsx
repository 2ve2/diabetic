import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { resultFeedback, tapFeedback } from '@/lib/haptics';
import { checkQuality, cropToSquare, deleteQuietly } from '@/lib/image';
import type { QualityIssue } from '@/lib/quality';
import { t } from '@/lib/strings';
import { colors, radius, resultColors } from '@/lib/theme';

type Problem = QualityIssue | 'photo_failed';

export default function Capture() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const size = Math.min(width - 40, 480);

  /** Crop, check quality, then analyse. A bad photo is not uploaded; the user retakes it here. */
  async function processImage(uri: string, w: number, h: number) {
    const square = await cropToSquare(uri, w, h);
    const issue = await checkQuality(square);
    if (issue) {
      deleteQuietly(square);
      resultFeedback();
      setProblem(issue);
      return;
    }
    router.replace({ pathname: '/result', params: { uri: square } });
  }

  async function takePhoto() {
    if (!camera.current || busy) return;
    setBusy(true);
    setProblem(null);
    let original: string | undefined;
    try {
      const photo = await camera.current.takePictureAsync({ quality: 1, shutterSound: false });
      original = photo.uri;
      tapFeedback();
      await processImage(photo.uri, photo.width, photo.height);
    } catch {
      setProblem('photo_failed');
    } finally {
      deleteQuietly(original);
      setBusy(false);
    }
  }

  async function pickPhoto() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    let picked: string | undefined;
    try {
      // The system photo picker needs no library permission; the square crop lets the user frame the area.
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: 'images',
        allowsEditing: true,
        aspect: [1, 1],
        quality: 1,
      });
      const asset = res.canceled ? undefined : res.assets[0];
      if (!asset) return;
      picked = asset.uri;
      tapFeedback();
      await processImage(asset.uri, asset.width, asset.height);
    } catch {
      setProblem('photo_failed');
    } finally {
      deleteQuietly(picked); // the picker's copy in the app cache
      setBusy(false);
    }
  }

  const tipsButton = (
    <Stack.Screen
      options={{
        headerRight: () => (
          <Pressable accessibilityRole="button" accessibilityLabel={t.tipsTitle} hitSlop={10} onPress={() => router.push('/tips')}>
            <Icon name="tips" color={colors.primary} size={22} />
          </Pressable>
        ),
      }}
    />
  );

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[styles.container, styles.center]}>
        {tipsButton}
        <Text style={styles.title}>{t.cameraPermissionTitle}</Text>
        <Text style={styles.hint}>{t.cameraPermissionBody}</Text>
        {permission.canAskAgain ? (
          <Button title={t.grantPermission} icon="camera" onPress={requestPermission} />
        ) : (
          <Button title={t.openSettings} onPress={() => Linking.openSettings()} />
        )}
        <Button title={t.pickFromLibrary} icon="photo" onPress={pickPhoto} loading={busy} variant="secondary" />
        {problem && <ProblemText problem={problem} />}
      </ScrollView>
    );
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      {tipsButton}
      {problem ? (
        // Replaces the hint, so the frame keeps its place on small screens.
        <ProblemText problem={problem} />
      ) : (
        <Text style={styles.hint}>{t.captureHint}</Text>
      )}

      <View style={[styles.frame, { width: size, height: size }]}>
        {focused && (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            onCameraReady={() => setReady(true)}
          />
        )}
        <View pointerEvents="none" style={styles.guide} />
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: torch }}
          accessibilityLabel={torch ? t.flashTurnOff : t.flashTurnOn}
          onPress={() => setTorch((on) => !on)}
          style={[styles.flash, torch && styles.flashOn]}>
          <Icon name={torch ? 'flashOn' : 'flashOff'} color="#fff" size={18} />
          <Text style={styles.flashText}>{t.flash}</Text>
        </Pressable>
      </View>

      <Button
        title={busy ? t.capturing : t.capture}
        icon="camera"
        onPress={takePhoto}
        disabled={!ready}
        loading={busy}
      />
      <Button title={t.pickFromLibrary} icon="photo" onPress={pickPhoto} disabled={busy} variant="secondary" />
    </ScrollView>
  );
}

function ProblemText({ problem }: { problem: Problem }) {
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.issue}>
      {problem === 'photo_failed' ? t.photoFailed : t.quality[problem]}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 20, gap: 16, alignItems: 'stretch' },
  center: { justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  hint: { fontSize: 16, lineHeight: 26, color: colors.ink, textAlign: 'center' },
  issue: {
    fontSize: 16,
    lineHeight: 26,
    fontWeight: '600',
    textAlign: 'center',
    color: resultColors.inconclusive.fg,
    backgroundColor: resultColors.inconclusive.bg,
    borderRadius: radius,
    borderCurve: 'continuous',
    padding: 14,
  },
  frame: {
    alignSelf: 'center',
    borderRadius: radius,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  guide: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: radius,
    borderWidth: 3,
    borderColor: colors.primary,
    borderStyle: 'dashed',
  },
  flash: {
    position: 'absolute',
    top: 12,
    left: 12,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  flashOn: { backgroundColor: colors.primary },
  flashText: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
