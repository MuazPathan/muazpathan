import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import subsetFont from 'subset-font';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');

const FONT_400_PATH = path.join(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
);
const FONT_700_PATH = path.join(
  ROOT,
  'node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2'
);

const font400Buf = fs.readFileSync(FONT_400_PATH);
const font700Buf = fs.readFileSync(FONT_700_PATH);
const cache = new Map();

async function subsetWeight(weight, text) {
  const uniqueChars = Array.from(new Set([' ', ...Array.from(text || '')])).sort().join('');
  const key = `${weight}:${uniqueChars}`;
  if (cache.has(key)) {
    return cache.get(key);
  }
  const sourceBuf = weight >= 700 ? font700Buf : font400Buf;
  const subset = await subsetFont(sourceBuf, uniqueChars, { targetFormat: 'woff2' });
  const b64 = Buffer.from(subset).toString('base64');
  cache.set(key, b64);
  return b64;
}

/**
 * Generates @font-face CSS rules with JetBrains Mono subsetted strictly to the
 * characters used by a card.
 */
export async function buildFontFaceCss({ regularText = '', boldText = '' }) {
  const rules = [];
  if (regularText.length > 0) {
    const b64 = await subsetWeight(400, regularText);
    rules.push(`@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 400;
  src: url('data:font/woff2;base64,${b64}') format('woff2');
}`);
  }
  if (boldText.length > 0) {
    const b64 = await subsetWeight(700, boldText);
    rules.push(`@font-face {
  font-family: 'JetBrains Mono';
  font-style: normal;
  font-weight: 700;
  src: url('data:font/woff2;base64,${b64}') format('woff2');
}`);
  }
  return rules.join('\n');
}
