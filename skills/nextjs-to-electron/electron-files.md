# Electron files (copy-paste templates)

Paths start at the Next.js root. Preserve the web build when adapting static export. Replace `TextDiff`, `app://local`, `LOCALES` and `appId` with project values.

## Layout

Copy the entire templates/electron/ directory including [main.js](templates/electron/main.js), CommonJS scope and tests. Copy [scripts/electron-dev.cjs](templates/scripts/electron-dev.cjs), [scripts/check-export.cjs](templates/scripts/check-export.cjs) and [electron-builder.yml](templates/electron-builder.yml) to matching project paths. Supply a square build/icon.png (≥256 px). Install [electron.yml](templates/electron.yml) under .github/workflows/ after adapting the build. Keep pure modules independent of Electron.

## package.json additions

```jsonc
{
  "main": "electron/main.js",
  "scripts": {
    "electron": "electron .",
    "electron:dev": "node scripts/electron-dev.cjs",
    "electron:build": "next build && node scripts/check-export.cjs && electron-builder --win dir",
    "test:electron": "node --test --test-reporter=tap electron/resolvePath.test.js electron/store.test.js electron/locale.test.js electron/window-state.test.js"
  }
  // devDependencies: electron, electron-builder  (yarn add -D electron electron-builder)
}
```
The sample assumes `next build` produces `out/`. If the web build needs its server and only the desktop build enables `output: "export"`, replace that first command in `electron:build` with the project's desktop export script. For example, use `yarn build:desktop && node scripts/check-export.cjs && electron-builder --win dir` when `build:desktop` sets the export flag. Build once from a clean output directory so stale assets cannot hide an incorrect command. CI calls the same `electron:build` script.

**Runtime installation:** When the selected Electron package omits the postinstall download, use its supported installer after dependency installation. For packages shipping `install.js`, use `node node_modules/electron/install.js`; Yarn Classic projects may also expose `yarn run install-electron`. Populate the binary cache while the build environment has network access if it will later run offline.

The sample test script lists files explicitly for shell portability. A project may use another discovery command if its Node version and CI shell support it; confirm that tests actually run.

## Check a target project

From the application's root, run the checker with Node.js 22 or later. Use the absolute path to the installed skill.

```sh
node "/path/to/nextjs-to-electron/scripts/check-project.mjs"
node "/path/to/nextjs-to-electron/scripts/check-project.mjs" --unpacked "dist-electron/win-unpacked"
```

Use `--project "path/to/app"` to select another project. Use `--source-only` before building. The checker reads the Next export and image options, package scripts, main process, protocol, locale constants, builder resource mappings and icon. The default run also checks the actual start page and nonempty `_next` assets. The unpacked check looks for a Windows EXE and compares each exported file and the tray icon with the source build by SHA-256. It does not launch the EXE or verify the signature. The checker exits nonzero when a rule fails. It performs local reads and does not execute target source.

The source checks recognize the shell layout in this guide and the shown builder YAML or `package.json` configuration. Review custom Electron wrappers and builder formats directly. Run the installed regression with `node --test "/path/to/nextjs-to-electron/tests/check-project.test.mjs"`. It uses temporary targets to exercise both passing and broken files.

Launch the real application to verify runtime isolation, navigation, locale and window state, duplicate launches and tray recovery. Use the ZIP and draft verification in [CI](#ci) to check release assets, digests and source identity.

## Existing installations

Keep the existing userData path, app identity and state keys. The [store](templates/electron/store.js) has a single writer in the main process. It defaults on missing state and blocks autosaves after read or parse errors. Repair a damaged file explicitly and reopen. A false result from set means the change was not persisted.

Test a clean launch and one with prior app-state.json in an isolated profile. Move the window, switch languages and quit via the tray before relaunching. Check both the saved locale and window bounds. Test the packaged ZIP offline so a running development server cannot mask missing resources.

## Packaging

Keep electron/package.json inside the packaged shell even for ESM roots. Distribute the entire dist-electron/win-unpacked/ folder as a ZIP. A portable single executable extracts on each launch. Check the icon is tracked before building.

### .gitignore additions
```
dist-electron/
out/
```
Only add the `build/` pair below if some existing rule already ignores that directory —
and note the ordering, because `!build/icon.png` under a plain `/build` rule does nothing:
```
/build/*
!/build/icon.png
```

## CI

The [single-app workflow](templates/electron.yml) uploads an unpacked artifact on manual dispatch, even when a tag is selected. Only a `v*` tag push sets the release version from the tag and publishes after verifying the draft ZIP and SHA256. Pin the source SHA. Retry interrupted uploads only on a draft. Once published, fix forward with a new tag.

### Building code maintained on a side branch

Tag the exact commit containing the Electron code and workflow. Keep the workflow in that
commit, and let checkout use the triggering tag for releases. For a manual run, select that
same tag in GitHub's workflow UI. Record the resolved commit SHA in the run summary.

### Variant: two desktop apps in one repo, released by one tag

Keep the workflows on the release branch. Commit a source map, such as
`.github/desktop-sources.json`, in the commit receiving the release tag. Record each
desktop branch's full commit SHA in the `electron` and `tauri` fields before tagging.
This supports separate source branches and makes a rerun select the same source.

For each workflow, checkout the tagged release commit to read the map, then checkout
the recorded source commit. The Electron workflow uses the following steps. The Tauri
workflow uses the `tauri` field.

```yaml
      - uses: actions/checkout@v7
      - name: Read the Electron source commit from the tagged source map
        id: source
        shell: bash
        run: |
          node <<'NODE'
          const fs = require("node:fs");
          const { electron } = JSON.parse(fs.readFileSync(".github/desktop-sources.json", "utf8"));
          if (!/^[0-9a-f]{40}$/i.test(electron)) throw new Error("electron must be a full commit SHA");
          fs.appendFileSync(process.env.GITHUB_OUTPUT, `commit=${electron}\n`);
          NODE
      - uses: actions/checkout@v7
        with:
          ref: ${{ steps.source.outputs.commit }}
      - name: Set the release version from the tag
        if: github.event_name == 'push' && startsWith(github.ref, 'refs/tags/v')
        shell: bash
        run: npm pkg set version="${GITHUB_REF_NAME#v}"
```

Continue with dependency installation, tests and packaging after these steps. In the
Tauri workflow, propagate the injected version into `tauri.conf.json` before building.

Use one coordinator workflow to create the draft, collect both build jobs' file lists
and digests, verify their combined asset set, and publish once. Remove the standalone
publication steps and apply the repository promotion concurrency group to the coordinator's
publish job; build jobs must not hold that group while waiting for each other. The
single-app verifier intentionally rejects another application's unrecorded assets.
The coordinator must compare the tag's current SHA to the tagged source-map commit,
and each build's SHA to its own entry in that map, rather than comparing both to one SHA.
For manual rebuilds, select the release tag so the source map also comes from that tag.
Keep a workflow copy in every commit that may itself receive a triggering tag.
