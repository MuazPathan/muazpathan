import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as si from 'simple-icons';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILLICONS_DIR = path.resolve(__dirname, '..', 'icons', 'skillicons');

const SKILLICON_MAP = {
  aws: 'aws',
  azure: 'azure',
  gcp: 'gcp',
  'google cloud': 'gcp',
  docker: 'docker',
  kubernetes: 'kubernetes',
  k8s: 'kubernetes',
  terraform: 'terraform',
  jenkins: 'jenkins',
  'github actions': 'githubactions',
  githubactions: 'githubactions',
  react: 'react',
  'node.js': 'nodejs',
  nodejs: 'nodejs',
  postgresql: 'postgres',
  postgres: 'postgres',
  mysql: 'mysql',
  redis: 'redis',
  python: 'python',
  go: 'go',
  golang: 'go',
  bash: 'bash',
  'gnu bash': 'bash',
  typescript: 'ts',
  javascript: 'js',
  git: 'git',
  github: 'github',
  linux: 'linux',
  rust: 'rust',
  java: 'java',
  nextjs: 'nextjs',
  'next.js': 'nextjs',
  tailwind: 'tailwind',
  tailwindcss: 'tailwind',
};

const SI_MAP = {
  gcp: si.siGooglecloud,
  'google cloud': si.siGooglecloud,
  docker: si.siDocker,
  kubernetes: si.siKubernetes,
  k8s: si.siKubernetes,
  terraform: si.siTerraform,
  jenkins: si.siJenkins,
  'github actions': si.siGithubactions,
  react: si.siReact,
  'node.js': si.siNodedotjs,
  nodejs: si.siNodedotjs,
  postgresql: si.siPostgresql,
  postgres: si.siPostgresql,
  mysql: si.siMysql,
  redis: si.siRedis,
  python: si.siPython,
  go: si.siGo,
  golang: si.siGo,
  bash: si.siGnubash,
  'gnu bash': si.siGnubash,
  instagram: si.siInstagram,
  github: si.siGithub,
};

const LINE_ICONS = {
  aws: `
    <path d="M6.5 14.5h11a3.4 3.4 0 0 0 .45-6.77A4.9 4.9 0 0 0 8.5 6.8a3.9 3.9 0 0 0-2 7.7z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M6.2 17.6c3.4 2.1 7.6 2.2 11.4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M15.8 16.9l2.2.8-.7 2.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  azure: `
    <path d="M10.2 4.5L3.8 19.2h4.7l2.2-5.1 3.7 5.1h5.8L13.6 4.5h-3.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M7.6 14.6h6.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
  `,
  linkedin: `
    <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <circle cx="8.2" cy="8.4" r="1" fill="currentColor"/>
    <path d="M8.2 11.2v5.3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M12 16.5v-5.3m0 2c0-1.3 1-2.2 2.3-2.2 1.3 0 2.2.9 2.2 2.3v3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  email: `
    <rect x="3.2" y="5.2" width="17.6" height="13.6" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <path d="M3.8 6.8L12 12.8l8.2-6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
  `,
  fallback: `
    <rect x="4" y="4" width="6.8" height="6.8" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <rect x="13.2" y="4" width="6.8" height="6.8" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <rect x="4" y="13.2" width="6.8" height="6.8" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/>
    <rect x="13.2" y="13.2" width="6.8" height="6.8" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.8"/>
  `,
};

function extractInner256Svg(svgText) {
  // Match the innermost 256x256 <svg>...</svg> and return only its inner elements
  const match = svgText.match(
    /<svg\b[^>]*viewBox="0 0 256 256"[^>]*>((?:(?!<svg\b)[\s\S])*?)<\/svg>/i
  );
  return match ? match[1].trim() : null;
}

function namespaceSvgIds(fragment, prefix) {
  const ids = new Set();
  for (const m of fragment.matchAll(/\bid="([^"]+)"/g)) {
    ids.add(m[1]);
  }
  if (ids.size === 0) return fragment;

  let out = fragment;
  for (const id of ids) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out
      .replace(new RegExp(`\\bid="${escaped}"`, 'g'), `id="${prefix}${id}"`)
      .replace(new RegExp(`url\\(#${escaped}\\)`, 'g'), `url(#${prefix}${id})`)
      .replace(new RegExp(`(xlink:)?href="#${escaped}"`, 'g'), `$1href="#${prefix}${id}"`);
  }
  return out;
}

async function loadSkillIconInner(id, mode) {
  const filePath = path.join(SKILLICONS_DIR, `${id}-${mode}.svg`);
  if (fs.existsSync(filePath)) {
    const cached = fs.readFileSync(filePath, 'utf8');
    return extractInner256Svg(cached);
  }

  try {
    const res = await fetch(`https://skillicons.dev/icons?i=${encodeURIComponent(id)}&theme=${mode}`);
    if (!res.ok) return null;
    const raw = await res.text();
    const inner = extractInner256Svg(raw);
    if (!inner || /<script/i.test(inner)) return null;

    fs.mkdirSync(SKILLICONS_DIR, { recursive: true });
    const normalized = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256" fill="none">${inner}</svg>\n`;
    fs.writeFileSync(filePath, normalized, 'utf8');
    return inner;
  } catch {
    return null;
  }
}

/**
 * Renders a 24x24 icon placed at (x, y) with pixel size `size` and `color`.
 */
export function renderIcon(name, { x, y, size, color }) {
  const key = String(name || '').trim().toLowerCase();
  const icon = SI_MAP[key];
  if (icon) {
    const scale = (size / 24).toFixed(4);
    return `<g transform="translate(${x}, ${y}) scale(${scale})" fill="${color}"><path d="${icon.path}"/></g>`;
  }

  const lineSvg = LINE_ICONS[key] ?? LINE_ICONS.fallback;
  const scale = (size / 24).toFixed(4);
  return `<g transform="translate(${x}, ${y}) scale(${scale})" color="${color}">${lineSvg}</g>`;
}

/**
 * Renders a tech stack icon using skillicons.dev artwork (cached locally),
 * falling back to simple-icons / line icon if unavailable.
 */
export async function renderStackIcon(name, { x, y, size, color, mode, index }) {
  const key = String(name || '').trim().toLowerCase();
  const skillId = SKILLICON_MAP[key] ?? key.replace(/[^a-z0-9]/g, '');
  const inner = await loadSkillIconInner(skillId, mode);
  if (inner) {
    const safeInner = namespaceSvgIds(inner, `sk_${mode}_${index}_`);
    const scale = (size / 256).toFixed(5);
    return `<g transform="translate(${x}, ${y}) scale(${scale})">${safeInner}</g>`;
  }

  return renderIcon(name, { x, y, size, color });
}
