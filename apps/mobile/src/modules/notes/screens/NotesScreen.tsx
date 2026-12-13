import React, { useCallback, useState } from 'react';
import { Alert, FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  NativeButton,
  NativeEmptyText,
  NativeErrorText,
  NativeFab,
  NativeListCard,
  NativeLoadingView,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { listNotes, deleteNote, type Note } from '../api';

type NotesStackParamList = {
  Notes: undefined;
  NoteForm: { note?: Note };
};

export function NotesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<NotesStackParamList>>();
  const [items, setItems] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listNotes();
      setItems(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load notes');
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, []),
  );

  const confirmDelete = (id: string) => {
    Alert.alert('Delete note?', 'Are you sure you want to delete this note? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteNote(id);
              void loadData();
            } catch (err: unknown) {
              setError(err instanceof Error ? err.message : 'Failed to delete note');
            }
          })();
        },
      },
    ]);
  };

  if (loading && items.length === 0) {
    return <NativeLoadingView />;
  }

  return (
    <View style={styles.container}>
      <NativeErrorText message={error} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        refreshing={loading}
        onRefresh={loadData}
        ListEmptyComponent={<NativeEmptyText message="No notes found." />}
        renderItem={({ item }) => (
          <NativeListCard onPress={() => navigation.navigate('NoteForm', { note: item })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.content}>{item.content.length > 50 ? item.content.substring(0, 50) + '...' : item.content}</Text>
              <Text style={styles.date}>{new Date(item.createdAt).toLocaleDateString()}</Text>
            </View>
            <NativeButton
              label="Delete"
              variant="danger"
              size="sm"
              onPress={() => confirmDelete(item.id)}
              style={{ marginLeft: nativeSpacing.md }}
            />
          </NativeListCard>
        )}
      />
      <NativeFab accessibilityLabel="Add note" onPress={() => navigation.navigate('NoteForm', {})} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight, padding: nativeSpacing.lg },
  title: { fontSize: 16, fontWeight: '600', color: nativeColors.textLight, marginBottom: 4 },
  content: { fontSize: 13, color: nativeColors.textSubtle, marginBottom: 6 },
  date: { fontSize: 11, color: nativeColors.textMutedDark },
});
