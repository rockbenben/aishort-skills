# 结构化记录示例

## 从项目和走查记录采集

使用 Node.js 22.18+，从项目根运行。采集器只读本地文件，不执行项目脚本。检查通过退出 0，证据缺失或不一致退出 1。

```sh
node "{SKILL_DIR}/collect.mjs" --inventory
node "{SKILL_DIR}/collect.mjs" --root . audit.md
node "{SKILL_DIR}/collect.mjs" --tap results.tap --saved first.db --reopened second.db
node "{SKILL_DIR}/collect.mjs" --notes ux walk.md
node "{SKILL_DIR}/collect.mjs" --notes product --root . menu.md
node "{SKILL_DIR}/collect.mjs" --complete first.md second.md third.md
node --test "{SKILL_DIR}/tests/report.test.mjs"
```

- `--inventory` 从有 HEAD 的 Git 项目列出跟踪路径、未忽略的新文件、相对 HEAD 的改动和常见测试文件。清单不证明已审查所有文件。
- 代码审查按[现有逐行格式](code-audit.md)直接读取 Markdown，包括每轮汇总。也接受带 ship-check 标记的 JSON 围栏或独立报告文件。`--root` 核对引用的 file:line 属于指定项目且行号存在。历史报告应指向对应版本。
- `--complete` 按输入顺序从第一轮累计，按[停止条件](../SKILL.md#发版前体检)检查每种模式，收敛后多报一轮也会失败。未完成时省略此参数。相同根因是否重复、两轮是否独立需人工判断。
- `--tap` 读取一次 `node --test --test-reporter=tap` 的完整输出。仍需检查原进程退出码。零通过、失败或取消会报错，跳过和待办单列。测试是否覆盖复现与正常路径需对照用例。
- `--saved` 与 `--reopened` 比较两份独立非空快照的实际字节。仅用于要求原样保留的文件。首次使用、真实保存和重开、升级操作以及外部服务状态需实际走查。

### 走查笔记

每轮一个 Markdown 文件，用中点分隔字段，字段内不用中点。统计、结论和回复菜单放在用户报告里。

`ux` 和 `product` 均需入口、用户各一行，任务一至三行，走查至少一行。有证伪时每个原因一行。以下为 `ux` 示例。

```text
入口 · 编辑页
用户 · 新用户
任务 · 保存文档
走查 · 点击保存 · 已验证
问题 · 编辑页 · 清空名称再保存 · 提示名称为空 · 无响应 · 无法保存 · 高 · 已验证 · 仅建议
证伪 · 另有快捷键提示
回归 · 正常文件名保存成功
```

`ux` 必填一行回归结果，未执行则说明原因。未修复的问题将修复字段写成 `仅建议`，其他值均算已修复。走查标为绕过验证时在末尾再写未覆盖范围。未验证时追加尝试、阻碍、复验方法三个字段，不可列入确认问题。问题标为绕过验证时在修复字段后加未覆盖范围。

`product` 建议行直接以 `S1` 起始并连续编号，不加「建议」前缀，不写问题行或回归行。下例含一项 ❌，不算空轮，也不计入证伪。

```text
入口 · 编辑页
用户 · 新用户
任务 · 保存文档
走查 · 点击保存 · 已验证
S1 · ❌ · 按钮颜色偏好 · 没有可验证的影响
```

✅ 依次填写编号、结论、优先级、类型、位置（file:line）、期望、实际、影响、方案、保持不变的行为、验证、规模、置信度。🟡 再加取舍和倾向。按[建议规范](proposal-menu.md)排序。

## 兼容 JSON

每轮一份 JSON。旧版 product 缺少 walkthrough 时仍可统计建议，但不能作为有效空轮。输入和后果是否真实、是否可达、方案取舍和排序依据需人工核实。

## code

```json
{"confirmed":1,"discarded":2,"items":[
  {"location":"save.js:18","input":"文件名为空","effect":"保存后窗口无响应","fix":"提示填写文件名"}
]}
```

## product

```json
{"confirmed":2,"discarded":0,"counts":[1,0,1],"items":[
  {"id":"S1","verdict":"✅","priority":"P1","type":"反馈","location":"save.js:18",
   "expected":"提示缺少文件名","actual":"无响应","impact":"无法完成保存",
   "change":"显示文件名必填提示","unchanged":"已有文件覆盖规则","verify":"空名提示，正常名保存成功","size":"小","confidence":"高"},
  {"id":"S2","verdict":"❌","problem":"按钮颜色偏好","reason":"没有可验证的影响"}
]}
```

`confirmed` 等于 `items` 长度，`counts` 依次统计 ✅、🟡、❌。🟡 在 ✅ 字段上补充 tradeoff 和 recommendation。

## ux

```json
{"entry":"编辑页","audience":"首次使用者","tasks":["保存文档"],
 "walkthrough":[{"action":"点击保存","evidence":"已验证"}],
 "confirmed":1,"discarded":0,"fixed":0,"cumulative":1,"regression":"正常文件名保存成功",
 "items":[{"location":"编辑页","steps":"清空名称再保存","expected":"提示名称为空","actual":"无响应",
 "impact":"无法完成保存","priority":"P1","evidence":"已验证","fix":"仅建议"}]}
```

evidence 取已验证、绕过验证或未验证。绕过验证补 uncovered。未验证只写入走查步骤，附 attempt、blocker、retry。未改动的建议把 fix 写成「仅建议」，其余写实际修改。
