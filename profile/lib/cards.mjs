import crypto from 'node:crypto';
import { buildFontFaceCss } from './fonts.mjs';
import { renderIcon, renderStackIcon } from './icons.mjs';
import { rasterizePixelText } from './pixel-font.mjs';
import { buildSevenShades, mapPortraitShadeIndex } from './portrait.mjs';

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function shortHash(text) {
  return crypto.createHash('sha1').update(String(text)).digest('hex').slice(0, 7);
}

export function wrapWords(text, maxChars, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        // Keep adding remaining words to last line only if they fit; otherwise truncate cleanly
        continue;
      }
    }
  }
  if (current) lines.push(current);

  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    const tail = kept[maxLines - 1];
    kept[maxLines - 1] =
      tail.length > maxChars - 1 ? tail.slice(0, maxChars - 1).trimEnd() + '…' : tail + '…';
    return kept;
  }
  if (lines[maxLines - 1] && lines[maxLines - 1].length > maxChars) {
    lines[maxLines - 1] = lines[maxLines - 1].slice(0, maxChars - 1).trimEnd() + '…';
  }
  return lines;
}

const LANG_COLORS = {
  Go: '#00ADD8',
  JavaScript: '#F1E05A',
  TypeScript: '#3178C6',
  Python: '#3572A5',
  HCL: '#844FBA',
  HTML: '#E34C26',
  CSS: '#563D7C',
  Dockerfile: '#384D54',
  Shell: '#89E051',
  Kotlin: '#A97BFF',
  Rust: '#DEA584',
  Java: '#B07219',
  Other: '#8B7B78',
};

function getThemeLangPalette(mode) {
  return mode === 'light'
    ? ['#9A0B10', '#E1141A', '#F08A80', '#7A5E5A', '#C95A49', '#F7C6BF']
    : ['#FF5A5E', '#E1141A', '#9A1218', '#A98F8B', '#F08A80', '#5A0D12'];
}

function formatShortDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

function formatFullDate(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return isoDate;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${months[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function computeStreaks(calendar) {
  const weeks = calendar?.weeks ?? [];
  const days = [];
  for (let w = 0; w < weeks.length; w++) {
    for (const day of weeks[w].contributionDays ?? []) {
      days.push({
        date: day.date,
        count: day.contributionCount ?? 0,
        level: day.contributionLevel ?? 'NONE',
        weekIdx: w,
        weekday: day.weekday ?? 0,
      });
    }
  }

  let bestLen = 0;
  let bestStart = -1;
  let bestEnd = -1;

  let curRun = 0;
  let runStart = 0;
  for (let i = 0; i < days.length; i++) {
    if (days[i].count > 0) {
      if (curRun === 0) runStart = i;
      curRun++;
      if (curRun > bestLen) {
        bestLen = curRun;
        bestStart = runStart;
        bestEnd = i;
      }
    } else {
      curRun = 0;
    }
  }

  // Current streak (counts up to today, or yesterday if today is 0)
  let currentLen = 0;
  let currentStart = null;
  let currentEnd = null;
  if (days.length > 0) {
    let idx = days.length - 1;
    if (days[idx].count === 0 && idx > 0 && days[idx - 1].count > 0) {
      idx--;
    }
    if (days[idx].count > 0) {
      currentEnd = days[idx].date;
      while (idx >= 0 && days[idx].count > 0) {
        currentStart = days[idx].date;
        currentLen++;
        idx--;
      }
    }
  }

  const longestDates = new Set();
  const longestOrdered = [];
  if (bestLen > 0) {
    for (let i = bestStart; i <= bestEnd; i++) {
      longestDates.add(days[i].date);
      longestOrdered.push(days[i].date);
    }
  }

  return {
    days,
    totalContributions:
      calendar?.totalContributions ?? days.reduce((s, d) => s + d.count, 0),
    firstDate: days[0]?.date ?? '',
    lastDate: days[days.length - 1]?.date ?? '',
    currentStreak: {
      length: currentLen,
      start: currentStart,
      end: currentEnd,
    },
    longestStreak: {
      length: bestLen,
      start: bestStart >= 0 ? days[bestStart].date : null,
      end: bestEnd >= 0 ? days[bestEnd].date : null,
      dates: longestDates,
      ordered: longestOrdered,
    },
  };
}

export function buildFallbackGithubData(username) {
  const weeks = [];
  const end = new Date('2026-12-17T00:00:00Z');
  // Start on Sunday 52 weeks earlier
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 52 * 7 - start.getUTCDay());

  let total = 0;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let w = 0; w < 53; w++) {
    const contributionDays = [];
    for (let d = 0; d < 7; d++) {
      const cur = new Date(start);
      cur.setUTCDate(start.getUTCDate() + w * 7 + d);
      if (cur > end) continue;
      const iso = cur.toISOString().slice(0, 10);
      let count = 0;
      // Realistic recent activity since Jul 2026 plus a clear 14-day streak in Oct
      if (w >= 41 && w <= 43 && (w > 41 || d >= 2) && (w < 43 || d <= 2)) {
        count = 4 + Math.floor(rand() * 5);
      } else if (w >= 51 || (w === 52)) {
        count = d <= 4 ? 2 + Math.floor(rand() * 4) : 1;
      } else if (w >= 30) {
        const r = rand();
        count = r > 0.45 ? Math.floor(r * 7) : 0;
      } else {
        const r = rand();
        count = r > 0.78 ? Math.floor(r * 4) : 0;
      }
      total += count;
      const level =
        count === 0 ? 'NONE'
        : count <= 2 ? 'FIRST_QUARTILE'
        : count <= 4 ? 'SECOND_QUARTILE'
        : count <= 6 ? 'THIRD_QUARTILE'
        : 'FOURTH_QUARTILE';
      contributionDays.push({
        date: iso,
        contributionCount: count,
        contributionLevel: level,
        weekday: d,
      });
    }
    weeks.push({ contributionDays });
  }

  return {
    username,
    stats: {
      commits: 248,
      prs: 18,
      issues: 11,
      stars: 19,
      repos: 19,
      followers: 2,
    },
    languages: [
      { name: 'TypeScript', size: 78909, percent: 52.1 },
      { name: 'JavaScript', size: 45911, percent: 30.3 },
      { name: 'HTML', size: 15851, percent: 10.5 },
      { name: 'Python', size: 8400, percent: 5.5 },
      { name: 'Go', size: 1800, percent: 1.2 },
      { name: 'HCL', size: 600, percent: 0.4 },
    ],
    calendar: {
      totalContributions: total,
      weeks,
    },
  };
}

async function wrapSvg({ width, height, label, regularText = '', boldText = '', css, body, colors }) {
  const fontCss = await buildFontFaceCss({ regularText, boldText });
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(label)}">
  <style><![CDATA[
${fontCss}
text {
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.sq-anim {
  transform-box: fill-box;
  transform-origin: center;
}
${css}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation: none !important;
    transition: none !important;
  }
}
  ]]></style>
  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${colors.card}" stroke="${colors.border}" stroke-width="1.5"/>
  ${body}
