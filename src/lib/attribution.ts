import { ATTRIBUTION_KEYS, sanitizeAttribution } from '../../shared/attribution.js';

const STORAGE_KEY = 'desafio-attribution-2026-12-17';
let memory: Record<string, string> = {};

export function captureAttribution(): Record<string, string> {
  try {
    const params = new URLSearchParams(window.location.search);
    const incoming = sanitizeAttribution(Object.fromEntries(
      ATTRIBUTION_KEYS.map((key) => [key, params.get(key)]),
    ));
    if (Object.keys(incoming).length) {
      // A new tagged visit replaces the campaign, without mixing old fields.
      memory = incoming;
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(memory)); } catch { /* Memory remains usable. */ }
    } else if (!Object.keys(memory).length) {
      try { memory = sanitizeAttribution(JSON.parse(sessionStorage.getItem(STORAGE_KEY) || '{}')); } catch { /* Invalid or blocked storage is optional. */ }
    }
  } catch { /* Attribution must never prevent registration. */ }
  return { ...memory };
}
