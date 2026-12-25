import React from 'react';
import { Text, View } from 'react-native';
import { NativeButton } from '@boilerplate/ui-common/native';
import type { Branch } from '../api';
import { styles } from './styles';

/** Which branch is selling. Nothing shows for a shop without branches. */
export function BranchPicker({
  branches,
  value,
  required,
  onChange,
}: {
  branches: Branch[];
  value: string;
  required: boolean;
  onChange: (id: string) => void;
}) {
  if (!branches.length) return null;
  const chosen = branches.find((b) => b.id === value);
  return (
    <View style={styles.stack}>
      <Text style={styles.text}>
        {chosen ? `Branch: ${chosen.name}` : required ? 'Choose your branch to sell' : 'No branch chosen'}
      </Text>
      <View style={styles.row}>
        {branches
          .filter((b) => b.id !== value)
          .map((b) => (
            <NativeButton key={b.id} label={b.name} size="sm" onPress={() => onChange(b.id)} />
          ))}
      </View>
    </View>
  );
}
