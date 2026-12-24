// Writes public/photos/credits.html, the credit page for the live map's photos.
// Run after changing src/railmap/core/photographs.json: node scripts/photo-credits.mjs
import fs from 'node:fs'
import path from 'node:path'

const root = path.join(import.meta.dirname, '..')
const photos = JSON.parse(fs.readFileSync(path.join(root, 'src/railmap/core/photographs.json'), 'utf8'))
const esc = (v) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const licence = (v) => {
  if (v === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0/'
  const [, kind, version] = v.split(' ')
  return `https://creativecommons.org/licenses/${kind.toLowerCase()}/${version}/`
}
const cards = Object.entries(photos)
  .sort(([, a], [, b]) => a.caption.localeCompare(b.caption))
  .map(
    ([id, p]) => `<li id="${id}"><a href="/photos/${id}.webp"><img src="/photos/thumb/${id}.webp" alt="" loading="lazy"></a>
<div><b>${esc(p.caption)}</b><span>${p.license === 'CC0' ? '' : '© '}${esc(p.author)}</span>
<span><a href="${esc(p.url)}">Original</a> · <a href="${licence(p.license)}">${p.license}</a>${p.credit ? ` · <a href="${esc(p.credit)}">Source</a>` : ''}</span></div></li>`,
  )
  .join('\n')
fs.writeFileSync(
  path.join(root, 'public/photos/credits.html'),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Photo credits · Safarnama</title>
<link rel="icon" href="/safarnama-favicon.png">
<style>
:root{color-scheme:light dark;--bg:#fff;--ink:#172839;--muted:#5b6d80;--line:#e3e9ef;--blue:#1066df}
@media(prefers-color-scheme:dark){:root{--bg:#101c2b;--ink:#f0f6ff;--muted:#a3b7d1;--line:#2b4058;--blue:#71b6ff}}
body{margin:0;padding:28px 20px 60px;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,sans-serif}
main{max-width:1100px;margin:auto}h1{font-size:26px;margin:18px 0 6px}p{color:var(--muted);max-width:68ch;margin:0 0 22px}
a{color:var(--blue)}ul{list-style:none;margin:0;padding:0;display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))}
li{display:flex;gap:12px;border:1px solid var(--line);border-radius:12px;padding:10px;scroll-margin:20px}li:target{outline:3px solid var(--blue)}
img{display:block;width:96px;height:80px;object-fit:cover;border-radius:8px}li div{min-width:0;font-size:13px;overflow-wrap:anywhere}li b,li span{display:block}li span{color:var(--muted)}
</style>
</head>
<body><main>
<a href="/?page=map">← Live map</a>
<h1>Photo credits</h1>
<p>These ${Object.keys(photos).length} photographs come from Wikimedia Commons. They were resized and compressed for this site, and some are cropped on screen. Each one keeps its own licence, including the resized copies. The photographers do not endorse Safarnama.</p>
<ul>
${cards}
</ul>
</main></body>
</html>
`,
)
