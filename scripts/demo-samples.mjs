#!/usr/bin/env node
// Rewrites the demo receipts from a running invoice-to-facturx API: the ground truth of each
// invoice, in the shape of the API's `Extraction`, into src/demo/extractions.json, and its
// photo, reduced to 1100 px high, into assets/demo/. The reduction uses macOS `sips`.
//
//   node scripts/demo-samples.mjs [api-url]      default http://127.0.0.1:8000
//
// Demo mode shows this ground truth: what the invoice says, not what a model read.

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Each one is in the API's recorded answers, so it can also be extracted with no model.
// INV-088 second: a handwritten correction early in the demo.
const IDS = ['INV-003', 'INV-088', 'INV-011', 'INV-023', 'INV-025'];

const api = (process.argv[2] ?? 'http://127.0.0.1:8000').replace(/\/+$/, '');
const root = join(import.meta.dirname, '..');

async function get(path) {
  const response = await fetch(api + path);
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
  return response;
}

const { version: apiVersion } = await (await get('/openapi.json')).json().then((o) => o.info);
const { dataset } = await (await get('/health')).json();

const extractions = [];
for (const id of IDS) {
  const truth = await (await get(`/invoices/${id}`)).json();
  // The app keeps the invoice as the API returns it; marks come from the annotations.
  const { type_code: _typeCode, ...fields } = truth.fields;
  const marks = truth.difficulty.annotations.map(({ kind, text }) => ({ kind, text }));
  const corrections = marks.filter((m) => m.kind === 'correction');
  extractions.push({
    id: `demo-${id}`,
    photo: `${id}.jpg`,
    status: truth.review_expected ? 'review' : 'generated',
    review_reasons: corrections.map((m) => `handwritten correction on the paper: '${m.text}'`),
    fields: { ...fields, marks },
  });
  const photo = join(root, 'assets/demo', `${id}.jpg`);
  writeFileSync(photo, Buffer.from(await (await get(`/invoices/${id}/photo`)).arrayBuffer()));
  execFileSync('sips', ['--resampleHeight', '1100', '-s', 'formatOptions', '70', photo], { stdio: 'ignore' });
}

const source = `invoice-to-facturx ${apiVersion}, dataset ${dataset} (MIT), ground truth`;
writeFileSync(
  join(root, 'src/demo/extractions.json'),
  `${JSON.stringify({ source, extractions }, null, 2)}\n`,
);
console.log(`${extractions.length} receipts from ${source}`);
