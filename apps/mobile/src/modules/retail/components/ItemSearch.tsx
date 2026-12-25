import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { NativeButton, NativeListCard } from '@boilerplate/ui-common/native';
import { CodeScanner } from '../../inventory/components/CodeScanner';
import type { Item } from '../api';
import { styles } from './styles';

const SHOWN = 8;

/** Finds an item by name, code or barcode in the list kept on the device, so it works without a connection. */
export function ItemSearch({ items, onPick }: { items: Item[]; onPick: (item: Item) => void }) {
  const [text, setText] = useState('');
  const [scanning, setScanning] = useState(false);
  const wanted = text.trim().toLowerCase();
  const found = wanted
    ? items.filter((i) => [i.name, i.sku, i.barcode ?? ''].some((v) => v.toLowerCase().includes(wanted))).slice(0, SHOWN)
    : [];
  const pick = (item: Item) => {
    onPick(item);
    setText('');
  };
  if (scanning)
    return (
      <CodeScanner
        onCode={(code) => {
          setScanning(false);
          const exact = items.find((i) => i.barcode === code || i.sku === code);
          if (exact) pick(exact);
          else setText(code);
        }}
        onClose={() => setScanning(false)}
      />
    );
  return (
    <View style={styles.stack}>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="Item name, code or barcode"
        autoCorrect={false}
      />
      <NativeButton label="Scan barcode" size="sm" onPress={() => setScanning(true)} />
      {found.map((i) => (
        <NativeListCard key={i.id} onPress={() => pick(i)}>
          <Text style={styles.text}>{`${i.name} (${i.sku})`}</Text>
        </NativeListCard>
      ))}
    </View>
  );
}
