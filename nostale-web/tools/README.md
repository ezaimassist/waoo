# Strumenti per gli asset del client

Gli asset di NosTale sono di Gameforge/Entwell: **non vanno messi in git né pubblicati**. Estrai in locale (cartella ignorata) solo per uso privato.

## `nosx.py` – archivi `NT Data`
Legge l'indice e le voci (zlib se `flag=1`, grezze se `flag=0`). Formato ricavato da `NosCore.ParserInputGenerator`.

## Formati immagine verificati a occhio
| Archivio | Voce | Pixel |
|---|---|---|
| `NSipData` (icone oggetti) | 13 byte: formato, larghezza u16, altezza u16, ancora x u16, ancora y u16, 4 byte | ARGB4444, `w*h*2` byte |
| `NStpData` (texture del mondo) | 8 byte: larghezza u16, altezza u16, 4 byte flag | 32 bit BGRA (`w*h*4`) o 16 bit (`w*h*2`); alcune varianti 16 bit ancora da decifrare |

## Ancora da trovare
Interfaccia (login, finestre), sprite dei personaggi (`NSpp*`), tile delle mappe (`NSmp*`).
