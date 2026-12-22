import { build } from 'esbuild'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// --silent (or a missing assets/bgm.mp3) leaves the soundtrack out, for copies that must not redistribute the song
const song = path.join(root, 'assets/bgm.mp3'), silent = process.argv.includes('--silent') || !fs.existsSync(song), mute = { name: 'mute', setup(b) { b.onResolve({ filter: /bgm\.mp3$/ }, () => ({ path: 'bgm', namespace: 'mute' })); b.onLoad({ filter: /.*/, namespace: 'mute' }, () => ({ contents: '', loader: 'text' })); } };
const r = await build({ plugins: silent ? [mute] : [], entryPoints: [path.join(root, 'src/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none', loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.m4a': 'dataurl', '.mp3': 'dataurl' }, logLevel: 'warning' });
const js = r.outputFiles[0].text.replace(/<\/script/g, '<\\/script');
const html = fs.readFileSync(path.join(root, 'src/index.html'), 'utf8').replace('/*BUNDLE*/', () => js);
fs.writeFileSync(path.join(root, 'index.html'), html); console.log('index.html', (html.length / 1e6).toFixed(2), 'MB', silent ? '(no music)' : '');
