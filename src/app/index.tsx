import { Link, router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listExpenses } from '../db/expenses';
import { getDemoMode } from '../db/settings';
import { formatDate } from '../domain/dates';
import type { Expense } from '../domain/expense';
import { formatAmount } from '../domain/money';
import { addSampleExpense } from '../expenses/actions';
import { useI18n } from '../i18n';
import { photoSource } from '../storage/photos';
import { HEADER_MAX_SCALE, useTheme } from '../theme';
import { Banner, Button } from '../ui/components';

/**
 * From this text size on, the photo goes above the name, the amount under it, and the buttons
 * scroll with the list: side by side, or pinned to the bottom, they leave no room for the
 * receipts.
 */
const LARGE_TEXT = 1.5;

function ExpenseRow({ expense, large }: { expense: Expense; large: boolean }) {
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const review = expense.status === 'review';
  const title = expense.merchant || t('list.unnamed');
  const date = expense.issueDate ? formatDate(expense.issueDate, formatLocale) : t('list.noDate');
  const amount = formatAmount(expense.total, expense.currency, formatLocale);
  const status = t(review ? 'status.review' : 'status.confirmed');
  const source = expense.photo ? photoSource(expense.photo) : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, date, amount, status].filter(Boolean).join(', ')}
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
  const [adding, setAdding] = useState(false);
  const [failure, setFailure] = useState<Error | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      Promise.all([listExpenses(db), getDemoMode(db)]).then(
        ([list, demoMode]) => {
          if (!live) return;
          setExpenses(list);
          setDemo(demoMode);
        },
        (error: unknown) => {
          if (live) setFailure(error instanceof Error ? error : new Error(String(error)));
        },
      );
      return () => {
        live = false;
      };
    }, [db]),
  );

  const addSample = async () => {
    setAdding(true);
    try {
      const expense = await addSampleExpense(db);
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

  const toCheck = expenses.filter((e) => e.status === 'review').length;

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
      {demo ? (
        <Button
          label={t('list.sample')}
          kind="secondary"
          busy={adding}
          onPress={() => void addSample()}
          testID="add-sample"
        />
      ) : null}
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
        ListFooterComponent={large ? actions : undefined}
        ListHeaderComponent={
          <View style={styles.header}>
            {demo ? <Banner>{t('list.demoBanner')}</Banner> : null}
            {expenses.length > 0 ? (
              <Text style={{ color: colors.muted, fontSize: 15 }}>
                {toCheck > 0
                  ? t('list.summary', {
                      receipts: t('list.count', { count: expenses.length }),
                      toCheck: t('list.toCheck', { count: toCheck }),
                    })
                  : t('list.count', { count: expenses.length })}
              </Text>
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
