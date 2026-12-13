import React, { useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import {
  NativeButton,
  NativeEmptyText,
  NativeErrorText,
  NativeListCard,
  NativeLoadingView,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { listVisitors, deleteVisitor, updateVisitor, type Visitor } from '../api';

export function VisitorScreen() {
  const [items, setItems] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listVisitors();
      setItems(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load visitors');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await deleteVisitor(id);
      void loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const handleExit = async (id: string) => {
    try {
      await updateVisitor(id, { exitTime: new Date().toISOString() });
      void loadData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to mark exit');
    }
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
        ListEmptyComponent={<NativeEmptyText message="No visitors found." />}
        renderItem={({ item }) => (
          <NativeListCard>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{String(item.name)}</Text>
              {item.exitTime ? (
                <Text>Exit: {String(item.exitTime)}</Text>
              ) : (
                <NativeButton
                  label="Mark Exit"
                  size="sm"
                  onPress={() => void handleExit(item.id)}
                  style={{ alignSelf: 'flex-start', marginTop: 4 }}
                />
              )}
            </View>
            <NativeButton
              label="Delete"
              variant="danger"
              size="sm"
              onPress={() => void handleDelete(item.id)}
            />
          </NativeListCard>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight, padding: nativeSpacing.lg },
  itemTitle: { fontSize: 16, fontWeight: '600', color: nativeColors.textLight },
});
