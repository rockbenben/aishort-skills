# aishort-skills

> Turn what you have into something you can ship — each one a self-contained agent skill.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

A small collection of skills for AI coding assistants — works with [Claude Code](https://claude.com/claude-code), [Cursor](https://cursor.com), [OpenClaw](https://clawhub.ai), and any agent that reads the `SKILL.md` format. Each skill is one directory under [`skills/`](skills/).

[中文](README.zh.md)

## Install

Use `npx skills add rockbenben/aishort-skills`, or copy one complete directory from `skills/` into your agent’s skill folder. For published packages use e.g. `clawhub install md-web`.

## Skills

| Skill | Use for |
| --- | --- |
| [md-web](skills/md-web/) | Markdown → shareable web page · [English](skills/md-web/README.md) · [中文](skills/md-web/README.zh.md) |
| [deepl-translate-node](skills/deepl-translate-node/) | DeepL translation and terminology checks |
| [html-shot](skills/html-shot/) | a design in, the image assets out · [English](skills/html-shot/README.md) · [中文](skills/html-shot/README.zh.md) |
| [desktop-app-style](skills/desktop-app-style/SKILL.md) | desktop UI for Electron, Tauri, and WPF |
| [wpf-desktop](skills/wpf-desktop/) | WPF desktop apps on .NET |
| [nextjs-to-tauri](skills/nextjs-to-tauri/) | Next.js 16 → Tauri 2 desktop app |
| [nextjs-to-electron](skills/nextjs-to-electron/) | Next.js → Electron desktop app |
| [desktop-app-standard](skills/desktop-app-standard/) | build or upgrade a Tauri/Electron app to our house style, and audit .NET runtime/SDK |
| [local-ai-app](skills/local-ai-app/) | Build and verify local AI apps, model inference and portable Windows bundles |
| [ship-check](skills/ship-check/) | pre-release code, UX, and product checkup |
| [release-notes](skills/release-notes/) | GitHub release notes |

## Maintenance

Put triggers and scope in SKILL.md, specialist decisions in linked references and reproducible failures in tests. Keep assets outside the bundle. Bump the patch version for published changes. See [routing](docs/skill-routing.md) and [validation](docs/skill-rule-coverage.md).
