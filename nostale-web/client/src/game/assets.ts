import { Assets, Rectangle, Texture } from "pixi.js";
import type { Grid } from "./path";

/** Frame di una striscia: [x nella striscia, w, h, ancora x, ancora y] */
type FrameMeta = [number, number, number, number, number];
export interface MobFrame { tex: Texture; ax: number; ay: number }

export interface GameAssets {
  ground: Texture;
  monsters: Record<string, { skin: number; name: string }>;
  mapNames: Record<string, string>;
  items: Record<string, import("./items").ItemInfo>;
  mobMeta: Record<string, Record<string, FrameMeta[]>>;
  /** Frame animati di una skin in una direzione, caricati solo la prima volta che servono. */
  mobFrames(skin: number, dir: number): Promise<MobFrame[] | null>;
  mobFramesCached(skin: number, dir: number): MobFrame[] | null | undefined;
}

export async function loadGameAssets(base = "/nos"): Promise<GameAssets> {
  const [monsters, mobMeta, mapNames, items] = await Promise.all([
    fetch(`${base}/monsters.json`).then((r) => r.json()), fetch(`${base}/mobs.json`).then((r) => r.json()),
    fetch(`${base}/maps.json`).then((r) => r.json()), fetch(`${base}/items.json`).then((r) => (r.ok ? r.json() : {}))]);
  const ground = await Assets.load(`${base}/ground.png`);
  const cache = new Map<string, MobFrame[] | null>();
  const pending = new Map<string, Promise<MobFrame[] | null>>();
  const pickDir = (skin: number, dir: number) => { const m = mobMeta[String(skin)]; if (!m) return null; return m[String(dir)] ? dir : Number(Object.keys(m)[0]); };
  const mobFrames = (skin: number, dir: number) => {
    const d = pickDir(skin, dir); if (d === null) return Promise.resolve(null);
    const k = `${skin}_${d}`;
    if (cache.has(k)) return Promise.resolve(cache.get(k)!);
    if (!pending.has(k)) pending.set(k, (async () => {
      try {
        const strip: Texture = await Assets.load(`${base}/mobs/${k}.png`);
        const metas: FrameMeta[] = mobMeta[String(skin)][String(d)];
        const fr = metas.map(([x, w, h, ax, ay]) => ({ tex: new Texture({ source: strip.source, frame: new Rectangle(x, 0, w, h) }), ax, ay }));
        cache.set(k, fr); return fr;
      } catch { cache.set(k, null); return null; }
    })());
    return pending.get(k)!;
  };
  const mobFramesCached = (skin: number, dir: number) => { const d = pickDir(skin, dir); return d === null ? null : cache.get(`${skin}_${d}`); };
  return { ground, monsters, mapNames, items, mobMeta, mobFrames, mobFramesCached };
}

/** Griglia di camminabilità di una mappa: u16 larghezza, u16 altezza, poi w*h byte (0 = libero). */
export async function loadMapGrid(mapId: number, base = "/nos"): Promise<Grid | null> {
  const r = await fetch(`${base}/maps/${mapId}.bin`);
  if (!r.ok) return null;
  const b = new Uint8Array(await r.arrayBuffer());
  if (b.length < 4) return null;
  const w = b[0] | (b[1] << 8), h = b[2] | (b[3] << 8);
  if (b.length < 4 + w * h) return null;
  return { w, h, cells: b.subarray(4, 4 + w * h) };
}
