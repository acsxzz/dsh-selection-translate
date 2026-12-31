# dsh-selection-translate

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![DSH](https://img.shields.io/badge/DSH-0.2.x%2B0.4.0-2F6FBA)](https://github.com/deepseek-ai/deepseek-harness)

[English →](README.en.md)

**DSH 的划词翻译功能**

**在 DeepSeek Harness 里选中任意文字，点「翻译」，中文译文就显示在选区旁边。**

插件是纯 JavaScript：零依赖、没有原生模块、没有平台判断，所以**不挑系统和芯片**——Windows、macOS、Linux 的 x64 / ARM64 行为一致，鸿蒙电脑、平板、手机只要能打开 DSH 的 Web 界面也能用。我只在 Windows 版 DSH Desktop 上验证过，其它平台欢迎开 issue 反馈。

目前主要按「英 → 中」用。设备上没有 Desktop 安装包、或者想换台设备用，见 [平台与设备](#平台与设备)。实在跑不通，把下面这段提示词丢给 AI，让它按你的环境改：
DEEPSEEK HARNESS的回复经常会冒出一些我看不懂的英文，我需要一个划词翻译功能，并且每次开启DSH时都能自动开启这个功能。

![选中一段文字，出现「翻译」按钮，旁边弹出译文卡片](docs/preview.svg)

DeepSeek Harness（DSH）的回复里常夹着英文。这个插件把任何选区——一条回复、一段报错、一行日志、一个设置项——变成一张带中文译文的小卡片，不用离开页面，也不用切到别的翻译网站。

## 为什么值得装

- **小。** 两个 JS 文件、约 790 行、30 KB 代码，零运行时依赖、零构建步骤——整个仓库才 54 KB。
- **快。** 选中文字点一下，或者直接按 `Ctrl+Shift+Y`；译文就出现在选区旁边，不弹窗、不跳页、不用切标签。
- **省。** 复用 DSH 自带的翻译服务（默认 Bing，可换 Google），免密钥、免账号、不消耗模型额度。
- **干净。** 只有你点的那段文字会发出去；不缓存、不写会话日志、不占模型上下文。
- **稳。** 加载中也能关；失败给明确提示和重试；15 秒自动超时；页面滚动时浮层跟着选区走。
- **不挑设备。** 纯 JavaScript，Win / macOS / Linux、x64 / ARM64 行为一致；鸿蒙电脑、平板、手机用浏览器打开 DSH 也能划词。

## 安装

```sh
git clone https://github.com/acsxzz/dsh-selection-translate.git
```

在 DSH 里打开 **Plugins → Add plugin**，选中克隆下来的目录。bundle 会自己启用；如果窗口本来就开着，刷新一次页面即可。

安装方式是「链接目录」，所以别挪走、别删掉这个克隆目录，否则下次启动时插件会失效。

## 平台与设备

插件本身不挑平台，差别只在**你怎么把 DSH 跑起来**。选一行：

| 你的设备 | 怎么跑 DSH | 插件怎么装 |
|---|---|---|
| Windows x64 / ARM64 | 装 DSH Desktop，打开即用 | **Plugins → Add plugin**，选本仓库目录 |
| macOS（Intel / Apple Silicon） | 有 Desktop 安装包就用它；没有就用下面的命令行方式 | 同上，不需要编译 |
| Linux（x64 / ARM64） | 装 Node ≥ 24.9，`npm i -g @deepseek-ai/dsh`，运行 `dsh web`，终端会打印访问地址 | 在打印出来的界面里装 |
| 鸿蒙电脑 / 平板 / 手机 / 其它设备 | 不用在这台设备上装 DSH：在同一网络的电脑上跑 `dsh web`，用这台设备的浏览器打开那个地址 | 插件跟着页面走，装一次，所有设备都能用 |

要点：

- `dsh web` 是 DSH 自带的 Web 模式，打印出来的地址就是完整界面，和 Desktop 里是同一个 Web UI；地址里可能带访问令牌，直接用完整地址打开。
- 插件分两半：按钮和卡片在你当前设备的浏览器里跑，译文由**跑 DSH 的那台机器**发出去。所以平板、鸿蒙电脑、手机只负责显示和交互，跟性能无关。
- 触摸设备（手机、平板）用长按选择文字，按钮会在选区稳定后出现；桌面端还可以用 `Ctrl+Shift+Y`。
- 没有原生模块，ARM64 上**不需要编译任何东西**，不存在「架构不支持」。
- Web 服务默认只监听 `127.0.0.1`（只有本机能访问）。要让别的设备用，把 profile 里 `webserver` 的 `host` 改成这台机器的局域网 IP，再用打印的地址访问。官方文档提醒：绑定非回环地址后，未鉴权的路由会暴露，**只在可信网络里这么做**：

```yaml
- id: webserver
  name: '@deepseek-ai/dsh-host-webserver'
  config:
    host: 192.168.1.20
```

- 这条路由只接受与页面同源的请求（防止别的网站调用你的翻译）。本机、局域网、反向代理、Desktop 的 `dsh-app:` 页面都支持，跨站一律 403。

## 怎么用

| 你做什么 | 会发生什么 |
|---|---|
| 拖选一段文字 | 选区下方出现 **翻译** 按钮 |
| 点它 | 卡片显示中文译文 |
| `Ctrl+Shift+Y`（macOS `⌘+Shift+Y`） | 不点按钮，直接翻译当前选区 |
| `Esc`、`×`、点别处 | 关闭卡片 |
| **复制** | 把译文放进剪贴板 |

输入框和编辑器里的选区会被忽略——在那里选区代表"编辑"，不是"阅读"。本来就是中文的选区会在本地识别并跳过，不会发出去。

## 配置

改安装目录里的 `cordis.patch.yml`，然后在 **Plugins** 里把这个 bundle 关掉再打开，配置才生效。

| 字段 | 默认 | 说明 |
|---|---|---|
| `provider` | `bing` | `bing` 或 `google`，只支持匿名端点 |
| `targetLanguage` | `zh-CN` | BCP 47 标签；填 `en` 就是中译英 |
| `sourceLanguage` | `auto` | `auto`，或写死源语言如 `en` |
| `maxChars` | `1200` | 单次发送的字符数（翻译服务上限 4000） |

## 怎么实现的

两半，一条路由：

- `index.js`（宿主端）注册 `POST /selection-translate/translate`，把文字转给 DSH 的 `ctx.translator`，返回纯文本。
- `client.js`（浏览器端）注册进全局的 `shell.overlay` 槽：监听选区、渲染按钮和卡片、调用上面那条路由。

bundle 的 `cordis.patch.yml` 还会挂上 `@deepseek-ai/dsh-experimental-translator`，行 id 叫 `translator`。这和官方「推理翻译」bundle 用的是同一个 id，所以两个都启用也不会重复挂载同一个服务。

## 隐私

- 只有你点「翻译」或按快捷键时，选中的文字才会发出去。
- 它先到你本机的 DSH 服务，再由它转给 `edge.microsoft.com` / `bing.com` 或 `translate.googleapis.com`（取决于 `provider`）。
- 请求不带 Cookie、不带凭证、不跟随重定向，也不会自动换提供商。
- 什么都不持久化：不写会话记录、不做本地缓存、没有统计。
- 路由只接受同源请求。

## 兼容性

在 DeepSeek Harness `0.2.2-rc.5`（Desktop，Windows）上开发并验证，并已在 `0.4.0`（`0.4.0-rc.1`）上实测兼容：插件照常挂载、划词翻译可用。`package.json` 声明最低版本 `engines.dsh: >=0.2.2-rc.5`。DSH 的客户端槽和宿主服务接口属于内部接口，版本之间可能变化；新版本 DSH 上不能用的话，欢迎开 issue。

## 常见问题

| 现象 | 原因与处理 |
|---|---|
| 按钮显示成 `trigger` 这类键名 | 浏览器端 bundle 是旧的 —— 刷新一次页面 |
| 提示「翻译服务不可用」 | `translator` 行没挂上 —— 把 bundle 关掉再打开，再检查 **Plugins** 里的行 |
| 划词后没反应 | 选区在输入框/编辑器里，或者里面没有字母 |
| 卡片说「选中的内容已经是中文」 | 中译中在本地被跳过了，这是有意的 |
| 出现红色报错和「重试」 | 匿名端点不通、被限流，或超过 15 秒超时 |

## 开发

| 文件 | 作用 |
|---|---|
| `index.js` | 宿主端：路由 + 调 `ctx.translator` |
| `client.js` | 浏览器端：浮层 UI、选区处理、请求生命周期 |
| `cordis.patch.yml` | bundle 行与默认配置 |
| `locale/*.json` | **Plugins** 里显示的插件标题和说明 |

没有构建步骤：浏览器端就是一个 `window.__ModuleLoader__` 工厂，React 从页面模块表里拿，不打包、不编译。

## 许可证

[MIT](LICENSE)

---

如果它帮你少查了一次词典，点个 star 能让更多 DSH 用户找到它。
