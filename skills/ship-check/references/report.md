# 结构化记录示例

需要自动校验时，每轮用一份 JSON。检查通过退出 0，字段错误退出 1。面向用户仍按原格式汇报。输入和后果是否真实、是否可达、方案取舍和排序依据需人工核实。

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

counts 依次对应 ✅、🟡、❌。🟡 在 ✅ 字段上补充 tradeoff 和 recommendation。
