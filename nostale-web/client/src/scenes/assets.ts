import { Assets, Container, Rectangle, Sprite, Texture } from "pixi.js";

/** Asset originali, esportati in locale da tools/export_web_assets.py (cartella public/nos, ignorata da git). */
interface SpriteMeta { id: number; w: number; h: number; ax: number; ay: number }

export interface NosAssets {
  meta: Record<string, SpriteMeta>;
  tex: Record<string, Texture>;
  select: Texture;
  create: Texture;
}

export async function loadAssets(base = "/nos"): Promise<NosAssets> {
  const meta: Record<string, SpriteMeta> = await (await fetch(`${base}/sprites.json`)).json();
  const tex: Record<string, Texture> = {};
  for (const name of Object.keys(meta)) tex[name] = await Assets.load(`${base}/sprites/${name}.png`);
  const [select, create] = await Promise.all([Assets.load(`${base}/ui/select.png`), Assets.load(`${base}/ui/create.png`)]);
  return { meta, tex, select, create };
}

/** Ritaglia un rettangolo da un atlante. */
export function frame(atlas: Texture, x: number, y: number, w: number, h: number): Texture {
  return new Texture({ source: atlas.source, frame: new Rectangle(x, y, w, h) });
}

/** Colori dei 10 cerchi della palette capelli (letti dal centro dei cerchi dell'atlante di creazione). */
export const HAIR_COLORS = [0xc5852e, 0x4b6ca2, 0x79549a, 0xba3d00, 0x84562a, 0x5d5046, 0x6e7387, 0x815c6e, 0xd03e3e, 0x417850];

export interface LookOptions { gender: number; hairStyle: number; hairColor: number }

/**
 * Personaggio a strati (corpo + testa + capelli), in piedi e frontale. Posizione = origine − ancora di ogni frame.
 * Limiti noti: stesso corpo/testa per entrambi i sessi, stili capelli A/B soltanto, nessuna animazione.
 */
export function buildCharacter(a: NosAssets, look: LookOptions): Container {
  const c = new Container();
  const layers = ["body.m", "head.m", look.hairStyle === 1 ? "hair.B" : "hair.A"];
  for (const name of layers) {
    const m = a.meta[name];
    const s = new Sprite(a.tex[name]);
    s.position.set(-m.ax, -m.ay);
    if (name.startsWith("hair")) s.tint = HAIR_COLORS[look.hairColor % HAIR_COLORS.length] ?? 0xffffff;
    c.addChild(s);
  }
  return c;
}
