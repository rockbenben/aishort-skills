---
name: release-notes
description: >-
  Draft or review GitHub Release notes from tags, diffs, PRs or an existing draft.
  起草或审阅面向使用者的 GitHub 发布说明、版本更新说明。
metadata:
  version: "1.5.11"
  author: rockbenben
  dated: "2026-12-03"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/release-notes
    files:
      - check-locales.mjs
---

# GitHub Release 发布说明

默认交付 Markdown。润色保留事实、语气与署名，新增致谢核实账号及贡献。明确要求远端更新时才写入并回读目标 tag。

1. 按指定区间或同产品、同维护线上一正式版，用 `git log <base>..<target> --oneline` 定位，以 `git diff <base> <target>` 核对 PR 和共享依赖，剔除撤销及未合入项。首次发布说明用途、平台和上手要求。
2. 先写兼容门槛、破坏性变化与迁移动作，再写功能入口、默认值和修复触发条件。合并重复项，省略无用户影响的内部变更。
3. 遵循指定语言和版式。多语含英文且未指定顺序时英文在前，逐版核对版本、平台、迁移和署名。按实际产物说明选包、升级与校验。未打 tag 的提交、待公开链接及未核实的签名或平台支持单列在正文外。

可选的 Node.js 检查。多语稿分文件时运行 `node "{SKILL_DIR}/check-locales.mjs" original.md translation.md`，对照三段版本号和 @账号集合。代码示例、包名和有意保留的差异需复核。
