import { emptyFields, type Expense } from '../domain/expense';
import { csvFileName, CSV_COLUMNS, expensesToCsv } from '../export/csv';

function expense(id: string, createdAt: string, extra: Partial<Expense> = {}): Expense {
  return {
    ...emptyFields(),
    id,
    createdAt,
    updatedAt: createdAt,
    photo: null,
    source: 'camera',
    status: 'confirmed',
    extraction: null,
    remoteId: null,
    sync: 'none',
    syncError: null,
    ...extra,
  };
}

describe('CSV export', () => {
  it('writes one row per receipt, oldest first, under fixed English columns', () => {
    const csv = expensesToCsv([
      expense('b', '2026-12-21T10:00:00Z', {
        merchant: 'Cabinet Termanon SA',
        issueDate: '2026-10-21',
        total: '157.17',
        taxTotal: '8.19',
        number: '2026/0682',
        remoteId: 'r1',
        sync: 'remote',
        extraction: {
          id: 'r1',
          status: 'submitted',
          review_reasons: [],
          fields: null,
          pa_status: { code: '211', name: 'Payment sent', at: '2026-12-21T11:00:00+01:00' },
        },
      }),
      expense('a', '2026-12-20T10:00:00Z', { merchant: 'Café du Port', issueDate: '2026-12-20', total: '12.50', status: 'review' }),
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      CSV_COLUMNS.join(','),
      '2026-12-20,Café du Port,,EUR,12.50,,review,,,,',
      '2026-10-21,Cabinet Termanon SA,2026/0682,EUR,157.17,8.19,confirmed,,r1,submitted,211 Payment sent',
      '',
    ]);
  });

  it('quotes what needs it and never lets a field become a formula', () => {
    const csv = expensesToCsv([
      expense('a', '2026-12-20T10:00:00Z', {
        merchant: '=HYPERLINK("http://x")',
        note: 'Lunch, "client"\nsecond line',
        number: '@SUM(A1)',
        total: '-12.50',
      }),
    ]);
    const row = csv.slice(1).split('\r\n').slice(1).join('\r\n');
    expect(row).toBe(`,"'=HYPERLINK(""http://x"")",'@SUM(A1),EUR,-12.50,,confirmed,"Lunch, ""client""\nsecond line",,,\r\n`);
  });

  it('guards the values the server sends unchecked', () => {
    const line = expensesToCsv([
      expense('a', '2026-12-20T10:00:00Z', { currency: '=1+1', remoteId: '@x,y', sync: 'remote' }),
    ]).split('\r\n')[1];
    expect(line).toBe(`,,,'=1+1,,,confirmed,,"'@x,y",,`);
  });

  it('leaves the server status out for a receipt never sent', () => {
    const recorded = { id: 'demo-INV-003', status: 'generated' as const, review_reasons: [], fields: null };
    const line = expensesToCsv([expense('a', '2026-12-20T10:00:00Z', { extraction: recorded })]).split('\r\n')[1];
    expect(line!.endsWith(',,,')).toBe(true);
  });

  it('names the file after the day', () => {
    expect(csvFileName('2026-12-21')).toBe('expenses-2026-12-21.csv');
  });
});
