# Changelog

## 1.0.0 — 2026-12-11

First public release.

- Selection pill in DSH's frame-wide overlay: drag to select, click **Translate**, read the result beside the selection.
- Keyboard path: `Ctrl+Shift+Y` (`⌘+Shift+Y` on macOS).
- Host route `POST /selection-translate/translate` backed by DSH's own `translator` service (Bing by default, Google optional, no key).
- Inline card with copy, retry, `Esc`/`×`, a 15 s timeout, and repositioning while the page scrolls.
- Chinese target + Chinese selection is detected locally and never sent.
- Selections longer than `maxChars` are truncated with a visible note.
- UI copy in Chinese and English through the Client locale service.