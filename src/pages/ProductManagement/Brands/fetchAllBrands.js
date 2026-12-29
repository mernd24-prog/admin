const EXPORT_PAGE_SIZE = 100;

export async function fetchAllBrands(fetchPage) {
  const brands = [];
  const seen = new Set();
  let total;
  let totalPages;

  for (let page = 1; ; page += 1) {
    const response = await fetchPage(page, EXPORT_PAGE_SIZE);
    // The legacy wrapper fills in a missing total with the current page length.
    // Only the original response can tell us the total across all pages.
    const { data, meta } = response.normalized ?? response;
    const rows = response.data?.list ?? data?.items ?? data;
    if (!Array.isArray(rows)) throw new Error("Could not read the brand list");

    total ??= meta?.total ?? data.total;
    totalPages ??= meta?.totalPages ?? data.totalPages;
    const previousCount = brands.length;
    for (const brand of rows) {
      const id = brand._id ?? brand.id ?? brand.name;
      if (seen.has(id)) continue;
      seen.add(id);
      brands.push(brand);
    }

    if (total != null && brands.length >= total) return brands;
    const lastPage = totalPages != null ? page >= totalPages : !rows.length;
    if (total == null && lastPage) return brands;
    if (lastPage || brands.length === previousCount) {
      throw new Error("Could not load all brands. Please retry the export.");
    }
  }
}
