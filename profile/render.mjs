import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPortraitGrid } from './lib/portrait.mjs';
import {
  buildFallbackGithubData,
  esc,
  renderAboutCard,
  renderHeaderCard,
  renderLanguagesCard,
  renderLinkCard,
  renderProjectCard,
  renderProjectsHeadingCard,
  renderStackCard,
  renderStatsCard,
  renderStreakCard,
  slugify,
} from './lib/cards.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_PATH = path.join(__dirname, 'data', 'github.json');
const CARDS_DIR = path.join(__dirname, 'cards');
const README_PATH = path.join(ROOT, 'README.md');

const DEFAULT_COLORS = {
  light: {
    card: '#FBF3EC',
    border: '#EAD3CC',
    text: '#1E0B0C',
    secondary: '#7A5E5A',
    squares: ['#F1E2DD', '#F7C6BF', '#F08A80', '#E1141A', '#9A0B10'],
  },
  dark: {
    card: '#140A0B',
    border: '#2E1A1C',
    text: '#FBF3EC',
    secondary: '#A98F8B',
    squares: ['#24100F', '#5A0D12', '#9A1218', '#E1141A', '#FF5A5E'],
  },
};

function pictureTag({ darkSrc, lightSrc, alt, width }) {
  return [
    '<picture>',
    `<source media="(prefers-color-scheme: dark)" srcset="${darkSrc}">`,
    `<source media="(prefers-color-scheme: light)" srcset="${lightSrc}">`,
    `<img alt="${esc(alt)}" src="${lightSrc}" width="${width}">`,
    '</picture>',
  ].join('');
}

function linkedPictureTag({ href, darkSrc, lightSrc, alt, width }) {
  return `<a href="${esc(href)}">${pictureTag({ darkSrc, lightSrc, alt, width })}</a>`;
}

function buildReadme({ config, projectCards, linkCards }) {
  const full = (name, alt) =>
    `<p align="center">\n  ${pictureTag({
      darkSrc: `profile/cards/${name}-dark.svg`,
      lightSrc: `profile/cards/${name}-light.svg`,
      alt,
      width: '100%',
    })}\n</p>`;

  const statsLangPair = `<p align="center">\n  ${pictureTag({
    darkSrc: 'profile/cards/stats-dark.svg',
    lightSrc: 'profile/cards/stats-light.svg',
    alt: `${config.name}'s GitHub stats: commits, pull requests, issues, stars, and repositories`,
    width: '49%',
  })} ${pictureTag({
    darkSrc: 'profile/cards/languages-dark.svg',
    lightSrc: 'profile/cards/languages-light.svg',
    alt: `${config.name}'s top programming languages as a 10x10 percentage grid`,
    width: '49%',
  })}\n</p>`;

  const projectRows = [];
  for (let i = 0; i < projectCards.length; i += 2) {
    const pair = projectCards.slice(i, i + 2).map((p) =>
      linkedPictureTag({
        href: p.url,
        darkSrc: `profile/cards/${p.fileBase}-dark.svg`,
        lightSrc: `profile/cards/${p.fileBase}-light.svg`,
        alt: `${p.name} (${p.language}) — ${p.description}`,
        width: '49%',
      })
    );
    projectRows.push(`<p align="center">\n  ${pair.join(' ')}\n</p>`);
  }

  const linkRow = `<p align="center">\n  ${linkCards
    .map((l) =>
      linkedPictureTag({
        href: l.url,
        darkSrc: `profile/cards/${l.fileBase}-dark.svg`,
        lightSrc: `profile/cards/${l.fileBase}-light.svg`,
        alt: `${l.name}: ${l.handle}`,
        width: '23%',
      })
    )
    .join(' ')}\n</p>`;

  return [
    full('header', `${config.name} — ${config.role} (${config.location})`),
    full('about', `About ${config.name} as a git commit history graph`),
    full('stack', `${config.name}'s technology stack`),
    statsLangPair,
    full('streak', `${config.name}'s annual GitHub contribution graph and streaks`),
    full('projects-heading', 'Featured projects'),
    ...projectRows,
    linkRow,
    '',
  ].join('\n\n');
}

async function main() {
  const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  const colorsByMode = {
    light: config.colors?.light ?? DEFAULT_COLORS.light,
    dark: config.colors?.dark ?? DEFAULT_COLORS.dark,
  };

  let githubData;
  if (fs.existsSync(DATA_PATH)) {
    githubData = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    console.log('Loaded GitHub metrics from profile/data/github.json');
  } else {
    githubData = buildFallbackGithubData(config.username);
    console.log('profile/data/github.json not found; using fallback metrics for local render.');
  }

  const photoPath = path.resolve(ROOT, config.photo || 'profile/avatar.jpeg');
  const portraitGrid = await buildPortraitGrid(photoPath, config.photoCrop ?? null);

  fs.mkdirSync(CARDS_DIR, { recursive: true });
  // Clean old SVGs so stale renamed cards don't linger
  for (const entry of fs.readdirSync(CARDS_DIR)) {
    if (entry.endsWith('.svg')) {
      fs.unlinkSync(path.join(CARDS_DIR, entry));
    }
  }

  const projects = (config.projects ?? []).map((p, idx) => ({
    ...p,
    fileBase: `project-${idx + 1}-${slugify(p.name)}`,
  }));

  const links = (config.links ?? []).map((l) => ({
    ...l,
    fileBase: `link-${slugify(l.name)}`,
  }));

  const writtenFiles = [];
  const writeCard = (name, mode, svg) => {
    const file = path.join(CARDS_DIR, `${name}-${mode}.svg`);
    fs.writeFileSync(file, svg, 'utf8');
    writtenFiles.push(file);
  };

  for (const mode of ['light', 'dark']) {
    const colors = colorsByMode[mode];

    writeCard(
      'header',
      mode,
      await renderHeaderCard({ config, portraitGrid, mode, colors })
    );
    writeCard('about', mode, await renderAboutCard({ config, colors }));
    writeCard('stack', mode, await renderStackCard({ config, colors, mode }));
    writeCard('stats', mode, await renderStatsCard({ stats: githubData.stats, colors }));
    writeCard(
      'languages',
      mode,
      await renderLanguagesCard({ languages: githubData.languages, colors, mode })
    );
    writeCard(
      'streak',
      mode,
      await renderStreakCard({ calendar: githubData.calendar, colors, mode })
    );
    writeCard(
      'projects-heading',
      mode,
      await renderProjectsHeadingCard({ config, colors })
    );

    for (let i = 0; i < projects.length; i++) {
      writeCard(
        projects[i].fileBase,
        mode,
        await renderProjectCard({ project: projects[i], index: i, colors })
      );
    }

    for (let i = 0; i < links.length; i++) {
      writeCard(
        links[i].fileBase,
        mode,
        await renderLinkCard({ link: links[i], index: i, colors })
      );
    }
  }

  const readme = buildReadme({ config, projectCards: projects, linkCards: links });
  fs.writeFileSync(README_PATH, readme, 'utf8');

  console.log(`Rendered ${writtenFiles.length} SVG cards into profile/cards/ and updated README.md.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
