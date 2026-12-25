import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AttendanceScreen } from './screens/AttendanceScreen';

// This module's own stack, lazy-loaded by
// apps/mobile/src/core/module-loader.ts — only fetched once the tenant has
// "attendance" enabled. See: skills/frontend-module/SKILL.md
const Stack = createNativeStackNavigator();

export default function AttendanceNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Attendance" component={AttendanceScreen} />
    </Stack.Navigator>
  );
}
