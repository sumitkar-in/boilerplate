import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { nativeColors, nativeRadii, nativeSpacing } from './tokens';

export const NativeLoadingView: React.FC<{ color?: string }> = ({
  color = nativeColors.primary,
}) => (
  <View style={styles.center} accessibilityRole="progressbar" accessibilityLabel="Loading">
    <ActivityIndicator size="large" color={color} />
  </View>
);

export const NativeErrorText: React.FC<{
  message?: string | null;
  tone?: 'light' | 'dark';
  centered?: boolean;
}> = ({ message, tone = 'light', centered = false }) => {
  if (!message) return null;
  return (
    <Text
      accessibilityRole="alert"
      style={[
        styles.error,
        tone === 'dark' && styles.errorDark,
        centered && styles.centeredText,
      ]}
    >
      {message}
    </Text>
  );
};

export const NativeEmptyText: React.FC<{ message: string }> = ({ message }) => (
  <Text style={styles.empty}>{message}</Text>
);

export interface NativeButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const NativeButton: React.FC<NativeButtonProps> = ({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  style,
}) => (
  <TouchableOpacity
    accessibilityRole="button"
    accessibilityLabel={label}
    disabled={disabled || loading}
    onPress={onPress}
    style={[
      styles.button,
      variant === 'danger' ? styles.buttonDanger : styles.buttonPrimary,
      size === 'sm' ? styles.buttonSm : styles.buttonMd,
      (disabled || loading) && styles.buttonDisabled,
      style,
    ]}
  >
    {loading ? (
      <ActivityIndicator color={nativeColors.white} />
    ) : (
      <Text style={size === 'sm' ? styles.buttonTextSm : styles.buttonTextMd}>
        {label}
      </Text>
    )}
  </TouchableOpacity>
);

export interface NativeTextFieldProps extends TextInputProps {
  label: string;
  tone?: 'light' | 'dark';
}

export const NativeTextField: React.FC<NativeTextFieldProps> = ({
  label,
  tone = 'light',
  multiline,
  style,
  placeholderTextColor,
  ...rest
}) => (
  <View>
    <Text style={[styles.label, tone === 'dark' && styles.labelDark]}>{label}</Text>
    <TextInput
      accessibilityLabel={label}
      multiline={multiline}
      placeholderTextColor={
        placeholderTextColor ??
        (tone === 'dark' ? nativeColors.textMuted : nativeColors.textMutedDark)
      }
      style={[
        styles.input,
        tone === 'dark' ? styles.inputDark : styles.inputLight,
        multiline && styles.textarea,
        style,
      ]}
      {...rest}
    />
  </View>
);

export const NativeListCard: React.FC<{
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}> = ({ children, onPress, style }) => {
  if (onPress) {
    return (
      <TouchableOpacity style={[styles.card, style]} onPress={onPress} accessibilityRole="button">
        {children}
      </TouchableOpacity>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
};

export const NativeFab: React.FC<{
  onPress: () => void;
  accessibilityLabel?: string;
  symbol?: string;
}> = ({ onPress, accessibilityLabel = 'Create', symbol = '+' }) => (
  <TouchableOpacity
    style={styles.fab}
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
  >
    <Text style={styles.fabText}>{symbol}</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  error: { color: nativeColors.danger, marginBottom: nativeSpacing.md, fontSize: 14 },
  errorDark: { color: nativeColors.dangerDark, marginBottom: nativeSpacing.lg },
  centeredText: { textAlign: 'center' },
  empty: { textAlign: 'center', color: nativeColors.textMuted, marginTop: 32 },
  button: { alignItems: 'center', justifyContent: 'center' },
  buttonPrimary: { backgroundColor: nativeColors.primary },
  buttonDanger: { backgroundColor: nativeColors.danger },
  buttonSm: {
    paddingHorizontal: nativeSpacing.md,
    paddingVertical: nativeSpacing.sm,
    borderRadius: nativeRadii.sm,
  },
  buttonMd: {
    paddingVertical: nativeSpacing.md,
    paddingHorizontal: nativeSpacing.lg,
    borderRadius: nativeRadii.md,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonTextSm: { color: nativeColors.white, fontWeight: '600', fontSize: 13 },
  buttonTextMd: { color: nativeColors.white, fontWeight: '600', fontSize: 16 },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: nativeColors.textLight,
    marginBottom: 6,
  },
  labelDark: { color: nativeColors.labelDark },
  input: {
    borderWidth: 1,
    borderRadius: nativeRadii.md,
    paddingHorizontal: nativeSpacing.md,
    paddingVertical: 10,
    marginBottom: nativeSpacing.lg,
    fontSize: 14,
  },
  inputLight: {
    backgroundColor: nativeColors.cardLight,
    borderColor: nativeColors.borderLight,
    color: nativeColors.textLight,
  },
  inputDark: {
    backgroundColor: nativeColors.bgDark,
    borderColor: nativeColors.borderDark,
    color: nativeColors.white,
  },
  textarea: { minHeight: 120, textAlignVertical: 'top' },
  card: {
    backgroundColor: nativeColors.cardLight,
    padding: nativeSpacing.lg,
    borderRadius: nativeRadii.md,
    marginBottom: nativeSpacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  fab: {
    position: 'absolute',
    right: nativeSpacing.xl,
    bottom: nativeSpacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: nativeColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  fabText: { color: nativeColors.white, fontSize: 28, fontWeight: '400', lineHeight: 30 },
});
