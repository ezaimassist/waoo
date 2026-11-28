/** Inventario e negozio secondo i pacchetti di NosCore (formati verificati su server reale). */
export interface ItemInfo { name: string; icon: number; pocket: number; price: number; type: number; sub: number; eq: number; lvl: number }
export interface Slot { pocket: number; slot: number; vnum: number; amount: number; rare: number; upgrade: number }
export interface ShopEntry { pocket: number; slot: number; vnum: number; amount: number; price: number }

export const POCKETS: [number, string][] = [[0, "Equipaggiamento"], [1, "Principale"], [2, "Varie"]];

const num = (s: string | undefined) => Number(s ?? 0);

/** `inv <tasca> <slot.vnum.quantità|rarità.miglioramento…> …` (contenuto completo di una tasca) */
export function parseInv(t: string[]): Slot[] {
  const pocket = num(t[1]);
  return t.slice(2).filter(Boolean).map((e) => parseEntry(pocket, e)).filter((s): s is Slot => !!s);
}

/** `ivn <tasca> <slot.vnum.quantità.…>`: aggiornamento di uno slot; vnum -1 = slot svuotato */
export function parseIvn(t: string[]): Slot | { pocket: number; slot: number; removed: true } {
  const pocket = num(t[1]); const parts = (t[2] ?? "").split(".");
  if (num(parts[1]) < 0 || parts.length < 2) return { pocket, slot: num(parts[0]), removed: true };
  return parseEntry(pocket, t[2])!;
}

function parseEntry(pocket: number, e: string): Slot | null {
  const p = e.split(".").map(Number);
  if (p.length < 3 || p[1] < 0) return null;
  return pocket === 0 ? { pocket, slot: p[0], vnum: p[1], amount: 1, rare: p[2] ?? 0, upgrade: p[3] ?? 0 }
    : { pocket, slot: p[0], vnum: p[1], amount: p[2] ?? 1, rare: 0, upgrade: 0 };
}

/** `equip <…> <…> <slotEq.vnum.rarità.miglioramento…> …` (oggetti indossati) */
export function parseEquip(t: string[]): { eq: number; vnum: number }[] {
  return t.slice(3).filter((e) => e.includes(".")).map((e) => { const p = e.split(".").map(Number); return { eq: p[0], vnum: p[1] }; }).filter((x) => x.vnum >= 0);
}

/** `n_inv 2 <idNpc> 0 <percentuale> <tasca.slot.vnum.quantità.prezzo> …` (voci "-1" = slot vuoti) */
export function parseNInv(t: string[]): { npcType: number; npcId: number; items: ShopEntry[] } {
  const items: ShopEntry[] = [];
  for (const e of t.slice(5)) {
    const p = e.split(".").map(Number);
    if (p.length < 5) continue;
    const price = p[p.length - 1];
    items.push({ pocket: p[0], slot: p[1], vnum: p[2], amount: p[3], price });
  }
  return { npcType: num(t[1]), npcId: num(t[2]), items };
}

/** Pacchetti client -> server */
export const pkt = {
  npcReq: (npcId: number) => `npc_req 2 ${npcId}`,
  buy: (npcId: number, shopSlot: number, amount: number) => `buy 2 ${npcId} ${shopSlot} ${amount}`,
  sell: (pocket: number, slot: number, amount: number) => `sell 0 0 ${pocket} ${slot} ${amount}`,
  use: (myId: number, pocket: number, slot: number) => `u_i 1 ${myId} ${pocket} ${slot} 0`,
  wear: (slot: number) => `wear ${slot} 0`,
  remove: (eqSlot: number) => `remove ${eqSlot} 0`,
};
