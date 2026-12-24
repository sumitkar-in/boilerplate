import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { TaskDetailScreen } from './screens/TaskDetailScreen';
import { TaskFormScreen } from './screens/TaskFormScreen';
import { TasksScreen } from './screens/TasksScreen';

const Stack = createNativeStackNavigator();

export default function TasksNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Tasks" component={TasksScreen} />
      <Stack.Screen name="TaskDetail" component={TaskDetailScreen} options={{ title: 'Task' }} />
      <Stack.Screen name="TaskForm" component={TaskFormScreen} options={{ title: 'New task' }} />
    </Stack.Navigator>
  );
}
