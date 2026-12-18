# 实测记录格式

在目标项目中由宿主测试、辅助功能工具或人工走查采集实测值。将同一场景的动作和观察放在一条记录里。文件使用 UTF-8，最外层是非空 JSON 数组。只提交已验证的场景。示例是检查器的回归样本，不能代替应用实测。记录中使用测试数据，避免写入真实用户配置。

## desktop-controls.json

其他场景和采集约定见[规则清单](coverage.md)及[扩展样例](observations.json)。可把多种场景合并在一个数组里。

每条记录用 `kind` 指定规则，用 `id` 标明控件及场景。错误用从 0 开始的数组下标和 `id` 定位。

```json
[
  {"kind":"contextMenu","id":"selected","selected":["a","b"],"clicked":"b","targets":["b","a"]},
  {"kind":"contextMenu","id":"unselected","selected":["a"],"clicked":"b","targets":["b"]},
  {"kind":"submission","id":"save","whileComposing":0,"viaAuxiliaryButton":0,"whilePending":1},
  {"kind":"settings","id":"rename","initialWrites":0,"edits":{"name":""},"afterRead":{"name":""},"afterFailure":{"name":""},"latest":{"name":"A","advanced":2},"reopened":{"name":"","advanced":2}},
  {"kind":"staleResult","id":"preview","before":{"image":"new","error":null,"busy":false},"after":{"image":"new","error":null,"busy":false}},
  {"kind":"reorder","id":"move","before":["a","b","c"],"selected":["a","b"],"moved":["c","a","b"],"keyboard":["c","a","b"],"afterFailure":["a","b","c"],"selectedAfterFailure":["a","b"]},
  {"kind":"retry","id":"batch","failed":["b","d"],"retried":["b"]},
  {"kind":"overlay","id":"close","trigger":"open","afterEscape":"open","hitTestable":false,"focusable":false},
  {"kind":"window","id":"restored","workArea":[-1280,0,0,960],"title":[-900,0,-200,38],"primary":[-380,820,-260,870]}
]
```

| 场景 | 宿主需要采集的值 |
| --- | --- |
| [icon 和 command](appearance.md#控件实测记录) | 图标名称、提示状态和命令的可用状态见链接中的样例。 |
| [contextMenu](commands.md) | 右击前的选择 ID、右击对象和命令实际作用的 ID。右击已选项时保留整组，未选时仅作用于点击项。 |
| [submission](forms.md) | 分别计数输入法组字时按回车、点击辅助按钮、发起正常提交后在处理中重复点击所产生的提交次数。第三项含首次提交。 |
| [settings](forms.md) | 记录初始化和回填写入次数、已编辑字段、延迟读取后及保存失败后的草稿、重试前的最新记录和成功重开后的记录。按顶层字段合并，显式清空保留。仅用于同字段冲突已解决的场景，排除时间戳等自动变化字段。 |
| [staleResult](content.md) | 按 A → B → A 切换，分别让旧请求成功、失败或结束。比较旧请求回写前后受影响区域的状态快照，包含内容、错误、加载、按钮或焦点等相关字段。 |
| [reorder](content.md) | 从同一初始状态分别执行有效拖动、键盘等效操作和保存失败。记录各次行 ID 顺序及失败前后选中集合，ID 均为非空字符串。 |
| [retry](feedback.md) | 对照确认失败的 ID 集合与实际重试项，未收到回执的项先核实结果。 |
| [overlay](feedback.md) | 触发器仍存在时记录其 ID 和按 Esc 后的焦点 ID，记录隐藏层是否仍能命中或聚焦。触发器已删除时人工确认替代焦点是否合理。 |
| [window](shell.md) | 恢复窗口后，在同一坐标系采集目标工作区、标题栏可操作区域和主操作的矩形，依次为左、上、右、下。允许负坐标。用于要求这两个区域完全落入目标工作区的场景。 |

## contrast.json

按[主题与视觉样式](appearance.md)选取实际叠加后的 sRGB 颜色，角色为普通文字、大字或关键边界。检查器不推断文字大小或背景透明度。复杂背景需覆盖最不利位置。

```json
[
  {"role":"text","foreground":"#767676","background":"#ffffff"},
  {"role":"large","foreground":"#949494","background":"#ffffff"},
  {"role":"control","foreground":"#ffffff","background":"#333333"}
]
```
