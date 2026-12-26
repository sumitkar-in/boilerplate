import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MyProfileScreen } from './screens/MyProfileScreen';

// Lazy-loaded by core/module-loader.ts, only once the tenant has "people" enabled.
const Stack = createNativeStackNavigator();

export default function Navigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="MyProfile" component={MyProfileScreen} options={{ title: 'My profile' }} />
    </Stack.Navigator>
  );
}
