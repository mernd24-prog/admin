import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { MdTune, MdAdd, MdDelete, MdEdit } from "react-icons/md";
import SearchComponent from "../../../components/Atoms/New Table/NewTable";
import {
  getPlatformOptions,
  getPlatformOptionValues,
  createPlatformOptionValue,
  updatePlatformOptionValue,
  deletePlatformOptionValue,
} from "../../../Redux/adminCoreSlice";
import {
  PageHeader,
  DataTable,
  ConfirmModal,
  ExportButton,
  BulkActionBar,
} from "../../../components/Shared";
import FormInput from "../../../components/Atoms/FormInput/FormInput";
import DefaultModal from "../../../components/Atoms/Modal/DefaultRightSideModal";
import PermissionGuard from "../../../components/Atoms/PermissionGuard/PermissionGuard";
import { ACTIONS } from "../../../_helpers/usePermission";
import ToggleButton from "../../../components/Atoms/ToggleButton/ToggleButton";
import { useListPage } from "../../../hooks/useListPage";

const idOf = (r) => r?._id || r?.id || "";
const VALUE_NAME_LIMIT = 80;
const VALUE_NAME_LIMIT_MESSAGE = `Value name cannot exceed ${VALUE_NAME_LIMIT} characters.`;
const VALUE_CODE_MIN_LENGTH = 2;
const VALUE_CODE_MAX_LENGTH = 50;
const VALUE_CODE_LIMIT_MESSAGE = `Value code cannot exceed ${VALUE_CODE_MAX_LENGTH} characters.`;
const SORT_ORDER_MAX = 99999;
const SORT_ORDER_MAX_LENGTH = String(SORT_ORDER_MAX).length;
const SORT_ORDER_LIMIT_MESSAGE = `Sort order cannot exceed ${SORT_ORDER_MAX_LENGTH} digits.`;
const isValidSortOrder = (value) => Number.isFinite(value) && value >= 0;

const emptyForm = {
  name: "",
  valueCode: "",
  colorHex: "",
  imageUrl: "",
  sortOrder: 0,
};

const getListPayload = (sliceData = {}) => {
  const payload =
    sliceData?.data?.data ||
    sliceData?.data?.normalized?.data ||
    sliceData?.normalized?.data ||
    sliceData?.data ||
    {};
  if (Array.isArray(payload)) return payload;
  return payload.list || payload.items || [];
};

const getTotal = (sliceData = {}, fallback = 0) =>
  sliceData?.data?.meta?.total ||
  sliceData?.data?.data?.total ||
  sliceData?.data?.total ||
  fallback;

