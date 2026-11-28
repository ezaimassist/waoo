import { startBridge } from "./bridge.js";

const port = Number(process.env.WS_PORT ?? 8080);
const targetHost = process.env.TARGET_HOST ?? "127.0.0.1";
const defaultPort = Number(process.env.LOGIN_PORT ?? 4000);
// Login + world server (NosCore: 1337, +1 per canale). Elenco o intervalli: "4000,1337-1347"
const allowedPorts = (process.env.ALLOWED_PORTS ?? "4000,1337-1347").split(",").flatMap((s) => {
  const [a, b] = s.trim().split("-").map(Number);
  return b === undefined ? [a] : Array.from({ length: b - a + 1 }, (_, i) => a + i);
});
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "").split(",").filter(Boolean);

const b = await startBridge({ port, targetHost, defaultPort, allowedPorts, allowedOrigins });
console.log(`gateway: ws://0.0.0.0:${b.port}/ -> tcp://${targetHost}:${defaultPort}, /tcp/<porta> in [${allowedPorts.length} porte]`);
