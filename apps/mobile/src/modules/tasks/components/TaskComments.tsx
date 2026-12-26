import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { NativeButton } from '@boilerplate/ui-common/native';
import { setReaction, type TaskDetail } from '../api';

/** Each thread with its replies set in, a like toggle and a reply button. */
export function TaskComments({
  task,
  run,
  onReply,
}: {
  task: TaskDetail;
  run: (work: () => Promise<unknown>) => Promise<unknown>;
  onReply: (commentId: string) => void;
}) {
  const roots = task.comments.filter((c) => !c.parentId);
  const ordered = roots.flatMap((root) => [root, ...task.comments.filter((c) => c.parentId === root.id)]);
  return (
    <>
      {ordered.map((item) => {
        const like = item.reactions.find((r) => r.kind === 'like');
        return (
          <View key={item.id} style={item.parentId ? styles.reply : undefined}>
            <Text style={styles.body}>
              {item.authorName ?? 'System'}: {item.body}
            </Text>
            {item.reactions.length > 0 && (
              <Text style={styles.body}>{item.reactions.map((r) => `${r.kind} ${r.count}`).join(', ')}</Text>
            )}
            {task.access !== 'view' && (
              <View style={styles.actions}>
                <NativeButton
                  size="sm"
                  label={like?.mine ? 'Unlike' : 'Like'}
                  onPress={() => void run(() => setReaction(task.id, item.id, 'like', !like?.mine))}
                />
                <NativeButton size="sm" label="Reply" onPress={() => onReply(item.parentId ?? item.id)} />
              </View>
            )}
          </View>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  body: { fontSize: 14 },
  reply: { marginLeft: 20 },
  actions: { flexDirection: 'row', gap: 8 },
});
