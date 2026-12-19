---
name: release-notes
description: >-
  Draft or review GitHub Release notes from tags, diffs, PRs or an existing draft.
  起草或审阅面向使用者的 GitHub 发布说明、版本更新说明。
metadata:
  version: "1.5.14"
  author: rockbenben
  dated: "2026-12-03"
  openclaw:
    homepage: https://github.com/rockbenben/aishort-skills/tree/main/skills/release-notes
    files:
      - check-locales.mjs
      - check-release.mjs
      - tests/release-notes.test.mjs
---

# GitHub Release 发布说明

默认交付 Markdown。润色保留事实、语气与署名，新增致谢核实账号及贡献。明确要求远端更新时才写入并回读目标 tag。

1. 首次发布说明用途、平台和上手要求。后续发布按指定区间或以同产品、同维护线的上一正式版为基线，用 `git log <base>..<target> --oneline` 定位，以 `git diff <base> <target>` 核对 PR 和共享依赖，剔除撤销及未合入项。
2. 先写兼容门槛、破坏性变化与迁移动作，再写功能入口、默认值和修复触发条件。合并重复项，省略无用户影响的内部变更。
3. 遵循指定语言和版式。多语含英文且未指定顺序时英文在前，逐版核对版本、平台、迁移和署名。按实际产物说明选包、升级与校验。未打 tag 的提交、待公开链接及未核实的签名或平台支持单列在正文外。

## 核对本地草稿

在目标项目按草稿形式选择多文件或单篇多语检查，单语稿跳过语言对照。有本地 tag 再做发布检查。将 `{SKILL_DIR}` 换为技能安装目录。

```bash
node "{SKILL_DIR}/check-locales.mjs" original.md translation.md
node "{SKILL_DIR}/check-locales.mjs" --sections release.md
node "{SKILL_DIR}/check-release.mjs" --base v1.4.0 --target v1.5.0 --assets dist release.md
```

多文件检查对照三段版本号和 @账号集合。单篇检查对照同一个父标题下的同级语言章节，例如 `## English` 和 `## 中文`。跳过围栏代码后，每个可比章节须有正文。

`check-release.mjs` 验证 tag、基线祖先关系和草稿中的目标版本号。检查输出包含该区间提交和变化文件。首次发布省略 `--base`，命令读取目标 tag 的历史和文件树。提供 `--assets` 时读取目录中的顶层常规文件，报告文件名、字节数和 SHA-256。草稿和源码目录都可用相对路径。

脚本只核对本地数据。上述选版、用户影响和各语言的语义一致性仍需人工判断。逐项对照产物清单核实平台、包名、签名、下载链接与校验步骤。

用 `node --test "{SKILL_DIR}/tests/release-notes.test.mjs"` 运行随包回归。
