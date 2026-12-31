# dsh-selection-translate

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.x%2B0.4.0-2F6FBA)](https://github.com/deepseek-ai/deepseek-harness)

[中文说明 →](README.md)

**Select-to-translate for DSH**

**Select any text inside DeepSeek Harness, click Translate, and read it in Chinese — right next to what you selected.**

The plugin is plain JavaScript — zero dependencies, no native modules, no platform checks — so it does not care about your OS or chip: Windows, macOS and Linux behave the same on x64 or ARM64, and a HarmonyOS PC, tablet or phone works too as long as it can open the DSH Web UI. I have only verified it on Windows DSH Desktop; feedback from other platforms is welcome in the issues.

It is tuned for English → Chinese. No Desktop build for your device, or want to use it from another one? See [Platforms and devices](#platforms-and-devices). If it still does not work, paste the prompt below into your own AI and let it adapt the plugin:
DeepSeek Harness replies often contain English I cannot read. I need a select-to-translate feature, and it should turn on automatically every time I start DSH.

![A selected paragraph, a Translate pill, and the translated card beside it](docs/preview.svg)

DeepSeek Harness (DSH) models sometimes answer in English. This plugin turns any selection — a reply, a stack trace, a log line, a settings label — into a small card with a Chinese translation, without leaving the page or switching tabs.

## Why it is worth installing

- **Small.** Two JavaScript files, about 790 lines and 30 KB of code, with no runtime dependencies and no build step — the whole repository is 54 KB.
- **Fast.** Select text, click once, or press `Ctrl+Shift+Y`; the translation appears beside the selection — no modal, no page switch, no extra tab.
- **Free.** Reuses the translator that ships with DSH (Bing by default, Google optional): no key, no account, no model quota.
- **Clean.** Only the text you click leaves the machine: nothing cached, no session log, no model context.
- **Steady.** You can close it mid-request; failures give a clear message plus Retry; requests time out after 15 s; the popover follows the selection while the page scrolls.
- **Device-agnostic.** Plain JavaScript: Windows, macOS and Linux behave the same on x64 or ARM64, and a HarmonyOS PC, tablet or phone can select text through its browser.

## Install

```sh
git clone https://github.com/acsxzz/dsh-selection-translate.git
```

In DSH open **Plugins → Add plugin** and pick the cloned folder. The bundle enables itself; if the window was already open, reload the page once.

Installation links the folder, so keep it where it is — moving or deleting the clone breaks the plugin at the next start.

## Platforms and devices

The plugin does not pick a platform; what changes is **how you run DSH**. Pick one row:

| Your device | How to run DSH | How to install the plugin |
|---|---|---|
| Windows x64 / ARM64 | Install DSH Desktop and open it | **Plugins → Add plugin**, pick this folder |
| macOS (Intel / Apple Silicon) | Use the Desktop build if there is one; otherwise the CLI route below | Same, nothing to compile |
| Linux (x64 / ARM64) | Install Node ≥ 24.9, `npm i -g @deepseek-ai/dsh`, run `dsh web`; it prints the URL | Install from that printed UI |
| HarmonyOS PC / tablet / phone / other devices | Do not install DSH there: run `dsh web` on a computer in the same network, then open the printed URL in the device's browser | The plugin travels with the page: install once, use everywhere |

Notes:

- `dsh web` is DSH's own Web mode. The printed URL is the full UI — the same Web UI as Desktop; it may carry an access token, so open the complete URL.
- The plugin has two halves: the pill and the card run in the browser of the device you are using, while the translation leaves from **the machine running DSH**. A tablet or a HarmonyOS PC only displays and interacts, so performance there does not matter.
- On touch devices (phones, tablets) select text with a long press; the pill appears once the selection settles. On a keyboard, `Ctrl+Shift+Y` (`⌘+Shift+Y`) works too.
- No native modules: on ARM64 there is **nothing to compile**, so "unsupported architecture" does not apply.
- The Web server listens on `127.0.0.1` by default (this machine only). To use it from another device, point `webserver`'s `host` at the machine's LAN address in your profile, then open the printed URL. DSH documents that binding a non-loopback address exposes routes that carry no authentication of their own, so do this only on a trusted network:

```yaml
- id: webserver
  name: '@deepseek-ai/dsh-host-webserver'
  config:
    host: 192.168.1.20
```

- The route accepts same-origin requests only, so no other website can call your translation. Loopback, LAN, reverse proxies and the Desktop `dsh-app:` page all work; cross-site calls get 403.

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

Built and verified against DeepSeek Harness `0.2.2-rc.5` (Desktop, Windows), and confirmed compatible with `0.4.0` (`0.4.0-rc.1`): the bundle mounts and select-to-translate works as before. `package.json` declares `engines.dsh: >=0.2.2-rc.5`. DSH's client slot and host service APIs are internals and can change between releases; if a newer DSH breaks the plugin, open an issue.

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
