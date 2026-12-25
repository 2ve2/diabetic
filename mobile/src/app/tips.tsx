import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';
import { markTipsSeen } from '@/lib/tips';

/** Photo tips. Opened before the first check (`?next=capture`) and from the home and capture screens. */
export default function Tips() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const toCapture = next === 'capture';

  useEffect(markTipsSeen, []);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.container}>
      <Text style={styles.intro}>{t.tipsIntro}</Text>

      {t.tips.map((tip) => (
        <View key={tip.title} style={styles.tip}>
          <View style={styles.iconWrap}>
            <Icon name={tip.icon} color={colors.primary} size={24} />
          </View>
          <View style={styles.tipText}>
            <Text style={styles.tipTitle}>{tip.title}</Text>
            <Text style={styles.tipBody}>{tip.body}</Text>
          </View>
        </View>
      ))}

      {toCapture ? (
        <Button title={t.tipsStart} icon="camera" onPress={() => router.replace('/capture')} />
      ) : (
        <Button title={t.tipsDone} onPress={() => router.back()} variant="secondary" />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, gap: 12 },
  intro: { fontSize: 16, lineHeight: 26, color: colors.ink, textAlign: 'left', paddingBottom: 4 },
  tip: {
    flexDirection: 'row',
    gap: 14,
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipText: { flex: 1, gap: 4 },
  tipTitle: { fontSize: 16, fontWeight: '700', color: colors.ink, textAlign: 'left' },
  tipBody: { fontSize: 15, lineHeight: 24, color: colors.ink, textAlign: 'left' },
});
