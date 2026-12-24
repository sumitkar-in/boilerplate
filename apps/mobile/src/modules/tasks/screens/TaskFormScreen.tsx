import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  NativeButton,
  NativeErrorText,
  NativeTextField,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { createTask, listProjects, type TaskProject } from '../api';

export function TaskFormScreen() {
  const navigation = useNavigation();
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    listProjects().then(
      (rows) => {
        const open = rows.filter((p) => !p.archivedAt);
        setProjects(open);
        setProjectId(open[0]?.id ?? '');
      },
      (err: unknown) => setError(err instanceof Error ? err.message : 'Failed to load projects'),
    );
  }, []);

  const save = async () => {
    if (!projectId || !title.trim()) {
      setError('Project and title are required.');
      return;
    }
    setSaving(true);
    try {
      await createTask(projectId, title, description);
      navigation.goBack();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <NativeErrorText message={error} />
      <View style={styles.row}>
        {projects.map((project) => (
          <NativeButton
            key={project.id}
            size="sm"
            label={project.id === projectId ? `• ${project.name}` : project.name}
            onPress={() => setProjectId(project.id)}
          />
        ))}
      </View>
      <NativeTextField label="Title" value={title} onChangeText={setTitle} />
      <NativeTextField label="Description" value={description} onChangeText={setDescription} multiline />
      <NativeButton label="Create task" loading={saving} onPress={() => void save()} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight },
  content: { padding: nativeSpacing.lg, gap: nativeSpacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: nativeSpacing.sm },
});
