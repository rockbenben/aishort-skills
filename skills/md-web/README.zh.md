# MD Web

> 把任意内容转成网页并生成可分享的链接。上传 Markdown 到 S3 兼容存储桶，由 Docsify 自动渲染。

[English](README.md) · 本文档为中文版，术语与英文版一致。

## 安装

按你使用的 agent / CLI 任选其一：

```bash
# ClawHub / OpenClaw
clawhub install md-web

# skills.sh（Vercel skills CLI —— 适用于 Claude Code、Cursor 等）
npx skills@1.7.2 add rockbenben/aishort-skills
```

请像上面那样固定 CLI 版本：不带版本的 `npx skills add …` 会在安装时解析到仓库当时的版本，
也就是你审过的安装器和真正跑起来的那个可能不是同一个。

固定的是**安装器**，不是**内容**。安装时取到的仍然是仓库当时的 skill；真正把内容钉住的是
skill 自己的发布版本 —— 请安装你读过的那个版本，升级之后再重装一次（版本号见
`skills/md-web/SKILL.md`）。审过安装器不等于审过 skill：装之前先读一遍。

或手动安装 —— clone 本仓库，把 `skills/md-web/` 目录拷贝（或软链）进你的 agent 读取的
skills 目录即可，只要是一个名为 `md-web` 的目录，具体路径按你的 agent 文档来。

## 快速开始

1. 安装 skill（见上方）
2. 首次使用时，AI 会引导你填写存储桶配置
3. 之后 AI 会先做一次「初始化站点」——把页面外壳和它的静态资源部署到你的桶，skill 升级后需要再做一次。
   这一步会改写桶根目录下的共享状态，需要请求中已有的授权或另行确认。
4. 再之后，告诉 AI「发布为公开分享链接」即可分享内容。

## 这个 skill 会动什么

