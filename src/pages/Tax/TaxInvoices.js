/* eslint-disable react-hooks/exhaustive-deps */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useFormik } from "formik";
import { MdAdd, MdDownload, MdVisibility } from "react-icons/md";

import {
  DataTable,
  FilterBar,
  OrderLink,
  PageHeader,
  StatusBadge,
} from "../../components/Shared";

import { createTaxInvoice, getTaxInvoices } from "../../Redux/adminCoreSlice";

import DefaultModal from "../../components/Atoms/Modal/DefaultRightSideModal";
import FormInput from "../../components/Atoms/FormInput/FormInput";
import FormSection from "../../components/Atoms/FormSection/FormSection";
import PermissionGuard from "../../components/Atoms/PermissionGuard/PermissionGuard";

import { ACTIONS } from "../../_helpers/usePermission";
import { useListPage } from "../../hooks/useListPage";
import useStoreNames from "../../hooks/useStoreNames";
import { dropdownApi } from "../../_helpers/dropdownApi";
import { downloadApiFile } from "../../_helpers/downloadApi";
import { ENDPOINTS } from "../../_helpers/endpoints";
import { isSellerPanel } from "../../_helpers/panelConfig";

import {
  formatDateTime12Hour,
  formatIndianNumber,
  formatLabel,
  truncateToWordBoundary,
} from "../../utils/formatters";

import { resolveStoreName } from "../../utils/storeNameUtils";
import { generateInvoiceValidationSchema } from "../../_helpers/validationSchemas";
import { exportToExcelWorkbook } from "../../_helpers/exportToCsv";

const STATES = ["draft", "issued", "cancelled", "amended"];

const INVOICE_TYPES = [
  { value: "seller_customer", label: "Seller → Customer" },
  { value: "platform_commission", label: "Platform → Seller" },
  { value: "platform_customer_fee", label: "Platform → Customer Fee" },
  { value: "order_customer", label: "Order Receipt" },
];

const FILTER_FIELDS = isSellerPanel()
  ? [
      {
        key: "invoiceType",
        type: "select",
        label: "Document Type",
        options: INVOICE_TYPES,
      },
      { key: "fromDate", type: "date", label: "From" },
      { key: "toDate", type: "date", label: "To" },
    ]
  : [
      {
        key: "invoiceType",
        type: "select",
        label: "Document Type",
        options: INVOICE_TYPES,
      },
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
        key: "status",
        type: "select",
        label: "Status",
        options: STATES.map((status) => ({
          value: status,
          label: formatLabel(status),
        })),
      },
      { key: "fromDate", type: "date", label: "From" },
      { key: "toDate", type: "date", label: "To" },
    ];

const unwrapList = (payload = {}) => {
  const data =
    payload?.data?.data ||
    payload?.data ||
    payload?.normalized?.data ||
    payload?.normalized ||
    payload;

  if (Array.isArray(data)) {
    return {
      list: data,
      total: data.length,
    };
  }

  const list = Array.isArray(data?.list)
    ? data.list
    : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.invoices)
        ? data.invoices
        : [];

  return {
    list,
    total: Number(data?.total ?? list.length),
  };
};

const pick = (row = {}, ...keys) => {
  for (const key of keys) {
    if (row[key] !== undefined && row[key] !== null && row[key] !== "") {
      return row[key];
    }
  }

  return undefined;
};

const invoiceMetadata = (row = {}) => {
  if (!row.metadata || typeof row.metadata !== "string") {
    return row.metadata || {};
  }

  try {
    return JSON.parse(row.metadata);
  } catch {
    return {};
  }
};

const invoiceTypeLabel = (value) =>
  ({
    order_customer: "Order receipt",
    seller_customer: "Product tax invoice",
    platform_commission: "Platform commission invoice",
    platform_customer_fee: "Customer platform fee invoice",
  })[value] || String(value || "Invoice").replace(/_/g, " ");

