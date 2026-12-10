import { lookupPhone } from '../server/desafio.js';
import { assignedSetterWhatsapp } from '../server/launch-setters.js';
import { createNativeStore } from '../server/webinar-native-store.js';
import { NATIVE_CAMPAIGN_ID } from '../server/webinar-native.js';
import { LAUNCH_CAMPAIGN_ID, PREVIOUS_CAMPAIGN_ID } from '../server/launch-routing.js';

const ADVISOR_FIELD = 't4wuwvA3ttgiJOCMviBw';
const WHATSAPP_FIELD = 's8c6GejwM14rq7JT2MVA';
export function advisorWhatsapp(contact, advisorName) {
  const fields = Array.isArray(contact.customFields) ? contact.customFields : [];
  const label = fields.find(f => f.id === ADVISOR_FIELD)?.value;
  // A historical link must not be shown for a different advisor.
  if (typeof label !== 'string' || label.trim().toLowerCase() !== advisorName.trim().toLowerCase()) return null;
  const value = fields.find(f => f.id === WHATSAPP_FIELD)?.value;
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  let number = raw;
  if (/^https?:\/\//i.test(raw)) {
    try {
      const url = new URL(raw);
      if (url.protocol !== 'https:') return null;
      if (url.hostname === 'wa.me') number = url.pathname.slice(1);
      else if (['api.whatsapp.com', 'web.whatsapp.com'].includes(url.hostname) && url.pathname === '/send') number = url.searchParams.get('phone') || '';
      else return null;
    } catch { return null; }
  }
  number = number.replace(/[+\s()-]/g, '');
  return /^[1-9]\d{7,14}$/.test(number) ? `https://wa.me/${number}` : null;
}

export function createAdvisorHandler({ fetchImpl = fetch, store, env = process.env } = {}) {
  // El asesor lo escribe el flujo de GHL en el campo "Setter webinar". La base de datos es un respaldo opcional:
  // sin DATABASE_URL, un contacto sin asesor todavía queda como "pending" en vez de dar error.
  const lookupStore = store || (env.DATABASE_URL || env.POSTGRES_URL ? createNativeStore() : null);
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Método no permitido.' });
    }
    const value = req.body?.identifier ?? req.body?.email;
    const input = typeof value === 'string' ? value.trim() : '';
    const isEmail = input.includes('@');
    const identifier = isEmail ? input.toLowerCase() : lookupPhone(input);
    if (input.length > 254 || (isEmail ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier) : !/^\+[1-9]\d{7,14}$/.test(identifier))) {
      return res.status(400).json({ error: 'Ingresá tu email o teléfono con código de país (por ejemplo, +54).' });
    }
    if (!env.GHL_API_KEY || !env.GHL_LOCATION_ID) {
      return res.status(503).json({ error: 'La consulta no está disponible. Intentá nuevamente en unos minutos.' });
    }
    try {
      const params = new URLSearchParams({ locationId: env.GHL_LOCATION_ID, [isEmail ? 'email' : 'number']: identifier });
      const response = await fetchImpl(`https://services.leadconnectorhq.com/contacts/search/duplicate?${params}`, {
        headers: { Authorization: `Bearer ${env.GHL_API_KEY}`, Version: '2021-07-28' }, signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error('CRM_UNAVAILABLE');
      const { contact } = await response.json();
      if (!contact || contact.locationId !== env.GHL_LOCATION_ID) return res.status(200).json({ status: 'not_found' });
      const match = isEmail ? contact.email?.trim().toLowerCase() === identifier : String(contact.phone || '').replace(/[\s()-]/g, '') === identifier;
      if (!match) return res.status(200).json({ status: 'not_found' });
      // GHL's workflow writes the public advisor assignment directly on the contact.
      const assignedName = contact.customFields?.find(f => f.id === ADVISOR_FIELD)?.value;
      if (typeof assignedName === 'string' && assignedName.trim() && assignedName.length <= 150) {
        const advisorName = assignedName.trim();
        const whatsappUrl = assignedSetterWhatsapp(contact, advisorName) || advisorWhatsapp(contact, advisorName);
        return res.status(200).json({ status: 'found', advisorName, ...(whatsappUrl ? { whatsappUrl } : {}) });
      }
      if (!lookupStore) return res.status(200).json({ status: 'pending' });
      const job = await lookupStore.get({ campaignId: LAUNCH_CAMPAIGN_ID, contactId: contact.id }) || await lookupStore.get({ campaignId: PREVIOUS_CAMPAIGN_ID, contactId: contact.id }) || await lookupStore.get({ campaignId: NATIVE_CAMPAIGN_ID, contactId: contact.id });
      if (!job) return res.status(200).json({ status: 'not_found' });
      if (!job.setterId || !job.setterName?.trim()) return res.status(200).json({ status: 'pending' });
      const advisorName = job.setterName.trim();
      const whatsappUrl = assignedSetterWhatsapp(contact, advisorName, job.setterId) || advisorWhatsapp(contact, advisorName);
      return res.status(200).json({ status: 'found', advisorName, ...(whatsappUrl ? { whatsappUrl } : {}) });
    } catch {
      return res.status(502).json({ error: 'No pudimos consultar tu asesor. Volvé a intentarlo en unos minutos.' });
    }
  };
}
export default createAdvisorHandler();
