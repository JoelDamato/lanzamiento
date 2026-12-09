import { randomUUID } from 'node:crypto';

const identifier = /^[A-Za-z0-9][A-Za-z0-9_-]{0,119}$/;
const campaignIdentifier = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,119}$/;
const leaseIdentifier = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function checkString(value, pattern, field) {
  if (typeof value !== 'string' || !pattern.test(value)) throw new TypeError(`Invalid ${field}`);
  return value;
}

function integer(value, min, max, field) {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new TypeError(`Invalid ${field}`);
  return value;
}

function campaign(value) {
  return checkString(value, campaignIdentifier, 'campaignId');
}

function owner(job) {
  return [campaign(job?.campaignId), checkString(job?.contactId, identifier, 'contactId'),
    checkString(job?.leaseToken, leaseIdentifier, 'leaseToken')];
}

function mapJob(row) {
  if (!row) return null;
  return {
    campaignId: row.campaign_id,
    contactId: row.contact_id,
    sequence: integer(Number(row.sequence), 1, Number.MAX_SAFE_INTEGER, 'sequence'),
    setterId: row.setter_id,
    setterName: row.setter_name,
    status: row.status,
    attemptCount: row.attempt_count,
    nextAttemptAt: row.next_attempt_at,
    leaseToken: row.lease_token,
    leaseExpiresAt: row.lease_expires_at,
    lastErrorCode: row.last_error_code,
    discordMessageId: row.discord_message_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

export function validateRoster(roster) {
  if (!Array.isArray(roster) || roster.length < 1 || roster.length > 100) throw new TypeError('Invalid roster');
  const ids = new Set();
  return roster.map((setter) => {
    const id = checkString(setter?.id, identifier, 'setter id');
    if (ids.has(id)) throw new TypeError('Duplicate setter id');
    ids.add(id);
    if (typeof setter.name !== 'string' || !setter.name.trim() || setter.name.trim().length > 150) {
      throw new TypeError('Invalid setter name');
    }
    return { id, name: setter.name.trim() };
  });
}

// query(text, parameters) may be injected for testing. Every mutation is one SQL
// call; PostgreSQL, not the function instance, owns the counter and job leases.
export function createRotationStore({
  databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL,
  query,
  deadlineAt = Infinity,
  now = Date.now,
} = {}) {
  let clientPromise;
  const execute = query || (async (text, parameters, options) => {
    if (!databaseUrl) throw new Error('Rotation database is not configured');
    clientPromise ||= import('@neondatabase/serverless').then(({ neon }) => neon(databaseUrl));
    const client = await clientPromise;
    options.fetchOptions.signal.throwIfAborted();
    return client.query(text, parameters, options);
  });
  async function rows(text, parameters) {
    const remaining = Math.floor(deadlineAt - now());
    if (remaining <= 0) throw new Error('ROUTING_DEADLINE');
    const signal = AbortSignal.timeout(Math.min(5000, remaining));
    const result = await execute(text, parameters, { fetchOptions: { signal } });
    return (Array.isArray(result) ? result : result.rows).map(mapJob);
  }
  async function first(text, parameters) {
    return (await rows(text, parameters))[0] || null;
  }

  return {
    async reserve({ campaignId, contactId, roster }) {
      return first('SELECT * FROM public.webinar_rotation_reserve($1, $2, $3::jsonb)', [
        campaign(campaignId), checkString(contactId, identifier, 'contactId'), JSON.stringify(validateRoster(roster)),
      ]);
    },

    async claim({ campaignId, contactId = null, limit = 1, leaseSeconds = 90 }) {
      return rows('SELECT * FROM public.webinar_rotation_claim($1, $2, $3, $4::uuid, $5) ORDER BY sequence', [
        campaign(campaignId), contactId === null ? null : checkString(contactId, identifier, 'contactId'),
        integer(limit, 1, 25, 'limit'), randomUUID(), integer(leaseSeconds, 30, 600, 'leaseSeconds'),
      ]);
    },

    async followerDone(job) {
      return first('SELECT * FROM public.webinar_rotation_follower_done($1, $2, $3::uuid)', owner(job));
    },

    async complete(job, { messageId }) {
      return first('SELECT * FROM public.webinar_rotation_complete($1, $2, $3::uuid, $4)', [
        ...owner(job), checkString(messageId, /^[0-9]{1,30}$/, 'messageId'),
      ]);
    },

    async retry(job, { errorCode, delaySeconds } = {}) {
      const delay = delaySeconds ?? Math.min(3600, 15 * (2 ** Math.min(Math.max(job.attemptCount - 1, 0), 8)));
      return first('SELECT * FROM public.webinar_rotation_retry($1, $2, $3::uuid, $4, $5)', [
        ...owner(job), checkString(errorCode, /^[A-Za-z0-9_.:-]{1,160}$/, 'errorCode'),
        integer(Math.ceil(delay), 1, 86400, 'delaySeconds'),
      ]);
    },
  };
}
