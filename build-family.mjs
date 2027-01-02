// 家族用アプリのビルド：src/family を束ねて dist-family/ に出す（MYME の dist/ とは別。MYME の公開では動かない）
//   node build-family.mjs
// 名前とアドレスは src/family/app.json の1か所だけ。
import * as esbuild from 'esbuild';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const DIST = 'dist-family';
const app = JSON.parse(readFileSync('src/family/app.json', 'utf8'));
rmSync(DIST, { recursive: true, force: true });
mkdirSync(join(DIST, 'assets'), { recursive: true });

const result = await esbuild.build({
  entryPoints: { app: 'src/family/main.tsx' },
  bundle: true,
  minify: true,
  format: 'esm',
  target: ['es2020', 'safari15'],
  jsx: 'automatic',
  outdir: join(DIST, 'assets'),
  entryNames: '[name]-[hash]',
  metafile: true,
  logLevel: 'warning',
  define: { 'process.env.NODE_ENV': '"production"', __BUILD_TIME__: '""' },
});

// MYME の日記・お金・からだなどの部品が、まちがって混ざっていないか。使ってよいものだけを並べ、ほかが入ったら止める
const OK = [
  /^node_modules\//,
  /^src\/family\//,
  /^src\/auth\/AuthContext\.tsx$/,
  /^src\/components\/growth\//,
  /^src\/components\/(ask\/AskInput|ai\/RichText|home\/parts)\.tsx$/,
  /^src\/components\/(FullPage\.tsx|PickChip\.tsx|PillSwitch\.tsx|uiStyles\.ts)$/,
  /^src\/components\/hibi\/(PhotoPager\.tsx|usePhotoGestures\.ts|photoHandoff\.ts)$/,
  /^src\/components\/kiroku\/(common\.ts|RecordFields\.tsx)$/,
  /^src\/config\.ts$/,
  /^src\/domain\/(growth|lookBack|models|shotDate|photoZoom|videoSound)\.ts$/,
  /^src\/hooks\/(useBackClose|useSwipeDays|sideScroll|useKeyboardViewport|useKeyboardClass)\.ts$/,
  /^src\/index\.css$/,
  /^src\/infrastructure\/firebaseClient\.ts$/,
  /^src\/utils\/(dateUtils|id|image|pageZoom|videoStream)\.ts$/,
];
const extra = Object.keys(result.metafile.inputs).filter((f) => !OK.some((r) => r.test(f)));
if (extra.length > 0) throw new Error(`家族用アプリに、入れるはずのないものが混ざっている：\n${extra.join('\n')}`);

const outputs = Object.keys(result.metafile.outputs).map((p) => relative(DIST, p).replaceAll('\\', '/'));
const js = outputs.find((p) => p.endsWith('.js'));
const css = outputs.find((p) => p.endsWith('.css'));
cpSync('src/family/public', DIST, { recursive: true });
writeFileSync(join(DIST, 'index.html'), readFileSync('src/family/index.html', 'utf8').replaceAll('%NAME%', app.name).replace('%JS%', js).replace('%CSS%', css));
writeFileSync(
  join(DIST, 'app.webmanifest'),
  JSON.stringify({
    id: '/', name: app.name, short_name: app.name, description: app.tagline, lang: 'ja', start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#0d0c0b', theme_color: '#0d0c0b',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }),
);
writeFileSync(join(DIST, 'robots.txt'), 'User-agent: *\nDisallow: /\n');

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
const files = walk(DIST).map((p) => relative(DIST, p).replaceAll('\\', '/')).filter((p) => p !== 'robots.txt').sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(DIST, f)));
const version = hash.digest('hex').slice(0, 10);
const sw = readFileSync('src/sw.template.js', 'utf8').replaceAll('__VERSION__', version).replaceAll('__PRECACHE__', JSON.stringify(['./', ...files.map((f) => `./${f}`)]));
new Function(sw);
writeFileSync(join(DIST, 'sw.js'), sw);
console.log(`built ${js} (${Math.round(statSync(join(DIST, js)).size / 1024)}KB) sw ${version}`);
