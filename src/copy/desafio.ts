// Contenido del Desafío 17/12 (maquetas Desafio_inscripcion y Desafio_gracias).
// Todo lo que cambia entre lanzamientos vive acá o en src/config.ts.

export const DESAFIO_START_ISO = "2026-12-17T19:00:00-03:00";
export const DESAFIO_END_ISO = "2026-12-17T21:00:00-03:00";

// Opciones del campo de GHL "Nivel de facturación promedio mensual del negocio (En Pesos Argentinos)": el texto debe ser idéntico.
export const RANGOS = [
  { v: "lt500k", t: "Menos de $500.000 al mes" },
  { v: "500k-1M", t: "Entre $500.000 y $1.000.000 al mes" },
  { v: "1M-3M", t: "Entre $1.000.000 y $3.000.000 al mes" },
  { v: "3M-5M", t: "Entre $3.000.000 y $5.000.000 al mes" },
  { v: "5M-10M", t: "Entre $5.000.000 y $10.000.000 al mes" },
  { v: "10M-30M", t: "Entre $10.000.000 y $30.000.000 al mes" },
  { v: "30M-50M", t: "Entre $30.000.000 y $50.000.000 al mes" },
  { v: "gt50M", t: "Más de $50.000.000 al mes" },
  { v: "prefiero-no-decirlo", t: "Prefiero no decirlo" },
] as const;

export const TEMAS = [
  { t: "Costos fijos y variables.", d: "Cuáles son, cómo se calculan y por qué cambian todo a la hora de poner precios." },
  { t: "Tu sueldo como dueño.", d: "Cuánto te podés pagar sin descapitalizar el negocio." },
  { t: "Finanzas personales vs. del negocio.", d: "Cómo separarlas para dejar de mezclar la plata de la casa con la de la empresa." },
  { t: "¿Cómo saber cuánto gano?", d: "El cálculo simple para ver qué te queda de verdad a fin de mes." },
  { t: "¿Dónde está la plata de mis ventas?", d: "Por qué vendés y no ves la plata, y cómo encontrarla." },
  { t: "Cómo elegir tu sistema de gestión.", d: "Qué tiene que tener para profesionalizar tus números." },
];

export const CASOS = [
  { q: "Estamos muy agradecidos por el trabajo en costos que hicieron y por el aumento de rentabilidad que logramos.", e: "Noly Argentina", p: "", l: "noly.jpg" },
  { q: "Hicieron un excelente trabajo en costos en todos nuestros productos que nos permitieron tomar acciones para llegar a nuevos clientes siendo rentables.", e: "Romipack", p: "Jesica Korn", l: "romipack.jpg" },
  { q: "Ganamos mucha claridad a la hora de ver la rentabilidad por canal y también rentabilidad a nivel empresa.", e: "Franquicia de Mi gusto", p: "Matias Bruno", l: "migusto.jpg" },
  { q: "Gracias al método pude identificar fugas y recuperé dinero que ni siquiera sabía que estaba perdiendo. Fue un antes y un después para la rentabilidad de la empresa.", e: "VM Global Store", p: "Marco Mariña", l: "vmglobal.jpg" },
  { q: "Con Matías trabajamos con los costos y precios, comisiones de pasarelas de pagos, y estados de resultados para saber realmente cuánta rentabilidad nos dejaba cada medio de cobro.", e: "Rudolf", p: "Tomás Ferrari", l: "rudolf.jpg" },
  { q: "Éramos muy buenos evaluando lo que pasó, pero con lo que trabajamos con Matías ahora podemos proyectar a futuro. Esta nueva economía nos obliga a ser mejores empresarios y el MEG fue clave para la profesionalización de nuestras finanzas.", e: "Climatización HD", p: "Diego Hirschfeld", l: "climatizacionhd.jpg" },
];

export interface Pais { c: string; n: string; p: string; h: string; min: number }
export const PAISES: Pais[] = [
  { c: "54", n: "🇦🇷", p: "11 2345 6789", h: "Con código de área, sin el 0 ni el 15.", min: 10 },
  { c: "598", n: "🇺🇾", p: "94 123 456", h: "Sin el 0 inicial.", min: 8 },
  { c: "56", n: "🇨🇱", p: "9 1234 5678", h: "", min: 9 },
  { c: "52", n: "🇲🇽", p: "55 1234 5678", h: "", min: 10 },
  { c: "57", n: "🇨🇴", p: "300 123 4567", h: "", min: 10 },
  { c: "51", n: "🇵🇪", p: "912 345 678", h: "", min: 9 },
  { c: "595", n: "🇵🇾", p: "981 123 456", h: "", min: 9 },
  { c: "591", n: "🇧🇴", p: "7123 4567", h: "", min: 8 },
  { c: "593", n: "🇪🇨", p: "99 123 4567", h: "", min: 9 },
  { c: "34", n: "🇪🇸", p: "612 34 56 78", h: "", min: 9 },
  { c: "1", n: "🇺🇸", p: "305 123 4567", h: "", min: 10 },
  { c: "", n: "🌎 Otro", p: "+ código y número", h: "Escribí el número completo con el código de país.", min: 8 },
];

/** Normaliza a E.164. Devuelve null si el número no alcanza el largo mínimo del país. */
export function telE164(pais: Pais, raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (!pais.c) return d.length >= pais.min ? "+" + d : null;
  if (d.startsWith(pais.c) && d.length > pais.min) d = d.slice(pais.c.length);
  d = d.replace(/^0+/, "");
  if (pais.c === "54" && !(d.startsWith("9") && d.length === 11)) d = "9" + d;
  const core = pais.c === "54" ? d.slice(1) : d;
  return core.length >= pais.min ? "+" + pais.c + d : null;
}

export interface AgendaItem { f: string; h: string; t: string; d: string; g?: string; big?: boolean }
export const AGENDA: AgendaItem[] = [
  { f: "2026-12-10", h: "Hoy", t: "Entrás al grupo y te presentás", d: "Contá qué vendés y hace cuánto tenés tu negocio." },
  { f: "2026-12-12", h: "Regalo", t: "Regalo 1: app de rentabilidad", d: "Cargás costo y precio de tus productos y ves cuánto te deja cada uno.", g: "Pedíselo a tu asesor" },
  { f: "2026-12-14", h: "Regalo", t: "Regalo 2: calculadora de punto de equilibrio", d: "Cuánto tenés que vender para cubrir gastos fijos y tu sueldo.", g: "Pedíselo a tu asesor" },
  { f: "2026-12-16", h: "Regalo", t: "Regalo 3: estado de resultados simple", d: "Para ver, con tus números, cuánto ganaste en el mes.", g: "Pedíselo a tu asesor" },
  { f: "2026-12-17", h: "19 hs", t: "Desafío en vivo: ordená las finanzas de tu negocio", d: "El link se comparte en el grupo. Es en vivo y no queda grabado.", big: true },
];
