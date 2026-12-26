import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import { HELPDESK_CATEGORIES, HELPDESK_KINDS } from '@boilerplate/contracts';
import { raiseTicket } from '../api';

export function RaiseForm({ onDone }: { onDone: () => void }) {
  const [kind, setKind] = useState<string>(HELPDESK_KINDS[0]);
  const [category, setCategory] = useState<string>('other');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      await raiseTicket({ kind, category, subject: subject.trim(), body: body.trim() });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send');
      setBusy(false);
    }
  };
  const pick = (value: string, chosen: string, choose: (v: string) => void) => (
    <NativeButton
      key={value}
      size="sm"
      label={value === chosen ? `Selected: ${value}` : value}
      onPress={() => choose(value)}
    />
  );

  return (
    <View>
      <Text>Type</Text>
      {HELPDESK_KINDS.map(k => pick(k, kind, setKind))}
      <Text>Category</Text>
      {HELPDESK_CATEGORIES.map(c => pick(c, category, setCategory))}
      <NativeTextField label="Subject" value={subject} onChangeText={setSubject} />
      <NativeTextField label="Details" value={body} onChangeText={setBody} />
      {!!error && <Text>{error}</Text>}
      <NativeButton label="Send" disabled={busy || !subject.trim() || !body.trim()} onPress={() => void submit()} />
    </View>
  );
}
