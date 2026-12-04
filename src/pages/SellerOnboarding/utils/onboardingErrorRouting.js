const identityFields = new Set([
  "panNumber", "aadhaarNumber", "legalName", "dateOfBirth", "mobileNumber", "emailAddress",
  "panDocumentFile", "aadhaarFrontFile", "aadhaarBackFile",
]);
const bankFields = new Set([
  "accountHolderName", "accountNumber", "accountNumberConfirmation", "ifscCode", "bankName", "branchName", "bankProofFile",
]);
const aliases = {
  panDocumentUrl: "panDocumentFile", aadhaarFrontUrl: "aadhaarFrontFile", aadhaarBackUrl: "aadhaarBackFile",
  gstCertificateUrl: "gstCertificateFile", bankProofUrl: "bankProofFile", addressProofUrl: "addressProofFile",
  udyogAadhaarDocumentUrl: "udyogAadhaarDocumentFile", gstin: "gstNumber", gst_number: "gstNumber",
  pan: "panNumber", pan_number: "panNumber", aadhaar: "aadhaarNumber", aadhaar_number: "aadhaarNumber",
};
export const onboardingErrorField = (field) => aliases[field] || field;

export const routeOnboardingError = (parsed, currentStep, resolveField) => {
  let details = (parsed.details || []).map((detail) => ({
    ...detail, field: onboardingErrorField(resolveField(detail)),
  }));
  // A provider outage is retryable on the current step, not a field validation error.
  const message = String(parsed.message || "");
  const serviceFailure = /timeout|timed out|network|unavailable|configuration|configured|api key|auth key|unauthorized|too many requests|rate limit/i.test(message);
  if (!details.length && !serviceFailure && /gst(?:in)?/i.test(message) &&
      /invalid|failed|not found|inactive|cancelled|suspended|linked|already|duplicate|exist|mismatch|not valid/i.test(message)) {
    details = [{field:"gstNumber", message}];
  }
  const groups = {1:[], 2:[], 3:[]};
  details.forEach((detail) => {
    if (!detail.field) return;
    const step = identityFields.has(detail.field) ? 1 : bankFields.has(detail.field) ? 3 : 2;
    groups[step].push(detail);
  });
  const step = [1,2,3].find((candidate) => groups[candidate].length) || currentStep;
  return {groups, step};
};
