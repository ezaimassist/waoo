import { Assets, type Texture } from "pixi.js";
import type { Grid } from "./path";

export interface MobFrame { w: number; h: number; ax: number; ay: number }
export interface GameAssets {
  ground: Texture;
  monsters: Record<string, { skin: number; name: string }>;
  mobMeta: Record<string, Record<string, MobFrame>>;
  mobTex: Map<string, Texture>; // "skin_dir"
}

export async function loadGameAssets(base = "/nos"): Promise<GameAssets> {
  const [monsters, mobMeta] = await Promise.all([
    fetch(`${base}/monsters.json`).then((r) => r.json()), fetch(`${base}/mobs.json`).then((r) => r.json())]);
  const ground = await Assets.load(`${base}/ground.png`);
  const mobTex = new Map<string, Texture>();
  for (const skin of Object.keys(mobMeta)) for (const d of Object.keys(mobMeta[skin])) mobTex.set(`${skin}_${d}`, await Assets.load(`${base}/mobs/${skin}_${d}.png`));
  return { ground, monsters, mobMeta, mobTex };
}

/** Griglia di camminabilità di una mappa: u16 larghezza, u16 altezza, poi w*h byte (0 = libero). */
export async function loadMapGrid(mapId: number, base = "/nos"): Promise<Grid | null> {
  const r = await fetch(`${base}/maps/${mapId}.bin`);
  if (!r.ok) return null;
  const b = new Uint8Array(await r.arrayBuffer());
  const w = b[0] | (b[1] << 8), h = b[2] | (b[3] << 8);
  return { w, h, cells: b.subarray(4, 4 + w * h) };
}
