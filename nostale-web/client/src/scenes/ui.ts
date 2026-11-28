import { Container, Graphics, Sprite, Text, type Texture } from "pixi.js";
import { frame, type NosAssets } from "./assets";

/** Rettangoli (x, y, w, h) nei due atlanti UI originali: selezione (NStpuData_UK03) e creazione (NStpuData_UK00). */
export const R = {
  start: [189, 3, 169, 55], startHover: [189, 63, 169, 55], startDown: [189, 123, 169, 55],
  selectServer: [364, 6, 138, 39],
  nameBar: [3, 21, 173, 36],
  deleteChar: [2, 187, 137, 39], deleteCharHover: [2, 237, 137, 39],
  silhouette: [196, 186, 36, 64],
  male: [0, 100, 72, 72], maleHover: [72, 100, 72, 72], female: [144, 100, 72, 72], femaleHover: [216, 100, 72, 72],
  maleOn: [0, 272, 72, 72], femaleOn: [72, 272, 72, 72],
  hairA: [369, 100, 72, 72], hairAhover: [441, 100, 72, 72], hairB: [369, 172, 72, 72], hairBhover: [441, 172, 72, 72],
  hairAon: [369, 245, 72, 72], hairBon: [441, 245, 72, 72],
  create: [1, 173, 118, 48], createHover: [121, 173, 118, 48], createOff: [241, 173, 118, 48],
  cancel: [1, 223, 118, 48], cancelHover: [121, 223, 118, 48],
  glow: [317, 386, 146, 66],
} as const;
type Rect = readonly [number, number, number, number];

export class Atlas {
  private cache = new Map<string, Texture>();
  constructor(private a: NosAssets) {}
  select(r: Rect) { return this.get(this.a.select, r); }
  create(r: Rect) { return this.get(this.a.create, r); }
  circle(i: number, row: 0 | 1 | 2) { return this.get(this.a.create, [1 + 50 * i, row === 0 ? 1 : row === 1 ? 51 : 463, 47, 47]); }
  private get(atlas: Texture, r: Rect) {
    const k = `${atlas.uid}:${r.join(",")}`;
    let t = this.cache.get(k);
    if (!t) this.cache.set(k, (t = frame(atlas, r[0], r[1], r[2], r[3])));
    return t;
  }
}

/** Pulsante con stati normale / hover (texture originali). */
export function button(normal: Texture, hover: Texture | null, onTap: () => void, disabledTex?: Texture): Sprite & { setDisabled(v: boolean): void } {
  const s = new Sprite(normal) as Sprite & { setDisabled(v: boolean): void };
  s.eventMode = "static"; s.cursor = "pointer";
  let disabled = false;
  s.on("pointerover", () => { if (!disabled && hover) s.texture = hover; });
  s.on("pointerout", () => { if (!disabled) s.texture = normal; });
  s.on("pointertap", () => { if (!disabled) onTap(); });
  s.setDisabled = (v) => { disabled = v; s.texture = v && disabledTex ? disabledTex : normal; s.cursor = v ? "default" : "pointer"; s.alpha = v && !disabledTex ? 0.55 : 1; };
  return s;
}

export function label(text: string, size = 16, color = 0xffffff): Text {
  return new Text({ text, style: { fontFamily: "Arial, sans-serif", fontSize: size, fill: color, fontWeight: "bold", stroke: { color: 0x101820, width: 3 } } });
}

/** Sfondo provvisorio (lo sfondo 3D originale non è ancora decifrato): gradiente scuro + alone. */
export function backdrop(w: number, h: number): Graphics {
  const g = new Graphics();
  const steps = 32;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const r = Math.round(18 + 30 * (1 - t)), gg = Math.round(28 + 50 * (1 - t)), b = Math.round(60 + 70 * (1 - t));
    g.rect(0, (h / steps) * i, w, h / steps + 1).fill((r << 16) | (gg << 8) | b);
  }
  return g;
}

export function addTo<T extends Container>(parent: Container, child: T, x: number, y: number): T {
  child.position.set(x, y); parent.addChild(child); return child;
}
