const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const babel = require('@babel/core');
const root = path.join(__dirname, '../..');
const file = path.join(root, 'src/pages/SellerOnboarding/utils/onboardingErrorRouting.js');
const exportsObject = {};
new Function('exports', babel.transformSync(fs.readFileSync(file,'utf8'), {plugins:[require.resolve('@babel/plugin-transform-modules-commonjs')]}).code)(exportsObject);
const {routeOnboardingError, onboardingErrorField} = exportsObject;
const resolve = (detail) => detail.field || detail.path?.at(-1);
let count = 0;
for (const currentStep of [1,2,3,4]) {
 for (const message of ['GST verification failed', 'Invalid GSTIN', 'GSTIN already linked to another seller', 'GSTIN not found', 'GST is inactive']) {
  const result=routeOnboardingError({message},currentStep,resolve);
  assert.equal(result.step,2);assert.equal(result.groups[2][0].field,'gstNumber');count++;
 }
 for (const message of ['GST service unavailable','GST request timed out','APITXT auth key is not configured','Network error','Unable to save business details']) {
  assert.equal(routeOnboardingError({message},currentStep,resolve).step,currentStep);count++;
 }
}
for (const [field,step] of [['gstNumber',2],['gstin',2],['gst_number',2],['panNumber',1],['aadhaarNumber',1],['legalName',1],['dateOfBirth',1],['panDocumentUrl',1],['aadhaarFrontUrl',1],['bankProofUrl',3],['accountNumber',3],['accountNumberConfirmation',3],['ifscCode',3],['gstCertificateUrl',2],['addressProofUrl',2],['pickupPostalCode',2]]) {
 const result=routeOnboardingError({details:[{field,message:'Invalid'}]},4,resolve);
 assert.equal(result.step,step,field);assert.equal(result.groups[step][0].field,onboardingErrorField(field));count++;
}
const mixed=routeOnboardingError({details:[{field:'accountNumber',message:'Invalid'},{field:'gstNumber',message:'Invalid'},{field:'panNumber',message:'Invalid'}]},4,resolve);
assert.equal(mixed.step,1);assert.equal(mixed.groups[2].length,1);assert.equal(mixed.groups[3].length,1);count++;
const nested=routeOnboardingError({details:[{path:['body','documents','bankProofUrl'],message:'Upload required'}]},4,resolve);
assert.equal(nested.step,3);count++;
console.log(`${count} error-routing checks passed`);
