import { MarkdownText } from '../components/MarkdownText';
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import {
  NativeButton,
  NativeErrorText,
  NativeLoadingView,
  NativeTextField,
  nativeColors,
  nativeSpacing,
} from '@boilerplate/ui-common/native';
import { TaskTimer } from '../components/TaskTimer';
import { TaskComments } from '../components/TaskComments';
import {
  addComment,
  getTask,
  listStatuses,
  setChecklistItem,
  updateStatus,
  type TaskDetail,
  type TaskStatusRow, decideApproval } from '../api';
import type { TasksStackParamList } from './types';

export function TaskDetailScreen() {
  const { taskKey } = useRoute<RouteProp<TasksStackParamList, 'TaskDetail'>>().params;
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [comment, setComment] = useState('');
  const [replyTo, setReplyTo] = useState<string | undefined>();
  const [statuses, setStatuses] = useState<TaskStatusRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async (action?: () => Promise<unknown>) => {
      setError(null);
      try {
        await action?.();
        const next = await getTask(taskKey);
        setTask(next);
        setStatuses(await listStatuses(next.projectId));
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Request failed');
      }
    },
    [taskKey],
  );

  useEffect(() => {
    void run();
  }, [run]);

  if (!task) return error ? <NativeErrorText message={error} /> : <NativeLoadingView />;

  const canEdit = task.access === 'edit' || task.access === 'manage';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <NativeErrorText message={error} />
      <Text style={styles.title}>
        {task.taskKey} {task.title}
      </Text>
      <Text style={styles.body}>
        {[
          task.type,
          task.startDate && `starts ${task.startDate.slice(0, 10)}`,
          task.dueDate && `due ${task.dueDate.slice(0, 10)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </Text>
      <MarkdownText source={task.description} style={styles.body} />
      {!canEdit && <Text style={styles.body}>{task.statusName}</Text>}
      {canEdit && <TaskTimer taskId={task.id} run={run} />}
      {task.pendingApproval && (
        <>
          <Text style={styles.body}>
            Waiting for approval to move to{' '}
            {statuses.find((s) => s.key === task.pendingApproval?.toStatus)?.name ?? task.pendingApproval.toStatus}.
          </Text>
          {task.pendingApproval.canDecide && (
            <View style={styles.row}>
              {(['approve', 'reject'] as const).map((decision) => (
                <NativeButton
                  key={decision}
                  size="sm"
                  label={decision === 'approve' ? 'Approve' : 'Reject'}
                  onPress={() => void run(() => decideApproval(task.pendingApproval!.requestId, decision))}
                />
              ))}
            </View>
          )}
        </>
      )}
      <View style={styles.row}>
        {(canEdit ? statuses : []).map(({ key: status, name }) => (
          <NativeButton
            key={status}
            size="sm"
            label={status === task.status ? `• ${name}` : name}
            onPress={() => void run(() => updateStatus(task.id, status))}
          />
        ))}
      </View>
      {task.checklist.map((item) => (
        <NativeButton
          key={item.id}
          size="sm"
          label={`${item.done ? '[x]' : '[ ]'} ${item.title}`}
          onPress={() => {
            if (canEdit) void run(() => setChecklistItem(task.id, item.id, !item.done));
          }}
        />
      ))}
      <TaskComments task={task} run={run} onReply={setReplyTo} />
      {task.access !== 'view' && (
        <>
          <NativeTextField label={replyTo ? 'Reply' : 'Comment'} value={comment} onChangeText={setComment} multiline />
          <NativeButton
            label="Add comment"
            onPress={() => {
              if (!comment.trim()) return;
              void run(async () => {
                await addComment(task.id, comment, replyTo);
                setComment('');
                setReplyTo(undefined);
              });
            }}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: nativeColors.bgLight },
  content: { padding: nativeSpacing.lg, gap: nativeSpacing.md },
  title: { fontSize: 18, fontWeight: '600', color: nativeColors.textLight },
  body: { fontSize: 14, color: nativeColors.textSubtle },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: nativeSpacing.sm },
});
