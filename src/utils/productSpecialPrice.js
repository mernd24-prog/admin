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

