import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
// Root, free edge, half-width and lateral tilt measured on Lola Stray's five nail beds.
const beds = [
  [12.081, 0.376, 7.037, 13.35, 0.257, 7.811, 0.566, -1.02],
  [20.516, 0.037, 4.086, 21.726, -0.078, 4.417, 0.466, 0],
  [22.02, 0.371, -0.036, 23.504, 0.235, 0.036, 0.512, 0],
  [20.402, 0.307, -3.218, 21.655, 0.192, -3.284, 0.437, 0],
  [17.6, 0.341, -6.729, 18.669, 0.24, -7.012, 0.394, 0],
];
export function sculpt(finger: number, shape: number, length: number) {
  const bed = beds[finger],
    root = new Vector3(...bed.slice(0, 3)),
    axis = new Vector3(...bed.slice(3, 6)).sub(root);
  const span = axis.length(),
    radius = bed[6];
  axis.normalize();
  const across = new Vector3(-axis.z, bed[7], axis.x).normalize();
  const up = across.clone().cross(axis).normalize();
  across.crossVectors(axis, up).normalize();
  const vertices: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const rows = 38,
    cols = 32,
    stride = cols + 1,
    layer = (rows + 1) * stride;
  for (let side = 0; side < 2; side++)
    for (let i = 0; i <= rows; i++) {
      const t = i / rows,
        extension = [0.09, 0.43, 0.84][length];
      const taper = Math.max(0, (t - 0.48) / 0.52);
      const width = [
        Math.sqrt(1 - 0.992 * taper * taper),
        1 - 0.07 * taper ** 8,
        Math.sqrt(1 - 0.986 * taper ** 4),
        1 - 0.38 * taper,
      ][shape];
      for (let j = 0; j <= cols; j++) {
        const u = (2 * j) / cols - 1;
        const x =
          t * 1.09 +
          (extension - 0.09) * Math.max(0, (t - 0.5) * 2) +
          0.18 * (1 - Math.sqrt(1 - u * u)) * (1 - t) ** 5 -
          (shape === 1 || shape === 3 ? 0.035 * u ** 6 * t ** 6 : 0);
        const h =
          (finger === 0 ? 0.079 : 0.032) +
          0.085 * Math.sin(Math.PI * t) -
          0.115 * (u * width) ** 2 -
          0.055 * side -
          0.032 * Math.max(0, x - 1) ** 2;
        const p = root
          .clone()
          .addScaledVector(axis, x * span)
          .addScaledVector(across, u * width * radius)
          .addScaledVector(up, h);
        vertices.push(...p.toArray());
        const shade = 1 - 0.33 * Math.pow(1 - t, 10) - 0.22 * Math.pow(u, 6) - side * 0.23;
        colors.push(shade, shade, shade);
        uv.push(0.5 + 0.5 * u * width, t);
        const a = side * layer + i * stride + j;
        if (i < rows && j < cols) {
          const face = [a, a + 1, a + stride, a + 1, a + stride + 1, a + stride];
          indices.push(...(side ? face.reverse() : face));
        }
        if (!side) {
          const edge = (b: number, c: number) => indices.push(b, b + layer, c, c, b + layer, c + layer);
          if (i === 0 && j < cols) edge(a, a + 1);
          if (i === rows && j < cols) edge(a + 1, a);
          if (j === 0 && i < rows) edge(a + stride, a);
          if (j === cols && i < rows) edge(a, a + stride);
        }
      }
    }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
