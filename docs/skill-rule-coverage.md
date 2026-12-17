# Skill 规则覆盖清单

初审基线为 502cbea，复审基线为 19d9fa7。范围含 skills 下全部 10 个 Skill 的入口、说明、参考资料和随包模板。下表按规则归类，同一规则的中英文说明合并记录。未做盲测消融。保留了使用者需要的操作说明、授权边界和无法由仓库检查完全取代的判断。

## 运行和判定

在仓库根执行 `npm ci`、`npm run validate`、`npm test`。比较发布版本用 `npm run validate -- --changed-since <基线提交>`。新增回归可单跑 `node --test scripts/skill-rules.test.mjs`。下表路径以对应 Skill 为根，入口均为 SKILL.md。

[工作流](../.github/workflows/publish-clawhub.yml) 在相关路径的 PR 和各分支 push 执行。PR 与 main push 额外比较版本。普通分支只验证，main 推送和手动触发保留发布路径。共享工具变化会测试所有安装包。CI 失败阻断该工作流的发布，强制合并检查由仓库分支保护设置决定。

- **仓库检查**直接读取实际文件或运行随包程序。已有检查和新增检查均在本地通过。新增模板检查及交付物样例见[规则回归](../scripts/skill-rules.test.mjs)，发布分支、缺失资源等见[仓库回归](../scripts/review-regressions.test.mjs)。
- **交付物检查**由 [validate-skills](../scripts/validate-skills.mjs) 调用[目录检查器](../scripts/check-deliverables.mjs)。CI 对 assets 和 deliverables 的改动也会执行。下游仓库需要采用对应脚本或模板，历史安装不会自动更新。
- **人工或环境验收**没有可靠的仓库输入，或仅凭格式无法证明结论。未实测的外部服务、签名发布、设备和真实用户流程均不计为通过。

## 复审结果与执行入口

从实际调用链检查了十个 Skill。[复审记录](../deliverables/ship-check/code/19d9fa7.json)列出三条可复现的绕过路径。下表区分运行时拒绝、仓库检查和需要使用者接入的构建命令。正反例在临时目录或模拟桶执行，未向外发布。

| 来源 | 触发点 | 违规时的实际结果 |
| --- | --- | --- |
| md-web，Publish | [upload.js](../skills/md-web/upload.js) 与本地预检共用 checkedMarkdown | 无标题、相对路径或非 HTTPS 图片、已识别的数学和 Mermaid 块在首次桶请求前失败。通过后上传同一份去前言缓冲区，文件在查询期间变化也不会替换已验正文 |
| md-web，Configuration | 读取已有配置和迁移配置 | Unix 目录和文件收紧至 0700 和 0600。拒绝异常端口、含凭据的公共网址、错误存储桶名和空白区域。保留兼容的端口及公共 URL 前缀 |
| html-shot，Run and inspect | [atomicImage](../skills/html-shot/lib.mjs) 写临时文件后、提交前 | 超限时删除临时输出并保留旧图。默认识别 social-card、github-card 和点分语言后缀，支持 PNG、JPEG、WebP。其他文件名需要显式传 `--github-card` |
| nextjs-to-electron，electron-files.md | [构建命令](../skills/nextjs-to-electron/electron-files.md)在 Next 导出与打包之间调用 [check-export.cjs](../skills/nextjs-to-electron/templates/scripts/check-export.cjs) | 缺 _next 资源、默认启动页或图标头不符合方形 PNG ≥256 px 要求则中止。根页、语言目录和扁平语言页沿用实际解析器 |
| nextjs-to-electron，Migration | [模板工作流](../skills/nextjs-to-electron/templates/electron.yml) | 未跟踪图标、测试失败或零通过时停止。只有版本标签 push 才进入发布，手动选择标签也只生成构件 |
| nextjs-to-tauri，tauri-files.md | [build:tauri 命令](../skills/nextjs-to-tauri/tauri-files.md)在 Next 导出后调用 [check-export.cjs](../skills/nextjs-to-tauri/templates/src-tauri/check-export.cjs) | 拒绝缺少主窗口目录页、静态资源、CSP 或不完整的更新配置。允许同时关闭更新构件并删除更新插件配置 |
| nextjs-to-tauri，release-workflow.md | 草稿及复用构建先执行 [check-source.sh](../skills/nextjs-to-tauri/ci/check-source.sh) | 拒绝短 SHA、提交错配、未跟踪的配置和跟踪中的 src-tauri 私钥。发布构建在 checkout 前还要求完整 SHA 和数字草稿 ID |
| desktop-app-style、release-notes、ship-check | 仓库检查实际输入，下游使用相同命令 | 见交付物目录表。无测量值、文稿或走查记录时无法判定下游质量 |
| deepl-translate-node、desktop-app-standard、wpf-desktop | 复核已有 CLI、模板与回归入口 | 沿用下表检查。静态审计的候选发现、真实设备和使用授权仍需复核 |

