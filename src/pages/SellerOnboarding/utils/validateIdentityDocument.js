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
async function recognize(input, mode = '11') {
  const worker = await getWorker();
  await worker.setParameters({ tessedit_pageseg_mode: mode });
  const result = await worker.recognize(input, { rotateAuto: true });
  return result.data.text;
}
async function recognizeImage(file, field, identity) {
  let text;
  try { text = await recognize(file); }
  catch { throw new Error('Unable to read this document. Upload a clear English/bilingual card image or an unlocked PDF, then retry.'); }
  try {
    validateIdentityDocumentText(text, field, identity);
    return text;
  } catch (validationError) {
    // Sparse-text OCR can miss the heading on bilingual cards. Retry an
    // enlarged grayscale image as a text block, with the same validation.
    const url = URL.createObjectURL(file);
    const canvas = document.createElement('canvas');
    let finalValidationError = validationError;
    try {
      const image = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = url;
      });
      const scale = Math.min(2, 3000 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.filter = 'grayscale(1) contrast(1.2)';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const retryText = await recognize(canvas, '6');
      if (field === 'panDocumentFile') {
        // The PAN line is small and commonly surrounded by bilingual text and
        // a QR code. Read the central-left identity strip separately so OCR
        // does not miss a number that is visible on the card.
        const panCrop = document.createElement('canvas');
        try {
          panCrop.width = Math.round(canvas.width * 0.62);
          panCrop.height = Math.round(canvas.height * 0.42);
          panCrop.getContext('2d').drawImage(
            canvas,
            Math.round(canvas.width * 0.12),
            Math.round(canvas.height * 0.32),
            panCrop.width,
            panCrop.height,
            0,
            0,
            panCrop.width,
            panCrop.height,
          );
          const panLineText = await recognize(panCrop, '7');
          const focusedText = `${text}\n${retryText}\n${panLineText}`;
          try {
            validateIdentityDocumentText(focusedText, field, identity);
            return focusedText;
          } catch (panValidationError) {
            finalValidationError = panValidationError;
            throw panValidationError;
          }
        } finally {
          panCrop.width = panCrop.height = 0;
        }
      }
      try {
        validateIdentityDocumentText(retryText, field, identity);
        return retryText;
      } catch (retryValidationError) {
        finalValidationError = retryValidationError;
        if (field !== 'aadhaarFrontFile') throw retryValidationError;
      }
      // Photos, QR codes and bilingual text can confuse whole-card layout
      // detection. Read the front's heading, identity area and number strip
      // separately, then apply the original rules to the extracted text.
      const regions = [
        [0, 0, 1, 0.28, '6'],
        [0.27, 0.2, 0.73, 0.4, '11'],
        [0.15, 0.68, 0.65, 0.22, '6'],
      ];
      const parts = [];
      for (const [x, y, width, height, mode] of regions) {
        const crop = document.createElement('canvas');
        try {
          crop.width = Math.round(canvas.width * width);
          crop.height = Math.round(canvas.height * height);
          crop.getContext('2d').drawImage(canvas,
            Math.round(canvas.width * x), Math.round(canvas.height * y), crop.width, crop.height,
            0, 0, crop.width, crop.height);
          parts.push(await recognize(crop, mode));
        } finally { crop.width = crop.height = 0; }
      }
      const regionText = parts.join('\n');
      validateIdentityDocumentText(regionText, field, identity);
      return regionText;
    } catch (retryError) {
      // Preserve a specific validation error rather than hiding it behind a
      // generic read failure when the browser cannot prepare the retry.
      throw finalValidationError;
    } finally {
      URL.revokeObjectURL(url);
      canvas.width = canvas.height = 0;
    }
  }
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
    if (file.type !== 'application/pdf') {
      await recognizeImage(file, field, identity);
      return;
    }
    let text;
    try { text = await extractText(file, field, identity); }
    catch { throw new Error('Unable to read this document. Upload a clear English/bilingual card image or an unlocked PDF, then retry.'); }
    validateIdentityDocumentText(text, field, identity);
  });
  queue = task.catch(() => {});
  return task;
};
