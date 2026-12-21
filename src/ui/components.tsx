import type { ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
  type GestureResponderEvent,
} from 'react-native';

import { BUTTON_MAX_SCALE, useTheme } from '../theme';

type ButtonKind = 'primary' | 'secondary' | 'danger';

/** A full-width button; its height grows with the text size, never clipping the label. */
export function Button({
  label,
  onPress,
  kind = 'primary',
  busy = false,
  disabled = false,
  testID,
}: {
  label: string;
  onPress: (event: GestureResponderEvent) => void;
  kind?: ButtonKind;
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const background = kind === 'primary' ? colors.primary : colors.surface;
  const foreground =
    kind === 'primary' ? colors.onPrimary : kind === 'danger' ? colors.danger : colors.primary;
  const inactive = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: background,
          borderColor: kind === 'primary' ? background : colors.border,
          opacity: inactive ? 0.6 : pressed ? 0.8 : 1,
        },
      ]}
    >
      {busy ? <ActivityIndicator color={foreground} /> : null}
      <Text maxFontSizeMultiplier={BUTTON_MAX_SCALE} style={[styles.buttonLabel, { color: foreground }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A notice above content: demo mode, a handwritten correction, a hint. */
export function Banner({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' }) {
  const { colors } = useTheme();
  const warning = tone === 'warning';
  return (
    <View
      accessible={warning}
      accessibilityRole={warning ? 'alert' : undefined}
      style={[
        styles.banner,
        {
          backgroundColor: warning ? colors.warningSurface : colors.surface,
          borderColor: warning ? colors.warning : colors.border,
        },
      ]}
    >
      <Text style={[styles.bannerText, { color: warning ? colors.warning : colors.muted }]}>{children}</Text>
    </View>
  );
}

/** A labelled text field with its error below, both read by screen readers. */
export function Field({
  label,
  error,
  ...input
}: { label: string; error?: string; ref?: Ref<TextInputInstance> } & Omit<TextInputProps, 'style'>) {
  const { colors, dark } = useTheme();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.muted }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={error}
        keyboardAppearance={dark ? 'dark' : 'light'}
        placeholderTextColor={colors.muted}
        style={[
          styles.input,
          {
            color: colors.text,
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : colors.border,
          },
        ]}
        {...input}
      />
      {error ? <Text style={[styles.error, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  buttonLabel: { fontSize: 17, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  banner: { borderRadius: 12, borderWidth: 1, padding: 12 },
  bannerText: { fontSize: 15, lineHeight: 21 },
  field: { gap: 6 },
  fieldLabel: { fontSize: 15, fontWeight: '500' },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 17,
  },
  error: { fontSize: 14 },
});
