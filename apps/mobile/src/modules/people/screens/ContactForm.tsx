import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import { saveAddress, savePhone, type MyContact } from '../api';

type Props = {
  phone: string;
  contact: MyContact;
  save: (work: () => Promise<unknown>) => Promise<boolean>;
};

export function ContactForm({ phone, contact, save }: Props) {
  const current = contact.addresses.find(a => a.kind === 'current');
  const [number, setNumber] = useState(phone);
  const [line1, setLine1] = useState(current?.line1 ?? '');
  const [city, setCity] = useState(current?.city ?? '');
  const [country, setCountry] = useState(current?.country ?? '');

  return (
    <View>
      <NativeTextField label="Phone" value={number} onChangeText={setNumber} />
      <NativeButton
        label="Save phone"
        disabled={!number.trim()}
        onPress={() => void save(() => savePhone(number.trim()))}
      />
      <Text>Current address</Text>
      <NativeTextField label="Address line" value={line1} onChangeText={setLine1} />
      <NativeTextField label="City" value={city} onChangeText={setCity} />
      <NativeTextField label="Country" value={country} onChangeText={setCountry} />
      <NativeButton
        label="Save address"
        disabled={!line1.trim() || !city.trim() || !country.trim()}
        onPress={() =>
          void save(() =>
            saveAddress({ kind: 'current', line1: line1.trim(), city: city.trim(), country: country.trim() }),
          )
        }
      />
    </View>
  );
}
