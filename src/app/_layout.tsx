import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type ErrorBoundaryProps } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DATABASE_NAME, migrate } from '../db/database';
import { I18nProvider, useI18n } from '../i18n';
import { useTheme } from '../theme';
import { Button } from '../ui/components';

function Screens() {
  const { t } = useI18n();
  const { dark, colors } = useTheme();
  const base = dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider
      value={{
        ...base,
        colors: {
          ...base.colors,
          primary: colors.primary,
          background: colors.background,
          card: colors.surface,
          text: colors.text,
          border: colors.border,
        },
      }}
    >
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerTintColor: colors.primary, headerTitleStyle: { color: colors.text } }}>
        <Stack.Screen name="index" options={{ title: t('list.title') }} />
        <Stack.Screen name="capture" options={{ title: t('capture.title'), presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="expense/[id]" options={{ title: t('expense.title') }} />
        <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SQLiteProvider databaseName={DATABASE_NAME} onInit={migrate}>
          <Screens />
        </SQLiteProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}

/** Rendered in place of the root layout, so outside its providers: it brings its own. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  return (
    <I18nProvider>
      <ErrorScreen {...props} />
    </I18nProvider>
  );
}

function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const { t } = useI18n();
  const { colors } = useTheme();
  return (
    <View style={[styles.error, { backgroundColor: colors.background }]}>
      <Text accessibilityRole="header" style={[styles.errorTitle, { color: colors.text }]}>
        {t('error.title')}
      </Text>
      <Text style={{ color: colors.muted, fontSize: 17 }}>{t('error.body')}</Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{error.message}</Text>
      <Button label={t('error.retry')} onPress={() => void retry()} />
    </View>
  );
}

const styles = StyleSheet.create({
  error: { flex: 1, justifyContent: 'center', padding: 24, gap: 16 },
  errorTitle: { fontSize: 22, fontWeight: '700' },
});