</svg>
`;
}

function cardHeaderMarkup(title, rightText, colors, width) {
  const sq = colors.squares;
  return `
    <g>
      <rect x="32" y="24" width="8" height="8" rx="2" fill="${sq[4]}"/>
      <rect x="43" y="24" width="8" height="8" rx="2" fill="${sq[2]}"/>
      <rect x="32" y="35" width="8" height="8" rx="2" fill="${sq[3]}"/>
      <rect x="43" y="35" width="8" height="8" rx="2" fill="${sq[1]}"/>
      <text x="64" y="39" font-size="13" font-weight="700" letter-spacing="1.2" fill="${colors.secondary}">${esc(title)}</text>
      ${rightText ? `<text x="${width - 32}" y="39" font-size="12" font-weight="400" text-anchor="end" fill="${colors.secondary}">${esc(rightText)}</text>` : ''}
      <line x1="32" y1="54" x2="${width - 32}" y2="54" stroke="${colors.border}" stroke-width="1"/>
    </g>
  `;
}

/**
 * 1. HEADER CARD (1280 x 420)
 */
export async function renderHeaderCard({ config, portraitGrid, mode, colors }) {
  const width = 1280;
  const height = 420;
  const shades = buildSevenShades(colors.squares, mode);
  const emptyColor = colors.squares[0];
  const litNameColor = colors.squares[4];
  const sweepColor = mode === 'light' ? '#FF7B7E' : '#FFE3DE';

  // Left: 40x40 portrait grid
  const pX0 = 36;
  const pY0 = 30;
  const pPitch = 9;
  const pSize = 7.4;
  const portraitRects = [];
  for (let r = 0; r < 40; r++) {
    for (let c = 0; c < 40; c++) {
      const shadeIdx = mapPortraitShadeIndex(portraitGrid[r][c], mode);
      const fill = shadeIdx < 0 ? emptyColor : shades[shadeIdx];
      const x = (pX0 + c * pPitch).toFixed(1);
      const y = (pY0 + r * pPitch).toFixed(1);
      if (shadeIdx < 0) {
        portraitRects.push(`<rect x="${x}" y="${y}" width="${pSize}" height="${pSize}" rx="1.8" fill="${fill}" opacity="0.55"/>`);
      } else {
        const delay = (((r + c) / 78) * 1.4).toFixed(2);
        portraitRects.push(
          `<rect class="sq-anim p-sq" x="${x}" y="${y}" width="${pSize}" height="${pSize}" rx="1.8" fill="${fill}" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  // Right: 5x7 pixel name on contribution grid
  const nameRows = rasterizePixelText(config.name);
  const textCols = nameRows[0]?.length ?? 1;
  const padX = 3;
  const padY = 2;
  const gridCols = textCols + padX * 2;
  const gridRows = 7 + padY * 2; // 11 rows
  const availW = 804;
  const gPitch = Math.min(11, Math.floor(availW / gridCols));
  const gSize = Math.max(6, gPitch - 2);
  const gWidth = gridCols * gPitch - (gPitch - gSize);
  const gX0 = 436 + Math.floor((availW - gWidth) / 2);
  const gY0 = 42;

  const matrixRects = [];
  for (let r = 0; r < gridRows; r++) {
    for (let c = 0; c < gridCols; c++) {
      const tr = r - padY;
      const tc = c - padX;
      const isName =
        tr >= 0 && tr < 7 && tc >= 0 && tc < textCols && nameRows[tr][tc];
      // Deterministic pseudo-random contribution level 0..3
      const hash = ((r * 37 + c * 73 + 19) % 11);
      const randLevel = hash < 4 ? 0 : hash < 7 ? 1 : hash < 9 ? 2 : 3;
      const x = gX0 + c * gPitch;
      const y = gY0 + r * gPitch;
      const delay = ((c / Math.max(1, gridCols - 1)) * 1.5).toFixed(2);

      if (isName) {
        matrixRects.push(
          `<rect class="sq-anim n-lit-${randLevel}" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="2" fill="${litNameColor}" style="animation-delay:${delay}s"/>`
        );
      } else {
        matrixRects.push(
          `<rect class="sq-anim n-bg-${randLevel}" x="${x}" y="${y}" width="${gSize}" height="${gSize}" rx="2" fill="${emptyColor}" opacity="0.48" style="animation-delay:${delay}s"/>`
        );
      }
    }
  }

  const matrixBottom = gY0 + gridRows * gPitch;
  const roleLines = wrapWords(config.role, 56, 2);
  const roleY0 = matrixBottom + 44;

  const handleTag = `@${config.username}`;
  const locY = roleY0 + roleLines.length * 30 + 22;
  const badgeY = 368;

  const regularText = roleLines.join('') + config.location + handleTag + '0123456789';
  const boldText = handleTag;

  const nameLitKeyframes = [0, 1, 2, 3]
    .map((lvl) => {
      const startCol = colors.squares[lvl];
      return `
@keyframes nLit${lvl} {
  0%, 4% { fill: ${startCol}; transform: scale(0.92); opacity: 0.9; }
  8% { fill: ${litNameColor}; transform: scale(1.16); opacity: 1; }
  12% { fill: ${sweepColor}; transform: scale(1.06); opacity: 1; }
  16%, 46% { fill: ${litNameColor}; transform: scale(1); opacity: 1; }
  50% { fill: ${sweepColor}; transform: scale(1.05); opacity: 1; }
  54%, 81% { fill: ${litNameColor}; transform: scale(1); opacity: 1; }
  86%, 100% { fill: ${startCol}; transform: scale(0.92); opacity: 0.9; }
}
.n-lit-${lvl} {
  animation: nLit${lvl} 12s ease-in-out infinite backwards;
}`;
    })
    .join('\n');

  const bgKeyframes = [0, 1, 2, 3]
    .map((lvl) => {
      const startCol = colors.squares[lvl];
      return `
@keyframes nBg${lvl} {
  0%, 4% { fill: ${startCol}; opacity: 0.92; }
  10%, 81% { fill: ${emptyColor}; opacity: 0.45; }
  86%, 100% { fill: ${startCol}; opacity: 0.92; }
}
.n-bg-${lvl} {
  animation: nBg${lvl} 12s ease-in-out infinite backwards;
}`;
    })
    .join('\n');

  const css = `
@keyframes pPop {
  0% { opacity: 0; transform: scale(0.2); }
  5% { opacity: 1; transform: scale(1.12); }
  8%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.25); }
}
.p-sq {
  animation: pPop 12s ease-in-out infinite backwards;
}
@keyframes textFade {
  0% { opacity: 0; transform: translateY(6px); }
  7%, 82% { opacity: 1; transform: translateY(0); }
  88%, 100% { opacity: 0; transform: translateY(4px); }
}
.hdr-meta {
  animation: textFade 12s ease-in-out infinite backwards;
  animation-delay: 0.6s;
}
${nameLitKeyframes}
${bgKeyframes}
  `;

  const body = `
    <g>${portraitRects.join('')}</g>
    <g>${matrixRects.join('')}</g>
    <g class="hdr-meta">
      ${roleLines
        .map(
          (line, idx) =>
            `<text x="436" y="${roleY0 + idx * 30}" font-size="20" font-weight="400" fill="${colors.text}">${esc(line)}</text>`
        )
        .join('\n      ')}
      <g transform="translate(436, ${locY - 14})">
        <path d="M8 1.5a5 5 0 0 0-5 5c0 3.7 5 9 5 9s5-5.3 5-9a5 5 0 0 0-5-5zm0 6.8a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6z" fill="${colors.squares[3]}"/>
      </g>
      <text x="460" y="${locY}" font-size="15.5" font-weight="400" fill="${colors.secondary}">${esc(config.location)}</text>
      <line x1="436" y1="342" x2="1240" y2="342" stroke="${colors.border}" stroke-width="1"/>
      <rect x="436" y="${badgeY - 11}" width="10" height="10" rx="2" fill="${colors.squares[4]}"/>
      <text x="454" y="${badgeY}" font-size="14" font-weight="700" fill="${colors.text}">${esc(handleTag)}</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    label: `${config.name} — ${config.role} (${config.location})`,
    regularText,
    boldText,
    css,
    body,
    colors,
  });
}

/**
 * 2. ABOUT CARD (git log --graph)
 */
export async function renderAboutCard({ config, colors }) {
  const width = 1280;
  const commits = (config.about ?? []).map((item) =>
    typeof item === 'string'
      ? { date: '', message: item }
      : { date: item.date ?? '', message: item.message ?? '' }
  );

  const rowH = 58;
  const yStart = 96;
  const height = Math.max(260, yStart + commits.length * rowH + 22);
  const lineStartY = yStart - 4;
  const lineEndY = yStart + Math.max(0, commits.length - 1) * rowH - 4;
  const lineLen = Math.max(1, lineEndY - lineStartY);

  let regularText = 'ABOUT';
  let boldText = 'ABOUT(HEAD -> main)';
  const rowsMarkup = [];

  commits.forEach((c, idx) => {
    const hash = shortHash(`${c.date}:${c.message}`);
    const y = yStart + idx * rowH;
    const isHead = idx === 0;
    const delay = (idx * 0.34).toFixed(2);
    const nodeColor = isHead ? colors.squares[4] : colors.squares[3];
    const headTag = isHead ? '(HEAD -> main)' : '';
    const msgX = isHead ? 286 : 162;
    const maxMsgChars = isHead ? 88 : 102;
    const msgLines = wrapWords(c.message, maxMsgChars, 1);
    const msgLine = msgLines[0] ?? '';

    regularText += hash + msgLine + c.date;
    boldText += hash;

    rowsMarkup.push(`
      <g class="commit-row" style="animation-delay:${delay}s">
        <rect x="49" y="${y - 11}" width="14" height="14" rx="3.5" fill="${nodeColor}" stroke="${colors.card}" stroke-width="2"/>
        <text x="80" y="${y}" font-size="14" font-weight="700" fill="${colors.squares[3]}">${esc(hash)}</text>
        ${isHead ? `<rect x="150" y="${y - 14}" width="124" height="20" rx="4" fill="${colors.squares[0]}" stroke="${colors.squares[3]}" stroke-width="1"/>
        <text x="212" y="${y}" font-size="12" font-weight="700" text-anchor="middle" fill="${colors.squares[4]}">${esc(headTag)}</text>` : ''}
        <text x="${msgX}" y="${y}" font-size="14.5" font-weight="400" fill="${colors.text}">${esc(msgLine)}</text>
        ${c.date ? `<text x="${width - 36}" y="${y}" font-size="13" font-weight="400" text-anchor="end" fill="${colors.secondary}">${esc(c.date)}</text>` : ''}
      </g>
    `);
  });

  const css = `
