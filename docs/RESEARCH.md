# 调研笔记（2026-12-26）

目标：做一个属于 gree 自己的桌面 Agent，多模型 API、实用 harness、Grokbot 式分组管理、
Apple/Google 审美 UI、公开仓库 + Windows/macOS 安装包。

## 热门开源项目（GitHub，2026 年 12 月数据量级）

| 项目 | 形态 | 许可证 | 借鉴点 | 处理 |
|---|---|---|---|---|
| Open WebUI (~16万★) | 自托管 Web | BSD-3 + 品牌条款 | 本地优先、Ollama+OpenAI 兼容双栖 | 只看思路，不抄 |
| LobeHub/LobeChat (~8.6万★) | Web Agent 工作区 | 社区许可（Apache+条件） | Agent 分组、市场、工作区组织 | 只看思路，不抄 |
| AnythingLLM (~6.9万★) | 桌面/Docker | MIT | 文档聊天、本地引擎、39 家供应商 | 模式参考 |
| Cherry Studio (~5.4万★) | 桌面客户端 | AGPL-3.0 | 多模型、助手预设、MCP | 只看思路，AGPL 不复制 |
| LibreChat (~4.8万★) | Web | MIT | 多供应商统一抽象 | 模式参考 |
| Jan (~4.6万★) | 桌面离线 | Apache-2.0 | 100% 本地、OpenAI 兼容本地服务 | 模式参考 |
| Qwen Code (~3.1万★) | 终端/桌面编码 Agent | — | MCP、子 Agent、多模型 | 方向参考 |

结论：热门项目要么 copyleft/附加条款（Cherry AGPL、LobeHub 社区许可、Open WebUI 品牌条款），
要么体量巨大。LilGree Agent 因此**全部原创代码、MIT 发布**，只借鉴产品组织方式。

## 设计方案

- **分组管理（Grokbot 式）**：分组 → Agent → 对话三级；Agent 是可配置实体
  （人设/模型/温度/工具开关），对话归属 Agent。
- **UI 审美**：Apple HIG 的清爽留白 + 毛玻璃侧边栏；Google Material 的层级阴影、
  圆角卡片、FAB 式主按钮。原创 CSS，无 Logo/素材复制。
- **Harness**：中立消息格式 + 供应商适配层（OpenAI 兼容/Anthropic/Gemini/Ollama/Mock），
  工具循环带上限、停止、用量回显、写文件人工批准——这是「实用」与「演示」的区别。
- **打包**：Electron + electron-builder；GitHub Actions 矩阵（windows/macos）在 `v*` 标签时
  构建 NSIS .exe 与 DMG（arm64+x64）并挂 Release。未签名，README 明示 SmartScreen/Gatekeeper 处理。
