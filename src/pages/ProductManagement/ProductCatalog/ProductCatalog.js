import { getProductSellingPricing } from "../../../utils/productSpecialPrice";
/* eslint-disable react-hooks/exhaustive-deps */
import React, {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useDispatch, useSelector } from "react-redux";

// Components
import ToggleButton from "../../../components/Atoms/ToggleButton/ToggleButton";
import ImageGallery from "../../../components/Atoms/ImageGallery/ImageGallery";
import SearchComponent from "../../../components/Atoms/New Table/NewTable";

import { isSellerPanel } from "../../../_helpers/panelConfig";
import { ACCESS_SCOPES, usePermission } from "../../../_helpers/usePermission";
import {
  MdVisibility,
  MdEdit,
  MdDelete,
  MdCheck,
  MdClose,
} from "react-icons/md";

// Redux
import {
  bulkUpdateProducts,
  duplicateProduct,
  enableDisableProductCatalogs,
  getProducts,
  getList as getCategoryList,
  permanentlyDeleteProduct,
  approveDisapprove,
} from "../../../Redux/productSlice";

import { toast } from "sonner";
import { getAllSellerList } from "../../../Redux/StoreSlice";
import ProductStatusBadge from "../../../components/Product/ProductStatusBadge";
import PermissionGuard from "../../../components/Atoms/PermissionGuard/PermissionGuard";
import {
  DataTable,
  ImageThumbnail,
  PageHeader,
  BulkActionBar,
} from "../../../components/Shared";
import ConfirmModal from "../../../components/Shared/ConfirmModal";
import Input from "../../../components/Atoms/Input/Input";
import { getProductImages } from "../../../_helpers/productMedia";
import { useListPage } from "../../../hooks/useListPage";
import { getSelectedSellerOrganizationId } from "../../../_helpers/sellerOrganizationContext";
import {
  formatDateTime12Hour,
  formatLabel,
  truncateToWordBoundary,
} from "../../../utils/formatters";
import { dropdownApi } from "../../../_helpers/dropdownApi";
import { RefreshButton } from "../../../components/Atoms/buttons/exportImport";
import AddButton from "../../../components/Atoms/buttons/AddButton";

const INITIAL_FILTERS = {
  search: "",
  product: {
    value: "All",
    label: "All",
  },
  sellerName: {
    value: "",
    label: "All Seller",
  },
  category: {
    value: "",
    label: isSellerPanel() ? "Select Category" : "Search By Category",
  },
  activationStatus: {
    value: "All",
    label: "All",
  },
  approvalStatus: {
    value: "All",
    label: "All",
  },
  revisionStatus: {
    value: "All",
    label: "All",
  },
  dateFrom: "",
  dateTo: "",
};

const DEFAULT_PAGE_SIZE = 10;

// Temporarily disabled while sellers are allowed to edit products directly.
// Set to true to restore revision filters, status, and admin review actions.
const PRODUCT_REVISIONS_ENABLED = false;

