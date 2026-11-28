# Installazione su VPS Windows Server 2022

Risultato: il **client originale** di NosTale gira nel browser (ClientLab: WebAssembly + WebGL2) contro il tuo server
**NosCore**, con un portale per registrarsi e accedere.

```
giocatore ──https──▶ pokegrounds.it        (portale: registrazione, accesso)
          ──https──▶ gioca.pokegrounds.it  (ClientLab: client originale nel browser)
                         │ (sulla VPS)
                         ▼
        NosCore: Master 5000 · Login 4000 · World 1337 · WebApi 7001 · PostgreSQL 5432 (solo locali)
```

## Prima di iniziare
- VPS **Windows Server 2022**; con 6 GB di RAM va bene, la prima ricompilazione è solo più lenta.
- Su Register.it tre record DNS **A** verso l'IP della VPS: `pokegrounds.it`, `www` e `gioca` (servono per HTTPS; `www` reindirizza a `pokegrounds.it`).
- Desktop remoto funzionante e password amministratore robusta.

## Installazione
Guida completa passo per passo (anche per agenti): [`AGENTS.md`](../../AGENTS.md).

Su una VPS **vuota** basta il bootstrap, che scarica git e il repository e poi lancia lo script:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
[Net.ServicePointManager]::SecurityProtocol = 'Tls12'
iwr -UseBasicParsing https://raw.githubusercontent.com/ezaimassist/waoo/ccr-2389c155-ymjljt/nostale-web/deploy/bootstrap.ps1 -OutFile $env:TEMP\bootstrap.ps1
& $env:TEMP\bootstrap.ps1        # aggiungi -GitHubToken <token> se il repository è privato
```

Se il repository è già sulla VPS, in PowerShell **come Amministratore**, dalla cartella `deploy`:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\setup-vps.ps1                         # domini già impostati: pokegrounds.it e gioca.pokegrounds.it
.\setup-vps.ps1 -Email tu@esempio.it    # facoltativo: email per gli avvisi di Let's Encrypt
```

Lo script installa .NET, PostgreSQL, Python, Caddy e ClientLab; compila NosCore; scarica i dati di gioco dal server
patch ufficiale e riempie il database; aggiunge mostri, portali e negozi (`tools/seed_world.py`); pubblica il portale;
apre solo le porte 80/443; crea l'avvio automatico (attività pianificata `NosServer`).

Poi, **una volta sola**, dal Desktop remoto:
1. `C:\nos\clientlab\ClientLab.exe --data-dir C:\nos\clientlab-data`
2. Le impostazioni sono già scritte dallo script (modalità **NosCore**, auth URL `http://127.0.0.1:7001`, host `127.0.0.1`): controlla solo la modalità.
3. **Prepare**: scarica il client ufficiale e lo ricompila (30-60 minuti con 6 GB di RAM). Chiudi quando è pronto.
4. Riavvia la VPS oppure `Start-ScheduledTask NosServer`.

Apri `https://pokegrounds.it`, registrati, accedi: il gioco si apre su `https://gioca.pokegrounds.it`.
Browser supportati: **Chrome / Edge su computer** (Safari e mobile non ancora).

## Cosa è verificato e cosa no
| Parte | Stato |
|---|---|
| NosCore, contenuti, portale (registrazione, accesso, codice monouso) | provati su Linux |
| Client originale ricompilato in WASM: login con codice, lista personaggi | provato su Linux (Chromium headless) |
| Selezione personaggio → mondo nel client ricompilato | **non verificato**: senza GPU la sandbox fa ~1 fps; da provare sulla VPS |
| Script PowerShell | sintassi verificata, **mai eseguiti su Windows** |
| Proxy HTTPS verso ClientLab (riscrittura di Host/Origin) | **non provato**: è il primo punto da controllare se la pagina del gioco non si apre |

## Log e manutenzione
- Log: `C:\nos\logs\*.log`. Password del database: `C:\nos\db-password.txt` (solo Amministratori).
- Patch di NosTale: riapri ClientLab e premi Prepare (ricompila solo se l'eseguibile è cambiato).

## Attenzione
I file del client sono di Gameforge: la VPS li scarica dalla fonte ufficiale e ClientLab li serve ai giocatori.
Per un server privato tra amici il rischio è basso; per un server pubblico valuta l'aspetto legale.
