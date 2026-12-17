/**
 * Many simple parts drawn as one: the bars of a grate, the slats of a table,
 * the pickets of a fence. Each part is a geometry already moved to where it
 * goes; they are poured into one buffer, so a grate of twenty-seven bars is
 * one draw and not twenty-seven.
 */

export function merge(GFX, parts) {
  let count = 0, indices = 0;
  const hasUV = parts.every((g) => g.attributes.uv);
  const hasColor = parts.every((g) => g.attributes.color);
  for (const g of parts) {
    count += g.attributes.position.count;
    indices += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(count * 3), nrm = new Float32Array(count * 3);
  const uv = hasUV ? new Float32Array(count * 2) : null;
  const col = hasColor ? new Float32Array(count * 3) : null;
  const index = new Uint32Array(indices);
  let v = 0, t = 0;
  for (const g of parts) {
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos[(v + i) * 3] = p.getX(i);
      pos[(v + i) * 3 + 1] = p.getY(i);
      pos[(v + i) * 3 + 2] = p.getZ(i);
      nrm[(v + i) * 3] = n.getX(i);
      nrm[(v + i) * 3 + 1] = n.getY(i);
      nrm[(v + i) * 3 + 2] = n.getZ(i);
      if (uv) {
        uv[(v + i) * 2] = g.attributes.uv.getX(i);
        uv[(v + i) * 2 + 1] = g.attributes.uv.getY(i);
      }
      if (col) {
        col[(v + i) * 3] = g.attributes.color.getX(i);
        col[(v + i) * 3 + 1] = g.attributes.color.getY(i);
        col[(v + i) * 3 + 2] = g.attributes.color.getZ(i);
      }
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) index[t + i] = g.index.getX(i) + v;
    else for (let i = 0; i < p.count; i++) index[t + i] = v + i;
    t += g.index ? g.index.count : p.count;
    v += p.count;
  }
  const out = new GFX.BufferGeometry();
  out.setAttribute('position', new GFX.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new GFX.Float32BufferAttribute(nrm, 3));
  if (uv) out.setAttribute('uv', new GFX.Float32BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new GFX.Float32BufferAttribute(col, 3));
  out.setIndex(new GFX.BufferAttribute(index, 1));
  out.computeBoundingSphere?.();
  return out;
}

/** A geometry painted one flat color, for merging with parts painted others. */
export function tint(GFX, geometry, [r, g, b]) {
  const n = geometry.attributes.position.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    col[i * 3] = r;
    col[i * 3 + 1] = g;
    col[i * 3 + 2] = b;
  }
  geometry.setAttribute('color', new GFX.Float32BufferAttribute(col, 3));
  return geometry;
}
