import React, { useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { NativeButton, NativeListCard } from '@boilerplate/ui-common/native';
import { CodeScanner } from '../../inventory/components/CodeScanner';
import { searchItems, type Item } from '../api';
import { styles } from './styles';

const SHOWN = 8;
const SEARCH_DELAY_MS = 300;

const matches = (i: Item, wanted: string) =>
  [i.name, i.sku, i.barcode ?? ''].some((v) => v.toLowerCase().includes(wanted));

/** Finds an item by name, code or barcode: on the server, or in the copy on the device without a connection. */
export function ItemSearch({ items, onPick }: { items: Item[]; onPick: (item: Item) => void }) {
  const [text, setText] = useState('');
  const [scanning, setScanning] = useState(false);
  const wanted = text.trim().toLowerCase();
  const [server, setServer] = useState<{ of: string; rows: Item[] } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let stale = false;
    const timer = setTimeout(() => {
      searchItems(wanted).then(
        (rows) => !stale && setServer({ of: wanted, rows }),
        () => !stale && setServer(null),
      );
    }, SEARCH_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [wanted]);
  const local = wanted ? items.filter((i) => matches(i, wanted)) : [];
  const found = (server?.of === wanted ? server.rows : local).slice(0, SHOWN);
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
