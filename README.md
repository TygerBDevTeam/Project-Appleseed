# Project Appleseed

A standalone Windows companion for Slay the Spire 2. Start a standard solo or co-op run, then paste the choices you see. You make every move in the game yourself.

[Windows x64 download](https://github.com/TygerBDevTeam/Project-Appleseed/raw/refs/heads/main/dist/Project-Appleseed.exe) · [Beta data](data/pack.json) · [Version and SHA-256](dist/updates.json)

## Get started

1. Open **Project-Appleseed.exe** on Windows 10 or 11 x64 with .NET Framework 4.8, Edge or another modern browser, and English (US) OCR. The executable is portable and unsigned. Use a trusted copy.
2. Select **New run** and choose your character, Ascension and solo or co-op mode. Appleseed fills in your starter deck and relic. **Runs** lets you resume an earlier run or undo a change.
3. If you're partway through a run, open your deck in the game. Select **Scan deck** in Appleseed and paste a screenshot with **Ctrl + V**. You can also choose **Screenshot deck** and select the game window.
4. For a longer deck, leave the review open. Scroll down in the game and paste the next image. Keep the same sort order and leave one row in common. Appleseed looks for repeated cards at the page boundary. Check the overlap, upgrades, and total before syncing. You can combine up to 12 pages.
5. Check **This is my full deck** only if the complete list is present. Otherwise the partial scan keeps tracked cards and adds new copies. Click **Sync deck** once.
6. Paste your next card reward or choose **Screenshot** and select the game window. Keep the top bar visible for HP, gold and floor. Review the proposed details and click **Use & advise**. Compare the offers with skipping, then click **Take** or **Skip** to record your choice in Appleseed. Make the actual choice in the game yourself.

You can also snip with **Windows + Shift + S**, drop an image, or open an image file. For a quick example, choose Defect and type this in **Card rewards**.

> Act 1, floor 4, 50/75 HP, 110 gold. Elite next. Offered Sunder, Barrage, Boost Away.

Use **Shop**, **Campfire**, **Events** or **Route** to compare other decisions. Use **Edit** to correct a run. If a map scan misses connections, enter the routes in travel order, one option per line.

## What runs on this PC

Fast scans use Windows OCR and built-in icon matching. The offline advisor weighs deck coverage, costs, timing, synergies and selected relics. Scores express relative preference. A cropped image, small name, unusual upgrade or ambiguous icon can cause a mistake. Check the proposed entries before applying them. Some relics have no built-in visual match.

The executable starts a temporary local service on a random loopback port with a unique session path. Edge displays a separate app window. The default browser is the fallback. Reopen the executable after closing the window. Use one window at a time.

Appleseed has no Steam integration and does not read the game's files, memory or saves, send inputs, or monitor the clipboard. **Screenshot** uses the browser's picker to capture one frame without audio and stops the stream. The app processes images in memory. It stores run details, preferences and learned icon matches in `%LOCALAPPDATA%\Project Appleseed\state.json`. The previous save is `state.json.bak`. To back up your runs, copy that folder while the app is closed.

### Optional local AI

The built-in scanner and advisor work without a model. For additional detail, install [Ollama for Windows](https://ollama.com/download/windows) and download [Qwen3-VL 8B](https://ollama.com/library/qwen3-vl:8b) from the app's local AI controls or run `ollama pull qwen3-vl:8b`. The model download is about 6.2 GB. Once installed, inference works offline.

- **More detail with AI** sends the current screenshot and reading hints to the model on this PC. You can optionally enter a follow-up question for after you apply the scan.
- **Ask AI** uses the tracked run, current choices and question for a second opinion. It can take a minute. Check its reasoning against the actual cards.
- The fast scan remains available if a model cannot finish. Try a closer crop for small or crowded details.

Appleseed can use an existing local Ollama service or start its own on demand. It requests that the model unload after each answer and shuts down its own service on exit. A separately started Ollama service remains under your control. App and data updates are separate from screenshot analysis.


## Updates

Use **Settings** and choose **Check for updates** or opt into startup checks. Checks retrieve the manifest from this GitHub repository and compare it to the public beta index on [Untapped](https://sts2.untapped.gg/en/patch-notes). No run information is attached. The check may report a game update before a corresponding data release is ready. App updates require opening the new executable yourself. Data updates verify the pack checksum and version and apply to new runs. Existing runs remain pinned. To update offline, use **Import data pack** with a newer JSON pack from a trusted release.

## Build and test

From the repository root on 64-bit Windows, use PowerShell, the Windows 10 or 11 SDK with Windows.winmd, .NET Framework 4.8 and Node.js 20 or newer. No platform or game SDK is required.

```powershell
.\build.ps1
.\tests\host.ps1
node --test tests/data.test.js tests/engine.test.js tests/vision.test.js tests/icons.test.js tests/snapshot.test.js
```

For optional browser integration tests, provide Playwright and a Chromium browser, set `APPLESEED_BROWSER` to its executable if needed, then run `node tests/browser.cjs` and `node tests/screens.cjs`. The test suite uses the compiled app's embedded resources, storage and real Windows OCR through an in-memory request bridge. Patch checks use simulated releases. To test real networking separately, start the executable normally.

For a new app version, update the assembly version, application version and user agent, then run `.\release.ps1 -BrowserTest`. For content changes see [Maintaining data](data/README.md). Distribute only the reviewed source, tests, data and files under `dist`. Do not include private runs, local model files, screenshots or scratch artifacts.

Project Appleseed is an independent fan-made utility. Game names and content belong to their respective owners. The first release focuses on Slay the Spire 2. Balatro is planned for a later version.
