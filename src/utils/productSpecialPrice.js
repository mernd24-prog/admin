export const getStoredSpecialPrice = (source = {}, fallbackRegularPrice) => {
  const specialPrice = source.salePrice ?? source.specialPrice;
  if (
    specialPrice === undefined ||
    specialPrice === null ||
    specialPrice === ""
  ) {
    return "";
  }

  const amount = Number(specialPrice);
  const regularPrice = Number(source.price ?? fallbackRegularPrice);
  // Some existing product records mirror the regular price into salePrice
  // even when no discount was entered. Treat that redundant value as empty;
  // a special price equal to the regular price is invalid and has no effect.
  if (
    Number.isFinite(amount) &&
    Number.isFinite(regularPrice) &&
    regularPrice > 0 &&
    amount === regularPrice
  ) {
    return "";
  }

  return specialPrice;
};


const toPrice = (value) => {
  if (value === undefined || value === null || value === "") return null;
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 ? amount : null;
};

// Use the same default variant and selling price in catalog and marketing views.
export const getProductSellingPricing = (product = {}) => {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const source =
    variants.find((variant) => variant?.isDefault === true) ||
    variants.find((variant) => variant?.status !== "inactive") ||
    variants[0] ||
    product;
  const price = toPrice(source.price);
  const specialPrice = toPrice(source.salePrice ?? source.specialPrice);
  const sellingPrice = specialPrice ?? price;

  return {
    price,
    sellingPrice,
    mrp: toPrice(source.mrp),
    isSpecialPrice: specialPrice !== null && specialPrice !== price,
  };
};

export const getProductPoolPriceLimit = (product = {}) => {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const sources = variants.length
    ? variants.filter((variant) => variant.status !== "inactive")
    : [product];
  const prices = sources.map((source) => getProductSellingPricing({
    price: source.price,
    salePrice: source.salePrice,
    specialPrice: source.specialPrice,
  }).sellingPrice);
  return !prices.length || prices.some((price) => price === null)
    ? null
    : Math.min(...prices);
};
