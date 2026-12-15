# aishort-skills

> Turn what you have into something you can ship — each one a self-contained agent skill.

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

A small collection of skills for AI coding assistants — works with [Claude Code](https://claude.com/claude-code), [Cursor](https://cursor.com), [OpenClaw](https://clawhub.ai), and any agent that reads the `SKILL.md` format. Each skill is one directory under [`skills/`](skills/).

[中文](README.zh.md)

## Install

```bash
# ClawHub / OpenClaw — install a single skill by name
clawhub install md-web
clawhub install deepl-translate-node
clawhub install html-shot
clawhub install wpf-desktop
clawhub install nextjs-to-tauri
clawhub install nextjs-to-electron
clawhub install desktop-app-standard
clawhub install ship-check

# skills.sh — add the whole repo (Claude Code, Cursor, and more)
npx skills add rockbenben/aishort-skills
```

Or clone this repo and copy (or symlink) a skill directory into your agent's skills folder — `~/.claude/skills/` for Claude Code, `~/.agents/skills/` for the cross-runtime convention Codex and Gemini CLI also read, or wherever your agent keeps them.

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
| [ship-check](skills/ship-check/) | pre-release code, UX, and product checkup |
| [release-notes](skills/release-notes/) | GitHub release notes |

## Repository layout

Each skills/ directory contains its own entry point and resources. Promotional artwork stays in assets/. Run `npm ci`, `npm test` and `npm run validate` from the root. Tests install isolated ClawHub bundles. CI includes browser and Windows checks. PRs validate only. Pushes to main publish changed skills. See [routing cases](docs/skill-routing.md) and [publication troubleshooting](docs/clawhub.md).

## Experience feedback and maintenance

Store skill versions as quoted strings in `metadata.version`. The publish tooling also reads legacy top-level `version` fields when comparing historical releases. Bump the patch version when changing a published skill and keep its package manifests in sync.

Use feedback to improve the skill. Compare it with the existing content, identify any reusable gap, and directly update the relevant guidance, script, template or test. Remove ineffective or duplicated content when appropriate. If no useful change is needed, leave the skill as is; a separate experience record is unnecessary.

- Update the existing resource first. Keep guidance for the same decision in one place, and avoid turning a single project's approach into a universal requirement.
- Verify the affected behavior. For script or template defects, prefer a regression test that reproduces the problem. Keep verification proportional to the change.
- Keep general routing and essential guidance in `SKILL.md`, with longer specialized details in references loaded as needed.
- Keep project history, test totals, timings and version snapshots in the source project. Briefly retain only environment limits or unverified behavior that affect future use; creating or updating `VALIDATION.md` after every task is not required.
