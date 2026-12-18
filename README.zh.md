# aishort-skills

> 把手边的东西变成能交付的东西 —— 每个技能都是一个自成一体的 Agent Skill。

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

一组给 AI 编程助手用的技能 —— 适用于 [Claude Code](https://claude.com/claude-code)、[Cursor](https://cursor.com)、[OpenClaw](https://clawhub.ai)，以及任何读 `SKILL.md` 的代理。每个技能就是 [`skills/`](skills/) 下的一个目录。

[English](README.md)

## 安装

```bash
# ClawHub / OpenClaw —— 按名字装单个技能
clawhub install md-web
clawhub install deepl-translate-node
clawhub install html-shot
clawhub install wpf-desktop
clawhub install nextjs-to-tauri
clawhub install nextjs-to-electron
clawhub install desktop-app-standard
clawhub install ship-check

# skills.sh —— 装整个仓库（Claude Code、Cursor 等）
npx skills add rockbenben/aishort-skills
```

也可以直接克隆本仓库，复制（或链接）某个技能目录放进你的代理读技能的目录 —— Claude Code 用 `~/.claude/skills/`，Codex 和 Gemini CLI 这类跨运行时约定用 `~/.agents/skills/`，或者你的代理自己约定的地方。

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
| [ship-check](skills/ship-check/) | 发版前代码、体验与产品体检 |
| [release-notes](skills/release-notes/) | 撰写 GitHub 发布说明 |

## 仓库结构

单个技能的入口、脚本、参考和模板都在对应 skills/ 目录，宣传图片放在 assets/。在根目录运行 `npm ci`、`npm test`、`npm run validate`。安装测试使用 ClawHub 发布包，CI 额外跑浏览器和 Windows 回归。PR 只验证，推送 main 后按变动技能发布。CI 直接检查常见发布稿、体检报告和 PR 正文。查看[自动取数与缺失输入](docs/skill-rule-coverage.md#自动取数与缺失输入)。维护时核对[路由用例](docs/skill-routing.md)和[规则覆盖清单](docs/skill-rule-coverage.md)。

上传失败时比对 CLI、包内字节和协议。审核变化时记录版本、摘要及 scan 与 verify 的时间，扫描通过仍可能存在解析缺口。

## 经验回传与维护

已发布技能有改动时，递增 `metadata.version` 字符串的补丁版本。用 `npm run validate` 核对包版本、打包资源和文档链接。

将可复用的反馈补到原有决策位置。入口与路由留在 `SKILL.md`，专项参考按需加载。用回归测试复现缺陷。项目经过和测试统计留在源项目，只保留影响后续使用的限制。
