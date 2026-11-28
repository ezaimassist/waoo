# Strumenti per gli asset del client

Gli asset di NosTale sono di Gameforge/Entwell: **non vanno messi in git né pubblicati**. Estrai in locale (cartella ignorata) solo per uso privato.

## `nosx.py` – archivi `NT Data`
Legge l'indice e le voci (zlib se `flag=1`, grezze se `flag=0`). Formato ricavato da `NosCore.ParserInputGenerator`.

## Formati immagine verificati a occhio
| Archivio | Voce | Pixel |
|---|---|---|
| `NSipData` (icone oggetti) | 13 byte: formato, larghezza u16, altezza u16, ancora x u16, ancora y u16, 4 byte | ARGB4444, `w*h*2` byte |
| `NStpData` (texture del mondo) | 8 byte: larghezza u16, altezza u16, 4 byte flag | 32 bit BGRA (`w*h*4`) o 16 bit (`w*h*2`); alcune varianti 16 bit ancora da decifrare |

### Sprite multi-frame (`NSppData*`, `NSmpData*`, e `NSipData` come caso a 1 frame)
`[N u8]` + `N × (w u16, h u16, ax i16, ay i16, offset u32)` + frame ARGB4444 grezzi (`w*h*2` byte ciascuno, nessuna compressione).
Verificato: 99,9% delle voci di `NSppData02` si decodifica con questa regola.

## Cosa contiene ogni archivio (verificato a occhio)
| Archivio | Contenuto |
|---|---|
| `NSipData` | icone oggetti |
| `NStpuData_<LANG>` | **atlanti dell'interfaccia** 512×512 (pulsanti Create/Cancel/Delete/Confirm/Exit, barre, "Mission Clear"…) |
| `NStpeData` | effetti e particelle (skill) |
| `NStpData` | texture del mondo 3D (pietra, legno, erba…) |
| `NSppData*` | parti equipaggiamento del personaggio (armi, cappelli), un frame per direzione/animazione |
| `NSmpData*` | mostri, pet, NPC (e le loro ombre) |
| `NStgData*`, `NStgeData` | **modelli 3D** degli oggetti di mappa: ogni voce inizia con bounding box (min, max, centro, raggio) |
| `NStcData` | collisioni delle mappe (già usata da NosCore) |

## Scoperta che cambia il lavoro
Il mondo di NosTale è geometria 3D (mesh `NStg` + texture `NStp`) con camera fissa, non tile 2D. Per rendere le mappe come l'originale serve un
caricatore delle mesh `NStg` (formato non ancora decifrato) e il mapping mappa → oggetti, che qui non è ancora stato trovato.

## Strumenti
`scan.py` (classifica un archivio), `catalog.py` (catalogo di tutti gli archivi), `sheet.py` (anteprima etichettata), `sprite.py` (decoder).
Gli script che leggono file non fidati vanno lanciati con `python3 -I`.
