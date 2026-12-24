import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Analysis, AnalysisError, AnalysisErrorCode, analyzeImage } from '@/lib/api';
import { deleteQuietly } from '@/lib/image';
import { t } from '@/lib/strings';
import { colors, radius, resultColors } from '@/lib/theme';

type State = { kind: 'loading' } | { kind: 'done'; analysis: Analysis } | { kind: 'error'; code: AnalysisErrorCode };

export default function Result() {
  const { uri } = useLocalSearchParams<{ uri: string }>();
  const [state, setState] = useState<State>({ kind: 'loading' });

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    analyzeImage(uri).then(
      (analysis) => !cancelled && setState({ kind: 'done', analysis }),
      (e) => !cancelled && setState({ kind: 'error', code: e instanceof AnalysisError ? e.code : 'unknown' }),
    );
    return () => {
      cancelled = true;
    };
  }, [uri, attempt]);

  function retry() {
    setState({ kind: 'loading' });
    setAttempt((n) => n + 1);
  }

  // The photo stays only while this screen is open, until on-device history exists (#2).
  useEffect(() => () => deleteQuietly(uri), [uri]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Image source={{ uri }} style={styles.photo} accessibilityIgnoresInvertColors />

      {state.kind === 'loading' && (
        <View style={styles.status}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.statusText}>{t.analyzing}</Text>
        </View>
      )}

      {state.kind === 'done' && (
        <View
          accessibilityRole="summary"
          style={[styles.result, { backgroundColor: resultColors[state.analysis.result].bg }]}>
          <Text style={[styles.resultText, { color: resultColors[state.analysis.result].fg }]}>
            {state.analysis.label}
          </Text>
        </View>
      )}

      {state.kind === 'error' && (
        <View style={styles.status}>
          <Text style={[styles.statusText, { color: colors.danger }]}>{t.errors[state.code]}</Text>
          {state.code !== 'invalid_image' && state.code !== 'image_too_large' && (
            <Button title={t.retry} onPress={retry} variant="secondary" />
          )}
        </View>
      )}

      <Text style={styles.disclaimer}>{t.disclaimer}</Text>

      <Button title={t.retake} onPress={() => router.replace('/capture')} />
      <Button title={t.backHome} onPress={() => router.dismissTo('/')} variant="secondary" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  photo: { width: '100%', aspectRatio: 1, borderRadius: radius, backgroundColor: colors.border },
  status: { alignItems: 'center', gap: 12, paddingVertical: 8 },
  statusText: { fontSize: 16, color: colors.ink, textAlign: 'center' },
  result: { borderRadius: radius, padding: 20 },
  resultText: { fontSize: 20, fontWeight: '700', textAlign: 'center', lineHeight: 32 },
  disclaimer: {
    fontSize: 14,
    lineHeight: 23,
    color: colors.ink,
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    textAlign: 'left',
  },
});
