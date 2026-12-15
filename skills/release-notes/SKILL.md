---
name: release-notes
description: >-
  Draft or review GitHub Release notes from tags, diffs, PRs or an existing draft.
  起草或审阅面向使用者的 GitHub 发布说明、版本更新说明。
metadata:
  version: "1.5.8"
  author: rockbenben
  dated: "2026-12-03"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/release-notes
---

# GitHub Release 发布说明

默认交付可粘贴的 Markdown。润色保留事实、署名与语气。仅明确要求更新远端时按项目流程写入，回读目标 tag。

## 取证

优先用户指定区间，否则沿同产品、同发布线找到上一正式版。用 `git log <base>..<target> --oneline` 定位，再用 `git diff <base> <target>` 核对行为与 PR 归属。未打 tag 的草稿在正文外注明提交。首次发布写用途、支持平台和上手要求。

## 写作与交付

先写兼容门槛、破坏性变化和迁移动作。新增功能交代入口与默认值，修复写触发条件和原症状。合并重复项，省略无用户影响的内部调整。

按指定语言、版式或项目惯例撰写。双语未指定顺序时英文在前，整段分隔，版本、平台、迁移和署名一致。依据实际产物说明选包、升级与校验，按需附 Full Changelog。未确认事项单列在正文外。

[示例](https://github.com/rockbenben/repo-radar/releases/tag/v1.5.2) 先提醒 macOS 最低版本和模板迁移，再解释默认关闭的自动拉取和支持更新的平台。
