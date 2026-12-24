import { apiRequest } from "../../../_helpers/apiConfig";
import { ENDPOINTS } from "../../../_helpers/endpoints";
import { cancellationRefundBreakdown } from "../../../utils/cancellationRefund";
import { cancellationRequesterLabel } from "../../../utils/cancellationRequester";
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useDispatch, useSelector } from "react-redux";
import {
  MdCancel,
  MdCheckCircle,
  MdReplay,
  MdVisibility,
  MdPayment,
} from "react-icons/md";

import DefaultModal from "../../../components/Atoms/Modal/DefaultRightSideModal";
import Input from "../../../components/Atoms/Input/Input";
import {
  ConfirmModal,
  DataTable,
  FilterBar,
  OrderLink,
  PageHeader,
  StatusBadge,
} from "../../../components/Shared";
import {
  getCancellationList,
  retryCancellation,
  approveCancellation,
  rejectCancellation,
  approveCancellationRefund,
  completeCancellationRefund,
} from "../../../Redux/orderSlice";
import { ACTIONS, usePermission } from "../../../_helpers/usePermission";
import { useListPage } from "../../../hooks/useListPage";
import { formatDateTime12Hour, formatLabel } from "../../../utils/formatters";
import FormSection from "../../../components/Atoms/FormSection/FormSection";
import { EmptyState } from "../Orders/components/ViewOrders";
import { exportToExcelWorkbook } from "../../../_helpers/exportToCsv";

const STATUSES = [
  "requested",
  "approved",
  "processing",
  "refund_pending",
  "manual_review",
  "completed",
  "failed",
  "rejected",
];
const REFUND_STATUSES = [
  "not_started",
  "not_required",
  "pending",
  "provider_pending",
  "manual_review",
  "completed",
  "failed",
];
const SCOPES = ["full", "partial"];
const getInitialQuery = (key) =>
  new URLSearchParams(window.location.search).get(key) || "";

const STATUS_COLOR = {
  requested: "yellow",
  approved: "blue",
  processing: "blue",
  refund_pending: "yellow",
  manual_review: "orange",
  completed: "green",
  failed: "red",
  rejected: "red",
};
const cancellationStatusLabel = (status) =>
  ({
    requested: "Cancellation Requested",
    approved: "Cancellation Approved",
    processing: "Cancellation Processing",
    refund_pending: "Refund Pending",
    manual_review: "Manual Refund Review",
    completed: "Cancelled",
    failed: "Cancellation Failed",
    rejected: "Cancellation Rejected",
  })[String(status || "").toLowerCase()] || formatLabel(status);

const CLASS_TEXT_XS_MUTED = "text-sm text-[#252238]";
const CLASS_TEXT_XS_GRAY = "text-sm text-[#252238]";
const CLASS_TEXT_SM_GRAY = "text-sm text-gray-700";
const CLASS_DETAIL_LABEL = "text-[#252238] text-sm";
const CLASS_DETAIL_VALUE = "font-medium text-gray-800";
const CLASS_DETAIL_SECTION = "border-t border-gray-100 pt-3";
const CLASS_MODAL_BODY = "mt-3";
const CLASS_ACTION_ICON_BLUE = "text-blue-600";
const CLASS_ACTION_ICON_RED = "text-red-600";
const CLASS_ACTION_ICON_GREEN = "text-green-600";
const CLASS_ACTION_ICON_ORANGE = "text-orange-600";
const CLASS_MANUAL_REFUND_BODY = "space-y-4";
const CLASS_SECTION_TITLE = "mb-3 text-sm font-semibold text-gray-900";
const CLASS_GRID_2_COL = "grid grid-cols-1 gap-3 sm:grid-cols-2";
const CLASS_CARD_WHITE = "rounded-lg border border-gray-100 bg-white p-3";
const CLASS_TEXT_SM_MEDIUM_GRAY = "mt-1 text-sm font-medium text-gray-800";
const CLASS_AMOUNT_CARD = "rounded-xl border border-gray-200 p-4";
const CLASS_AMOUNT_TITLE = "mt-1 text-lg font-bold text-gray-900";
const CLASS_STATUS_CARD = "rounded-xl border border-gray-200 bg-white p-4";
const CLASS_MT_2 = "mt-2";
const CLASS_FONT_MEDIUM_GRAY = "font-medium text-gray-700";

const FILTER_FIELDS = [
  // { key: "search", type: "text", label: "Search", width: "w-56" },
  // { key: "orderId", type: "text", label: "Order #", width: "w-48" },
  // // {
  //   key: "buyerId",
  //   type: "asyncDropdown",
  //   label: "Buyer",
  //   width: "w-52",
  //   load: (search) =>
  //     dropdownApi.getBuyers({
  //       keyWord: search,
  //       searchFields: "full_name,email",
  //     }),
  // },
  {
    key: "status",
    type: "select",
    label: "Status",
    options: STATUSES.map((s) => ({
      value: s,
      label: cancellationStatusLabel(s),
    })),
  },
  {
    key: "refundStatus",
    type: "select",
    label: "Refund",
    options: REFUND_STATUSES.map((s) => ({
      value: s,
      label: formatLabel(s),
    })),
  },
  {
    key: "scope",
    type: "select",
    label: "Scope",
    options: SCOPES.map((s) => ({
      value: s,
      label: formatLabel(s),
    })),
  },
  { key: "fromDate", type: "date", label: "From" },
  { key: "toDate", type: "date", label: "To" },
];

const unwrapList = (payload = {}) => {
  const data = payload?.data?.data ?? payload?.data ?? payload;

  const list = Array.isArray(data)
    ? data
    : (data?.list ?? data?.items ?? data?.cancellations ?? data?.results ?? []);

  return {
    list: Array.isArray(list) ? list : [],
    total: Number(
      data?.total ?? data?.totalCount ?? data?.count ?? list.length,
    ),
  };
};

