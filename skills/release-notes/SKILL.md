---
name: release-notes
description: >-
  Draft or review GitHub Release notes from tags, diffs, PRs or an existing draft.
  起草或审阅面向使用者的 GitHub 发布说明、版本更新说明。
metadata:
  version: "1.5.19"
  author: rockbenben
  dated: "2026-12-20"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/release-notes
    files:
      - check-locales.mjs
      - check-release.mjs
      - tests/release-notes.test.mjs
---

# GitHub Release 发布说明

默认在对话交付 Markdown。明确要求更新 Release 时直接写正文并回读目标 tag。仅在要求留档或指定流程依赖时提交仓库文件。

首次说明用途、平台和上手要求。后续按指定区间或同产品同维护线的上一正式版，对照提交和实际 diff，排除撤销、未合入和纯内部变化。先写兼容门槛与迁移动作，再按用户影响说明入口和限制。依据实际产物写选包及升级方法。未核实信息留在正文外。

沿用指定语言、语气和署名。Release 正文默认从首个内容小节开始，避免重复页首标题。未指定顺序时多语英文在前。核实贡献、账号和译文语义。

## 草稿检查

从项目根按需选择命令。首次发布省略 --base。单语跳过语言对照。

```bash
node "{SKILL_DIR}/check-locales.mjs" original.md translation.md
node "{SKILL_DIR}/check-locales.mjs" --sections release.md
node "{SKILL_DIR}/check-release.mjs" --base v1.4.0 --target v1.5.0 --assets dist release.md
```
