import { describe, it, expect } from 'vitest';
import { catalog, findDesigns, tones } from '../src/lib/catalog';
describe('Exploración del catálogo', () => {
  it('da acceso a todas las referencias una sola vez en la vista destacada', () => {
    const ids = findDesigns('', '', -1).map((d) => d.id);
    expect(new Set(ids).size).toBe(catalog.length);
    expect(ids.length).toBe(catalog.length);
  });
  it('combina búsquedas sin tildes con paleta y colocación', () => {
    const results = findDesigns('MARMOL', 'Naturaleza', 1, 2);
    expect(results.map((d) => d.detail)).toEqual(['Laguna · Diagonal']);
  });
  it('conserva los nueve tonos con canales positivos', () => {
    expect(tones).toHaveLength(9);
    for (const [, , ...channels] of tones) expect(channels.every((value) => value > 0)).toBe(true);
  });
});
