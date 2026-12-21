import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { captureExpense } from '../expenses/actions';
import { useI18n } from '../i18n';
import { HEADER_MAX_SCALE, useTheme } from '../theme';
import { Banner, Button } from '../ui/components';

export default function Capture() {
  const db = useSQLiteContext();
  const { t } = useI18n();
  const { colors } = useTheme();
  const camera = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [ready, setReady] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const close = (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.back()}
      hitSlop={12}
      style={styles.closeButton}
      testID="close-capture"
    >
      <Text maxFontSizeMultiplier={HEADER_MAX_SCALE} style={[styles.close, { color: permission?.granted && !unavailable ? '#FFFFFF' : colors.primary }]}>
        {t('expense.cancel')}
      </Text>
    </Pressable>
  );

  if (!permission) return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  if (!permission.granted) {
    return (
      <SafeAreaView style={[styles.message, { backgroundColor: colors.background }]}>
        {close}
        <View style={styles.messageBody}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
            {t('capture.permissionTitle')}
          </Text>
          <Text style={[styles.body, { color: colors.muted }]}>{t('capture.permissionBody')}</Text>
          {permission.canAskAgain ? (
            <Button label={t('capture.permissionGrant')} onPress={() => void requestPermission()} />
          ) : (
            <Button label={t('capture.permissionSettings')} onPress={() => void Linking.openSettings()} />
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (unavailable) {
    return (
      <SafeAreaView style={[styles.message, { backgroundColor: colors.background }]}>
        {close}
        <View style={styles.messageBody}>
          <Banner tone="warning">{t('capture.unavailable')}</Banner>
        </View>
      </SafeAreaView>
    );
  }

  const shoot = async () => {
    if (!camera.current || saving) return;
    setSaving(true);
    setFailed(false);
    try {
      // Quality 0.7 keeps a receipt legible at about a fifth of the full-quality size.
      const picture = await camera.current.takePictureAsync({ quality: 0.7, exif: false });
      const expense = await captureExpense(db, picture.uri);
      router.replace({ pathname: '/expense/[id]', params: { id: expense.id } });
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <View style={styles.camera}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        onCameraReady={() => setReady(true)}
        onMountError={() => setUnavailable(true)}
      />
      <SafeAreaView style={styles.overlay} pointerEvents="box-none">
        <View style={styles.topBar}>{close}</View>
        <View style={styles.bottomBar}>
          {failed ? <Banner tone="warning">{t('capture.error')}</Banner> : null}
          <Button
            label={saving ? t('capture.saving') : t('capture.shutter')}
            busy={saving}
            disabled={!ready}
            onPress={() => void shoot()}
            testID="shutter"
          />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  camera: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1, justifyContent: 'space-between', padding: 16 },
  topBar: { alignSelf: 'flex-start', backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, padding: 10 },
  bottomBar: { gap: 12, width: '100%', maxWidth: 480, alignSelf: 'center' },
  close: { fontSize: 17, fontWeight: '600' },
  closeButton: { alignSelf: 'flex-start' },
  message: { flex: 1, padding: 16 },
  messageBody: { flex: 1, justifyContent: 'center', gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  title: { fontSize: 22, fontWeight: '700' },
  body: { fontSize: 17, lineHeight: 24 },
});
