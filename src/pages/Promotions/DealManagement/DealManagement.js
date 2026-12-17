/* eslint-disable react-hooks/exhaustive-deps */
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import moment from "moment";
import { useFormik } from "formik";
import { getDealOverview } from "./dealOverview";
import { toast } from "sonner";
import { useDispatch, useSelector } from "react-redux";
import {
  MdAdd,
  MdBarChart,
  MdCheckCircle,
  MdClose,
  MdEdit,
  MdHistory,
  MdLocalOffer,
  MdPause,
  MdPlayArrow,
  MdVisibility,
} from "react-icons/md";
import PermissionGuard from "../../../components/Atoms/PermissionGuard/PermissionGuard";
import Loader from "../../../components/Loader/Loader";
import DefaultModal from "../../../components/Atoms/Modal/DefaultRightSideModal";
import Input from "../../../components/Atoms/Input/Input";
import FilterSelect from "../../../components/Atoms/FilterSelect/FilterSelect";
import Cards from "../../../components/Cards/Cards";
import {
  ConfirmModal,
  DataTable,
  FilterBar,
  PageHeader,
  StatusBadge,
} from "../../../components/Shared";
import {
  getDeals,
  getDeal,
  createDeal,
  updateDeal,
  submitDeal,
  approveDeal,
  rejectDeal,
  pauseDeal,
  resumeDeal,
  cancelDeal,
  getDealAnalytics,
} from "../../../Redux/adminCoreSlice";
import { ACTIONS, usePermission } from "../../../_helpers/usePermission";
import { useListPage } from "../../../hooks/useListPage";
import { dropdownApi } from "../../../_helpers/dropdownApi";
import { axiosPrivate } from "../../../_helpers/axiosProvider";
import { ENDPOINTS } from "../../../_helpers/endpoints";
import { isAdminPanel, isSellerPanel } from "../../../_helpers/panelConfig";
import { formatDateTime12Hour } from "../../../utils/formatters";
import FormSection from "../../../components/Atoms/FormSection/FormSection";
import Tabs from "../../../components/Shared/Tabs";
import FormInput from "../../../components/Atoms/FormInput/FormInput";

import { dealProductValidationSchema } from "../../../_helpers/validationSchemas";

const DEAL_TYPES = [
  { value: "fixed_price", label: "Variant Promotion" },
  { value: "percentage_discount", label: "Catalog Discount Promotion" },
  { value: "flash_sale", label: "Flash Sale" },
  { value: "limited_inventory", label: "Limited Inventory" },
  { value: "bulk_quantity", label: "Bulk Quantity" },
  { value: "brand_partnership", label: "Brand Partnership" },
  { value: "region_specific", label: "Region Specific" },
  { value: "variant_level", label: "Variant Level" },
];

const DEAL_SOURCES = [
  { value: "seller_request", label: "Seller Request" },
  { value: "admin_direct", label: "Admin Direct" },
  { value: "marketing_campaign", label: "Marketing Campaign" },
  { value: "seasonal_campaign", label: "Seasonal Campaign" },
];

const DEAL_BADGES = [
  "Today's Deal",
  "Flash Sale",
  "Hot Deal",
  "Limited Offer",
  "Best Deal",
  "Festival Offer",
  "Mega Sale",
];

