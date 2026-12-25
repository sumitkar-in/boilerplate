import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  NativeButton,
  NativeEmptyText,
  NativeErrorText,
  NativeListCard,
  NativeLoadingView,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { lookupUnits, type Unit } from '../api';
import { CodeScanner } from '../components/CodeScanner';
import { UnitCard } from '../components/UnitCard';

/** Finds a unit by its serial number or IMEI, scanned or typed, and shows where it is and has been. */
export function InventoryScreen() {
  const [code, setCode] = useState('');
  const [units, setUnits] = useState<Unit[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const find = async (wanted: string) => {
    if (!wanted.trim()) return;
    setCode(wanted.trim());
    setLoading(true);
    try {
      setUnits(await lookupUnits(wanted.trim()));
      setError(null);
    } catch (err: unknown) {
      setUnits(null);
      setError(err instanceof Error ? err.message : 'Lookup failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {scanning ? (
        <CodeScanner
          onCode={(read) => {
            setScanning(false);
            void find(read);
          }}
          onClose={() => setScanning(false)}
        />
      ) : (
        <View style={styles.form}>
          <TextInput
            style={styles.input}
            value={code}
            onChangeText={setCode}
            placeholder="Serial number or IMEI"
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => void find(code)}
          />
          <NativeButton title="Find" onPress={() => void find(code)} />
          <NativeButton title="Scan barcode" onPress={() => setScanning(true)} />
        </View>
      )}
      {loading && <NativeLoadingView />}
      {error && <NativeErrorText>{error}</NativeErrorText>}
      {!loading && units?.length === 0 && (
        <NativeEmptyText>No unit has that number.</NativeEmptyText>
      )}
      {!loading &&
        units?.map((unit) => (
          <NativeListCard key={unit.lotId}>
            <UnitCard unit={unit} />
          </NativeListCard>
        ))}
      <Text style={styles.note}>Look-up only. Receive, sell and count on the web.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: nativeSpacing.md, gap: nativeSpacing.md },
  form: { gap: nativeSpacing.sm },
  input: {
    borderWidth: 1,
    borderColor: nativeColors.border,
    borderRadius: 8,
    padding: nativeSpacing.sm,
    color: nativeColors.text,
  },
  note: { color: nativeColors.textMuted, textAlign: 'center' },
});
