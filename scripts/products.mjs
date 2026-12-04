// Builds one shareable page per product (p/<id>.html) so WhatsApp shows the product photo in the chat.
// Run: node scripts/products.mjs && python3 scripts/og.py
import fs from "node:fs";
const html = fs.readFileSync("index.html", "utf8");
const grab = name => { const a = html.indexOf(`const ${name}=`); const b = html.indexOf("\n};", a) > -1 && name === "STANDS" ? html.indexOf("\n};", a) + 3 : html.indexOf("\n];", a) + 3;
  return Function(`"use strict";return (${html.slice(a + name.length + 7, b - 1)})`)(); };
const STANDS = grab("STANDS"), PIECES = grab("PIECES");
const SITE = "https://uc-luxury.vercel.app";
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ngn = n => n == null ? "Price on request" : "₦" + n.toLocaleString("en-NG");
fs.mkdirSync("p", { recursive: true });
for (const p of PIECES) {
  const title = `${p.sample ? "" : p.brand + " "}${p.n} in ${p.v}`;
  const desc = p.sample ? `Sample piece · ${STANDS[p.cat].t} · coming soon at UC Luxury` : `${ngn(p.p)} · ${STANDS[p.cat].t} · UC Luxury`;
  fs.writeFileSync(`p/${p.id}.html`, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · UC Luxury</title>
<meta property="og:type" content="product"><meta property="og:site_name" content="UC Luxury">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}/img/og/${p.id}.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="${SITE}/p/${p.id}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url=/#p=${p.id}">
<style>body{margin:0;background:#2a1a10;color:#f7eddd;font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;text-align:center}img{max-width:min(90vw,600px)}a{color:#e7c27a}</style>
</head><body><main><img src="/img/og/${p.id}.jpg" alt="${esc(title)}"><h1>${esc(title)}</h1><p>${esc(desc)}</p><p><a href="/#p=${p.id}">View it in the boutique</a></p></main></body></html>`);
}
fs.writeFileSync("scripts/pieces.json", JSON.stringify(PIECES.map(p => ({ id: p.id, img: p.imgs[0], sample: !!p.sample, t: `${p.sample ? "" : p.brand + " "}${p.n}`, v: p.v, price: ngn(p.p) }))));
console.log(PIECES.length, "product pages");
