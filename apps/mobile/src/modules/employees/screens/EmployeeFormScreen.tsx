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
import { createEmployee, updateEmployee, type Employee } from '../api';

type EmployeesStackParamList = {
  Employees: undefined;
  EmployeeForm: { employee?: Employee };
};

export function EmployeeFormScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<EmployeesStackParamList>>();
  const route = useRoute<RouteProp<EmployeesStackParamList, 'EmployeeForm'>>();
  const editingEmployee = route.params?.employee;

  const [name, setName] = useState(editingEmployee?.name ?? '');
  const [phone, setPhone] = useState(editingEmployee?.phone ?? '');
  const [email, setEmail] = useState(editingEmployee?.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim() || !phone.trim() || !email.trim()) {
      setError('Name, phone, and email are required.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (editingEmployee) {
        await updateEmployee(editingEmployee.id, { name, phone, email });
      } else {
        await createEmployee({ name, phone, email });
      }
      navigation.goBack();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save employee');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <NativeErrorText message={error} />

      <NativeTextField label="Name" value={name} onChangeText={setName} placeholder="Jane Doe" />
      <NativeTextField
        label="Phone"
        value={phone}
        onChangeText={setPhone}
        placeholder="+1 (555) 000-0000"
        keyboardType="phone-pad"
      />
      <NativeTextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="jane@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <NativeButton
        label={editingEmployee ? 'Save Changes' : 'Create Employee'}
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
