import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  NativeButton,
  NativeErrorText,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { unitHistory, type Movement, type Unit } from '../api';

export function UnitCard({ unit }: { unit: Unit }) {
  const [moves, setMoves] = useState<Movement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = async () => {
    try {
      setMoves(await unitHistory(unit.lotId));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not load history');
    }
  };
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{unit.item}</Text>
      <Text style={styles.text}>{[unit.lotNo, unit.imei2].filter(Boolean).join(' / ')}</Text>
      <Text style={styles.muted}>
        {unit.stock.length === 0
          ? 'Not in stock in your branches'
          : unit.stock.map((s) => `${s.warehouse}: ${s.quantity}`).join(', ')}
      </Text>
      {error && <NativeErrorText message={error} />}
      {moves === null ? (
        <NativeButton label="History" onPress={() => void load()} />
      ) : (
        moves.map((m, i) => (
          <Text key={`${m.documentId}-${i}`} style={styles.muted}>
            {m.date} · {m.narration ?? m.number} · {m.warehouse} · {m.quantity}
          </Text>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: nativeSpacing.xs },
  title: { color: nativeColors.textLight, fontWeight: '600' },
  text: { color: nativeColors.textLight },
  muted: { color: nativeColors.textMuted },
});
