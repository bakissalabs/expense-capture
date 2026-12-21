import { createI18n } from '../i18n';
import { platformStatus, serverText } from '../sync/texts';

const fr = createI18n('fr').t;
const en = createI18n('en').t;

describe('serverText', () => {
  it('puts the review reasons the server words in English in the app language, values kept', () => {
    expect(serverText("seller SIREN '123456789' fails its check digit", fr)).toBe(
      'Vendeur : la clé du SIREN 123456789 est fausse',
    );
    expect(serverText('buyer VAT number \'FR00551280472\' does not match SIREN 551280472 (expected FR61551280472)', fr)).toBe(
      'Acheteur : le numéro de TVA FR00551280472 ne correspond pas au SIREN 551280472 (attendu FR61551280472)',
    );
    expect(serverText('line 2: 4 x 20.93 - 0 = 83.72, not 83.27', fr)).toBe(
      'Ligne 2 : quantité fois prix donne 83.72, pas 83.27',
    );
    expect(serverText('line 3: no French VAT rate 7 %', fr)).toBe('Ligne 3 : 7 % n’est pas un taux de TVA français');
    expect(serverText('VAT 20 %: 2758.53 x 20 % = 551.71, not 551.17', fr)).toBe('TVA 20 % : le taux donne 551.71, pas 551.17');
    expect(serverText('VAT 20 %: base 2758.53, lines minus discounts give 2758.35', fr)).toBe(
      'TVA 20 % : base 2758.53, les lignes donnent 2758.35',
    );
    expect(serverText('3298.55 - 0.00 = 3298.55, not 3289.55', fr)).toBe('Le total HT devrait être 3298.55, pas 3289.55');
    expect(serverText('3298.55 + 585.18 = 3883.73, not 3883.37', fr)).toBe('Le total TTC devrait être 3883.73, pas 3883.37');
    expect(serverText('handwritten correction on the paper: "l\'avoir 12,00"', fr)).toBe(
      'Correction manuscrite sur le papier : l\'avoir 12,00',
    );
    expect(serverText("currency 'USD', not EUR", en)).toBe('Currency USD: only euros are accepted');
  });

  it('puts each check of a refused correction in the app language', () => {
    expect(serverText('VAT adds up to 585.18, not 585.81; no invoice number was read', fr)).toBe(
      'La TVA fait 585.18, pas 585.81; Aucun numéro de facture n’a été lu',
    );
    expect(serverText('the corrected fields are not an invoice: 1 validation error', fr)).toBe(
      'Les champs corrigés ne forment pas une facture (1 validation error)',
    );
  });

  it('never lets one check of a refused correction run into the next', () => {
    expect(serverText('line 2: 4 x 20.93 - 0 = 83.72, not 83.27; 3298.55 + 585.18 = 3883.73, not 3883.37', fr)).toBe(
      'Ligne 2 : quantité fois prix donne 83.72, pas 83.27; Le total TTC devrait être 3883.73, pas 3883.37',
    );
    expect(serverText('VAT 20 %: 100 x 20 % = 20.00, not 21.00; VAT 10 %: 50 x 10 % = 5.00, not 6.00', fr)).toBe(
      'TVA 20 % : le taux donne 20.00, pas 21.00; TVA 10 % : le taux donne 5.00, pas 6.00',
    );
    expect(serverText("seller country 'X' is no ISO 3166 code; buyer country '' is no ISO 3166 code", fr)).toBe(
      'Vendeur : le pays X n’est pas un code ISO 3166; Acheteur : le pays  n’est pas un code ISO 3166',
    );
    expect(serverText("VAT breakdown has rates [Decimal('20')], lines and discounts use [Decimal('5.5'), Decimal('20')]", fr)).toBe(
      'Le détail de TVA a les taux [20], les lignes utilisent [5.5, 20]',
    );
  });

  it('shows a wording it does not know as the server wrote it, marked in French', () => {
    expect(serverText('something new', fr)).toBe('something new (message du serveur, en anglais)');
    expect(serverText('something new', en)).toBe('something new');
    expect(serverText('VAT adds up to 1, not 2; something new', fr)).toBe(
      'VAT adds up to 1, not 2; something new (message du serveur, en anglais)',
    );
  });
});

describe('platformStatus', () => {
  it('names the XP Z12-013 statuses in the app language, others as the server names them', () => {
    expect(platformStatus({ code: '212', name: 'Cashed' }, fr)).toBe('212 Encaissée');
    expect(platformStatus({ code: '212', name: 'Cashed' }, en)).toBe('212 Cashed');
    expect(platformStatus({ code: '299', name: 'Archived' }, fr)).toBe('299 Archived');
  });
});