## 交付物目录

`npm run validate` 按类别打印输入计数。零表示没有输入。仓库已有 3 张卡片、1 份本轮代码复审记录。对比度、多语文稿和待发布 Markdown 使用正反例验证了目录到检查器的完整链路，目前仓库中没有这些类别的实际交付物。

| 路径 | 自动检查内容 |
| --- | --- |
| `assets/**/social-card*.png` 等上述命名 | 实际文件字节数。改动 assets 时还会在隔离安装中运行 inspect 解码检查，单改图片不触发 Skill 发布 |
| `deliverables/contrast/*.json` | 非空测量数组，如 `[{"role":"text","foreground":"#222222","background":"#ffffff"}]`。按每对颜色检查 |
| `deliverables/release-notes/<版本>/*.md` | 每组至少两份独立 UTF-8 多语稿。按组比较版本与署名 |
| `deliverables/ship-check/<模式>/*.json` | code、ux、product 三种[记录格式](../skills/ship-check/references/report.md)，每轮一个文件 |
| `deliverables/md-web/*.md` | 对已提交、允许入库的文档执行离线预检。私密草稿留在仓库外，本地运行检查 |

deliverables 为专用目录，未知布局会报错。外部自由文本、未提交的文件和其他目录不受目录检查。以上检查不要求每次改动都提交一套交付物。

## 仓库检查

