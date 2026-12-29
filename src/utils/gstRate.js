export const isValidGstRate = (value) => {
  if (value == null || !["string", "number"].includes(typeof value)) return false;
  if (typeof value === "string" && !value.trim()) return false;
  const rate = Number(value);
  return Number.isFinite(rate) && rate >= 0 && rate <= 100 &&
    Math.abs(rate * 100 - Math.round(rate * 100)) <= 1e-7;
};

export const requireGstRate = (value, label = "GST rate") => {
  if (!isValidGstRate(value)) {
    throw new Error(`${label} is required and must be between 0 and 100 with at most two decimal places. Enter 0 explicitly for zero GST.`);
  }
  return Number(value);
};
