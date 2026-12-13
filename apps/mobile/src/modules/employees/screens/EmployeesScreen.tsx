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
import { deleteEmployee, listEmployees, type Employee } from '../api';

type EmployeesStackParamList = {
  Employees: undefined;
  EmployeeForm: { employee?: Employee };
};

export function EmployeesScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<EmployeesStackParamList>>();
  const [items, setItems] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listEmployees();
      setItems(data);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load employees');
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
    Alert.alert('Delete employee?', 'Are you sure you want to delete this employee? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteEmployee(id);
              void loadData();
            } catch (err: unknown) {
              setError(err instanceof Error ? err.message : 'Failed to delete employee');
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
        ListEmptyComponent={<NativeEmptyText message="No employees found." />}
        renderItem={({ item }) => (
          <NativeListCard onPress={() => navigation.navigate('EmployeeForm', { employee: item })}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.detail}>{item.email}</Text>
              <Text style={styles.detail}>{item.phone}</Text>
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
      <NativeFab accessibilityLabel="Add employee" onPress={() => navigation.navigate('EmployeeForm', {})} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight, padding: nativeSpacing.lg },
  name: { fontSize: 16, fontWeight: '600', color: nativeColors.textLight, marginBottom: 4 },
  detail: { fontSize: 13, color: nativeColors.textMuted },
});
