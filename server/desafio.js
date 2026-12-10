// Lógica pura del Desafío 17/12: validación, normalización y comprobante firmado.
// Sin red ni base de datos: se prueba en tests/desafio.test.mjs.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { DESAFIO_KEY, DESAFIO_LABEL } from '../shared/launch.js';

// Debe coincidir con RANGOS en src/copy/desafio.ts.
export const FACTURACION = {
  'lt500k': 'Menos de $500.000 al mes',
  '500k-1M': 'Entre $500.000 y $1.000.000 al mes',
  '1M-3M': 'Entre $1.000.000 y $3.000.000 al mes',
  '3M-5M': 'Entre $3.000.000 y $5.000.000 al mes',
  '5M-10M': 'Entre $5.000.000 y $10.000.000 al mes',
  '10M-30M': 'Entre $10.000.000 y $30.000.000 al mes',
  '30M-50M': 'Entre $30.000.000 y $50.000.000 al mes',
  'gt50M': 'Más de $50.000.000 al mes',
  'prefiero-no-decirlo': 'Prefiero no decirlo',
};
// Lo que se guarda en GHL (GHL_REVENUE_FIELD_ID) es el mismo texto de los 5 rangos de siempre,
// para no cambiar el reparto de setters ni los flujos de GHL. La persona elige entre las 9 opciones en pesos.
export const FACTURACION_CRM = {
  'lt500k': 'Menos de $1.000.000',
  '500k-1M': 'Menos de $1.000.000',
  '1M-3M': 'Entre $1.000.000 y $3.000.000',
  '3M-5M': 'Entre $3.000.000 y $10.000.000',
  '5M-10M': 'Entre $3.000.000 y $10.000.000',
  '10M-30M': 'Más de $10.000.000',
  '30M-50M': 'Más de $10.000.000',
  'gt50M': 'Más de $10.000.000',
  'prefiero-no-decirlo': 'Prefiero no decirlo',
};

export const phoneValue = value => (typeof value === 'string' ? value.replace(/[\s()-]/g, '') : '');
export const validPhone = value => /^\+[1-9]\d{7,14}$/.test(value);

/**
 * Teléfono tal como lo escribe la persona al buscar su asesor -> E.164 como lo guarda el registro.
 * Acepta "+54 9 11 2345-6789", "+54 11 2345 6789", "11 2345 6789", "011 15 2345 6789" (Argentina por defecto).
 * Devuelve '' si no parece un teléfono.
 */
export function lookupPhone(input) {
  const raw = String(input || '').trim();
  if (!/^\+?[\d\s().-]+$/.test(raw)) return '';
  const digits = raw.replace(/\D/g, '');
  const plus = raw.startsWith('+');
  let e164;
  if (plus || digits.startsWith('00')) e164 = digits.replace(/^00/, '');
  else if (digits.startsWith('54')) e164 = digits;
  else {
    // Argentina sin código de país: sin 0 inicial y sin el 15 del celular.
    let d = digits.replace(/^0/, '');
    if (d.length === 12 && /^\d{2,4}15/.test(d)) d = d.replace(/^(\d{2,4})15/, '$1');
    e164 = d.length === 10 ? '54' + d : d.length === 11 && d.startsWith('9') ? '54' + d : '';
  }
  // Los celulares argentinos se guardan como +549...
  if (/^54(?!9)\d{10}$/.test(e164)) e164 = '549' + e164.slice(2);
  const out = '+' + e164;
  return validPhone(out) ? out : '';
}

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
  return { ok: true, value: { nombre, ...splitName(nombre), telefono, facturacion, facturacionTexto: FACTURACION_CRM[facturacion], attribution } };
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
