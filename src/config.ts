// Datos del lanzamiento en un solo lugar. Si algo cambia (fecha, links, cifras),
// se cambia acá y se actualiza en toda la página.

export const CLASS_TITLE =
  "herramientas y pasos para lograr entre un 5 y un 15% extra de rentabilidad";

// Jueves 26 de noviembre de 2026, 19:00 hs de Argentina (UTC-3).
export const CLASS_START_ISO = "2026-11-26T19:00:00-03:00";
// Duración que se usa para el evento de calendario (minutos). A confirmar.
export const CLASS_DURATION_MIN = 90;

export const CLASS_DATE_LABEL = "Jueves 26 de noviembre";
export const CLASS_TIME_LABEL = "19:00 hs";

// Comunidad de WhatsApp del lanzamiento.
export const WHATSAPP_COMMUNITY_URL = "/api/whatsapp";

// Cifra de prueba social: empresas y PyMEs acompañadas con MEG.
export const STAT_COMPANIES = "+500";

// Reproductores VTurb y manifiestos para la precarga de cada página.
export const LANDING_VSL = {
  playerId: "6afc67eacc4ed3efbb584a54",
  videoId: "6afc67d623042be373eb2ee7",
};
export const THANKS_VSL = {
  playerId: "6afc67f54249ba0dec31b14f",
  videoId: "6afc67ecd47be1f668f06316",
};

// Píxel de Meta (el ID es público). El token de la API de conversiones NO va acá:
// vive solo en el servidor, en la variable de entorno META_CAPI_TOKEN de Vercel.
export const META_PIXEL_ID = "871683891257529";

export const CLASS_SHORT_DATE = "26/11";
export const ADVISOR_PATH = "/mi-consultor";