const APPROVAL_STATUS_OPTIONS = [
  { value: "All", label: "All" },
  { value: "Pending", label: "Pending" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
];

const REVISION_STATUS_OPTIONS = [
  { value: "All", label: "All" },
  { value: "none", label: "No Pending Change" },
  { value: "change_pending", label: "Change Pending" },
];

const ACTIVATION_STATUS_OPTIONS = [
  { value: "All", label: "All" },
  { value: "Draft", label: "Draft" },
  { value: "Active", label: "Active" },
  { value: "Inactive", label: "Inactive" },
];

const SELLER_PANEL_ROLES = new Set([
  "seller",
  "seller-admin",
  "seller-sub-admin",
]);

const STATUS_TOGGLEABLE = new Set(["active", "inactive", "draft"]);

const normalizeRevisionFilterValue = (value = "") => {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();

  if (!normalized || normalized === "all") {
    return "";
  }

  return normalized.startsWith("workflow:")
    ? normalized.replace(/^workflow:/, "")
    : normalized;
};

const getProductStatus = (product = {}) =>
  String(product.status || (product.isDisable ? "inactive" : "active"))
    .trim()
    .toLowerCase();

const getProductApprovalStatus = (product = {}) =>
  String(
    product.approvalStatus || (product.approvedAt ? "approved" : "pending"),
  )
    .trim()
    .toLowerCase();

const isProductActive = (product = {}) =>
  getProductStatus(product) === "active";

const getNextToggleStatus = (product = {}) =>
  isProductActive(product) ? "inactive" : "active";

const toNumberOrNull = (value) => {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

const hasVariants = (product = {}) =>
  Array.isArray(product?.variants) && product.variants.length > 0;

const getEffectiveStock = (product = {}) => {
  if (!hasVariants(product)) {
    return toNumberOrNull(product?.stock);
  }

  const variantStocks = product.variants
    .map((variant) => toNumberOrNull(variant?.stock))
    .filter((stock) => stock !== null);

  return variantStocks.length
    ? variantStocks.reduce((total, stock) => total + stock, 0)
    : null;
};

const formatMoney = (value) => {
  const amount = toNumberOrNull(value);

  return amount === null ? "N/A" : `₹${amount.toLocaleString("en-IN")}`;
};

const getInitialFiltersForPath = () => INITIAL_FILTERS;

const ProductCatalog = () => {
  const dispatch = useDispatch();
  const selector = useSelector((state) => state);

  const [sellerListData, setSellerListData] = useState([]);
  const [storeListData, setStoreListData] = useState([]);

  const navigate = useNavigate();
  const { canAccess } = usePermission();
  const location = useLocation();

  const [apiRes, setApiRes] = useState({
    list: [],
    total: 0,
  });

  const [loading, setLoading] = useState(false);
  const [permanentDeleteTarget, setPermanentDeleteTarget] = useState(null);
  const [bulkDeleteConfirmation, setBulkDeleteConfirmation] = useState(null);
  const [sellerLoading, setSellerLoading] = useState(false);
  const [storeLoading, setStoreLoading] = useState(false);

  const [duplicateConfirmation, setDuplicateConfirmation] = useState({
    open: false,
    product: null,
  });

  const [statusConfirmation, setStatusConfirmation] = useState({
    open: false,
    type: null,
    product: null,
    productIds: [],
    nextStatus: null,
    title: "",
    message: "",
    confirmLabel: "Confirm",
    variant: "warning",
  });

  const [categoryOptions, setCategoryOptions] = useState([]);
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [selectedImages, setSelectedImages] = useState(null);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [moderationTarget, setModerationTarget] = useState(null);
  const [rejectionReason, setRejectionReason] = useState("");

  const [filters, setFilters] = useState(() =>
    getInitialFiltersForPath(location.pathname, location.search),
  );

  const [appliedFilters, setAppliedFilters] = useState(() =>
    getInitialFiltersForPath(location.pathname, location.search),
  );

  const didMountRouteRef = useRef(false);
  const productListRequestRef = useRef(0);

  const list = useListPage({
    defaultPageSize: DEFAULT_PAGE_SIZE,
    defaultSortKey: "createdAt",
    defaultSortDir: "desc",
  });

  const selectedRow = list.selectedKeys;
  const setSelectedRow = list.setSelectedKeys;

  const handleAddNavigate = () => navigate("/app/product-catalog/form");

  const [userData, setUserData] = useState(null);

  const isSellerPanelUser = SELLER_PANEL_ROLES.has(userData?.role);
  const sellerView = isSellerPanel();

  const canFilterBySeller = canAccess({
    module: "sellers",
    action: "view",
    scope: ACCESS_SCOPES.PLATFORM,
  });
  // Match the Edit Product page's moderation access rule: catalog moderation
  // is available to admin-panel users and never to seller-panel users.
  const canModerateProducts = !sellerView && !isSellerPanelUser;

  const handleModerateProduct = async (decision) => {
    if (!moderationTarget || !canModerateProducts) return;
    try {
      setLoading(true);
      await dispatch(
        approveDisapprove({
          id: moderationTarget._id,
          status: decision === "approve" ? "active" : "rejected",
          rejectionReason:
            decision === "reject" ? rejectionReason.trim() : null,
        }),
      ).unwrap();
      toast.success(
        decision === "approve" ? "Product approved" : "Product rejected",
      );
      setModerationTarget(null);
      setRejectionReason("");
      await fetchProductsList();
    } catch (error) {
      toast.error(error?.message || error || "Product moderation failed");
    } finally {
      setLoading(false);
    }
  };

  const sellerList = useSelector(
    (state) => state?.store?.getAllSellerListData?.data?.data?.list || [],
  );

  useEffect(() => {
    if (!canFilterBySeller) {
      return;
    }

    const loadSellers = async () => {
      try {
        setSellerLoading(true);

        const response = await dropdownApi.getSellers({
          page: 1,
          limit: 100,
        });

        setSellerListData(response?.list || response || []);
      } catch (error) {
        console.error("Failed to load sellers:", error);
        setSellerListData([]);
      } finally {
        setSellerLoading(false);
      }
    };

    loadSellers();
  }, [canFilterBySeller]);

  useEffect(() => {
    const sellerId = filters?.sellerName?.value;

    if (!sellerId) {
      setStoreListData([]);
      return;
    }

    const loadSellerStores = async () => {
      try {
        setStoreLoading(true);

        const response = await dropdownApi.getSellerOrganizations(sellerId, {
          page: 1,
          limit: 100,
        });

        setStoreListData(response?.list || response || []);
      } catch (error) {
        console.error("Failed to load seller stores:", error);
        setStoreListData([]);
      } finally {
        setStoreLoading(false);
      }
    };

    loadSellerStores();
  }, [filters?.sellerName?.value]);

  const revisionFilter = normalizeRevisionFilterValue(
    appliedFilters?.revisionStatus?.value,
  );

  const isApprovedFilter = appliedFilters?.approvalStatus?.value === "Approved";

  const approvalStatusToApiStatus = {
    Pending: "pending",
    Approved: "approved",
    Rejected: "rejected",
  };

  const getSortByParam = (sortKey, sortDir) => {
    if (sortKey === "price") {
      return sortDir === "asc" ? "price_asc" : "price_desc";
    }

    return sortKey;
  };

  const buildProductQuery = useCallback(
    (page = list.page) => ({
      page,
      limit: list.pageSize,
      keyWord: appliedFilters?.search,
      includeAllStatuses: true,
      sortBy: getSortByParam(list.sortKey, list.sortDir),
      sortDir: list.sortDir,

      ...(isSellerPanelUser
        ? {
            organizationId: getSelectedSellerOrganizationId(),
          }
        : {}),

      ...(appliedFilters?.category?.value
        ? {
            category: appliedFilters.category.value,
          }
        : {}),

      ...(appliedFilters?.sellerName?.value
        ? {
            sellerId: appliedFilters.sellerName.value,
          }
        : {}),

      ...(appliedFilters?.dateFrom
        ? {
            dateFrom: appliedFilters.dateFrom,
          }
        : {}),

      ...(appliedFilters?.dateTo
        ? {
            dateTo: appliedFilters.dateTo,
          }
        : {}),

      ...(appliedFilters?.activationStatus?.value === "Active"
        ? {
            status: "active",
          }
        : {}),

      ...(appliedFilters?.activationStatus?.value === "Inactive"
        ? {
            status: "inactive",
          }
        : {}),

      ...(["Draft", "Scheduled"].includes(
        appliedFilters?.activationStatus?.value,
      )
        ? {
            status: String(appliedFilters.activationStatus.value).toLowerCase(),
          }
        : {}),

      ...(approvalStatusToApiStatus[appliedFilters?.approvalStatus?.value]
        ? {
            approvalStatus:
              approvalStatusToApiStatus[appliedFilters.approvalStatus.value],
          }
        : {}),

      ...(PRODUCT_REVISIONS_ENABLED && revisionFilter
        ? {
            revisionStatus: revisionFilter,
          }
        : PRODUCT_REVISIONS_ENABLED && isApprovedFilter
          ? {
              revisionStatus: "none",
            }
          : {}),
    }),
    [
      appliedFilters,
      isSellerPanelUser,
      list.page,
      list.pageSize,
      list.sortDir,
      list.sortKey,
    ],
  );

  const fetchProductsList = useCallback(async () => {
    const requestId = ++productListRequestRef.current;

    setLoading(true);

    try {
      const query = buildProductQuery(list.page);

      const response = await dispatch(getProducts(query)).unwrap();

      const productData = response?.data || {
        list: [],
        total: 0,
      };

      if (requestId === productListRequestRef.current) {
        setApiRes(productData);
      }
    } catch (err) {
      if (requestId !== productListRequestRef.current) {
        return;
      }

      console.error("Failed to fetch products:", err);

      toast.error(err?.message || err || "Failed to fetch products");
    } finally {
      if (requestId === productListRequestRef.current) {
        setLoading(false);
      }
    }
  }, [dispatch, buildProductQuery, list.page]);

  const updateVisibleProducts = useCallback((productIds, changes) => {
    const ids = new Set(
      (Array.isArray(productIds) ? productIds : [productIds])
        .filter(Boolean)
        .map(String),
    );

    setApiRes((current) => ({
      ...current,
      list: (current?.list || []).map((product) =>
        ids.has(String(product?._id || product?.id))
          ? {
              ...product,
              ...changes,
            }
          : product,
      ),
    }));
  }, []);

  useEffect(() => {
    fetchProductsList();
  }, [fetchProductsList]);

  useEffect(() => {
    if (canFilterBySeller) {
      setSellerLoading(true);

      dispatch(getAllSellerList()).finally(() => {
        setSellerLoading(false);
      });
    }

    setCategoryLoading(true);
    dispatch(
      getCategoryList({
        tree: true,
        limit: 100,
      }),
    )
      .then((res) => {
        const raw = res?.payload?.data?.data || res?.payload?.data || [];

        const flattenTree = (nodes = [], out = [], prefix = "") => {
          nodes.forEach((node) => {
            const name = node?.title || node?.name || node?.categoryKey || "";

            const key = node?.categoryKey || String(node?._id || "");

            if (name && key) {
              out.push({
                value: key,
                label: prefix ? `${prefix} > ${name}` : name,
              });
            }

            const children = node?.children || node?.subCategories || [];

            if (children.length) {
              flattenTree(children, out, prefix ? `${prefix} > ${name}` : name);
            }
          });

          return out;
        };

        const source = Array.isArray(raw) ? raw : raw?.items || raw?.list || [];

        setCategoryOptions([
          {
            value: "",
            label: "All Categories",
          },
          ...flattenTree(source),
        ]);
      })
      .catch(() => {})
      .finally(() => setCategoryLoading(false));
  }, [canFilterBySeller, dispatch]);

  useEffect(() => {
    const nextFilters = getInitialFiltersForPath(
      location.pathname,
      location.search,
    );

    if (!didMountRouteRef.current) {
      didMountRouteRef.current = true;

      setFilters(nextFilters);
      setAppliedFilters(nextFilters);

      return;
    }

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    list.setPage(1);
    list.clearSelection();
  }, [location.pathname, location.search]);

  useEffect(() => {
    const userDataString = sessionStorage.getItem("EcomAdmin");

    if (userDataString) {
      try {
        const parsedData = JSON.parse(userDataString);
        setUserData(parsedData);
      } catch (error) {
        console.error("Error parsing user data:", error);
      }
    }
  }, []);

  const handleImageClick = useCallback((data) => {
    const images = Array.isArray(data) ? data : getProductImages(data);

    if (!images.length) {
      toast.info("No product images available.");
      return;
    }

    setSelectedImages(images);
    setGalleryOpen(true);
  }, []);

  const closeStatusConfirmation = () => {
    if (loading) {
      return;
    }

    setStatusConfirmation({
      open: false,
      type: null,
      product: null,
      productIds: [],
      nextStatus: null,
      title: "",
      message: "",
      confirmLabel: "Confirm",
      variant: "warning",
    });
    setDeactivationReason("");
    setDeactivationReasonError("");
    setDeactivationReasonTouched(false);
  };

  const [deactivationReason, setDeactivationReason] = useState("");
  const [deactivationReasonError, setDeactivationReasonError] = useState("");
  const [deactivationReasonTouched, setDeactivationReasonTouched] = useState(false);
  const executeToggleStatus = async (product, nextStatus) => {
    const apiPayload = {
      _id: [product?._id],
      status: nextStatus,
      isDisable: nextStatus !== "active",
      reason: !isSellerPanelUser && nextStatus === "inactive" ? deactivationReason.trim() : "product_status_toggle",
    };

    const response = await dispatch(
      enableDisableProductCatalogs(apiPayload),
    ).unwrap();

    updateVisibleProducts(product?._id, {
      status: nextStatus,
      isDisable: nextStatus !== "active",
    });

    toast.success(
      response?.message ||
        (nextStatus === "pending_approval"
          ? "Product submitted for admin approval."
          : `Product ${
              nextStatus === "active" ? "enabled" : "disabled"
            } successfully.`),
    );
  };

  const executeBulkStatus = async (productIds, nextStatus) => {
    const apiPayload = {
      _id: productIds,
      status: nextStatus,
      isDisable: nextStatus !== "active",
      reason: !isSellerPanelUser && nextStatus === "inactive" ? deactivationReason.trim() : "product_bulk_status_toggle",
    };

    const response = await dispatch(
      enableDisableProductCatalogs(apiPayload),
    ).unwrap();

    updateVisibleProducts(productIds, {
      status: nextStatus,
      isDisable: nextStatus !== "active",
    });

    toast.success(response?.message || "Products updated successfully.");

    setSelectedRow([]);
  };

  const handleToggle = async (data) => {
    if (!canToggleProduct(data)) {
      toast.error("This product status cannot be toggled from here.");

      return;
    }

    const nextStatus = getNextToggleStatus(data);

    setStatusConfirmation({
      open: true,
      type: "toggle",
      product: data,
      productIds: [],
      nextStatus,
      title:
        nextStatus === "active" ? "Activate Product?" : "Deactivate Product?",
      message: `This will mark "${
        data?.title || data?.name || "this product"
      }" as ${nextStatus}.`,
      confirmLabel: nextStatus === "active" ? "Activate" : "Deactivate",
      variant: nextStatus === "active" ? "success" : "warning",
    });
  };

  const handleSubmitForApproval = (product) => {
    setStatusConfirmation({
      open: true,
      type: "submit_approval",
      product,
      productIds: [],
      nextStatus: "pending_approval",
      title: "Submit product for approval?",
      message: `This will send "${
        product?.title || product?.name || "this product"
      }" to the admin for review. It will remain hidden from customers until approved.`,
      confirmLabel: "Submit for approval",
      variant: "info",
    });
  };

  const hasPendingRevision = (product) =>
    PRODUCT_REVISIONS_ENABLED &&
    (product?.revisionStatus === "change_pending" ||
      Boolean(product?.pendingRevisionId) ||
      Boolean(product?.pendingRevision));

  const canToggleProduct = (product) => {
    const status = getProductStatus(product);

    if (!STATUS_TOGGLEABLE.has(status)) {
      return false;
    }

    if (
      status !== "active" &&
      getProductApprovalStatus(product) !== "approved"
    ) {
      return false;
    }

    return true;
  };

  const canSubmitForApproval = (product) => {
    if (!isSellerPanelUser) {
      return false;
    }

    const status = getProductStatus(product);
    const approvalStatus = getProductApprovalStatus(product);

    return (
      ["draft", "rejected"].includes(status) &&
      ["pending", "rejected"].includes(approvalStatus)
    );
  };

  async function handlePermanentDeleteSubmit() {
    if (!permanentDeleteTarget) {
      return;
    }

    try {
      setLoading(true);

      const res = await dispatch(
        permanentlyDeleteProduct({
          _id: permanentDeleteTarget?._id,
        }),
      ).unwrap();

      toast.success(res?.message || "Product permanently deleted.");

      setPermanentDeleteTarget(null);

      await fetchProductsList();
    } catch (error) {
      toast.error(error?.message || error || "Permanent deletion failed.");
    } finally {
      setLoading(false);
    }
  }

  const handleDuplicateProduct = (product) => {
    setDuplicateConfirmation({
      open: true,
      product,
    });
  };

  const handleDuplicateSubmit = async () => {
    const product = duplicateConfirmation.product;

    try {
      setLoading(true);

      const res = await dispatch(
        duplicateProduct({
          _id: product?._id,
        }),
      ).unwrap();

      const newId = res?.data?.data?._id || res?.data?._id;

      toast.success(res?.message || "Product duplicated successfully.");

      setDuplicateConfirmation({
        open: false,
        product: null,
      });

      await fetchProductsList();

      if (newId) {
        navigate(`/app/product-catalog/form/${newId}`);
      }
    } catch (err) {
      toast.error(err?.message || "Failed to duplicate product.");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusConfirm = async () => {
    if (!isSellerPanelUser && statusConfirmation.nextStatus === "inactive") {
      setDeactivationReasonTouched(true);
      const trimmedReason = deactivationReason.trim();
      if (!trimmedReason) {
        setDeactivationReasonError("Please enter a reason for deactivation.");
        return;
      }
      if (trimmedReason.length < 10) {
        setDeactivationReasonError("Reason must be at least 10 characters.");
        return;
      }
      if (trimmedReason.length > 1000) {
        setDeactivationReasonError("Reason must be no more than 1000 characters.");
        return;
      }
    }
    try {
      setLoading(true);

      if (
        statusConfirmation.type === "toggle" ||
        statusConfirmation.type === "submit_approval"
      ) {
        await executeToggleStatus(
          statusConfirmation.product,
          statusConfirmation.nextStatus,
        );
      } else if (statusConfirmation.type === "bulk_status") {
        await executeBulkStatus(
          statusConfirmation.productIds,
          statusConfirmation.nextStatus,
        );
      }

      await fetchProductsList();
      setDeactivationReason("");
      setDeactivationReasonError("");
      setDeactivationReasonTouched(false);
    } catch (error) {
      toast.error(error?.message || error || "Action failed.");
    } finally {
      setLoading(false);

      setStatusConfirmation({
        open: false,
        type: null,
        product: null,
        productIds: [],
        nextStatus: null,
        title: "",
        message: "",
        confirmLabel: "Confirm",
        variant: "warning",
      });
    }
  };

  const handleSearchApply = () => {
    list.clearSelection();
    setAppliedFilters(filters);
    list.setPage(1);
  };

  useEffect(() => {
    const delay = filters.search !== appliedFilters.search ? 300 : 0;

    const timer = setTimeout(() => {
      list.clearSelection();
      setAppliedFilters(filters);
      list.setPage(1);
    }, delay);

    return () => clearTimeout(timer);
  }, [filters]);

  const clearFilters = () => {
    const nextFilters = getInitialFiltersForPath(location.pathname);

    setFilters(nextFilters);
    setAppliedFilters(nextFilters);
    list.setPage(1);
    list.clearSelection();
  };

  const handleBulkAction = async (action) => {
    if (action === "Active" || action === "Inactive") {
      const nextStatus = action === "Active" ? "active" : "inactive";

      setStatusConfirmation({
        open: true,
        type: "bulk_status",
        product: null,
        productIds: [...selectedRow],
        nextStatus,
        title:
          nextStatus === "active"
            ? "Activate Selected Products?"
            : "Deactivate Selected Products?",
        message: `This will mark ${selectedRow.length} selected product${
          selectedRow.length === 1 ? "" : "s"
        } as ${nextStatus}.`,
        confirmLabel: nextStatus === "active" ? "Activate" : "Deactivate",
        variant: nextStatus === "active" ? "success" : "warning",
      });

      return;
    }

    if (action === "PermanentDelete") {
      setBulkDeleteConfirmation({
        permanent: true,
        productIds: [...selectedRow],
      });
    }
  };

  const handleBulkDeleteConfirm = async () => {
    if (!bulkDeleteConfirmation) {
      return;
    }

    try {
      setLoading(true);

      const action = "permanent_delete";

      const res = await dispatch(
        bulkUpdateProducts({
          productIds: bulkDeleteConfirmation.productIds,
          action,
        }),
      ).unwrap();

      toast.success(res?.message || "Selected products permanently deleted.");

      setSelectedRow([]);
      setBulkDeleteConfirmation(null);

      await fetchProductsList();
    } catch (error) {
      toast.error(error?.message || error || "Bulk product action failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleEditProduct = (id) => {
    navigate(`/app/product-catalog/form/${id}`);
  };

  const productColumns = useMemo(
    () => [
      {
        key: "image",
        label: "Image",
        render: (_, product) => {
          const productImages = getProductImages(product);

          return (
            <ImageThumbnail
              src={productImages[0] || ""}
              images={productImages}
              alt={product?.title || product?.name || "Product"}
              size="sm"
              className="!rounded border-gray-200 bg-gray-50"
              fallbackIcon={<span className="text-xs text-gray-400">No</span>}
              showZoomIcon
              showViewButton
              viewButtonText="View"
              onClick={() => handleImageClick(productImages)}
            />
          );
        },
      },
      {
        key: "title",
        label: "Product",
        sortable: true,
        render: (_, product) => (
          <span className="block max-w-[260px] capitalize">
            {truncateToWordBoundary(product?.title || product?.name || "N/A")}
          </span>
        ),
      },
      {
        key: "Varients",
        label: "Varients",
        render: (_, product) => (
          <span className="block max-w-[160px] mx-auto overflow-hidden text-ellipsis whitespace-nowrap">
            {product?.variants ? product?.variants.length : "0"}
          </span>
        ),
      },
      {
        key: "price",
        label: "Price",
        sortable: true,
        render: (_, product) => {
          const { sellingPrice, isSpecialPrice } = getProductSellingPricing(product);
          return isSpecialPrice ? (
            <div className="flex flex-col gap-1">
              <span>{formatMoney(sellingPrice)}</span>
              <span className="text-xs text-gray-500">Special Price</span>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              <span>{formatMoney(sellingPrice)}</span>
            </div>
          );
        },
      },
      {
        key: "mrp",
        label: "MRP",

        render: (_, product) => formatMoney(getProductSellingPricing(product).mrp),
      },
      {
        key: "stock",
        label: "Stock",
        sortable: true,
        render: (_, product) => {
          const stock = getEffectiveStock(product);

          return (
            <div className="w-full text-center">
              {stock === null ? "N/A" : stock}
            </div>
          );
        },
      },
      {
        key: "status",
        label: "Status",
        render: (_, product) => <ProductStatusBadge status={product?.status} />,
      },
      {
        key: "approvalStatus",
        label: "Approval Status",
        render: (_, product) => (
          <ProductStatusBadge
            status={
              product?.approvalStatus ||
              (product?.approvedAt ? "approved" : "pending")
            }
          />
        ),
      },
      ...(PRODUCT_REVISIONS_ENABLED
        ? [
            {
              key: "revisionStatus",
              label: "Revision Status",
              render: (_, product) => (
                <ProductStatusBadge
                  status={
                    product?.revisionStatus === "change_pending" ||
                    Boolean(product?.pendingRevisionId) ||
                    product?.latestRevisionStatus === "pending"
                      ? "change_pending"
                      : "none"
                  }
                />
              ),
            },
          ]
        : []),
      {
        key: "createdAt",
        label: "Created On",
        sortable: true,
        render: (value) => formatDateTime12Hour(value),
      },
      {
        key: "active",
        label: "Active/Deactive",
        render: (_, product) => {
          if (canSubmitForApproval(product)) {
            return (
              <PermissionGuard module="products" action="status_change" hide>
                <button
                  type="button"
                  onClick={() => handleSubmitForApproval(product)}
                  className="whitespace-nowrap mx-auto rounded-md border border-[var(--admin-gold)] bg-[var(--admin-gold-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--admin-navy)] transition hover:bg-[var(--admin-gold)]"
                >
                  Submit for approval
                </button>
              </PermissionGuard>
            );
          }

          return canToggleProduct(product) ? (
            <div
              className="flex w-full items-center justify-center"
              onClick={(event) => event.stopPropagation()}
              onKeyDown={(event) => event.stopPropagation()}
            >
              <ToggleButton
                isToggle={isProductActive(product)}
                handleClick={() => handleToggle(product)}
                requiredModule="products"
              />
            </div>
          ) : (
            <div className="flex w-full items-center justify-center">
              <span className="whitespace-nowrap text-xs text-gray-400">
                {getProductApprovalStatus(product) === "pending"
                  ? "Pending approval"
                  : getProductStatus(product) === "pending_approval"
                    ? "Awaiting admin approval"
                    : "-"}
              </span>
            </div>
          );
        },
      },
    ],
    [
      canSubmitForApproval,
      canToggleProduct,
      handleDuplicateProduct,
      handleEditProduct,
      handleImageClick,
      handleSubmitForApproval,
      handleToggle,
      hasPendingRevision,
      navigate,
    ],
  );

  return (
    <div className="overflow-x-auto overflow-y-auto">
      <PageHeader
        title={sellerView ? "Products" : "Product Catalog"}
        subtitle={
          sellerView
            ? "Manage your available products by viewing, updating, and organizing."
            : "Manage all products in the catalog"
        }
        breadcrumbs={[
          {
            label: sellerView ? "Catalog" : "Catalog Management",
          },
          {
            label: "Products",
          },
        ]}
        actions={
          <>
            <AddButton onClick={handleAddNavigate} requiredModule="products" />
          </>
        }
      />

      <div className="overflow-hidden rounded-xl border border-[var(--admin-line)] bg-white shadow-sm">
        <section className="border-b border-[var(--admin-line)]">
          <SearchComponent
            showRefresh={true}
            onRefresh={fetchProductsList}
            refreshLoading={loading}
            selectedRow={selectedRow}
            placeholder="Search product name, SKU..."
            setSelectedRow={setSelectedRow}
            filters={filters}
            setFilters={setFilters}
            isSearchShow={true}
            isActivationStatus={true}
            isApprovalOptions={true}
            isRevisionOptions={PRODUCT_REVISIONS_ENABLED}
            isCategory={true}
            isSellerName={canFilterBySeller}
            storeOptions={storeListData}
            isSellerStoreName={canFilterBySeller}
            categoryOptions={categoryOptions}
            categoryLoading={categoryLoading}
            dateFrom={true}
            dateTo={true}
            userOptions={sellerListData}
            sellerLoading={sellerLoading}
            approvalOptions={APPROVAL_STATUS_OPTIONS}
            revisionOptions={REVISION_STATUS_OPTIONS}
            activationStatusOptions={ACTIVATION_STATUS_OPTIONS}
            applyFilters={handleSearchApply}
            handleSearchRemove={clearFilters}
            isActionButton={true}
            isStatusAction={true}
            isPermanentDeleteAction={!sellerView}
            handleAction={handleBulkAction}
            requiredModule="products"
            isSearchDown={false}
            defaultSearchOpen={true}
            exclusiveStatusFilters={false}
            compactFilterBar={true}
            hideFilterActions={true}
            largeSearchInput={true}
          />
        </section>

        <section>
          <DataTable
            columns={productColumns}
            data={apiRes?.list || []}
            loading={loading}
            totalCount={apiRes?.total || 0}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            onSort={list.setSort}
            sortKey={list.sortKey}
            sortDir={list.sortDir}
            selectable
            selectedKeys={selectedRow}
            exportConfig={null}
            onSelectionChange={setSelectedRow}
            bulkActionBar={
              <BulkActionBar
                selectedCount={selectedRow.length}
                totalCount={(apiRes?.list || []).length}
                onClear={() => setSelectedRow([])}
                module="products"
              />
            }
            onRowClick={(product) =>
              navigate(`/app/product-catalog/view/${product?._id}`)
            }
            rowKey={(product) => product?._id || product?.id}
            emptyText="No products found."
            requiredModule="products"
            cardClassName="overflow-hidden rounded-none border-0 shadow-none"
            tableContainerClassName="hide-scrollbar max-h-[calc(100vh-360px)] overflow-x-auto overflow-y-auto pb-2"
            tableClassName="min-w-[1880px]"
            rowActions={(product) => [
              {
                label: "View Product",
                icon: (
                  <MdVisibility
                    aria-hidden="true"
                    size={16}
                    className="text-blue-600"
                  />
                ),
                onClick: () =>
                  navigate(`/app/product-catalog/view/${product?._id}`),
              },
              {
                label: "Edit Product",
                icon: (
                  <MdEdit
                    aria-hidden="true"
                    size={16}
                    className="text-emerald-600"
                  />
                ),
                onClick: () => handleEditProduct(product?._id),
              },
              ...(canModerateProducts
                ? [
                    ...(getProductApprovalStatus(product) !== "approved"
                      ? [
                          {
                            label: "Approve Product",
                            icon: (
                              <MdCheck
                                aria-hidden="true"
                                size={16}
                                className="text-green-600"
                              />
                            ),
                            onClick: () => {
                              setRejectionReason("");
                              setModerationTarget({
                                ...product,
                                decision: "approve",
                              });
                            },
                          },
                        ]
                      : []),
                    ...(getProductApprovalStatus(product) !== "rejected"
                      ? [
                          {
                            label: "Reject Product",
                            icon: (
                              <MdClose
                                aria-hidden="true"
                                size={16}
                                className="text-red-600"
                              />
                            ),
                            className: "text-red-700",
                            onClick: () => {
                              setRejectionReason("");
                              setModerationTarget({
                                ...product,
                                decision: "reject",
                              });
                            },
                          },
                        ]
                      : []),
                  ]
                : []),
              {
                label: "Delete Permanently",
                icon: (
                  <MdDelete
                    aria-hidden="true"
                    size={16}
                    className="text-red-700"
                  />
                ),
                hidden: sellerView,
                className: "text-red-700",
                onClick: () => setPermanentDeleteTarget(product),
              },
            ]}
          />
        </section>
      </div>

      <ConfirmModal
        open={Boolean(moderationTarget)}
        onClose={() => {
          if (!loading) {
            setModerationTarget(null);
            setRejectionReason("");
          }
        }}
        title={
          moderationTarget?.decision === "approve"
            ? "Approve Product?"
            : "Reject Product?"
        }
        message={
          moderationTarget?.decision === "approve" ? (
            `Approve "${moderationTarget?.title || moderationTarget?.name || "this product"}"?`
          ) : (
            <div className="space-y-2">
              <p>
                Reject "
                {moderationTarget?.title ||
                  moderationTarget?.name ||
                  "this product"}
                "?
              </p>
              <textarea
                value={rejectionReason}
                onChange={(event) => setRejectionReason(event.target.value)}
                placeholder="Reason for rejection"
                rows={3}
                className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm"
              />
            </div>
          )
        }
        variant={
          moderationTarget?.decision === "approve" ? "success" : "danger"
        }
        confirmLabel={
          moderationTarget?.decision === "approve"
            ? "Approve Product"
            : "Reject Product"
        }
        loading={loading && Boolean(moderationTarget)}
        onConfirm={() => handleModerateProduct(moderationTarget?.decision)}
      />

      <ConfirmModal
        open={Boolean(permanentDeleteTarget)}
        onClose={() => setPermanentDeleteTarget(null)}
        title="Delete product permanently?"
        message={`This will permanently delete "${
          permanentDeleteTarget?.title ||
          permanentDeleteTarget?.name ||
          "this product"
        }" and its revisions. This cannot be undone. Products with order history cannot be deleted.`}
        variant="danger"
        confirmLabel="Delete Permanently"
        loading={loading && Boolean(permanentDeleteTarget)}
        onConfirm={handlePermanentDeleteSubmit}
      />

      <ConfirmModal
        open={Boolean(bulkDeleteConfirmation)}
        onClose={() => setBulkDeleteConfirmation(null)}
        title="Delete Selected Products Permanently?"
        message={`This permanently deletes ${
          bulkDeleteConfirmation?.productIds?.length || 0
        } selected product(s). Products with order history will be blocked. This cannot be undone.`}
        variant="danger"
        confirmLabel="Delete Permanently"
        loading={loading && Boolean(bulkDeleteConfirmation)}
        onConfirm={handleBulkDeleteConfirm}
      />

      <ConfirmModal
        open={statusConfirmation.open}
        onClose={closeStatusConfirmation}
        title={statusConfirmation.title}
        message={statusConfirmation.message}
        variant={statusConfirmation.variant}
        confirmLabel={statusConfirmation.confirmLabel}
        loading={loading && statusConfirmation.open}
        onConfirm={handleStatusConfirm}
      >
        {!isSellerPanelUser && statusConfirmation.nextStatus === "inactive" && (
          <div>
            <Input
              id="deactivation-reason"
              name="deactivationReason"
              labelName="Reason for deactivation"
              type="textarea"
              value={deactivationReason}
              onChange={(event) => {
                const value = event.target.value;
                setDeactivationReason(value);
                if (!deactivationReasonTouched) return;
                const trimmedValue = value.trim();
                if (!trimmedValue) {
                  setDeactivationReasonError("Please enter a reason for deactivation.");
                } else if (trimmedValue.length < 10) {
                  setDeactivationReasonError("Reason must be at least 10 characters.");
                } else if (trimmedValue.length > 1000) {
                  setDeactivationReasonError("Reason must be no more than 1000 characters.");
                } else {
                  setDeactivationReasonError("");
                }
              }}
              onBlur={() => {
                setDeactivationReasonTouched(true);
                const trimmedValue = deactivationReason.trim();
                if (!trimmedValue) {
                  setDeactivationReasonError("Please enter a reason for deactivation.");
                } else if (trimmedValue.length < 10) {
                  setDeactivationReasonError("Reason must be at least 10 characters.");
                } else {
                  setDeactivationReasonError("");
                }
              }}
              minLength={10}
              maxLength={1000}
              rows={3}
              required
              error={deactivationReasonError}
              className="w-full"
              limitMessage="Reason must be between 10 and 1000 characters."
              inputClassName="w-full"
              placeholder="Explain why this product is being deactivated. This reason will be shared with the seller."
            />
          
          </div>
        )}
      </ConfirmModal>

      <ConfirmModal
        open={duplicateConfirmation.open}
        onClose={() =>
          setDuplicateConfirmation({
            open: false,
            product: null,
          })
        }
        title="Duplicate product?"
        message={`This will create a draft copy of "${
          duplicateConfirmation.product?.title || "this product"
        }". You can edit it before publishing.`}
        variant="info"
        confirmLabel="Duplicate"
        loading={loading && duplicateConfirmation.open}
        onConfirm={handleDuplicateSubmit}
      />

      <ImageGallery
        images={selectedImages}
        isOpen={galleryOpen}
        onClose={() => setGalleryOpen(false)}
      />
    </div>
  );
};

export default ProductCatalog;
