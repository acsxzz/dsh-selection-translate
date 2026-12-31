# Changelog

## 1.0.2 — 2026-12-31

- Verified compatibility with DeepSeek Harness `0.4.0` (`0.4.0-rc.1`) in addition to the original `0.2.2-rc.5`, and declared `engines.dsh: >=0.2.2-rc.5` in `package.json`.
- Updated the DSH compatibility badge and compatibility notes in both the Chinese and English READMEs.

## 1.0.1 — 2026-12-11

- The translate route now accepts any page served by the same host (loopback, LAN address, reverse proxy, Desktop `dsh-app:`), while still rejecting cross-site calls with 403. Previously only loopback origins were accepted, which broke use from another device.
- Touch selections now raise the pill as well: the client also follows `selectionchange` (debounced), because long-press selection fires no `mouseup`.
- README: Chinese is now the default page (`README.md`), English moved to `README.en.md`.
- README: added a platform and device guide (Windows, macOS, Linux, ARM64, HarmonyOS and other devices that open the Web UI only), and reworded the scope note.

## 1.0.0 — 2026-12-11

First public release.

- Selection pill in DSH's frame-wide overlay: drag to select, click **Translate**, read the result beside the selection.
- Keyboard path: `Ctrl+Shift+Y` (`⌘+Shift+Y` on macOS).
- Host route `POST /selection-translate/translate` backed by DSH's own `translator` service (Bing by default, Google optional, no key).
- Inline card with copy, retry, `Esc`/`×`, a 15 s timeout, and repositioning while the page scrolls.
- Chinese target + Chinese selection is detected locally and never sent.
- Selections longer than `maxChars` are truncated with a visible note.
- UI copy in Chinese and English through the Client locale service.
