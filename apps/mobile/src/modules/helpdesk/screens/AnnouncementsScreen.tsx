import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { NativeButton, NativeEmptyText, NativeListCard } from '@boilerplate/ui-common/native';
import { usePaged } from '../../../core/usePaged';
import { announcementPage } from '../api';

export function AnnouncementsScreen() {
  const list = usePaged(announcementPage);

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!!list.error && <Text style={styles.error}>{list.error}</Text>}
      {!list.rows.length && !list.error && <NativeEmptyText message="No announcements" />}
      {list.rows.map(row => (
        <NativeListCard key={row.id}>
          <Text style={styles.title}>{row.title}</Text>
          <Text>{row.publishOn}</Text>
          <Text>{row.body}</Text>
        </NativeListCard>
      ))}
      {list.hasMore && <NativeButton label="Load more" onPress={() => void list.more()} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  title: { fontWeight: '600' },
  error: { color: '#b00020' },
});
