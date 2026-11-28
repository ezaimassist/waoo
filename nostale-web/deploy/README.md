# Installazione su VPS Windows Server 2022

Risultato: il **client originale** di NosTale gira nel browser (ClientLab: WebAssembly + WebGL2) contro il tuo server
**NosCore**, con un portale per registrarsi e accedere.

```
giocatore ──https──▶ tuodominio.it        (portale: registrazione, accesso)
          ──https──▶ gioca.tuodominio.it  (ClientLab: client originale nel browser)
                         │ (sulla VPS)
                         ▼
        NosCore: Master 5000 · Login 4000 · World 1337 · WebApi 7001 · PostgreSQL 5432 (solo locali)
```

## Prima di iniziare
- VPS **Windows Server 2022**; con 6 GB di RAM va bene, la prima ricompilazione è solo più lenta.
- Due record DNS **A** verso l'IP della VPS: `tuodominio.it` e `gioca.tuodominio.it` (servono per HTTPS).
- Desktop remoto funzionante e password amministratore robusta.

## Installazione
In PowerShell **come Amministratore**, dalla cartella `deploy` di questo repository:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\setup-vps.ps1 -Domain tuodominio.it -PlayDomain gioca.tuodominio.it -Email tu@esempio.it
```

Lo script installa .NET, PostgreSQL, Python, Caddy e ClientLab; compila NosCore; scarica i dati di gioco dal server
patch ufficiale e riempie il database; aggiunge mostri, portali e negozi (`tools/seed_world.py`); pubblica il portale;
apre solo le porte 80/443; crea l'avvio automatico (attività pianificata `NosServer`).

Poi, **una volta sola**, dal Desktop remoto:
1. `C:\nos\clientlab\ClientLab.exe --data-dir C:\nos\clientlab-data`
2. Impostazioni: modalità **NosCore**, auth URL `http://127.0.0.1:7001`, host `127.0.0.1`.
3. **Prepare**: scarica il client ufficiale e lo ricompila (30-60 minuti con 6 GB di RAM). Chiudi quando è pronto.
4. Riavvia la VPS oppure `Start-ScheduledTask NosServer`.

Apri `https://tuodominio.it`, registrati, accedi: il gioco si apre su `https://gioca.tuodominio.it`.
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
