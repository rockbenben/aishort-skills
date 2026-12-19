# Artifact checks

Run from the project after installing dependencies. GitHub cards must be smaller than 1,000,000 bytes. Both tools enforce this for `social-card` and `github-card` (optional locale suffix, PNG/JPEG/WebP). For other names use `--github-card` on both commands. To preserve a previous card through visual review, render to a fresh path, check the exit status and inspect that same file before replacing the original. Match the requested format and dimensions.

```bash
node "$SKILL_DIR/render.mjs" "public/share.html" "share-new.webp" --github-card
node "$SKILL_DIR/inspect.mjs" --size 1280x640 --format webp --opacity opaque --github-card "share-new.webp"
node "$SKILL_DIR/inspect.mjs" --format png --opacity transparent "public/badge.png"
node "$SKILL_DIR/inspect.mjs" --icon "public/favicon.ico" "public/apple-touch-icon.png" "public/icon-192.png" "public/icon-512.png"
node "$SKILL_DIR/check-contrast.mjs" "public/share.html"
```

The inspector reads the indicated files and prints one JSON record per passing file.
An unreadable file or failed assertion returns a nonzero exit status. `--opacity transparent`
requires at least one non-opaque pixel. `--icon` checks standard generated PNG names and sizes,
Apple touch icon opacity, ICO frame structure and required 16/32/256px sizes, and SVG dimensions.
Use `--size` to distinguish the 512px Next fallback from the 1024px desktop `icon.png`.
Use `--size` and `--format` for renamed assets.

The contrast command uses Playwright Chromium or HTML_SHOT_EXECUTABLE. Run it from the site root.
It reads local HTML and CSS with scripts disabled at 1280 × 640. Text needs 4.5:1 contrast, or
3:1 for large text. Missing styles, no measurable text and low contrast fail. Check the warnings
for complex backgrounds and verify overlays, image text and effects on the rendered image.

Review clipping, glyphs and thumbnail legibility in the rendered image. Inspect ICO
appearance, SVG resource loading, ICNS files, manifest wiring and framework behavior on the
target platform.
