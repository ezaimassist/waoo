import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { encodeLoginPacket, LoginDecoder } from "../src/protocol/login";
import { encryptWorldPacket, sessionPacket, WorldDecoder } from "../src/protocol/world";
import { sha512Fallback, sha512Hex } from "../src/protocol/sha512";
import { Region } from "../src/protocol/text";

// ---- Porte fedeli del lato SERVER di NosCore.Networking, per verificare il client in modo indipendente ----
const latin = (b: number[]) => String.fromCharCode(...b);

function serverLoginDecode(msg: Uint8Array): string {
  let s = "";
  for (const c of msg) s += String.fromCharCode(c > 14 ? (c - 15) ^ 195 : (256 - (15 - c)) ^ 195);
  return s;
}
function serverLoginEncode(text: string): Uint8Array {
  const b = [...text].map((c) => c.charCodeAt(0)); b.push(0x20);
  for (let i = 0; i < text.length; i++) b[i] = (b[i] + 15) & 0xff;
  b[b.length - 1] = 25;
  return Uint8Array.from(b);
}
function serverWorldEncode(text: string): Uint8Array {
  const str = [...text].map((c) => c.charCodeAt(0));
  const n = str.length, out = new Array(n + Math.ceil(n / 0x7e) + 1).fill(0);
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i % 0x7e === 0) { out[i + j] = n - i > 0x7e ? 0x7e : n - i; j++; }
    out[i + j] = ~str[i] & 0xff;
  }
  out[out.length - 1] = 0xff;
  return Uint8Array.from(out);
}
function serverDecryptCustom(str: Uint8Array): { text: string; rest: Uint8Array } {
  let t = "";
  for (let i = 1; i < str.length; i++) {
    if (str[i] === 0xe) return { text: t, rest: str.subarray(i + 1) };
    let first = str[i] - 0xf; let second = (first & 0xf0) >> 4; first -= first & 0xf0;
    for (const v of [second, first]) t += v <= 1 ? " " : v === 2 ? "-" : v === 3 ? "." : String.fromCharCode(v + 0x2c);
  }
  return { text: t, rest: new Uint8Array() };
}
function serverSessionDecrypt(str: Uint8Array, session: number): number[] {
  const key = session & 0xff, kind = (session >> 6) & 3, fb = (key + 0x40) & 0xff;
  return [...str].map((c) => [(c - fb), (c + fb), ((c - fb) & 0xff) ^ 0xc3, ((c + fb) & 0xff) ^ 0xc3][kind] & 0xff);
}
function serverDecryptPrivate(plainAfterSession: number[]): string[] {
  const packets: string[] = []; let cur: number[] = []; let cnt = 0;
  const flush = () => { packets.push(latin(cur)); cur = []; };
  const s = plainAfterSession;
  while (cnt < s.length) {
    if (s[cnt] === 0xff) { flush(); cnt++; continue; }
    const len = s[cnt];
    for (let i = 0; i < len; i++) { cnt++; cur.push((s[cnt] ?? 0) ^ 0xff); }
    cnt++;
  }
  return packets;
}

test("login: client -> server (porta del decoder C#)", () => {
  const wire = encodeLoginPacket("NoS0575 0 test HASH x", Region.EN, true);
  assert.equal(serverLoginDecode(wire), "NoS0575 0 test HASH x\n");
  assert.equal(wire.at(-1), 0xd8);
});

test("login: server -> client, anche a frammenti", () => {
  const wire = Uint8Array.from([...serverLoginEncode("NsTeST  0 test 1"), ...serverLoginEncode("failc 5")]);
  const d = new LoginDecoder();
  const got = [...d.feed(wire.subarray(0, 7)), ...d.feed(wire.subarray(7))];
  assert.deepEqual(got, ["NsTeST  0 test 1", "failc 5"]);
});

test("world: pacchetto di sessione decifrato come fa il server", () => {
  const { text, rest } = serverDecryptCustom(sessionPacket("5000 70"));
  assert.equal(text.trim(), "5000 70");
  assert.equal(rest.length, 0);
});

for (const session of [5, 73, 133, 197, 968697597, 678488004, 70000]) {
  test(`world: client -> server, sessione ${session} (tipo ${(session >> 6) & 3})`, () => {
    const texts = ["1001 test", "1002 walk 10 12", "1003 " + "x".repeat(300)];
    const wire = Uint8Array.from(texts.flatMap((t) => [...encryptWorldPacket(t, session)]));
    const got = serverDecryptPrivate(serverSessionDecrypt(wire, session));
    assert.deepEqual(got, texts);
  });
}

test("world: server -> client, pacchetti lunghi e byte a frammenti", () => {
  const texts = ["clist_start 0", "x".repeat(400), "clist_end"];
  const wire = Uint8Array.from(texts.flatMap((t) => [...serverWorldEncode(t)]));
  const d = new WorldDecoder();
  const got: string[] = [];
  for (let i = 0; i < wire.length; i += 7) got.push(...d.feed(wire.subarray(i, i + 7)));
  assert.deepEqual(got, texts);
});

test("sha512: WebCrypto, fallback BigInt e Node concordano", async () => {
  for (const s of ["test", "", "a".repeat(111), "a".repeat(112), "a".repeat(300), "perché ✓"]) {
    const ref = createHash("sha512").update(s).digest("hex");
    assert.equal(await sha512Hex(s), ref);
    assert.equal(Buffer.from(sha512Fallback(new TextEncoder().encode(s))).toString("hex"), ref);
  }
});

test("testo: caratteri accentati nella codepage della regione", () => {
  assert.deepEqual([...encodeLoginPacket("é", Region.EN, false)], [((0xe9 ^ 0xc3) + 0x0f) & 0xff]);
});
