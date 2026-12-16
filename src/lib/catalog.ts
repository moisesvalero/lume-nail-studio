import { names } from './options.ts';
export const tones = [
  ['Porcelana', '#f6d5c6', 2.81, 3.53, 4.9],
  ['Marfil', '#efc2a8', 2.52, 2.84, 3.21],
  ['Rosado', '#e7ad9c', 2.37, 2.14, 2.85],
  ['Arena', '#dca17b', 2.09, 1.93, 1.77],
  ['Miel', '#c18359', 1.72, 1.29, 1.04],
  ['Canela', '#a7694d', 1.37, 1.08, 1.04],
  ['Avellana', '#915437', 1.03, 0.72, 0.56],
  ['Cacao', '#713f31', 0.65, 0.45, 0.43],
  ['Ébano', '#4c2b25', 0.32, 0.24, 0.25],
] as const;
export const palettes = [
  ['Cereza', 'rojo vino granate', '#92091f', '#ffb3af', '#ffd384'],
  ['Laguna', 'azul turquesa mar', '#075677', '#70e7e4', '#faf9e6'],
  ['Lavanda', 'lila violeta morado', '#7956b0', '#ead3ff', '#fff3bf'],
  ['Champán', 'dorado beige oro boda', '#b48954', '#fff1ce', '#693421'],
  ['Bosque', 'verde esmeralda', '#074837', '#9adbaf', '#ebc578'],
  ['Pétalo', 'rosa pastel boda', '#d98398', '#fff1ed', '#821338'],
  ['Medianoche', 'negro plata oscuro', '#171724', '#b7bcd1', '#ffeed2'],
  ['Melocotón', 'naranja coral pastel', '#e67851', '#ffe4c1', '#8c251d'],
  ['Cobalto', 'azul eléctrico', '#1239a6', '#9dc4ff', '#fffcde'],
  ['Café', 'marrón chocolate nude', '#633727', '#d89d79', '#ffebc8'],
  ['Fucsia', 'rosa neón', '#ce0061', '#ffacd3', '#fff1b1'],
  ['Salvia', 'verde pastel oliva', '#63785c', '#e0e6b8', '#ffeddd'],
  ['Nácar', 'blanco perla boda', '#f8ede5', '#bd968c', '#633044'],
  ['Ciruela', 'morado violeta uva', '#471440', '#db8bd0', '#ffe3bd'],
  ['Limón', 'amarillo sol verano', '#efbb2c', '#fff7ba', '#74401d'],
  ['Rubor', 'rosa nude natural', '#c48b78', '#fce0d4', '#773b35'],
  ['Carbón', 'gris plata metal', '#4a505b', '#e2e8ee', '#ffba99'],
  ['Menta', 'verde agua pastel', '#48bda8', '#d9fff0', '#144059'],
  ['Terracota', 'naranja tierra marrón', '#b4482e', '#ffc09a', '#fff2c7'],
  ['Hielo', 'azul pastel celeste', '#7ca6d4', '#f2faff', '#213061'],
] as const;
const groups = [
  ['Francesas', 'Microfrancesa', 'Doble punta', 'Chevron', 'Ondulada', 'Media luna'],
  ['Efectos', 'Aura', 'Degradado', 'Cromo', 'Terciopelo', 'Purpurina'],
  ['Botánica', 'Margaritas', 'Sakura', 'Hojas', 'Tulipanes', 'Lavandas'],
  ['Geometría', 'Ajedrez', 'Rombos', 'Rayas', 'Cuadros', 'Mosaico'],
  ['Ilustración', 'Corazones', 'Cerezas', 'Lazos', 'Mariposas', 'Besos'],
  ['Naturaleza', 'Leopardo', 'Cebra', 'Carey', 'Vaca', 'Mármol'],
  ['Fantasía', 'Estrellas', 'Galaxia', 'Lunas', 'Destellos', 'Constelación'],
  ['Abstractas', 'Lunares', 'Pinceladas', 'Remolinos', 'Confeti', 'Burbujas'],
];
export const families = groups.map((g) => g[0]);
export const placements = ['Completa', 'Punta', 'Diagonal', 'Enmarcada'];
function normalize(text: string) {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
const tags = [
  'rojo',
  'rosa nude',
  'negro',
  'blanco francesa',
  'dorado purpurina oro',
  'azul',
  'verde',
  'rojo vino',
  'blanco',
  'rosa morado',
  'blanco',
  'rosa',
];
export const catalog = names.map((name, id) => ({
  id,
  name,
  detail: 'Original',
  family: 'Originales',
  motif: -1,
  palette: -1,
  placement: 0,
  search: normalize(name + ' ' + tags[id]),
}));
for (let mode = 0; mode < placements.length; mode++)
  for (let row = 0; row < palettes.length; row++)
    for (let j = 0; j < 40; j++) {
      const group = j % 8,
        index = (Math.floor(j / 8) + group) % 5,
        motif = group * 5 + index;
      const palette = (row + 7 * j) % palettes.length;
      const [color, keywords] = palettes[palette],
        family = families[group],
        name = groups[group][index + 1];
      const detail = color + ' · ' + placements[mode];
      catalog.push({
        id: catalog.length,
        name,
        detail,
        family,
        motif,
        palette,
        placement: mode,
        search: normalize(
          [
            name,
            color,
            keywords,
            family,
            placements[mode],
            [
              'French',
              ['halo', 'ombre ombré', 'metal espejo', 'ojo de gato', 'glitter'][index],
              'flor flores primavera',
              'geométrico',
              'dibujos',
              'animal print',
              'cielo',
              'arte',
            ][group],
          ].join(' '),
        ),
      });
    }
export function findDesigns(query: string, family: string, palette: number, placement = -1) {
  const words = normalize(query).split(/\s+/);
  if (!family && !query && palette === -1 && placement === -1) {
    const featured = [0, 3, 14, 9, 16, 19, 21, 26];
    return [...featured.map((i) => catalog[i]), ...catalog.filter((d) => !featured.includes(d.id))];
  }
  return catalog.filter(
    (d) =>
      (placement === -1 || d.placement === placement) &&
      (!family || family === d.family) &&
      (palette === -1 || palette === d.palette) &&
      words.every((w) => d.search.includes(w)),
  );
}
