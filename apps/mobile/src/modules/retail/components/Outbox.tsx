import React from 'react';
import { Text, View } from 'react-native';
import { NativeButton, NativeListCard } from '@boilerplate/ui-common/native';
import type { Sale } from '../store/useOutbox';
import { money } from './money';
import { styles } from './styles';

/** Sales kept on the device. A refused one stays until a person retries or discards it. */
export function Outbox({
  sales,
  onRetry,
  onDrop,
}: {
  sales: Sale[];
  onRetry: (id: string) => void;
  onDrop: (id: string) => void;
}) {
  if (!sales.length) return null;
  return (
    <View style={styles.stack}>
      <Text style={styles.note}>{`${sales.length} sale(s) waiting to be sent`}</Text>
      {sales
        .filter((s) => s.problem)
        .map((s) => (
          <NativeListCard key={s.body.idempotencyKey}>
            <Text style={styles.text}>{`${money(s.currency, s.totalMinor)}: ${s.problem}`}</Text>
            <View style={styles.row}>
              <NativeButton label="Retry" size="sm" onPress={() => onRetry(s.body.idempotencyKey)} />
              <NativeButton label="Discard" size="sm" variant="danger" onPress={() => onDrop(s.body.idempotencyKey)} />
            </View>
          </NativeListCard>
        ))}
    </View>
  );
}
