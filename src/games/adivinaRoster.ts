/**
 * Pack individual para «Adivina quién?» (public/adivina/faces/*.jpg).
 * 24 personajes cuadrados (~396×345) con nombre en la imagen.
 */

export type AdivinaGender = 'M' | 'F'

export type AdivinaHair =
  | 'bald'
  | 'black'
  | 'brown'
  | 'blonde'
  | 'red'
  | 'white'
  | 'blue'

export type AdivinaCharacter = {
  id: string
  name: string
  /** Ruta pública de la cara */
  src: string
  gender: AdivinaGender
  hair: AdivinaHair
  /**
   * Bigote: pelo encima del labio superior (Óscar, Tomás…).
   * Independiente de la barba: Mateo tiene ambos.
   */
  mustache: boolean
  /**
   * Barba: pelo en mentón / mejillas / perilla (Kenji, Víctor…).
   * No incluye solo bigote.
   */
  beard: boolean
  glasses: boolean
  /** Gorra, sombrero, gorro, turbante, diadema/cinta en la cabeza */
  hat: boolean
  earrings: boolean
  freckles: boolean
  eyepatch: boolean
}

export const ADIVINA_FACES_DIR = '/adivina/faces'

/** @deprecated El sheet ya no se usa; se mantienen por compat. */
export const ADIVINA_PACK = '/adivina/pack.jpg'
export const ADIVINA_PACK_COLS = 4
export const ADIVINA_PACK_ROWS = 6

function face(id: string): string {
  return `${ADIVINA_FACES_DIR}/${id}.jpg`
}

/** 24 personajes del pack nuevo */
export const ADIVINA_CHARACTERS: AdivinaCharacter[] = [
  {
    id: 'emma',
    name: 'Emma',
    src: face('emma'),
    gender: 'F',
    hair: 'white',
    mustache: false,
    beard: false,
    glasses: true,
    hat: false,
    earrings: true,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'kenji',
    name: 'Kenji',
    src: face('kenji'),
    gender: 'M',
    hair: 'black',
    mustache: false,
    beard: true,
    glasses: false,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'victor',
    name: 'Víctor',
    src: face('victor'),
    gender: 'M',
    hair: 'bald',
    mustache: true,
    beard: true,
    glasses: false,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'alicia',
    name: 'Alicia',
    src: face('alicia'),
    gender: 'F',
    hair: 'blonde',
    mustache: false,
    beard: false,
    glasses: true,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'zara',
    name: 'Zara',
    src: face('zara'),
    gender: 'F',
    hair: 'black',
    mustache: false,
    beard: false,
    glasses: false,
    hat: false,
    earrings: true,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'elena',
    name: 'Elena',
    src: face('elena'),
    gender: 'F',
    hair: 'white',
    mustache: false,
    beard: false,
    glasses: true,
    hat: false,
    earrings: true,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'ahmed',
    name: 'Ahmed',
    src: face('ahmed'),
    gender: 'M',
    hair: 'black',
    mustache: true,
    beard: true,
    glasses: false,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'chloe',
    name: 'Chloe',
    src: face('chloe'),
    gender: 'F',
    hair: 'brown',
    mustache: false,
    beard: false,
    glasses: false,
    hat: false,
    earrings: false,
    freckles: true,
    eyepatch: false,
  },
  {
    id: 'carlos',
    name: 'Carlos',
    src: face('carlos'),
    gender: 'M',
    hair: 'brown',
    mustache: false,
    beard: false,
    glasses: false,
    hat: true,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'pablo',
    name: 'Pablo',
    src: face('pablo'),
    gender: 'M',
    hair: 'brown',
    mustache: false,
    beard: false,
    glasses: false,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: true,
  },
  {
    id: 'bruno',
    name: 'Bruno',
    src: face('bruno'),
    gender: 'M',
    hair: 'bald',
    mustache: true,
    beard: true,
    glasses: true,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'nia',
    name: 'Nia',
    src: face('nia'),
    gender: 'F',
    hair: 'black',
    mustache: false,
    beard: false,
    glasses: false,
    hat: true,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'oliver',
    name: 'Oliver',
    src: face('oliver'),
    gender: 'M',
    hair: 'blonde',
    mustache: false,
    beard: false,
    glasses: false,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'luis',
    name: 'Luis',
    src: face('luis'),
    gender: 'M',
    hair: 'brown',
    mustache: false,
    beard: false,
    glasses: false,
    hat: true,
    earrings: false,
    freckles: true,
    eyepatch: false,
  },
  {
    id: 'yuki',
    name: 'Yuki',
    src: face('yuki'),
    gender: 'F',
    hair: 'black',
    mustache: false,
    beard: false,
    glasses: true,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'mateo',
    name: 'Mateo',
    src: face('mateo'),
    gender: 'M',
    hair: 'brown',
    mustache: true,
    beard: true,
    glasses: false,
    hat: true,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'oscar',
    name: 'Óscar',
    src: face('oscar'),
    gender: 'M',
    hair: 'red',
    mustache: true,
    beard: false,
    glasses: false,
    hat: true,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'lucia',
    name: 'Lucía',
    src: face('lucia'),
    gender: 'F',
    hair: 'blue',
    mustache: false,
    beard: false,
    glasses: false,
    hat: false,
    earrings: true,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'sara',
    name: 'Sara',
    src: face('sara'),
    gender: 'F',
    hair: 'black',
    mustache: false,
    beard: false,
    glasses: false,
    hat: false,
    earrings: true,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'amina',
    name: 'Amina',
    src: face('amina'),
    gender: 'F',
    hair: 'black',
    mustache: false,
    beard: false,
    glasses: false,
    hat: true,
    earrings: true,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'sofia',
    name: 'Sofía',
    src: face('sofia'),
    gender: 'F',
    hair: 'red',
    mustache: false,
    beard: false,
    glasses: true,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'gom',
    name: 'Gom',
    src: face('gom'),
    gender: 'M',
    hair: 'brown',
    mustache: false,
    beard: false,
    glasses: false,
    hat: false,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'diego',
    name: 'Diego',
    src: face('diego'),
    gender: 'M',
    hair: 'brown',
    mustache: true,
    beard: true,
    glasses: false,
    hat: true,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
  {
    id: 'tomas',
    name: 'Tomás',
    src: face('tomas'),
    gender: 'M',
    hair: 'white',
    mustache: true,
    beard: false,
    glasses: true,
    hat: true,
    earrings: false,
    freckles: false,
    eyepatch: false,
  },
]
