import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import type { Analysis } from '@/lib/api';
import { FootSide, saveCheck } from '@/lib/history';
import { t } from '@/lib/strings';
import { colors, radius } from '@/lib/theme';

type Props = { tempUri: string; analysis: Analysis };

// Optional; nothing is selected until the user picks a foot. Right comes first (on the right, RTL).
const SIDES: FootSide[] = ['right', 'left'];

export function SaveCheck({ tempUri, analysis }: Props) {
  const db = useSQLiteContext();
  const [side, setSide] = useState<FootSide | null>(null);
  const [note, setNote] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');

  async function save() {
    setStatus('saving');
    try {
      await saveCheck(db, { tempUri, analysis, side, note });
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  }

  if (status === 'saved') {
    return <Text style={[styles.info, { color: colors.primaryDark }]}>{t.saved}</Text>;
  }

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{t.footSide}</Text>
      <SegmentedControl
        values={SIDES.map((s) => t[s])}
        selectedIndex={side ? SIDES.indexOf(side) : -1}
        onChange={(e) => setSide(SIDES[e.nativeEvent.selectedSegmentIndex] ?? null)}
        accessibilityLabel={t.footSide}
        style={styles.segmented}
      />
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t.notePlaceholder}
        placeholderTextColor={colors.muted}
        style={styles.input}
        maxLength={120}
        multiline
      />
      <Button title={t.saveCheck} onPress={save} loading={status === 'saving'} variant="secondary" />
      {status === 'failed' && <Text style={[styles.info, { color: colors.danger }]}>{t.saveFailed}</Text>}
      <Text style={styles.info}>{t.savedOnPhoneOnly}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 10,
  },
  label: { fontSize: 15, fontWeight: '600', color: colors.ink, textAlign: 'left' },
  segmented: { minHeight: 32 },
  input: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    fontSize: 15,
    color: colors.ink,
    textAlign: 'right',
  },
  info: { fontSize: 13, color: colors.muted, textAlign: 'center' },
});
