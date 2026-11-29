import { BoxGeometry } from 'three';

// Partition the actual wrapping surface. At the crossing there is one gold
// patch, including on the underside, so depth precision cannot alternate layers.
export function giftShell(lined: boolean) {
  const geometry = new BoxGeometry(1, 1, 1, 3, 3, 3);
  const { position, normal, uv } = geometry.attributes;
  const panels: number[][] = [[], [], []];
  const index = geometry.index!;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const up = normal.getY(a);
    const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3;
    const v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
    const band = Math.abs(u - .5) < 1/6 || (up !== 0 && Math.abs(v - .5) < 1/6);
    const surface = lined && up > 0 ? 2 : band ? 1 : 0;
    panels[surface].push(a, b, c);
  }
  // The two inner grid lines delimit a ribbon one sixth of a face wide.
  const narrow = (n: number) => Math.abs(n) < .25 ? n * .5 : n;
  for (let i = 0; i < position.count; i++) {
    position.setXYZ(i, narrow(position.getX(i)), narrow(position.getY(i)), narrow(position.getZ(i)));
    uv.setXY(i, .5 + narrow(uv.getX(i) - .5), .5 + narrow(uv.getY(i) - .5));
  }
  geometry.clearGroups();
  let offset = 0;
  for (const [material, indices] of panels.entries()) {
    if (indices.length) geometry.addGroup(offset, indices.length, material);
    offset += indices.length;
  }
  geometry.setIndex(panels.flat());
  return geometry;
}
