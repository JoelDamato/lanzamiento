// PÍXEL DE META + API DE CONVERSIONES.
//
// El píxel se carga en index.html (ID público en src/config.ts). Cada evento se
// dispara dos veces con el mismo identificador para que Meta lo deduplique:
//   - en el navegador, con el píxel (fbq)
//   - en el servidor, con /api/meta-capi (api/meta-capi.js), que usa el token
//     guardado en Vercel. El token nunca está en el código del navegador.
//
// Mapa de eventos (cada uno con su identificador para deduplicar):
//
//   Se envía el formulario
//     calificado     -> Subscribe + Lead
//     no calificado  -> Subscribe
//   Clic en "Entrar al grupo de WhatsApp"
//     calificado     -> CompleteRegistration + SubmitApplication  (evento a optimizar)
//     no calificado  -> CompleteRegistration
//   Clic en "Agregar a Google Calendar" (las dos thank you)
//                    -> ViewContent
//
// Cada evento lleva el parámetro lead_quality ("calificado" o "no_calificado")
// para poder separarlos en el administrador de eventos.

import { META_PIXEL_ID } from "@/config";

export const PIXEL_ENABLED = true;

type Quality = "calificado" | "no_calificado";

export type PixelUser = { name: string; email: string; phone: string };

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

const EVENT_ID_KEY = "fb_event_id_2026_12_17";
const USER_KEY = "fb_lead_user_2026_12_17";
const META_QUALITY_KEY = "fb_meta_quality_2026_12_17";
let metaEligible: boolean | undefined;
const CAPI_ENDPOINT = "/api/meta-capi";

/** Identificador base (reg_{uuid}) que se comparte entre eventos para deduplicar. */
export const getBaseEventId = (): string | null => {
  try {
    let id = localStorage.getItem(EVENT_ID_KEY);
    if (!id) {
      const uuid =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
      id = `reg_${uuid}`;
      localStorage.setItem(EVENT_ID_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
};

/** Datos del lead para las thank you (se guardan solo en esta pestaña). */
const saveUser = (user: PixelUser) => {
  try {
    sessionStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    // sin almacenamiento, los eventos salen sin datos personales
  }
};

const loadUser = (): PixelUser | null => {
  try {
    const raw = sessionStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as PixelUser) : null;
  } catch {
    return null;
  }
};

const cookie = (name: string): string | undefined => {
  try {
    const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : undefined;
  } catch {
    return undefined;
  }
};

/** Envía el mismo evento al servidor (API de conversiones). */
const sendToServer = (name: string, eventId: string, quality: Quality) => {
  try {
    void fetch(CAPI_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      keepalive: true,
      body: JSON.stringify({
        event_name: name,
        event_id: eventId,
        event_source_url: window.location.href,
        lead_quality: quality,
        fbp: cookie("_fbp"),
        fbc: cookie("_fbc"),
        user: loadUser() ?? undefined,
      }),
    }).catch(() => undefined);
  } catch {
    // el seguimiento nunca bloquea al usuario
  }
};

const fired: Record<string, boolean> = {};

/** Dispara un evento estándar una sola vez por carga de página. */
const fire = (name: string, prefix: string, quality: Quality) => {
  if (!PIXEL_ENABLED) return;
  try {
    const base = getBaseEventId();
    if (!base) return;
    const key = `${prefix}:${name}`;
    if (fired[key]) return;
    fired[key] = true;
    const eventId = `${prefix}_${base}`;
    if (typeof window.fbq === "function") {
      window.fbq("track", name, { lead_quality: quality }, { eventID: eventId });
    }
    // Se envía igual si el navegador bloqueó el píxel: para eso está la API.
    sendToServer(name, eventId, quality);
  } catch {
    // el seguimiento nunca bloquea al usuario
  }
};

export const trackFormSubmitted = (qualified: boolean, user?: PixelUser, eligible = qualified) => {
  metaEligible = qualified && eligible;
  try { sessionStorage.setItem(META_QUALITY_KEY, String(metaEligible)); } catch { /* Keep the in-memory value. */ }
  const quality: Quality = metaEligible ? "calificado" : "no_calificado";
  if (user) {
    saveUser(user);
    // Coincidencia avanzada: mejora la calidad con que Meta reconoce a la persona.
    try {
      const digitsOnly = user.phone.replace(/\D/g, "");
      const first = user.name.trim().split(/\s+/)[0]?.toLowerCase();
      if (PIXEL_ENABLED && typeof window.fbq === "function") {
        window.fbq("init", META_PIXEL_ID, {
          em: user.email.trim().toLowerCase() || undefined,
          ph: digitsOnly || undefined,
          fn: first || undefined,
        });
      }
    } catch {
      // opcional
    }
  }
  fire("Subscribe", "sub", quality);
  if (metaEligible) fire("Lead", "lead", quality);
};

export const trackWhatsappClick = (qualified: boolean) => {
  let eligible = metaEligible;
  try { if (eligible === undefined && sessionStorage.getItem(META_QUALITY_KEY) !== null) eligible = sessionStorage.getItem(META_QUALITY_KEY) === 'true'; } catch { /* Use in-memory value. */ }
  const optimized = qualified && eligible !== false;
  const quality: Quality = optimized ? "calificado" : "no_calificado";
  fire("CompleteRegistration", "reg", quality);
  if (optimized) fire("SubmitApplication", "app", quality);
};

export const trackCalendarClick = (qualified: boolean) => {
  fire("ViewContent", "vc", qualified ? "calificado" : "no_calificado");
};
