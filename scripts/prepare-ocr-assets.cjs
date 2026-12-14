const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'public/ocr');
fs.mkdirSync(path.join(target, 'core'), { recursive: true });
fs.mkdirSync(path.join(target, 'lang'), { recursive: true });
const packageRoot = name => path.dirname(require.resolve(`${name}/package.json`, { paths: [root] }));
fs.copyFileSync(path.join(packageRoot('tesseract.js'), 'dist/worker.min.js'), path.join(target, 'worker.min.js'));
for (const file of fs.readdirSync(packageRoot('tesseract.js-core'))) {
  if (/\.(js|wasm)$/.test(file)) fs.copyFileSync(path.join(packageRoot('tesseract.js-core'), file), path.join(target, 'core', file));
}
fs.copyFileSync(path.join(packageRoot('@tesseract.js-data/eng'), '4.0.0_best_int/eng.traineddata.gz'), path.join(target, 'lang/eng.traineddata.gz'));
fs.copyFileSync(path.join(packageRoot('pdfjs-dist'), 'build/pdf.worker.min.mjs'), path.join(target, 'pdf.worker.min.mjs'));
