import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { getExpense, updateExpense } from '../../db/expenses';
import { monthFirst } from '../../domain/dates';
import { corrections, type Expense, type FieldError } from '../../domain/expense';
import { fieldsFromForm, formFromFields, type ExpenseForm, type FormErrors } from '../../domain/form';
import { removeExpense } from '../../expenses/actions';
import { useI18n, type MessageKey } from '../../i18n';
import { photoSource } from '../../storage/photos';
import { useTheme } from '../../theme';
import { Banner, Button, Field } from '../../ui/components';

const PAGE_RATIO = 1 / Math.SQRT2; // A4 and most receipts photographed flat
const WIDE = 700;

/**
 * An explicit size: a photo loaded from a file has no size until it is decoded, and would
 * otherwise be laid out with no height. On a phone it leaves room for the first fields;
 * beside the form, on a tablet, it can be tall.
 */
function photoSize(windowWidth: number, windowHeight: number): { width: number; height: number } {
  const content = Math.min(windowWidth, 1100) - 32;
  const width = windowWidth >= WIDE ? (content - 16) / 2 : content;
  const maxHeight = windowWidth >= WIDE ? Math.min(720, windowHeight - 160) : windowHeight * 0.45;
  const height = Math.min(width / PAGE_RATIO, maxHeight);
  return { width, height };
}

const ERROR_KEYS: Record<FieldError, MessageKey> = {
  required: 'expense.errorRequired',
  amount: 'expense.errorAmount',
  date: 'expense.errorDate',
  currency: 'expense.errorCurrency',
  taxAboveTotal: 'expense.errorTaxAboveTotal',
};

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const window = useWindowDimensions();
  const [expense, setExpense] = useState<Expense | null | undefined>(undefined);
  const [form, setForm] = useState<ExpenseForm | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Error | null>(null);

  // Handed to the root layout's error boundary, which shows it with a retry button.
  if (failure) throw failure;

  useEffect(() => {
    let live = true;
    getExpense(db, id)
      .then((found) => {
        if (!live) return;
        setForm(found ? formFromFields(found, formatLocale) : null);
        setExpense(found);
      })
      .catch((error: unknown) => {
        if (live) setFailure(error instanceof Error ? error : new Error(String(error)));
      });
    return () => {
      live = false;
    };
  }, [db, id, formatLocale]);

  if (!expense || form === null) {
    return expense === null ? (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.muted, fontSize: 17 }}>{t('expense.notFound')}</Text>
      </View>
    ) : (
      <View style={{ flex: 1, backgroundColor: colors.background }} />
    );
  }

  const set = (key: keyof ExpenseForm) => (value: string) => {
    setForm({ ...form, [key]: value });
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  };
  const errorText = (key: keyof ExpenseForm) => {
    const error = errors[key];
    return error ? t(ERROR_KEYS[error]) : undefined;
  };

  const save = async (mode: 'confirm' | 'later') => {
    const { fields, errors: found } = fieldsFromForm(form, formatLocale, mode);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await updateExpense(db, expense.id, fields, mode === 'confirm' ? 'confirmed' : 'review');
      router.back();
    } catch (error) {
      console.warn(error);
      Alert.alert(t('error.title'), t('error.body'));
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = () => {
    Alert.alert(t('expense.deleteTitle'), t('expense.deleteBody'), [
      { text: t('expense.cancel'), style: 'cancel' },
      {
        text: t('expense.delete'),
        style: 'destructive',
        onPress: () =>
          void removeExpense(db, expense).then(
            () => router.back(),
            (error: unknown) => {
              console.warn(error);
              Alert.alert(t('error.title'), t('error.body'));
            },
          ),
      },
    ]);
  };

  const photo = expense.photo ? photoSource(expense.photo) : null;
  const notice =
    expense.source === 'sample'
      ? t('expense.demoSample')
      : expense.extraction
        ? t('expense.demoCapture')
        : t('expense.manual');

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.columns}>
          {photo ? (
            <Image
              accessibilityLabel={t('expense.photo')}
              accessibilityIgnoresInvertColors
              source={photo}
              style={[styles.photo, { borderColor: colors.border }, photoSize(window.width, window.height)]}
              resizeMode="contain"
            />
          ) : null}
          <View style={styles.form}>
            <Banner>{notice}</Banner>
            {corrections(expense.extraction).map((text) => (
              <Banner key={text} tone="warning">
                {t('expense.correction', { text })}
              </Banner>
            ))}
            <Field label={t('expense.merchant')} value={form.merchant} onChangeText={set('merchant')} error={errorText('merchant')} testID="field-merchant" />
            <Field
              label={t('expense.date')}
              value={form.issueDate}
              onChangeText={set('issueDate')}
              placeholder={t('expense.datePlaceholder', { order: monthFirst(formatLocale) ? 'monthFirst' : 'dayFirst' })}
              keyboardType="numbers-and-punctuation"
              error={errorText('issueDate')}
              testID="field-date"
            />
            <Field label={t('expense.total')} value={form.total} onChangeText={set('total')} keyboardType="decimal-pad" error={errorText('total')} testID="field-total" />
            <Field label={t('expense.tax')} value={form.taxTotal} onChangeText={set('taxTotal')} keyboardType="decimal-pad" error={errorText('taxTotal')} testID="field-tax" />
            <Field
              label={t('expense.currency')}
              value={form.currency}
              onChangeText={(v) => set('currency')(v.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={3}
              error={errorText('currency')}
              testID="field-currency"
            />
            <Field label={t('expense.number')} value={form.number} onChangeText={set('number')} autoCorrect={false} error={errorText('number')} />
            <Field label={t('expense.note')} value={form.note} onChangeText={set('note')} multiline error={errorText('note')} />
            <View style={styles.buttons}>
              <Button label={t('expense.confirm')} busy={saving} onPress={() => void save('confirm')} testID="confirm" />
              <Button label={t('expense.saveLater')} kind="secondary" disabled={saving} onPress={() => void save('later')} testID="save-later" />
              <Button label={t('expense.delete')} kind="danger" disabled={saving} onPress={confirmDelete} testID="delete" />
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { padding: 16, paddingBottom: 48 },
  // Side by side when there is room (tablets, landscape), stacked otherwise.
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, maxWidth: 1100, width: '100%', alignSelf: 'center', alignItems: 'flex-start' },
  photo: { borderRadius: 12, borderWidth: 1, backgroundColor: '#fff' },
  form: { flexGrow: 1, flexBasis: WIDE / 2 - 32, gap: 14 },
  buttons: { gap: 10, marginTop: 8 },
});
