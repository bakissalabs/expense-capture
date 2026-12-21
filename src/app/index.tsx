import { Link, router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listExpenses } from '../db/expenses';
import { getApiUrl, getDemoMode } from '../db/settings';
import { formatDate } from '../domain/dates';
import { shownStatus, type Expense, type ShownStatus } from '../domain/expense';
import { formatAmount } from '../domain/money';
import { addSampleExpense } from '../expenses/actions';
import { anchorOf, shareCsv, type Anchor } from '../export/share';
import { useI18n, type MessageKey } from '../i18n';
import { photoSource, photoUri } from '../storage/photos';
import { apiFor } from '../sync/client';
import { syncLabel } from '../sync/labels';
import { platformStatus } from '../sync/texts';
import { isMoving, syncAll } from '../sync/sync';
import { HEADER_MAX_SCALE, useTheme } from '../theme';
import { Banner, Button } from '../ui/components';

// A failed sync is stored on each receipt; what still escapes must not replace the list.
const warn = (error: unknown) => console.warn(error);

/** How often the list asks the server again while it reads or sends a receipt. */
const POLL_MS = 5000;
/** How often while only the platform has something left to do. */
const PLATFORM_POLL_MS = 30_000;

/** Still being sent or read, rather than waiting on the platform. */
const isReading = (expense: Expense) => expense.sync === 'upload' || expense.extraction?.status !== 'submitted';

/**
 * From this text size on, the photo goes above the name, the amount under it, and the buttons
 * scroll with the list: side by side, or pinned to the bottom, they leave no room for the
 * receipts.
 */
const LARGE_TEXT = 1.5;

const STATUS_KEYS: Record<ShownStatus, MessageKey> = {
  review: 'status.review',
  accepted: 'status.accepted',
  confirmed: 'status.confirmed',
};

function ExpenseRow({ expense, large }: { expense: Expense; large: boolean }) {
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const shown = shownStatus(expense);
  const review = shown === 'review';
  const title = expense.merchant || t('list.unnamed');
  const date = expense.issueDate ? formatDate(expense.issueDate, formatLocale) : t('list.noDate');
  const amount = formatAmount(expense.total, expense.currency, formatLocale);
  const status = t(STATUS_KEYS[shown]);
  const sync = syncLabel(expense);
  const syncText = sync
    ? t(sync.key, sync.platform ? { ...sync.values, status: platformStatus(sync.platform, t) } : sync.values)
    : null;
  const source = expense.photo ? photoSource(expense.photo) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, date, amount, status, syncText].filter(Boolean).join(', ')}
      onPress={() => router.push({ pathname: '/expense/[id]', params: { id: expense.id } })}
      style={({ pressed }) => [
        styles.row,
        large ? styles.rowStacked : null,
        { backgroundColor: colors.surface, borderColor: colors.border, opacity: pressed ? 0.8 : 1 },
      ]}
      testID={`expense-${expense.id}`}
    >
      {source ? (
        <Image source={source} style={styles.thumb} resizeMode="cover" accessibilityIgnoresInvertColors />
      ) : (
        <View style={[styles.thumb, { backgroundColor: colors.border }]} />
      )}
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        <Text style={{ color: colors.muted, fontSize: 15 }}>{date}</Text>
        <Text style={{ color: review ? colors.warning : colors.success, fontSize: 14, fontWeight: '600' }}>
          {status}
        </Text>
        {syncText ? (
          <Text style={{ color: sync?.warning ? colors.warning : colors.muted, fontSize: 14 }}>{syncText}</Text>
        ) : null}
        {large && amount ? <Text style={[styles.amountBelow, { color: colors.text }]}>{amount}</Text> : null}
      </View>
      {!large && amount ? <Text style={[styles.amount, { color: colors.text }]}>{amount}</Text> : null}
    </Pressable>
  );
}

