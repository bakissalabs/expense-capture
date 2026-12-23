import { useHeaderHeight } from 'expo-router/react-navigation';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, type StyleProp, type ViewStyle } from 'react-native';

import { useTheme } from '../theme';

/** A scrolling screen under the navigation header, whose fields stay above the keyboard. */
export function FormScreen({ children, contentStyle }: { children: ReactNode; contentStyle: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const headerHeight = useHeaderHeight();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      // Android too: edge to edge, the window no longer shrinks for the keyboard.
      behavior="padding"
      // The screen starts below Android's opaque header, but runs under iOS's translucent one.
      keyboardVerticalOffset={Platform.OS === 'android' ? headerHeight : 0}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={contentStyle}
        keyboardShouldPersistTaps="handled"
        // Scrolling puts the keyboard away, the number pads included, which have no Done key.
        keyboardDismissMode="on-drag"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
