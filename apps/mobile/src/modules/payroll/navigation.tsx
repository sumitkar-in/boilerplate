import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { PayslipsScreen } from './screens/PayslipsScreen';

// Lazy-loaded by core/module-loader.ts, only once the tenant has "payroll" enabled.
const Stack = createNativeStackNavigator();

export default function Navigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Payslips" component={PayslipsScreen} options={{ title: 'Payslips' }} />
    </Stack.Navigator>
  );
}
