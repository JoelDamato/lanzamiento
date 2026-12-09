// Los tres regalos: el mismo texto se usa en la landing y en las thank you.
export interface Gift {
  pain: string;
  title: string;
  body: string;
}

export const GIFTS: Gift[] = [
  {
    pain: "Me cuesta ganar plata",
    title: "Analizador de Costos y Precios",
    body: "Cargá tus costos en una tarde y mirá el margen real de tu producto estrella, para entender si ahí se está yendo tu rentabilidad.",
  },
  {
    pain: "No sé si estoy ganando o perdiendo",
    title: "Estado de Situación de Rentabilidad",
    body: "Armá la radiografía de tu empresa y entendé cuánto ganás realmente.",
  },
  {
    pain: "Siempre llego a fin de mes con las cuentas en rojo",
    title: "Cash Flow Proyectado",
    body: "Armá tu flujo de fondos proyectado, mirá tus saldos con anticipación y tomá decisiones para llegar siempre con la caja ordenada.",
  },
];
