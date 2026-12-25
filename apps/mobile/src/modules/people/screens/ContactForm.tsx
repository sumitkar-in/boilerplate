import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import { saveAddress, savePhone, type MyContact } from '../api';

const FIELDS = [
  ['line1', 'Address line 1'],
  ['line2', 'Address line 2'],
  ['city', 'City'],
  ['state', 'State'],
  ['postalCode', 'Postal code'],
  ['country', 'Country'],
] as const;
type Field = (typeof FIELDS)[number][0];

type Props = {
  phone: string;
  contact: MyContact;
  save: (work: () => Promise<unknown>) => Promise<boolean>;
};

export function ContactForm({ phone, contact, save }: Props) {
  const current = contact.addresses.find(a => a.kind === 'current');
  const [number, setNumber] = useState(phone);
  const [address, setAddress] = useState<Record<Field, string>>(() => ({
    line1: current?.line1 ?? '',
    line2: current?.line2 ?? '',
    city: current?.city ?? '',
    state: current?.state ?? '',
    postalCode: current?.postalCode ?? '',
    country: current?.country ?? '',
  }));
  const text = (field: Field) => address[field].trim();

  // Saving replaces the whole address, so every stored line is shown and sent back.
  const submit = () =>
    saveAddress({
      kind: 'current',
      line1: text('line1'),
      line2: text('line2') || undefined,
      city: text('city'),
      state: text('state') || undefined,
      postalCode: text('postalCode') || undefined,
      country: text('country'),
    });

  return (
    <View>
      <NativeTextField label="Phone" value={number} onChangeText={setNumber} />
      <NativeButton
        label="Save phone"
        disabled={!number.trim()}
        onPress={() => void save(() => savePhone(number.trim()))}
      />
      <Text>Current address</Text>
      {FIELDS.map(([field, label]) => (
        <NativeTextField
          key={field}
          label={label}
          value={address[field]}
          onChangeText={(value: string) => setAddress(now => ({ ...now, [field]: value }))}
        />
      ))}
      <NativeButton
        label="Save address"
        disabled={!text('line1') || !text('city') || !text('country')}
        onPress={() => void save(submit)}
      />
    </View>
  );
}