- 发布前检查远端 `index.html`，只新增一个 `md-web/<时间戳>-<短名>-<后缀>.md` 对象，不初始化查看器或更改保留策略。
- `--setup --confirm-shared-writes` 按[部署顺序](#查看器升级与恢复)更新共享文件，并应用[自动过期配置](#自动过期expire_days)。已有文档 URL 不变。
- 本地 Node 命令读取 `~/.md-web/config.json` 和可选的凭据环境变量，可迁移旧凭据并在 `~/.md-web/.deployed` 缓存部署提示。临时发布副本应限制访问，用后清理。
- 上传仅通过 HTTPS 访问指定的 S3 端点。不安装程序，不改其他技能，不创建启动项、定时任务或后台服务，不发遥测。

明确要求公开分享链接，即授权上传这篇文档。AI 会在上传前说明公开访问范围。每次运行会生成新的对象键，上次写入结果不明时应先核对，再决定是否重试。初始化站点会覆盖桶根目录的共享文件，保留策略变更会修改桶配置，这两项各自需要请求中已有的授权或另行确认。本地预览在本地完成。

## 存储桶配置

本 skill 需要一个 **S3 兼容的对象存储桶**并开启公共访问。以下以 Cloudflare R2 为例。

### 第一步：创建存储桶

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. 左侧菜单选择 **R2 对象存储**
3. 点击 **创建存储桶**，填写名称（如 `md-web`），区域选默认即可
4. 创建完成后进入桶的 **设置** 页面
5. 找到 **公开访问**，点击 **允许访问**，勾选 **R2.dev 子域**
6. 开启后会显示公共 URL，格式为 `https://pub-XXXX.r2.dev`
   → 这就是配置中的 **public_url**

### 第二步：创建 API 令牌

1. 在 R2 页面点击 **管理 R2 API 令牌**
2. 点击 **创建 API 令牌**
3. 权限选择 **对象读和写**（Object Read & Write）。只有设置 `expire_days`（要管理桶的生命周期规则）时才需要 **管理员读和写**（Admin Read & Write）
4. 范围可选 **仅限指定桶** → 选择刚才创建的桶
5. 创建后会显示：
   - **Access Key ID** → 配置中的 **access_key**
   - **Secret Access Key** → 配置中的 **secret_key**
   - **S3 端点** 格式为 `https://ACCOUNT_ID.r2.cloudflarestorage.com`
     → 去掉 `https://`，剩余部分就是 **endpoint**

### 第三步：在本机配置

直接在本机文件或环境变量中输入凭据。对话中只提供必要的非敏感配置，不粘贴密钥。

| 字段        | 必填 | 说明                                                     | 示例                                  |
| ----------- | ---- | -------------------------------------------------------- | ------------------------------------- |
| access_key  | 是   | API 访问密钥 ID                                          | `a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4`    |
| secret_key  | 是   | API 秘密访问密钥                                         | `a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6...` |
| endpoint    | 是   | S3 端点（不含 https://）                                 | `ACCOUNT_ID.r2.cloudflarestorage.com` |
| bucket      | 是   | 存储桶名称                                               | `md-web`                              |
| public_url  | 是   | 公共访问 URL（推荐自定义域名）                           | `https://pub-XXXX.r2.dev`             |
| region      | 否   | S3 区域（R2 用 `auto`，AWS S3 填实际区域如 `us-east-1`） | `auto`                                |
| expire_days | 否   | [初始化时设置文档过期策略](#自动过期expire_days) | `30` |

> **提示**：R2.dev 子域有速率限制，生产环境建议为桶绑定自定义域名作为 `public_url`。

升级技能后继续使用 `~/.md-web/config.json`。发布 UTF-8 文档，其他编码请先在副本中转换。

不想把长期密钥写在文件里？可以不填 `access_key` / `secret_key`，改用环境变量
`MD_WEB_ACCESS_KEY` / `MD_WEB_SECRET_KEY`。两者都存在时以配置文件为准，老配置不受影响。

## 使用方式

上传的内容通过生成的 URL **公开可访问**。仅在你明确要求时触发，AI 也会在上传前告诉你链接是公开的：

```text
把这篇 Markdown 发布到我的公开存储桶
为这篇文档生成公开网页链接
/md-web path/to/file.md
```

转发已有链接、生成私密链接或本地预览，不代表授权公开上传。分享目的地或公开范围不明确时，先澄清再上传。

AI 会返回一个链接，点击即可在浏览器中阅读渲染后的文档。

> **注意**：Markdown 中的图片引用（如 `![](image.png)`）不会被上传，仅上传 `.md` 文件本身。图片需使用 HTTPS 绝对地址。上传前会检查一级或二级标题、常见图片引用以及不支持的数学和 Mermaid 代码块。可先运行 `node check-markdown.mjs document.md` 在本地执行相同检查，无需凭据。

## 本地项目检查

从目标项目运行以下命令，按需提供发布副本、实际配置和本地查看器目录。

```bash
node "$SKILL_DIR/check-project.mjs" --config "/path/to/private/config.json" --viewer "public" "docs/public guide.md"
```

通过的输入各输出一条 JSON，任一失败返回非零。配置检查复用上传命令的字段和过期规则，读取凭据环境变量，并检查 Unix 的文件与目录权限。查看器检查将入口、说明和资源与已安装的版本比对，支持本地源码布局和已经改写资源路径的部署副本。文档检查读取与上传预检相同的发布正文。

命令只读取本地文件。Windows ACL、在线桶权限、实际过期策略和发布授权需单独确认。分享前人工检查复杂 Markdown、敏感内容、行内 HTML、图表和页面外观。

## 自动过期（`expire_days`）

普通上传不改保留策略。初始化或更新 R2 查看器时，省略 `expire_days` 保留现有策略，只需**对象读和写**权限。设置该字段需要**管理员读和写**权限。正数指定 `md-web/` 下文档的过期天数，`0` 只移除本技能的规则。其他规则仍可能使文档过期。

修改该字段后，在授权范围内重新初始化。脚本拒绝不支持或不完整的 XML 和冲突的规则 ID，写入前再次读取配置，失败后不自动重放。最后一次读取到写入之间仍有竞争风险，按[查看器升级与恢复](#查看器升级与恢复)处理告警。

## 安全须知

- **上传的内容通过返回的 URL 公开可访问，且没有「取消发布」这一步**—— 切勿上传密钥、API token、个人隐私等敏感内容。
- 凭证以**明文**保存在 `~/.md-web/config.json`（也可放在 `MD_WEB_ACCESS_KEY` / `MD_WEB_SECRET_KEY` 环境变量里）。在 macOS / Linux 上脚本会把配置文件权限收紧到仅本人可读写；无论哪种方式都请保护好它 —— 不要提交到仓库或外泄。
- **不需要任何提权。** 上面那次权限收紧是本 skill 唯一做的权限变更：它只动你自己家目录下的文件，以你本人的身份执行。skill 不会请求 root、不会执行任何提权命令，也不会碰你家目录和所配置存储桶以外的任何文件。
- **使用专用存储桶。** 上传与过期规则都限定在 `md-web/` 前缀下，但专用桶能保证本 skill 的桶管理权限远离你真正在意的数据。
- **查看器会把你上传的 Markdown 当作 HTML 渲染在页面上。** GFM、表格、`<details>` 和行内 HTML 都能正常渲染。有两道防线把它约束住：路由守卫只加载 `md-web/` 下的同源路径（构造的链接无法让查看器从其他源拉取文档），以及不含 `'unsafe-inline'` 的 CSP（文档里的 HTML 无法执行脚本）。但 CSP **拦不住**文档往页面里**插入元素** —— 所以发布前要检查陌生来源的 Markdown 和行内 HTML；是否亲手编写并不能替代内容检查。请把页面当作公开且不可信的内容：任何能写这个桶的人都能往里放东西。
- 文档保留原语言。查看器界面为英文，字数统计跟随文档内容。

## 文件结构

本机凭据和部署记录位于 `~/.md-web/`。桶根的 index.html、README.md 与 assets/ 由查看器共用。文档位于 md-web/，每次上传返回独立公开链接。

## 查看器升级与恢复

- **SETUP_REQUIRED** 表示文档尚未上传。本机部署记录和远端入口都需匹配当前查看器。从旧版平铺资源升级时，经授权重新初始化。先上传版本化资源到 `assets/<bundle-hash>/`、替换共享 README，最后切换 index.html。为缓存页面保留旧资源。
- **SETUP_CONFLICT** 表示入口变化或条件写入失败。先检查现有查看器，再确认服务商支持 ETag、If-Match 和 If-None-Match。避免无条件覆盖。恢复后分别检查旧链接和新文档。
- **生命周期告警** 可能出现在查看器已上线之后。修改会整体替换存储桶策略，需与其他管理员协调，重新读取实际策略后再决定是否重试。省略 expire_days 时保持策略原样。

## 其他 S3 兼容服务

除 Cloudflare R2 外，本 skill 也支持任何 S3 兼容的对象存储：

- **AWS S3**：endpoint 为 `s3.REGION.amazonaws.com`
- **Backblaze B2**：endpoint 为 `s3.REGION.backblazeb2.com`
- **DigitalOcean Spaces**：endpoint 为 `REGION.digitaloceanspaces.com`
- **Wasabi**：endpoint 为 `s3.REGION.wasabisys.com`
- **腾讯云 COS**：endpoint 为 `cos.REGION.myqcloud.com`

安全初始化还需要对象读取、ETag 和条件对象写入。使用其他 S3 兼容服务时，应先确认这些能力。