@keyframes branchDraw {
  0% { stroke-dashoffset: ${lineLen}; opacity: 0.4; }
  14%, 83% { stroke-dashoffset: 0; opacity: 1; }
  89%, 100% { stroke-dashoffset: ${lineLen}; opacity: 0; }
}
.branch-line {
  stroke-dasharray: ${lineLen};
  stroke-dashoffset: 0;
  animation: branchDraw 12s ease-in-out infinite backwards;
}
@keyframes commitAppear {
  0% { opacity: 0; transform: translateX(-8px); }
  5%, 83% { opacity: 1; transform: translateX(0); }
  89%, 100% { opacity: 0; transform: translateX(-6px); }
}
.commit-row {
  animation: commitAppear 12s ease-out infinite backwards;
}
  `;

  const body = `
    ${cardHeaderMarkup('ABOUT', `${commits.length} commits`, colors, width)}
    <line class="branch-line" x1="56" y1="${lineStartY}" x2="56" y2="${lineEndY}" stroke="${colors.squares[2]}" stroke-width="3" stroke-linecap="round"/>
    ${rowsMarkup.join('')}
  `;

  regularText += `${commits.length} commits`;

  return wrapSvg({
    width,
    height,
    label: `About ${config.name}: git commit timeline`,
    regularText,
    boldText,
    css,
    body,
    colors,
  });
}

/**
 * 3. STACK CARD (8 square tiles per row)
 */
export async function renderStackCard({ config, colors, mode }) {
  const width = 1280;
  const items = config.stack ?? [];
  const cols = 8;
  const rows = Math.max(1, Math.ceil(items.length / cols));
  const tileSize = 136;
  const gap = 16;
  const x0 = 40;
  const y0 = 74;
  const height = y0 + rows * tileSize + (rows - 1) * gap + 34;

  let regularText = 'STACK' + `${items.length} tools`;
  let boldText = 'STACK';
  const tiles = [];

  for (let idx = 0; idx < items.length; idx++) {
    const name = items[idx];
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = x0 + col * (tileSize + gap);
    const y = y0 + row * (tileSize + gap);
    const delay = (idx * 0.08).toFixed(2);
    const iconColor = colors.text;
    const accentDot = colors.squares[(idx % 3) + 2];
    regularText += name;

    const iconSize = 62;
    const iconMarkup = await renderStackIcon(name, {
      x: x + (tileSize - iconSize) / 2,
      y: y + 20,
      size: iconSize,
      color: iconColor,
      mode,
      index: idx,
    });

    const fontSize = name.length > 12 ? 11.5 : 12.5;
    tiles.push(`
      <g class="sq-anim tile" style="animation-delay:${delay}s">
        <rect x="${x}" y="${y}" width="${tileSize}" height="${tileSize}" rx="12" fill="${colors.squares[0]}" stroke="${colors.border}" stroke-width="1.2"/>
        <rect x="${x + tileSize - 18}" y="${y + 10}" width="8" height="8" rx="2" fill="${accentDot}"/>
        ${iconMarkup}
        <text x="${x + tileSize / 2}" y="${y + 112}" font-size="${fontSize}" font-weight="400" text-anchor="middle" fill="${colors.text}">${esc(name)}</text>
      </g>
    `);
  }

  const css = `
