import { router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type TextInputInstance,
} from 'react-native';

import { getExpense, updateExpense } from '../../db/expenses';
import { getDemoMode } from '../../db/settings';
import { maskDate, monthFirst } from '../../domain/dates';
import { corrections, shownStatus, type Expense, type FieldError } from '../../domain/expense';
import { fieldsFromForm, formFromFields, type ExpenseForm, type FormErrors } from '../../domain/form';
import { removeExpense } from '../../expenses/actions';
import { anchorOf, shareFacturx, type Anchor } from '../../export/share';
import type { ExtractionApi } from '../../extraction/api';
import { useI18n, type I18n, type MessageKey } from '../../i18n';
import { photoSource, photoUri } from '../../storage/photos';
import { apiFor } from '../../sync/client';
import { allowResend, isMoving, NOTE_MAX, syncExpense } from '../../sync/sync';
import { platformStatus, serverText } from '../../sync/texts';
import { useTheme } from '../../theme';
import { Banner, Button, Field } from '../../ui/components';

/** How often the receipt asks the server again while it is being read or sent. */
const POLL_MS = 4000;

/** The first notice above the fields: where they come from. */
function originNotice(expense: Expense, t: I18n['t']): string {
  const e = expense.extraction;
  if (expense.sync === 'none') {
    if (expense.source === 'sample' && e) return t('expense.demoSample');
    return e ? t('expense.demoCapture') : t('expense.manual');
  }
  if (expense.sync === 'upload' || !e) {
    return expense.syncError?.kind === 'network' ? t('expense.apiOffline') : t('expense.apiUpload');
  }
  if (e.status === 'queued' || e.status === 'extracting') return t('expense.apiReading');
  if (!e.fields) return t('expense.apiFailed');
  if (shownStatus(expense) === 'accepted') return t('expense.apiAccepted');
  if (!e.model) return t('expense.apiReadUnknown');
  return t('expense.apiRead', { model: e.provider ? `${e.model} (${e.provider})` : e.model });
}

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

