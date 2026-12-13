import React, { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  NativeButton,
  NativeErrorText,
  NativeTextField,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { createNote, updateNote, type Note } from '../api';

type NotesStackParamList = {
  Notes: undefined;
  NoteForm: { note?: Note };
};

export function NoteFormScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<NotesStackParamList>>();
  const route = useRoute<RouteProp<NotesStackParamList, 'NoteForm'>>();
  const editingNote = route.params?.note;

  const [title, setTitle] = useState(editingNote?.title ?? '');
  const [content, setContent] = useState(editingNote?.content ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!title.trim() || !content.trim()) {
      setError('Title and content are required.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (editingNote) {
        await updateNote(editingNote.id, { title, content });
      } else {
        await createNote({ title, content });
      }
      navigation.goBack();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save note');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <NativeErrorText message={error} />

      <NativeTextField label="Title" value={title} onChangeText={setTitle} placeholder="Note title" />
      <NativeTextField
        label="Content"
        value={content}
        onChangeText={setContent}
        placeholder="Write your note here…"
        multiline
        numberOfLines={6}
      />

      <NativeButton
        label={editingNote ? 'Save Changes' : 'Create Note'}
        onPress={() => void handleSave()}
        loading={saving}
        style={{ marginTop: nativeSpacing.sm }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight },
  content: { padding: nativeSpacing.lg },
});
