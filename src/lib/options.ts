export const fingers = ['Pulgar', 'Índice', 'Corazón', 'Anular', 'Meñique'];
export const shapes = ['Almendra', 'Cuadrada', 'Redonda', 'Ataúd'];
export const lengths = ['Corto', 'Medio', 'Largo'];
export const finishes = ['Brillo', 'Mate'];
export const names = [
  'Rojo clásico',
  'Rosa nude',
  'Negro mate',
  'Francesa',
  'Oro glitter',
  'Azul zafiro',
  'Verde jade',
  'Burdeos',
  'Blanco leche',
  'Ojo de gato',
  'Mármol',
  'Corazones',
];
export const initial = { design: 0, shape: 0, length: 1, finish: 0 };
export type Nail = typeof initial;
export function change(nails: Nail[], target: number, key: keyof Nail, value: number) {
  return nails.map((n, i) =>
    target !== -1 && target !== i
      ? n
      : { ...n, [key]: value, ...(key === 'design' ? { finish: value === 2 ? 1 : 0 } : {}) },
  );
}
