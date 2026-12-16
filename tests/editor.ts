import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initial, change, fingers, shapes, lengths } from '../src/lib/options.ts';
import { sculpt } from '../src/lib/nails.ts';
test('Un cambio local conserva el resto y el historial', () => {
  const start = fingers.map(() => ({ ...initial }));
  const changed = change(start, 0, 'design', 2);
  assert.equal(changed[0].finish, 1);
  assert.deepEqual(changed.slice(1), start.slice(1));
  assert.equal(start[0].design, 0);
  assert.ok(change(changed, -1, 'length', 2).every((n) => n.length === 2));
  assert.deepEqual(change(start, 5, 'finish', 1), start);
});
test('Las 60 geometrías conservan el anclaje y tienen normales y UV válidas', () => {
  for (const i of fingers.keys()) {
    const base = sculpt(i, 0, 0).getAttribute('position');
    for (const shape of shapes.keys())
      for (const length of lengths.keys()) {
        const g = sculpt(i, shape, length);
        for (const key of ['position', 'normal', 'uv', 'color'])
          assert.ok(g.getAttribute(key).array.every(Number.isFinite));
        assert.deepEqual(g.getAttribute('position').array.slice(0, 99), base.array.slice(0, 99));
        assert.ok(g.index!.array.every((v) => v < base.count));
        g.dispose();
      }
  }
});
import { catalog, findDesigns } from '../src/lib/catalog.ts';
test('Cada diseño es identificable, se puede buscar y tiene una composición propia', () => {
  assert.equal(catalog.length, 3212);
  assert.equal(new Set(catalog.map((d) => d.name + d.detail)).size, catalog.length);
  assert.equal(findDesigns('marmol', 'Naturaleza', -1).length, 80);
  assert.equal(findDesigns('', 'Botánica', 0).length, 20);
  assert.equal(findDesigns('noexiste', '', -1).length, 0);
});