export default function ProductOptionValue() {
  const { id: optionId } = useParams();
  const dispatch = useDispatch();
  const list = useListPage({
    defaultPageSize: 10,
    defaultSortKey: "sortOrder",
    defaultSortDir: "asc",
  });

  const optionValues = useSelector((s) => s.adminCore.platformOptionValuesData);
  const [parentOption, setParentOption] = useState(null);
  const [optionFilter, setOptionFilter] = useState(optionId || "");
  const [optionMasters, setOptionMasters] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [saving, setSaving] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [filters, setFilters] = useState({
    search: "",
    activationStatus: { value: "All", label: "All" },
  });

  const items = getListPayload(optionValues);
  const total = getTotal(optionValues, items.length);
  const loading = Boolean(optionValues?.loading);

  const selectedOptionId = optionId || optionFilter;
  const isColorSwatch = parentOption?.displayType === "color_swatch";
  const isThumbnail = parentOption?.displayType === "thumbnail";
  const { toQueryParams, setSearch, clearSearch, setFilter } = list;

  useEffect(() => {
    dispatch(getPlatformOptions({ limit: 100 }))
      .unwrap()
      .then((res) => {
        const masterList = Array.isArray(res?.data)
          ? res.data
          : res?.data?.list || res?.data?.items || [];
        setOptionMasters(masterList);
        const found = masterList.find((o) => idOf(o) === selectedOptionId);
        if (found) setParentOption(found);
        if (!optionId && !optionFilter && masterList[0])
          setOptionFilter(idOf(masterList[0]));
      })
      .catch(() => {});
  }, [dispatch, optionFilter, optionId, selectedOptionId]);

  useEffect(() => {
    const found = optionMasters.find((o) => idOf(o) === selectedOptionId);
    setParentOption(found || null);
  }, [optionMasters, selectedOptionId]);

  const handleRefresh = useCallback(async () => {
    if (!selectedOptionId) return;
    setSelectedKeys([]);
    const params = toQueryParams();
    try {
      await dispatch(
        getPlatformOptionValues({
          optionId: selectedOptionId,
          page: params.page,
          limit: params.limit,
          q: params.search,
          active: params.active,
          sortBy: params.sortBy,
          sortDir: params.sortDir,
        }),
      ).unwrap();
    } catch (err) {
      toast.error(
        typeof err === "string"
          ? err
          : err?.message || "Failed to load option values",
      );
    }
  }, [dispatch, selectedOptionId, toQueryParams]);

  useEffect(() => {
    handleRefresh();
  }, [handleRefresh]);

  useEffect(() => {
    if (filters.search) setSearch(filters.search);
    else clearSearch();
  }, [filters.search, setSearch, clearSearch]);

  useEffect(() => {
    const status = filters.activationStatus?.value;
    const active =
      status === "active" ? "true" : status === "inactive" ? "false" : "";
    if ((list.filters.active || "") !== active) setFilter("active", active);
  }, [filters.activationStatus?.value, list.filters.active, setFilter]);

  const handleSearchClear = () => {
    setFilters({
      search: "",
      activationStatus: { value: "All", label: "All" },
    });
  };

  const handleBulkAction = async (action, rows) => {
    const targetKeys = rows && rows.length ? rows : selectedKeys;
    if (!targetKeys.length) return;
    if (action === "Active" || action === "Inactive") {
      const isNextActive = action === "Active";
      setSaving(true);
      try {
        await Promise.all(
          targetKeys.map((id) =>
            dispatch(
              updatePlatformOptionValue({
                id,
                optionId: selectedOptionId,
                active: isNextActive,
              }),
            ).unwrap(),
          ),
        );
        toast.success(
          `Selected option values ${isNextActive ? "activated" : "deactivated"} successfully`,
        );
        handleRefresh();
      } catch (err) {
        toast.error(err?.message || "Failed to update option values status");
      } finally {
        setSaving(false);
      }
    }
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm, sortOrder: items.length });
    setErrors({});
    setModalOpen(true);
  };
  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row.name || "",
      valueCode: row.valueCode || "",
      colorHex: row.colorHex || "",
      imageUrl: row.imageUrl || "",
      sortOrder: Number(row.sortOrder ?? 0),
    });
    setErrors({});
    setModalOpen(true);
  };
  const closeModal = () => {
    setModalOpen(false);
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Value name is required";
    else if (form.name.length > VALUE_NAME_LIMIT) e.name = VALUE_NAME_LIMIT_MESSAGE;
    if (!isValidSortOrder(form.sortOrder)) {
      e.sortOrder = "Sort order must be zero or greater.";
    } else if (String(form.sortOrder).length > SORT_ORDER_MAX_LENGTH) {
      e.sortOrder = SORT_ORDER_LIMIT_MESSAGE;
    }
    if (form.valueCode) {
      if (form.valueCode.length < VALUE_CODE_MIN_LENGTH) {
        e.valueCode = `Value code must be at least ${VALUE_CODE_MIN_LENGTH} characters.`;
      } else if (form.valueCode.length > VALUE_CODE_MAX_LENGTH) {
        e.valueCode = VALUE_CODE_LIMIT_MESSAGE;
      } else if (!/^[a-z0-9_/-]+$/i.test(form.valueCode)) {
        e.valueCode =
          "Use letters, numbers, underscores, hyphens, or slashes only";
      }
    }
    if (
      isColorSwatch &&
      form.colorHex &&
      !/^#[0-9A-Fa-f]{6}$/.test(form.colorHex)
    ) {
      e.colorHex = "Enter a valid hex color, e.g. #111827";
    }
    if (
      isThumbnail &&
      form.imageUrl &&
      !/^https?:\/\/\S+$/i.test(form.imageUrl)
    ) {
      e.imageUrl = "Enter a valid image URL";
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleNameChange = (value) => {
    setForm((f) => ({
      ...f,
      name: value,
      valueCode: f.valueCode || value.trim().toLowerCase().replace(/\s+/g, "_"),
    }));
    if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
  };

  const handleSortOrderChange = (event) => {
    const sortOrder = Number(event.target.value);
    if (!isValidSortOrder(sortOrder)) return;
    setForm((f) => ({ ...f, sortOrder }));
    if (errors.sortOrder) {
      setErrors((prev) => ({ ...prev, sortOrder: undefined }));
    }
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      if (editing) {
        await dispatch(
          updatePlatformOptionValue({
            id: idOf(editing),
            optionId: selectedOptionId,
            optionName: parentOption?.name || "",
            ...form,
          }),
        ).unwrap();
        toast.success("Value updated");
      } else {
        await dispatch(
          createPlatformOptionValue({
            optionId: selectedOptionId,
            optionName: parentOption?.name || "",
            active: true,
            ...form,
          }),
        ).unwrap();
        toast.success("Value created");
      }
      closeModal();
      handleRefresh();
    } catch (err) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await dispatch(
        deletePlatformOptionValue({ id: idOf(deleteTarget) }),
      ).unwrap();
      toast.success("Value deleted");
      setDeleteTarget(null);
      handleRefresh();
    } catch (err) {
      toast.error(err?.message || "Delete failed");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (row) => {
    if (!row) return;
    setSaving(true);
    try {
      await dispatch(
        updatePlatformOptionValue({
          id: idOf(row),
          optionId: selectedOptionId,
          active: !row.active,
        }),
      ).unwrap();
      toast.success(row.active ? "Disabled" : "Enabled");
      setStatusTarget(null);
      handleRefresh();
    } catch (err) {
      toast.error(err?.message || "Failed");
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: "preview",
        label: "Preview",
        value: (row) =>
          (isColorSwatch && row.colorHex) ||
          (isThumbnail && row.imageUrl) ||
          row.name,
        render: (_, row) =>
          isColorSwatch && row.colorHex ? (
            <span
              className="inline-block w-8 h-8 rounded-full border border-gray-300 shadow-sm"
              style={{ backgroundColor: row.colorHex }}
              title={row.colorHex}
            />
          ) : isThumbnail && row.imageUrl ? (
            <img
              src={row.imageUrl}
              alt={row.name}
              className="w-8 h-8 rounded object-cover border border-gray-200"
            />
          ) : (
            <span className="inline-block px-2 py-0.5 bg-gray-100 text-gray-600 text-xs rounded-md font-medium">
              {row.name}
            </span>
          ),
      },
      {
        key: "name",
        label: "Value Name",
        sortable: true,
        render: (v) => <span className="font-medium text-gray-800">{v}</span>,
      },
      {
        key: "valueCode",
        label: "Code",
        render: (v) => (
          <span className="font-mono text-xs text-gray-500">{v || "—"}</span>
        ),
      },
      {
        key: "sortOrder",
        label: "Sort",
        sortable: true,
        render: (v) => (
          <span className="text-gray-500 text-xs">{v ?? "—"}</span>
        ),
      },
      {
        key: "active",
        label: "Active",
        render: (_, row) => (
          <ToggleButton
            isToggle={row.active !== false}
            handleClick={() => setStatusTarget(row)}
            requiredModule="products"
          />
        ),
      },
    ],
    [isColorSwatch, isThumbnail],
  );

  const exportData = useMemo(() => {
    if (selectedKeys.length > 0) {
      return items.filter((it) => selectedKeys.includes(idOf(it)));
    }
    return items;
  }, [items, selectedKeys]);

  const loadAllExportRows = useCallback(async () => {
    if (!selectedOptionId) return [];
    const params = toQueryParams();
    const query = {
      optionId: selectedOptionId,
      q: params.search || undefined,
      active: params.active || undefined,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
    };
    const pageSize = 100;
    const firstPage = await dispatch(
      getPlatformOptionValues({ ...query, page: 1, limit: pageSize }),
    ).unwrap();
    const firstRows = getListPayload({ data: firstPage });
    const totalRows = getTotal({ data: firstPage }, firstRows.length);
    const pageCount = Math.ceil(totalRows / pageSize);

    if (pageCount <= 1) return firstRows;

    const remainingPages = await Promise.all(
      Array.from({ length: pageCount - 1 }, (_, index) =>
        dispatch(
          getPlatformOptionValues({
            ...query,
            page: index + 2,
            limit: pageSize,
          }),
        ).unwrap(),
      ),
    );

    return [
      ...firstRows,
      ...remainingPages.flatMap((pageData) =>
        getListPayload({ data: pageData }),
      ),
    ];
  }, [dispatch, selectedOptionId, toQueryParams]);

  return (
    <div>
      <PageHeader
        title={
          parentOption?.name ? `${parentOption.name} — Values` : "Option Values"
        }
        subtitle={
          parentOption?.displayType
            ? `Display type: ${parentOption.displayType.replace("_", " ")}${isColorSwatch ? " · Enter hex codes for swatches" : ""}${isThumbnail ? " · Enter image URLs for thumbnails" : ""}`
            : "Manage reusable values for this option"
        }
        breadcrumbs={[
          { label: "Product Management" },
          { label: "Option Masters", to: "/app/product-options" },
          { label: parentOption?.name || "Values" },
        ]}
        actions={
          <div className="flex items-center gap-3">
            <ExportButton
              data={exportData}
              loadRows={selectedKeys.length > 0 ? undefined : loadAllExportRows}
              filename="product-option-values"
              format="excel"
              sheetName="Product Option Values"
              columns={columns}
              requiredModule="products"
            />
            <PermissionGuard module="products" action={ACTIONS.CREATE} hide>
              <button onClick={openAdd}>
                <MdAdd size={16} /> Add Value
              </button>
            </PermissionGuard>
          </div>
        }
      />

      {!optionId && (
        <div className="mb-4">
          <select
            value={selectedOptionId}
            onChange={(e) => {
              setOptionFilter(e.target.value);
              list.setPage(1);
            }}
            className="w-64 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[var(--admin-gold)]"
          >
            {optionMasters.map((opt) => (
              <option key={idOf(opt)} value={idOf(opt)}>
                {opt.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[var(--admin-line)] bg-white shadow-sm">
        <section className="border-b border-[var(--admin-line)]">
          <SearchComponent
            selectedRow={selectedKeys}
            setSelectedRow={setSelectedKeys}
            filters={filters}
            setFilters={setFilters}
            isSearchShow={true}
            isActivationStatus={true}
            activationStatusOptions={[
              { value: "All", label: "All" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
            applyFilters={() => {}}
            handleSearchRemove={handleSearchClear}
            onRefresh={handleRefresh}
            refreshLoading={loading}
            loading={loading || saving || !selectedOptionId}
            isActionButton={true}
            isStatusAction={true}
            handleAction={handleBulkAction}
            requiredModule="products"
            isSearchDown={false}
            defaultSearchOpen={true}
            compactFilterBar={true}
            hideFilterActions={true}
            largeSearchInput={true}
          />
        </section>
        <section>
          <DataTable
            columns={columns}
            data={items}
            loading={loading}
            totalCount={total}
            page={list.page}
            pageSize={list.pageSize}
            onPageChange={list.setPage}
            onPageSizeChange={list.setPageSize}
            onSort={list.setSort}
            sortKey={list.sortKey}
            sortDir={list.sortDir}
            selectable
            selectedKeys={selectedKeys}
            onSelectionChange={setSelectedKeys}
            bulkActionBar={
              <BulkActionBar
                selectedCount={selectedKeys.length}
                totalCount={items.length}
                onClear={() => setSelectedKeys([])}
                module="products"
                loading={saving}
              />
            }
            rowKey={(row) => idOf(row)}
            emptyText="No values yet."
            emptyIcon={<MdTune size={40} className="text-gray-200" />}
            requiredModule="products"
            cardClassName="overflow-hidden rounded-none border-0 shadow-none"
            rowActions={(row) => [
              {
                label: "Edit Value",
                icon: <MdEdit size={16} className="text-emerald-600" />,
                requiredModule: "products",
                requiredAction: ACTIONS.UPDATE,
                onClick: () => openEdit(row),
              },
              {
                label: "Delete Value",
                icon: <MdDelete size={16} className="text-red-600" />,
                danger: true,
                requiredModule: "products",
                requiredAction: ACTIONS.DELETE,
                onClick: () => setDeleteTarget(row),
              },
            ]}
          />
        </section>
      </div>

      <DefaultModal
        isOpen={modalOpen}
        onClose={closeModal}
        onSubmit={handleSave}
        title={
          editing
            ? `Edit "${editing.name}"`
            : `Add value to "${parentOption?.name || "Option"}"`
        }
        submitButtonText={editing ? "Update" : "Add Value"}
        closeButtonText="Cancel"
        loading={saving}
        width="600px"
      >
        <div className="space-y-5">
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Basic Information
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                Add a reusable value for this option.
              </p>
            </div>

            <div className="space-y-4">
          <FormInput
            label="Value Name"
            name="name"
            autoFocus
            required
            value={form.name}
            onChange={(e) => handleNameChange(e.target.value)}
            maxLength={VALUE_NAME_LIMIT}
            limitMessage={VALUE_NAME_LIMIT_MESSAGE}
            placeholder={
              isColorSwatch
                ? "e.g. Black, Red, Navy Blue"
                : isThumbnail
                  ? "e.g. Small, Large"
                  : "e.g. S, M, L, XL, 128GB"
            }
            error={errors.name}
          />

          {isColorSwatch && (
            <div>
              <label htmlFor="colorHex" className="admin-label">
                Color (Hex)
              </label>
              <div className="flex items-start gap-3">
                <input
                  type="color"
                  aria-label="Choose color"
                  value={form.colorHex || "#000000"}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, colorHex: e.target.value }))
                  }
                  className="h-9 w-12 shrink-0 cursor-pointer rounded border border-gray-300 p-0.5"
                />
                <FormInput
                  name="colorHex"
                  value={form.colorHex}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, colorHex: e.target.value }))
                  }
                  placeholder="#1A1919"
                  className="min-w-0 flex-1"
                  inputClassName="font-mono"
                  error={errors.colorHex}
                />
                {form.colorHex && (
                  <span
                    className="mt-0.5 h-8 w-8 shrink-0 rounded-full border border-gray-300"
                    style={{ backgroundColor: form.colorHex }}
                  />
                )}
              </div>
            </div>
          )}

          {isThumbnail && (
            <div>
              <FormInput
                label="Thumbnail Image URL"
                name="imageUrl"
                value={form.imageUrl}
                onChange={(e) =>
                  setForm((f) => ({ ...f, imageUrl: e.target.value }))
                }
                placeholder="https://example.com/image.jpg"
                error={errors.imageUrl}
              />
              {form.imageUrl && (
                <img
                  src={form.imageUrl}
                  alt="Preview"
                  className="mt-2 h-12 w-12 rounded border border-gray-200 object-cover"
                />
              )}
            </div>
          )}

          <FormInput
            label="Value Code"
            name="valueCode"
            helperText="Auto-generated from name. Used in APIs and filters."
            value={form.valueCode}
            onChange={(e) =>
              setForm((f) => ({ ...f, valueCode: e.target.value }))
            }
            minLength={VALUE_CODE_MIN_LENGTH}
            maxLength={VALUE_CODE_MAX_LENGTH}
            limitMessage={VALUE_CODE_LIMIT_MESSAGE}
            placeholder="e.g. black, size_xl, 128gb"
            inputClassName="font-mono"
            error={errors.valueCode}
          />

          <FormInput
            label="Sort Order"
            name="sortOrder"
            type="number"
            min={0}
            max={SORT_ORDER_MAX}
            maxLength={SORT_ORDER_MAX_LENGTH}
            limitMessage={SORT_ORDER_LIMIT_MESSAGE}
            value={form.sortOrder}
            onChange={handleSortOrderChange}
            error={errors.sortOrder}
          />
            </div>
          </div>
        </div>
      </DefaultModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Value"
        message={`Delete value "${deleteTarget?.name}"? This cannot be undone.`}
        variant="danger"
        confirmLabel="Delete"
        loading={saving}
      />

      <ConfirmModal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={() => handleToggleActive(statusTarget)}
        title={
          statusTarget?.active === false
            ? "Enable Option Value?"
            : "Disable Option Value?"
        }
        message={`This will mark "${statusTarget?.name || "this value"}" as ${statusTarget?.active === false ? "active" : "inactive"}.`}
        variant={statusTarget?.active === false ? "success" : "warning"}
        confirmLabel={statusTarget?.active === false ? "Enable" : "Disable"}
        loading={saving}
      />
    </div>
  );
}
