# 热键录制与选键

将 [HotkeyCapture.cs](../templates/HotkeyCapture.cs)、[HotkeyPickerWindow.xaml](../templates/HotkeyPickerWindow.xaml) 和 [HotkeyPickerWindow.xaml.cs](../templates/HotkeyPickerWindow.xaml.cs) 一起复制到启用 UseWPF 的项目。XAML 使用 Page 构建项，修改 DesktopInput 命名空间时同步 x:Class 和 xmlns:local。模板只处理键盘输入、候选键和组合校验，不注册系统热键。普通组合用 WPF 事件即可。系统截走组合、键盘缺键或希望选 Tab、Esc 时，提供「选择按键」作为并列入口。

在窗口事件里打开选择器。默认要求修饰键，隐藏前缀。支持前缀或裸键的执行端可分别传入 allowPrefix 或 allowBare。可选 supported 按 Key 筛选候选，validate 接收完整 HotkeyBinding，返回错误文字或 null。已有绑定无法回填时构造器抛出 ArgumentException，调用方应保留原值并提示原因。

```csharp
var picker = new DesktopInput.HotkeyPickerWindow(current) { Owner = this };
if (picker.ShowDialog() == true && picker.Result is { } draft)
    ApplyDraft(draft);
```

## 选择窗口的录制会话

新绑定默认只录主键，保留复选框和前缀。已有绑定区分左右修饰键时，窗口会启用完整组合录制。勾选「录制完整组合」后，按住修饰键与主键一起录制。传入 `allowPrefix: true` 后，先按住 F2 再按 A 得到 F2+A。传入 `allowSides: true` 后可勾选「区分左右修饰键」，例如 RCtrl+A。Side 非空或有前缀时需由支持这些语义的运行端执行。主键和前缀的列表显示当前键盘布局下的 OEM 字符，配置仍用 token。

有全局绑定时传入 `suspend: hotkeys.Pause`。宿主的 Pause() 暂停已有注册，返回 IDisposable，释放时恢复注册并向用户反馈失败。暂停失败应在宿主回滚后抛出。应用没有全局热键时可省略此回调。窗口在聚焦或重新激活时创建 HotkeySession，全部拦截键释放后提交一次。失焦、切换窗口或关闭会放弃未完成的组合并释放暂停对象。

## 两个入口共用一份草稿

随附选择窗通过 `HotkeySession.Receive` 处理按下和释放。下面的 `HotkeyCapture.Read` 适用于自建单次按键录制框。不要把同一次输入同时交给两个入口。

1. 聚焦只读录制框时保存原值，另显「请按快捷键」。仅对该框调用 `InputMethod.SetIsInputMethodEnabled(box, false)`。在 `PreviewKeyDown` 调用 `HotkeyCapture.Read(e, mode, out var value)`。它解包 System、ImeProcessed、DeadCharProcessed，并补查左右 Win。只在录制期间处理事件，避免外层默认按钮或取消按钮误触。
2. 按返回值更新。Pass 放行导航，Wait 等主键，Reject 说明无效原因并继续等，Cancel 恢复原值并退出，Clear 显式解绑，Select 才使用 value。失焦未完成时恢复原值，提示文字永不回写。提交后结束本次录制，忽略重复按下。已有全局绑定若会抢键，录制期间暂停对应绑定，在退出和异常路径恢复。
3. 选择窗只改副本，取消时丢弃副本。主键框用 MainKey 模式，Select 时先检查主键在候选中，再更新列表选中项。列表变化反向刷新显示。模板录完或取消录制后焦点转到列表。无法表达原有扩展字段时保留原绑定。
4. 主键列表绑定 HotkeyCapture.Choices 返回的键集合，按 Key 选中。主行数字、字母排前，NumPad1 与 1 分开。OEM 键可按当前布局显示字符并附 token。配置沿用项目原格式，验证 token 经项目解析器往返仍为原 VK，禁止按显示名去重。

## 按用途选择规则

以下按键决策适用于 `HotkeyCapture.Read`。选择窗的完整组合由会话生成草稿并校验，不能把裸 Delete 或 Backspace 当作该窗口的解绑操作。

