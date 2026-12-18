# 热键录制与选键

复制 [HotkeyCapture.cs](../templates/HotkeyCapture.cs) 到 WPF 项目。模板只处理键盘输入、候选键和组合校验，不注册系统热键。普通组合用 WPF 事件即可。系统截走组合、键盘缺键或希望选 Tab、Esc 时，提供「选择按键」作为并列入口。

## 两个入口共用一份草稿

1. 聚焦只读录制框时保存原值，另显「请按快捷键」。仅对该框调用 `InputMethod.SetIsInputMethodEnabled(box, false)`。在 `PreviewKeyDown` 调用 `HotkeyCapture.Read(e, mode, out var value)`。它解包 System、ImeProcessed、DeadCharProcessed，并补查左右 Win。只在录制期间处理事件，避免外层默认按钮或取消按钮误触。
2. 按返回值更新。Pass 放行导航，Wait 等主键，Reject 说明无效原因并继续等，Cancel 恢复原值并退出，Clear 显式解绑，Select 才使用 value。失焦未完成时恢复原值，提示文字永不回写。提交后结束本次录制，忽略重复按下。已有全局绑定若会抢键，录制期间暂停对应绑定，在退出和异常路径恢复。
3. 选择窗只改副本。前缀下拉含「无」，Ctrl、Alt、Shift、Win 各一个复选框，主键可按键录入或展开列表。主键框用 MainKey 模式，Select 时只写 `main.SelectedItem = value.Main`，先检查该键在候选中。列表变化反向刷新显示。展开后聚焦列表，收起前把焦点还给展开按钮。取消选择窗丢弃副本。已有左右修饰键等扩展字段需无损回填，无法表达时保留原绑定。
4. 主键列表绑定下面的 keys，按 Key 选中。主行数字、字母排前，NumPad1 与 1 分开。OEM 键可按当前布局显示字符并附 token。配置沿用项目原格式，验证 token 经项目解析器往返仍为原 VK，禁止按显示名去重。

```csharp
using DesktopInput;
using System.Windows.Input;

// supported 检查项目解析器与执行端。用同一个集合过滤录制和列表。
var keys = HotkeyCapture.Choices(supported).ToArray();
main.ItemsSource = keys;
main.SelectedItem = current.Main;
// 选择窗的确定事件，prefix 默认为 Key.None
if (main.SelectedItem is not Key key) { main.Focus(); return; }
var mods = (ctrl.IsChecked == true ? ModifierKeys.Control : 0)
         | (alt.IsChecked == true ? ModifierKeys.Alt : 0)
         | (shift.IsChecked == true ? ModifierKeys.Shift : 0)
         | (win.IsChecked == true ? ModifierKeys.Windows : 0);
var draft = new HotkeyBinding(mods, key, prefix);
if (!HotkeyCapture.ValidGlobal(draft, allowPrefix: supportsPrefix)) {
    ShowBindingError();
    return;
}
ApplyDraft(draft);
```

## 按用途选择规则

- Global 要求修饰键。AllowBare 只给明确支持单键的功能。两者裸 Enter 放行，裸 Delete、Backspace 清空，Ctrl+Delete 仍可录。模板拒绝 Alt+F4、Alt+Tab、Alt+Esc、Alt+Space、Ctrl+Esc、Ctrl+Shift+Esc，按产品补充。对选择、导入、旧配置和注册前的有效值执行同一校验。
- 所有模式 Esc 取消，Tab 和 Shift+Tab 导航。MainKey 忽略现场修饰键，所有 Tab 组合放行。Send 允许裸 Enter、Delete 和 Alt+F4，必须再由发送端验证能否编码。可另给手输入口。滚轮仅在发送端支持时单独捕捉，点击聚焦不计作输入。
- 冲突检查使用规范化的修饰位、VK、前缀与作用域，额外检查前缀本身及后缀是否占用已有功能键。普通组合用 [RegisterHotKey](shell-input.md#全局热键与快捷键录制)，只在注册时加 MOD_NOREPEAT。通过策略校验仍可能被占用。注册失败保留或恢复旧绑定，回报恢复结果，成功后再写偏好。

## 可选的按住前缀

仅在运行端支持时启用。用 CanHold 过滤 CapsLock、F1–F24。按住 F2 再按 A 与先松 F2 再按 A 语义不同。前缀不能与主键相同。前缀加修饰键加主键、左右独立修饰键都不能直接交给 RegisterHotKey。

需要拦截前缀时，另接前台录制会话。开始时把已按下的键放入 held，swallowed 为空。重复按下只沿用首次拦截决定。裸前缀按下预览 `F2+…`，先松开则撤销预览。后缀按下时按实际修饰键组装并校验完整组合。完成或取消后等 swallowed 中的键全部释放再结束，未吞的按下对应的释放要放行。拦了 Shift 时显式处理 Shift+Tab 后退。失焦、窗口关闭或切换条目立即释放监听，Dispatcher 回调检查会话身份和前台窗口。监听失败仍可用列表。

## 验证

在技能目录运行 `node scripts/test-source.mjs templates/HotkeyCapture.cs`。接入后用真实控件对照录制和列表选择 Ctrl+1、小键盘、中文输入法下的 OEM 键、Win 组合，核对保存重开与触发。再测 Esc 不关外窗、焦点往返、占用回退、长按不连发、切换编辑行无旧回调。支持前缀时补测先松、同时按住及锁定键状态。
