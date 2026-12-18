# Artifact checks

Run these commands from the target project after installing the skill dependencies.

```bash
node "$SKILL_DIR/inspect.mjs" --size 1280x640 --format png --opacity opaque --github-card "public/share.png"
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
