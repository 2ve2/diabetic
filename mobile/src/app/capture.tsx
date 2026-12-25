import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { Button } from '@/components/Button';
import { checkQuality, cropToSquare, deleteQuietly } from '@/lib/image';
import type { QualityIssue } from '@/lib/quality';
import { t } from '@/lib/strings';
import { colors, radius, resultColors } from '@/lib/theme';

export default function Capture() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState<QualityIssue | null>(null);
  const focused = useIsFocused();
  const { width } = useWindowDimensions();
  const size = Math.min(width - 40, 480);

  if (!permission) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>{t.cameraPermissionTitle}</Text>
        <Text style={styles.hint}>{t.cameraPermissionBody}</Text>
        {permission.canAskAgain ? (
          <Button title={t.grantPermission} onPress={requestPermission} />
        ) : (
          <Button title={t.openSettings} onPress={() => Linking.openSettings()} />
        )}
      </View>
    );
  }

  async function takePhoto() {
    if (!camera.current || busy) return;
    setBusy(true);
    setIssue(null);
    let original: string | undefined;
    try {
      const photo = await camera.current.takePictureAsync({ quality: 1, shutterSound: false });
      original = photo.uri;
      const square = await cropToSquare(photo.uri, photo.width, photo.height);
      const problem = await checkQuality(square);
      if (problem) {
        // A bad photo is not uploaded; the user retakes it here.
        deleteQuietly(square);
        setIssue(problem);
        return;
      }
      router.replace({ pathname: '/result', params: { uri: square } });
    } finally {
      deleteQuietly(original);
      setBusy(false);
    }
  }

  return (
    <View style={styles.container}>
      {issue ? (
        // Replaces the hint, so the frame keeps its place on small screens.
        <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.issue}>
          {t.quality[issue]}
        </Text>
      ) : (
        <Text style={styles.hint}>{t.captureHint}</Text>
      )}

      <View style={[styles.frame, { width: size, height: size }]}>
        {focused && (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            onCameraReady={() => setReady(true)}
          />
        )}
        <View pointerEvents="none" style={styles.guide} />
      </View>

      <Button title={busy ? t.capturing : t.capture} onPress={takePhoto} disabled={!ready} loading={busy} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20, gap: 20, alignItems: 'stretch' },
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
    padding: 14,
  },
  frame: {
    alignSelf: 'center',
    borderRadius: radius,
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
});
