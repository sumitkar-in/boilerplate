import React, { useState } from 'react';
import { View } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import type { Application, LeaveType } from '../api';

const EMPTY = { fromDate: '', toDate: '', reason: '' };

type Props = { types: LeaveType[]; onSubmit: (input: Application) => Promise<boolean> };

export function ApplyForm({ types, onSubmit }: Props) {
  const [form, setForm] = useState(EMPTY);
  const [leaveTypeId, setType] = useState('');
  const [halfDay, setHalfDay] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof EMPTY) => (value: string) =>
    setForm(current => ({ ...current, [key]: value }));

  const submit = async () => {
    setBusy(true);
    const saved = await onSubmit({
      leaveTypeId,
      fromDate: form.fromDate.trim(),
      toDate: (halfDay ? form.fromDate : form.toDate).trim(),
      halfDay,
      reason: form.reason.trim() || undefined,
    });
    setBusy(false);
    if (saved) setForm(EMPTY);
  };

  return (
    <View>
      {types.map(type => (
        <NativeButton
          key={type.id}
          label={type.id === leaveTypeId ? `Selected: ${type.name}` : type.name}
          onPress={() => setType(type.id)}
        />
      ))}
      <NativeTextField label="From (YYYY-MM-DD)" value={form.fromDate} onChangeText={set('fromDate')} />
      {!halfDay && (
        <NativeTextField label="To (YYYY-MM-DD)" value={form.toDate} onChangeText={set('toDate')} />
      )}
      <NativeButton
        label={halfDay ? 'Half day: yes' : 'Half day: no'}
        onPress={() => setHalfDay(value => !value)}
      />
      <NativeTextField label="Reason" value={form.reason} onChangeText={set('reason')} />
      <NativeButton
        label="Apply"
        disabled={busy || !leaveTypeId || !form.fromDate || (!halfDay && !form.toDate)}
        onPress={() => void submit()}
      />
    </View>
  );
}
