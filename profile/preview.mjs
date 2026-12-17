import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const README_PATH = path.join(ROOT, 'README.md');
const PORT = Number(process.env.PORT || 4173);

function renderThemeBody(readmeHtml, mode) {
  // Replace each <picture>...</picture> with the selected theme's <img> so both
  // light and dark previews can be inspected side-by-side regardless of OS theme.
  return readmeHtml.replace(/<picture>([\s\S]*?)<\/picture>/g, (_, inner) => {
    const srcMatch = inner.match(
      new RegExp(`<source[^>]*prefers-color-scheme:\\s*${mode}[^>]*srcset="([^"]+)"`, 'i')
    );
    const imgMatch = inner.match(/<img\b[^>]*>/i);
    if (!imgMatch) return '';
    let imgTag = imgMatch[0];
    if (srcMatch?.[1]) {
      imgTag = imgTag.replace(/src="[^"]+"/, `src="/${srcMatch[1]}"`);
    }
    return imgTag;
  });
}

function buildPreviewHtml() {
  const readmeRaw = fs.readFileSync(README_PATH, 'utf8');
  const lightBody = renderThemeBody(readmeRaw, 'light');
  const darkBody = renderThemeBody(readmeRaw, 'dark');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>GitHub Profile Cards Preview — muazpathan</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
      background: #16181d;
      color: #e6edf3;
    }
    header {
      position: sticky;
      top: 0;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 24px;
      background: rgba(22, 24, 29, 0.94);
      backdrop-filter: blur(8px);
      border-bottom: 1px solid #30363d;
    }
    header h1 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      letter-spacing: 0.02em;
    }
    .controls {
      display: flex;
      gap: 8px;
    }
    button {
      border: 1px solid #30363d;
      background: #21262d;
      color: #e6edf3;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    button.active {
      background: #e1141a;
      border-color: #e1141a;
      color: #fff;
    }
    main {
      padding: 28px 16px 64px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 32px;
    }
    .gh-shell {
      width: 100%;
      max-width: 960px;
      border-radius: 10px;
      overflow: hidden;
      border: 1px solid #30363d;
    }
    .gh-shell.hidden {
      display: none;
    }
    .gh-shell-bar {
      padding: 10px 16px;
      font-size: 12px;
      font-weight: 600;
      display: flex;
      justify-content: space-between;
      border-bottom: 1px solid;
    }
    .gh-light .gh-shell-bar {
      background: #f6f8fa;
      color: #1f2328;
      border-color: #d0d7de;
    }
    .gh-dark .gh-shell-bar {
      background: #161b22;
      color: #e6edf3;
      border-color: #30363d;
    }
    .gh-readme {
      padding: 24px 32px;
    }
    .gh-light .gh-readme {
      background: #ffffff;
    }
    .gh-dark .gh-readme {
      background: #0d1117;
    }
    .readme-inner {
      width: 100%;
      max-width: 896px;
      margin: 0 auto;
    }
    .readme-inner p {
      margin: 0 0 14px;
      line-height: 1.4;
    }
    .readme-inner p:last-child {
      margin-bottom: 0;
    }
    .readme-inner img {
      display: inline-block;
      vertical-align: middle;
      height: auto;
      max-width: 100%;
    }
    .readme-inner a {
      text-decoration: none;
    }
  </style>
</head>
<body>
  <header>
    <h1>muazpathan / README.md — GitHub Width Preview (896px)</h1>
    <div class="controls">
      <button type="button" data-view="both" class="active">Both (Light &amp; Dark)</button>
      <button type="button" data-view="light">Light Only</button>
      <button type="button" data-view="dark">Dark Only</button>
    </div>
  </header>
  <main>
    <section class="gh-shell gh-light" id="panel-light">
      <div class="gh-shell-bar">
        <span>GitHub Light Mode</span>
        <span>README width: 896px</span>
      </div>
      <div class="gh-readme">
        <div class="readme-inner">${lightBody}</div>
      </div>
    </section>

    <section class="gh-shell gh-dark" id="panel-dark">
      <div class="gh-shell-bar">
        <span>GitHub Dark Mode</span>
        <span>README width: 896px</span>
      </div>
      <div class="gh-readme">
        <div class="readme-inner">${darkBody}</div>
      </div>
    </section>
  </main>
  <script>
    const buttons = document.querySelectorAll('button[data-view]');
    const light = document.getElementById('panel-light');
    const dark = document.getElementById('panel-dark');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        buttons.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const view = btn.dataset.view;
        light.classList.toggle('hidden', view === 'dark');
        dark.classList.toggle('hidden', view === 'light');
      });
    });
  </script>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/' || urlPath === '/index.html') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    res.end(buildPreviewHtml());
    return;
  }

  if (urlPath.startsWith('/profile/cards/') && urlPath.endsWith('.svg')) {
    const safeName = path.basename(urlPath);
    const filePath = path.join(ROOT, 'profile', 'cards', safeName);
    if (fs.existsSync(filePath)) {
      res.writeHead(200, {
        'Content-Type': 'image/svg+xml; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview server running at http://127.0.0.1:${PORT}`);
});
