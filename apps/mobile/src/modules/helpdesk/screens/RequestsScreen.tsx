import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { NativeButton, NativeEmptyText, NativeListCard } from '@boilerplate/ui-common/native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { usePaged } from '../../../core/usePaged';
import { ticketPage } from '../api';
import { RaiseForm } from './RaiseForm';

export function RequestsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const list = usePaged(ticketPage);
  const [adding, setAdding] = useState(false);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <NativeButton label="Announcements" onPress={() => navigation.navigate('Announcements')} />
      <NativeButton label={adding ? 'Cancel' : 'Raise a request'} onPress={() => setAdding(v => !v)} />
      {adding && (
        <RaiseForm
          onDone={() => {
            setAdding(false);
            void list.reload();
          }}
        />
      )}
      {!!list.error && <Text style={styles.error}>{list.error}</Text>}
      {!list.rows.length && !list.error && <NativeEmptyText message="Nothing raised yet" />}
      {list.rows.map(row => (
        <NativeListCard key={row.id} onPress={() => navigation.navigate('Ticket', { id: row.id })}>
          <Text>{row.subject}</Text>
          <Text>
            {row.kind} · {row.status.replace('_', ' ')}
          </Text>
        </NativeListCard>
      ))}
      {list.hasMore && <NativeButton label="Load more" onPress={() => void list.more()} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  error: { color: '#b00020' },
});