const fmt = (value) => formatDateTime12Hour(value, "—");
const display = (v = "") => String(v || "—").replace(/_/g, " ");
const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const RefundBreakdown = ({ record }) => {
  const breakdown = cancellationRefundBreakdown(record);
  return (
    <div className="mt-3 space-y-2 text-xs">
      {[
        ["Item refund (after discounts, including item tax)", breakdown.items],
        ["Shipping refund", breakdown.shipping],
        [
          "Platform fee refund (including applicable GST)",
          breakdown.platformFee,
        ],
        ["Wallet refund", breakdown.wallet],
        ["Payment / manual refund", breakdown.provider],
      ].map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <span className="text-gray-500">{label}</span>
          <span className="font-medium text-gray-900">
            {value === null ? "Not recorded" : money(value)}
          </span>
        </div>
      ))}
      <p className="pt-1 text-gray-500">
        Wallet and payment amounts show how the total is returned. Completion is
        shown in Refund Status.
      </p>
    </div>
  );
};

const normalizeCancellation = (row = {}) => {
  const items = Array.isArray(row.items) ? row.items : [];
  return {
    ...row,
    id: row.id || row._id,
    cancellationNumber: row.cancellationNumber || row.cancellation_number,
    orderId: row.orderId || row.order_id,
    orderNumber: row.orderNumber || row.order_number,
    refundStatus: row.refundStatus || row.refund_status,
    refundAmount: Number(row.refundAmount ?? row.refund_amount ?? 0),
    walletRefundAmount: Number(
      row.walletRefundAmount ?? row.wallet_refund_amount ?? 0,
    ),
    providerRefundAmount: Number(
      row.providerRefundAmount ?? row.provider_refund_amount ?? 0,
    ),
    refundMethod: row.refundMethod || row.refund_method,
    paymentProvider: row.paymentProvider || row.payment_provider,
    providerRefundId: row.providerRefundId || row.provider_refund_id,
    sourceOrderStatus: row.sourceOrderStatus || row.source_order_status,
    inventoryStatus: row.inventoryStatus || row.inventory_status,
    shipmentStatus: row.shipmentStatus || row.shipment_status,
    financeStatus: row.financeStatus || row.finance_status,
    requestedByRole: row.requestedByRole || row.requested_by_role,
    refundDestination:
      row.refundDestination ||
      row.metadata?.refundDestination ||
      "original_payment_method",
    createdAt: row.createdAt || row.created_at,
    sellerScoped: Boolean(row.sellerScoped ?? row.seller_scoped),
    sellerCanReview: Boolean(row.sellerCanReview ?? row.seller_can_review),
    sellerCancelledValue: items.reduce(
      (sum, item) =>
        sum +
        Math.max(
          0,
          Number(item.itemAmount || item.item_amount || 0) -
            Number(item.discountAmount || item.discount_amount || 0),
        ),
      0,
    ),
    sellerFinanceAdjustments: Array.isArray(
      row.metadata?.sellerFinance?.adjustments,
    )
      ? row.metadata.sellerFinance.adjustments
      : [],
  };
};

const refundSource = (row = {}) => {
  if (row.status === "requested") return "Awaiting cancellation approval";
  if (row.status === "rejected") return "No refund — request rejected";
  if (row.sellerScoped)
    return row.refundStatus === "not_required"
      ? "No customer refund required"
      : "Managed by platform";
  if (row.refundStatus === "not_required")
    return row.paymentProvider === "cod"
      ? "No refund — COD not collected"
      : "No captured payment";
  const sources = [];
  if (row.providerRefundAmount > 0)
    sources.push(
      row.paymentProvider === "razorpay"
        ? "Platform via Razorpay"
        : "Admin manual refund",
    );
  if (row.walletRefundAmount > 0) sources.push("Platform wallet");
  return (
    sources.join(" + ") ||
    (row.refundMethod === "manual" ? "Admin manual refund" : "Platform")
  );
};

