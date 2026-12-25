import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { InventoryScreen } from './screens/InventoryScreen';

// This module's own stack, lazy-loaded by
// apps/mobile/src/core/module-loader.ts — only fetched once the tenant has
// "inventory" enabled. See: skills/frontend-module/SKILL.md
const Stack = createNativeStackNavigator();

export default function InventoryNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Inventory" component={ InventoryScreen } />
    </Stack.Navigator>
  );
}
