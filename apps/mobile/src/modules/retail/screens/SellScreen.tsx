import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTenant } from '@boilerplate/ui-common';
import { NativeButton, NativeErrorText } from '@boilerplate/ui-common/native';
import { BranchPicker } from '../components/BranchPicker';
import { CartLines } from '../components/CartLines';
import { ItemSearch } from '../components/ItemSearch';
import { money } from '../components/money';
import { Outbox } from '../components/Outbox';
import { styles } from '../components/styles';
import type { RetailStack } from '../navigation';
import { load, save } from '../store/storage';
import { useCart } from '../store/useCart';
import { useCatalogue } from '../store/useCatalogue';
import { useCheckout } from '../store/useCheckout';
import { useOutbox } from '../store/useOutbox';

type Shop = { currency: string; inclusive: boolean; branchId: string };
const NEW_SHOP: Shop = { currency: '', inclusive: false, branchId: '' };

/** A walk-in sale paid in full: search or scan, then take the money by one mode. */
export function SellScreen({ navigation }: NativeStackScreenProps<RetailStack, 'Sell'>) {
  const { tenantId, user } = useTenant();
  const shopKey = `retail.shop.${tenantId}.${user?.userId}`;
  const [shop, setShop] = useState<Shop>(NEW_SHOP);
  const { items, modes, branches, restricted, stale } = useCatalogue();
  const outbox = useOutbox();
  // A user limited to one branch has nothing to choose.
  const only = restricted && branches.length === 1 ? branches[0].id : '';
  const branchId = only || (branches.some((b) => b.id === shop.branchId) ? shop.branchId : '');
  const cart = useCart(shop.inclusive, shop.currency, branchId);
  const checkout = useCheckout(cart, shop.inclusive, outbox.queue, branchId);

  useEffect(() => {
    void load<Shop>(shopKey, NEW_SHOP).then(setShop);
  }, [shopKey]);
  const change = (patch: Partial<Shop>) =>
    setShop((now) => {
      const next = { ...now, ...patch };
      void save(shopKey, next);
      return next;
    });
  // Remembered for totalling a sale when the server cannot be asked.
  const found = cart.totals?.currency;
  useEffect(() => {
    if (found && found !== shop.currency) change({ currency: found });
  }, [found, shop.currency]);

  const pay = async (modeId: string) => {
    const done = await checkout.pay(modeId);
    if (done) Alert.alert(done.title, done.message);
  };

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <NativeButton label="Today and bills" size="sm" onPress={() => navigation.navigate('Bills')} />
      <Outbox sales={outbox.sales} onRetry={(id) => void outbox.retry(id)} onDrop={(id) => void outbox.drop(id)} />
      {stale && <Text style={styles.note}>No connection: using the items saved on this device.</Text>}
      <BranchPicker
        branches={branches}
        value={branchId}
        required={restricted}
        onChange={(id) => change({ branchId: id })}
      />
      <ItemSearch items={items} onPick={cart.add} />
      <CartLines cart={cart.cart} currency={shop.currency} onQuantity={cart.setQuantity} onRemove={cart.remove} />
      <View style={styles.row}>
        <Switch value={shop.inclusive} onValueChange={(inclusive) => change({ inclusive })} />
        <Text style={styles.text}>Prices include tax</Text>
      </View>
      {cart.error && <NativeErrorText message={cart.error} />}
      {cart.totals && (!restricted || branchId) && (
        <View style={styles.stack}>
          <Text style={styles.total}>{money(cart.totals.currency, cart.totals.totalMinor)}</Text>
          {cart.totals.offline && <Text style={styles.note}>Totalled on this device. It is billed when sent.</Text>}
          {modes.map((m) => (
            <NativeButton
              key={m.id}
              label={`Take ${m.name}`}
              loading={checkout.saving}
              onPress={() => void pay(m.id)}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}