/** The fields in the order Next walks through them. */
const FIELD_ORDER = ['merchant', 'issueDate', 'total', 'taxTotal', 'currency', 'number', 'note'] as const;
type FieldKey = (typeof FIELD_ORDER)[number];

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
  const headerHeight = useHeaderHeight();
  const window = useWindowDimensions();
  const [expense, setExpense] = useState<Expense | null | undefined>(undefined);
  const [stored, setStored] = useState<ExpenseForm | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [api, setApi] = useState<ExtractionApi | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  // The inputs, for Next to move the focus: filled by their ref callbacks, never read while
  // rendering.
  const [inputs] = useState(() => new Map<FieldKey, TextInputInstance>());
  // Fields the user has typed in are never replaced by what the server reads meanwhile; the
  // others take it.
  const [typed, setTyped] = useState<Partial<ExpenseForm>>({});
  const form = stored && { ...stored, ...typed };

  const show = useCallback(
    (found: Expense | null) => {
      setStored(found ? formFromFields(found, formatLocale) : null);
      setExpense(found);
    },
    [formatLocale],
  );

  useEffect(() => {
    let live = true;
    getExpense(db, id)
      .then(async (found) => {
        if (!live) return;
        show(found);
        // Demo mode sends nothing, not even a receipt that was waiting from before.
        if (!found || found.sync === 'none' || (await getDemoMode(db))) return;
        const client = await apiFor(db);
        if (live) setApi(client);
      })
      .catch((error: unknown) => {
        if (live) setFailure(error instanceof Error ? error : new Error(String(error)));
      });
    return () => {
      live = false;
    };
  }, [db, id, show]);

  const moving = expense ? isMoving(expense) : false;
  useEffect(() => {
    if (!api || !expense || !moving) return;
    let live = true;
    const step = () =>
      syncExpense(db, api, expense, photoUri)
        .then(() => getExpense(db, id))
        .then((found) => {
          if (live) show(found);
        })
        .catch((error: unknown) => console.warn(error));
    const timer = setInterval(() => void step(), POLL_MS);
    void step();
    return () => {
      live = false;
      clearInterval(timer);
    };
    // `expense` changes on every load; restart only when it starts or stops moving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, moving, db, id, show]);

  // Handed to the root layout's error boundary, which shows it with a retry button.
  if (failure) throw failure;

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
    setTyped({ ...typed, [key]: value });
    if (errors[key]) setErrors({ ...errors, [key]: undefined });
  };
  const focusAfter = (key: FieldKey) => {
    const following = FIELD_ORDER[FIELD_ORDER.indexOf(key) + 1];
    const input = following ? inputs.get(following) : undefined;
    if (input) input.focus();
    else Keyboard.dismiss();
  };
  /**
   * Every field but the note has a Next key, the number pads too (iOS draws it beside them):
   * it moves to the following field, so a total is never a dead end.
   */
  const walk = (key: FieldKey) => ({
    ref: (input: TextInputInstance | null) => {
      if (input) inputs.set(key, input);
      else inputs.delete(key);
    },
    ...(key === 'note'
      ? {}
      : { returnKeyType: 'next' as const, submitBehavior: 'submit' as const, onSubmitEditing: () => focusAfter(key) }),
  });
  const errorText = (key: keyof ExpenseForm) => {
    const error = errors[key];
    return error ? t(ERROR_KEYS[error]) : undefined;
  };

  const save = async (mode: 'confirm' | 'later') => {
    // The keyboard would hide the errors, which sit under the fields above the buttons.
    Keyboard.dismiss();
    const { fields, errors: found } = fieldsFromForm(form, formatLocale, mode);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setSaving(true);
    try {
      await updateExpense(db, expense.id, fields, mode === 'confirm' ? 'confirmed' : 'review');
      // A confirmation answers the server's review: sent now if the server can be reached,
      // otherwise at the next sync.
      if (api && expense.sync === 'remote') {
        void getExpense(db, expense.id)
          .then((saved) => (saved ? syncExpense(db, api, saved, photoUri) : undefined))
          .catch((error: unknown) => console.warn(error));
      }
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
  const extraction = expense.extraction;
  const fromServer = expense.sync !== 'none' && extraction !== null;
  const facturx = api && extraction ? api.facturxUrl(extraction) : null;

  const resend = async () => {
    try {
      await allowResend(db, expense);
      const saved = await getExpense(db, expense.id);
      show(saved);
      if (api && saved) await syncExpense(db, api, saved, photoUri);
      show(await getExpense(db, expense.id));
    } catch (error) {
      console.warn(error);
      Alert.alert(t('error.title'), t('error.body'));
    }
  };

  const share = async (anchor: Anchor) => {
    if (!facturx || !extraction) return;
    setSharing(true);
    try {
      if (!(await shareFacturx(facturx, extraction.fields?.number || extraction.id, anchor))) {
        Alert.alert(t('expense.facturx'), t('list.exportUnavailable'));
      }
    } catch (error) {
      console.warn(error);
      Alert.alert(t('error.title'), t('error.body'));
    } finally {
      setSharing(false);
    }
  };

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
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        // Scrolling puts the keyboard away, the number pads included, which have no Done key.
        keyboardDismissMode="on-drag"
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
            <Banner>{originNotice(expense, t)}</Banner>
            {expense.syncError?.kind === 'unsure' ? (
              <>
                <Banner tone="warning">{t('expense.apiUnsure')}</Banner>
                <Button label={t('expense.sendAgain')} kind="secondary" onPress={() => void resend()} testID="send-again" />
              </>
            ) : null}
            {expense.syncError?.kind === 'refused' ? (
              <Banner tone="warning">
                {expense.syncError.detail
                  ? t('expense.apiRefused', { detail: serverText(expense.syncError.detail, t) })
                  : t('expense.apiRefusedNoDetail')}
              </Banner>
            ) : null}
            {fromServer && extraction.status === 'review' && extraction.review_reasons.length > 0 ? (
              <Banner tone="warning">{t('expense.apiReview', { reasons: extraction.review_reasons.map((reason) => serverText(reason, t)).join('; ') })}</Banner>
            ) : null}
            {fromServer && extraction.pa_status ? (
              <Banner>{t('expense.platform', { status: platformStatus(extraction.pa_status, t) })}</Banner>
            ) : null}
            {facturx ? (
              <Button label={t('expense.facturx')} kind="secondary" busy={sharing} onPress={(event) => void share(anchorOf(event))} testID="share-facturx" />
            ) : null}
            {corrections(expense.extraction).map((text) => (
              <Banner key={text} tone="warning">
                {t('expense.correction', { text })}
              </Banner>
            ))}
            <Field {...walk('merchant')} label={t('expense.merchant')} value={form.merchant} onChangeText={set('merchant')} error={errorText('merchant')} testID="field-merchant" />
            <Field
              {...walk('issueDate')}
              label={t('expense.date')}
              value={form.issueDate}
              onChangeText={(v) => set('issueDate')(maskDate(v))}
              placeholder={t('expense.datePlaceholder', { order: monthFirst(formatLocale) ? 'monthFirst' : 'dayFirst' })}
              keyboardType="number-pad"
              maxLength={10}
              error={errorText('issueDate')}
              testID="field-date"
            />
            <Field {...walk('total')} label={t('expense.total')} value={form.total} onChangeText={set('total')} keyboardType="decimal-pad" error={errorText('total')} testID="field-total" />
            <Field {...walk('taxTotal')} label={t('expense.tax')} value={form.taxTotal} onChangeText={set('taxTotal')} keyboardType="decimal-pad" error={errorText('taxTotal')} testID="field-tax" />
            <Field
              {...walk('currency')}
              label={t('expense.currency')}
              value={form.currency}
              onChangeText={(v) => set('currency')(v.toUpperCase())}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={3}
              error={errorText('currency')}
              testID="field-currency"
            />
            <Field {...walk('number')} label={t('expense.number')} value={form.number} onChangeText={set('number')} autoCorrect={false} error={errorText('number')} testID="field-number" />
            <Field {...walk('note')} label={t('expense.note')} value={form.note} onChangeText={set('note')} multiline maxLength={NOTE_MAX} error={errorText('note')} />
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
