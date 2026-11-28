import { startBridge } from "./bridge.js";

const port = Number(process.env.WS_PORT ?? 8080);
const targetHost = process.env.TARGET_HOST ?? "127.0.0.1";
const targetPort = Number(process.env.TARGET_PORT ?? 4000);
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "").split(",").filter(Boolean);

const b = await startBridge({ port, targetHost, targetPort, allowedOrigins });
console.log(`gateway: ws://0.0.0.0:${b.port} -> tcp://${targetHost}:${targetPort}`);
