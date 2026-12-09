import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRotationStore, validateRoster } from '../server/rotation-store.js';

const roster = Array.from({ length: 9 }, (_, index) => ({ id: `setter-${index + 1}`, name: `Setter ${index + 1}` }));
const record = {
  campaign_id: 'test-campaign', contact_id: 'contact-1', sequence: '1', setter_id: 'setter-1', setter_name: 'Setter 1',
  status: 'pending_follower', attempt_count: 1, lease_token: randomUUID(), lease_expires_at: '2030-01-01T00:00:00Z',
};

test('rejects malformed/duplicate roster and invalid identifiers before querying', async () => {
  let calls = 0;
  const store = createRotationStore({ query: async () => { calls++; return []; } });
  for (const invalid of [[], null, [{ id: 'ok', name: ' ' }], [roster[0], roster[0]]]) {
    await assert.rejects(store.reserve({ campaignId: 'campaign', contactId: 'contact', roster: invalid }), TypeError);
  }
  await assert.rejects(store.reserve({ campaignId: 'bad campaign', contactId: 'contact', roster }), TypeError);
  await assert.rejects(store.claim({ campaignId: 'campaign', limit: 26 }), TypeError);
  await assert.rejects(store.claim({ campaignId: 'campaign', leaseSeconds: 0 }), TypeError);
  assert.equal(calls, 0);
  assert.deepEqual(validateRoster([{ id: 'setter', name: ' María Eugenia Soliz ', extra: 'ignored' }]),
    [{ id: 'setter', name: 'María Eugenia Soliz' }]);
});

test('keeps SQL parameterized, maps persistent assignment and exposes lease loss', async () => {
  const calls = [];
  let results = [record];
  const store = createRotationStore({ query: async (...args) => { calls.push(args); return results; } });
  const chosen = await store.reserve({ campaignId: 'campaign', contactId: 'contact', roster });
  assert.equal(chosen.sequence, 1);
  assert.equal(chosen.setterId, 'setter-1');
  assert.match(calls[0][0], /\$1, \$2, \$3::jsonb/);
  assert.equal(calls[0][1][0], 'campaign');
  assert.deepEqual(JSON.parse(calls[0][1][2]), roster);
  const [leased] = await store.claim({ campaignId: 'campaign', contactId: 'contact' });
  assert.equal(calls[1][1][2], 1);
  assert.match(calls[1][1][3], /^[0-9a-f-]{36}$/);
  assert.equal(calls[1][1][4], 90);
  results = [];
  assert.equal(await store.followerDone(leased), null);
  assert.equal(await store.complete(leased, { messageId: '123456789' }), null);
  assert.equal(await store.retry(leased, { errorCode: 'discord_http_429', delaySeconds: 2.5 }), null);
  assert.equal(calls.at(-1)[1].at(-1), 3);
  await assert.rejects(store.retry(leased, { errorCode: 'A raw error with contact data' }), TypeError);
});

test('retry defaults back off by claims and cap at one hour', async () => {
  const delays = [];
  const store = createRotationStore({ query: async (_text, params) => { delays.push(params.at(-1)); return [record]; } });
  const job = { campaignId: 'campaign', contactId: 'contact', leaseToken: randomUUID() };
  for (const attemptCount of [1, 2, 3, 10]) await store.retry({ ...job, attemptCount }, { errorCode: 'ghl_http_503' });
  assert.deepEqual(delays, [15, 30, 60, 3600]);
});

test('database requests receive cancellation and stop once the shared deadline expires', async () => {
  let clock = 10_000;
  const calls = [];
  const store = createRotationStore({
    now: () => clock, deadlineAt: 15_000,
    query: async (...args) => { calls.push(args); return [record]; },
  });
  await store.reserve({ campaignId: 'campaign', contactId: 'contact', roster });
  assert.ok(calls[0][2].fetchOptions.signal instanceof AbortSignal);
  assert.equal(calls[0][2].fetchOptions.signal.aborted, false);
  clock = 15_000;
  await assert.rejects(store.claim({ campaignId: 'campaign' }), /ROUTING_DEADLINE/);
  assert.equal(calls.length, 1);
});

