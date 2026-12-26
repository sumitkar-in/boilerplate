import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import { HR_BANK_KINDS } from '@boilerplate/contracts';
import { requestBankChange, type MyBank } from '../api';

const LABELS: Record<string, string> = { bank_account: 'Bank account', bank_code: 'Bank code' };

type Props = {
  bank: MyBank;
  save: (work: () => Promise<unknown>) => Promise<boolean>;
};

export function BankForm({ bank, save }: Props) {
  const [kind, setKind] = useState<string>(HR_BANK_KINDS[0]);
  const [value, setValue] = useState('');

  return (
    <View>
      {bank.stored.map(row => (
        <Text key={row.kind}>
          {LABELS[row.kind]}: {row.value}
        </Text>
      ))}
      {bank.pending.map(row => (
        <Text key={row.kind}>
          {LABELS[row.kind]} {row.to} is waiting for approval
        </Text>
      ))}
      {HR_BANK_KINDS.map(k => (
        <NativeButton key={k} label={k === kind ? `Selected: ${LABELS[k]}` : LABELS[k]} onPress={() => setKind(k)} />
      ))}
      <NativeTextField label="New value" value={value} onChangeText={setValue} />
      <NativeButton
        label="Request change"
        disabled={!value.trim()}
        onPress={() =>
          void save(() => requestBankChange(kind, value.trim())).then(ok => ok && setValue(''))
        }
      />
    </View>
  );
}