export default function ExpenseList() {
  const db = useSQLiteContext();
  const { t } = useI18n();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const large = useWindowDimensions().fontScale >= LARGE_TEXT;
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [demo, setDemo] = useState(true);
  const [server, setServer] = useState<string | null>(null);
  const [apiValid, setApiValid] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [focused, setFocused] = useState(false);
  const [adding, setAdding] = useState(false);
  const [failure, setFailure] = useState<Error | null>(null);
  const live = useRef(false);

  const load = useCallback(async () => {
    const [list, demoMode, url] = await Promise.all([listExpenses(db), getDemoMode(db), getApiUrl(db, Platform.OS)]);
    if (!live.current) return;
    setExpenses(list);
    setDemo(demoMode);
    setServer(url);
  }, [db]);

  const fail = useCallback((error: unknown) => {
    if (live.current) setFailure(error instanceof Error ? error : new Error(String(error)));
  }, []);

  /** Sends what waits, follows what the server holds, then shows the result. */
  const sync = useCallback(
    async (quiet: boolean, only?: (expense: Expense) => boolean) => {
      if (await getDemoMode(db)) return;
      const api = await apiFor(db);
      if (live.current) setApiValid(api !== null);
      if (!api) return;
      if (!quiet && live.current) setSyncing(true);
      try {
        await syncAll(db, api, photoUri, only);
      } finally {
        if (live.current) setSyncing(false);
      }
      await load();
    },
    [db, load],
  );

  useFocusEffect(
    useCallback(() => {
      live.current = true;
      setFocused(true);
      load()
        .then(() => sync(true).catch(warn), fail);
      return () => {
        live.current = false;
        setFocused(false);
      };
    }, [load, sync, fail]),
  );

  const moving = expenses.filter(isMoving);
  // A platform can take days to close an invoice: asked less often than a reading in progress.
  const pollMs = moving.length === 0 ? null : moving.some(isReading) ? POLL_MS : PLATFORM_POLL_MS;
  useEffect(() => {
    if (!focused || pollMs === null) return;
    const timer = setInterval(() => void sync(true, isMoving).catch(warn), pollMs);
    return () => clearInterval(timer);
  }, [focused, pollMs, sync]);

  const exportCsv = async (anchor: Anchor) => {
    try {
      if (!(await shareCsv(expenses, anchor))) Alert.alert(t('list.export'), t('list.exportUnavailable'));
    } catch (error) {
      console.warn(error);
      Alert.alert(t('error.title'), t('error.body'));
    }
  };

  const addSample = async () => {
    setAdding(true);
    try {
      const expense = await addSampleExpense(db);
      void sync(true).catch(warn);
      router.push({ pathname: '/expense/[id]', params: { id: expense.id } });
    } catch (error) {
      console.warn(error);
      Alert.alert(t('error.title'), t('error.body'));
    } finally {
      setAdding(false);
    }
  };

  // Handed to the error boundary: an empty list would look like lost receipts.
  if (failure) throw failure;

  const toCheck = expenses.filter((e) => shownStatus(e) === 'review').length;
  const waiting = expenses.filter((e) => e.sync === 'upload').length;

  const actions = (
    <View
      style={[
        styles.actions,
        large
          ? { paddingTop: 8, paddingHorizontal: 0 }
          : {
              paddingBottom: Math.max(insets.bottom, 16),
              borderTopWidth: StyleSheet.hairlineWidth,
              borderColor: colors.border,
              backgroundColor: colors.background,
            },
      ]}
    >
      <Button label={t('list.capture')} onPress={() => router.push('/capture')} testID="capture" />
      {/* Outside demo mode too: the server reads the sample invoice, which a simulator's camera cannot show it. */}
      <Button
        label={t('list.sample')}
        kind="secondary"
        busy={adding}
        onPress={() => void addSample()}
        testID="add-sample"
      />
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Link href="/settings" asChild>
              <Pressable accessibilityRole="button" hitSlop={12} testID="open-settings">
                <Text maxFontSizeMultiplier={HEADER_MAX_SCALE} style={{ color: colors.primary, fontSize: 17 }}>
                  {t('list.settings')}
                </Text>
              </Pressable>
            </Link>
          ),
        }}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        data={expenses}
        keyExtractor={(e) => e.id}
        renderItem={({ item }) => <ExpenseRow expense={item} large={large} />}
        contentContainerStyle={[styles.list, large ? { paddingBottom: Math.max(insets.bottom, 16) } : null]}
        refreshControl={
          demo ? undefined : <RefreshControl refreshing={syncing} onRefresh={() => void sync(false).catch(warn)} />
        }
        ListFooterComponent={large ? actions : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            {demo ? <Banner>{t('list.demoBanner')}</Banner> : null}
            {!demo && !apiValid ? <Banner tone="warning">{t('list.apiInvalid')}</Banner> : null}
            {!demo && apiValid ? (
              <View style={[styles.server, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={{ color: colors.muted, fontSize: 15 }}>
                  {[server ? t('list.syncServer', { url: server }) : null, waiting > 0 ? t('list.syncWaiting', { count: waiting }) : null]
                    .filter(Boolean)
                    .join('\n')}
                </Text>
                <Button
                  label={syncing ? t('list.syncing') : t('list.syncNow')}
                  kind="secondary"
                  busy={syncing}
                  onPress={() => void sync(false).catch(warn)}
                  testID="sync-now"
                />
              </View>
            ) : null}
            {expenses.length > 0 ? (
              <View style={[styles.countRow, large ? styles.countRowStacked : null]}>
                <Text style={{ color: colors.muted, fontSize: 15, flexShrink: 1 }}>
                  {toCheck > 0
                    ? t('list.summary', {
                        receipts: t('list.count', { count: expenses.length }),
                        toCheck: t('list.toCheck', { count: toCheck }),
                      })
                    : t('list.count', { count: expenses.length })}
                </Text>
                <Pressable accessibilityRole="button" hitSlop={12} onPress={(event) => void exportCsv(anchorOf(event))} testID="export-csv">
                  <Text style={{ color: colors.primary, fontSize: 15, fontWeight: '600' }}>{t('list.export')}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text accessibilityRole="header" style={[styles.emptyTitle, { color: colors.text }]}>
              {t('list.emptyTitle')}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.muted }]}>{t('list.emptyBody')}</Text>
          </View>
        }
      />
      {large ? null : actions}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { padding: 16, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { gap: 12 },
  countRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  countRowStacked: { flexDirection: 'column', alignItems: 'flex-start', gap: 8 },
  server: { borderRadius: 14, borderWidth: 1, padding: 12, gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  thumb: { width: 56, height: 72, borderRadius: 8 },
  // The photo goes above the text, which then has the whole width for long names and amounts.
  rowStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  rowText: { flex: 1, gap: 2, alignSelf: 'stretch' },
  rowTitle: { fontSize: 17, fontWeight: '600' },
  amount: { fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'], maxWidth: '45%', textAlign: 'right' },
  amountBelow: { fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
  empty: { paddingVertical: 48, gap: 8, alignItems: 'center' },
  emptyTitle: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  emptyBody: { fontSize: 17, textAlign: 'center', lineHeight: 24 },
  actions: {
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
});