// Opt-in against a database with rotation-schema.sql already applied. Uses only
// synthetic IDs, calls no CRM/Discord APIs and deletes its isolated campaign.
test('live Postgres: ordered cycles, concurrent deduplication, leases and retry recovery', {
  skip: !process.env.ROTATION_TEST_DATABASE_URL,
  timeout: 120_000,
}, async (t) => {
  const { neon } = await import('@neondatabase/serverless');
  const sql = neon(process.env.ROTATION_TEST_DATABASE_URL);
  const query = (text, params) => sql.query(text, params);
  const store = createRotationStore({ query });
  const campaignId = `store-test-${randomUUID()}`;
  t.after(async () => {
    await query('DELETE FROM public.webinar_rotation_jobs WHERE campaign_id = $1', [campaignId]);
    await query('DELETE FROM public.webinar_rotation_campaigns WHERE campaign_id = $1', [campaignId]);
  });

  for (let index = 0; index < 18; index++) {
    const job = await store.reserve({ campaignId, contactId: `sequential-${index}`, roster });
    assert.equal(job.sequence, index + 1);
    assert.equal(job.setterId, roster[index % roster.length].id);
  }
  const duplicates = await Promise.all(Array.from({ length: 10 }, () =>
    store.reserve({ campaignId, contactId: 'same-contact', roster })));
  assert.ok(duplicates.every((job) => job.sequence === 19 && job.setterId === roster[0].id));
  const concurrent = await Promise.all(Array.from({ length: 9 }, (_, index) =>
    store.reserve({ campaignId, contactId: `concurrent-${index}`, roster })));
  assert.deepEqual(concurrent.map((job) => job.sequence).sort((a, b) => a - b), [20, 21, 22, 23, 24, 25, 26, 27, 28]);
  for (const job of concurrent) assert.equal(job.setterId, roster[(job.sequence - 1) % roster.length].id);
  await assert.rejects(store.reserve({ campaignId, contactId: 'changed-roster', roster: [...roster].reverse() }), /roster changed/i);
  const existing = await store.reserve({ campaignId, contactId: 'same-contact', roster: [...roster].reverse() });
  assert.equal(existing.sequence, 19);

  const claims = (await Promise.all(Array.from({ length: 8 }, () =>
    store.claim({ campaignId, contactId: 'same-contact' })))).flat();
  assert.equal(claims.length, 1);
  const firstLease = claims[0];
  assert.equal(firstLease.attemptCount, 1);
  assert.equal(await store.followerDone({ ...firstLease, leaseToken: randomUUID() }), null);
  assert.equal(await store.complete(firstLease, { messageId: '123' }), null);
  const followerDone = await store.followerDone(firstLease);
  assert.equal(followerDone.status, 'pending_discord');
  await store.retry(followerDone, { errorCode: 'discord_http_429', delaySeconds: 60 });
  assert.deepEqual(await store.claim({ campaignId, contactId: 'same-contact' }), []);
  await query('UPDATE public.webinar_rotation_jobs SET next_attempt_at = clock_timestamp() - interval \'1 second\' WHERE campaign_id = $1 AND contact_id = $2', [campaignId, 'same-contact']);
  const [secondLease] = await store.claim({ campaignId, contactId: 'same-contact' });
  assert.equal(secondLease.status, 'pending_discord');
  assert.equal(secondLease.attemptCount, 2);
  assert.notEqual(secondLease.leaseToken, firstLease.leaseToken);
  assert.equal(await store.complete(firstLease, { messageId: '123' }), null);
  const completed = await store.complete(secondLease, { messageId: '1234567890123456789' });
  assert.equal(completed.status, 'complete');
  assert.equal(completed.leaseToken, null);
  assert.deepEqual(await store.claim({ campaignId, contactId: 'same-contact' }), []);
  assert.equal((await store.reserve({ campaignId, contactId: 'same-contact', roster })).sequence, 19);

  const [expired] = await store.claim({ campaignId, contactId: 'sequential-0' });
  await query('UPDATE public.webinar_rotation_jobs SET lease_expires_at = clock_timestamp() - interval \'1 second\' WHERE campaign_id = $1 AND contact_id = $2', [campaignId, expired.contactId]);
  assert.equal(await store.followerDone(expired), null);
  assert.equal(await store.retry(expired, { errorCode: 'expired' }), null);
  const [recovered] = await store.claim({ campaignId, contactId: expired.contactId });
  assert.notEqual(recovered.leaseToken, expired.leaseToken);
  assert.equal(recovered.setterId, expired.setterId);
  assert.equal(recovered.sequence, expired.sequence);
});
