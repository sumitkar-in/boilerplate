import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { NativeButton, NativeErrorText, NativeListCard, NativeLoadingView } from '@boilerplate/ui-common/native';
import { dayReport, recentBills, type Bill, type Day } from '../api';
import { money } from '../components/money';
import { styles } from '../components/styles';
import { today } from '../store/useCart';

/** Today's takings and the latest bills, read from the server. */
export function BillsScreen() {
  const [day, setDay] = useState<Day | null>(null);
  const [bills, setBills] = useState<Bill[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    recentBills().then(setBills, (e: unknown) => setError(e instanceof Error ? e.message : 'Could not load'));
    // Not everyone may read reports; the bills still show.
    dayReport(today()).then(setDay, () => setDay(null));
  }, []);
  useEffect(load, [load]);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <NativeButton label="Refresh" size="sm" onPress={load} />
      {day && (
        <NativeListCard>
          <Text style={styles.total}>{money(day.currency, day.totalMinor)}</Text>
          <Text style={styles.text}>{`${day.bills} bills, ${day.returns} returns (${money(day.currency, day.returnedMinor)})`}</Text>
          {day.byMode.map((m) => (
            <Text key={m.modeId} style={styles.note}>{`${m.name}: ${money(day.currency, m.amountMinor)}`}</Text>
          ))}
        </NativeListCard>
      )}
      {error && <NativeErrorText message={error} />}
      {!bills && !error && <NativeLoadingView />}
      {bills?.map((b) => (
        <NativeListCard key={b.id}>
          <View style={styles.row}>
            <Text style={[styles.text, styles.grow]}>{`${b.number} · ${b.billDate}`}</Text>
            <Text style={styles.text}>{money(b.currency, b.totalMinor)}</Text>
          </View>
          {b.status !== 'posted' && <Text style={styles.note}>{b.status}</Text>}
        </NativeListCard>
      ))}
    </ScrollView>
  );
}
