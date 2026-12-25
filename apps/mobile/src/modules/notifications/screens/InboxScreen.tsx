import React, { useCallback } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { InboxNotification } from '@boilerplate/contracts';
import {
  NativeButton,
  NativeEmptyText,
  NativeErrorText,
  NativeListCard,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { screenName } from '../../../core/screens/HomeScreen';
import { usePaged } from '../../../core/usePaged';
import { listInbox, markRead } from '../api';

const TASK_LINK = /^\/tasks\/([^/]+)$/;

export function InboxScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const { rows, error, hasMore, more, reload } = usePaged<InboxNotification>(useCallback(listInbox, []));

  const open = async (item: InboxNotification) => {
    if (!item.readAt) await markRead(item.id).then(reload, () => undefined);
    const taskKey = TASK_LINK.exec(item.link)?.[1];
    if (taskKey) navigation.navigate(screenName('tasks'), { screen: 'TaskDetail', params: { taskKey } });
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <NativeErrorText message={error || null} />
      {!error && !rows.length && <NativeEmptyText message="You have no notifications." />}
      {rows.map(item => (
        <NativeListCard key={item.id} onPress={() => void open(item)}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, !item.readAt && styles.unread]}>{item.title}</Text>
            <Text style={styles.meta}>{new Date(item.createdAt).toLocaleString()}</Text>
          </View>
        </NativeListCard>
      ))}
      {hasMore && <NativeButton size="sm" label="Load more" onPress={() => void more()} />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight },
  content: { padding: nativeSpacing.lg, gap: nativeSpacing.md },
  title: { fontSize: 15, color: nativeColors.textLight },
  unread: { fontWeight: '700' },
  meta: { fontSize: 12, color: nativeColors.textSubtle },
});
