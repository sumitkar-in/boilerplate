import { useState } from 'react';
import { Button, ScrollView, Text, TextInput } from 'react-native';
import { useTenant } from '@boilerplate/ui-common';
import { apiEnableTwoFactor, apiSetupTwoFactor } from '../api-client';

export function EnrollmentScreen() {
  const { logout, refreshMe } = useTenant();
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function next() {
    setBusy(true);
    setError('');
    try {
      if (codes.length) await refreshMe();
      else if (!secret) setSecret((await apiSetupTwoFactor()).secret);
      else setCodes((await apiEnableTwoFactor(code.trim())).backupCodes);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enrollment failed');
    } finally {
      setBusy(false);
    }
  }
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ padding: 32, gap: 16 }}>
      <Text style={{ fontSize: 22 }}>Two-factor authentication required</Text>
      {codes.length ? (
        <>
          <Text>Save these single-use recovery codes somewhere secure before continuing.</Text>
          <Text selectable>{codes.join('\n')}</Text>
        </>
      ) : secret ? (
        <>
          <Text>Add this setup key to your authenticator, then enter its code.</Text>
          <Text selectable>{secret}</Text>
          <TextInput
            accessibilityLabel="Authenticator code"
            placeholder="Six-digit code"
            value={code}
            onChangeText={setCode}
            keyboardType="number-pad"
            maxLength={6}
          />
          <Button
            title="Restart setup"
            disabled={busy}
            onPress={() => {
              setSecret('');
              setCode('');
            }}
          />
        </>
      ) : (
        <Text>Have your authenticator app ready.</Text>
      )}
      {error ? <Text accessibilityRole="alert">{error}</Text> : null}
      <Button
        disabled={busy}
        onPress={next}
        title={codes.length ? 'Continue' : secret ? 'Confirm' : 'Begin setup'}
      />
      <Button title="Sign out" onPress={logout} disabled={busy} />
    </ScrollView>
  );
}
