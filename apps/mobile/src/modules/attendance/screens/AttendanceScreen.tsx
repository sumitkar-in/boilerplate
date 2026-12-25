import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import { myPunches, punch, type Punch } from '../api';

/** Punch in or out, and see the latest punches. */
export function AttendanceScreen() {
  const [punches, setPunches] = useState<Punch[]>([]);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = useCallback(async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
      setPunches(await myPunches());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load attendance');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => void run(async () => undefined), [run]);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <NativeTextField label="Door code (if asked)" value={code} onChangeText={setCode} />
      <NativeButton
        label="Punch in / out"
        disabled={busy}
        onPress={() => void run(() => punch(code.trim()).then(() => setCode('')))}
      />
      {punches.map(p => (
        <Text key={p.id}>{new Date(p.punchedAt).toLocaleString()}</Text>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  error: { color: '#b00020' },
});
