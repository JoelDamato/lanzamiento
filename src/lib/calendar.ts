import { CLASS_DURATION_MIN, CLASS_START_ISO, CLASS_TITLE, WHATSAPP_COMMUNITY_URL } from "@/config";

const toGoogleDate = (d: Date) =>
  d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export const buildGoogleCalendarUrl = (): string => {
  const start = new Date(CLASS_START_ISO);
  const end = new Date(start.getTime() + CLASS_DURATION_MIN * 60 * 1000);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Clase en vivo con Matías Randazzo: ${CLASS_TITLE}`,
    dates: `${toGoogleDate(start)}/${toGoogleDate(end)}`,
    ctz: "America/Argentina/Buenos_Aires",
    details: [
      "Clase en vivo y gratis con Matías Randazzo.",
      `En la clase: ${CLASS_TITLE}.`,
      "Hora de Argentina: 19:00 hs.",
      "Entrá desde una compu, en un lugar tranquilo, y tené a mano un cuaderno o una calculadora.",
      `El link para entrar se manda por la comunidad de WhatsApp: ${WHATSAPP_COMMUNITY_URL}`,
    ].join("\n\n"),
    location: "En vivo, online. El link llega por la comunidad de WhatsApp",
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};

/** Abre Google Calendar en una ventana emergente; si el navegador la bloquea, abre una pestaña. */
export const openCalendarPopup = (): void => {
  const url = buildGoogleCalendarUrl();
  const w = 640;
  const h = 760;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - w) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - h) / 2));
  const popup = window.open(
    url,
    "agendar-clase",
    `popup=yes,width=${w},height=${h},left=${left},top=${top}`,
  );
  if (!popup) window.open(url, "_blank", "noopener");
};
