import { StyleSheet } from 'react-native';
import { nativeColors, nativeSpacing } from '@boilerplate/ui-common/native';

export const styles = StyleSheet.create({
  page: { padding: nativeSpacing.md, gap: nativeSpacing.md },
  stack: { gap: nativeSpacing.sm },
  row: { flexDirection: 'row', gap: nativeSpacing.sm, alignItems: 'center', flexWrap: 'wrap' },
  grow: { flex: 1 },
  input: {
    borderWidth: 1,
    borderColor: nativeColors.borderLight,
    borderRadius: 8,
    padding: nativeSpacing.sm,
    color: nativeColors.textLight,
  },
  quantity: { width: 72, textAlign: 'right' },
  text: { color: nativeColors.textLight },
  total: { color: nativeColors.textLight, fontSize: 24, fontWeight: '700' },
  note: { color: nativeColors.textMuted },
});
