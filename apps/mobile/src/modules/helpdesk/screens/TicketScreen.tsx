import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { NativeButton, NativeTextField } from '@boilerplate/ui-common/native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useLoad } from '../../../core/useLoad';
import { getTicket, replyTicket } from '../api';

export function TicketScreen() {
  const { id } = useRoute<RouteProp<{ Ticket: { id: string } }, 'Ticket'>>().params;
  const load = useCallback(() => getTicket(id), [id]);
  const { data, error, run, reload } = useLoad(load);
  const [reply, setReply] = useState('');

  const send = async () => {
    if (await run(() => replyTicket(id, reply.trim()).then(reload))) setReply('');
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      {!!error && <Text style={styles.error}>{error}</Text>}
      {data && (
        <>
          <Text>{data.subject}</Text>
          <Text>{data.status.replace('_', ' ')}</Text>
          <Text>{data.body}</Text>
          {data.replies.map(r => (
            <Text key={r.id}>
              {new Date(r.createdAt).toLocaleString()}: {r.body}
            </Text>
          ))}
          {data.status !== 'closed' && (
            <>
              <NativeTextField label="Reply" value={reply} onChangeText={setReply} />
              <NativeButton label="Send" disabled={!reply.trim()} onPress={() => void send()} />
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 8 },
  error: { color: '#b00020' },
});
