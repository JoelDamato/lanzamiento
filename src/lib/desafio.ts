import { captureAttribution } from "./attribution";

export interface DesafioLead {
  nombreCompleto: string;
  facturacion: string;
  facturacionTexto: string;
  telefono: string; // E.164
  pais: string;
}

const TOKEN_KEY = "desafio-registration-2026-12-17";

/**
 * Envía el registro del Desafío. El endpoint /api/desafio-register todavía
 * no existe: se arma en el paso del backend (GHL + reparto de setters).
 */
export async function submitDesafio(lead: DesafioLead): Promise<void> {
  const response = await fetch("/api/desafio-register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...lead,
      attribution: captureAttribution(),
      page: window.location.origin + window.location.pathname,
      referrer: document.referrer,
    }),
  });
  let data: { error?: string; token?: string } = {};
  try { data = await response.json(); } catch { /* respuesta sin cuerpo */ }
  if (!response.ok) throw new Error(data.error || "No pudimos guardar tu registro. Intentá nuevamente.");
  try { if (data.token) sessionStorage.setItem(TOKEN_KEY, data.token); } catch { /* opcional */ }
}

/** Pide el link de la comunidad de WhatsApp (el servidor valida el comprobante del registro). */
export async function communityUrl(): Promise<string> {
  let token = "";
  try { token = sessionStorage.getItem(TOKEN_KEY) || ""; } catch { /* sin storage */ }
  const response = await fetch("/api/desafio-whatsapp", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  let data: { url?: string; error?: string } = {};
  try { data = await response.json(); } catch { /* sin cuerpo */ }
  if (!response.ok || !data.url) throw new Error(data.error || "El acceso al grupo todavía no está disponible. Intentá nuevamente.");
  return data.url;
}