const Cancellations = () => {
  const dispatch = useDispatch();
  const { isSeller } = usePermission();
  const selector = useSelector((s) => s.order);
  const payload = unwrapList(selector.cancellationListData);
  const cancellations = payload.list.map(normalizeCancellation);

  const list = useListPage({
    defaultPageSize: 10,
    defaultSortKey: "created_at",
    defaultSortDir: "desc",
    defaultFilters: { orderId: getInitialQuery("orderId") },
  });
  const { toQueryParams } = list;

  const [loading, setLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState(null);
  const [retryConfirm, setRetryConfirm] = useState({
    open: false,
    item: null,
    note: "",
  });
  const [manualRefundErrors, setManualRefundErrors] = useState({});
  const [manualRefund, setManualRefund] = useState({
    open: false,
    item: null,
    referenceId: "",
    proofUrl: "",
    note: "",
  });
  const [approveRefund, setApproveRefund] = useState({
    open: false,
    item: null,
    note: "",
  });
  const [approveRequest, setApproveRequest] = useState({
    open: false,
    item: null,
    note: "",
  });
  const [approveNoteTouched, setApproveNoteTouched] = useState(false);
  const [rejectRequest, setRejectRequest] = useState({
    open: false,
    item: null,
    reason: "",
  });
  const [rejectReasonTouched, setRejectReasonTouched] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchCancellations = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = toQueryParams();
      await dispatch(
        getCancellationList({
          ...params,
          offset: (params.page - 1) * params.limit,
        }),
      ).unwrap();
    } catch (err) {
      const msg = err?.message || "Failed to load cancellations";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [dispatch, toQueryParams]);

  useEffect(() => {
    fetchCancellations();
  }, [fetchCancellations]);

  const handleExportCancellations = useCallback(async () => {
    try {
      setExportLoading(true);

      const params = toQueryParams();

      const response = await dispatch(
        getCancellationList({
          ...params,
          page: 1,
          limit: payload.total || payload.list.length,
          offset: 0,
        }),
      ).unwrap();

      const exportPayload = unwrapList(response);
      const allCancellations = exportPayload.list.map(normalizeCancellation);

      if (!allCancellations.length) {
        toast.info("No cancellations available to export.");
        return;
      }

      const exportColumns = [
        { key: "cancellationNumber", label: "Cancellation Number" },
        { key: "orderNumber", label: "Order Number" },
        { key: "requestedBy", label: "Requested By" },
        { key: "status", label: "Cancellation Status" },
        { key: "refundStatus", label: "Refund Status" },
        { key: "refundSource", label: "Refunded Through" },
        { key: "refundAmount", label: "Customer Refund" },
        { key: "sellerCancelledValue", label: "Seller Impact Amount" },
        { key: "financeImpact", label: "Seller Finance Impact" },
        { key: "scope", label: "Order Scope" },
        { key: "createdAt", label: "Created Date" },
      ];

      const exportRows = allCancellations?.map((row) => ({
        cancellationNumber: row.cancellationNumber || row?.id || "N/A",

        orderNumber: row.orderNumber || row.orderId || "N/A",

        requestedBy: cancellationRequesterLabel(row) || "N/A",

        status: cancellationStatusLabel(row.status),

        refundStatus: display(row.refundStatus),

        refundSource: refundSource(row),

        refundAmount: money(row.refundAmount),

        sellerCancelledValue: money(row.sellerCancelledValue),

        financeImpact: row.sellerFinanceAdjustments.length
          ? "Recovered from settlement"
          : row.status === "requested"
            ? "Pending approval — no adjustment"
            : row.status === "rejected"
              ? "No adjustment — request rejected"
              : "No payout — cancelled before settlement",

        scope: display(row.scope),

        createdAt: fmt(row.createdAt),
      }));

      const exported = exportToExcelWorkbook(
        [
          {
            name: "Cancellations",
            title: "Cancellations",
            data: exportRows,
            columns: exportColumns,
          },
        ],
        "Cancellations.xlsx",
      );

      if (exported) {
        toast.success(
          `${allCancellations.length} cancellations exported successfully.`,
        );
      } else {
        toast.error("Unable to export cancellations.");
      }
    } catch (error) {
      console.error("Cancellations export error:", error);
      toast.error(error?.message || "Failed to export cancellations.");
    } finally {
      setExportLoading(false);
    }
  }, [dispatch, toQueryParams, payload.total, payload.list.length]);

  const hasProcessingRefunds = cancellations.some((row) =>
    ["pending", "provider_pending"].includes(row.refundStatus),
  );
  useEffect(() => {
    if (!hasProcessingRefunds) return undefined;
    const timer = setInterval(() => {
      const params = toQueryParams();
      dispatch(
        getCancellationList({
          ...params,
          offset: (params.page - 1) * params.limit,
        }),
      );
    }, 5000);
    return () => clearInterval(timer);
  }, [hasProcessingRefunds, dispatch, toQueryParams]);

  useEffect(() => {
    setDetail((current) => {
      if (!current) return current;
      const updated = unwrapList(selector.cancellationListData).list.find(
        (row) =>
          String(row.id || row._id) === String(current.id || current._id),
      );
      return updated ? normalizeCancellation(updated) : current;
    });
  }, [selector.cancellationListData]);

  const handleRetry = useCallback(async () => {
    if (isSeller) {
      toast.error("Cancellation refund retry is admin-only");
      return;
    }
    const { item, note } = retryConfirm;
    if (!item) return;
    try {
      setActionLoading(true);
      await dispatch(
        retryCancellation({ cancellationId: item._id || item.id, note }),
      ).unwrap();
      toast.success("Cancellation refund retried");
      setRetryConfirm({ open: false, item: null, note: "" });
      fetchCancellations();
    } catch (err) {
      toast.error(err?.message || "Retry failed");
    } finally {
      setActionLoading(false);
    }
  }, [isSeller, retryConfirm, dispatch, fetchCancellations]);

  const handleSyncRefund = useCallback(
    async (row) => {
      if (isSeller || actionLoading) return;
      try {
        setActionLoading(true);
        await apiRequest(
          "POST",
          ENDPOINTS.cancellations.syncRefund(row._id || row.id),
          {},
        );
        toast.success("Refund status checked with Razorpay");
        await fetchCancellations();
      } catch (err) {
        toast.error(err?.message || "Unable to check refund status");
      } finally {
        setActionLoading(false);
      }
    },
    [isSeller, actionLoading, fetchCancellations],
  );

  const handleManualRefund = useCallback(async () => {
    if (isSeller) {
      toast.error("Manual cancellation refund is admin-only");
      return;
    }
    const { item, referenceId, proofUrl, note } = manualRefund;
    if (!item) return;
    if (
      item.providerRefundId ||
      item.provider_refund_id ||
      item.metadata?.refundSubmissionUncertain ||
      ["queued", "submitting"].includes(item.metadata?.refundSubmissionState)
    ) {
      toast.error(
        "An existing refund must be reconciled before recording a manual transfer.",
      );
      return;
    }
    const errors = {};
    const reference = referenceId.trim();
    const proof = proofUrl.trim();
    if (reference.length < 3 || reference.length > 180) {
      errors.referenceId =
        "Enter the refund transaction reference (3–180 characters).";
    }
    if (proof) {
      try {
        const url = new URL(proof);
        if (!["http:", "https:"].includes(url.protocol) || proof.length > 1000)
          throw new Error("Invalid link");
      } catch {
        errors.proofUrl =
          "Enter a full http:// or https:// proof link, or leave this optional field blank.";
      }
    }
    if (note.trim().length > 1000)
      errors.note = "Note must be 1,000 characters or fewer.";
    setManualRefundErrors(errors);
    if (Object.keys(errors).length) return;
    try {
      setActionLoading(true);
      await dispatch(
        completeCancellationRefund({
          cancellationId: item._id || item.id,
          referenceId: reference,
          proofUrl: proof || null,
          note: note.trim(),
        }),
      ).unwrap();
      toast.success("Manual refund completed");
      setManualRefund({
        open: false,
        item: null,
        referenceId: "",
        proofUrl: "",
        note: "",
      });
      fetchCancellations();
    } catch (err) {
      toast.error(err?.message || "Manual refund failed");
    } finally {
      setActionLoading(false);
    }
  }, [isSeller, manualRefund, dispatch, fetchCancellations]);

  const handleApproveRefund = useCallback(async () => {
    if (isSeller || !approveRefund.item) return;
    if (approveRefund.note.length > 1000) {
      toast.error(
        `Approval note is ${approveRefund.note.length.toLocaleString()} characters. The maximum is 1,000.`,
      );
      return;
    }
    try {
      setActionLoading(true);
      await dispatch(
        approveCancellationRefund({
          cancellationId: approveRefund.item._id || approveRefund.item.id,
          note: approveRefund.note,
        }),
      ).unwrap();
      toast.success("Refund approved and queued for processing");
      setApproveRefund({ open: false, item: null, note: "" });
      fetchCancellations();
    } catch (err) {
      toast.error(
        (typeof err === "string" && err) ||
          err?.message ||
          err?.error?.message ||
          "Refund approval failed",
      );
    } finally {
      setActionLoading(false);
    }
  }, [isSeller, approveRefund, dispatch, fetchCancellations]);

  const handleApproveRequest = useCallback(async () => {
    if (!approveRequest.item) return;
    const approvalNoteLength = approveRequest.note.trim().length;
    setApproveNoteTouched(true);
    if (approvalNoteLength > 0 && approvalNoteLength < 3) return;
    if (approveRequest.note.length > 1000) return;
    try {
      setActionLoading(true);
      await dispatch(
        approveCancellation({
          cancellationId: approveRequest.item._id || approveRequest.item.id,
          note: approveRequest.note,
        }),
      ).unwrap();
      toast.success("Selected product cancellation approved");
      setApproveNoteTouched(false);
      setApproveRequest({ open: false, item: null, note: "" });
      fetchCancellations();
    } catch (err) {
      toast.error(err?.message || "Cancellation approval failed");
    } finally {
      setActionLoading(false);
    }
  }, [approveRequest, dispatch, fetchCancellations]);

  const handleRejectRequest = useCallback(async () => {
    if (!rejectRequest.item) return;
    const reasonLength = rejectRequest.reason.trim().length;
    setRejectReasonTouched(true);
    if (reasonLength < 3 || rejectRequest.reason.length > 1000) {
      return;
    }
    try {
      setActionLoading(true);
      await dispatch(
        rejectCancellation({
          cancellationId: rejectRequest.item._id || rejectRequest.item.id,
          reason: rejectRequest.reason.trim(),
        }),
      ).unwrap();
      toast.success("Cancellation request rejected");
      setRejectReasonTouched(false);
      setRejectRequest({ open: false, item: null, reason: "" });
      fetchCancellations();
    } catch (err) {
      toast.error(err?.message || "Cancellation rejection failed");
    } finally {
      setActionLoading(false);
    }
  }, [rejectRequest, dispatch, fetchCancellations]);

  const COLUMNS = [
    {
      key: "cancellationNumber",
      label: "Cancellation",
      render: (v, row) => (
        <div className="flex flex-col gap-1">
          <span className={`font-inter ${CLASS_TEXT_XS_GRAY}`}>
            {v || String(row.id || "—").slice(-8)}
          </span>
          {isSeller && (
            <div className={CLASS_TEXT_XS_MUTED}>
              <OrderLink
                orderId={row.orderId || row.order_id}
                orderNumber={row.orderNumber || row.order_number}
              />
            </div>
          )}
        </div>
      ),
    },
    {
      key: "orderId",
      label: "Order #",
      render: (v, row) => (
        <OrderLink
          orderId={row.orderId || row.order_id || v}
          orderNumber={row.orderNumber || row.order_number}
        />
      ),
    },
    {
      key: "requestedByRole",
      label: "Requested By",
      render: (_value, row) => cancellationRequesterLabel(row),
    },
    {
      key: "status",
      label: "Cancellation Status",
      sortable: false,
      render: (v) => (
        <StatusBadge
          status={v === "requested" ? "cancellation_requested" : v}
          label={cancellationStatusLabel(v)}
          dot
          appearance="order"
        />
      ),
    },
    {
      key: "refundStatus",
      label: "Refund Status",
      render: (v, row) => (
        <StatusBadge
          status={v || "not_started"}
          label={
            v === "completed"
              ? "Completed"
              : row.metadata?.refundSubmissionUncertain
                ? "Needs Review"
                : row.metadata?.refundSubmissionState === "queued"
                  ? "Queued"
                  : row.metadata?.refundSubmissionState === "submitting"
                    ? "Submitting"
                    : v === "provider_pending"
                      ? "Processing at Razorpay"
                      : display(v)
          }
          dot
          appearance="order"
        />
      ),
    },
    {
      key: "paymentProvider",
      label: "Refunded Through",
      render: (_, row) => (
        <span className={CLASS_TEXT_SM_GRAY}>{refundSource(row)}</span>
      ),
    },
    {
      key: "refundAmount",
      label: isSeller ? "My Cancelled Item Value" : "Customer Refund",
      sortable: false,
      render: (v, row) => {
        const fee = cancellationRefundBreakdown(row).platformFee;
        return (
          <div className="text-sm font-medium">
            {money(v)}
            {!isSeller && fee !== null && (
              <div className="text-xs font-normal text-gray-500">
                {`Includes ${money(fee)} platform fee / GST`}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: "sellerCancelledValue",
      label: isSeller ? "My Settlement Impact" : "Seller Impact",
      render: (v, row) => (
        <div className="text-xs">
          {!isSeller && <div className={CLASS_DETAIL_VALUE}>{money(v)}</div>}
          <div className={CLASS_DETAIL_LABEL}>
            {row.status === "requested"
              ? "Pending approval — no adjustment"
              : row.status === "rejected"
                ? "No adjustment — request rejected"
                : row.sellerFinanceAdjustments.length
                  ? "Recovered from settlement"
                  : [
                        "pending_payment",
                        "payment_failed",
                        "confirmed",
                        "processing",
                        "packed",
                        "ready_to_ship",
                        "on_hold",
                      ].includes(row.sourceOrderStatus)
                    ? "No payout — cancelled before settlement"
                    : display(row.financeStatus || "pending")}
          </div>
        </div>
      ),
    },
    {
      key: "scope",
      label: "Order Scope",
      render: (v) => <span className="text-sm capitalize">{v || "—"}</span>,
    },
    {
      key: "createdAt",
      label: "Created",
      sortable: false,
      render: (v) => <span className={CLASS_TEXT_XS_MUTED}>{fmt(v)}</span>,
    },
  ];
  const filters = isSeller
    ? FILTER_FIELDS.filter(
        (field) => field.key !== "buyerId" && field.key !== "scope",
      )
    : FILTER_FIELDS;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Cancellations"
        subtitle={
          isSeller
            ? "View cancellations and settlement impact for only your products."
            : "Manage full-order and product-line cancellations and customer refunds"
        }
        breadcrumbs={[
          { label: isSeller ? "Orders" : "Returns & Cancellations" },
          { label: "Cancellations" },
        ]}
      />

      <DataTable
        columns={
          isSeller
            ? COLUMNS.filter((column) => column.key !== "orderId")
            : COLUMNS
        }
        data={cancellations}
        searchPlaceholder="Search cancellation..."
        loading={loading}
        total={payload.total}
        listPage={list}
        onRefresh={fetchCancellations}
        emptyMessage="No cancellations found"
        filterBar={<FilterBar fields={filters} listPage={list} />}
        rowActions={(row) => {
          const actions = [
            {
              label: "View Details",
              icon: (
                <MdVisibility
                  aria-hidden="true"
                  size={16}
                  className={CLASS_ACTION_ICON_BLUE}
                />
              ),
              onClick: () => setDetail(row),
            },
          ];

          if (
            row.status === "requested" &&
            (!isSeller || row.sellerCanReview)
          ) {
            actions.push({
              label: "Approve Cancellation",
              icon: (
                <MdCheckCircle
                  aria-hidden="true"
                  size={16}
                  className={CLASS_ACTION_ICON_BLUE}
                />
              ),
              requiredModule: "cancellations",
              requiredAction: ACTIONS.APPROVE,
              onClick: () => {
                setApproveNoteTouched(false);
                setApproveRequest({ open: true, item: row, note: "" });
              },
            });
            actions.push({
              label: "Reject Cancellation",
              icon: (
                <MdCancel
                  aria-hidden="true"
                  size={16}
                  className={CLASS_ACTION_ICON_RED}
                />
              ),
              requiredModule: "cancellations",
              requiredAction: ACTIONS.REJECT,
              onClick: () => {
                setRejectReasonTouched(false);
                setRejectRequest({ open: true, item: row, reason: "" });
              },
            });
          }

          if (
            !isSeller &&
            ["refund_pending", "failed"].includes(row.status) &&
            !["queued", "submitting"].includes(
              row.metadata?.refundSubmissionState,
            ) &&
            !row.metadata?.refundSubmissionUncertain
          ) {
            actions.push({
              label: "Retry Refund",
              icon: (
                <MdReplay
                  aria-hidden="true"
                  size={16}
                  className={CLASS_ACTION_ICON_ORANGE}
                />
              ),
              requiredModule: "cancellations",
              requiredAction: ACTIONS.UPDATE,
              onClick: () =>
                setRetryConfirm({
                  open: true,
                  item: row,
                  note: "",
                }),
            });
          }

          if (
            !isSeller &&
            row.providerRefundId &&
            row.refundStatus !== "completed"
          ) {
            actions.push({
              label: "Check Razorpay Refund",
              icon: (
                <MdReplay
                  aria-hidden="true"
                  size={16}
                  className={CLASS_ACTION_ICON_BLUE}
                />
              ),
              requiredModule: "cancellations",
              requiredAction: ACTIONS.UPDATE,
              onClick: () => handleSyncRefund(row),
            });
          }

          if (
            !isSeller &&
            row.status === "manual_review" &&
            !row.providerRefundId &&
            !row.provider_refund_id &&
            !row.metadata?.refundSubmissionUncertain &&
            !["queued", "submitting"].includes(
              row.metadata?.refundSubmissionState,
            )
          ) {
            if (
              !row.metadata?.refundSubmissionUncertain &&
              (row.paymentProvider === "razorpay" ||
                row.providerRefundAmount <= 0)
            )
              actions.push({
                label: "Approve Refund",
                icon: (
                  <MdCheckCircle
                    aria-hidden="true"
                    size={16}
                    className={CLASS_ACTION_ICON_BLUE}
                  />
                ),
                requiredModule: "cancellations",
                requiredAction: ACTIONS.UPDATE,
                onClick: () =>
                  setApproveRefund({ open: true, item: row, note: "" }),
              });
            if (
              row.providerRefundAmount > 0 &&
              (row.paymentProvider !== "razorpay" ||
                row.metadata?.manualRefundRequired ||
                row.lastError ||
                row.last_error)
            ) {
              actions.push({
                label: "Complete Manual Refund",
                icon: (
                  <MdPayment
                    aria-hidden="true"
                    size={16}
                    className={CLASS_ACTION_ICON_GREEN}
                  />
                ),
                requiredModule: "cancellations",
                requiredAction: ACTIONS.UPDATE,
                onClick: () =>
                  setManualRefund({
                    open: true,
                    item: row,
                    referenceId: "",
                    proofUrl: "",
                    note: "",
                  }),
              });
            }
          }

          return actions;
        }}
        exportConfig={{
          onClick: handleExportCancellations,
          label: "Export",
          disabled: loading || exportLoading || !cancellations.length,
        }}
      />

      {/* Detail */}
      <DefaultModal
        isOpen={Boolean(detail)}
        onClose={() => setDetail(null)}
        title="Cancellation Details"
        isButtonView={false}
      >
        {detail && (
          <div className="space-y-5">
            {/* ==================== Admin Warning ==================== */}
            {isSeller &&
              detail.status === "requested" &&
              !detail.sellerCanReview && (
                <div className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <div className="mt-0.5 text-amber-600">⚠</div>

                  <div>
                    <p className="text-sm font-semibold text-amber-900">
                      Admin approval required
                    </p>

                    <p className="mt-1 text-xs leading-5 text-amber-800">
                      This request contains products from multiple sellers. Only
                      an admin can approve or reject the combined request.
                    </p>
                  </div>
                </div>
              )}

            {/* ==================== Cancellation Summary ==================== */}
            <FormSection
              title="Cancellation Summary"
              description="Overview of the cancellation request and its current status."
            >
              <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                      Cancellation
                    </p>

                    <p className="mt-1 truncate font-mono text-sm font-semibold text-gray-900">
                      {detail.cancellationNumber || detail.id || "—"}
                    </p>
                  </div>

                  <StatusBadge
                    status={detail.status || "pending"}
                    color={STATUS_COLOR[detail.status] || "gray"}
                  />
                </div>
              </div>
            </FormSection>

            {/* ==================== Reference Information ==================== */}
            <FormSection
              title="Reference Information"
              description="Order and cancellation information associated with this request."
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-medium text-gray-500">Order</p>

                  <div className="mt-1 text-sm font-medium">
                    <OrderLink
                      orderId={detail.orderId || detail.order_id}
                      orderNumber={detail.orderNumber || detail.order_number}
                    />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">
                    Requested By
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {cancellationRequesterLabel(detail)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">
                    Cancellation Status
                  </p>

                  <div className="mt-1">
                    <StatusBadge
                      status={detail.status || "pending"}
                      color={STATUS_COLOR[detail.status] || "gray"}
                    />
                  </div>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">
                    Refund Status
                  </p>

                  <p className="mt-1 text-sm font-medium capitalize text-gray-800">
                    {display(detail.refundStatus)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">Scope</p>

                  <p className="mt-1 text-sm font-medium capitalize text-gray-800">
                    {detail.scope || "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">Reason</p>

                  <p className="mt-1 text-sm text-gray-800 ">
                    {display(detail.reason)}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-medium text-gray-500">Created</p>

                  <p className="mt-1 text-sm font-medium text-gray-700">
                    {fmt(detail.createdAt)}
                  </p>
                </div>
              </div>
            </FormSection>

            {/* ==================== Financial Impact ==================== */}
            <FormSection
              title="Financial Impact"
              description="Refund and seller finance impact associated with this cancellation."
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                  <p className="text-xs font-medium text-gray-500">
                    {isSeller ? "My Cancelled Item Value" : "Customer Refund"}
                  </p>

                  <p className="mt-1 text-lg font-bold text-gray-900">
                    {money(detail.refundAmount)}
                  </p>
                  {!isSeller && <RefundBreakdown record={detail} />}
                </div>

                {!isSeller && (
                  <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                    <p className="text-xs font-medium text-gray-500">
                      Seller Cancelled Value
                    </p>

                    <p className="mt-1 text-lg font-bold text-gray-900">
                      {money(detail.sellerCancelledValue)}
                    </p>
                  </div>
                )}

                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                  <p className="text-xs font-medium text-gray-500">
                    Refunded Through
                  </p>

                  <p className="mt-1 text-sm font-medium text-gray-700">
                    {refundSource(detail)}
                  </p>
                </div>

                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                  <p className="text-xs font-medium text-gray-500">
                    Seller Finance Impact
                  </p>

                  <p className="mt-1 text-sm font-medium text-gray-700">
                    {detail.sellerFinanceAdjustments?.length
                      ? "Recovered from settlement"
                      : "No payout — cancelled before settlement"}
                  </p>
                </div>
              </div>
            </FormSection>

            <FormSection
              title="Refund Progress"
              description="Approval, background submission and payment provider confirmation."
            >
              <div className="space-y-3">
                <p className="text-sm font-semibold text-gray-900">
                  {detail.refundStatus === "completed"
                    ? "Refund completed"
                    : detail.metadata?.refundSubmissionUncertain
                      ? "Needs review — verify the refund in Razorpay"
                      : detail.metadata?.refundSubmissionState === "queued"
                        ? "Queued — waiting for the refund worker"
                        : detail.metadata?.refundSubmissionState ===
                            "submitting"
                          ? "Submitting refund"
                          : detail.refundStatus === "provider_pending"
                            ? "Processing at Razorpay"
                            : display(detail.refundStatus)}
                </p>
                {detail.providerRefundId && (
                  <p className="break-all text-xs text-gray-600">
                    Provider refund ID: {detail.providerRefundId}
                  </p>
                )}
                {(detail.lastError || detail.last_error) && (
                  <p className="text-sm text-red-700" role="alert">
                    {detail.lastError || detail.last_error}
                  </p>
                )}
                <ol className="space-y-3 border-l-2 border-gray-200 pl-4">
                  {[
                    {
                      status: "Approved and queued",
                      at:
                        detail.metadata?.refundQueuedAt ||
                        detail.metadata?.refundApprovedAt,
                    },
                    {
                      status: "Submission started",
                      at: detail.metadata?.refundSubmissionStartedAt,
                    },
                    ...(detail.metadata?.refundTimeline || []),
                  ]
                    .filter((event) => event.at)
                    .map((event, index) => (
                      <li key={`${event.at}-${index}`} className="text-sm">
                        <p className="font-medium capitalize text-gray-800">
                          {display(event.status)}
                        </p>
                        <p className="text-xs text-gray-500">{fmt(event.at)}</p>
                        {event.note && (
                          <p className="mt-1 text-xs text-gray-600">
                            {event.note}
                          </p>
                        )}
                      </li>
                    ))}
                </ol>
                {!detail.metadata?.refundApprovedAt &&
                  !detail.metadata?.refundTimeline?.length && (
                    <p className="text-xs text-gray-500">
                      No refund processing events recorded yet.
                    </p>
                  )}
              </div>
            </FormSection>

            {/* ==================== Processing Status ==================== */}
            <FormSection
              title="Processing Status"
              description="Current processing status across inventory, shipment, and seller finance."
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500">Inventory</p>

                  <div className="mt-2">
                    <StatusBadge status={detail.inventoryStatus || "pending"} />
                  </div>
                </div>

                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500">Shipment</p>

                  <div className="mt-2">
                    <StatusBadge status={detail.shipmentStatus || "pending"} />
                  </div>
                </div>

                <div className="rounded-lg border border-gray-100 bg-gray-50 p-3">
                  <p className="text-xs font-medium text-gray-500">
                    Seller Finance
                  </p>

                  <div className="mt-2">
                    <StatusBadge status={detail.financeStatus || "pending"} />
                  </div>
                </div>
              </div>
            </FormSection>

            {/* ==================== Cancellation Items ==================== */}
            <FormSection
              title={
                detail.status === "requested"
                  ? isSeller
                    ? "My Requested Items"
                    : "Requested Items"
                  : isSeller
                    ? "My Cancelled Items"
                    : "Cancelled Items"
              }
              description={
                detail.items?.length
                  ? `${detail.items.length} ${
                      detail.items.length === 1 ? "item" : "items"
                    }`
                  : "No cancelled items found."
              }
            >
              <div className="space-y-3">
                {(detail.items || []).map((item) => (
                  <>
                    {/* Product title */}
                    <div className="col-span-3 min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900 max-w-lg">
                        {item.productTitle || item.product_title || "Product"}
                      </p>
                    </div>

                    <div
                      key={item.orderItemId || item.order_item_id}
                      className="flex flex-row justify-between rounded-lg  bg-white  transition hover:border-gray-300"
                    >
                      {/* SKU */}
                      <div className="min-w-0">
                        <span className="text-xs text-gray-500">SKU</span>
                        <p className="mt-0.5 truncate text-xs font-medium text-gray-700">
                          {item.variantSku || item.variant_sku || "—"}
                        </p>
                      </div>

                      {/* Quantity */}
                      <div className="min-w-0">
                        <span className="text-xs text-gray-500">Quantity</span>
                        <p className="mt-0.5 text-xs mx-auto font-medium text-gray-700">
                          {item.quantity || 0}
                        </p>
                      </div>

                      {/* Refund */}
                      <div className="min-w-0 text-right">
                        <span className="text-xs text-gray-500">Refund</span>
                        <p className="mt-0.5 whitespace-nowrap text-sm font-bold text-gray-900">
                          {money(
                            item.refundAmount ??
                              item.refund_amount ??
                              item.itemAmount ??
                              item.item_amount,
                          )}
                        </p>
                      </div>
                    </div>
                  </>
                ))}

                {!detail.items?.length && (
                  <EmptyState>
                    <p className="text-xs font-medium text-[#65718b]">
                      No cancelled items found.
                    </p>
                  </EmptyState>
                )}
              </div>
            </FormSection>

            {/* ==================== Note ==================== */}
            {detail.note && (
              <FormSection
                title="Note"
                description="Additional information provided with the cancellation request."
              >
                <div className="rounded-lg border border-gray-100 bg-gray-50 p-4">
                  <p className="text-sm leading-6 text-gray-700">
                    {detail.note}
                  </p>
                </div>
              </FormSection>
            )}
          </div>
        )}
      </DefaultModal>

      <DefaultModal
        isOpen={approveRequest.open}
        onClose={() => {
          setApproveNoteTouched(false);
          setApproveRequest({ open: false, item: null, note: "" });
        }}
        onSubmit={handleApproveRequest}
        title="Approve Cancellation"
        isButtonView={true}
        submitButtonText="Approve Cancellation"
        closeButtonText="Cancel"
        loading={actionLoading}
      >
        {approveRequest.item && (
          <div className="space-y-5">
            {(() => {
              const item = approveRequest.item;
              const items = Array.isArray(item.items) ? item.items : [];

              return (
                <>
                  {/* Cancellation Items */}
                  <FormSection
                    title="Requested Items"
                    description={`${items.length} ${
                      items.length === 1 ? "item" : "items"
                    } included in this cancellation request.`}
                  >
                    <div className="space-y-3">
                      {items.length > 0 ? (
                        items.map((product, index) => (
                          <div
                            key={
                              product.orderItemId ||
                              product.order_item_id ||
                              index
                            }
                            className="rounded-lg border border-gray-200 bg-white p-3"
                          >
                            <p className="min-w-0 break-words line-clamp-1 text-sm font-semibold text-gray-900">
                              {product.productTitle ||
                                product.product_title ||
                                "Product"}
                            </p>

                            <div className="mt-3 flex flex-row justify-between items-center">
                              <div>
                                <p className="text-xs text-gray-500">SKU</p>
                                <p className="mt-1 break-all text-xs font-medium text-gray-800">
                                  {product.variantSku ||
                                    product.variant_sku ||
                                    "—"}
                                </p>
                              </div>

                              <div className="mx-auto">
                                <p className="text-xs text-gray-500">
                                  Quantity
                                </p>
                                <p className=" text-sm font-medium text-gray-800">
                                  {product.quantity || 0}
                                </p>
                              </div>

                              <div>
                                <p className="text-xs text-gray-500">Refund</p>
                                <p className="mt-1 text-sm font-semibold text-gray-900">
                                  {money(
                                    product.refundAmount ??
                                      product.refund_amount ??
                                      product.itemAmount ??
                                      product.item_amount,
                                  )}
                                </p>
                              </div>
                            </div>
                          </div>
                        ))
                      ) : (
                        <EmptyState>
                          <p className="text-xs font-medium text-[#65718b]">
                            No cancellation items found.
                          </p>
                        </EmptyState>
                      )}
                    </div>
                  </FormSection>

                  {/* Refund Information */}
                  <FormSection
                    title="Refund Information"
                    description="Review the estimated customer refund amount."
                  >
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                      <p className="text-xs font-medium text-amber-800">
                        Customer Refund Amount
                      </p>
                      <p className="mt-1 text-xl font-bold text-gray-900">
                        {money(item.refundAmount ?? item.refund_amount)}
                      </p>
                      {!isSeller && <RefundBreakdown record={item} />}
                      <p className="mt-2 text-xs leading-5 text-amber-800">
                        Refund processing will start after cancellation
                        approval.
                      </p>
                    </div>
                  </FormSection>

                  {/* Approval Note */}
                  <FormSection
                    title="Approval Note"
                    description="Add an optional note for this cancellation approval."
                  >
                    <Input
                      name="approvalNote"
                      type="textarea"
                      rows={4}
                      value={approveRequest.note}
                      minLength={3}
                      onChange={(event) =>
                        setApproveRequest((previous) => ({
                          ...previous,
                          note: event.target.value,
                        }))
                      }
                      maxLength={1000}
                      limitMessage="Note must be 1000 characters or fewer."
                      onBlur={() => setApproveNoteTouched(true)}
                      error={
                        approveNoteTouched &&
                        approveRequest.note.trim().length > 0 &&
                        approveRequest.note.trim().length < 3
                          ? "Enter at least 3 characters, or leave the note blank."
                          : approveNoteTouched &&
                              approveRequest.note.length > 1000
                            ? "Note must be 1000 characters or fewer."
                            : ""
                      }
                      showLengthCount
                      placeholder="Enter your approval note (optional)..."
                    />
                  </FormSection>
                </>
              );
            })()}
          </div>
        )}
      </DefaultModal>

      {/* Reject Cancellation Side Drawer */}
      <DefaultModal
        isOpen={rejectRequest.open}
        onClose={() => {
          setRejectReasonTouched(false);
          setRejectRequest({ open: false, item: null, reason: "" });
        }}
        onSubmit={handleRejectRequest}
        title="Reject Cancellation"
        isButtonView
        submitButtonText="Reject Cancellation"
        closeButtonText="Cancel"
        loading={actionLoading}
      >
        {rejectRequest.item && (
          <div className="space-y-4">
            <FormSection
              title="Cancellation Details"
              description="Review the request before rejecting it."
            >
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-3">
                <div>
                  <p className="text-xs text-gray-500">Cancellation Number</p>
                  <p className="text-sm font-medium text-gray-900">
                    {rejectRequest.item.cancellationNumber ||
                      rejectRequest.item.id ||
                      "—"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-gray-500">Order Number</p>
                  <OrderLink
                    orderId={
                      rejectRequest.item.orderId || rejectRequest.item.order_id
                    }
                    orderNumber={
                      rejectRequest.item.orderNumber ||
                      rejectRequest.item.order_number
                    }
                  />
                </div>

                <div>
                  <p className="text-xs text-gray-500">Requested By</p>
                  <p className="text-sm font-medium text-gray-800">
                    {cancellationRequesterLabel(rejectRequest.item)}
                  </p>
                </div>
              </div>
            </FormSection>

            <FormSection
              title="Rejection Reason"
              description="Provide a reason for rejecting this cancellation request. This will be communicated to the customer."
            >
              <Input
                name="rejectionReason"
                type="textarea"
                rows={4}
                value={rejectRequest.reason}
                required
                limitMessage="Reason must be 1000 characters or fewer."
                minLength={3}
                onChange={(event) =>
                  setRejectRequest((previous) => ({
                    ...previous,
                    reason: event.target.value,
                  }))
                }
                maxLength={1000}
                onBlur={() => setRejectReasonTouched(true)}
                error={
                  rejectReasonTouched && !rejectRequest.reason.trim()
                    ? "Rejection reason is required."
                    : rejectReasonTouched &&
                        rejectRequest.reason.trim().length < 3
                      ? "Enter at least 3 characters."
                      : rejectReasonTouched &&
                          rejectRequest.reason.length > 1000
                        ? "Reason must be 1000 characters or fewer."
                        : ""
                }
                showLengthCount
                placeholder="Enter the reason for rejection..."
              />
            </FormSection>
          </div>
        )}
      </DefaultModal>

      {/* Refund approval */}
      <ConfirmModal
        isOpen={approveRefund.open}
        title="Approve cancellation refund"
        description={`Approve the ${approveRefund.item?.scope === "partial" ? "selected product" : "full order"} refund and queue the eligible amount for background processing?`}
        onConfirm={handleApproveRefund}
        onCancel={() => setApproveRefund({ open: false, item: null, note: "" })}
        loading={actionLoading}
        confirmLabel="Approve Refund"
      >
        <div className={CLASS_MODAL_BODY}>
          <label className="block text-sm font-semibold text-[#30384d]">
            Approval note
            <textarea
              className="mt-2 min-h-[85px] w-full resize-y rounded-md border border-[#E6E6E6] px-3 py-2 text-sm outline-none transition focus:border-[#082f91] focus:ring-2 focus:ring-[#082f91]/10"
              value={approveRefund.note}
              onChange={(event) =>
                setApproveRefund((p) => ({ ...p, note: event.target.value }))
              }
              maxLength={5000}
              placeholder="Enter your approval note."
            />
            <span
              className={`mt-1 block text-right text-xs ${
                approveRefund.note.length > 1000
                  ? "text-red-600"
                  : "text-slate-500"
              }`}
            ></span>
          </label>
        </div>
      </ConfirmModal>

      {/* Retry confirm */}
      <ConfirmModal
        isOpen={retryConfirm.open}
        title="Retry Refund"
        description="Retry the refund for this cancellation?"
        onConfirm={handleRetry}
        onCancel={() => setRetryConfirm({ open: false, item: null, note: "" })}
        loading={actionLoading}
        confirmLabel="Retry"
      >
        <div className={CLASS_MODAL_BODY}>
          <Input
            label="Note (optional)"
            value={retryConfirm.note}
            onChange={(e) =>
              setRetryConfirm((p) => ({ ...p, note: e.target.value }))
            }
            placeholder="Add a note..."
          />
        </div>
      </ConfirmModal>

      {/* Manual refund modal */}
      <DefaultModal
        isOpen={manualRefund.open}
        onClose={() => {
          setManualRefundErrors({});
          setManualRefund({
            open: false,
            item: null,
            referenceId: "",
            proofUrl: "",
            note: "",
          });
        }}
        title="Complete Manual Refund"
        onSubmit={handleManualRefund}
        submitButtonText="Complete Refund"
        closeButtonText="Cancel"
        loading={actionLoading}
      >
        <div className={CLASS_MANUAL_REFUND_BODY}>
          <FormSection
            title="Record a completed refund"
            description="Complete this only after the customer has received the refund. This action records the transfer; it does not send money."
          >
            <p className="text-sm text-[var(--admin-muted)]">
              Use the bank transaction ID or UPI UTR as the reference. An order
              number or currency code is not a refund reference.
            </p>
          </FormSection>
          <Input
            label="Refund transaction reference"
            required
            maxLength={180}
            disabled={actionLoading}
            error={manualRefundErrors.referenceId}
            value={manualRefund.referenceId}
            onChange={(e) => {
              setManualRefund((p) => ({ ...p, referenceId: e.target.value }));
              setManualRefundErrors((p) => ({ ...p, referenceId: "" }));
            }}
            placeholder="Bank transaction ID / UPI UTR"
          />
          <Input
            label="Refund proof link (optional)"
            type="url"
            maxLength={1000}
            disabled={actionLoading}
            error={manualRefundErrors.proofUrl}
            helperText="Paste a full link to the refund receipt, not the order ID. Leave blank if unavailable."
            value={manualRefund.proofUrl}
            onChange={(e) => {
              setManualRefund((p) => ({ ...p, proofUrl: e.target.value }));
              setManualRefundErrors((p) => ({ ...p, proofUrl: "" }));
            }}
            placeholder="https://example.com/refund-receipt.pdf"
          />
          <Input
            label="Note"
            type="textarea"
            maxLength={1000}
            disabled={actionLoading}
            error={manualRefundErrors.note}
            value={manualRefund.note}
            onChange={(e) => {
              setManualRefund((p) => ({ ...p, note: e.target.value }));
              setManualRefundErrors((p) => ({ ...p, note: "" }));
            }}
            placeholder="Additional notes..."
          />
        </div>
      </DefaultModal>
    </div>
  );
};

export default Cancellations;
