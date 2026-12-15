// No require("electron"): win is passed to track().
function createWindowStateKeeper(store) {
  const saved = store.get("windowState", { width: 1200, height: 800 });

  function track(win) {
    let pending = saved;
    let timer;
    const capture = () => {
      if (win.isMaximized()) {
        pending = { ...pending, maximized: true };
      } else if (!win.isMinimized()) {
        pending = { ...win.getBounds(), maximized: false };
      }
    };
    const flush = () => store.set("windowState", pending);
    const schedule = () => {
      capture(); // Keep the last normal bounds even if maximized before the timer fires.
      clearTimeout(timer);
      timer = setTimeout(flush, 150);
    };
    win.on("resize", schedule);
    win.on("move", schedule);
    win.on("close", () => {
      capture();
      clearTimeout(timer);
      flush();
    });
    if (saved.maximized) win.maximize();
  }

  return { saved, track };
}

module.exports = { createWindowStateKeeper };
