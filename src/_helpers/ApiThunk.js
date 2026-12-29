import { isValidGstRate } from "../utils/gstRate";
import { createAsyncThunk } from "@reduxjs/toolkit";
import { axiosImage, axiosPrivate, axiosPublic } from "./axiosProvider";
import { normalizeImageList } from "./productMedia";

const resolveEndpoint = (url, payload) =>
  typeof url === "function" ? url(payload) : url;

const isObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const splitPayload = (payload = {}) => {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { body: payload, params: payload };
  }

  return {
    body: payload.body || payload.data || payload,
    params: payload.params || payload.query || payload,
  };
};

const getProfileName = (record = {}) => {
  const profile = record.profile || {};
  const sellerProfile = record.sellerProfile || {};
  const parts = [profile.firstName, profile.lastName]
    .map((part) => String(part || "").trim())
    .filter(Boolean);

  return (
    record.full_name ||
    record.fullName ||
    sellerProfile.displayName ||
    sellerProfile.legalBusinessName ||
    parts.join(" ") ||
    record.title ||
    record.name ||
    record.email ||
    ""
  );
};

const normalizeLegacyRecord = (record) => {
  if (!isObject(record)) return record;

  const next = { ...record };
  const id = next._id || next.id || next.userId || next.sellerId;
  const accountStatus = next.accountStatus || next.status;
  const fullName = getProfileName(next);

  if (id && !next._id) next._id = String(id);
  if (next.created_at && !next.createdAt) next.createdAt = next.created_at;
  if (next.updated_at && !next.updatedAt) next.updatedAt = next.updated_at;
  if (next.buyer_id && !next.buyerId) next.buyerId = next.buyer_id;
  if (next.buyer_id && !next.user_id) next.user_id = next.buyer_id;
  if (next.id && !next.order_no && next.buyer_id) next.order_no = next.id;
  if (next.total_amount !== undefined && next.totalAmount === undefined) {
    next.totalAmount = Number(next.total_amount || 0);
  }
  if (next.payable_amount !== undefined && next.payableAmount === undefined) {
    next.payableAmount = Number(next.payable_amount || 0);
  }
  if (next.subtotal_amount !== undefined && next.subtotalAmount === undefined) {
    next.subtotalAmount = Number(next.subtotal_amount || 0);
  }
  if (next.discount_amount !== undefined && next.discountAmount === undefined) {
    next.discountAmount = Number(next.discount_amount || 0);
  }
  if (next.tax_amount !== undefined && next.taxAmount === undefined) {
    next.taxAmount = Number(next.tax_amount || 0);
  }
  if (next.status && !next.paymentStatus && next.buyer_id) {
    next.paymentStatus = next.status;
  }
  if (!next.full_name && fullName) next.full_name = fullName;
  if (!next.userName && next.email)
    next.userName = String(next.email).split("@")[0];
  if (!next.name && next.title) next.name = next.title;
  if (!next.title && next.name) next.title = next.name;
  if (next.body && !next.content) next.content = next.body;
  if (next.content && !next.body) next.body = next.content;
  if (next.pageType && !next.category_id) next.category_id = next.pageType;
  if (isValidGstRate(next.gstRate) && next.IGST === undefined)
    next.IGST = Number(next.gstRate);
  if (isValidGstRate(next.gstRate) && next.CGST === undefined)
    next.CGST = Number(next.gstRate) / 2;
  if (isValidGstRate(next.gstRate) && next.SGST === undefined)
    next.SGST = Number(next.gstRate) / 2;
  if (next.cessRate !== undefined && next.additionalTax === undefined)
    next.additionalTax = Number(next.cessRate || 0);
  const normalizedImages = normalizeImageList(
    next.images,
    next.imageUrls,
    next.product_image_id?.images,
    next.media?.images,
    next.image,
    next.thumbnail,
    next.thumbnailUrl,
  );
  if (normalizedImages.length) {
    next.images = normalizedImages;
    if (!next.product_image_id) {
      next.product_image_id = { images: normalizedImages };
    }
  }
  if (
    next.status &&
    next.isApproved === undefined &&
    (next.title || next.sku || next.price !== undefined)
  ) {
    next.isApproved = next.approvalStatus === "approved";
  }

  if (typeof next.isDisable !== "boolean") {
    if (accountStatus) {
      next.isDisable = ![
        "active",
        "ready_for_go_live",
        "verified",
        "confirmed",
        "delivered",
        "fulfilled",
      ].includes(accountStatus);
    } else if (typeof next.active === "boolean") {
      next.isDisable = !next.active;
    } else if (typeof next.published === "boolean") {
      next.isDisable = !next.published;
    } else if (typeof next.enabled === "boolean") {
      next.isDisable = !next.enabled;
    }
  }

  return next;
};

const normalizeList = (items = []) => items.map(normalizeLegacyRecord);

const unwrapPayload = (payload) => {
  if (payload?.raw && Object.prototype.hasOwnProperty.call(payload, "data")) {
    return payload;
  }

  const raw = payload?.status && payload?.config ? payload.data : payload;

  if (isObject(raw) && Object.prototype.hasOwnProperty.call(raw, "data")) {
    return {
      data: raw.data,
      meta: raw.meta,
      raw,
      message: raw.message,
      success: raw.success,
    };
  }

  return {
    data: raw,
    meta: raw?.meta,
    raw,
    message: raw?.message,
    success: raw?.success,
  };
};

