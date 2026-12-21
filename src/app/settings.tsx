import Constants from 'expo-constants';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { getDemoMode, setDemoMode } from '../db/settings';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';

export default function Settings() {
  const db = useSQLiteContext();
  const { t } = useI18n();
  const { colors } = useTheme();
  const [demo, setDemo] = useState<boolean | null>(null);

  useEffect(() => {
    getDemoMode(db).then(setDemo, (error: unknown) => {
      console.warn(error);
      setDemo(true);
    });
  }, [db]);

  const toggle = (on: boolean) => {
    setDemo(on);
    setDemoMode(db, on).catch((error: unknown) => {
      console.warn(error);
      setDemo(!on);
      Alert.alert(t('error.title'), t('error.body'));
    });
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.switchRow}>
          <Text style={[styles.label, { color: colors.text }]}>
            {t('settings.demo')}
          </Text>
          <Switch
            accessibilityLabel={t('settings.demo')}
            accessibilityHint={t('settings.demoHelp')}
            value={demo ?? true}
            disabled={demo === null}
            onValueChange={toggle}
            testID="demo-switch"
          />
        </View>
        <Text style={[styles.help, { color: colors.muted }]}>{t('settings.demoHelp')}</Text>
      </View>
      <Text style={[styles.help, { color: colors.muted }]}>{t('settings.storage')}</Text>
      <Text style={[styles.help, { color: colors.muted }]}>
        {t('settings.version', { version: Constants.expoConfig?.version ?? '' })}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, maxWidth: 720, width: '100%', alignSelf: 'center' },
  card: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  help: { fontSize: 15, lineHeight: 21 },
});