- Global 要求修饰键。AllowBare 只给明确支持单键的功能。两者裸 Enter 放行，裸 Delete、Backspace 清空，Ctrl+Delete 仍可录。模板拒绝 Alt+F4、Alt+Tab、Alt+Esc、Alt+Space、Ctrl+Esc、Ctrl+Shift+Esc，按产品补充。对选择、导入、旧配置和注册前的有效值执行同一校验。
- 所有模式 Esc 取消，Tab 和 Shift+Tab 导航。MainKey 忽略现场修饰键，所有 Tab 组合放行。Send 允许裸 Enter、Delete 和 Alt+F4，必须再由发送端验证能否编码。可另给手输入口。发送框在 PreviewKeyDown 使用 `HotkeyCapture.Read(e, CaptureMode.Send, out var value, canEncode)`，仅 Select 时写值。PreviewMouseWheel 调用 `HotkeyCapture.ReadWheel(e, canEncode)`，水平滚动用 `Wheel(mods, delta, true, canEncode)`。仅非空结果可提交。点击聚焦不计作输入。
- 冲突检查使用规范化的修饰位、VK、前缀与作用域，额外检查前缀本身及后缀是否占用已有功能键。普通组合通过校验后，按[全局热键注册](shell-input.md#全局热键与快捷键录制)处理占用和回退。

## 可选的按住前缀

仅在运行端支持时启用。用 CanHold 过滤 CapsLock、F1–F24。按住 F2 再按 A 与先松 F2 再按 A 语义不同。前缀不能与主键相同。前缀加修饰键加主键、左右独立修饰键都不能直接交给 RegisterHotKey。

模板使用 WPF 前台路由事件。HotkeySession.Receive 也能接收宿主提供的 Key 和按下／释放状态。接入时先传入已按下的键，Receive 返回 true 才拦截。Finished 后检查 Rejected 和 Result，释放会话。不要同时从两条路径送入同一事件。WPF 收不到系统截走的按键，也不能阻止 CapsLock 的系统锁定状态变化。需要系统级抑制时可启用下方模板。

## 可选系统键盘钩子

在原有三个文件旁复制 [HotkeyPickerWindow.Hook.cs](../templates/HotkeyPickerWindow.Hook.cs)，保持同一命名空间。默认禁用。需要录制 CapsLock 前缀或 WPF 收不到的组合时，在创建选择窗口时开启。

```csharp
var picker = new DesktopInput.HotkeyPickerWindow(current,
    allowPrefix: true, allowSides: true, suspend: hotkeys.Pause)
{
    Owner = this,
    UseSystemHook = true
};
if (picker.ShowDialog() == true && picker.Result is { } draft)
    ApplyDraft(draft);
```

示例假定运行端支持前缀和左右修饰键，已有注册由宿主的 Pause 暂停。没有注册时省略 suspend。勾选「录制完整组合」后再按住前缀和主键。钩子只服务于当前选择窗口的一次录制，不提供全局触发或后台输入记录。

- 录制框获得焦点后在独立线程安装 WH_KEYBOARD_LL。安装后采集已按住的键，先前按下的键释放时放行。主线程停止向同一会话重复传递 WPF 事件。初始按键采集后、处理输入前和决定拦截前复查前台窗口。录制前已按住的 Tab 保持放行，包括重复和释放。只有录制期间新按下的 Shift 被拦截时才需要手动处理 Shift+Tab 后退。
- 钩子线程只处理组合状态，前缀和组合预览异步交给 UI。正常录制等被拦截的键全部松开再提交。失焦、切窗、隐藏、卸载或关闭时立即作废会话，放行后续输入，丢弃未提交的组合和旧回调。暂停或恢复热键期间发生的焦点变化也会取消提交。安装或消息循环失败时显示错误，恢复原有绑定，可继续从列表选择。解除钩子或恢复绑定失败时保留错误并阻止提交。
- 在技能目录用 `node scripts/test-source.mjs templates/HotkeyPickerWindow.Hook.cs` 运行模拟测试。

## 独立桌面测试

需要验证真实钩子安装与释放时，在 Windows 技能目录显式运行 `node scripts/test-picker-desktop.mjs`。默认测试套件不运行此项。脚本使用 .NET 10 构建独立 WPF 程序，父进程创建临时非输入桌面，子进程和钩子线程都检查桌面身份。无法确认隔离时停止，不切换用户输入桌面。

程序在独立桌面真实安装和卸载 WH_KEYBOARD_LL。非输入桌面可能没有前台窗口，临时副本把原生适配器替换为测试适配器，通过 GetGUIThreadInfo 查询测试 UI 线程的活动窗口，在钩子线程直接调用已注册的回调。检查 CapsLock 前缀的重复和两种释放顺序、Shift+Tab 实际焦点、按住键或完成回调排队时切换窗口、同窗失焦、下一次录制与关闭。结束时核对挂钩与卸钩次数、录制线程退出和暂停对象释放。

测试不向系统发送键盘输入。在获准的独立交互测试机上另验物理按键投递、锁定灯、系统快捷键抢占和高权限窗口。确认 Shift+Tab 后退、切窗后其他应用正常收键、关闭后无残留。

## 验证

在技能目录运行 `node scripts/test-source.mjs templates/HotkeyCapture.cs`。探针分别编译纯 WPF 和 WPF 与 WinForms 混合项目，通过隐藏窗口和模拟路由事件验证控件，不安装系统钩子。接入后用真实控件对照录制和列表选择 Ctrl+1、小键盘、中文输入法下的 OEM 键、Win 组合，核对保存重开与触发。再测 Esc 不关外窗、焦点往返、占用回退、长按不连发、切换编辑行无旧回调。支持前缀时补测先松、同时按住及锁定键状态。
