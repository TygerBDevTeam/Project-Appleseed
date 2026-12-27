# Project Appleseed

A standalone Windows companion for Slay the Spire 2. Start a standard solo or co-op run, then paste the choices you see. You make every move in the game yourself.

[Windows x64 download](https://github.com/TygerBDevTeam/Project-Appleseed/raw/refs/heads/main/dist/Project-Appleseed.exe) · [Beta data](data/pack.json) · [Version and SHA-256](dist/updates.json)

## Get started

1. Open **Project-Appleseed.exe**. It runs without an installer on Windows 10 or 11 with .NET Framework 4.8, a modern browser and English (US) OCR. The program is unsigned. Only run copies from a source you trust.
2. Choose **New run** for your character, Ascension and solo or co-op mode. A fresh profile initially shows an Ironclad starter deck.
3. Use **Windows + Shift + S** to snip a reward screen. Switch to Appleseed and press **Ctrl + V**. You can also drop an image or choose a file. Include the top bar to help read HP, gold and floor.
4. Correct names, upgrades and numbers in the review window. Uncheck any values you do not want to apply. Confirm to compare the cards with skipping. Record the card you actually take.
5. Open **Manage → Read deck** for a deck screenshot. Choose between appending the visible cards and replacing the whole deck. For several pages, capture nonoverlapping rows. You can also type `2x Strike, Defend+, Bash`. Verify duplicate counts before applying.
6. Use **Shop** for card prices, relics, potions and removal. Enter relic and potion names manually. **Campfire** suggests a rest or upgrade. **Events** and **Route** compare two or more descriptions you type, one option per line. Update actual gains and losses using **Edit**.
7. Open **Runs** to resume an earlier run or undo the last change. Each run keeps up to 30 undo steps.

For a quick example choose Defect, then enter the following in Card rewards.

> Act 1, floor 4, 50/75 HP, 110 gold. Elite next. Offered Sunder, Barrage, Boost Away.

Other supported entries include `I took Sunder`, `I upgraded Zap`, `relics: Cracked Core, Anchor` and `next: Boss`. Explicit deck or inventory lists replace those lists after confirmation. Select **Edit** to correct anything the parser missed.

## What runs on this PC

The executable starts a temporary HTTP service on a random loopback port with a unique session path. Microsoft Edge displays a separate app window. The default browser is the fallback if Edge cannot launch. Reopen the executable after closing the window. Use one window at a time.

The app does not inspect game installs, processes, memory, logs, or saves. It has no Steam connection, mods, hooks, screen capture, background clipboard watcher, or game controls. Images are only accepted through explicit paste, drop or file selection. Windows OCR processes the pixels in memory. Run details and preferences are stored in `%LOCALAPPDATA%\Project Appleseed\state.json` with the prior save in `state.json.bak`. A local backup can be made by copying this folder while the app is closed.

The built-in advisor runs offline. It compares each situation with a small set of hand-authored examples using nearest neighbors, then weighs deck coverage, costs, timing, synergies and selected relics. Scores express relative preference. They do not estimate win rates. Numeric card facts are base values when available. Unusual upgrades, enchantments, relic interactions, special modes, teammate decks and combat outcomes are not fully modeled. A cropped image, obscured label or unusual font can cause misses. Check the proposed entries.

### Optional language model

No model download is required for the built-in advisor. For a second opinion install [Ollama for Windows](https://ollama.com/download/windows), start it, and download an installed local model such as [Qwen3 4B](https://ollama.com/library/qwen3:4b) with `ollama pull qwen3:4b`. In Settings select **Find local models**, choose the installed model, then use **Local AI** on a recommendation. Appleseed requests inference from `127.0.0.1:11434`. It filters cloud models and sends only structured run details and choices. Keep the Ollama installation local. Model output can be mistaken.

## Updates

Use **Settings → Check for updates** or opt into startup checks. Checks retrieve the manifest from this GitHub repository and compare it to the public beta index on [Untapped](https://sts2.untapped.gg/en/patch-notes). No run information is attached. The check may report a game update before a corresponding data release is ready. App updates require opening the new executable yourself. Data updates verify the pack checksum and version and apply to new runs. Existing runs remain pinned. To update offline, use **Import data pack** with a newer JSON pack from a trusted release.

## Build and test

From the repository root on 64-bit Windows, use PowerShell, the Windows 10 or 11 SDK with Windows.winmd, .NET Framework 4.8 and Node.js 20 or newer. No platform or game SDK is required.

```powershell
.\build.ps1
.\tests\host.ps1
node --test tests/data.test.js tests/engine.test.js tests/vision.test.js
```

For optional browser integration tests, provide Playwright and a Chromium browser, set `APPLESEED_BROWSER` to its executable if needed, then run `node tests/browser.cjs`. The test uses the compiled app's embedded resources, storage and real Windows OCR through an in-memory request bridge. Patch checks use simulated releases. To test real networking separately, start the executable normally.

For a new app version, update the assembly version, application version and user agent, then run `.\release.ps1 -BrowserTest`. For content changes see [Maintaining data](data/README.md). Distribute only the reviewed source, tests, data and files under `dist`. Do not include private runs, local model files, screenshots or scratch artifacts.

Project Appleseed is an independent fan-made utility. Game names and content belong to their respective owners. The first release focuses on Slay the Spire 2. Balatro is planned for a later version.
