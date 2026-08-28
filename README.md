# 🎸 Victor: Die letzte Waffe

Ein browserbasiertes Action-Abenteuer. Wähle deinen Helden und kämpfe dich durch
Wellen von Gegnern!

## 🧍 Charaktere

| Charakter | Waffe(n) | Besonderheit |
|---|---|---|
| 🎸 **Victor** | Epische Gitarre (fest, nicht tauschbar) | Aufladbare Schallwellen: klein → groß → **MEGA** (Screen-Shake!), trifft mehrere Gegner, stößt sie zurück |
| 🗡️ **Nani** | Schwert | Nahkampf > Fernkampf-Schaden, sehr schnell, starkes Ausweichen |
| 🐺 **Luchi** | Gitarre + Revolver (wechselbar) | Lebensraub bei Treffern — wird bei starkem Schaden kurzzeitig deaktiviert |

## 🎮 Steuerung

- **WASD / Pfeiltasten** – Bewegen
- **Maus** – Zielen
- **Linksklick** – Angreifen (bei Victor/Luchi-Gitarre: gedrückt halten zum Aufladen, loslassen zum Abfeuern)
- **Leertaste** – Ausweichen/Dash
- **1 / 2** – Waffe wechseln (nur Luchi)

## 🚀 Spielen

Einfach `index.html` im Browser öffnen, oder die auf GitHub Pages veröffentlichte
Version besuchen (Link erscheint unter **Settings → Pages**, sobald der Workflow
einmal auf `main` gelaufen ist).

## 🛠️ Deployment

Das Spiel besteht aus reinem HTML/CSS/JavaScript ohne Build-Schritt. Bei jedem
Push auf `main` veröffentlicht die GitHub Action
[`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)
den aktuellen Stand automatisch auf GitHub Pages.

Damit das funktioniert, muss in den Repository-Einstellungen unter
**Settings → Pages → Source** die Option **„GitHub Actions“** ausgewählt sein.