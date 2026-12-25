import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { ResultBadge } from '@/components/ResultBadge';
import { SaveCheck } from '@/components/SaveCheck';
import { Analysis, AnalysisError, AnalysisErrorCode, analyzeImage } from '@/lib/api';
import { resultFeedback } from '@/lib/haptics';
import { deleteQuietly } from '@/lib/image';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';

type State = { kind: 'loading' } | { kind: 'done'; analysis: Analysis } | { kind: 'error'; code: AnalysisErrorCode };

export default function Result() {
  const { uri } = useLocalSearchParams<{ uri: string }>();
  const [state, setState] = useState<State>({ kind: 'loading' });

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    analyzeImage(uri).then(
      (analysis) => {
        if (cancelled) return;
        resultFeedback();
        setState({ kind: 'done', analysis });
      },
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

  // The temporary photo is removed when leaving; a saved check keeps its own copy.
  useEffect(() => () => deleteQuietly(uri), [uri]);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      {state.kind === 'loading' && (
        <View style={styles.status}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.statusText}>{t.analyzing}</Text>
        </View>
      )}

      {state.kind === 'done' && <ResultBadge result={state.analysis.result} label={state.analysis.label} />}
      {state.kind === 'done' && state.analysis.result === 'unsupported' && (
        <Text style={styles.hint}>{t.unsupportedHint}</Text>
      )}
      {state.kind === 'done' && state.analysis.result === 'inconclusive' && (
        <Text style={styles.hint}>{t.inconclusiveHint}</Text>
      )}

      {state.kind === 'error' && (
        <View style={styles.status}>
          <Text selectable style={[styles.statusText, { color: colors.danger }]}>
            {t.errors[state.code]}
          </Text>
          {state.code !== 'invalid_image' && state.code !== 'image_too_large' && (
            <Button title={t.retry} onPress={retry} variant="secondary" />
          )}
        </View>
      )}

      <Image source={{ uri }} style={styles.photo} accessibilityIgnoresInvertColors />

      <Text style={styles.disclaimer}>{t.disclaimer}</Text>

      {state.kind === 'done' && state.analysis.result !== 'unsupported' && (
        <SaveCheck tempUri={uri} analysis={state.analysis} />
      )}

      <Button title={t.retake} icon="retake" onPress={() => router.replace('/capture')} />
      <Button title={t.backHome} icon="home" onPress={() => router.dismissTo('/')} variant="secondary" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 16 },
  // A smaller photo keeps the result and the actions on screen without scrolling far.
  photo: {
    width: '72%',
    alignSelf: 'center',
    aspectRatio: 1,
    borderRadius: radius,
    borderCurve: 'continuous',
    backgroundColor: colors.border,
  },
  status: { alignItems: 'center', gap: 12, paddingVertical: 8 },
  statusText: { fontSize: 16, color: colors.ink, textAlign: 'center' },
  hint: { fontSize: 16, lineHeight: 26, color: colors.ink, textAlign: 'center' },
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
