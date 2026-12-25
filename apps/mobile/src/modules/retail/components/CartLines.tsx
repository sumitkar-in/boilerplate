import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { NativeButton, NativeListCard } from '@boilerplate/ui-common/native';
import type { CartLine } from '../store/useCart';
import { money } from './money';
import { styles } from './styles';

export function CartLines({
  cart,
  currency,
  onQuantity,
  onRemove,
}: {
  cart: CartLine[];
  currency: string;
  onQuantity: (itemId: string, quantity: string) => void;
  onRemove: (itemId: string) => void;
}) {
  return (
    <View style={styles.stack}>
      {cart.map((l) => (
        <NativeListCard key={l.itemId}>
          <View style={styles.row}>
            <View style={styles.grow}>
              <Text style={styles.text}>{l.name}</Text>
              <Text style={styles.note}>{money(currency, l.unitPriceMinor)}</Text>
            </View>
            <TextInput
              accessibilityLabel={`Quantity of ${l.name}`}
              style={[styles.input, styles.quantity]}
              value={l.quantity}
              keyboardType="decimal-pad"
              onChangeText={(q) => onQuantity(l.itemId, q)}
            />
            <NativeButton label="Remove" size="sm" variant="danger" onPress={() => onRemove(l.itemId)} />
          </View>
        </NativeListCard>
      ))}
    </View>
  );
}