@keyframes tileFlip {
  0% { opacity: 0; transform: scaleX(0.06) scaleY(0.92); }
  5% { opacity: 1; transform: scaleX(1.04) scaleY(1); }
  7%, 82% { opacity: 1; transform: scaleX(1) scaleY(1); }
  88%, 100% { opacity: 0; transform: scaleX(0.06) scaleY(0.92); }
}
.tile {
  animation: tileFlip 12s ease-in-out infinite backwards;
}
  `;

  const body = `
    ${cardHeaderMarkup('STACK', `${items.length} tools`, colors, width)}
    ${tiles.join('')}
  `;

  return wrapSvg({
    width,
    height,
    label: `Tech stack: ${items.join(', ')}`,
    regularText,
    boldText,
    css,
    body,
    colors,
  });
}

/**
 * 4. STATS CARD (Half width: 630 x 340)
 */
export async function renderStatsCard({ stats, colors }) {
  const width = 630;
  const height = 340;
  const metrics = [
    { label: 'Commits', value: stats.commits ?? 0 },
    { label: 'PRs', value: stats.prs ?? 0 },
    { label: 'Issues', value: stats.issues ?? 0 },
    { label: 'Stars', value: stats.stars ?? 0 },
    { label: 'Repos', value: stats.repos ?? 0 },
  ];

  const maxBlocks = 10;
  const logMax = Math.max(
    3.0,
    ...metrics.map((m) => Math.log10(Math.max(0, m.value) + 1))
  );

  const sq = 16;
  const gap = 4;
  const pitch = sq + gap;
  const baseY = 282; // bottom edge of lowest block
  const centers = [82, 198, 315, 432, 548];

  let regularText = 'STATS' + `${stats.followers ?? 0} followers`;
  let boldText = 'STATS';
  const towers = [];

  metrics.forEach((m, colIdx) => {
    const val = Math.max(0, Number(m.value) || 0);
    const blocks =
      val === 0
        ? 0
        : Math.max(1, Math.min(maxBlocks, Math.round((Math.log10(val + 1) / logMax) * maxBlocks)));
    const cx = centers[colIdx];
    const x = cx - sq / 2;
    const valStr = val.toLocaleString('en-US');
    regularText += m.label + valStr;
    boldText += valStr;

    // Ghost empty squares for full 10-block height
    const ghosts = [];
    for (let b = 0; b < maxBlocks; b++) {
      const by = baseY - (b + 1) * sq - b * gap;
      ghosts.push(
        `<rect x="${x}" y="${by}" width="${sq}" height="${sq}" rx="3.5" fill="${colors.squares[0]}" opacity="0.65"/>`
      );
    }

    // Active filled blocks dropping in bottom-to-top
    const active = [];
    for (let b = 0; b < blocks; b++) {
      const by = baseY - (b + 1) * sq - b * gap;
      const shadeIdx = Math.min(4, 1 + Math.floor((b / Math.max(1, maxBlocks - 1)) * 3.6));
      const delay = (colIdx * 0.14 + b * 0.055).toFixed(2);
      active.push(
        `<rect class="sq-anim blk-drop" x="${x}" y="${by}" width="${sq}" height="${sq}" rx="3.5" fill="${colors.squares[shadeIdx]}" style="animation-delay:${delay}s"/>`
      );
    }

    const topBlockY = blocks > 0 ? baseY - blocks * sq - (blocks - 1) * gap : baseY;
    const numY = topBlockY - 10;
    const numDelay = (colIdx * 0.14 + blocks * 0.055 + 0.05).toFixed(2);

    towers.push(`
      <g>
        ${ghosts.join('')}
        ${active.join('')}
        <text class="num-pop" x="${cx}" y="${numY}" font-size="14" font-weight="700" text-anchor="middle" fill="${colors.text}" style="animation-delay:${numDelay}s">${esc(valStr)}</text>
        <text x="${cx}" y="312" font-size="12.5" font-weight="400" text-anchor="middle" fill="${colors.secondary}">${esc(m.label)}</text>
      </g>
    `);
  });

  const css = `