const invoicePurpose = (row = {}) => {
  const type = row.invoiceType || row.invoice_type;
  const metadata = invoiceMetadata(row);
  const amounts = metadata.amounts || {};

  if (type === "seller_customer") {
    const discount = Number(
      amounts.marketplaceFundedDiscountAmount || amounts.discountAmount || 0,
    );

    return discount > 0
      ? "Seller product invoice. Customer discount/payment split may be shown separately."
      : "Seller product invoice issued to the customer.";
  }

  if (type === "platform_commission") {
    return "Platform service charge billed to seller.";
  }

  if (type === "platform_customer_fee") {
    return "Platform fee billed to customer.";
  }

  if (type === "order_customer") {
    return "Customer payment receipt. Not a seller tax invoice.";
  }

  return "Tax document";
};

const TaxInvoices = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const orderId = searchParams.get("orderId") || "";
  const orderNumber = searchParams.get("orderNumber") || "";
  const routeSearch = searchParams.get("search") || "";
  const initialSearch = routeSearch || orderNumber || orderId;
  const [searchText, setSearchText] = useState(initialSearch);
  const routeSearchKeyRef = useRef(
    JSON.stringify([routeSearch, orderNumber, orderId]),
  );
  const [exportLoading, setExportLoading] = useState(false);

  const selector = useSelector((state) => state.adminCore);
  const payload = unwrapList(selector.taxInvoicesData);

  const { storeNameMap } = useStoreNames();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState(null);
  const [invoiceModal, setInvoiceModal] = useState(false);

  const hideOrganizationColumn = isSellerPanel();

  const list = useListPage({
    defaultPageSize: 10,
    defaultSearch: initialSearch,
    defaultSortKey: "issuedAt",
    defaultSortDir: "desc",
  });

  const { toQueryParams } = list;

  useEffect(() => {
    const routeSearchKey = JSON.stringify([routeSearch, orderNumber, orderId]);
    if (routeSearchKeyRef.current === routeSearchKey) return;

    routeSearchKeyRef.current = routeSearchKey;
    const nextSearch = routeSearch || orderNumber || orderId;
    setSearchText(nextSearch);
    list.setSearch(nextSearch);
  }, [routeSearch, orderNumber, orderId, list.setSearch]);

  const firstDefined = (...values) =>
    values.find(
      (value) => value !== undefined && value !== null && value !== "",
    );

  const orderIdOf = (order = {}) =>
    firstDefined(order._id, order.id, order.orderId, order.order_no);

  /**
   * Fetch invoices.
   */
  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const params = toQueryParams();

      const allowedSortBy = new Set([
        "issuedAt",
        "invoiceNumber",
        "taxableAmount",
        "taxAmount",
        "totalAmount",
        "invoiceType",
      ]);

      const sortBy = allowedSortBy.has(params.sortBy)
        ? params.sortBy
        : "issuedAt";

      await dispatch(
        getTaxInvoices({
          ...params,
          ...(orderId ? { orderId } : {}),
          sortBy,
          offset: (params.page - 1) * params.limit,
        }),
      ).unwrap();
    } catch (err) {
      const message = err?.message || "Failed to load tax invoices";

      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [dispatch, toQueryParams, orderId]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const invoiceFormik = useFormik({
    initialValues: {
      orderId: "",
    },
    validationSchema: generateInvoiceValidationSchema,
    onSubmit: async (values, { resetForm }) => {
      try {
        await dispatch(
          createTaxInvoice({
            orderId: values.orderId.trim(),
          }),
        ).unwrap();

        toast.success("Invoice generated successfully");

        setInvoiceModal(false);
        resetForm();

        await fetchInvoices();
      } catch (err) {
        toast.error(err?.message || "Failed to generate invoice");
      }
    },
  });

  const closeInvoiceModal = () => {
    if (invoiceFormik.isSubmitting) return;

    setInvoiceModal(false);
    invoiceFormik.resetForm();
  };

  /**
   * Download invoice PDF.
   */
  const downloadInvoice = useCallback(async (row = {}) => {
    const invoiceId = pick(row, "id", "invoiceId", "invoice_id");

    if (!invoiceId) {
      toast.error("Invoice ID is missing");
      return;
    }

    try {
      setDownloadingId(invoiceId);

      await downloadApiFile(
        ENDPOINTS.tax.invoiceDownload(invoiceId),
        { format: "pdf" },
        {
          filename: `${
            pick(row, "invoiceNumber", "invoice_number") || invoiceId
          }.pdf`,
          format: "pdf",
        },
      );

      toast.success("Download started");
    } catch (downloadError) {
      toast.error(downloadError?.message || "Unable to download invoice");
    } finally {
      setDownloadingId(null);
    }
  }, []);

  const handleExportInvoices = useCallback(async () => {
    try {
      setExportLoading(true);

      const params = toQueryParams();
      const exportLimit =
        Math.max(
          Number(payload.total) || 0,
          Number(payload.list?.length) || 0,
        ) || 1000;

      const response = await dispatch(
        getTaxInvoices({
          ...params,
          ...(orderId ? { orderId } : {}),
          page: 1,
          limit: exportLimit,
          offset: 0,
        }),
      ).unwrap();

      const exportPayload = unwrapList(response);
      const allInvoices =
        exportPayload.list?.length > 0
          ? exportPayload.list
          : payload.list || [];

      if (!allInvoices.length) {
        toast.info("No tax invoices available to export.");
        return;
      }

      const exportColumns = [
        { key: "invoiceNumber", label: "Document No." },
        { key: "orderNumber", label: "Order Number" },
        { key: "invoiceType", label: "Document Type" },
        { key: "issuer", label: "From" },
        { key: "recipient", label: "To" },
        { key: "status", label: "Status" },
        { key: "storeName", label: "Store Name" },
        { key: "taxableAmount", label: "Taxable Amount" },
        { key: "taxAmount", label: "Tax Amount" },
        { key: "totalAmount", label: "Total Amount" },
        { key: "issuedAt", label: "Issued Date" },
      ];

      const exportRows = allInvoices.map((row) => {
        const type = row.invoiceType || row.invoice_type;
        const metadata = invoiceMetadata(row);

        const seller =
          metadata.organization?.legalBusinessName ||
          metadata.organization?.storeDisplayName ||
          metadata.seller?.legalBusinessName ||
          metadata.seller?.businessName ||
          metadata.seller?.displayName ||
          "Seller";

        const customer =
          metadata.buyer?.profile?.displayName ||
          metadata.buyer?.email ||
          "Customer";

        const issuer = type === "seller_customer" ? seller : "Sam Global";

        const recipient = type === "platform_commission" ? seller : customer;

        const { name: storeName } = resolveStoreName(row, storeNameMap);

        const status = row.state || row.status || row.invoice_state || "issued";

        return {
          invoiceNumber: pick(row, "invoiceNumber", "invoice_number") || "N/A",

          orderNumber:
            pick(row, "orderNumber", "order_number") ||
            pick(row, "orderId", "order_id") ||
            "N/A",

          invoiceType: invoiceTypeLabel(type),
          issuer,
          recipient,
          status: formatLabel(status),
          storeName: storeName || "N/A",

          taxableAmount: formatIndianNumber(
            row.taxableAmount ?? row.taxable_amount,
          ),

          taxAmount: formatIndianNumber(
            row.taxAmount ?? row.totalTax ?? row.tax_amount,
          ),

          totalAmount: formatIndianNumber(row.totalAmount ?? row.total_amount),

          issuedAt: formatDateTime12Hour(
            row.issuedAt ?? row.issueDate ?? row.issued_at,
          ),
        };
      });

      const exported = exportToExcelWorkbook(
        [
          {
            name: "Tax Invoices",
            title: "Tax Invoices",
            data: exportRows,
            columns: exportColumns,
          },
        ],
        "Tax-Invoices.xlsx",
      );

      if (exported) {
        toast.success(`${allInvoices.length} invoices exported successfully.`);
      } else {
        toast.error("Unable to export tax invoices.");
      }
    } catch (error) {
      console.error("Tax invoices export error:", error);

      toast.error(error?.message || "Failed to export tax invoices.");
    } finally {
      setExportLoading(false);
    }
  }, [
    dispatch,
    toQueryParams,
    orderId,
    payload.total,
    payload.list.length,
    storeNameMap,
  ]);

  /**
   * Table columns.
   */
  const COLUMNS = useMemo(
    () =>
      [
        {
          key: "invoiceNumber",
          label: "Document No.",
          sortable: true,
          render: (value, row) => (
            <span className="font-mono text-sm font-medium">
              {value || row.invoice_number || "—"}
            </span>
          ),
        },
        {
          key: "orderId",
          label: "Order",
          render: (value, row) => {
            const orderId = value || orderIdOf(row);

            return (
              <OrderLink
                orderId={orderId}
                orderNumber={row.orderNumber || row.order_number}
              />
            );
          },
        },
        {
          key: "invoiceType",
          label: "Document",
          sortable: true,
          render: (value, row) => {
            const documentLabel = invoiceTypeLabel(value || row.invoice_type);
            const purpose = invoicePurpose(row);

            return (
              <div className="min-w-[180px]">
                <span
                  title={documentLabel}
                  className="whitespace-nowrap rounded-full bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700"
                >
                  {truncateToWordBoundary(documentLabel, 25)}
                </span>

                <div className="mt-1 text-xs text-gray-500" title={purpose}>
                  {truncateToWordBoundary(purpose, 40)}
                </div>
              </div>
            );
          },
        },
        {
          key: "parties",
          label: "From / To",
          render: (_, row) => {
            const type = row.invoiceType || row.invoice_type;
            const metadata = invoiceMetadata(row);

            const seller =
              metadata.organization?.legalBusinessName ||
              metadata.organization?.storeDisplayName ||
              metadata.seller?.legalBusinessName ||
              metadata.seller?.businessName ||
              metadata.seller?.displayName ||
              "Seller";

            const customer =
              metadata.buyer?.profile?.displayName ||
              metadata.buyer?.email ||
              "Customer";

            const issuer = type === "seller_customer" ? seller : "Sam Global";

            const recipient =
              type === "platform_commission" ? seller : customer;

            return (
              <div className="min-w-[220px] text-xs text-gray-600">
                <div>
                  <span className="font-semibold text-gray-800">From:</span>{" "}
                  {issuer}
                </div>

                <div>
                  <span className="font-semibold text-gray-800">To:</span>{" "}
                  {recipient}
                </div>
              </div>
            );
          },
        },
        {
          key: "state",
          label: "Status",
          render: (value, row) => {
            const status = value || row.status || row.invoice_state || "issued";

            return (
              <StatusBadge
                status={status}
                color={
                  status === "issued"
                    ? "green"
                    : status === "cancelled"
                      ? "red"
                      : status === "amended"
                        ? "yellow"
                        : "gray"
                }
              />
            );
          },
        },
        {
          key: "organizationId",
          label: "Store Name",
          render: (_, row) => {
            const { name, id } = resolveStoreName(row, storeNameMap);

            return (
              <span className="font-medium text-[var(--admin-navy)]" title={id}>
                {name}
              </span>
            );
          },
        },
        {
          key: "taxableAmount",
          label: "Taxable",
          sortable: true,
          render: (value, row) => (
            <span className="text-sm">
              {formatIndianNumber(value ?? row.taxable_amount)}
            </span>
          ),
        },
        {
          key: "taxAmount",
          label: "Tax",
          sortable: true,
          render: (value, row) => (
            <span className="text-sm">
              {formatIndianNumber(value ?? row.totalTax ?? row.tax_amount)}
            </span>
          ),
        },
        {
          key: "totalAmount",
          label: "Total",
          sortable: true,
          render: (value, row) => (
            <span className="text-sm ">
              {formatIndianNumber(value ?? row.total_amount)}
            </span>
          ),
        },
        {
          key: "issuedAt",
          label: "Issued",
          sortable: true,
          render: (value, row) => (
            <span className="text-sm text-[#252238]">
              {formatDateTime12Hour(value ?? row.issueDate ?? row.issued_at)}
            </span>
          ),
        },
      ].filter(
        (column) =>
          !(hideOrganizationColumn && column.key === "organizationId"),
      ),
    [hideOrganizationColumn, storeNameMap],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={isSellerPanel() ? "Tax Invoices" : "Tax Invoices"}
        subtitle={
          isSellerPanel()
            ? "Download product invoices, platform commission invoices, and customer fee documents linked to your orders."
            : "View and manage tax invoices for orders, sellers, customers, and platform services."
        }
        breadcrumbs={[
          { label: isSellerPanel() ? "Invoices" : "Invoices & Taxation" },
          {
            label: isSellerPanel() ? "Tax Invoices" : "Tax Invoices",
          },
        ]}
      />

      {orderId && (
        <div className="mb-4 flex items-center gap-3 text-sm">
          <span>
            Showing invoices for order{" "}
            {orderNumber || payload.list[0]?.orderNumber || orderId}
          </span>
          <button
            type="button"
            className="text-blue-600 underline"
            onClick={() => {
              list.clearSearch();
              setSearchText("");
              list.setPage(1);
              setSearchParams((previous) => {
                const next = new URLSearchParams(previous);
                next.delete("orderId");
                next.delete("orderNumber");
                return next;
              });
            }}
          >
            Show all invoices
          </button>
        </div>
      )}

      <DataTable
        columns={COLUMNS}
        data={payload.list}
        loading={loading}
        total={payload.total}
        listPage={list}
        searchPlaceholder="Search by order number or invoice number"
        searchValue={searchText}
        onSearch={(value) => {
          setSearchText(value);
          list.setSearch(value);
          if (orderId) {
            setSearchParams(
              (previous) => {
                const next = new URLSearchParams(previous);
                next.delete("orderId");
                next.delete("orderNumber");
                return next;
              },
              { replace: true },
            );
          }
        }}
        emptyMessage={error || "No tax invoices found"}
        onRefresh={fetchInvoices}
        filterBar={
          <FilterBar filters={FILTER_FIELDS} listPage={list} loading={false} />
        }
        rowActions={(row) => {
          const invoiceId = pick(row, "id", "invoiceId", "invoice_id");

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
              onClick: () => {
                if (!invoiceId) {
                  toast.error("Invoice ID is missing");
                  return;
                }

                navigate(`/app/tax-invoices/${invoiceId}`, {
                  state: { invoice: row },
                });
              },
            },
            {
              label: "Download PDF",
              icon: (
                <MdDownload
                  aria-hidden="true"
                  size={16}
                  className="text-blue-600"
                />
              ),
              disabled: downloadingId === invoiceId,
              onClick: () => downloadInvoice(row),
            },
          ];
        }}
        exportConfig={{
          onClick: handleExportInvoices,
          label: "Export",
          disabled: loading || exportLoading || !payload.list.length,
        }}
      />

      <DefaultModal
        isOpen={invoiceModal}
        onClose={closeInvoiceModal}
        title="Generate Invoice"
        submitButtonText={
          invoiceFormik.isSubmitting ? "Generating..." : "Generate Invoice"
        }
        closeButtonText="Cancel"
        onSubmit={invoiceFormik.handleSubmit}
        isButtonView
      >
        <FormSection
          title="Invoice Information"
          description="Enter an order ID to generate its tax invoice."
        >
          <FormInput
            label="Order ID"
            name="orderId"
            value={invoiceFormik.values.orderId}
            onChange={invoiceFormik.handleChange}
            onBlur={invoiceFormik.handleBlur}
            placeholder="Enter order ID"
            required
            error={
              invoiceFormik.touched.orderId ? invoiceFormik.errors.orderId : ""
            }
          />
        </FormSection>
      </DefaultModal>
    </div>
  );
};

export default TaxInvoices;
