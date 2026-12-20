// Run with: node --test aws/contact/index.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHandler } from './index.mjs';

process.env.ALLOWED_ORIGINS = 'https://inforoot.net,https://www.inforoot.net';
process.env.MAIL_FROM = 'website@example.com';
process.env.MAIL_TO = 'owner@example.com';

const good = { name: 'Ana', email: 'ana@example.com', topic: 'Software', message: 'Hello\nthere' };
const call = async (fields = {}, { origin = 'https://inforoot.net', method = 'POST', base64 = false, send } = {}) => {
  const sent = [];
  const body = new URLSearchParams({ ...good, ...fields }).toString();
  const result = await createHandler(send ?? (async (input) => { sent.push(input); }))({
    requestContext: { http: { method } },
    headers: origin ? { origin } : {},
    body: base64 ? Buffer.from(body).toString('base64') : body,
    isBase64Encoded: base64,
  });
  return { status: result.statusCode, sent };
};

test('sends a valid enquiry with the visitor as reply-to', async () => {
  for (const base64 of [false, true]) {
    const { status, sent } = await call({}, { base64 });
    assert.equal(status, 200);
    assert.deepEqual(sent[0].ReplyToAddresses, ['ana@example.com']);
    assert.deepEqual(sent[0].Destination.ToAddresses, ['owner@example.com']);
    assert.match(sent[0].Content.Simple.Body.Text.Data, /Hello\nthere/);
  }
});

test('keeps line breaks out of the subject', async () => {
  const { sent } = await call({ name: 'Ana\r\nBcc: x@example.com' });
  assert.doesNotMatch(sent[0].Content.Simple.Subject.Data, /[\r\n]/);
});

test('rejects bad input without sending', async () => {
  const cases = [
    [{ name: ' ' }, 400], [{ name: 'a'.repeat(101) }, 400], [{ email: 'nope' }, 400],
    [{ email: 'a@example.com, b@example.com' }, 400], [{ email: 'a@example.com\nb@example.com' }, 400],
    [{ topic: 'Other' }, 400], [{ message: '' }, 400], [{ message: 'a'.repeat(5001) }, 400],
    [{ message: 'a'.repeat(20001) }, 413], [{ fax: '123' }, 400],
  ];
  for (const [fields, expected] of cases) {
    const { status, sent } = await call(fields);
    assert.equal(status, expected, JSON.stringify(fields).slice(0, 60));
    assert.equal(sent.length, 0);
  }
});

test('rejects other sites and methods', async () => {
  assert.equal((await call({}, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call({}, { origin: null })).status, 403);
  assert.equal((await call({}, { method: 'GET' })).status, 405);
});

test('reports a failed send', async () => {
  assert.equal((await call({}, { send: async () => { throw new Error('down'); } })).status, 502);
});

test('accepts every topic offered on the page', async () => {
  const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const topics = [...page.matchAll(/<option>([^<]+)<\/option>/g)].map((m) => m[1]);
  assert.ok(topics.length > 0);
  for (const topic of topics) assert.equal((await call({ topic })).status, 200, topic);
  for (const [, linked] of page.matchAll(/data-topic="([^"]+)"/g)) assert.ok(topics.includes(linked), linked);
});
