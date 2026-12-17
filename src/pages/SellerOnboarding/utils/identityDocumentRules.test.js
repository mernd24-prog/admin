import { validateIdentityDocumentText as validate } from './identityDocumentRules';
const identity = { panNumber: 'ABCDE1234F', aadhaarNumber: '234567890123' };
test('rejects logos in every identity slot', () => {
  for (const field of ['panDocumentFile', 'aadhaarFrontFile', 'aadhaarBackFile']) expect(() => validate('Sam Global', field, identity)).toThrow();
});
test('PAN requires heading and matching number', () => {
  expect(() => validate('INCOME TAX DEPARTMENT Permanent Account Number ABCDE1234F', 'panDocumentFile', identity)).not.toThrow();
  expect(() => validate('INCOME TAX DEPARTMENT ZYXWV9876A', 'panDocumentFile', identity)).toThrow(/does not match/);
  expect(() => validate('ABCDE1234F', 'panDocumentFile', identity)).toThrow();
});
test('Aadhaar front matches full and masked number', () => {
  expect(() => validate('Government of India DOB 01/01/1990 MALE 2345 6789 0123', 'aadhaarFrontFile', identity)).not.toThrow();
  expect(() => validate('AADHAAR DOB 01/01/1990 XXXX XXXX 0123', 'aadhaarFrontFile', identity)).not.toThrow();
  expect(() => validate('Government of India DOB 01/01/1990 3456 7890 1234', 'aadhaarFrontFile', identity)).toThrow(/does not match/);
});
test('back needs authority/address and rejects a mismatching number when readable', () => {
  expect(() => validate('UIDAI ADDRESS Example Road 2345 6789 0123', 'aadhaarBackFile', identity)).not.toThrow();
  expect(() => validate('ADDRESS Example Road 2345 6789 0123', 'aadhaarBackFile', identity)).toThrow();
  expect(() => validate('UIDAI ADDRESS Example Road', 'aadhaarBackFile', identity)).not.toThrow();
  expect(() => validate('UIDAI ADDRESS Example Road 3456 7890 1234', 'aadhaarBackFile', identity)).toThrow(/does not match/);
});

test('Aadhaar front cannot be used in back slot without address details', () => {
  expect(() => validate('UIDAI Aadhaar DOB 01/01/1990 MALE 2345 6789 0123', 'aadhaarBackFile', identity)).toThrow();
});

test('Aadhaar accepts abbreviated and line-wrapped government headings', () => {
  for (const heading of ['GOVT OF INDIA', 'Government\nof\nIndia']) {
    expect(() => validate(`${heading} DOB Female 2345 6789 0123`, 'aadhaarFrontFile', identity)).not.toThrow();
    expect(() => validate(`${heading} DOB Female 3456 7890 1234`, 'aadhaarFrontFile', identity)).toThrow(/does not match/);
  }
});
