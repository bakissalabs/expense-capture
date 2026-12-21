import { existsSync } from 'node:fs';
import { join } from 'node:path';

import recorded from '../demo/extractions.json';
import { SAMPLE_PHOTOS } from '../demo/samples';
import { corrections, fieldsFromExtraction, validateFields } from '../domain/expense';
import { demoExtraction, parseRecorded, RECORDED } from '../extraction/demo';

describe('recorded extractions', () => {
  it('each has its bundled photo, and every bundled photo is used', () => {
    expect(Object.keys(SAMPLE_PHOTOS).sort()).toEqual(RECORDED.map((r) => r.photo).sort());
    for (const { photo } of RECORDED) {
      expect(existsSync(join(__dirname, '../../assets/demo', photo))).toBe(true);
    }
  });

  it('fill an expense that can be confirmed as is', () => {
    for (const { extraction } of RECORDED) {
      expect(validateFields(fieldsFromExtraction(extraction))).toEqual({});
    }
  });

  it('take the grand total, not the amount left to pay', () => {
    const { extraction } = RECORDED.find((r) => r.extraction.id === 'demo-INV-003')!;
    const paidDeposit = structuredClone(extraction);
    paidDeposit.fields!.totals.amount_due = '479.50';
    expect(fieldsFromExtraction(paidDeposit)).toMatchObject({
      merchant: 'Compagnie Jarlemont EURL',
      total: '979.50',
      taxTotal: '51.06',
      issueDate: '2026-08-05',
    });
  });

  it('fall back to euros when a model reads something that is not a currency code', () => {
    const { extraction } = RECORDED.find((r) => r.extraction.id === 'demo-INV-003')!;
    const misread = structuredClone(extraction);
    misread.fields!.currency = '€';
    expect(fieldsFromExtraction(misread).currency).toBe('EUR');
    misread.fields!.currency = ' usd';
    expect(fieldsFromExtraction(misread).currency).toBe('USD');
  });

  it('flag a handwritten correction for review', () => {
    const flagged = RECORDED.filter((r) => corrections(r.extraction).length > 0);
    expect(flagged.map((r) => [r.extraction.id, r.extraction.status, corrections(r.extraction)])).toEqual([
      ['demo-INV-088', 'review', ['57,17']],
    ]);
  });

  it('know the dataset invoice each photo shows', () => {
    expect(RECORDED.map((r) => r.datasetId)).toEqual(['INV-003', 'INV-088', 'INV-011', 'INV-023', 'INV-025']);
  });

  it('rotate on each capture', () => {
    expect(demoExtraction(0).id).not.toBe(demoExtraction(1).id);
    expect(demoExtraction(RECORDED.length).id).toBe(demoExtraction(0).id);
  });

  it('refuse a malformed entry', () => {
    const good = recorded.extractions[0]!;
    expect(() => parseRecorded({ ...good, status: 'done' })).toThrow('unknown status');
    expect(() => parseRecorded({ ...good, fields: { ...good.fields, marks: [{ kind: 'scribble', text: '' }] } })).toThrow('marks');
    expect(() => parseRecorded({ ...good, photo: undefined })).toThrow('required');
    expect(() => parseRecorded({ ...good, photo: 'receipt.png' })).toThrow('named after its invoice');
  });
});
