import { dateForInput, formatDate, isIsoDate, maskDate, parseDate } from '../domain/dates';

describe('dates', () => {
  it('knows real calendar dates', () => {
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('21/12/2026')).toBe(false);
  });

  it('reads the day first in French and British English, the month first in American English', () => {
    expect(parseDate('21/12/2026', 'fr-FR')).toBe('2026-12-21');
    expect(parseDate('21.12.26', 'fr')).toBe('2026-12-21');
    expect(parseDate('21/12/2026', 'en-GB')).toBe('2026-12-21');
    expect(parseDate('12/21/2026', 'en-US')).toBe('2026-12-21');
    expect(parseDate('21/12/2026', 'en-US')).toBeNull();
    expect(parseDate(' 2026-12-21 ', 'en-US')).toBe('2026-12-21');
    expect(parseDate('31/02/2026', 'fr')).toBeNull();
    expect(parseDate('tomorrow', 'fr')).toBeNull();
  });

  it('reads eight digits run together in the order of the locale', () => {
    expect(parseDate('13122026', 'fr-FR')).toBe('2026-12-13');
    expect(parseDate('12132026', 'en-US')).toBe('2026-12-13');
    expect(parseDate('13122026', 'en-US')).toBeNull();
    expect(parseDate('1312202', 'fr-FR')).toBeNull();
  });

  it('puts the slashes in as the date is typed', () => {
    expect(maskDate('1')).toBe('1');
    expect(maskDate('13')).toBe('13');
    expect(maskDate('131')).toBe('13/1');
    expect(maskDate('1312')).toBe('13/12');
    expect(maskDate('13122026')).toBe('13/12/2026');
    expect(maskDate('13/12/20261')).toBe('13/12/2026');
    expect(maskDate('13/12/')).toBe('13/12');
    expect(maskDate('ab13.12-26')).toBe('13/12/26');
    expect(maskDate('')).toBe('');
  });

  it('keeps a stored date unchanged through the mask', () => {
    for (const locale of ['fr-FR', 'en-US']) {
      const shown = dateForInput('2026-03-04', locale);
      expect(maskDate(shown)).toBe(shown);
    }
  });

  it('round-trips through the input format', () => {
    for (const locale of ['fr-FR', 'en-US', 'en-GB']) {
      expect(parseDate(dateForInput('2026-03-04', locale), locale)).toBe('2026-03-04');
    }
  });

  it('formats for display without shifting the day in any time zone', () => {
    expect(formatDate('2026-12-21', 'en-US')).toBe('Dec 21, 2026');
    expect(formatDate('2026-12-21', 'fr-FR')).toBe('21 déc. 2026');
    expect(formatDate('', 'fr')).toBe('');
  });
});
