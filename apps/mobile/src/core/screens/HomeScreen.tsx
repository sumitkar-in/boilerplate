import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { NativeButton } from '@boilerplate/ui-common/native';

export const screenName = (key: string) => key.charAt(0).toUpperCase() + key.slice(1);

/** Self-service screens say what they are for; other modules go by their name. */
const LABELS: Record<string, string> = { people: 'My profile', payroll: 'Payslips', helpdesk: 'Helpdesk' };

export function HomeScreen({ modules }: { modules: string[] }) {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, undefined>>>();

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {modules.map(key => (
        <NativeButton
          key={key}
          label={LABELS[key] ?? screenName(key)}
          onPress={() => navigation.navigate(screenName(key))}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12 },
});
