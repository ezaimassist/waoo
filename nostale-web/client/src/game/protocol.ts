/** Pacchetti di gioco di NosCore (lato server -> client) usati dal client. Formati verificati su un server reale. */
export type VisualType = 1 | 2 | 3; // giocatore, NPC, mostro

export interface InEntity {
  type: VisualType; id: number; x: number; y: number; dir: number;
  name: string; vnum: number; hp: number;
  look?: { gender: number; hairStyle: number; hairColor: number };
}

const n = (s: string | undefined, d = 0) => { const v = Number(s); return Number.isFinite(v) ? v : d; };

/** `in 3 <vnum> <id> <x> <y> <dir> <hp%> ...` (mostro/NPC)  |  `in 1 <nome> - <id> <x> <y> <dir> <?> <sesso> <capelli> <colore> ...` (giocatore) */
export function parseIn(t: string[]): InEntity | null {
  const type = n(t[1]) as VisualType;
  if (type === 1) {
    return { type, name: t[2] ?? "?", vnum: 0, id: n(t[4]), x: n(t[5]), y: n(t[6]), dir: n(t[7]), hp: 100,
      look: { gender: n(t[9]), hairStyle: n(t[10]), hairColor: n(t[11]) } };
  }
  if (type === 2 || type === 3) return { type, vnum: n(t[2]), name: `#${t[2]}`, id: n(t[3]), x: n(t[4]), y: n(t[5]), dir: n(t[6]), hp: n(t[7], 100) };
  return null;
}

export const parseOut = (t: string[]) => ({ type: n(t[1]) as VisualType, id: n(t[2]) });
export const parseMv = (t: string[]) => ({ type: n(t[1]) as VisualType, id: n(t[2]), x: n(t[3]), y: n(t[4]), speed: n(t[5]) });
export const parseAt = (t: string[]) => ({ id: n(t[1]), mapId: n(t[2]), x: n(t[3]), y: n(t[4]), dir: n(t[5]) });
export const parseTp = (t: string[]) => ({ type: n(t[1]) as VisualType, id: n(t[2]), x: n(t[3]), y: n(t[4]) });
export const parseStat = (t: string[]) => ({ hp: n(t[1]), hpMax: n(t[2]), mp: n(t[3]), mpMax: n(t[4]) });
/** `lev <livello> <xp> <liv.lavoro> <xp lavoro> <xp per livello> <xp lavoro per livello> ...` (verificato: `lev 1 82 1 144 300 2200`) */
export const parseLev = (t: string[]) => ({ level: n(t[1]), xp: n(t[2]), xpMax: n(t[5]) });
/** `st <tipo> <id> <liv> <liv.eroe> <hp%> <mp%> <hp> <mp> <hpMax> <mpMax> ...` */
export const parseSt = (t: string[]) => ({ type: n(t[1]) as VisualType, id: n(t[2]), hpPct: n(t[5]), hp: n(t[7]), mp: n(t[8]), hpMax: n(t[9]), mpMax: n(t[10]) });
export const parseCInfo = (t: string[]) => ({ name: t[1] ?? "?", id: n(t[6]), gender: n(t[8]), hairStyle: n(t[9]), hairColor: n(t[10]), class: n(t[11]) });
export const parseCond = (t: string[]) => ({ type: n(t[1]) as VisualType, id: n(t[2]), speed: n(t[5]) });
export const parseSay = (t: string[]) => ({ type: n(t[1]) as VisualType, id: n(t[2]), color: n(t[3]), text: t.slice(4).join(" ") });

/** `su <tipoAtt> <idAtt> <tipoBers> <idBers> <skill> <cd> <anim> <eff> <x> <y> <vivo> <hp%> <danno> <esito> ...` */
export function parseSu(t: string[]) {
  return { attackerType: n(t[1]) as VisualType, attackerId: n(t[2]), targetType: n(t[3]) as VisualType, targetId: n(t[4]),
    skill: n(t[5]), alive: t[11] === "1", hp: n(t[12]), damage: n(t[13]), hit: n(t[14]) };
}
