import { validateIdentityDocumentText } from './identityDocumentRules';

let workerPromise;
let queue = Promise.resolve();
const base = `${process.env.PUBLIC_URL || ''}/ocr`;
async function getWorker() {
  if (!workerPromise) {
    workerPromise = import('tesseract.js').then(({ createWorker }) => createWorker('eng', 1, {
      workerPath: `${base}/worker.min.js`, corePath: `${base}/core`, langPath: `${base}/lang`,
    })).then(async worker => {
      await worker.setParameters({ tessedit_pageseg_mode: '11' });
      return worker;
    }).catch(error => { workerPromise = null; throw error; });
  }
  return workerPromise;
}
async function recognize(input) {
  const worker = await getWorker();
  const result = await worker.recognize(input, { rotateAuto: true });
  return result.data.text;
}
async function extractText(file, field, identity) {
  if (file.type !== 'application/pdf') return recognize(file);
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = `${base}/pdf.worker.min.mjs`;
  const loading = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false });
  const pdf = await loading.promise;
  try {
    if (pdf.numPages > 2) throw new Error('Upload a card image or PDF containing at most two pages.');
    let text = '';
    for (let index = 1; index <= pdf.numPages; index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      const pageText = content.items.map(item => item.str || '').join(' ');
      text += `\n${pageText}`;
      try { validateIdentityDocumentText(text, field, identity); return text; } catch { /* Scan PDFs or incomplete text need OCR. */ }
      const viewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 2400 / Math.max(viewport.width, viewport.height));
      const renderViewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(renderViewport.width);
      canvas.height = Math.ceil(renderViewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport: renderViewport }).promise;
      text += `\n${await recognize(canvas)}`;
      canvas.width = canvas.height = 0;
      try { validateIdentityDocumentText(text, field, identity); return text; } catch { /* Check remaining page. */ }
    }
    return text;
  } finally { await pdf.destroy(); }
}
export const validateIdentityDocument = (file, field, identity) => {
  if (!['panDocumentFile', 'aadhaarFrontFile', 'aadhaarBackFile'].includes(field)) return Promise.resolve();
  const task = queue.then(async () => {
    let text;
    try { text = await extractText(file, field, identity); }
    catch { throw new Error('Unable to read this document. Upload a clear English/bilingual card image or an unlocked PDF, then retry.'); }
    validateIdentityDocumentText(text, field, identity);
  });
  queue = task.catch(() => {});
  return task;
};