export const asLegacyData = (payload) => {
  if (!payload) return payload;
  if (payload.legacyCompatible) return payload;

  const unwrapped = unwrapPayload(payload);
  const { data, meta, raw } = unwrapped;
  let legacyData = data;

  if (Array.isArray(data)) {
    const list = normalizeList(data);
    legacyData = {
      list,
      total: meta?.total ?? list.length,
      page: meta?.page,
      limit: meta?.limit,
    };
  } else if (data && typeof data === "object") {
    const listSource = Array.isArray(data.list)
      ? data.list
      : Array.isArray(data.items)
        ? data.items
        : null;

    if (listSource) {
      const list = normalizeList(listSource);
      legacyData = {
        ...data,
        list,
        items: list,
        total: data.total ?? meta?.total ?? list.length,
        page: data.page ?? meta?.page,
        limit: data.limit ?? meta?.limit,
      };
    } else {
      legacyData = {
        ...normalizeLegacyRecord(data),
        total: data.total ?? meta?.total,
        page: data.page ?? meta?.page,
        limit: data.limit ?? meta?.limit,
      };
    }
  }

  return {
    ...unwrapped,
    legacyCompatible: true,
    normalized: unwrapped,
    data: legacyData,
    meta,
    raw,
    message: unwrapped.message || raw?.message,
    success: unwrapped.success,
  };
};

const getErrorMessage = (error) =>
  error?.response?.data?.error?.message ||
  error?.response?.data?.message ||
  error?.error?.message ||
  error?.raw?.error?.message ||
  error?.message ||
  error?.raw?.message ||
  (typeof error === "string" ? error : null) ||
  "Something went wrong!";

const createApiThunk = (axiosInstance) => {
  return (
    name,
    url,
    method = "POST",
    legacyOrOptions = false,
    maybeOptions = {},
  ) => {
    const options = isObject(legacyOrOptions) ? legacyOrOptions : maybeOptions;

    return createAsyncThunk(name, async (payload, { rejectWithValue }) => {
      try {
        const lowerMethod = method.toLowerCase();
        const { body, params } = splitPayload(payload);
        const endpointPayload = options.resolvePayload
          ? options.resolvePayload(payload, { body, params })
          : payload;
        const requestBody = options.transformBody
          ? options.transformBody(body, payload)
          : body;
        const requestParams = options.transformParams
          ? options.transformParams(params, payload)
          : params;

        const config = {
          method: lowerMethod,
          url: resolveEndpoint(url, endpointPayload),
        };

        if (
          lowerMethod === "get" ||
          (lowerMethod === "delete" && !options.sendBodyForDelete)
        ) {
          config.params = requestParams;
        } else {
          if (
            options.includeParamsWithBody &&
            Object.keys(requestParams || {}).length
          ) {
            config.params = requestParams;
          }
          config.data = requestBody;
        }

        return asLegacyData(await axiosInstance(config));
      } catch (error) {
        return rejectWithValue(getErrorMessage(error), {
          httpStatus: error?.response?.status ?? error?.status,
        });
      }
    });
  };
};

export const createApiThunkPublic = createApiThunk(axiosPublic);
export const createApiThunkPrivate = createApiThunk(axiosPrivate);
export const createApiThunkPrivateImage = createApiThunk(axiosImage);

export const createExtraReducersForThunk = (
  builder,
  thunkAction,
  sliceName,
  { latestOnly = false } = {},
) => {
  builder
    .addCase(thunkAction.pending, (state, action) => {
      state.loading = true;
      state.error = null;
      if (!state[sliceName]) {
        state[sliceName] = {};
      }
      if (latestOnly) state[sliceName].requestId = action.meta.requestId;
      state[sliceName].loading = true;
      state[sliceName].error = null;
    })
    .addCase(thunkAction.fulfilled, (state, action) => {
      if (latestOnly && state[sliceName]?.requestId !== action.meta.requestId) return;
      state.loading = false;
      if (!state[sliceName]) {
        state[sliceName] = {};
      }
      state[sliceName].loading = false;
      const compatiblePayload = asLegacyData(action?.payload || {});
      state[sliceName].data = compatiblePayload;
      state[sliceName].normalized = action?.payload || {};
    })
    .addCase(thunkAction.rejected, (state, action) => {
      if (latestOnly && state[sliceName]?.requestId !== action.meta.requestId) return;
      state.loading = false;
      if (!state[sliceName]) {
        state[sliceName] = {};
      }
      state[sliceName].loading = false;
      state[sliceName].error =
        action?.payload ||
        `Something went wrong while fetching ${sliceName} details.`;
    });
};

export const createCrudThunks = (resourceName, endpoints) => ({
  list: createApiThunkPrivate(`${resourceName}/list`, endpoints.list, "GET"),
  detail: endpoints.detail
    ? createApiThunkPrivate(
        `${resourceName}/detail`,
        (payload) => endpoints.detail(payload.id),
        "GET",
      )
    : undefined,
  create: endpoints.create
    ? createApiThunkPrivate(`${resourceName}/create`, endpoints.create, "POST")
    : undefined,
  update: endpoints.update
    ? createApiThunkPrivate(
        `${resourceName}/update`,
        (payload) => endpoints.update(payload.id),
        "PATCH",
      )
    : undefined,
  remove: endpoints.remove
    ? createApiThunkPrivate(
        `${resourceName}/remove`,
        (payload) => endpoints.remove(payload.id),
        "DELETE",
      )
    : undefined,
});
