import { LAUNCH_KEY } from '../shared/launch.js';
import { randomUUID } from 'node:crypto';
import { ATTRIBUTION_KEYS, sanitizeAttribution } from '../shared/attribution.js';

export function safePage(value) {
  try { const url = new URL(value); return ['https:', 'http:'].includes(url.protocol) ? `${url.origin}${url.pathname}`.slice(0, 1000) : null; }
  catch { return null; }
}
export function previousAttribution(contactFields, definitions) {
  const previous = {};
  for (const key of ATTRIBUTION_KEYS) {
    const matches = definitions.filter(f => (!f.model || f.model === 'contact') && (f.fieldKey === `contact.${key}` || f.name?.trim().toLowerCase() === key));
    const definition = matches.find(f => f.fieldKey === `contact.${key}`) || (matches.length === 1 ? matches[0] : null);
    const field = definition && contactFields.find(f => f.id === definition.id);
    if (field) previous[key] = field.value;
  }
  return previous;
}
export async function recordRegistration(input, { query, databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL } = {}) {
  if (!/^[A-Za-z0-9_-]{1,120}$/.test(input.contactId || '')) throw new Error('Invalid registration contact');
  const id = input.registrationId || randomUUID();
  const values = [id, input.receivedAt, input.contactId, LAUNCH_KEY, safePage(input.page), safePage(input.referrer), JSON.stringify(sanitizeAttribution(input.attribution)), JSON.stringify(previousAttribution(input.contactFields || [], input.definitions || []))];
  if (!query) {
    if (!databaseUrl) throw new Error('Registration history unavailable');
    const { neon } = await import('@neondatabase/serverless');
    const sql = neon(databaseUrl);
    query = (text, params) => sql.query(text, params, { fetchOptions: { signal: AbortSignal.timeout(5000) } });
  }
  await query(`INSERT INTO public.webinar_registration_attribution
    (id, received_at, contact_id, webinar_key, page, referrer, attribution, previous_contact_attribution)
    VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb) ON CONFLICT(id) DO NOTHING`, values);
  return id;
}
