import { crmClient } from '../server/launch-crm.js';
import { customFields, FIRST_ORIGIN_FIELD, parseRegistration, signReceipt, DESAFIO_LABEL } from '../server/desafio.js';
import { DESAFIO_REGISTERED_TAG } from '../shared/launch.js';

export const config = { maxDuration: 60 };

/**
 * Registro del Desafío 17/12: guarda el contacto en GHL (WhatsApp como identificador)
 * y agrega la etiqueta que dispara el flujo de GHL, que pide turno a /api/launch-turn,
 * asigna al setter como seguidor y avisa. Esta función no asigna usuarios.
 */
export function createDesafioRegisterHandler({ env = process.env, call = crmClient(env) } = {}) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });
    if (!env.GHL_API_KEY || !env.GHL_LOCATION_ID || !env.GHL_REVENUE_FIELD_ID) {
      return res.status(503).json({ error: 'El registro todavía no está disponible. Intentá nuevamente en unos minutos.' });
    }
    const parsed = parseRegistration(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });
    const v = parsed.value;
    try {
      const { contact } = await call('/contacts/upsert', {
        locationId: env.GHL_LOCATION_ID,
        firstName: v.firstName,
        lastName: v.lastName,
        name: v.nombre,
        phone: v.telefono,
        source: 'desafio-17-12',
        customFields: customFields(v, env),
        createNewIfDuplicateAllowed: false,
      });
      const id = contact?.id;
      if (!id) throw new Error('CONTACT_MISSING');
      // "Primer Origen" solo se completa si estaba vacío: no pisa el historial.
      const current = await call(`/contacts/${encodeURIComponent(id)}`, undefined, 'GET');
      const first = current.contact?.customFields?.find(f => f.id === FIRST_ORIGIN_FIELD)?.value;
      if (first == null || String(first).trim() === '') {
        await call(`/contacts/${encodeURIComponent(id)}`, { customFields: [{ id: FIRST_ORIGIN_FIELD, field_value: DESAFIO_LABEL }] }, 'PUT');
      }
      // Última acción: dispara el flujo de reparto de setters.
      await call(`/contacts/${encodeURIComponent(id)}/tags`, { tags: [DESAFIO_REGISTERED_TAG] });
      return res.status(200).json({ token: signReceipt(id, env.GHL_API_KEY) });
    } catch (e) {
      if (e.code === 'CRM_DUPLICATE_CONTACT') {
        return res.status(409).json({ error: 'Ese WhatsApp ya está asociado a otro contacto. Escribinos para ayudarte.' });
      }
      console.error('Desafio registration failed:', e.message);
      return res.status(502).json({ error: 'No pudimos completar tu registro. Intentá nuevamente.' });
    }
  };
}
export default createDesafioRegisterHandler();