| Skill 与来源 | 硬性规则 | 执行机制与本次结果 |
| --- | --- | --- |
| 全部，入口与声明 | 名称、描述、版本、平台、可选环境变量、包体限制、包清单与锁文件一致 | 已有 [validate-skills](../scripts/validate-skills.mjs) 及隔离安装通过 |
| 全部，随包 Markdown | 链接、锚点和指令中的资源须在包内 | 已有链接检查通过。新增检查覆盖全部随包 Markdown 中的 `{SKILL_DIR}/` 和 `$SKILL_DIR/` 静态路径，缺失脚本被拒，补齐后通过。运行时安装的 node_modules 除外 |
| deepl-translate-node，Guardrails 与 Translate | 仅用官方 Free/Pro HTTPS 地址，不在诊断中暴露密钥，60 秒超时，保留输入空白 | translate.mjs 新增主机限制、禁止重定向及错误脱敏。模拟请求通过，伪主机、路径、错误回显、400/403/456 已测 |
| deepl-translate-node，Translate | 缺参数、空白输入、无效响应不得产生译文，术语表按字面替换 | 已有 review-regressions 通过 |
| desktop-app-standard，references/house-style.md、ci-traps.md | Node major 固定，安装与缓存匹配锁文件，私钥及密码取自 secrets | 新增六份工作流适用项检查。浮动版本、错误缓存、非冻结安装和明文签名值反例通过 |
| desktop-app-standard，references/report-and-baseline.md、verification-performance.md | 审计不完整时保留证据，基线、版本、校验和、发布状态和附件相互核对 | 已有随包 tests 下 CLI、core、dotnet、delivery-checks、release-* 套件通过。静态发现仍需核实 |
| html-shot，references/cli.md、security.md、icons.md、templates.md | 限制根目录和离线请求，选择器唯一，资源缺失和超预算失败，不覆盖输入，输出尺寸、透明度与图标规格正确 | 已有 test/unit 和浏览器 integration 通过。新增卡片边界见下表 |
| md-web，Publish、Configuration、README.md | 非空 UTF-8、无 NUL、移除前言、凭据迁移保护、共享写入须确认 | 已有 upload.js、md-web-security 和 test-md-web-publish 通过 |
| md-web，Shared viewer | 路由限同源，部署冲突阻断，未指定保留期不修改，正值与零只操作目标规则 | 已有 shared-state、test-md-web-viewer 和 test-md-web-lifecycle 通过 |
| nextjs-to-electron，Migration、Gotchas、electron-files.md | 注册协议早于 ready，处理器晚于 ready，生产路径匹配 builder，开启隔离和沙箱，禁用 Node，重复启动唤回，托盘失败可退出 | 新增 VM 执行 main.js，模拟正常、重复启动、托盘异常。反转三个安全开关均失败。隔离安装新增非零测试数断言 |
| nextjs-to-electron，Gotchas | 路由回退、完整语言段、旧状态与窗口边界、ZIP 校验后发布 | 已有 electron/*.test.js 和 review-regressions 通过，新增 Yarn 冻结安装检查通过 |
| nextjs-to-tauri，Migration、tauri-files.md | 桌面构建命令、目录 URL、本地脚本 CSP、更新公钥、HTTPS 最新源、权限和单实例插件顺序 | 新增配置和 Rust 模板检查，缺项及错误值反例通过。已有安装测试核对 Cargo 配对 |
| nextjs-to-tauri，frontend-integration.md、release-workflow.md | web 构建不受影响，语言与地址恢复，更新取消、跳过和清理，草稿与来源、摘要匹配 | 已有 review-regressions 与 release-assets 测试通过。新增工作流冻结安装与签名来源检查通过 |
| wpf-desktop，references/dev-switches.md、startup*.md、window-layout.md、data-settings.md | 烟测分流、自启回滚、DPI 与窗口边界、首次保存与损坏配置保护 | 已有 wpf-startup-regressions 在 Windows 通过 |
| wpf-desktop，references/shell-input.md、github-actions.md、packaging-issues.md | 图标缺失可重试、缓存冻结位图，发布版本、SDK、打包和附件核验 | 已有 wpf-file-icons 与 desktop-release-regressions 在 Windows 通过。新增 Windows CI 图标测试入口，避免只在 Linux 跳过 |

## 交付物检查

下游可在相应 Skill 目录直接运行。目录检查与实际操作的触发点见上表。

| Skill 与来源 | 命令 | 可判定范围 |
| --- | --- | --- |
| desktop-app-style，references/appearance.md | `node contrast.mjs text "#767676" "#ffffff"` | 合成后的 sRGB 颜色按原始比值判定，普通文字至少 4.5，large 和 control 至少 3。拒绝透明色和无效模式 |
| html-shot，Run and inspect | `node inspect.mjs --github-card card.png` | 999999 字节通过，1000000 字节失败。普通图片检查保留原行为 |
| md-web，Publish | `node check-markdown.mjs draft.md` | 本地预检发布副本的 ATX 或 Setext 一级或二级标题、行内与引用式 Markdown 图片和简单 HTML img 的 HTTPS 来源、Mermaid 和 math 围栏及独立行双美元符号。不读凭据、不上传 |
| release-notes，第 3 条 | `node check-locales.mjs en.md zh.md` | 对比非空 Markdown 的三段版本号与 @账号集合，报告多出和遗漏。忽略账号大小写及重复出现次数 |
| ship-check，references/code-audit.md | `node check-report.mjs code report.json` | 代码位置与正行号、触发输入、后果、修复、确认与丢弃计数。见[样例](../skills/ship-check/references/report.md) |
| ship-check，references/new-user-walkthrough.md | `node check-report.mjs ux report.json` | 入口、目标用户、1–3 个核心任务、逐步证据、问题字段、修复数和累计下界、回归记录 |
| ship-check，references/proposal-menu.md | `node check-report.mjs product report.json` | 建议编号、裁决分组、方案字段、可选项取舍、不做理由及分项统计。仅检查结构化记录 |

## 人工或环境验收

| 来源 | 仍需核实的规则与原因 |
| --- | --- |
| DeepL | 是否允许外发、最小上下文、占位符和数字的语义等价、否定与术语准确性需要原文和授权。没有调用真实 API |
| Desktop App Standard、WPF | 存量安装身份、真实更新渠道、跨账户权限、登录触发、托盘、实际设备 DPI、性能和签名需要目标项目、旧版本及设备 |
| Desktop App Style | 真实叠加取样、大字分类、图标名称、键盘焦点、异步编辑与列表顺序依赖运行中的界面和状态 |
| HTML Shot | 源站可信、字体裁切、图标小尺寸和 360px 预览的可读性需目视验收 |
| MD Web | 公开授权、隐私、复杂 HTML、嵌套或跨行 Markdown 和行内数学需复核。预检只识别表中语法，行号按去前言后的正文计算 |
| Next.js 两套模板 | 导出内容能否启动、签名是否匹配历史密钥与语言回退、离线启动、系统 WebView、安装后升级和远端交付需目标应用及平台。模板检查不覆盖任意改写 |
| Release Notes | 基线选择、撤销项、用户影响、语言顺序例外、平台及迁移含义、署名真实性和写入授权需历史与上下文。包名和示例可能也含 @ 或版本号 |
| Ship Check | 真实可达性、用户观察、证伪证据、优先级、授权、反馈菜单和连续两轮无新增的真实性依赖实际走查。自由文本不强制转换为 JSON |

## 审计文件清单

按 Git 的 LF 行尾计 UTF-8 字节，仅统计 skills 下的 Markdown。复审前后共 59 个文件，356500 → 358037 字节。

| 相对 skills 的路径 | 复审前 | 复审后 |
| --- | ---: | ---: |
| `deepl-translate-node/SKILL.md` | 3846 | 3846 |
| `desktop-app-standard/README.md` | 3730 | 3730 |
| `desktop-app-standard/SKILL.md` | 4003 | 4003 |
| `desktop-app-standard/references/adopt-checklist.md` | 2078 | 2078 |
| `desktop-app-standard/references/bootstrap.md` | 8189 | 8189 |
| `desktop-app-standard/references/ci-traps.md` | 3000 | 3000 |
| `desktop-app-standard/references/desktop-acceptance.md` | 2803 | 2803 |
| `desktop-app-standard/references/electron.md` | 11777 | 11777 |
| `desktop-app-standard/references/house-style.md` | 13358 | 13358 |
| `desktop-app-standard/references/report-and-baseline.md` | 3612 | 3612 |
| `desktop-app-standard/references/tauri.md` | 7562 | 7562 |
| `desktop-app-standard/references/upgrade-dependencies.md` | 2436 | 2436 |
| `desktop-app-standard/references/verification-performance.md` | 9909 | 9909 |
| `desktop-app-standard/references/workflow-examples.md` | 2784 | 2784 |
| `desktop-app-standard/templates/performance-record.md` | 1175 | 1175 |
| `desktop-app-standard/templates/release-plan.md` | 1182 | 1182 |
| `desktop-app-style/SKILL.md` | 2223 | 2226 |
| `desktop-app-style/references/appearance.md` | 1958 | 1958 |
| `desktop-app-style/references/commands.md` | 1942 | 1942 |
| `desktop-app-style/references/content.md` | 1641 | 1641 |
| `desktop-app-style/references/feedback.md` | 1877 | 1877 |
| `desktop-app-style/references/forms.md` | 1687 | 1687 |
| `desktop-app-style/references/shell.md` | 1622 | 1622 |
| `html-shot/README.md` | 6759 | 6759 |
| `html-shot/README.zh.md` | 6624 | 6624 |
| `html-shot/SKILL.md` | 3355 | 3460 |
| `html-shot/references/cli.md` | 6387 | 6484 |
| `html-shot/references/icons.md` | 5207 | 5207 |
| `html-shot/references/security.md` | 4745 | 4745 |
| `html-shot/references/templates.md` | 7610 | 7610 |
| `md-web/README.md` | 12697 | 12888 |
| `md-web/README.zh.md` | 11615 | 11810 |
| `md-web/SKILL.md` | 3527 | 3447 |
| `md-web/docsify-server/README.md` | 1896 | 1896 |
| `nextjs-to-electron/SKILL.md` | 3438 | 3414 |
| `nextjs-to-electron/electron-files.md` | 6250 | 6400 |
| `nextjs-to-tauri/SKILL.md` | 4220 | 4255 |
| `nextjs-to-tauri/frontend-integration.md` | 4852 | 4852 |
| `nextjs-to-tauri/release-workflow.md` | 2948 | 3048 |
| `nextjs-to-tauri/tauri-files.md` | 7475 | 7672 |
| `release-notes/SKILL.md` | 1532 | 1517 |
| `ship-check/SKILL.md` | 1951 | 1944 |
| `ship-check/references/code-audit.md` | 1790 | 1790 |
| `ship-check/references/new-user-walkthrough.md` | 4079 | 4079 |
| `ship-check/references/proposal-menu.md` | 4273 | 4273 |
| `ship-check/references/report.md` | 1049 | 1639 |
| `wpf-desktop/SKILL.md` | 8121 | 8121 |
| `wpf-desktop/references/data-settings.md` | 4994 | 4994 |
| `wpf-desktop/references/dev-switches.md` | 17958 | 17958 |
| `wpf-desktop/references/github-actions.md` | 10850 | 10850 |
| `wpf-desktop/references/packaging-issues.md` | 4630 | 4630 |
| `wpf-desktop/references/project-setup.md` | 21262 | 21262 |
| `wpf-desktop/references/screenshots.md` | 2703 | 2703 |
| `wpf-desktop/references/shell-input.md` | 10558 | 10558 |
| `wpf-desktop/references/startup-template.md` | 11976 | 11976 |
| `wpf-desktop/references/startup.md` | 18381 | 18381 |
| `wpf-desktop/references/upgrade-dependencies.md` | 4273 | 4273 |
| `wpf-desktop/references/window-layout.md` | 15389 | 15389 |
| `wpf-desktop/references/window-lifecycle.md` | 16732 | 16732 |
