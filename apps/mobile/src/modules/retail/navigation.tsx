import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BillsScreen } from './screens/BillsScreen';
import { SellScreen } from './screens/SellScreen';

export type RetailStack = { Sell: undefined; Bills: undefined };

const Stack = createNativeStackNavigator<RetailStack>();

export default function RetailNavigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Sell" component={SellScreen} />
      <Stack.Screen name="Bills" component={BillsScreen} options={{ title: 'Today and bills' }} />
    </Stack.Navigator>
  );
}
