import { emptyFields } from '../domain/expense';
import { fieldsFromForm, formFromFields } from '../domain/form';

const filled = {
  ...emptyFields(),
  merchant: 'Café du Port',
  issueDate: '2026-12-21',
  total: '12.50',
  taxTotal: '1.14',
};

describe('expense form', () => {
  it('shows dates and amounts the way the user writes them', () => {
    expect(formFromFields(filled, 'fr-FR')).toMatchObject({ issueDate: '21/12/2026', total: '12,50', taxTotal: '1,14' });
    expect(formFromFields(filled, 'en-US')).toMatchObject({ issueDate: '12/21/2026', total: '12.50' });
  });

  it('reads them back', () => {
    for (const locale of ['fr-FR', 'en-US']) {
      const { fields, errors } = fieldsFromForm(formFromFields(filled, locale), locale, 'confirm');
      expect(errors).toEqual({});
      expect(fields).toEqual(filled);
    }
  });

  it('requires what an expense report needs only to confirm', () => {
    const empty = formFromFields(emptyFields(), 'fr');
    expect(fieldsFromForm(empty, 'fr', 'later').errors).toEqual({});
    expect(fieldsFromForm(empty, 'fr', 'confirm').errors).toEqual({ merchant: 'required', issueDate: 'required', total: 'required' });
  });

  it('never saves what it cannot read, even for later', () => {
    const form = { ...formFromFields(filled, 'fr'), total: 'douze', issueDate: '32/12/2026', currency: 'EU' };
    expect(fieldsFromForm(form, 'fr', 'later').errors).toEqual({ total: 'amount', issueDate: 'date', currency: 'currency' });
  });

  it('refuses VAT above the total', () => {
    const form = { ...formFromFields(filled, 'en'), taxTotal: '20' };
    expect(fieldsFromForm(form, 'en', 'confirm').errors).toEqual({ taxTotal: 'taxAboveTotal' });
  });

  it('upper-cases the currency and defaults it to euros', () => {
    expect(fieldsFromForm({ ...formFromFields(filled, 'en'), currency: 'usd' }, 'en', 'confirm').fields.currency).toBe('USD');
    expect(fieldsFromForm({ ...formFromFields(emptyFields(), 'en'), currency: '' }, 'en', 'later').fields.currency).toBe('EUR');
  });
});

describe('on an engine without formatToParts, like Hermes on iOS', () => {
  const number = Intl.NumberFormat.prototype.formatToParts;
  const date = Intl.DateTimeFormat.prototype.formatToParts;

  beforeEach(() => {
    const missing = () => {
      throw new TypeError('formatToParts is not a function');
    };
    Intl.NumberFormat.prototype.formatToParts = missing;
    Intl.DateTimeFormat.prototype.formatToParts = missing;
  });

  afterEach(() => {
    Intl.NumberFormat.prototype.formatToParts = number;
    Intl.DateTimeFormat.prototype.formatToParts = date;
  });

  it('still fills and reads the form', () => {
    const form = formFromFields(filled, 'fr-FR');
    expect(form).toMatchObject({ issueDate: '21/12/2026', total: '12,50' });
    expect(fieldsFromForm(form, 'fr-FR', 'confirm').fields).toEqual(filled);
  });
});
