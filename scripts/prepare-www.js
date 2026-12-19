const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const www = path.join(root, 'www');

const FILES = [
  'index.html',
  'style.css',
  'app.js',
  'hero_rice_field.png',
  'manifest.webmanifest',
];

const DIRS = [
  'icons',
];

fs.rmSync(www, { recursive: true, force: true });
fs.mkdirSync(www, { recursive: true });

for (const file of FILES) {
  const src = path.join(root, file);
  const dest = path.join(www, file);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required frontend asset: ${file}`);
  }
  fs.copyFileSync(src, dest);
}

for (const dir of DIRS) {
  const src = path.join(root, dir);
  const dest = path.join(www, dir);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required frontend directory: ${dir}`);
  }
  fs.cpSync(src, dest, { recursive: true });
}

console.log(`Prepared www/ with ${FILES.length} files and ${DIRS.length} directories.`);
