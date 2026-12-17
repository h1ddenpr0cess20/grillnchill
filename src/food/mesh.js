/** Area-weighted face normals, summed at each corner: a smooth skin over a lumpy shape. */
export function vertexNormals(positions, index) {
  const out = new Float64Array(positions.length);
  for (let k = 0; k < index.length; k += 3) {
    const a = index[k] * 3, b = index[k + 1] * 3, c = index[k + 2] * 3;
    const ex = positions[b] - positions[a], ey = positions[b + 1] - positions[a + 1], ez = positions[b + 2] - positions[a + 2];
    const fx = positions[c] - positions[a], fy = positions[c + 1] - positions[a + 1], fz = positions[c + 2] - positions[a + 2];
    const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
    for (const v of [a, b, c]) {
      out[v] += nx;
      out[v + 1] += ny;
      out[v + 2] += nz;
    }
  }
  for (let v = 0; v < out.length; v += 3) {
    const l = Math.hypot(out[v], out[v + 1], out[v + 2]) || 1;
    out[v] /= l;
    out[v + 1] /= l;
    out[v + 2] /= l;
  }
  return out;
}

/**
 * A closed grid between two poles: `rings` rows of `columns` points each,
 * joined round and down, the first row closed off by one point and the last
 * by another — a sphere's topology, whatever shape the points make. Returns
 * the triangle index into [pole A, ...rows, pole B].
 */
export function poledGrid(columns, rings) {
  const index = [];
  const at = (i, j) => 1 + j * columns + (i % columns);
  const last = 1 + rings * columns;
  for (let i = 0; i < columns; i++) index.push(0, at(i + 1, 0), at(i, 0));
  for (let j = 0; j < rings - 1; j++) {
    for (let i = 0; i < columns; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      index.push(a, b, d, b, c, d);
    }
  }
  for (let i = 0; i < columns; i++) index.push(last, at(i, rings - 1), at(i + 1, rings - 1));
  return index;
}
