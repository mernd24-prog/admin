import { validateIdentityDocument } from './validateIdentityDocument';
import { createWorker } from 'tesseract.js';

jest.mock('tesseract.js', () => ({ createWorker: jest.fn() }));
const identity = { aadhaarNumber: '234567890123' };
const valid = 'Government of India DOB 01/01/1990 Female 2345 6789 0123';
const file = new File(['image'], 'card.jpg', { type: 'image/jpeg' });
const worker = { setParameters: jest.fn().mockResolvedValue(undefined), recognize: jest.fn() };
let revoke, context;
beforeEach(() => {
  createWorker.mockResolvedValue(worker);
  worker.setParameters.mockResolvedValue(undefined);
  worker.recognize.mockReset();
  worker.setParameters.mockClear();
  URL.createObjectURL = jest.fn(() => 'blob:card');
  revoke = URL.revokeObjectURL = jest.fn();
  context = { fillRect: jest.fn(), drawImage: jest.fn() };
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
  jest.spyOn(window, 'Image').mockImplementation(() => {
    const image = { naturalWidth: 1000, naturalHeight: 700 };
    Object.defineProperty(image, 'src', { set: () => Promise.resolve().then(() => image.onload()) });
    return image;
  });
});
afterEach(() => jest.restoreAllMocks());
test('readable cards use one OCR pass', async () => {
  worker.recognize.mockResolvedValueOnce({ data: { text: valid } });
  await validateIdentityDocument(file, 'aadhaarFrontFile', identity);
  expect(worker.recognize).toHaveBeenCalledTimes(1);
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});
test('missed authority heading retries enlarged grayscale text-block OCR', async () => {
  worker.recognize.mockResolvedValueOnce({ data: { text: 'DOB Female 2345 6789 0123' } })
    .mockResolvedValueOnce({ data: { text: valid } });
  await validateIdentityDocument(file, 'aadhaarFrontFile', identity);
  expect(worker.recognize).toHaveBeenCalledTimes(2);
  expect(worker.setParameters).toHaveBeenLastCalledWith({ tessedit_pageseg_mode: '6' });
  expect(context.filter).toBe('grayscale(1) contrast(1.2)');
  expect(revoke).toHaveBeenCalledWith('blob:card');
});
test('mismatching documents remain rejected after retry and next job restores sparse OCR', async () => {
  worker.recognize.mockResolvedValue({ data: { text: 'UIDAI DOB Female 3456 7890 1234' } });
  await expect(validateIdentityDocument(file, 'aadhaarFrontFile', identity)).rejects.toThrow(/does not match/);
  expect(revoke).toHaveBeenCalled();
  worker.recognize.mockResolvedValueOnce({ data: { text: valid } });
  await validateIdentityDocument(file, 'aadhaarFrontFile', identity);
  expect(worker.setParameters).toHaveBeenLastCalledWith({ tessedit_pageseg_mode: '11' });
});
test('unrelated images remain rejected after whole-card and regional scans', async () => {
  worker.recognize.mockResolvedValue({ data: { text: 'Sam Global' } });
  await expect(validateIdentityDocument(file, 'aadhaarFrontFile', identity)).rejects.toThrow(/clear Aadhaar front/);
  expect(worker.recognize).toHaveBeenCalledTimes(5);
});

 test('front reads authority, identity and number separately when both whole-card scans miss heading', async () => {
  worker.recognize.mockResolvedValueOnce({ data: { text: 'DOB Female' } })
    .mockResolvedValueOnce({ data: { text: 'DOB Female' } })
    .mockResolvedValueOnce({ data: { text: 'Government of India' } })
    .mockResolvedValueOnce({ data: { text: 'DOB 01/01/1990 Female' } })
    .mockResolvedValueOnce({ data: { text: '2345 6789 0123' } });
  await validateIdentityDocument(file, 'aadhaarFrontFile', identity);
  expect(worker.recognize).toHaveBeenCalledTimes(5);
  expect(context.drawImage).toHaveBeenCalledTimes(4);
  expect(revoke).toHaveBeenCalled();
});
