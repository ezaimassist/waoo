# AGENTS.md — Installare e far funzionare il server privato (pokegrounds.it)

Guida operativa per un agente (o una persona) che parte da una **VPS Windows Server 2022 vuota** e deve arrivare a un
server privato funzionante, giocabile nel browser. Leggila tutta prima di iniziare.

> Questo repository contiene anche `app/` (un'altra applicazione, non correlata). Il progetto del server è in `nostale-web/`.

## 1. Cosa stai installando

```
giocatore ──https──▶ pokegrounds.it         Portale: registrazione e accesso (NosPortal, 127.0.0.1:5099)
          ──https──▶ www.pokegrounds.it     Reindirizza a pokegrounds.it
          ──https──▶ gioca.pokegrounds.it   Client ORIGINALE di NosTale nel browser (ClientLab --serve, 127.0.0.1:8077)
                          │  Caddy (80/443, certificati Let's Encrypt automatici)
                          ▼  tutto il resto è solo locale
   NosCore: Master 5000 · Login 4000 · World 1337 · WebApi 7001 (+ 8090 interno) · PostgreSQL 5432
```

| Componente | Origine | Ruolo |
|---|---|---|
| [NosCore](https://github.com/NosCoreIO/NosCore) | GitHub, compilato sulla VPS (.NET 11) | Server di gioco (logica) |
| [NosCore.ParserInputGenerator](https://github.com/NosCoreIO/NosCore.ParserInputGenerator) | GitHub (.NET 11) | Scarica i dati di gioco dal server patch ufficiale |
| [NosCore.ClientLab](https://github.com/NosCoreIO/NosCore.ClientLab) | Release `ClientLab-<versione>-win-x64.exe` | Ricompila il client ufficiale in WebAssembly + WebGL2 e lo serve al browser |
| `nostale-web/deploy/portal` | Questo repo (.NET 10) | Registrazione account e accesso con codice monouso |
| `nostale-web/tools/seed_world.py` | Questo repo (Python 3) | Mostri, portali e negozi (NosCore parte senza) |
| PostgreSQL 16, Caddy, Python 3, MinGit | Download ufficiali | Database, HTTPS, script, git |

Flusso di accesso: portale → WebApi NosCore (`/api/v1/auth/thin/sessions` → `/codes`) → codice monouso →
`https://gioca.pokegrounds.it/?auth=<codice>` → il client ricompilato si autentica (`<account> GF 0` / `thisisgfmode`).

## 2. Prerequisiti (verificali prima di tutto)

1. **DNS** (Register.it): tre record **A** verso l'IP pubblico della VPS: `pokegrounds.it` (o `@`), `www`, `gioca`.
   Nessun altro record A/AAAA su quei nomi. Verifica dalla VPS:
   ```powershell
   'pokegrounds.it','www.pokegrounds.it','gioca.pokegrounds.it' | % { Resolve-DnsName $_ -Type A | Select Name, IPAddress }
   (Invoke-RestMethod https://api.ipify.org)   # deve coincidere con gli IP sopra
   ```
   Se non coincidono, **fermati**: senza DNS corretti Let's Encrypt non rilascia i certificati.
2. **Porte 80 e 443** aperte anche nel pannello/firewall del provider (Ultahost), oltre a Windows (lo fa lo script).
3. PowerShell **come Amministratore**. Risorse: ≥ 6 GB RAM, ≥ 40 GB liberi (client 8 GB + build + database).
4. Internet Explorer Enhanced Security blocca i download dal browser: usa **PowerShell** per scaricare.

## 3. Installazione

### 3.1 Bootstrap (VPS vuota, senza git)
```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
iwr -UseBasicParsing https://raw.githubusercontent.com/ezaimassist/waoo/ccr-2389c155-ymjljt/nostale-web/deploy/bootstrap.ps1 -OutFile $env:TEMP\bootstrap.ps1
& $env:TEMP\bootstrap.ps1                          # repository pubblico
& $env:TEMP\bootstrap.ps1 -GitHubToken <token>     # repository privato (token con sola lettura)
```
`bootstrap.ps1` scarica MinGit in `C:\nos\git`, clona il repo in `C:\nos\src` e lancia `setup-vps.ps1`.
Se il repository è privato, `raw.githubusercontent.com` risponde 404 senza token: scarica `bootstrap.ps1` dal sito
GitHub con il browser di un altro PC e copialo sulla VPS (Desktop remoto supporta copia/incolla dei file).

### 3.2 `setup-vps.ps1` (eseguito dal bootstrap; rilanciabile, è idempotente)
Durata: 30-90 minuti. Passi e verifiche:

| Passo | Cosa fa | Verifica |
|---|---|---|
| Password DB | Genera `C:\nos\db-password.txt` (solo Amministratori), variabile di sistema `DB_PASSWORD` | `Test-Path C:\nos\db-password.txt` |
| MinGit, Python 3.12, PostgreSQL 16, .NET 10 + 11 | Download ufficiali, installazione silenziosa | `C:\nos\dotnet\dotnet.exe --list-sdks` mostra 10.x e 11.x; `Get-Service postgresql-16` Running |
| NosCore | Clone + `dotnet build` | esiste `C:\nos\NosCore\build\net11.0\NosCore.WorldServer.dll` |
| Dati di gioco | ParserInputGenerator scarica da `spark.gameforge.com` / `patches.gameforge.com`, poi `NosCore.Parser --folder` | il database `noscore` ha migliaia di righe in `Item`, `NpcMonster`, `Map` |
| Contenuti | `seed_world.py` → SQL → `psql` | `select count(*) from "MapMonster"` ≈ 127, `"Portal"` ≥ 17, `"Shop"` = 2 |
| Portale | `dotnet publish` in `C:\nos\portal` | esiste `C:\nos\portal\NosPortal.dll` |
| ClientLab | Scarica l'ultima release, scrive `C:\nos\clientlab-data\settings.json` (modalità NosCore) | esiste `C:\nos\clientlab\ClientLab.exe` |
| Caddy | Scarica `caddy.exe`, copia `deploy\Caddyfile`, `caddy validate` | validazione senza errori |
| Firewall | Apre solo 80/443 in ingresso | `Get-NetFirewallRule -DisplayName nos-*` |
| Avvio automatico | Attività pianificata `NosServer` → `C:\nos\start-all.ps1` (avvio in ordine) | `Get-ScheduledTask NosServer` |

Query di verifica del database:
```powershell
$env:PGPASSWORD = (gc C:\nos\db-password.txt -Raw).Trim()
& 'C:\Program Files\PostgreSQL\16\bin\psql.exe' -h localhost -U postgres -d noscore -c 'select (select count(*) from "Item") items, (select count(*) from "MapMonster") mostri, (select count(*) from "Portal") portali, (select count(*) from "Shop") negozi'
```

### 3.3 Preparare il client (una volta, e a ogni patch di NosTale)
ClientLab scarica il client ufficiale (~8 GB, 421 file) e lo ricompila in WebAssembly. Con 6 GB di RAM: 30-60 minuti.
La release include il modulo runtime e un compilatore WebAssembly: **non serve installare Emscripten**
(secondo la documentazione di ClientLab).

**Con interfaccia (Desktop remoto):**
`C:\nos\clientlab\ClientLab.exe --data-dir C:\nos\clientlab-data` → controlla che la modalità sia **NosCore** → **Prepare** →
attendi "Your build is ready to launch" → chiudi.

**Senza interfaccia (agente):** il launcher espone un'API locale (provata su Linux).
```powershell
$p = Start-Process C:\nos\clientlab\ClientLab.exe '--browser --no-open --port 8099 --data-dir C:\nos\clientlab-data' -PassThru `
     -RedirectStandardOutput C:\nos\logs\clientlab-prepare.log
Start-Sleep 15
$token = ([regex]'#([0-9A-F]{64})').Match((gc C:\nos\logs\clientlab-prepare.log -Raw)).Groups[1].Value
$h = @{ 'X-ClientLab-Token' = $token }
Invoke-RestMethod -Method Post http://127.0.0.1:8099/api/task -Headers $h -ContentType 'application/json' -Body '{"action":"prepare"}'
do { Start-Sleep 30; $s = Invoke-RestMethod http://127.0.0.1:8099/api/state -Headers $h; "$($s.stage) $($s.message)" } while ($s.busy)
$s.error; $s.logs | select -Last 10      # stage "ready" = pronto
Stop-Process $p
```
Se il token non compare nel log (l'eseguibile è un'applicazione grafica e potrebbe non scrivere su stdout), usa il metodo
con interfaccia. `GET /api/state` riporta `stage`, `message`, `error`, `logs`, `plan` (byte da scaricare).

### 3.4 Avvio e verifica finale
```powershell
Start-ScheduledTask NosServer; Start-Sleep 90
5000,4000,1337,7001,5099,8077,443 | % { "{0}: {1}" -f $_, (Test-NetConnection 127.0.0.1 -Port $_ -WarningAction SilentlyContinue).TcpTestSucceeded }
iwr -UseBasicParsing https://pokegrounds.it | select StatusCode            # 200
iwr -UseBasicParsing https://www.pokegrounds.it -MaximumRedirection 0 -ErrorAction SilentlyContinue | select StatusCode, @{n='Location';e={$_.Headers.Location}}   # 301/308 -> https://pokegrounds.it/
(iwr -UseBasicParsing https://gioca.pokegrounds.it).Headers['Cross-Origin-Embedder-Policy']   # credentialless
# Registrazione e accesso dal portale:
$b = @{ name = 'provaagente'; password = 'segreta123' } | ConvertTo-Json
irm -Method Post https://pokegrounds.it/api/register -ContentType 'application/json' -Body $b
irm -Method Post https://pokegrounds.it/api/play -ContentType 'application/json' -Body $b     # { url: https://gioca.pokegrounds.it/?auth=... }
```
Prova finale (da fare con un browser vero, **Chrome o Edge**, non headless senza GPU): apri `https://pokegrounds.it`,
registrati, accedi, scegli server e canale, crea/seleziona un personaggio, entra nel mondo, muoviti e attacca un mostro
vicino all'arrivo (NosVille, mappa 1). Due commercianti (Malcolm Mix e Teoman Topp) sono vicino all'arrivo; un portale
verso NosVille Meadows è nell'angolo nord-est della mappa.

## 4. Problemi noti e soluzioni

| Sintomo | Causa | Soluzione |
|---|---|---|
| WebApi: `Failed to bind to address http://127.0.0.1:5000` | Senza `ASPNETCORE_URLS` prova la porta del Master | Avviala con `ASPNETCORE_URLS=http://127.0.0.1:7001` e `API_PORT=8090` (lo fa `start-all.ps1`) |
| Il gioco non si apre su `gioca.pokegrounds.it` (403 / "Unauthorized") | Il game host di ClientLab accetta solo `Host`/`Origin` = `127.0.0.1:8077` e rifiuta `Sec-Fetch-Site: cross-site` | Verifica le righe `header_up` nel Caddyfile. **Questa parte non è mai stata provata**: è il primo punto da controllare |
| Pagina del gioco bianca o "SharedArrayBuffer" | Serve isolamento cross-origin (COOP/COEP `credentialless`) | Usa Chrome/Edge su computer; Safari e mobile non sono ancora supportati |
| Mappe senza mostri/NPC/portali | NosCore li importa solo da un `packet.txt` registrato altrove | `seed_world.py` li crea (mappe 1-5 + 2 negozi). Rilanciabile: cancella e ricrea i propri id (mostri ≥ 100000, portali ≥ 1000, NPC ≥ 200000, negozi ≥ 1000) |
| Dopo modifiche al DB il server non le vede | I server leggono mostri/NPC all'avvio | Riavvia il World (o `Start-ScheduledTask NosServer` dopo averli fermati) |
| Login rifiutato con password giusta | Password salvata in SHA-512 minuscolo; il login vecchio la invia in maiuscolo, la WebApi la ricalcola | Crea gli account solo dal portale o dal parser, non a mano |
| Personaggi "spariti" | `Character.State`: 1 = attivo, 2 = eliminato | Controlla `State` prima di modificare |
| Download del client interrotto ("response ended prematurely") | Connessione instabile sui file grandi | Ripeti Prepare: riprende e verifica gli SHA-1 |
| Certificati HTTPS non rilasciati | DNS non propagati o porta 80 chiusa dal provider | Ricontrolla il paragrafo 2, poi riavvia Caddy |
| Errore "Error loading libcef.dll" nel client | Browser interno del gioco (news/item-shop) | Non blocca il gioco |
| Pagina del gioco con "Sign in with Gameforge" e blocco per "troppe richieste" | Quel pulsante di ClientLab accede ai server **veri** di Gameforge (endpoint `/auth/*`); il limite arriva da Gameforge | Il Caddyfile blocca `/auth/*` e rimanda al portale chi apre il gioco senza `?auth=`. Non usare mai quel pulsante; entra sempre da `https://pokegrounds.it` |
| La pagina del gioco resta su "starting…" su iPhone/iPad | Safari non supporta l'isolamento `credentialless` richiesto da ClientLab | Su iOS non funziona ancora; su Android usa Chrome |
| Ricaricando la pagina del gioco compare il login del client | Il codice `?auth=` è monouso: ricaricando viene riusato e rifiutato | Rientra dal portale per avere un codice nuovo |

Log: `C:\nos\logs\<servizio>.log` e `.err.log` (master, login, world, webapi, portal, clientlab, caddy).

## 4b. Mobile e accesso automatico (come funziona)

- Il portale apre il gioco con `?desktop=1&auth=<codice>`: `desktop=1` è l'impaginazione a tutta finestra di ClientLab,
  **senza** il pulsante "Sign in with Gameforge" e **senza** lo script `gameforge.com/tra/game1.js`. Sui telefoni aggiunge
  `PORT_SCREEN=1280x720` (risoluzione più leggera).
- Caddy (modulo `replace-response`, scaricato da caddyserver.com) inserisce `/_pg/mobile.js` (da `C:\nos\web\_pg`) nella
  pagina del gioco: toglie `auth` dall'indirizzo dopo l'avvio; su telefono chiede un tocco per **schermo intero +
  orizzontale**, mostra "gira il telefono" in verticale, converte i tocchi in clic (pressione lunga = tasto destro,
  trascinare = muovere) e aggiunge il pulsante ⌨ per la chat.
- Verificato in Chromium con emulazione Pixel 7 (pagina vera di ClientLab, script inserito come fa Caddy): codice tolto,
  nessuna richiesta a Gameforge, schermo intero, avviso di rotazione, 1 tocco = 1 clic, pressione lunga = 1 clic destro.
  **Non verificati**: il Caddyfile con `replace` (Caddy non eseguibile nella sandbox), la tastiera ⌨, telefoni veri.

## 5. Regole per l'agente

- **Non committare né pubblicare file di gioco** (client, `.NOS`, build WASM, asset estratti): sono di Gameforge.
  La VPS li scarica dalla fonte ufficiale. `.gitignore` esclude già `client/public/nos`, `*.NOS`, `bin/`, `obj/`.
- **Non esporre** le porte 5432, 5000, 4000, 1337, 7001, 8090, 5099, 8077: solo 80/443 (e 3389 per il Desktop remoto).
- La password del database è in `C:\nos\db-password.txt`: non stamparla nei log né nelle risposte.
- Gli script sono idempotenti: in caso di errore correggi la causa e rilancia `setup-vps.ps1`.
- `setup-vps.ps1` **non è mai stato eseguito su Windows** prima d'ora: se un passo fallisce, correggi lo script,
  annota la correzione e proponi un commit.
- Prima di dichiarare "funziona", verifica con i comandi del paragrafo 3.4 e riporta quali passi sono stati
  provati davvero e quali no.

## 6. Altro nel progetto

- `nostale-web/client` + `nostale-web/gateway`: un client web leggero scritto a mano (PixiJS, WebGPU/WebGL) con
  login, mostri, combattimento, portali, negozio e inventario. Utile per mobile in futuro; la strada principale è ClientLab.
- `nostale-web/tools`: lettura degli archivi `NT Data`, decoder di sprite/texture, esportazione asset, contenuti.
- Test: `cd nostale-web/client; npm test` (con `NOSCORE_E2E=1` contro un NosCore in esecuzione).
- Sniffer del traffico world per il debug: `npx tsx test/world-sniffer.ts 1339 1337 sniff.log` + ClientLab `--remap 1337=1339`.
