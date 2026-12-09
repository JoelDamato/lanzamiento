export const ATTRIBUTION_KEYS = ['utm_source', 'utm_medium', 'utm_content', 'utm_campaign', 'fbclid', 'adname', 'utm_term'];

export function sanitizeAttribution(input) {
  const result = {};
  if (!input || typeof input !== 'object' || Array.isArray(input)) return result;
  for (const key of ATTRIBUTION_KEYS) {
    const value = input[key];
    if (typeof value !== 'string') continue;
    const clean = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 1000);
    // Unexpanded Meta macros are not attribution values.
    if (clean && !clean.includes('{{') && !clean.includes('\ufffd')) result[key] = clean;
  }
  return result;
}
