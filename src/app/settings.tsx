import Constants from 'expo-constants';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Platform, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { getApiUrl, getDemoMode, setApiUrl, setDemoMode } from '../db/settings';
import { createApi, normalizeBaseUrl } from '../extraction/api';
import { uploadFile } from '../extraction/upload';
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { Banner, Button, Field } from '../ui/components';

type Test = { state: 'idle' | 'testing' } | { state: 'ok'; dataset: string } | { state: 'failed' };

export default function Settings() {
  const db = useSQLiteContext();
  const { t } = useI18n();
  const { colors } = useTheme();
  const [demo, setDemo] = useState<boolean | null>(null);
  const [url, setUrl] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [test, setTest] = useState<Test>({ state: 'idle' });

  useEffect(() => {
    getDemoMode(db).then(setDemo, (error: unknown) => {
      console.warn(error);
      setDemo(true);
    });
    getApiUrl(db, Platform.OS).then(setUrl, (error: unknown) => console.warn(error));
  }, [db]);

  const toggle = (on: boolean) => {
    setDemo(on);
    setDemoMode(db, on).catch((error: unknown) => {
      console.warn(error);
      setDemo(!on);
      Alert.alert(t('error.title'), t('error.body'));
    });
  };

  const saveAndTest = async () => {
    const base = normalizeBaseUrl(url);
    setInvalid(base === null);
    if (base === null) return;
    setUrl(base);
    setTest({ state: 'testing' });
    try {
      await setApiUrl(db, base);
    } catch (error) {
      console.warn(error);
      setTest({ state: 'idle' });
      Alert.alert(t('error.title'), t('error.body'));
      return;
    }
    try {
      const { dataset } = await createApi(base, uploadFile).health();
      setTest({ state: 'ok', dataset });
    } catch (error) {
      console.warn(error);
      setTest({ state: 'failed' });
    }
  };

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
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
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Field
          label={t('settings.server')}
          value={url}
          onChangeText={(value) => {
            setUrl(value);
            setInvalid(false);
            setTest({ state: 'idle' });
          }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          // An address is replaced whole far more often than edited.
          selectTextOnFocus
          error={invalid ? t('settings.serverInvalid') : undefined}
          testID="server-url"
        />
        <Text style={[styles.help, { color: colors.muted }]}>{t('settings.serverHelp')}</Text>
        <Button
          label={t('settings.test')}
          kind="secondary"
          busy={test.state === 'testing'}
          onPress={() => void saveAndTest()}
          testID="server-test"
        />
        {test.state === 'ok' ? <Banner>{t('settings.testOk', { dataset: test.dataset })}</Banner> : null}
        {test.state === 'failed' ? <Banner tone="warning">{t('settings.testFailed')}</Banner> : null}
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
  card: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  label: { fontSize: 17, fontWeight: '600', flexShrink: 1 },
  help: { fontSize: 15, lineHeight: 21 },
});
