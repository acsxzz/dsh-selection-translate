# dsh-selection-translate

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.x-2F6FBA)](https://github.com/deepseek-ai/deepseek-harness)

[中文说明 →](README.zh-CN.md)

**Select-to-translate for DSH**

**Select any text inside DeepSeek Harness, click Translate, and read it in Chinese — right next to what you selected.**

So far this is English only, and I built it on a Windows machine. If you are on a Mac or a HarmonyOS PC, take the prompt below and let your own AI generate the plugin:
DeepSeek Harness replies often contain English I cannot read. I need a select-to-translate feature, and it should turn on automatically every time I start DSH.

![A selected paragraph, a Translate pill, and the translated card beside it](docs/preview.svg)

DeepSeek Harness (DSH) models sometimes answer in English. This plugin turns any selection — a reply, a stack trace, a log line, a settings label — into a small card with a Chinese translation, without leaving the page or switching tabs.

- **No API key, no account, no quota.** It reuses the translator service that ships with DSH (Bing by default, Google optional).
- **Nothing to build.** Plain JavaScript: one host file, one browser file, zero runtime dependencies.
- **Only the text you click leaves your machine.** No background requests, no cache, nothing written to the session log, no model context.

## Install

```sh
git clone https://github.com/acsxzz/dsh-selection-translate.git
```

In DSH open **Plugins → Add plugin** and pick the cloned folder. The bundle enables itself; if the window was already open, reload the page once.

Installation links the folder, so keep it where it is — moving or deleting the clone breaks the plugin at the next start.

## Use

| You do | You get |
|---|---|
| Drag-select text | A **Translate** pill appears under the selection |
| Click it | The card shows the Chinese translation |
| `Ctrl+Shift+Y` / `⌘+Shift+Y` | Translate the current selection without clicking |
| `Esc`, `×`, or click elsewhere | Close the card |
| **Copy** | Put the translation on the clipboard |

Selections inside inputs and editors are ignored on purpose: there the selection means editing, not reading. Selections that are already Chinese are detected locally and never sent anywhere.

## Configuration

Edit `cordis.patch.yml` inside the installed folder, then toggle the bundle off and on under **Plugins** to apply it.

| Field | Default | Meaning |
|---|---|---|
| `provider` | `bing` | `bing` or `google` — anonymous endpoints only |
| `targetLanguage` | `zh-CN` | BCP 47 tag; set `en` for Chinese-to-English |
| `sourceLanguage` | `auto` | `auto`, or an explicit tag such as `en` |
| `maxChars` | `1200` | UTF-16 characters sent per request (the translator caps at 4000) |

## How it works

Two halves, one route:

- `index.js` (host) registers `POST /selection-translate/translate` and forwards the fragment to DSH's `ctx.translator`, then returns plain text.
- `client.js` (browser) registers into the frame-wide `shell.overlay` slot. It watches text selections, renders the pill and the card, and calls the route.

The bundle's `cordis.patch.yml` also mounts `@deepseek-ai/dsh-experimental-translator` under the row id `translator`. That is the same id the official reasoning-translation bundle uses, so enabling both never mounts two providers of the same service.

## Privacy

- The selected text is sent only when you click **Translate** or press the shortcut.
- It goes to your local DSH host, which forwards it to `edge.microsoft.com` / `bing.com` or `translate.googleapis.com`, depending on `provider`.
- Requests carry no cookies, no credentials, and no redirects, and never fall back to another provider.
- Nothing is persisted: no session records, no local cache, no analytics.
- The route accepts same-origin requests only.

## Compatibility

Built and verified against DeepSeek Harness `0.2.2-rc.5` (Desktop, Windows). DSH's client slot and host service APIs are internals and can change between releases; if a newer DSH breaks the plugin, open an issue.

## Troubleshooting

| Symptom | Cause and fix |
|---|---|
| The pill shows a raw key such as `trigger` | The browser bundle is stale — reload the page once |
| "Translation is unavailable" | The `translator` row did not mount — toggle the bundle, then check its rows under **Plugins** |
| No pill after selecting | The selection is inside an input or editor, or contains no letters |
| The card says the text is already Chinese | zh→zh is skipped locally on purpose |
| A red error with retry | The anonymous endpoint was unreachable, rate-limited, or timed out (15 s) |

## Development

| File | Role |
|---|---|
| `index.js` | Host half: the route and the `ctx.translator` call |
| `client.js` | Browser half: overlay UI, selection handling, request lifecycle |
| `cordis.patch.yml` | Bundle rows and the default config |
| `locale/*.json` | Plugin title and description shown in **Plugins** |

There is no build step: the browser half is a `window.__ModuleLoader__` factory that receives React from the page's module table, so nothing is compiled or bundled.

## License

[MIT](LICENSE)

---

If this saves you a lookup, a star helps other DSH users find it.
