import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeButton } from '@boilerplate/ui-common/native';
import { toDays } from '../api';
import { ApplyForm } from './ApplyForm';
import { useLeave } from './useLeave';

/** A person's own leave: balances, apply, and withdraw. */
export function LeaveScreen() {
  const { types, balances, requests, error, apply, cancel } = useLeave();
  const nameOf = (id: string) => types.find(type => type.id === id)?.name ?? '';

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {balances.map(b => (
        <Text key={b.leaveTypeId}>
          {b.name}: {toDays(b.available)} days
        </Text>
      ))}
      <ApplyForm types={types} onSubmit={apply} />
      {requests.map(r => (
        <View key={r.id} style={styles.row}>
          <Text>
            {nameOf(r.leaveTypeId)} {r.fromDate} to {r.toDate} ({toDays(r.units)}) {r.status}
          </Text>
          {r.status === 'pending' && (
            <NativeButton label="Withdraw" onPress={() => void cancel(r.id)} />
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  row: { gap: 4 },
  error: { color: '#b00020' },
});
