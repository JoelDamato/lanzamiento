import { ATTRIBUTION_KEYS, sanitizeAttribution } from '../shared/attribution.js';

export async function saveAttribution(call, locationId, contactPath, input, definitions, { replace = false } = {}) {
  const attribution = sanitizeAttribution(input);
  const keys = Object.keys(attribution);
  if (!keys.length && !replace) return { status: 'absent', saved: [] };
  try {
    const customFields = definitions || (await call(`/locations/${encodeURIComponent(locationId)}/customFields`, undefined, 'GET')).customFields;
    if (!Array.isArray(customFields)) throw new Error('Missing field definitions');
    const fields = (replace ? ATTRIBUTION_KEYS : keys).map(key => {
      const matches = customFields.filter(f => (!f.model || f.model === 'contact') &&
        (f.fieldKey === `contact.${key}` || f.name?.trim().toLowerCase() === key));
      const exact = matches.find(f => f.fieldKey === `contact.${key}`);
      const field = exact || (matches.length === 1 ? matches[0] : null);
      return field?.id ? { key, id: field.id, field_value: attribution[key] || '' } : null;
    }).filter(Boolean);
    if (fields.length) {
      await call(contactPath, { customFields: fields.map(({ id, field_value }) => ({ id, field_value })) }, 'PUT');
    }
    const saved = fields.filter(f => attribution[f.key]).map(f => f.key);
    const missing = keys.filter(key => !saved.includes(key));
    if (missing.length) console.warn('Attribution fields not found:', missing.join(','));
    return { status: missing.length ? 'partial' : keys.length ? 'saved' : 'absent', saved };
  } catch (error) {
    console.warn('Attribution save failed:', error.message);
    return { status: 'failed', saved: [] };
  }
}
