// Titulares del hero para la original (/) y las tres landings del test (/1, /2 y /3).
// Solo cambia el titular: el subtítulo y el resto de la página son iguales.
// La frase resaltada va con el marcador verde plano con letras blancas.

export type HeroVariantId = 0 | 1 | 2 | 3;

export interface HeroVariant {
  before: string;
  highlight: string;
  after: string;
}

export const HERO_VARIANTS: Record<HeroVariantId, HeroVariant> = {
  // /: promesa original
  0: {
    before: "Te regalo las herramientas y pasos para lograr",
    highlight: "entre un 5 y un 15% extra de rentabilidad",
    after: "con tu misma facturación",
  },
  // /1: rentabilidad que hoy se pierde sin verla
  1: {
    before: "Te regalo las herramientas y pasos para encontrar",
    highlight: "entre un 5 y un 15% de rentabilidad",
    after: "que hoy se te está yendo sin que lo veas",
  },
  // /2: dónde se gana y dónde se pierde
  2: {
    before: "Te regalo las herramientas y pasos para saber dónde ganás, dónde perdés y cómo sumar",
    highlight: "entre un 5 y un 15% de rentabilidad",
    after: "sin vender más",
  },
  // /3: más rentabilidad para arrancar 2027
  3: {
    before: "Te regalo las herramientas y pasos para arrancar 2027 con",
    highlight: "entre un 5 y un 15% más de rentabilidad",
    after: "sin vender más",
  },
};
