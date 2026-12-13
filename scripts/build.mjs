// Compila el juego a una sola página.
//   npm run build      -> www/  (para la app Android: fuentes incluidas, funciona sin conexión)
//   npm run build:web  -> dist/ (página única con Google Fonts, para probar en el navegador)
import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';

const web = process.argv.includes('--web');
const out = web ? 'dist' : 'www';
const r = await build({ entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife', target: 'es2020', write: false });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
let html = fs.readFileSync('src/index.html', 'utf8').replace('/*BUNDLE*/', () => js);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

if (!web) {
  // fuentes locales en lugar de Google Fonts
  const fonts = [
    ['barlow-condensed', 'Barlow Condensed', [500, 600, 700, 800]],
    ['barlow', 'Barlow', [500, 600, 700]],
  ];
  fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
  let css = '';
  for (const [pkg, family, weights] of fonts) for (const w of weights) {
    const file = `${pkg}-latin-${w}-normal.woff2`;
    fs.copyFileSync(`node_modules/@fontsource/${pkg}/files/${file}`, path.join(out, 'fonts', file));
    css += `@font-face{font-family:'${family}';font-weight:${w};font-style:normal;font-display:swap;src:url(fonts/${file}) format('woff2')}\n`;
  }
  html = html.replace(/<link rel="preconnect"[^>]*>\s*/g, '').replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, `<style>\n${css}</style>`);
}
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log(`${out}/index.html`, html.length, 'bytes');
