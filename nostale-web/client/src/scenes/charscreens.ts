import { Container, Sprite } from "pixi.js";
import type { CharacterEntry } from "../protocol/packets";
import { buildCharacter, type NosAssets } from "./assets";
import { addTo, Atlas, backdrop, button, label, R } from "./ui";

export const DESIGN_W = 1024, DESIGN_H = 640;

export interface SelectCallbacks {
  onCreate(slot: number): void;
  onDelete(slot: number): void;
  onStart(slot: number): void;
}

/** Selezione personaggio: 4 slot con personaggio a strati, barra nome, START / Delete Character originali. */
export function charSelectScene(a: NosAssets, chars: CharacterEntry[], channel: string, cb: SelectCallbacks, selected = 0): Container {
  const atlas = new Atlas(a);
  const root = new Container();
  root.addChild(backdrop(DESIGN_W, DESIGN_H));
  addTo(root, label("Seleziona il personaggio", 22), 0, 24).x = (DESIGN_W - 260) / 2;

  let sel = Math.max(0, Math.min(3, selected));
  const slots: { glow: Sprite }[] = [];
  const refresh = () => slots.forEach((s, i) => { s.glow.alpha = i === sel ? 1 : 0.35; });
  const bySlot = new Map(chars.map((c) => [c.slot, c]));

  for (let i = 0; i < 4; i++) {
    const cx = 512 + (i - 1.5) * 230, feet = 420;
    const slot = new Container(); slot.position.set(cx, feet); root.addChild(slot);
    const glow = new Sprite(atlas.create(R.glow)); glow.anchor.set(0.5); glow.scale.set(1.5, 1.2); glow.position.set(0, 6); slot.addChild(glow);
    slots.push({ glow });
    const c = bySlot.get(i);
    if (c) {
      const ch = buildCharacter(a, { gender: c.gender, hairStyle: c.hairStyle, hairColor: c.hairColor });
      ch.scale.set(2.3); slot.addChild(ch);
      const bar = new Sprite(atlas.select(R.nameBar)); bar.anchor.set(0.5, 0); bar.position.set(0, 34); slot.addChild(bar);
      const t = label(`${c.name}  Lv.${c.level}`, 15); t.anchor.set(0.5); t.position.set(0, 52); slot.addChild(t);
    } else {
      const sil = new Sprite(atlas.select(R.silhouette)); sil.anchor.set(0.5, 1); sil.scale.set(1.6); sil.alpha = 0.6; slot.addChild(sil);
      const t = label("Vuoto — crea", 15, 0xbcd7ee); t.anchor.set(0.5); t.position.set(0, 52); slot.addChild(t);
    }
    // area cliccabile
    const hit = new Sprite(); hit.width = 210; hit.height = 300; hit.position.set(-105, -250); hit.eventMode = "static"; hit.cursor = "pointer";
    hit.on("pointertap", () => { sel = i; refresh(); if (!c) cb.onCreate(i); });
    slot.addChild(hit);
  }
  refresh();

  const start = button(atlas.select(R.start), atlas.select(R.startHover), () => { const c = bySlot.get(sel); if (c) cb.onStart(sel); });
  addTo(root, start, 512 - 85, 520);
  const del = button(atlas.select(R.deleteChar), atlas.select(R.deleteCharHover), () => { if (bySlot.get(sel)) cb.onDelete(sel); });
  addTo(root, del, 512 - 85 - 160, 528);
  const srv = new Sprite(atlas.select(R.selectServer)); addTo(root, srv, 512 + 100, 528);
  const st = label(channel, 13); st.anchor.set(0.5); st.position.set(srv.x + 69, srv.y + 19); root.addChild(st);
  return root;
}

export interface CreateResult { gender: number; hairStyle: number; hairColor: number }
export interface CreateCallbacks { onCreate(look: CreateResult): void; onCancel(): void }

/** Creazione personaggio: pulsanti sesso ♂/♀, stile A/B, 10 colori, Create/Cancel (tutti texture originali). */
export function charCreateScene(a: NosAssets, cb: CreateCallbacks): { root: Container; nameAt: { x: number; y: number }; setBusy(v: boolean): void } {
  const atlas = new Atlas(a);
  const root = new Container();
  root.addChild(backdrop(DESIGN_W, DESIGN_H));
  addTo(root, label("Crea il personaggio", 22), 0, 24).x = (DESIGN_W - 220) / 2;

  const look: CreateResult = { gender: 0, hairStyle: 0, hairColor: 1 };
  const stage = new Container(); stage.position.set(512, 400); root.addChild(stage);
  const glow = new Sprite(atlas.create(R.glow)); glow.anchor.set(0.5); glow.scale.set(2.1, 1.7); glow.position.set(0, 8); stage.addChild(glow);
  let figure = new Container(); stage.addChild(figure);
  const rebuild = () => { stage.removeChild(figure); figure.destroy({ children: true }); figure = buildCharacter(a, look); figure.scale.set(3.4); stage.addChild(figure); };

  const male = new Sprite(); const female = new Sprite(); const hA = new Sprite(); const hB = new Sprite();
  const circles: Sprite[] = [];
  const paint = () => {
    male.texture = atlas.create(look.gender === 0 ? R.maleOn : R.male);
    female.texture = atlas.create(look.gender === 1 ? R.femaleOn : R.female);
    hA.texture = atlas.create(look.hairStyle === 0 ? R.hairAon : R.hairA);
    hB.texture = atlas.create(look.hairStyle === 1 ? R.hairBon : R.hairB);
    circles.forEach((c, i) => { c.texture = atlas.circle(i, i === look.hairColor ? 2 : 0); });
    rebuild();
  };
  const press = (s: Sprite, f: () => void) => { s.eventMode = "static"; s.cursor = "pointer"; s.on("pointertap", () => { f(); paint(); }); return s; };
  addTo(root, press(male, () => (look.gender = 0)), 130, 200);
  addTo(root, press(female, () => (look.gender = 1)), 130, 290);
  addTo(root, press(hA, () => (look.hairStyle = 0)), 822, 200);
  addTo(root, press(hB, () => (look.hairStyle = 1)), 822, 290);
  const lab1 = label("Sesso", 14, 0xbcd7ee); addTo(root, lab1, 150, 172);
  const lab2 = label("Capelli", 14, 0xbcd7ee); addTo(root, lab2, 836, 172);
  for (let i = 0; i < 10; i++) { const c = new Sprite(); circles.push(c); addTo(root, press(c, () => (look.hairColor = i)), 512 - 5 * 52 + i * 52 + 3, 470); }
  addTo(root, label("Colore dei capelli", 14, 0xbcd7ee), 512 - 60, 446);

  const create = button(atlas.create(R.create), atlas.create(R.createHover), () => cb.onCreate({ ...look }), atlas.create(R.createOff));
  addTo(root, create, 512 - 130, 560);
  const cancel = button(atlas.create(R.cancel), atlas.create(R.cancelHover), () => cb.onCancel());
  addTo(root, cancel, 512 + 12, 560);
  paint();
  return { root, nameAt: { x: 512, y: 530 }, setBusy: (v) => create.setDisabled(v) };
}
