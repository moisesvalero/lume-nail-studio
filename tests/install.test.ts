import { describe, expect, it } from 'vitest';
import { instructions } from '../src/lib/install';
describe('Ayuda de instalación', () => {
  it.each([
    ['iPhone Version/18 Mobile Safari', 5, 'iPhone', 'Compartir'],
    ['iPhone CriOS/120 Mobile Safari', 5, 'iPhone', 'Abre esta página en Safari'],
    ['Macintosh Version/18 Safari', 5, 'iPad', 'pantalla de inicio'],
    ['Macintosh Version/18 Safari', 0, 'Mac con Safari', 'Dock'],
    ['Android; wv) Chrome/122', 5, 'Android', 'navegador integrado'],
    ['Android SamsungBrowser/25', 5, 'Android', 'Samsung Internet'],
    ['Windows Chrome/120 Edg/120', 0, 'Microsoft Edge', 'Aplicaciones'],
    ['X11 Firefox/130', 0, 'este navegador', 'Chrome o Edge'],
  ] as const)('%s, %i puntos de contacto', (ua, touches, device, word) => {
    const result = instructions(ua, touches);
    expect(result.device).toBe(device);
    expect(result.steps.join(' ')).toContain(word);
  });
});