const DealStatusConfirmModal = ({
  isOpen,
  action,
  onCancel,
  onConfirm,
  loading = false,
}) => {
  if (!isOpen) return null;

  const isResume = action === "resume";
  const actionLabel = isResume ? "Resume" : "Pause";

  return (
    <div
      className="fixed inset-0 z-[11000] flex items-center justify-center bg-[#000000]/20 px-4 backdrop-blur-[1px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) onCancel?.();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="deal-status-confirm-title"
        className="relative w-full max-w-[450px] rounded-lg bg-white p-6 shadow-[0_12px_30px_rgba(17,24,39,0.12)]"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          aria-label="Close"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#1B1D60]/25 bg-white text-[#1B1D60] transition-colors hover:bg-[#f5f7ff] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <MdClose aria-hidden="true" size={18} />
        </button>

        <div className="pr-10">
          <h2
            id="deal-status-confirm-title"
            className="text-[19px] font-bold leading-[1.2] text-[#1B1D60]"
          >
            {actionLabel} Deal
          </h2>

          <p className="mt-3 text-[15px] leading-[1.5] text-[#1B1D60]">
            Are you sure you want to {actionLabel.toLowerCase()} this deal?
          </p>

          <div className="mt-5 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              disabled={loading}
              className="h-[40px] min-w-[96px] rounded-lg border border-[#1B1D60] bg-white px-4 text-[15px] font-semibold text-[#1B1D60] transition-colors hover:bg-[#f4f6ff] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className={`h-[40px] min-w-[96px] rounded-lg border px-4 text-[15px] font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                isResume
                  ? "border-green-600 bg-green-600 hover:bg-green-700"
                  : "border-amber-500 bg-amber-500 hover:bg-amber-600"
              }`}
            >
              {loading
                ? isResume
                  ? "Resuming..."
                  : "Pausing..."
                : actionLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const STATUS_COLOR = {
  draft: "gray",
  pending_approval: "yellow",
  scheduled: "blue",
  active: "green",
  paused: "orange",
  expired: "gray",
  completed: "green",
  rejected: "red",
  cancelled: "red",
};

const TAB_CONFIG = [
  { key: "", label: "All Deals" },
  { key: "product_keys", label: "Product Deal Keys" },
  { key: "pending_approval", label: "Deal Requests" },
  { key: "active", label: "Active Deals" },
  { key: "scheduled", label: "Scheduled Deals" },
  { key: "expired", label: "Expired Deals" },
  { key: "rejected", label: "Rejected Deals" },
  { key: "cancelled", label: "Deal History" },
];

const initialForm = {
  mode: "admin_direct",
  sellerId: "",
  productId: "",
  productLabel: "",
  variantId: "",
  variantSku: "",
  category: "",
  title: "",
  allocatedQuantity: "",
  maxQuantityPerOrder: "",
  startAt: "",
  endAt: "",
  dealType: "fixed_price",
  dealSource: "admin_direct",
  dealBadge: "",
  priority: "100",
  reason: "",
  message: "",
};

const FILTER_FIELDS = [
  { key: "search", type: "text", label: "Search", width: "w-56" },
  {
    key: "sellerId",
    type: "asyncDropdown",
    label: "Seller Store Name",
    width: "w-52",
    load: (search) =>
      dropdownApi.getStoreName({
        keyWord: search,
        searchFields: "organizationName,businessName,legalBusinessName",
      }),
  },
  {
    key: "dealType",
    type: "select",
    label: "Type",
    options: DEAL_TYPES,
  },
  { key: "fromDate", type: "date", label: "From", disableFuture: false },
  { key: "toDate", type: "date", label: "To", disableFuture: false },
];

const unwrapList = (payload = {}) => {
  const data = payload?.data?.data || payload?.data || payload;
  if (Array.isArray(data)) return { list: data, total: data.length };
  return {
    list: data?.list || data?.items || data?.deals || [],
    total: Number(
      data?.total || data?.list?.length || data?.items?.length || 0,
    ),
  };
};

const unwrapApiItems = (response) => {
  const data = response?.data?.data ?? response?.data ?? response ?? {};
  if (Array.isArray(data)) return data;
  return data.items || data.list || data.results || [];
};

const display = (value = "") =>
  String(value || "—")
    .replace(/_/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());

const fmtDate = (value) => formatDateTime12Hour(value, "—");
const fmtDateTime = (value) => formatDateTime12Hour(value, "—");
const money = (value) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value || 0));
const num = (value) => Number(value || 0);
const getDealId = (deal = {}) => deal._id || deal.id || deal.dealId;
const getProductId = (product = {}) =>
  product._id || product.id || product.productId;
const remainingQty = (deal = {}) =>
  Math.max(
    0,
    num(deal.allocatedQuantity) -
      num(deal.soldQuantity) -
      num(deal.reservedQuantity),
  );
const normalizeProduct = (product = {}) => {
  const price =
    product.salePrice ??
    product.sellingPrice ??
    product.price ??
    product.mrp ??
    "";
  const stock =
    product.availableStock ??
    product.stock ??
    product.inventory?.available ??
    product.inventory?.stock ??
    "";
  return {
    ...product,
    id: product._id || product.id || product.productId,
    label: product.title || product.name || product.sku || "Untitled product",
    price,
    stock,
    isDealProduct: Boolean(product.metadata?.isDealProduct),
    dealBadge: product.metadata?.dealBadge || "",
    dealSource: product.metadata?.dealSource || "",
    sellerName:
      product.sellerName ||
      product.sellerDisplayName ||
      product.seller?.displayName ||
      product.seller?.businessName ||
      product.seller?.name ||
      product.seller?.email ||
      "",
    categoryLabel:
      product.categoryName ||
      product.category?.name ||
      product.category ||
      product.categorySlug ||
      "",
  };
};

const readableSellerName = (...values) => values.find(value =>
  typeof value === "string" && value.trim() &&
  !/^[a-f0-9]{24}$/i.test(value.trim()) &&
  !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value.trim()),
) || "";
const getRowSellerName = (row = {}) => readableSellerName(
  row.seller?.storeDisplayName, row.seller?.displayName,
  row.sellerName, row.sellerDisplayName, row.seller?.businessName,
  row.seller?.full_name, row.seller?.name, row.seller?.email,
);

const sellerLookupFromOption = (option = {}) => ({
  label: option.label || option.name || option.email || option.value || "",
  email: option.meta?.email || option.email || "",
});

function ProductSearch({ sellerId, value, onSelect, error }) {
  const loadProductOptions = useCallback(
    async (search = "") => {
      try {
        if (isAdminPanel() && !sellerId) return [];
        const trimmed = search.trim();

        const products = [];
        let page = 1;
        while (true) {
          const response = await axiosPrivate.get(
            ENDPOINTS.products.listForPanel,
            {
              params: {
                q: trimmed || undefined,
                search: trimmed || undefined,
                keyWord: trimmed || undefined,
                sellerId: sellerId || undefined,
                limit: 100,
                page,
                includeVariants: true,
                includeAllStatuses: true,
              },
            },
          );

          const batch = unwrapApiItems(response);
          products.push(...batch);
          if (batch.length < 100) break;
          page += 1;
        }
        return products.flatMap((rawProduct) => {
          const product = normalizeProduct(rawProduct);
          return (rawProduct.variants || [])
            .filter((variant) => variant.status !== "inactive")
            .map((variant) => {
              const attributes = variant.attributes || {};
              const attributeText = Object.entries(attributes)
                .map(([key, value]) => `${key}: ${value}`)
                .join(", ");
              const description = variant.title || attributeText || "";
              const skuSuffix = variant.sku ? ` (${variant.sku})` : "";
              const label =
                description && description !== variant.sku
                  ? `${product.label} – ${description}${skuSuffix}`
                  : `${product.label}${skuSuffix}`;
              const option = {
                ...product,
                variantId: String(variant._id || variant.id || ""),
                variantSku: variant.sku,
                label,
                price: variant.salePrice ?? variant.price ?? product.price,
                stock: Math.max(
                  0,
                  Number(variant.stock || 0) -
                    Number(variant.reservedStock || 0),
                ),
              };
              return {
                value: `${product.id}:${option.variantId || option.variantSku}`,
                label: option.label,
                product: option,
              };
            });
        });
      } catch (error) {
        toast.error(
          error?.response?.data?.message || "Failed to search products",
        );
        return [];
      }
    },
    [sellerId],
  );

  const handleChange = (option) => {
    if (!option) {
      onSelect(null);
      return;
    }

    onSelect(option.product);
  };

  const selectedValue = value
    ? {
        value: `${value.id}:${value.variantId || value.variantSku}`,
        label: value.label,
        sku: value.sku || "",
        stock: value.stock || 0,
        price: value.price || 0,
        product: value,
      }
    : null;

  return (
    <FilterSelect
      label="Product Variant"
      required
      name="productId"
      inputId="deal-product-id"
      error={error}
      value={selectedValue}
      onChange={handleChange}
      loadOptions={loadProductOptions}
      placeholder={
        isAdminPanel() && !sellerId
          ? "Select seller first"
          : "Search product, variant or SKU"
      }
      isDisabled={isAdminPanel() && !sellerId}
      loadingMessage={() => "Loading seller product variants…"}
      defaultOptions
    />
  );
}

function SellerSearch({ value, onSelect, error }) {
  const loadSellerOptions = useCallback(async (search = "") => {
    try {
      const options = await dropdownApi.getStoreName({
        keyWord: search,
        searchFields: "organizationName,businessName,legalBusinessName",
      });
      return options.map((option) => ({
        ...option,
        value: option.meta?.sellerId || option.value,
        id: option.meta?.sellerId || option.id,
      }));
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to search sellers");
      return [];
    }
  }, []);

  return (
    <FilterSelect
      label="Store / Organization"
      required
      name="sellerId"
      inputId="deal-seller-id"
      error={error}
      value={value}
      onChange={onSelect}
      loadOptions={loadSellerOptions}
      placeholder="Select store / organization"
      defaultOptions
      cacheOptions
    />
  );
}

const DealManagement = () => {
  const dispatch = useDispatch();
  const { can } = usePermission();
  const dealsData = useSelector((state) => state.adminCore.dealsData);
  const dealAnalyticsData = useSelector(
    (state) => state.adminCore.dealAnalyticsData,
  );
  const payload = useMemo(() => unwrapList(dealsData), [dealsData]);
  const analytics = useMemo(
    () => dealAnalyticsData?.data?.data || dealAnalyticsData?.data || {},
    [dealAnalyticsData],
  );
  const attemptedSellerIds = useRef(new Set());
  const list = useListPage({
    defaultPageSize: 10,
    defaultSortKey: "created_at",
    defaultSortDir: "desc",
  });
  const { toQueryParams } = list;

  const [activeTab, setActiveTab] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState(null);
  const formik = useFormik({
    initialValues: initialForm,
    validationSchema: dealProductValidationSchema,
    validateOnChange: true,
    validateOnBlur: true,
    onSubmit: async () => {},
  });
  const form = formik.values;
  const setForm = (nextValues) =>
    formik.setValues((current) =>
      typeof nextValues === "function" ? nextValues(current) : nextValues,
    );
  const [selectedSeller, setSelectedSeller] = useState(null);
  const [sellerLookup, setSellerLookup] = useState({});
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [dealProductKeys, setDealProductKeys] = useState([]);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [confirm, setConfirm] = useState({
    open: false,
    action: "",
    deal: null,
    reason: "",
    note: "",
  });
  const [reasonError, setReasonError] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const fetchDeals = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = toQueryParams();
      await dispatch(
        getDeals({
          ...params,
          status:
            activeTab && activeTab !== "product_keys"
              ? activeTab
              : params.status,
          offset: (params.page - 1) * params.limit,
        }),
      ).unwrap();
    } catch (err) {
      const msg = err?.message || err || "Failed to load deals";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [activeTab, dispatch, toQueryParams]);

  const fetchAnalytics = useCallback(() => {
    dispatch(getDealAnalytics({ limit: 20 })).catch(() => null);
  }, [dispatch]);

  const fetchDealProductKeys = useCallback(async () => {
    try {
      const response = await axiosPrivate.get(ENDPOINTS.products.listForPanel, {
        params: {
          includeAllStatuses: true,
          limit: 100,
          sortBy: "updatedAt",
          sortDir: "desc",
        },
      });
      setDealProductKeys(
        unwrapApiItems(response)
          .map(normalizeProduct)
          .filter((product) => product.isDealProduct),
      );
    } catch {
      setDealProductKeys([]);
    }
  }, []);

  useEffect(() => {
    fetchDeals();
  }, [fetchDeals]);

  useEffect(() => {
    fetchAnalytics();
    fetchDealProductKeys();
  }, [fetchAnalytics, fetchDealProductKeys]);

  const openDetail = useCallback(
    async (deal) => {
      setDetail(deal);
      setDetailLoading(true);
      try {
        const res = await dispatch(
          getDeal({ dealId: getDealId(deal) }),
        ).unwrap();
        setDetail(res?.data?.data || res?.data || deal);
      } catch (err) {
        toast.error(err?.message || err || "Failed to load deal detail");
      } finally {
        setDetailLoading(false);
      }
    },
    [dispatch],
  );

  const openForm = (
    mode = isSellerPanel() ? "seller_request" : "admin_direct",
  ) => {
    setEditingDeal(null);
    formik.resetForm({
      values: {
        ...initialForm,
        mode,
        dealSource:
          mode === "seller_request" ? "seller_request" : "admin_direct",
      },
    });
    setSelectedSeller(null);
    setSelectedProduct(null);
    setFormOpen(true);
  };

  const openEditDeal = (deal) => {
    const metadata = deal.metadata || {};
    const productLabel = metadata.productLabel || deal.title || "";
    setEditingDeal(deal);
    setSelectedSeller(
      deal.sellerId
        ? {
            value: deal.sellerId,
            label: getRowSellerName(deal) || deal.sellerName || deal.sellerId,
          }
        : null,
    );
    setSelectedProduct({
      id: deal.productId,
      label: productLabel,
      price: deal.sellingPrice,
      variantId: deal.variantId,
      variantSku: deal.variantSku,
      // Current stock is validated by the backend; allocation is not stock.
      stock: null,
      sku: metadata.productSku || deal.variantSku || "",
    });
    formik.resetForm({
      values: {
        ...initialForm,
        mode: "edit",
        sellerId: deal.sellerId || "",
        productId: deal.productId || "",
        productLabel,
        variantId: deal.variantId || "",
        variantSku: deal.variantSku || "",
        category: deal.category || "",
        title: deal.title || productLabel,
        allocatedQuantity: deal.allocatedQuantity ?? "",
        maxQuantityPerOrder: deal.maxQuantityPerOrder ?? "",
        startAt: deal.startAt
          ? moment(deal.startAt).format("YYYY-MM-DDTHH:mm")
          : "",
        endAt: deal.endAt ? moment(deal.endAt).format("YYYY-MM-DDTHH:mm") : "",
        dealType: deal.dealType || "fixed_price",
        dealSource: metadata.dealSource || "admin_direct",
        dealBadge: metadata.dealBadge || "",
        priority: String(metadata.priority ?? "100"),
        reason: metadata.sellerReason || "",
        message: metadata.sellerMessage || "",
      },
    });
    setFormOpen(true);
  };

  const openFormFromProduct = (product) => {
    openForm("admin_direct");
    if (product.sellerId) {
      const sellerOption = {
        value: product.sellerId,
        label: product.sellerName || product.sellerId,
      };
      setSelectedSeller(sellerOption);
      setSellerLookup((current) => ({
        ...current,
        [String(product.sellerId)]: sellerLookupFromOption(sellerOption),
      }));
    }
    setSelectedProduct(product);
    setForm((current) => ({
      ...current,
      sellerId: product.sellerId || "",
      productId: product.id,
      productLabel: product.label,
      variantId: product.variantId || "",
      variantSku: product.variantSku || "",
      allocatedQuantity: product.stock || "",
      category: product.categoryLabel || "",
      dealBadge: product.dealBadge || current.dealBadge,
      dealSource: product.dealSource || current.dealSource,
    }));
  };

  const setField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const onProductSelect = (product) => {
    setSelectedProduct(product);
    if (!product) {
      setForm((current) => ({
        ...current,
        productId: "",
        variantId: "",
        variantSku: "",
        productLabel: "",
      }));
      return;
    }
    if (!selectedSeller && product.sellerId) {
      const sellerOption = {
        value: product.sellerId,
        label: product.sellerName || product.sellerId,
      };
      setSelectedSeller(sellerOption);
      setSellerLookup((current) => ({
        ...current,
        [String(product.sellerId)]: sellerLookupFromOption(sellerOption),
      }));
    }
    setForm((current) => ({
      ...current,
      sellerId: current.sellerId || product.sellerId || "",
      productId: product.id,
      productLabel: product.label,
      variantId: product.variantId || "",
      variantSku: product.variantSku || "",
      allocatedQuantity: current.allocatedQuantity || product.stock || "",
      category: current.category || product.categoryLabel || "",
      dealBadge: product.dealBadge || current.dealBadge,
      dealSource: product.dealSource || current.dealSource,
    }));
  };

  const onSellerSelect = (seller) => {
    setSelectedSeller(seller);

    if (seller?.value) {
      setSellerLookup((current) => ({
        ...current,
        [String(seller.value)]: sellerLookupFromOption(seller),
      }));
    }

    setSelectedProduct(null);

    setForm((current) => ({
      ...current,
      sellerId: seller?.value || "",
      productId: "",
      productLabel: "",
      variantId: "",
      variantSku: "",
      allocatedQuantity: "",
      category: "",
    }));
  };

  const validateForm = () => {
    if (isAdminPanel() && !form.sellerId)
      return { field: "sellerId", message: "Select seller." };
    if (!form.productId)
      return { field: "productId", message: "Select an existing product." };
    if (!form.title.trim())
      return { field: "title", message: "Enter deal title." };
    if (!form.variantId && !form.variantSku)
      return { field: "variantId", message: "Select a product variant." };
    if (num(form.allocatedQuantity) < 0)
      return {
        field: "allocatedQuantity",
        message: "Deal quantity cannot be negative.",
      };
    if (
      selectedProduct?.stock != null &&
      selectedProduct.stock !== "" &&
      num(form.allocatedQuantity) > num(selectedProduct?.stock)
    ) {
      return {
        field: "allocatedQuantity",
        message: "Deal quantity cannot exceed available stock.",
      };
    }
    if (!form.startAt)
      return { field: "startAt", message: "Select deal start." };
    if (!form.endAt)
      return { field: "endAt", message: "Select deal end." };
    if (
      !editingDeal &&
      new Date(form.startAt).getTime() < Math.floor(Date.now() / 60000) * 60000
    ) {
      return {
        field: "startAt",
        message: "Deal start cannot be in the past.",
      };
    }
    if (new Date(form.endAt).getTime() <= new Date(form.startAt).getTime()) {
      return { field: "endAt", message: "Deal end must be after start." };
    }
    if (
      !editingDeal &&
      new Date(form.endAt).getTime() < Math.floor(Date.now() / 60000) * 60000
    ) {
      return { field: "endAt", message: "Deal end cannot be in the past." };
    }
    if (form.mode === "seller_request" && !form.reason.trim()) {
      return {
        field: "reason",
        message: "Reason is required for seller deal request.",
      };
    }
    return null;
  };

  const buildDealPayload = () => ({
    title: form.title.trim(),
    description: form.message || form.reason || "",
    sellerId: form.sellerId || undefined,
    productId: form.productId,
    variantId: form.variantId || undefined,
    variantSku: form.variantSku || undefined,
    category: form.category || undefined,
    dealType: form.dealType,
    status: editingDeal
      ? editingDeal.status
      : form.mode === "admin_direct" && isAdminPanel()
        ? "active"
        : "draft",
    allocatedQuantity: Number(form.allocatedQuantity || 0),
    maxQuantityPerOrder: form.maxQuantityPerOrder
      ? Number(form.maxQuantityPerOrder)
      : null,
    startAt: new Date(form.startAt).toISOString(),
    endAt: new Date(form.endAt).toISOString(),
    metadata: {
      dealSource: form.dealSource,
      dealBadge: form.dealBadge,
      priority: Number(form.priority || 100),
      sellerReason: form.reason || null,
      sellerMessage: form.message || null,
      productLabel: form.productLabel || selectedProduct?.label || null,
      productSku: selectedProduct?.sku || null,
      catalogPricing: true,
      productMasterUntouched: true,
    },
  });

  const submitForm = async () => {
    if (submitLoading) return;

    const validationErrors = await formik.validateForm(form);
    formik.setTouched(
      {
        sellerId: true,
        productId: true,
        variantId: true,
        title: true,
        allocatedQuantity: true,
        maxQuantityPerOrder: true,
        startAt: true,
        endAt: true,
        dealBadge: true,
        reason: true,
      },
      false,
    );

    const exceedsAvailableStock =
      selectedProduct?.stock != null &&
      selectedProduct.stock !== "" &&
      num(form.allocatedQuantity) > num(selectedProduct.stock);
    if (exceedsAvailableStock) {
      formik.setFieldError(
        "allocatedQuantity",
        "Deal quantity cannot exceed available stock.",
      );
    }

    if (Object.keys(validationErrors).length) return;

    const message = validateForm();
    if (message) {
      formik.setFieldTouched(message.field, true, false);
      formik.setFieldError(message.field, message.message);
      return;
    }

    try {
      setSubmitLoading(true);
      if (editingDeal) {
        await dispatch(
          updateDeal({ dealId: getDealId(editingDeal), ...buildDealPayload() }),
        ).unwrap();
        toast.success("Deal updated");
        setFormOpen(false);
        setEditingDeal(null);
        fetchDeals();
        fetchAnalytics();
        fetchDealProductKeys();
        return;
      }
      const created = await dispatch(createDeal(buildDealPayload())).unwrap();
      const createdDeal = created?.data?.data || created?.data || created;
      if (form.mode === "seller_request") {
        await dispatch(
          submitDeal({
            dealId: getDealId(createdDeal),
            reason: form.reason,
            note: form.message,
          }),
        ).unwrap();
        toast.success("Deal request submitted for admin approval");
      } else {
        toast.success(
          "Direct deal created without changing product master price",
        );
      }
      setFormOpen(false);
      setEditingDeal(null);
      fetchDeals();
      fetchAnalytics();
      fetchDealProductKeys();
    } catch (err) {
      toast.error(err?.message || err || "Failed to save deal");
    } finally {
      setSubmitLoading(false);
    }
  };

  const openConfirm = (action, deal) => {
    setReasonError("");
    setConfirm({ open: true, action, deal, reason: "", note: "" });
  };

  const closeConfirm = () => {
    setReasonError("");
    setConfirm({ open: false, action: "", deal: null, reason: "", note: "" });
  };

  const submitAction = useCallback(async () => {
    const { action, deal, reason, note } = confirm;
    if (!deal) return;
    const dealId = getDealId(deal);
    const thunkMap = {
      approve: approveDeal,
      reject: rejectDeal,
      pause: pauseDeal,
      resume: resumeDeal,
      cancel: cancelDeal,
    };

    if (["reject", "cancel"].includes(action) && !reason.trim()) {
      setReasonError("Reason is required.");
      return;
    }

    if (["reject", "cancel"].includes(action) && reason.trim().length < 10) {
      setReasonError("Reason must be at least 10 characters.");
      return;
    }
    setReasonError("");

    try {
      setActionLoading(true);
      await dispatch(thunkMap[action]({ dealId, reason, note })).unwrap();
      toast.success(`Deal ${display(action).toLowerCase()} completed`);
      closeConfirm();
      fetchDeals();
      fetchAnalytics();
    } catch (err) {
      toast.error(err?.message || err || `Failed to ${action} deal`);
    } finally {
      setActionLoading(false);
    }
  }, [confirm, dispatch, fetchDeals, fetchAnalytics]);

  // Overview totals come from all deals, never from the selected table page.
  const { metrics, tabCounts } = useMemo(
    () => getDealOverview(analytics, dealProductKeys.length),
    [analytics, dealProductKeys.length],
  );

  const refreshDeals = useCallback(() => {
    fetchDeals();
    fetchAnalytics();
    fetchDealProductKeys();
  }, [fetchDeals, fetchAnalytics, fetchDealProductKeys]);

  const tableRows = useMemo(() => {
    const deals = payload.list || [];
    const dealProductIds = new Set(
      deals.map((deal) => String(deal.productId || "")),
    );
    const keyRows = dealProductKeys
      .filter((product) => !dealProductIds.has(String(product.id)))
      .map((product) => ({
        ...product,
        _rowType: "product_deal_key",
        dealNumber: "Product key",
        title: product.label,
        productId: product.id,
        sellerId: product.sellerId,
        variantId: product.variantId,
        variantSku: product.variantSku,
        allocatedQuantity: product.stock || 0,
        soldQuantity: 0,
        reservedQuantity: 0,
        status: "deal_key",
        metadata: {
          dealSource: product.dealSource || "admin_direct",
          dealBadge: product.dealBadge || "Deal",
          productLabel: product.label,
        },
      }));
    if (activeTab === "product_keys") return keyRows;
    if (!activeTab) return [...deals, ...keyRows];
    return deals;
  }, [activeTab, dealProductKeys, payload.list]);

  useEffect(() => {
    const sellerIds = Array.from(
      new Set(
        tableRows
          .map((row) => row.sellerId)
          .filter(Boolean)
          .map(String),
      ),
    );
    const missingIds = sellerIds.filter(
      (sellerId) =>
        !sellerLookup[sellerId] && !attemptedSellerIds.current.has(sellerId),
    );
    if (!missingIds.length) return undefined;

    missingIds.forEach((id) => attemptedSellerIds.current.add(id));
    let cancelled = false;
    let completed = false;
    dropdownApi
      .getSellers({
        limit: 200,
        searchFields: "full_name,email,businessName",
      })
      .then((options = []) => {
        if (cancelled) return;
        completed = true;
        setSellerLookup((current) => {
          const next = { ...current };
          options.forEach((option) => {
            if (option.value)
              next[String(option.value)] = sellerLookupFromOption(option);
          });
          return next;
        });
      })
      .catch(() => null);

    return () => {
      cancelled = true;
      if (!completed)
        missingIds.forEach((id) => attemptedSellerIds.current.delete(id));
    };
  }, [sellerLookup, tableRows]);

  const columns = [
    {
      key: "dealNumber",
      label: "Deal ID",
      render: (value, row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-[var(--admin-ink)]">
            {value || getDealId(row)}
          </p>
          <p className="text-xs text-[var(--admin-muted)]">
            {display(row.metadata?.dealSource || "seller_request")}
          </p>
        </div>
      ),
    },
    {
      key: "title",
      label: "Product",
      sortable: true,
      render: (value, row) => (
        <div className="max-w-[220px]">
          <p className="truncate font-medium text-gray-800">
            {row.metadata?.productLabel || value || "—"}
          </p>
          <p className="truncate text-xs text-gray-500">
            {row.category || display(row.dealType)}
          </p>
        </div>
      ),
    },
    {
      key: "sellerId",
      label: "Seller",
      render: (value, row) => {
        const seller = sellerLookup[String(value || "")] || {};
        const sellerName =
          getRowSellerName(row) || readableSellerName(seller.label, seller.email) || "Seller name unavailable";
        return (
          <div className="max-w-[180px]">
            <p className="truncate text-sm font-medium text-gray-800" title={sellerName}>
              {sellerName}
            </p>
            {seller.email && seller.email !== sellerName && (
              <p className="truncate text-xs text-gray-500">{seller.email}</p>
            )}
          </div>
        );
      },
    },
    {
      key: "sellingPrice",
      label: "Selling Price",
      headerClassName: "text-center",
      cellClassName: "text-center",
      render: (value) => (
        <span className="block w-full text-center">{money(value)}</span>
      ),
    },
    {
      key: "allocatedQuantity",
      label: "Quantity",
      render: (_, row) => (
        <div className="text-xs">
          <p>
            Allocated :{"\u00a0"}
            <strong>{num(row.allocatedQuantity)}</strong>
          </p>
          <p>
            Sold :{"\u00a0"}
            <strong>{num(row.soldQuantity)}</strong>
          </p>
          <p>
            Reserved :{"\u00a0"}
            <strong>{num(row.reservedQuantity)}</strong>
          </p>
          <p>
            Remaining :{"\u00a0"}
            <strong>{remainingQty(row)}</strong>
          </p>
        </div>
      ),
    },
    {
      key: "startAt",
      label: "Duration",
      sortable: true,
      render: (_, row) => (
        <div className="text-xs">
          <p>{fmtDate(row.startAt)}</p>
          <p className="text-gray-500">{fmtDate(row.endAt)}</p>
        </div>
      ),
    },
    {
      key: "status",
      label: "Status",
      render: (value) => (
        <StatusBadge status={value} color={STATUS_COLOR[value] || "gray"} />
      ),
    },
  ];

  const rowActions = useCallback(
    (row) => {
      const status = row.status;
      const isProductDealKey = row._rowType === "product_deal_key";

      if (isProductDealKey) {
        return [
          {
            label: "Create Deal",
            icon: (
              <MdAdd
                aria-hidden="true"
                size={16}
                className="text-emerald-600"
              />
            ),
            hidden: !can("deals", ACTIONS.CREATE),
            onClick: () => openFormFromProduct(row),
          },
        ];
      }

      return [
        {
          label: "View",
          icon: (
            <MdVisibility
              aria-hidden="true"
              size={16}
              className="text-blue-600"
            />
          ),
          onClick: () => openDetail(row),
        },
        {
          label: "Edit",
          icon: (
            <MdEdit aria-hidden="true" size={16} className="text-amber-600" />
          ),
          hidden:
            !can("deals", ACTIONS.UPDATE) ||
            status === "expired" ||
            (!isAdminPanel() && !["draft", "rejected"].includes(status)),
          onClick: () => openEditDeal(row),
        },
        {
          label: "Approve",
          icon: (
            <MdCheckCircle
              aria-hidden="true"
              size={16}
              className="text-green-600"
            />
          ),
          hidden: !(
            can("deals", ACTIONS.APPROVE) &&
            ["pending_approval", "draft"].includes(status) &&
            isAdminPanel()
          ),
          onClick: () => openConfirm("approve", row),
        },
        // {
        //   label: "Reject",
        //   icon: <MdClose size={16} className="text-red-600" />,
        //   danger: true,
        //   hidden: !(can("deals", ACTIONS.REJECT) && !["expired", "completed", "cancelled", "rejected"].includes(status) && isAdminPanel()),
        //   onClick: () => openConfirm("reject", row),
        // },
        {
          label: "Pause",
          icon: (
            <MdPause aria-hidden="true" size={16} className="text-yellow-600" />
          ),
          hidden: !(
            can("deals", ACTIONS.STATUS_CHANGE) &&
            status === "active" &&
            isAdminPanel()
          ),
          onClick: () => openConfirm("pause", row),
        },
        {
          label: "Resume",
          icon: (
            <MdPlayArrow
              aria-hidden="true"
              size={16}
              className="text-green-600"
            />
          ),
          hidden: !(
            can("deals", ACTIONS.STATUS_CHANGE) &&
            status === "paused" &&
            isAdminPanel()
          ),
          onClick: () => openConfirm("resume", row),
        },
        {
          label: "Cancel",
          icon: (
            <MdClose aria-hidden="true" size={16} className="text-red-600" />
          ),
          danger: true,
          hidden: !(
            can("deals", ACTIONS.STATUS_CHANGE) &&
            [
              "draft",
              "pending_approval",
              "active",
              "paused",
              "scheduled",
            ].includes(status)
          ),
          onClick: () => openConfirm("cancel", row),
        },
      ];
    },
    [can, openDetail, openFormFromProduct, openEditDeal, openConfirm],
  );

  return (
    <div className="">
      <PageHeader
        title="Deal Management"
        subtitle="Convert existing products into temporary deals without changing Product Master pricing"
        breadcrumbs={[{ label: "Deals Management" }, { label: "Deals" }]}
        actions={
          <>
            <PermissionGuard module="deals" action={ACTIONS.CREATE} hide>
              <button
                onClick={() =>
                  openForm(isSellerPanel() ? "seller_request" : "admin_direct")
                }
              >
                <MdAdd aria-hidden="true" size={17} />{" "}
                {isSellerPanel() ? "Request Deal" : "Create Deal"}
              </button>
            </PermissionGuard>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6 mb-6">
        <Cards
          icon={<MdLocalOffer aria-hidden="true" size={18} />}
          label="Deal Products"
          value={metrics.total}
          iconBg="#e3d4ff"
          iconColor="#8d5cf6"
        />
        <Cards
          icon={<MdCheckCircle aria-hidden="true" size={18} />}
          label="Active"
          value={metrics.active}
          iconBg="#cce8c9"
          iconColor="#1d9b50"
        />
        <Cards
          icon={<MdHistory aria-hidden="true" size={18} />}
          label="Scheduled"
          value={metrics.scheduled}
          iconBg="#ffe5b5"
          iconColor="#f5a300"
        />
        <Cards
          icon={<MdClose aria-hidden="true" size={18} />}
          label="Expired"
          value={metrics.expired}
          iconBg="#ffd4d2"
          iconColor="#ff4b55"
        />
        <Cards
          icon={<MdBarChart aria-hidden="true" size={18} />}
          label="Units Sold"
          value={metrics.units}
          iconBg="#04258633"
          iconColor="#0f4bb3"
        />
        <Cards
          icon={<MdBarChart aria-hidden="true" size={18} />}
          label="Deal Revenue"
          value={money(metrics.revenue)}
          iconBg="#cce8c9"
          iconColor="#1d9b50"
        />
      </div>

      <div className="mb-4">
        <Tabs
          tabs={TAB_CONFIG.map((tab) => ({
            value: tab.key,
            label: tab.label,
            count: tabCounts[tab.key] ?? 0,
          }))}
          activeTab={activeTab}
          onChange={(value) => {
            setActiveTab(value);
            list.setPage?.(1);
          }}
        />
      </div>

      <DataTable
        columns={columns}
        data={tableRows}
        onRefresh={refreshDeals}
        total={
          activeTab === "product_keys"
            ? tableRows.length
            : payload.total +
              (activeTab
                ? 0
                : Math.max(0, tableRows.length - payload.list.length))
        }
        listPage={list}
        loading={loading}
        searchPlaceholder="Search deals…"
        filterBar={<FilterBar fields={FILTER_FIELDS} listPage={list} />}
        rowKey={(row) => getDealId(row) || getProductId(row)}
        rowActions={rowActions}
        emptyMessage="No deal products found"
        tableContainerClassName="overflow-x-auto"
      />

      <DefaultModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingDeal(null);
        }}
        onSubmit={submitForm}
        title={
          editingDeal
            ? "Edit Deal Product"
            : form.mode === "seller_request"
              ? "Request Deal Product"
              : "Create Direct Deal"
        }
        submitButtonText={
          submitLoading
            ? "Saving..."
            : editingDeal
              ? "Update Deal"
              : form.mode === "seller_request"
                ? "Submit Request"
                : "Activate Deal"
        }
        closeButtonText="Cancel"
        isButtonView={true}
        submitLoading={submitLoading}
      >
        <div className="space-y-5">
          {/* ==================== Product Selection ==================== */}
          <FormSection
            title="Product Selection"
            description="Select the store / organization and existing product for this deal."
          >
            <div className="space-y-4">
              {isAdminPanel() && (
                <SellerSearch
                  value={selectedSeller}
                  onSelect={onSellerSelect}
                  error={formik.touched.sellerId ? formik.errors.sellerId : ""}
                />
              )}

              <ProductSearch
                key={form.sellerId || "no-seller"}
                sellerId={form.sellerId}
                value={selectedProduct}
                onSelect={onProductSelect}
                error={
                  (formik.touched.productId && formik.errors.productId) ||
                  (formik.touched.variantId && formik.errors.variantId) ||
                  ""
                }
              />
            </div>
          </FormSection>

          {/* ==================== Deal Information ==================== */}
          <FormSection
            title="Deal Information"
            description="Configure the deal title, type, and pricing details."
          >
            <div className="space-y-4">
              {/* Deal Title */}
              <Input
                label="Deal Title"
                name="title"
                maxLength={200}
                minLength={2}
                limitMessage="Deal title must be between 2 and 150 characters."
                value={form.title}
                onChange={(event) => setField("title", event.target.value)}
                error={formik.touched.title ? formik.errors.title : ""}
                placeholder="Enter deal title"
                required
              />

              {/* Deal Type + Deal Source */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FilterSelect
                  label="Deal Type"
                  name="dealType"
                  options={DEAL_TYPES}
                  value={
                    DEAL_TYPES.find(
                      (option) => option.value === form.dealType,
                    ) || null
                  }
                  onChange={(option) =>
                    setField("dealType", option?.value || "fixed_price")
                  }
                  placeholder="Select deal type"
                  isClearable={false}
                />

                <FilterSelect
                  label="Deal Source"
                  name="dealSource"
                  options={DEAL_SOURCES}
                  value={
                    DEAL_SOURCES.find(
                      (option) => option.value === form.dealSource,
                    ) || null
                  }
                  onChange={(option) =>
                    setField("dealSource", option?.value || "admin_direct")
                  }
                  placeholder="Select deal source"
                  isClearable={false}
                />
              </div>

              <p className="text-sm text-gray-500">
                Uses the selected variant’s existing discounted catalog price.
              </p>
            </div>
          </FormSection>

          {/* ==================== Quantity & Schedule ==================== */}
          <FormSection
            title="Quantity & Schedule"
            description="Set the deal quantity limits and active duration."
          >
            <div className="space-y-4">
              {/* Quantity */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  label="Deal Quantity Allocation"
                  required
                  name="allocatedQuantity"
                  type="number"
                  min="1"
                  max="999999999"
                  step="1"
                  value={form.allocatedQuantity}
                  onChange={(event) =>
                    setField(
                      "allocatedQuantity",
                      event.target.value.replace(/\D/g, "").slice(0, 9),
                    )
                  }
                  error={
                    formik.touched.allocatedQuantity
                      ? formik.errors.allocatedQuantity
                      : ""
                  }
                  limitMessage="Required. Enter a whole number from 1 to 999,999,999 (maximum 9 digits)."
                  showLengthCount={false}
                  onKeyDown={(event) => {
                    if (["-", "+", ".", "e", "E"].includes(event.key)) {
                      event.preventDefault();
                    }
                  }}
                />

                <Input
                  label="Maximum Quantity Per Customer"
                  required={!editingDeal}
                  name="maxQuantityPerOrder"
                  type="number"
                  min="1"
                  max="999999999"
                  step="1"
                  value={form.maxQuantityPerOrder}
                  onChange={(event) =>
                    setField(
                      "maxQuantityPerOrder",
                      event.target.value.replace(/\D/g, "").slice(0, 9),
                    )
                  }
                  error={
                    formik.touched.maxQuantityPerOrder
                      ? formik.errors.maxQuantityPerOrder
                      : ""
                  }
                  limitMessage={
                    editingDeal
                      ? "Optional. Leave blank for no per-order limit; otherwise enter 1 to 999,999,999."
                      : "Required. Whole numbers only, maximum 9 digits (1 to 999,999,999)."
                  }
                  showLengthCount={false}
                  onKeyDown={(event) => {
                    if (["-", "+", ".", "e", "E"].includes(event.key)) {
                      event.preventDefault();
                    }
                  }}
                />
              </div>

              <div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Input
                    name="startAt"
                    type="datetime-local"
                    label="Deal start"
                    required
                    min={
                      editingDeal ? undefined : moment().format("YYYY-MM-DDTHH:mm")
                    }
                    value={form.startAt}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    error={formik.touched.startAt ? formik.errors.startAt : ""}
                  />
                  <Input
                    name="endAt"
                    type="datetime-local"
                    label="Deal end"
                    required
                    min={
                      editingDeal
                        ? form.startAt || undefined
                        : moment.max(
                            moment(),
                            form.startAt ? moment(form.startAt) : moment(),
                          ).format("YYYY-MM-DDTHH:mm")
                    }
                    value={form.endAt}
                    onChange={formik.handleChange}
                    onBlur={formik.handleBlur}
                    error={formik.touched.endAt ? formik.errors.endAt : ""}
                  />
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  Select dates and times in your local timezone (
                  {Intl.DateTimeFormat().resolvedOptions().timeZone}). Approved
                  deals start at the selected time.
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  A product can have only one active or scheduled deal during
                  the same period, including across variants. Paused deals keep
                  their time slot. Choose non-overlapping dates for another deal.
                </p>

                {(formik.touched.startAt || formik.touched.endAt) &&
                  (formik.errors.startAt || formik.errors.endAt) && (
                    <p className="admin-field-error" role="alert">
                      {formik.errors.startAt || formik.errors.endAt}
                    </p>
                  )}
              </div>
            </div>
          </FormSection>

          {/* ==================== Display Settings ==================== */}
          <FormSection
            title="Display Settings"
            description="Configure how the deal is displayed and prioritized."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FilterSelect
                label="Deal Badge"
                name="dealBadge"
                required
                options={DEAL_BADGES.map((badge) => ({
                  label: badge,
                  value: badge,
                }))}
                value={
                  DEAL_BADGES.map((badge) => ({
                    label: badge,
                    value: badge,
                  })).find((option) => option.value === form.dealBadge) || null
                }
                onChange={(option) =>
                  setField("dealBadge", option?.value || "")
                }
                placeholder="Select deal badge"
                isClearable={false}
                error={formik.touched.dealBadge ? formik.errors.dealBadge : ""}
              />

              <Input
                label="Priority"
                type="number"
                value={form.priority}
                onChange={(event) =>
                  setField(
                    "priority",
                    event.target.value.replace(/\D/g, "").slice(0, 5),
                  )
                }
                min="0"
                max="99999"
                step="1"
                limitMessage="Priority allows up to 5 digits; 0 is valid."
                showLengthCount={false}
                onKeyDown={(event) => {
                  if (["-", "+", ".", "e", "E"].includes(event.key)) {
                    event.preventDefault();
                  }
                }}
              />
            </div>
          </FormSection>

          {/* ==================== Seller Request ==================== */}
          {form.mode === "seller_request" && (
            <FormSection
              title="Request Details"
              description="Provide the reason and any additional message for the deal request."
            >
              <div className="space-y-4">
                <Input
                  label="Reason"
                  type="textarea"
                  value={form.reason}
                  onChange={(event) => setField("reason", event.target.value)}
                  error={formik.touched.reason ? formik.errors.reason : ""}
                  placeholder="Why should this product become a deal?"
                  required
                />

                <Input
                  label="Optional Message"
                  type="textarea"
                  value={form.message}
                  onChange={(event) => setField("message", event.target.value)}
                  placeholder="Add any additional context for admin."
                />
              </div>
            </FormSection>
          )}

          {/* ==================== Important Note ==================== */}
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                Deal Product Note
              </p>

              <p className="mt-1 text-xs leading-5 text-amber-800">
                This creates a deal record for the selected existing product. It
                does not create a new product or update the Product Master
                price.
              </p>
            </div>
          </div>
        </div>
      </DefaultModal>
      <DefaultModal
        isOpen={!!detail}
        onClose={() => setDetail(null)}
        title="Deal Product Detail"
        isButtonView={true}
        submitButtonText="Edit Deal"
        closeButtonText="Close"
        onSubmit={() => {
          openEditDeal(detail);
          setDetail(null);
        }}
      >
        {!detail && detailLoading ? (
          <div className="flex min-h-[260px] items-center justify-center">
            <Loader />
          </div>
        ) : detail ? (
          <div className="space-y-5 relative">
            {/* ==================== Deal Overview ==================== */}
            <FormSection
              title="Deal Overview"
              description="Basic information about this deal."
            >
              <div className="absolute right-6 top-5">
                <StatusBadge
                  status={detail.status}
                  color={STATUS_COLOR[detail.status] || "gray"}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormInput
                  label="Product"
                  name="product"
                  value={detail.metadata?.productLabel || detail.title || "—"}
                  disabled
                />

                <FormInput
                  label="Deal Number"
                  name="dealNumber"
                  value={detail.dealNumber || getDealId(detail) || "—"}
                  disabled
                />

                <FormInput
                  label="Deal Badge"
                  name="dealBadge"
                  value={detail.metadata?.dealBadge || "—"}
                  disabled
                />

                <FormInput
                  label="Deal Source"
                  name="dealSource"
                  value={display(detail.metadata?.dealSource)}
                  disabled
                />

                <FormInput
                  label="Max Quantity / Customer"
                  name="maxQuantity"
                  value={detail.maxQuantityPerOrder || "—"}
                  disabled
                />
              </div>
            </FormSection>

            {/* ==================== Schedule & Quantity ==================== */}
            <FormSection
              title="Schedule & Quantity"
              description="Deal validity and available quantity."
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormInput
                  label="Start"
                  name="startAt"
                  value={fmtDateTime(detail.startAt)}
                  disabled
                />

                <FormInput
                  label="End"
                  name="endAt"
                  value={fmtDateTime(detail.endAt)}
                  disabled
                />

                <FormInput
                  label="Allocated Quantity"
                  name="allocatedQuantity"
                  value={num(detail.allocatedQuantity)}
                  disabled
                />

                <FormInput
                  label="Remaining Quantity"
                  name="remainingQuantity"
                  value={remainingQty(detail)}
                  disabled
                />
              </div>
            </FormSection>

            {/* ==================== Notes ==================== */}
            {(detail.metadata?.sellerReason ||
              detail.metadata?.sellerMessage ||
              detail.description) && (
              <FormSection
                title="Notes"
                description="Additional information related to this deal."
              >
                <div className="space-y-4">
                  {detail.metadata?.sellerReason && (
                    <FormInput
                      label="Reason"
                      name="sellerReason"
                      value={detail.metadata.sellerReason}
                      disabled
                    />
                  )}

                  {detail.metadata?.sellerMessage && (
                    <FormInput
                      label="Seller Message"
                      name="sellerMessage"
                      value={detail.metadata.sellerMessage}
                      disabled
                    />
                  )}

                  {!detail.metadata?.sellerReason && detail.description && (
                    <FormInput
                      label="Description"
                      name="description"
                      value={detail.description}
                      disabled
                    />
                  )}
                </div>
              </FormSection>
            )}

            {/* ==================== History ==================== */}

            <div className="space-y-3">
              {(detail.timeline || []).length ? (
                detail.timeline.map((event) => (
                  <div
                    key={event.id || `${event.event_type}-${event.created_at}`}
                    className="rounded-lg border border-gray-200 bg-gray-50 p-3"
                  >
                    <p className="text-sm font-semibold text-[var(--admin-ink)]">
                      {display(event.event_type)}
                    </p>

                    <p className="mt-1 text-xs capitalize text-[var(--admin-muted)]">
                      {fmtDateTime(event.created_at)} ·{" "}
                      {event.actor_role || "system"}
                    </p>

                    {event.reason && (
                      <p className="mt-2 text-xs text-gray-600">
                        <span className="font-medium">Reason:</span>{" "}
                        {event.reason}
                      </p>
                    )}

                    {event.note && (
                      <p className="mt-1 text-xs text-gray-600">
                        <span className="font-medium">Note:</span> {event.note}
                      </p>
                    )}
                  </div>
                ))
              ) : (
                <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-4 py-6 text-center text-sm text-[var(--admin-muted)]">
                  No history recorded.
                </div>
              )}
            </div>
          </div>
        ) : null}
      </DefaultModal>

      {["pause", "resume"].includes(confirm.action) ? (
        <DealStatusConfirmModal
          isOpen={confirm.open}
          action={confirm.action}
          onConfirm={submitAction}
          onCancel={closeConfirm}
          loading={actionLoading}
        />
      ) : (
        <DefaultModal
          isOpen={confirm.open}
          title={`${display(confirm.action)} Deal`}
          onClose={closeConfirm}
          onSubmit={submitAction}
          loading={actionLoading}
          submitButtonText={display(confirm.action)}
          closeButtonText="Cancel"
        >
          {["reject", "cancel"].includes(confirm.action) && (
            <div className="space-y-5">
              {/* Product Summary */}
              {confirm.action === "cancel" && confirm.deal && (
                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-gray-100 bg-[#FFF9ED] px-4 py-3">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-800">
                        Product Information
                      </h3>
                      <p className="text-[11px] text-gray-500">
                        Deal product summary
                      </p>
                    </div>

                    <StatusBadge
                      status={confirm.deal.status}
                      color={STATUS_COLOR[confirm.deal.status] || "gray"}
                    />
                  </div>

                  <div className="p-4 space-y-4">
                    {/* Product Name */}
                    <div>
                      <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-gray-800">
                        Product Name
                      </p>
                      <p className="text-sm font-semibold truncate leading-5 text-gray-800">
                        {confirm.deal.metadata?.productLabel ||
                          confirm.deal.title ||
                          "—"}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-x-5 gap-y-4">
                      {[
                        {
                          label: "SKU",
                          value:
                            confirm.deal.metadata?.productSku ||
                            confirm.deal.variantSku ||
                            "—",
                        },
                        {
                          label: "Category",
                          value: confirm.deal.category || "—",
                        },
                        {
                          label: "Seller",
                          value:
                            getRowSellerName(confirm.deal) ||
                            sellerLookup[String(confirm.deal.sellerId || "")]
                              ?.label ||
                            "—",
                        },
                        {
                          label: "Selling Price",
                          value: money(confirm.deal.sellingPrice),
                          highlight: true,
                        },
                        {
                          label: "Allocated Quantity",
                          value: num(confirm.deal.allocatedQuantity),
                        },
                        {
                          label: "Sold Quantity",
                          value: num(confirm.deal.soldQuantity),
                        },
                      ].map((item) => (
                        <div key={item.label} className="min-w-0">
                          <p className="mb-1 text-xs text-gray-800">
                            {item.label}
                          </p>
                          <p
                            className={`break-words text-sm font-semibold ${
                              item.highlight
                                ? "text-[#A47A20]"
                                : "text-gray-700"
                            }`}
                          >
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Reason Section */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-gray-800">
                    {confirm.action === "cancel"
                      ? "Cancellation Reason"
                      : "Rejection Reason"}
                  </h3>
                  <span className="text-xs text-red-500">*</span>
                </div>

                <Input
                  label=""
                  type="textarea"
                  value={confirm.reason}
                  minLength={10}
                  maxLength={500}
                  showLengthCount
                  limitMessage="Enter at least 10 characters (maximum 500)."
                  errorMessage={reasonError}
                  onChange={(event) =>
                    {
                      const reason = event.target.value;
                      setConfirm((current) => ({ ...current, reason }));
                      if (reason.trim().length >= 10) setReasonError("");
                    }
                  }
                  placeholder={
                    confirm.action === "cancel"
                      ? "Please provide a reason for cancelling this deal..."
                      : "Please provide a reason for rejecting this deal..."
                  }
                />
              </div>
            </div>
          )}

          {confirm.action === "approve" && (
            <div className="space-y-2 py-2">
              <h3 className="text-sm font-semibold text-gray-800">
                Approval Note
              </h3>
              <Input
                label=""
                value={confirm.note}
                onChange={(event) =>
                  setConfirm((current) => ({
                    ...current,
                    note: event.target.value,
                  }))
                }
                placeholder="Enter an optional approval note..."
              />
            </div>
          )}
        </DefaultModal>
      )}
    </div>
  );
};

export default DealManagement;