@keyframes blkDrop {
  0% { opacity: 0; transform: translateY(-28px) scale(0.8); }
  5% { opacity: 1; transform: translateY(2px) scale(1.04); }
  8%, 82% { opacity: 1; transform: translateY(0) scale(1); }
  88%, 100% { opacity: 0; transform: translateY(-10px) scale(0.8); }
}
.blk-drop {
  animation: blkDrop 12s ease-out infinite backwards;
}
@keyframes numPop {
  0% { opacity: 0; transform: translateY(-6px); }
  5%, 82% { opacity: 1; transform: translateY(0); }
  88%, 100% { opacity: 0; }
}
.num-pop {
  animation: numPop 12s ease-out infinite backwards;
}
  `;

  const body = `
    ${cardHeaderMarkup('STATS', `${stats.followers ?? 0} followers`, colors, width)}
    ${towers.join('')}
  `;

  return wrapSvg({
    width,
    height,
    label: `GitHub stats: ${metrics.map((m) => `${m.label} ${m.value}`).join(', ')}`,
    regularText,
    boldText,
    css,
    body,
    colors,
  });
}

/**
 * 5. LANGUAGES CARD (Half width: 630 x 340, 10x10 grid where each square is 1%)
 */
export async function renderLanguagesCard({ languages, colors, mode }) {
  const width = 630;
  const height = 340;
  const palette = getThemeLangPalette(mode);

  // Consolidate into at most 6 entries (top 5 + Other)
  const raw = (languages ?? []).filter((l) => l.size > 0);
  let items = raw.slice(0, 5);
  if (raw.length > 5) {
    const otherSize = raw.slice(5).reduce((s, l) => s + l.size, 0);
    if (otherSize > 0) items.push({ name: 'Other', size: otherSize });
  }
  if (items.length === 0) {
    items = [{ name: 'Code', size: 100 }];
  }

  const totalSize = items.reduce((s, l) => s + l.size, 0);
  // Hamilton / largest-remainder rounding to exact 100 squares
  const exact = items.map((l, idx) => {
    const rawPct = (l.size / totalSize) * 100;
    return {
      name: l.name,
      floor: Math.floor(rawPct),
      rem: rawPct - Math.floor(rawPct),
      color: palette[idx % palette.length],
    };
  });
  let sumFloor = exact.reduce((s, e) => s + e.floor, 0);
  const byRem = [...exact].sort((a, b) => b.rem - a.rem);
  for (let i = 0; sumFloor < 100 && i < byRem.length; i++, sumFloor++) {
    byRem[i].floor++;
  }

  // Ensure every present language gets at least 1 square if total allows
  const cells = [];
  exact.forEach((e) => {
    for (let k = 0; k < e.floor; k++) {
      cells.push({ name: e.name, color: e.color });
    }
  });

  const gx0 = 32;
  const gy0 = 70;
  const sq = 21;
  const gap = 4;
  const pitch = sq + gap;

  const gridSquares = [];
  for (let idx = 0; idx < 100; idx++) {
    const row = Math.floor(idx / 10);
    const col = idx % 10;
    const x = gx0 + col * pitch;
    const y = gy0 + row * pitch;
    const fill = cells[idx]?.color ?? colors.squares[0];
    const delay = (idx * 0.016).toFixed(3);
    gridSquares.push(
      `<rect x="${x}" y="${y}" width="${sq}" height="${sq}" rx="4" fill="${colors.squares[0]}"/>`,
      `<rect class="sq-anim l-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="4" fill="${fill}" style="animation-delay:${delay}s"/>`
    );
  }

  let regularText = 'LANGUAGES';
  let boldText = 'LANGUAGES';
  const legendX = 312;
  const legendRows = [];
  const rowGap = 36;
  const legY0 = 96;

  const legendItems = exact.filter((e) => e.floor > 0);
  legendItems.forEach((e, idx) => {
    const y = legY0 + idx * rowGap;
    const pctStr = `${e.floor}%`;
    const delay = (0.25 + idx * 0.14).toFixed(2);
    regularText += e.name + pctStr;
    boldText += pctStr;
    legendRows.push(`
      <g class="leg-row" style="animation-delay:${delay}s">
        <rect x="${legendX}" y="${y - 12}" width="14" height="14" rx="3.5" fill="${e.color}"/>
        <text x="${legendX + 24}" y="${y}" font-size="13.5" font-weight="400" fill="${colors.text}">${esc(e.name)}</text>
        <text x="${width - 34}" y="${y}" font-size="13.5" font-weight="700" text-anchor="end" fill="${colors.secondary}">${esc(pctStr)}</text>
      </g>
    `);
  });

  const css = `
@keyframes langFill {
  0% { opacity: 0; transform: scale(0.25); }
  4% { opacity: 1; transform: scale(1.1); }
  7%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.25); }
}
.l-sq {
  animation: langFill 12s ease-out infinite backwards;
}
@keyframes legFade {
  0% { opacity: 0; transform: translateX(8px); }
  5%, 82% { opacity: 1; transform: translateX(0); }
  88%, 100% { opacity: 0; }
}
.leg-row {
  animation: legFade 12s ease-out infinite backwards;
}
  `;

  const body = `
    ${cardHeaderMarkup('LANGUAGES', '', colors, width)}
    <g>${gridSquares.join('')}</g>
    <g>${legendRows.join('')}</g>
  `;

  return wrapSvg({
    width,
    height,
    label: `Languages: ${exact.map((e) => `${e.name} ${e.floor}%`).join(', ')}`,
    regularText,
    boldText,
    css,
    body,
    colors,
  });
}

