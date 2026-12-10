// Lógica pura del Desafío 17/12: validación, normalización y comprobante firmado.
// Sin red ni base de datos: se prueba en tests/desafio.test.mjs.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { DESAFIO_KEY, DESAFIO_LABEL } from '../shared/launch.js';

// Debe coincidir con RANGOS en src/copy/desafio.ts.
export const FACTURACION = {
  'no-vendo': 'Todavía no vendo',
  '<1M': 'Menos de $1.000.000',
  '1M-3M': 'Entre $1.000.000 y $3.000.000',
  '3M-10M': 'Entre $3.000.000 y $10.000.000',
  '>10M': 'Más de $10.000.000',
};

export const phoneValue = value => (typeof value === 'string' ? value.replace(/[\s()-]/g, '') : '');
export const validPhone = value => /^\+[1-9]\d{7,14}$/.test(value);

/** "María Eugenia Soliz Paz" -> { firstName: "María", lastName: "Eugenia Soliz Paz" } */
export function splitName(full) {
  const parts = String(full || '').trim().replace(/\s+/g, ' ').split(' ');
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') };
}

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

/** Devuelve { ok:true, value } o { ok:false, error } sin tocar nada externo. */
export function parseRegistration(body = {}) {
  const nombre = String(body.nombreCompleto || '').trim().replace(/\s+/g, ' ');
  const telefono = phoneValue(body.telefono);
  const facturacion = body.facturacion;
  if (nombre.length < 3 || nombre.length > 150 || !/[a-záéíóúñü]/i.test(nombre)) return { ok: false, error: 'Revisá tu nombre y apellido.' };
  if (!Object.hasOwn(FACTURACION, facturacion)) return { ok: false, error: 'Elegí una opción de facturación.' };
  if (!validPhone(telefono)) return { ok: false, error: 'Revisá el número de WhatsApp.' };
  const attribution = {};
  for (const key of UTM_KEYS) {
    const v = body.attribution?.[key];
    if (typeof v === 'string' && v.trim()) attribution[key] = v.trim().slice(0, 200);
  }
  return { ok: true, value: { nombre, ...splitName(nombre), telefono, facturacion, facturacionTexto: FACTURACION[facturacion], attribution } };
}

/** Campos de GHL a guardar en el upsert. Los IDs vienen de variables de entorno o de este mapa de UTM. */
export const UTM_FIELD_IDS = {
  utm_source: 'k96ikVbLB6JfxXSE2DG1',
  utm_medium: 'sitlucva1eFh1SgpxWLq',
  utm_campaign: 'rI1TDim3BRrjF5IoC7r2',
  utm_content: '8sD386EIim4vYYrwRMXd',
  utm_term: '5upv4d9nF42Q56X2jdP1',
};
export const FIRST_ORIGIN_FIELD = 'RiQFFRZIKDl3m282TAiC';

export function customFields(value, env) {
  const fields = [{ id: env.GHL_REVENUE_FIELD_ID, field_value: value.facturacionTexto }];
  for (const [key, v] of Object.entries(value.attribution)) fields.push({ id: UTM_FIELD_IDS[key], field_value: v });
  return fields;
}

const b64 = s => Buffer.from(s).toString('base64url');
/** Comprobante de 7 días para /api/desafio-whatsapp. */
export function signReceipt(contactId, secret, now = Date.now()) {
  const payload = b64(JSON.stringify({ id: contactId, campaign: DESAFIO_KEY, exp: now + 7 * 86400000 }));
  return payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url');
}
export function verifyReceipt(token, secret, now = Date.now()) {
  const [payload, signature, extra] = String(token || '').split('.');
  if (extra || !payload || !signature) return null;
  const expected = createHmac('sha256', secret).update(payload).digest('base64url');
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(data.id || '') || data.campaign !== DESAFIO_KEY || !(data.exp > now)) return null;
    return data.id;
  } catch { return null; }
}

export { DESAFIO_LABEL };
