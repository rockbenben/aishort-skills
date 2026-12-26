# aishort-skills

> 把手边的东西变成能交付的东西 —— 每个技能都是一个自成一体的 Agent Skill。

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

一组给 AI 编程助手用的技能 —— 适用于 [Claude Code](https://claude.com/claude-code)、[Cursor](https://cursor.com)、[OpenClaw](https://clawhub.ai)，以及任何读 `SKILL.md` 的代理。每个技能就是 [`skills/`](skills/) 下的一个目录。

[English](README.md)

## 安装

运行 `npx skills add rockbenben/aishort-skills`，或把 `skills/` 下的单个完整目录复制到代理的技能目录。已发布的包也可单独安装，例如 `clawhub install md-web`。

## 技能

| 技能 | 用途 |
| --- | --- |
| [md-web](skills/md-web/) | Markdown → 可分享的网页 · [English](skills/md-web/README.md) · [中文](skills/md-web/README.zh.md) |
| [deepl-translate-node](skills/deepl-translate-node/) | DeepL 翻译与术语核对 |
| [html-shot](skills/html-shot/) | 设计进去，图片资产出来 · [English](skills/html-shot/README.md) · [中文](skills/html-shot/README.zh.md) |
| [desktop-app-style](skills/desktop-app-style/SKILL.md) | Electron、Tauri 与 WPF 桌面界面样式 |
| [wpf-desktop](skills/wpf-desktop/) | .NET 上的 WPF 桌面应用 |
| [nextjs-to-tauri](skills/nextjs-to-tauri/) | Next.js 16 → Tauri 2 桌面应用 |
| [nextjs-to-electron](skills/nextjs-to-electron/) | Next.js → Electron 桌面应用 |
| [desktop-app-standard](skills/desktop-app-standard/) | 按 house style 建与升 Tauri/Electron 桌面应用，并审计 .NET 运行时/SDK |
| [local-ai-app](skills/local-ai-app/) | 本地 AI 应用开发、模型推理与 Windows 整合包验收 |
| [ship-check](skills/ship-check/) | 发版前代码、体验与产品体检 |
| [release-notes](skills/release-notes/) | 撰写 GitHub 发布说明 |

## 维护

触发和范围留在 SKILL.md，专项判断放在按需加载的参考文档，可复现故障写成测试。宣传素材留在包外。已发布技能有改动时递增补丁版本。参见[路由用例](docs/skill-routing.md)和[验证入口](docs/skill-rule-coverage.md)。