/**
 * 6. STREAK CARD (1280 x 300)
 */
export async function renderStreakCard({ calendar, colors, mode }) {
  const width = 1280;
  const height = 300;
  const streakInfo = computeStreaks(calendar);
  const weeks = calendar?.weeks ?? [];

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };

  const gx0 = 68;
  const gy0 = 96;
  const sq = 13;
  const gap = 3;
  const pitch = sq + gap;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabels = [];
  let lastMonth = -1;

  const streakOrderMap = new Map();
  streakInfo.longestStreak.ordered.forEach((d, idx) => {
    streakOrderMap.set(d, idx);
  });

  const graphSquares = [];
  const streakHighlightColor = colors.squares[4];
  const streakStroke = colors.text;

  for (let w = 0; w < weeks.length; w++) {
    const days = weeks[w].contributionDays ?? [];
    if (days[0]?.date) {
      const m = new Date(days[0].date + 'T00:00:00Z').getUTCMonth();
      if (m !== lastMonth && w < weeks.length - 2) {
        lastMonth = m;
        monthLabels.push(
          `<text x="${gx0 + w * pitch}" y="${gy0 - 12}" font-size="11.5" font-weight="400" fill="${colors.secondary}">${months[m]}</text>`
        );
      }
    }

    for (const day of days) {
      const d = day.weekday ?? 0;
      const x = gx0 + w * pitch;
      const y = gy0 + d * pitch;
      const lvl = levelMap[day.contributionLevel] ?? (day.contributionCount > 0 ? 2 : 0);
      const baseFill = colors.squares[lvl];
      const baseDelay = (w * 0.018).toFixed(2);
      const streakIdx = streakOrderMap.get(day.date);

      if (streakIdx !== undefined) {
        const sDelay = (1.15 + streakIdx * 0.06).toFixed(2);
        graphSquares.push(
          `<rect class="sq-anim cal-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${baseFill}" style="animation-delay:${baseDelay}s"/>`,
          `<rect class="sq-anim cal-streak" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${streakHighlightColor}" stroke="${streakStroke}" stroke-width="1.2" style="animation-delay:${sDelay}s"/>`
        );
      } else {
        graphSquares.push(
          `<rect class="sq-anim cal-sq" x="${x}" y="${y}" width="${sq}" height="${sq}" rx="3" fill="${baseFill}" style="animation-delay:${baseDelay}s"/>`
        );
      }
    }
  }

  const totalStr = streakInfo.totalContributions.toLocaleString('en-US');
  const totalDates =
    streakInfo.firstDate && streakInfo.lastDate
      ? `${formatFullDate(streakInfo.firstDate)} - ${formatFullDate(streakInfo.lastDate)}`
      : 'Past 365 days';

  const curLenStr = `${streakInfo.currentStreak.length} day${streakInfo.currentStreak.length === 1 ? '' : 's'}`;
  const curDates =
    streakInfo.currentStreak.start && streakInfo.currentStreak.end
      ? `${formatShortDate(streakInfo.currentStreak.start)} - ${formatShortDate(streakInfo.currentStreak.end)}`
      : 'No active streak';

  const longLenStr = `${streakInfo.longestStreak.length} day${streakInfo.longestStreak.length === 1 ? '' : 's'}`;
  const longDates =
    streakInfo.longestStreak.start && streakInfo.longestStreak.end
      ? `${formatFullDate(streakInfo.longestStreak.start)} - ${formatFullDate(streakInfo.longestStreak.end)}`
      : '—';

  const sideX = 944;
  const regularText =
    'STREAK' +
    months.join('') +
    'MonWedFriLessMoreTotal ContributionsCurrent StreakLongest Streak' +
    totalStr +
    totalDates +
    curLenStr +
    curDates +
    longLenStr +
    longDates;
  const boldText = totalStr + curLenStr + longLenStr + 'STREAK';

  const legendItems = colors.squares
    .map(
      (col, idx) =>
        `<rect x="${gx0 + 38 + idx * 17}" y="228" width="13" height="13" rx="3" fill="${col}"/>`
    )
    .join('');

  const css = `
@keyframes calPop {
  0% { opacity: 0; transform: scale(0.25); }
  5%, 83% { opacity: 1; transform: scale(1); }
  89%, 100% { opacity: 0; transform: scale(0.25); }
}
.cal-sq {
  animation: calPop 13s ease-out infinite backwards;
}
@keyframes streakLight {
  0% { opacity: 0; transform: scale(0.35); }
  4% { opacity: 1; transform: scale(1.24); }
  7%, 81% { opacity: 1; transform: scale(1); }
  87%, 100% { opacity: 0; transform: scale(0.35); }
}
.cal-streak {
  animation: streakLight 13s ease-out infinite backwards;
}
  `;

  const body = `
    ${cardHeaderMarkup('STREAK', 'Past 12 months', colors, width)}
    <g>
      <text x="32" y="${gy0 + 1 * pitch + 11}" font-size="11" fill="${colors.secondary}">Mon</text>
      <text x="32" y="${gy0 + 3 * pitch + 11}" font-size="11" fill="${colors.secondary}">Wed</text>
      <text x="32" y="${gy0 + 5 * pitch + 11}" font-size="11" fill="${colors.secondary}">Fri</text>
      ${monthLabels.join('')}
      ${graphSquares.join('')}
      <text x="${gx0}" y="239" font-size="11" fill="${colors.secondary}">Less</text>
      ${legendItems}
      <text x="${gx0 + 130}" y="239" font-size="11" fill="${colors.secondary}">More</text>
    </g>
    <line x1="922" y1="74" x2="922" y2="274" stroke="${colors.border}" stroke-width="1"/>
    <g>
      <text x="${sideX}" y="94" font-size="11.5" font-weight="400" fill="${colors.secondary}">Total Contributions</text>
      <text x="${sideX}" y="120" font-size="22" font-weight="700" fill="${colors.text}">${esc(totalStr)}</text>
      <text x="${sideX}" y="138" font-size="11" fill="${colors.secondary}">${esc(totalDates)}</text>

      <line x1="${sideX}" y1="150" x2="${width - 36}" y2="150" stroke="${colors.border}" stroke-width="1"/>

      <text x="${sideX}" y="170" font-size="11.5" font-weight="400" fill="${colors.secondary}">Current Streak</text>
      <text x="${sideX}" y="196" font-size="22" font-weight="700" fill="${colors.text}">${esc(curLenStr)}</text>
      <text x="${sideX}" y="214" font-size="11" fill="${colors.secondary}">${esc(curDates)}</text>

      <line x1="${sideX}" y1="226" x2="${width - 36}" y2="226" stroke="${colors.border}" stroke-width="1"/>

      <rect x="${sideX}" y="238" width="8" height="8" rx="2" fill="${streakHighlightColor}"/>
      <text x="${sideX + 14}" y="246" font-size="11.5" font-weight="400" fill="${colors.squares[4]}">Longest Streak</text>
      <text x="${sideX}" y="272" font-size="22" font-weight="700" fill="${colors.squares[4]}">${esc(longLenStr)}</text>
      <text x="${sideX}" y="288" font-size="11" fill="${colors.secondary}">${esc(longDates)}</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    label: `Contribution streak: ${totalStr} total, ${curLenStr} current, ${longLenStr} longest`,
    regularText,
    boldText,
    css,
    body,
    colors,
  });
}

/**
 * 7a. PROJECTS HEADING CARD (1280 x 72)
 */
export async function renderProjectsHeadingCard({ config, colors }) {
  const width = 1280;
  const height = 72;
  const count = (config.projects ?? []).length;
  const title = 'PROJECTS';
  const sub = `${String(count).padStart(2, '0')} repositories`;

  const dots = Array.from({ length: count }, (_, idx) => {
    const x = width - 36 - (count - idx) * 20;
    const delay = (idx * 0.14).toFixed(2);
    return `<rect class="sq-anim ph-sq" x="${x}" y="28" width="14" height="14" rx="3.5" fill="${colors.squares[Math.min(4, idx + 1)]}" style="animation-delay:${delay}s"/>`;
  }).join('');

  const css = `
