# Frontend integration templates

The examples use `src/app/desktop/` to keep desktop code together. Use the project's existing boundary when it serves the same purpose. If repository-sync tools overwrite shared folders, exclude desktop-specific files or place them outside the overwritten paths.

Install the JS plugins for the selected features. External links use the opener:

```bash
yarn add @tauri-apps/plugin-opener@^2
```

The update example also uses `yarn add @tauri-apps/plugin-updater@^2 @tauri-apps/plugin-process@^2`. Match the selected JS plugins to their [Rust registrations, capabilities and release settings](tauri-files.md#optional-updater-keep-the-layers-consistent). If your own code imports `invoke`, declare `@tauri-apps/api` directly and dynamically import `@tauri-apps/api/core` at the desktop call site.

All of this **no-ops outside a Tauri webview**, so it's safe to ship in the same bundle to the web. Rename the storage keys (`<app>_*`) per project.

---

## `desktop/externalLink.ts` — Tauri detection + system-browser links

A plain `.ts` (no JSX). `isTauriRuntime` is **synchronous** so click handlers can branch without awaiting (gotcha #4). Opening uses `@tauri-apps/plugin-opener` — the dedicated Tauri 2 plugin for opening URLs (the shell plugin is for spawning processes).

[templates/desktop/externalLink.ts](templates/desktop/externalLink.ts)

The example uses a global link delegate. Retain an existing link component when it already routes external URLs correctly; avoid installing both and opening links twice.

---

## `desktop/updater.ts` — check + download (defer install)

By default the hook checks `plugins.updater.endpoints` after 3 seconds and every 24 hours. **It downloads before asking to install**, except for a skipped version. To omit updates, follow the [no-updater checklist](tauri-files.md#optional-updater-keep-the-layers-consistent).

[templates/desktop/updater.ts](templates/desktop/updater.ts)

---

## `desktop/useAutoUpdate.ts` — startup + interval check, confirm-to-install, skip-version

[templates/desktop/useAutoUpdate.ts](templates/desktop/useAutoUpdate.ts)

---

## next-intl i18n — switching, and (optionally) remembering the language

Use `router.push` for locale switches. Hard navigation reloads the WebView and can repeat startup redirects. Match `DEFAULT_LOCALE` to the window entry URL. Without cross-launch memory, the router alone suffices.

For optional language memory:

1. In the [Tauri-only hook](templates/desktop/useLanguagePreference.ts), wait for a supported locale in the pathname. Keep the once-per-session guard at module scope because `[locale]` remounts reset refs. Use `router.replace` only for a different, supported saved choice. Otherwise preserve the current route, including deep links.
2. Save explicit choices in the [switcher](templates/language-switcher.fragment.ts). A navigation effect can overwrite the saved language during startup. Offer only supported system locales and honor the saved choice first.
3. Test query strings, hashes, removed locales and layout remounts. Confirm the web build is unaffected.

## Mount point — one client component inside your providers

A server-component layout can render this client child directly. The example installs the external-link handler (gotcha #10). If an existing link component already handles these links, keep a single handler.

[templates/desktop/TauriIntegration.tsx](templates/desktop/TauriIntegration.tsx)

For automatic updates, import `useAutoUpdate` from `./useAutoUpdate` and call it at the top of the component under your dialog provider (antd `<App>` in the example). For remembered locale routes, import `useLanguagePreference` and the project's routing config and call `useLanguagePreference([...routing.locales])` under its router. Include each selected hook unconditionally in that component.
