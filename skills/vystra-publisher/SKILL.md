---
name: vystra-publisher
description: >-
  1-Click Store & Build Release automation skill for the Vystra Publisher-API (https://api.vis-code.com).
  Packages game projects into clean ZIP builds, verifies license public keys, lists publisher games & earnings,
  creates/updates store listings, registers platform builds, and uploads release ZIPs safely using environment credentials.
---

# Vystra Publisher — 1-Click Release Automation (`https://api.vis-code.com`)

Automates packaging and publishing games from **Vystra Engine** to the **Vystra Store** via the official Publisher-API.

## Authentication (Never Hardcode Secrets!)
Set one of these environment variables before running write/account commands:
- `VYSTRA_API_KEY` (`X-Api-Key: GSK-...`, scopes: `voll` / `upload` / `dashboard`)
- or `VYSTRA_SESSION_TOKEN` (`Authorization: Bearer <token>`)

## Commands

1. **Check Store Stats & License Public Key (No Auth Needed):**
   ```powershell
   node "<SKILLS_DIR>\vystra-publisher\scripts\publish_vystra.mjs" --check-api
   ```

2. **List My Publisher Games (`GET /api/my/games`):**
   ```powershell
   node "<SKILLS_DIR>\vystra-publisher\scripts\publish_vystra.mjs" --list-my-games
   ```

3. **Package a Clean Game Release ZIP (Excludes `node_modules`, `.git`, temp files):**
   ```powershell
   node "<SKILLS_DIR>\vystra-publisher\scripts\publish_vystra.mjs" --pack "<project-dir>" --out "<release.zip>"
   ```

4. **Create Game Listing (`POST /api/upload`, supports `--dry-run`):**
   ```powershell
   node "<SKILLS_DIR>\vystra-publisher\scripts\publish_vystra.mjs" --create-game --name "TheNight" --publisher "Vystra Studio" --desc "Survival Horror" --price-cents 0 --dry-run
   ```

5. **Register Platform Build (`POST /api/games/<id>/platforms`):**
   ```powershell
   node "<SKILLS_DIR>\vystra-publisher\scripts\publish_vystra.mjs" --register-build --game-id "<game_id>" --platform windows --version 1.0.0 --exe "TheNight.exe"
   ```

6. **Upload Release ZIP (`POST /api/games/<id>/files/upload`):**
   ```powershell
   node "<SKILLS_DIR>\vystra-publisher\scripts\publish_vystra.mjs" --upload-zip --game-id "<game_id>" --zip "<release.zip>"
   ```
