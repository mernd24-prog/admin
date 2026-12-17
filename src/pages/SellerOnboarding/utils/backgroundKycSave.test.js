const fs = require('fs');
const vm = require('vm');
const source = fs.readFileSync(require.resolve('../SellerOnboarding'), 'utf8');
const method = source.slice(source.indexOf('  const submitKycStep ='), source.indexOf('  const submitBusinessStep ='));
function setup({ fail = false } = {}) {
  let release;
  const uploaded = new Promise(resolve => { release = resolve; });
  const kycSavePromiseRef = { current: null };
  const steps = [];
  const submitted = jest.fn();
  const env = {
    kycSavePromiseRef, validateKyc: () => true, setStep: step => steps.push(step),
    setProfileForm: jest.fn(), kycForm: { gstNumber: '' },
    runIdentityLocalPrechecks: async () => true,
    buildKycPayload: async () => { await uploaded; if (fail) throw Error('Document number mismatch'); return {}; },
    dispatch: () => ({ unwrap: async () => ({}) }), submitSellerKyc: x => x,
    unwrapKycDocuments: () => ({}), setDocumentUrls: jest.fn(),
    setKycSubmittedApi: submitted, setRequiresKycRefresh: jest.fn(),
    fetchAuthStatus: () => ({}), onboardingToken: 'token',
    handleOnboardingError: () => steps.push(1),
  };
  const submit = vm.runInNewContext(`(() => { ${method}; return submitKycStep; })()`, env);
  return { submit, release, steps, submitted, ref: kycSavePromiseRef };
}
test('user can fill business details before document processing completes', async () => {
  const context = setup();
  await context.submit({ preventDefault() {} });
  expect(context.steps).toEqual([2]);
  expect(context.submitted).not.toHaveBeenCalled();
  const backgroundSave = context.ref.current;
  context.release();
  expect(await backgroundSave).toBe(true);
  expect(context.submitted).toHaveBeenCalledWith(true);
});
test('background failure returns user to identity details without marking submission complete', async () => {
  const context = setup({ fail: true });
  await context.submit({ preventDefault() {} });
  const backgroundSave = context.ref.current;
  context.release();
  expect(await backgroundSave).toBe(false);
  expect(context.steps).toEqual([2, 1]);
  expect(context.submitted).not.toHaveBeenCalled();
});
