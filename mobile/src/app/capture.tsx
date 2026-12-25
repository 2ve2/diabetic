import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { resultFeedback, tapFeedback } from '@/lib/haptics';
import { checkQuality, cropToSquare, deleteQuietly } from '@/lib/image';
import type { QualityIssue } from '@/lib/quality';
import { t } from '@/lib/strings';
import { colors, radius, resultColors } from '@/lib/theme';

type Problem = QualityIssue | 'photo_failed';

const TOP_BAR = 60;
const BOTTOM_BAR_MIN = 190;
const FRAME_INSET = 24;

export default function Capture() {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [torch, setTorch] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const focused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // A 3:4 viewfinder like the system camera, shrunk if the controls would not fit below it.
  const maxPreviewH = height - insets.top - TOP_BAR - insets.bottom - BOTTOM_BAR_MIN;
  const previewH = Math.min((width * 4) / 3, maxPreviewH);
  const previewW = Math.min(width, (previewH * 3) / 4);
  const side = Math.min(previewW, previewH) - 2 * FRAME_INSET;
  const frame = { x: (previewW - side) / 2, y: (previewH - side) / 2, size: side };

  /** Crop, check quality, then analyse. A bad photo is not uploaded; the user retakes it here. */
  async function processImage(uri: string, w: number, h: number, fromCamera: boolean) {
    const preview = fromCamera ? { view: { width: previewW, height: previewH }, frame } : undefined;
    const square = await cropToSquare(uri, w, h, preview);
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
      await processImage(photo.uri, photo.width, photo.height, true);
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
      await processImage(asset.uri, asset.width, asset.height, false);
    } catch {
      setProblem('photo_failed');
    } finally {
      deleteQuietly(picked); // the picker's copy in the app cache
      setBusy(false);
    }
  }

  if (!permission) return <View style={styles.dark} />;

  if (!permission.granted) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.permission}>
        <Text style={styles.title}>{t.cameraPermissionTitle}</Text>
        <Text style={styles.body}>{t.cameraPermissionBody}</Text>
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
    <View style={styles.dark}>
      <Stack.Screen options={{ headerShown: false }} />
      {focused && <StatusBar style="light" />}

      <View style={[styles.topBar, { paddingTop: insets.top }]}>
        <RoundButton label={t.close} onPress={() => router.back()}>
          <Icon name="close" color="#fff" size={18} />
        </RoundButton>
        <Text style={styles.topTitle} accessibilityRole="header">
          {t.captureTitle}
        </Text>
        <RoundButton label={t.tipsTitle} onPress={() => router.push('/tips')}>
          <Icon name="tips" color="#fff" size={20} />
        </RoundButton>
      </View>

      <View style={[styles.preview, { width: previewW, height: previewH }]}>
        {focused && (
          <CameraView
            ref={camera}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            onCameraReady={() => setReady(true)}
          />
        )}
        <View
          pointerEvents="none"
          style={[styles.guide, { left: frame.x, top: frame.y, width: frame.size, height: frame.size }]}
        />
        <View pointerEvents="none" style={styles.messageWrap}>
          {problem ? <ProblemText problem={problem} /> : <Text style={styles.tip}>{t.captureTip}</Text>}
        </View>
      </View>

      <View style={[styles.controls, { paddingBottom: insets.bottom }]}>
        <Control label={t.library}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.pickFromLibrary}
            disabled={busy}
            onPress={pickPhoto}
            style={({ pressed }) => [styles.side, styles.library, pressed && styles.pressed]}>
            <Icon name="photo" color="#fff" size={26} />
          </Pressable>
        </Control>

        <Control label={t.captureShort}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t.capture}
            accessibilityState={{ disabled: !ready || busy, busy }}
            disabled={!ready || busy}
            onPress={takePhoto}
            style={[styles.shutter, (!ready || busy) && { opacity: 0.6 }]}>
            {({ pressed }) =>
              busy ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <View style={[styles.shutterInner, pressed && { transform: [{ scale: 0.92 }] }]} />
              )
            }
          </Pressable>
        </Control>

        <Control label={torch ? t.flashOnLabel : t.flash}>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={t.flash}
            accessibilityState={{ checked: torch }}
            onPress={() => setTorch((on) => !on)}
            style={({ pressed }) => [styles.side, styles.round, torch && styles.torchOn, pressed && styles.pressed]}>
            <Icon name={torch ? 'flashOn' : 'flashOff'} color="#fff" size={24} />
          </Pressable>
        </Control>
      </View>
    </View>
  );
}

function RoundButton({ label, onPress, children }: { label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.roundButton, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

/** A control with its caption underneath; the caption is for sighted users, the control has its own label. */
function Control({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.control}>
      {children}
      <Text style={styles.controlLabel} importantForAccessibility="no" accessibilityElementsHidden>
        {label}
      </Text>
    </View>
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
  dark: { flex: 1, backgroundColor: '#000' },
  permission: { flexGrow: 1, padding: 20, gap: 16, justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink, textAlign: 'center' },

  topBar: {
    minHeight: TOP_BAR,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    gap: 12,
  },
  topTitle: { color: '#fff', fontSize: 17, fontWeight: '600' },
  roundButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  preview: { alignSelf: 'center', overflow: 'hidden', backgroundColor: '#111' },
  guide: {
    position: 'absolute',
    borderRadius: radius,
    borderWidth: 3,
    borderColor: '#4DB6AC',
    borderStyle: 'dashed',
  },
  messageWrap: { position: 'absolute', top: 12, left: 12, right: 12, alignItems: 'center' },
  tip: {
    color: '#fff',
    fontSize: 15,
    lineHeight: 24,
    textAlign: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 14,
    borderCurve: 'continuous',
    overflow: 'hidden',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  issue: {
    fontSize: 16,
    lineHeight: 26,
    fontWeight: '600',
    textAlign: 'center',
    color: resultColors.inconclusive.fg,
    backgroundColor: resultColors.inconclusive.bg,
    borderRadius: radius,
    borderCurve: 'continuous',
    overflow: 'hidden',
    padding: 12,
  },

  controls: {
    flex: 1,
    minHeight: BOTTOM_BAR_MIN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 16,
  },
  control: { alignItems: 'center', gap: 8, minWidth: 80 },
  controlLabel: { color: '#fff', fontSize: 13 },
  side: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  library: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.7)',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  round: { borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.16)' },
  torchOn: { backgroundColor: colors.primary },
  pressed: { opacity: 0.7 },
  shutter: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff' },
});