@keyframes phPop {
  0% { opacity: 0; transform: scale(0.3); }
  5%, 83% { opacity: 1; transform: scale(1); }
  89%, 100% { opacity: 0; transform: scale(0.3); }
}
.ph-sq {
  animation: phPop 11s ease-out infinite backwards;
}
  `;

  const body = `
    <rect x="32" y="25" width="9" height="9" rx="2" fill="${colors.squares[4]}"/>
    <rect x="44" y="25" width="9" height="9" rx="2" fill="${colors.squares[2]}"/>
    <rect x="32" y="37" width="9" height="9" rx="2" fill="${colors.squares[3]}"/>
    <rect x="44" y="37" width="9" height="9" rx="2" fill="${colors.squares[1]}"/>
    <text x="68" y="41" font-size="14" font-weight="700" letter-spacing="1.2" fill="${colors.text}">${esc(title)}</text>
    <text x="${width - 36 - count * 20 - 16}" y="41" font-size="12.5" font-weight="400" text-anchor="end" fill="${colors.secondary}">${esc(sub)}</text>
    ${dots}
  `;

  return wrapSvg({
    width,
    height,
    label: 'Featured Projects',
    regularText: sub,
    boldText: title,
    css,
    body,
    colors,
  });
}

/**
 * 7b. PROJECT CARD (Half width: 630 x 210)
 */
export async function renderProjectCard({ project, index, colors }) {
  const width = 630;
  const height = 210;
  const descLines = wrapWords(project.description, 56, 2);
  const langColor = LANG_COLORS[project.language] ?? colors.squares[3];
  const tags = (project.tags ?? []).slice(0, 3);
  const baseDelay = (index * 0.16).toFixed(2);

  let regularText = descLines.join('') + (project.language ?? '') + tags.join('') + '->';
  let boldText = project.name;

  // Tag chips positioned from right to left or after language
  let tagX = 210;
  const tagChips = tags.map((tag, tIdx) => {
    const chipW = Math.max(58, tag.length * 7.6 + 24);
    const x = tagX;
    tagX += chipW + 10;
    const delay = (index * 0.16 + 0.25 + tIdx * 0.1).toFixed(2);
    return `
      <g class="sq-anim pj-el" style="animation-delay:${delay}s">
        <rect x="${x}" y="152" width="${chipW}" height="26" rx="6" fill="${colors.squares[0]}" stroke="${colors.border}" stroke-width="1"/>
        <text x="${x + chipW / 2}" y="169" font-size="11.5" font-weight="400" text-anchor="middle" fill="${colors.secondary}">${esc(tag)}</text>
      </g>
    `;
  });

  // Top-right 4-square accent motif
  const accentStrip = [1, 2, 3, 4]
    .map((lvl, k) => {
      const sx = width - 86 + k * 14;
      const delay = (index * 0.16 + k * 0.08).toFixed(2);
      return `<rect class="sq-anim pj-el" x="${sx}" y="28" width="10" height="10" rx="2.5" fill="${colors.squares[lvl]}" style="animation-delay:${delay}s"/>`;
    })
    .join('');

  const css = `
