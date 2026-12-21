import { amountForInput, formatAmount, isAmount, parseAmount, sumAmounts } from '../domain/money';

describe('parseAmount', () => {
  it.each([
    ['12,5', '12.50'],
    ['12.50', '12.50'],
    ['1 234,56 €', '1234.56'],
    ['1\u202f234,56', '1234.56'],
    ['1.234,56', '1234.56'],
    ['1,234.56', '1234.56'],
    ['1.234', '1234.00'],
    ['1,234,567', '1234567.00'],
    ['EUR 9', '9.00'],
    ['-3.5', '-3.50'],
    ['-0', '0.00'],
    ['007,10', '7.10'],
    [',5', '0.50'],
  ])('reads %j as %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });

  it.each(['', 'abc', '€', '12,', '1,2,3', '1.2.3,4,5', '12.345.6', '1,234.5.6', '--1', '12.345,67.8'])(
    'refuses %j',
    (input) => {
      expect(parseAmount(input)).toBeNull();
    },
  );

  it('always returns what the API accepts as a number', () => {
    for (const input of ['1', '1,5', '1 000', '-2.25']) {
      expect(isAmount(parseAmount(input) ?? 'x')).toBe(true);
    }
  });
});

describe('formatting', () => {
  it('formats in the locale and currency', () => {
    expect(formatAmount('1234.5', 'EUR', 'fr-FR')).toBe('1\u202f234,50\u00a0€');
    expect(formatAmount('1234.5', 'USD', 'en-US')).toBe('$1,234.50');
    expect(formatAmount('', 'EUR', 'en')).toBe('');
  });

  it('writes the input with the locale decimal mark', () => {
    expect(amountForInput('12.50', 'fr')).toBe('12,50');
    expect(amountForInput('12.50', 'en')).toBe('12.50');
  });

  it('sums in cents', () => {
    expect(sumAmounts(['0.10', '0.20'])).toBe('0.30');
    expect(sumAmounts(['10.00', '-12.5', 'x'])).toBe('-2.50');
  });
});
