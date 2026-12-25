import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RequestsScreen } from './screens/RequestsScreen';
import { TicketScreen } from './screens/TicketScreen';
import { AnnouncementsScreen } from './screens/AnnouncementsScreen';

// Lazy-loaded by core/module-loader.ts, only once the tenant has "helpdesk" enabled.
const Stack = createNativeStackNavigator();

export default function Navigator() {
  return (
    <Stack.Navigator>
      <Stack.Screen name="Requests" component={RequestsScreen} options={{ title: 'My requests' }} />
      <Stack.Screen name="Ticket" component={TicketScreen} options={{ title: 'Request' }} />
      <Stack.Screen name="Announcements" component={AnnouncementsScreen} options={{ title: 'Announcements' }} />
    </Stack.Navigator>
  );
}
