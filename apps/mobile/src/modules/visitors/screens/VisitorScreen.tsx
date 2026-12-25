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
import {
  createVisitor,
  deleteVisitor,
  listVisitors,
  moveVisit,
  type Visitor,
  type VisitorInput,
} from '../api';
import { WalkInForm } from './WalkInForm';

const STATUS_LABEL: Record<Visitor['status'], string> = {
  expected: 'Expected',
  checked_in: 'On site',
  checked_out: 'Left',
  cancelled: 'Cancelled',
};

export function VisitorScreen() {
  const [items, setItems] = useState<Visitor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      setItems(await listVisitors(''));
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load visitors');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  /** Runs a write and reloads; reports whether it worked. */
  const run = async (work: () => Promise<unknown>) => {
    try {
      await work();
      await loadData();
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      return false;
    }
  };

  const handleCreate = (input: VisitorInput) => run(() => createVisitor(input));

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
        ListHeaderComponent={<WalkInForm onSubmit={handleCreate} />}
        ListEmptyComponent={<NativeEmptyText message="No visitors found." />}
        renderItem={({ item }) => (
          <NativeListCard>
            <View style={{ flex: 1 }}>
              <Text style={styles.itemTitle}>{item.name}</Text>
              <Text>
                {[STATUS_LABEL[item.status], item.badgeNumber, item.hostName]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
              {item.status === 'expected' && (
                <NativeButton
                  label="Check in"
                  size="sm"
                  onPress={() => void run(() => moveVisit(item.id, 'check-in'))}
                  style={styles.action}
                />
              )}
              {item.status === 'checked_in' && (
                <NativeButton
                  label="Check out"
                  size="sm"
                  onPress={() => void run(() => moveVisit(item.id, 'check-out'))}
                  style={styles.action}
                />
              )}
            </View>
            <NativeButton
              label="Delete"
              variant="danger"
              size="sm"
              onPress={() => void run(() => deleteVisitor(item.id))}
            />
          </NativeListCard>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight, padding: nativeSpacing.lg },
  action: { alignSelf: 'flex-start', marginTop: 4 },
  itemTitle: { fontSize: 16, fontWeight: '600', color: nativeColors.textLight },
});
