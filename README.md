# LilGree Agent — Electron 桌面版（Muse 版）🤖

> **这是 Muse 版**：Electron 桌面应用，独立仓库 `lilgree-agent-electron`。
> 另一个「本机网页版」（local/，浏览器打开 127.0.0.1:4317）在旧仓库 `lilgree--agent`，与本仓库无关，数据互不相通，别下混了。

**你的专属桌面 AI Agent** — 多模型 API、分组管理多 Agent、真实工具调用 harness，Windows / macOS 双平台，任何人都可以免费下载使用。

*Your own desktop AI agent (Electron edition) — multi-model APIs, grouped agents, a real tool-calling harness. Free for anyone to download (Windows & macOS). MIT licensed.*

## ⬇️ 下载安装 / Download

当前版本 **v0.3.0**，到 [Releases](https://github.com/lilgree548-cyber/lilgree-agent-electron/releases) 下载最新版：

| 系统 | 文件 | 怎么打开 |
| --- | --- | --- |
| Windows x64 | [`LilGree-Agent-0.3.0-Windows-x64.exe`](https://github.com/lilgree548-cyber/lilgree-agent-electron/releases/download/v0.3.0/LilGree-Agent-0.3.0-Windows-x64.exe) | 双击安装（未签名，SmartScreen 弹窗点「更多信息 → 仍要运行」） |
| macOS（Intel + Apple 芯片通用） | [`LilGree-Agent-0.3.0-macOS-universal.dmg`](https://github.com/lilgree548-cyber/lilgree-agent-electron/releases/download/v0.3.0/LilGree-Agent-0.3.0-macOS-universal.dmg) | 打开 DMG 拖入「应用程序」；未公证，首次打开去「系统设置 → 隐私与安全性」点「仍要打开」 |

打开桌面版，默认「🆓 免费助手（免Key直接用）」无需注册、无需 Key，下载就能聊真实模型（免费通道有限流，见下）。

## 🌐 网页版（免下载，打开网址直接用）

**https://lilgree548-cyber.github.io/lilgree-agent-electron/**

与桌面版同一套 UI 代码（`web/` 与 `docs/` 由 `scripts/build-web.js` 从 `src/renderer` 生成），使用效果一致：分组/Agent/对话、自定义设置、本地账号、文件上传、多模型切换。

- 默认免费通道免 Key 直接聊；也可填自己的 Gemini / Groq / OpenRouter / OpenAI / Claude 等 Key（BYOK），Key 只存你浏览器 `localStorage`、直连供应商，不经过任何 LilGree 服务器（没有后端）。
- 对话/设置/账号只存浏览器本地，换浏览器/清缓存会丢；文件工具（读写工作区）仅桌面版，网页版工具为计算器+时间。
- 受限网络下浏览器可能连不上免费通道域名，开启代理/VPN 后重试，或用桌面版。
- 启用方法（仓库所有者一次性）：仓库 **Settings → Pages → Build and deployment → Source 选「Deploy from a branch」，Branch 选 `main`、文件夹选 `/docs`，点 Save**；等 1–2 分钟后上面的网址即可打开。之后每次推送更新 `docs/` 自动生效，无需 Actions。

## ✨ 功能

- **多模型 API**：🆓 免 Key 免费通道（下载直接用）+ 本地 Ollama（长期不限量）+ 免费领 Key 的 Google Gemini / Groq / OpenRouter，加上 OpenAI、DeepSeek、xAI Grok、Moonshot Kimi、Anthropic Claude 与任意自定义 OpenAI 兼容端点。流式输出、模型自由切换。
- **Agent Harness**：完整的 模型 ⇄ 工具 循环（function calling），内置工具：计算器、当前时间、网页抓取、工作区文件列/读/写（**写文件必须经你在界面上批准**）。可设工具调用上限、有停止按钮、显示 token 用量、错误直接呈现。
- **分组管理（借鉴 Grokbot 的组织方式）**：左侧「分组 → Agent → 对话」三级结构。每个 Agent 独立人设（系统提示词）、头像、颜色、供应商/模型、温度、工具开关。对话可新建/重命名/删除/搜索/导出 Markdown，设置可导入导出（不含 Key）。
- **UI（v0.1.1 苹果化 + 主流 AI 布局）**：简约高级感——系统字体、毛玻璃侧边栏、大留白、细腻阴影与圆角、流畅过渡；布局参考主流 AI 应用：左侧分组/对话栏（「新建 Agent / 新建分组」双卡片入口）、居中对话列（最大宽 820px）、底部悬浮输入框（内含供应商/模型选择）、顶栏账号头像。新对话：点 Agent 行的 ＋ 或按 Ctrl/⌘+N。Markdown + 代码块一键复制、快捷键（Ctrl/⌘+K 搜索、Ctrl/⌘+N 新对话）。
- **自定义设置**：主题跟随系统/浅色/深色、强调色（8 个预设 + 自定义取色）、字号、侧边栏宽度、紧凑模式、气泡样式（圆润/极简/描边）、背景渐变（纯色/极光/晚霞/海洋/石墨），实时预览并保存在本机。
- **账号登录（可选）**：本地账号注册/登录/退出/切换，头像 Emoji 或首字母 + 颜色、显示名称可改；密码经 scrypt 加盐哈希只存本机、永不上传。访客模式默认可用、功能完整。GitHub / Google 第三方登录为「即将推出」占位（未接 OAuth，不会假装能登）。
- **文件上传（桌面 + 网页）**：输入框「＋」按钮 / 拖放 / 粘贴图片，最多 5 个附件，发送前可移除。图片（PNG/JPG/WebP/GIF，≤8MB，大图自动缩小）预览并以多模态发给支持看图的模型（Gemini / OpenAI / Claude / Ollama 视觉模型等）；文本/代码/Markdown/CSV/JSON（≤1MB）在本地提取文字随消息发送；PDF（≤10MB）本地提取文字（扫描版可能提取不到）。**免费通道是纯文本通道：文本文件可发，图片不会发送**（界面会提醒，看图请切 Gemini/OpenAI/Claude）。
- **本地优先**：对话与设置只存本机；API Key 用系统钥匙串加密（Electron `safeStorage`），永不上传、永不进仓库。

## 🆓 免费模型（下载直接用，不用花钱）

**默认就是免费的**：打开应用，第一个 Agent「🆓 免费助手（免Key直接用）」走 Pollinations 匿名免费通道，**无需注册、无需 Key、不用绑卡**，任何人下载下来就能直接聊。

诚实说明三条免费路线的区别（本应用不内置共享 Key——会被滥用封禁、也违反各家条款）：

| 路线 | 怎么用 | 限制 |
|---|---|---|
| **免费通道（默认）** ⭐ | 下载打开直接聊，模型 `openai-fast` | 匿名限流：同一时间 1 个请求、两次间隔至少约 45 秒、每天最多约 100 次、回复较短；排队时可能等较久；尽力而为服务、**无可用性保障**，哪天停了不奇怪；此通道不启用工具调用 |
| **Ollama 本地**（长期不限量） | [ollama.com](https://ollama.com) 装 Ollama → 终端 `ollama pull qwen2.5:1.5b` → 应用里选「Ollama 本地」（设置里有「🔍 检测本地 Ollama」按钮） | 完全免费、离线、不限量、数据不出本机；需下载模型，速度/智力取决于你的电脑 |
| **免费领 Key 升级** | 设置里点「免费领 Key」注册后粘贴保存 | 见下表，模型更强、限流更宽松 |

| 免费 Key 方案 | 特点 | 领 Key | 额度/注意 |
|---|---|---|---|
| **Google Gemini** ⭐推荐 | 免费档最强，`gemini-2.5-flash` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | Flash 模型每日免费额度；⚠️ 免费档数据会被 Google 用于改进产品，敏感内容慎用 |
| **Groq** | 速度最快，`openai/gpt-oss-120b` | [console.groq.com/keys](https://console.groq.com/keys) | 免费档有每分钟/每日请求上限，超限稍等即可 |
| **OpenRouter** | 免费模型最多，`openrouter/free` 路由 | [openrouter.ai/keys](https://openrouter.ai/keys) | 只用带 `:free` 的模型才不花钱，约 20 次/分钟、50 次/天；免费名单会轮换 |
| **LLM7.io** | 免 Key 备用通道（主通道限流自动切换） | [dash.llm7.io](https://dash.llm7.io) | 匿名额度按 IP 共享可能已满，免费 token 提额；第三方中转慎发敏感内容 |
| **SambaNova** | `gpt-oss-120b` | [cloud.sambanova.ai/apis](https://cloud.sambanova.ai/apis) | 免费约 20 次/天/模型、200K tokens/天 |
| **智谱 GLM** | `glm-4.7-flash` 输入输出免费 | [open.bigmodel.cn](https://open.bigmodel.cn/usercenter/apikeys) | 200K 上下文，免费档并发受限 |
| **硅基流动** | 部分小模型 0 元 | [cloud.siliconflow.cn](https://cloud.siliconflow.cn/account/ak) | 以官网价目页为准 |
| **阿里云百炼** | 新人免费额度 | [bailian.console.aliyun.com](https://bailian.console.aliyun.com) | 多模型各约 100 万 tokens，需实名 |
| **Cloudflare Workers AI** | 每天 10,000 Neurons | [dash.cloudflare.com](https://dash.cloudflare.com) | Base URL 需填账户 ID |
| **Mistral** | Experiment 实验免费档 | [console.mistral.ai](https://console.mistral.ai/api-keys) | 限流较严，以官网条款为准 |

额度与模型名单以各官网为准、会变动；模型 ID 都能在应用顶部模型框里改。

## 🔑 配置真实模型

打开左下角「设置」，填入任意一家的 Key 保存，再在顶部切换供应商和模型即可：

| 供应商 | 申请地址 | 默认 Base URL |
|---|---|---|
| OpenAI | platform.openai.com | `https://api.openai.com/v1` |
| DeepSeek | platform.deepseek.com | `https://api.deepseek.com/v1` |
| xAI Grok | console.x.ai | `https://api.x.ai/v1` |
| Moonshot Kimi | platform.moonshot.cn | `https://api.moonshot.cn/v1` |
| Anthropic Claude | console.anthropic.com | `https://api.anthropic.com` |
| Google Gemini 🆓 | aistudio.google.com/apikey | `https://generativelanguage.googleapis.com/v1beta` |
| Groq 🆓 | console.groq.com/keys | `https://api.groq.com/openai/v1` |
| OpenRouter 🆓 | openrouter.ai/keys | `https://openrouter.ai/api/v1` |
| 免费通道（免 Key 🆓） | 无需注册 | `https://text.pollinations.ai` |
| Ollama（本地 🆓） | ollama.com | `http://localhost:11434` |

## 🏗️ 架构

```mermaid
flowchart LR
  UI[Renderer UI<br/>分组/Agent/对话] -- IPC --> Main[Electron 主进程]
  Main --> Harness[Agent Harness<br/>工具循环 · 上限 · 停止]
  Harness --> P1[OpenAI 兼容<br/>OpenAI/DeepSeek/Grok/Kimi/Groq/OpenRouter/自定义]
  Harness --> P2[Anthropic Claude]
  Harness --> P3[Google Gemini]
  Harness --> P4[Ollama 本地]
  Harness --> P5[免费通道 Pollinations 免Key / 演示 Mock]
  Harness --> Tools[工具: 计算器/时间/网页/文件<br/>写文件需用户批准]
  Main --> Store[(本地 data.json<br/>Key 钥匙串加密)]
```

选 Electron 的原因：一套代码 + GitHub Actions 即可同时产出 Windows NSIS 与 macOS DMG 安装包，跨平台一致性最好；代价是包体积较大（约 80–100 MB）。

## 🛠️ 本地开发

```bash
npm ci
npm test          # harness / 工具 / 供应商单元测试
npm run check     # 语法检查
npm start         # 启动桌面应用
npm run dist:win  # 打 Windows 安装包（需在 Windows 上）
npm run dist:mac  # 打 macOS 安装包（需在 macOS 上）
```

推送 `v*` 标签会触发 GitHub Actions 在 Windows + macOS 上自动构建并把安装包挂到 Release。

## 🔒 安全说明

- API Key 仅存本机并经系统钥匙串加密；无钥匙串的环境会明确提示降级存储。
- 文件工具被限制在应用工作区目录内，路径穿越会被拒绝；写入前必须经用户批准。
- 渲染进程开启 contextIsolation + sandbox，无 Node 权限。
- 请勿把自己的 Key 分享给任何人；本项目不会收集任何数据。

## 🙏 调研与致谢 / Research credits

设计思路参考了这些优秀开源项目（**未复制其代码或素材**，本仓库为原创实现，MIT 发布）：

- [Cherry Studio](https://github.com/CherryHQ/cherry-studio)（AGPL-3.0）— 多模型桌面客户端的组织方式
- [LobeHub / LobeChat](https://github.com/lobehub/lobehub)（社区许可）— Agent 工作区与分组管理
- [Open WebUI](https://github.com/open-webui/open-webui)（品牌条款许可）— 本地优先的聊天体验
- [AnythingLLM](https://github.com/Mintplex-Labs/anything-llm)（MIT）、[Jan](https://github.com/janhq/jan)（Apache-2.0）、[LibreChat](https://github.com/LibreChat-AI/LibreChat)（MIT）— 本地/自托管与多供应商模式
- Apple Human Interface Guidelines 与 Google Material Design — 视觉层级、毛玻璃、圆角与阴影的审美参考（未使用其 Logo 或素材）

详见 [docs/RESEARCH.md](docs/RESEARCH.md)。

## 📄 License

[MIT](LICENSE) © 2026 gree
