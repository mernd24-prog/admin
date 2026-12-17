export const validateIdentityDocumentText = (text, field, { panNumber = '', aadhaarNumber = '' } = {}) => {
  const normalized = String(text || '').toUpperCase().replace(/[^A-Z0-9\s*/:-]/g, ' ');
  const compact = normalized.replace(/[^A-Z0-9]/g, '');
  if (field === 'panDocumentFile') {
    const pans = compact.match(/[A-Z]{5}[0-9]{4}[A-Z]/g) || [];
    const heading = /INCOME\s*TAX|PERMANENT\s*ACCOUNT|INCOMETAX|GOVERNMENT\s*OF\s*INDIA|GOVTOFINDIA/.test(normalized) || compact.includes('INCOMETAX') || compact.includes('GOVTOFINDIA');
    if (!pans.length) throw new Error('PAN number could not be read. Upload a sharper PAN card image.');
    if (!heading) throw new Error('Upload the PAN card showing Income Tax Department or Government of India. Logos and unrelated images are not accepted.');
    const expected = panNumber.toUpperCase();
    // OCR can misread one character on low-quality/vernacular cards. Keep the
    // document heading and PAN structure checks, while allowing one OCR typo.
    const closeEnough = pans.some(candidate => candidate.split('').reduce((count, char, index) => count + (char !== expected[index] ? 1 : 0), 0) <= 1);
    if (!closeEnough) throw new Error('PAN card number does not match the PAN entered in the form.');
    return;
  }
  const authority = /AADHAAR|AADHAR|UIDAI|UNIQUE\s*IDENTIFICATION/.test(normalized) || /GOV(?:ERNMENT|T)OFINDIA/.test(compact);
  const number = String(aadhaarNumber).replace(/\D/g, '');
  const numericText = normalized.replace(/[ \t-]/g, '');
  const visibleNumbers = Array.from(normalized.matchAll(/(?<!\d)([2-9]\d{3})[ \t-]?(\d{4})[ \t-]?(\d{4})(?!\d)/g), match => match[1] + match[2] + match[3]);
  const maskedMatch = new RegExp(`[X*]{4}[X*]{4}${number.slice(-4)}(?![0-9])`).test(numericText);
  const matchingNumber = visibleNumbers.includes(number) || maskedMatch;
  if (visibleNumbers.length && !visibleNumbers.includes(number)) throw new Error('Aadhaar document number does not match the Aadhaar entered in the form.');
  if (field === 'aadhaarFrontFile') {
    const frontDetails = /DOB|D[ /]*O[ /]*B|BIRTH|MALE|FEMALE|GENDER/.test(normalized);
    // OCR may miss the number on a compressed/blurred card. If a number is
    // detected it must match; otherwise authority + front-side details are
    // sufficient and the backend remains the final verification authority.
    // DOB/gender text is frequently missed on bilingual scans. A matching
    // Aadhaar number is an equally strong front-card signal in that case.
    if (!authority || (!frontDetails && !matchingNumber) || (visibleNumbers.length > 0 && !matchingNumber)) throw new Error('Upload a clear Aadhaar front showing Aadhaar/UIDAI details and identity information.');
  } else if (field === 'aadhaarBackFile') {
    // Back-side cards may be bilingual or scanned at low resolution, so OCR
    // can miss the literal word "ADDRESS". A pincode, VID, or the address
    // label is sufficient evidence together with Aadhaar/UIDAI authority.
    const backDetails = /ADDRESS|VID|PIN\s*CODE|\b[1-9][0-9]{5}\b/.test(normalized);
    if (!authority || !backDetails || (visibleNumbers.length > 0 && !matchingNumber)) throw new Error('Upload a clear Aadhaar back showing address/UIDAI details.');
  }
};
