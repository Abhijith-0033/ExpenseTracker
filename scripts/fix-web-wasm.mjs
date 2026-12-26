import fs from 'node:fs';
import path from 'node:path';

/**
 * Fixes Cloudflare Pages serving 404/HTML for expo-sqlite's wa-sqlite.wasm
 * when nested inside `dist/assets/node_modules/...`.
 * Copies wa-sqlite.wasm to `dist/wa-sqlite.wasm` and rewrites worker URLs to `/wa-sqlite.wasm`.
 */
const distDir = path.resolve('dist');
const srcWasm = path.resolve('node_modules/expo-sqlite/web/wa-sqlite/wa-sqlite.wasm');
const destWasm = path.join(distDir, 'wa-sqlite.wasm');

if (!fs.existsSync(srcWasm)) {
  console.error('Could not find wa-sqlite.wasm at:', srcWasm);
  process.exit(1);
}

fs.copyFileSync(srcWasm, destWasm);
console.log('✓ Copied wa-sqlite.wasm -> dist/wa-sqlite.wasm');

const webJsDir = path.join(distDir, '_expo', 'static', 'js', 'web');
if (fs.existsSync(webJsDir)) {
  const files = fs.readdirSync(webJsDir).filter((f) => f.endsWith('.js'));
  let patched = 0;
  for (const file of files) {
    const full = path.join(webJsDir, file);
    const content = fs.readFileSync(full, 'utf8');
    const updated = content.replace(
      /\/assets\/node_modules\/expo-sqlite\/web\/wa-sqlite\/wa-sqlite\.[a-f0-9]+\.wasm/g,
      '/wa-sqlite.wasm'
    );
    if (updated !== content) {
      fs.writeFileSync(full, updated, 'utf8');
      patched++;
      console.log(`✓ Rewrote wa-sqlite.wasm path in ${file}`);
    }
  }
  if (patched === 0) {
    console.warn('No worker bundle references to /assets/node_modules/.../wa-sqlite.*.wasm found.');
  }
}
