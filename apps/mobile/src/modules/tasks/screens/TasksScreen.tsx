import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  NativeButton,
  NativeEmptyText,
  NativeErrorText,
  NativeFab,
  NativeListCard,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { listTasks, type Task } from '../api';
import type { TasksStackParamList } from './types';

export function TasksScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<TasksStackParamList>>();
  const [items, setItems] = useState<Task[]>([]);
  const [total, setTotal] = useState(0);
  const [mine, setMine] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (offset: number) => {
      setLoading(true);
      setError(null);
      try {
        const data = await listTasks(mine, offset);
        setItems((current) => (offset ? [...current, ...data.rows] : data.rows));
        setTotal(data.total);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to load tasks');
      } finally {
        setLoading(false);
      }
    },
    [mine],
  );

  useFocusEffect(
    useCallback(() => {
      void load(0);
    }, [load]),
  );

  return (
    <View style={styles.container}>
      <NativeButton label={mine ? 'Show all tasks' : 'Show my tasks'} size="sm" onPress={() => setMine(!mine)} />
      <NativeErrorText message={error} />
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        refreshing={loading}
        onRefresh={() => void load(0)}
        onEndReached={() => {
          if (!loading && items.length < total) void load(items.length);
        }}
        ListEmptyComponent={<NativeEmptyText message="No tasks found." />}
        renderItem={({ item }) => (
          <NativeListCard onPress={() => navigation.navigate('TaskDetail', { taskKey: item.taskKey })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={styles.meta}>
                {item.taskKey} · {item.status} · {item.priority}
                {item.dueDate ? ` · due ${item.dueDate.slice(0, 10)}` : ''}
              </Text>
            </View>
          </NativeListCard>
        )}
      />
      <NativeFab accessibilityLabel="Add task" onPress={() => navigation.navigate('TaskForm')} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight, padding: nativeSpacing.lg },
  title: { fontSize: 16, fontWeight: '600', color: nativeColors.textLight, marginBottom: 4 },
  meta: { fontSize: 12, color: nativeColors.textSubtle },
});