@keyframes pjBuild {
  0% { opacity: 0; transform: translateY(6px) scale(0.92); }
  5%, 83% { opacity: 1; transform: translateY(0) scale(1); }
  89%, 100% { opacity: 0; transform: translateY(4px) scale(0.92); }
}
.pj-el {
  animation: pjBuild 11s ease-out infinite backwards;
}
  `;

  const body = `
    <g class="sq-anim pj-el" style="animation-delay:${baseDelay}s">
      <rect x="28" y="26" width="16" height="16" rx="4" fill="${colors.squares[4]}"/>
      <text x="54" y="40" font-size="19" font-weight="700" fill="${colors.text}">${esc(project.name)}</text>
      ${accentStrip}
      <line x1="28" y1="58" x2="${width - 28}" y2="58" stroke="${colors.border}" stroke-width="1"/>
    </g>
    <g class="sq-anim pj-el" style="animation-delay:${(index * 0.16 + 0.12).toFixed(2)}s">
      ${descLines
        .map(
          (line, idx) =>
            `<text x="28" y="${88 + idx * 24}" font-size="14" font-weight="400" fill="${colors.secondary}">${esc(line)}</text>`
        )
        .join('\n      ')}
    </g>
    <g class="sq-anim pj-el" style="animation-delay:${(index * 0.16 + 0.2).toFixed(2)}s">
      <rect x="28" y="159" width="12" height="12" rx="3" fill="${langColor}"/>
      <text x="48" y="169" font-size="13" font-weight="400" fill="${colors.text}">${esc(project.language ?? '')}</text>
    </g>
    ${tagChips.join('')}
  `;

  return wrapSvg({
    width,
    height,
    label: `${project.name} — ${project.description}`,
    regularText,
    boldText,
    css,
    body,
    colors,
  });
}

/**
 * 8. LINK BUTTON CARD (300 x 84, paired 4 across at 23%)
 */
export async function renderLinkCard({ link, index, colors }) {
  const width = 300;
  const height = 84;
  const delay = (index * 0.15).toFixed(2);
  const iconMarkup = renderIcon(link.icon || link.name, {
    x: 27,
    y: 30,
    size: 24,
    color: colors.squares[4],
  });

  const handleSize = link.handle.length > 20 ? 10.2 : 11.5;

  const css = `
@keyframes btnPop {
  0% { opacity: 0; transform: scale(0.75); }
  5% { opacity: 1; transform: scale(1.06); }
  8%, 83% { opacity: 1; transform: scale(1); }
  89%, 100% { opacity: 0; transform: scale(0.75); }
}
.lk-el {
  animation: btnPop 10s ease-out infinite backwards;
}
  `;

  const body = `
    <g class="sq-anim lk-el" style="animation-delay:${delay}s">
      <rect x="16" y="19" width="46" height="46" rx="10" fill="${colors.squares[0]}" stroke="${colors.border}" stroke-width="1"/>
      ${iconMarkup}
    </g>
    <g class="sq-anim lk-el" style="animation-delay:${(index * 0.15 + 0.08).toFixed(2)}s">
      <text x="74" y="38" font-size="15.5" font-weight="700" fill="${colors.text}">${esc(link.name)}</text>
      <text x="74" y="57" font-size="${handleSize}" font-weight="400" fill="${colors.secondary}">${esc(link.handle)}</text>
      <rect x="272" y="16" width="10" height="10" rx="2.5" fill="${colors.squares[4]}"/>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    label: `${link.name}: ${link.handle}`,
    regularText: link.handle,
    boldText: link.name,
    css,
    body,
    colors,
  });
}

/**
 * 9. FOOTER CARD (1280 x 104)
 */
export async function renderFooterCard({ colors }) {
  const width = 1280;
  const height = 104;
  const cmd = '$ git push origin main';
  const doneText = 'Everything up-to-date';

  const barCount = 30;
  const sq = 14;
  const gap = 4;
  const pitch = sq + gap;
  const bx0 = 365;
  const by = 45;

  const barRects = [];
  for (let i = 0; i < barCount; i++) {
    const x = bx0 + i * pitch;
    const lvl = 1 + Math.min(3, Math.floor((i / barCount) * 4));
    const delay = (0.3 + i * 0.045).toFixed(2);
    barRects.push(
      `<rect x="${x}" y="${by}" width="${sq}" height="${sq}" rx="3.5" fill="${colors.squares[0]}"/>`,
      `<rect class="sq-anim f-sq" x="${x}" y="${by}" width="${sq}" height="${sq}" rx="3.5" fill="${colors.squares[lvl]}" style="animation-delay:${delay}s"/>`
    );
  }

  const css = `
@keyframes fBarPop {
  0% { opacity: 0; transform: scale(0.25); }
  4% { opacity: 1; transform: scale(1.12); }
  7%, 82% { opacity: 1; transform: scale(1); }
  88%, 100% { opacity: 0; transform: scale(0.25); }
}
.f-sq {
  animation: fBarPop 11s ease-out infinite backwards;
}
@keyframes fDone {
  0% { opacity: 0; transform: translateX(-6px); }
  5%, 80% { opacity: 1; transform: translateX(0); }
  86%, 100% { opacity: 0; }
}
.f-done {
  animation: fDone 11s ease-out infinite backwards;
  animation-delay: 1.7s;
}
  `;

  const body = `
    <rect x="34" y="45" width="12" height="12" rx="3" fill="${colors.squares[4]}"/>
    <text x="58" y="57" font-size="15.5" font-weight="700" fill="${colors.text}">${esc(cmd)}</text>
    <g>${barRects.join('')}</g>
    <g class="f-done">
      <rect x="1044" y="46" width="10" height="10" rx="2.5" fill="${colors.squares[4]}"/>
      <text x="1244" y="57" font-size="15" font-weight="700" text-anchor="end" fill="${colors.squares[4]}">${esc(doneText)}</text>
    </g>
  `;

  return wrapSvg({
    width,
    height,
    label: `${cmd} — ${doneText}`,
    regularText: cmd + doneText,
    boldText: cmd + doneText,
    css,
    body,
    colors,
  });
}
