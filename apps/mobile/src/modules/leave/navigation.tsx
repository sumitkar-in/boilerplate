import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LeaveScreen } from './screens/LeaveScreen';

// This module's own stack, lazy-loaded by
// apps/mobile/src/core/module-loader.ts — only fetched once the tenant has
// "leave" enabled. See: skills/frontend-module/SKILL.md
const Stack = createNativeStackNavigator();

export default function LeaveNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Leave" component={LeaveScreen} />
    </Stack.Navigator>
  );
}
