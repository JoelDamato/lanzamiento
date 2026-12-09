import { captureAttribution } from "./attribution";
export type LeadValues = { name: string; email: string; phone: string; revenue: string };
let registrationToken = '';
async function post(path: string, body: unknown) {
  const response = await fetch(path, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'No pudimos procesar la solicitud. Intentá nuevamente.');
  return data;
}
export async function captureLead(values: { email: string; phone: string; consent: boolean }, captureId: string): Promise<string> {
  const data = await post('/api/capture', { ...values, captureId, attribution: captureAttribution(), registrationPage: window.location.origin + window.location.pathname, registrationReferrer: document.referrer });
  return data.captureToken;
}
export async function submitLead(values: LeadValues, captureToken: string): Promise<void> {
  const { token } = await post('/api/register', { ...values, captureToken });
  registrationToken = token;
  try { sessionStorage.setItem('webinar-registration-2026-11-26', token); } catch { /* Memory fallback */ }
}
export async function tagWhatsappClick(): Promise<string> {
  let token=registrationToken;
  try { token ||= sessionStorage.getItem('webinar-registration-2026-11-26') || ''; } catch { /* Memory fallback */ }
  const result=await post('/api/whatsapp',{token});
  if (!result.url) throw new Error('El acceso a la comunidad todavía no está disponible. Intentá nuevamente.');
  return result.url;
}
