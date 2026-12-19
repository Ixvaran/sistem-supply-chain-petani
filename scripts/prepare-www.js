const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const www = path.join(root, 'www');

// Stage APK shell (apk.html -> www/index.html) and app assets only.
// Website landing page files (index.html, landing.css, hero_rice_field.png, downloads/)
// are intentionally excluded to keep the APK slim.
const FILE_MAP = [
  { src: 'apk.html', dest: 'index.html' },
  { src: 'style.css', dest: 'style.css' },
  { src: 'app.js', dest: 'app.js' },
];

const DIRS = [
  'icons',
];

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });

for (const entry of FILE_MAP) {
  const src = path.join(root, entry.src);
  const dest = path.join(www, entry.dest);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required APK asset: ${entry.src}`);
  }
  fs.copyFileSync(src, dest);
}

for (const dir of DIRS) {
  const src = path.join(root, dir);
  const dest = path.join(www, dir);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required APK directory: ${dir}`);
  }
  fs.cpSync(src, dest, { recursive: true });
}

console.log(`Prepared www/ with ${FILE_MAP.length} files (apk.html -> index.html) and ${DIRS.length} directories.`);
