# NosTale Web

Client web (PixiJS, WebGPU con fallback WebGL) + gateway WebSocket↔TCP per un server [NosCore](https://github.com/NosCoreIO/NosCore).

```
browser ──ws──▶ gateway ──tcp──▶ NosCore login (4000) / world (1337+)
```

## Avvio
1. NosCore in esecuzione (Master, Login, World) con PostgreSQL: vedi la guida di NosCore. Account di default `test`/`test`.
2. Gateway: `npm run dev:gateway` (`WS_PORT`, `TARGET_HOST`, `LOGIN_PORT`, `ALLOWED_PORTS`, `ALLOWED_ORIGINS`).
3. Client: `npm run dev:client`, poi apri la pagina; `?ws=ws://host:8080` per cambiare gateway.

## Protocollo implementato (`client/src/protocol`)
- **login** (`login.ts`): cifrario del login server; `NoS0575` con password SHA-512; risposta `NsTeST` (sessione + canali) o `failc`.
- **world** (`world.ts`): pacchetto di sessione, cifratura con chiave di sessione, decodifica dei blocchi server; ingresso = sessione → nome → password, keepalive incrementale; lista `clist`.
- **personaggi** (`session.ts`): `Char_NEW` (solo Avventuriero), `Char_DEL`, lista aggiornata; errori `infoi` del server tradotti.
- Il gateway instrada per porta (`/` = login, `/tcp/<porta>` = world) e rifiuta le porte non in `ALLOWED_PORTS`.

## Test
- `npm test`: unit test (il cifrario è verificato contro una porta del lato server di NosCore).
- `NOSCORE_E2E=1 npm -w client test`: end-to-end contro un NosCore reale.

## Non ancora fatto
Altre classi (`Char_NEW_JOB`), selezione personaggio (`select`) e `game_start`, ingresso in mappa, movimento, chat; asset e mappe; HTTPS/WSS per la produzione
(la password del world viaggia in chiaro nel protocollo originale: in produzione serve TLS tra browser e gateway).
