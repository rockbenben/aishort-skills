const [role, foreground, background] = process.argv.slice(2);
const minimum = new Map([['text', 4.5], ['large', 3], ['control', 3]]).get(role);

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const s = parseInt(pair, 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

if (process.argv.length !== 5 || !minimum || ![foreground, background].every(c => /^#[0-9a-f]{6}$/i.test(c))) {
  console.error('Usage: node contrast.mjs text|large|control "#RRGGBB" "#RRGGBB" (use composited colors)');
  process.exitCode = 2;
} else {
  const [a, b] = [foreground, background].map(luminance);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  console.log(role, foreground, background, ratio.toFixed(4), 'minimum', minimum);
  if (ratio < minimum) {
    console.error('Increase contrast between foreground and background.');
    process.exitCode = 1;
  }
}
