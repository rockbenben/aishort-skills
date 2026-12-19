---
name: release-notes
description: >-
  Draft or review GitHub Release notes from tags, diffs, PRs or an existing draft.
  起草或审阅面向使用者的 GitHub 发布说明、版本更新说明。
metadata:
  version: "1.5.15"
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

在项目根运行，`{SKILL_DIR}` 换为安装目录。使用非空 UTF-8 草稿。按需要选命令，单语稿跳过语言对照。

```bash
node "{SKILL_DIR}/check-locales.mjs" original.md translation.md
node "{SKILL_DIR}/check-locales.mjs" --sections release.md
node "{SKILL_DIR}/check-release.mjs" --base v1.4.0 --target v1.5.0 --assets dist release.md
```

- 多文件按全文比较三段版本号（含预发布和构建后缀）与 @账号集合。单篇多语用 `--sections`，必须识别同一父标题下至少两个同级语言标题（如 `## English` 和 `## 中文`），排除围栏代码后各节须有正文。
- 有本地 tag 时用 `check-release.mjs`。传入多份草稿已含文件对照，也会核对已识别的语言组，但不保证识别出分组。只有从 tag 解析出版本时才检查各稿是否包含它。
- `--base` 须为目标的不同祖先提交，输出区间提交与变更路径。首次发布省略它，读取目标历史和文件树。`--assets` 列出顶层常规文件的名称、字节数和 SHA-256。人工核实用户影响、译文含义、包名、签名与下载链接。

用 `node --test "{SKILL_DIR}/tests/release-notes.test.mjs"` 运行随包回归。
