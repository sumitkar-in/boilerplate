import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { NativeButton, NativeEmptyText } from '@boilerplate/ui-common/native';
import { formatMoney } from '@boilerplate/contracts';
import { useLoad } from '../../../core/useLoad';
import { myPayslips, openPayslip } from '../api';

export function PayslipsScreen() {
  const { data, error, run } = useLoad(myPayslips);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {data?.length === 0 && <NativeEmptyText message="No payslips yet" />}
      {data?.map(row => (
        <View key={row.runId} style={styles.row}>
          <Text>
            {row.month}: {formatMoney(row.netMinor, row.currency)}
          </Text>
          <NativeButton label="Open PDF" size="sm" onPress={() => void run(() => openPayslip(row))} />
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
