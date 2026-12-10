import test from 'node:test';
import assert from 'node:assert/strict';
import { createAdvisorHandler } from '../api/mi-asesor.js';

const env = { GHL_API_KEY: 'test', GHL_LOCATION_ID: 'location' };
async function run({ method = 'POST', email = ' PERSON@example.com ', contact = { id: 'contact1', email: 'person@example.com', locationId: 'location' }, job = { setterId: 'setter1', setterName: 'Asesor de prueba' }, failure = false } = {}) {
  let lookups = 0;
  const handler = createAdvisorHandler({ env,
    fetchImpl: async url => { assert.equal(new URL(url).searchParams.get('email'), 'person@example.com'); return { ok: !failure, json: async () => ({ contact }) }; },
    store: { get: async input => { lookups++; assert.ok(['webinar:2026-10-28:ghl','webinar:2026-11-26:ghl','desafio:2026-12-17:ghl'].includes(input.campaignId)); return job; } },
  });
  const res = { headers: {}, setHeader(k,v) { this.headers[k]=v; }, status(code) { this.code=code; return this; }, json(body) { this.body=body; return this; } };
  await handler({ method, body: { email } }, res);
  return { ...res, lookups };
}
test('normalizes email and returns only the original advisor name', async () => {
  const res = await run();
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { status: 'found', advisorName: 'Asesor de prueba' });
  assert.equal(res.headers['Cache-Control'], 'no-store');
});
test('rejects invalid emails and unsupported methods', async () => {
  assert.equal((await run({ email: 'invalid' })).code, 400);
  assert.equal((await run({ email: {} })).code, 400);
  assert.equal((await run({ method: 'GET' })).code, 405);
});
test('does not look up a different email, location or missing contact', async () => {
  for (const contact of [null, { email: 'other@example.com', locationId: 'location' }, { email: 'person@example.com', locationId: 'other' }]) {
    const res = await run({ contact });
    assert.deepEqual(res.body, { status: 'not_found' });
    assert.equal(res.lookups, 0);
  }
});
test('distinguishes missing and pending assignments', async () => {
  assert.deepEqual((await run({ job: null })).body, { status: 'not_found' });
  assert.deepEqual((await run({ job: { setterId: null } })).body, { status: 'pending' });
});
test('provider failure is retryable and does not expose upstream data', async () => {
  const res = await run({ failure: true });
  assert.equal(res.code, 502);
  assert.equal(res.lookups, 0);
  assert.ok(res.body.error);
});
