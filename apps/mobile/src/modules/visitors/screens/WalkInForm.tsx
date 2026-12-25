import React, { useState } from 'react';
import { View } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import type { VisitorInput } from '../api';

const EMPTY = { name: '', phone: '', company: '', hostName: '' };

export function WalkInForm({ onSubmit }: { onSubmit: (input: VisitorInput) => Promise<boolean> }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof EMPTY) => (value: string) =>
    setForm(current => ({ ...current, [key]: value }));

  const submit = async () => {
    setBusy(true);
    const saved = await onSubmit({
      name: form.name.trim(),
      phone: form.phone.trim(),
      company: form.company.trim() || undefined,
      hostName: form.hostName.trim() || undefined,
    });
    setBusy(false);
    if (saved) setForm(EMPTY);
  };

  return (
    <View>
      <NativeTextField label="Name" value={form.name} onChangeText={set('name')} />
      <NativeTextField
        label="Phone"
        value={form.phone}
        keyboardType="phone-pad"
        onChangeText={set('phone')}
      />
      <NativeTextField label="Company" value={form.company} onChangeText={set('company')} />
      <NativeTextField label="Host" value={form.hostName} onChangeText={set('hostName')} />
      <NativeButton
        label="Check in"
        disabled={busy || !form.name.trim() || !form.phone.trim()}
        onPress={() => void submit()}
      />
    </View>
  );
}
