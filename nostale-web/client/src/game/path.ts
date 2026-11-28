export interface Grid { w: number; h: number; cells: Uint8Array }

export const walkable = (g: Grid, x: number, y: number) => x >= 0 && y >= 0 && x < g.w && y < g.h && g.cells[y * g.w + x] === 0;

/** A* a 8 direzioni, senza tagliare gli angoli. Ritorna le celle da percorrere (esclusa la partenza). */
export function findPath(g: Grid, sx: number, sy: number, tx: number, ty: number, maxNodes = 20000): [number, number][] | null {
  if (!walkable(g, tx, ty)) return null;
  if (sx === tx && sy === ty) return [];
  const key = (x: number, y: number) => y * g.w + x;
  const open: number[] = [key(sx, sy)];
  const came = new Map<number, number>(); const gs = new Map<number, number>([[key(sx, sy), 0]]);
  const f = new Map<number, number>([[key(sx, sy), Math.max(Math.abs(tx - sx), Math.abs(ty - sy))]]);
  const closed = new Set<number>();
  let nodes = 0;
  while (open.length && nodes++ < maxNodes) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) if ((f.get(open[i]) ?? 1e9) < (f.get(open[bi]) ?? 1e9)) bi = i;
    const cur = open.splice(bi, 1)[0];
    const cx = cur % g.w, cy = (cur - cx) / g.w;
    if (cx === tx && cy === ty) {
      const out: [number, number][] = []; let k = cur;
      while (k !== key(sx, sy)) { const x = k % g.w; out.push([x, (k - x) / g.w]); k = came.get(k)!; }
      return out.reverse();
    }
    closed.add(cur);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!walkable(g, nx, ny) || closed.has(key(nx, ny))) continue;
      if (dx && dy && (!walkable(g, cx + dx, cy) || !walkable(g, cx, cy + dy))) continue;
      const ng = (gs.get(cur) ?? 0) + (dx && dy ? 1.41 : 1);
      const nk = key(nx, ny);
      if (ng < (gs.get(nk) ?? 1e9)) {
        came.set(nk, cur); gs.set(nk, ng);
        f.set(nk, ng + Math.max(Math.abs(tx - nx), Math.abs(ty - ny)));
        if (!open.includes(nk)) open.push(nk);
      }
    }
  }
  return null;
}
