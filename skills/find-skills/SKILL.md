---
name: find-skills
description: >-
  Automatically discovers, compares, and installs missing Agent Skills (local, Antigravity Marketplace, and skills.sh)
  into the current project (.agents/skills/) BEFORE starting a new task AND BEFORE every build.
  Use at the start of any non-trivial task, whenever the user asks to find a skill without knowing its name,
  or as a mandatory pre-build check to verify all required project skills are installed.
---

# Find-Skills · Auto-Discovery & Pre-Build Skill Sync

Dieser gemoddete Skill sorgt dafür, dass der Agent **vor jedem neuen Auftrag** und **vor jedem Build** automatisch prüft, welche Skills bereits installiert sind, welche für das Projekt fehlen, und fehlende Skills direkt ins Projekt (`.agents/skills/`) nachinstalliert.

## 1. Wann dieser Skill ausgeführt wird
1. **Bei jedem neuen Auftrag / Projektstart:** Zuerst prüfen, ob bereits ein passender Skill installiert ist — falls nicht, auf `skills.sh` & im Antigravity Marketplace suchen und direkt ins Projekt installieren.
2. **Vor jedem Build / Release (`npm run build`, `electron-builder`, Android APK, Deploy):** Immer zuerst den **Pre-Build Skill-Vergleich** ausführen (`Installiert` vs. `Benötigt`). Fehlt ein Skill → sofort nachinstallieren!
3. **Wenn der User nach einem Skill sucht, ohne den Namen zu kennen** (z. B. *"Gibt es nen Skill für X?"*).

## 2. Schnellbefehle (`skill_sync.mjs`)

Das mitgelieferte Skript liegt unter:
`<SKILLS_DIR>\find-skills\skill_sync.mjs`

### A) Pre-Build & Auftrags-Vergleich (Nur prüfen)
Vergleicht globale Skills (`~/.gemini/config/skills/`), Projekt-Skills (`<projekt>/.agents/skills/`) und den Projekt-Tech-Stack (`package.json`, Projektdateien + optional `--task`):
```powershell
node "<SKILLS_DIR>\find-skills\skill_sync.mjs" check "<PROJEKT_PFAD>" --task "<AUFTRAGSBESCHREIBUNG>"
```

### B) Automatisch fehlende Skills ins Projekt nachinstallieren (`--install`)
Führt denselben Vergleich aus, sucht fehlende Skills auf `skills.sh` (`npx -y skills find`) und installiert den besten Treffer automatisch in `<PROJEKT_PFAD>\.agents\skills\`:
```powershell
node "<SKILLS_DIR>\find-skills\skill_sync.mjs" sync "<PROJEKT_PFAD>" --task "<AUFTRAGSBESCHREIBUNG>" --install
```

### C) Freie Skill-Suche auf `skills.sh` (ohne den Namen zu kennen)
```powershell
node "<SKILLS_DIR>\find-skills\skill_sync.mjs" find "<STICHWORT>"
```
Und gezielt ins aktuelle Projekt installieren:
```powershell
npx -y skills add "<owner/repo@skill-name>" -y
```

## 3. Verbindlicher Ablauf für den Agenten
1. **Schritt 1 — Vergleichen:** Führe `skill_sync.mjs check "<PROJEKT_PFAD>" --task "<AUFTRAG>"` aus (und prüfe bei Produkt-/Service-Integrationen zusätzlich `search_marketplace`).
2. **Schritt 2 — Nachinstallieren falls etwas fehlt:** Wenn `missing` nicht leer ist und ein passender, gut bewerteter Treffer existiert, installiere ihn mit `--install` (oder `npx -y skills add <pkg> -y` im Projektordner) direkt nach `<projekt>/.agents/skills/`.
3. **Schritt 3 — Lesen & Anwenden:** Lies die neu installierte `SKILL.md` aus `<projekt>/.agents/skills/<name>/SKILL.md` und nutze sie direkt für die Umsetzung bzw. den Build!
4. **Schritt 4 — Erst dann bauen:** Starte den eigentlichen Build erst, nachdem alle benötigten Projekt-Skills abgeglichen sind.
