import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { MdSettings, MdAdd, MdDelete, MdEdit, MdListAlt } from "react-icons/md";
import SearchComponent from "../../../components/Atoms/New Table/NewTable";
import {
  getPlatformOptions,
  createPlatformOption,
  updatePlatformOption,
  deletePlatformOption,
} from "../../../Redux/adminCoreSlice";
import { reviewProductOptionSubmission } from "../../../Redux/productSlice";
import {
  PageHeader,
  DataTable,
  ConfirmModal,
  ExportButton,
} from "../../../components/Shared";
import FilterSelect from "../../../components/Atoms/FilterSelect/FilterSelect";
import FormInput from "../../../components/Atoms/FormInput/FormInput";
import PermissionGuard from "../../../components/Atoms/PermissionGuard/PermissionGuard";
import { ACTIONS } from "../../../_helpers/usePermission";
import ToggleButton from "../../../components/Atoms/ToggleButton/ToggleButton";
import { useListPage } from "../../../hooks/useListPage";
import useDropdownOptions from "../../../hooks/useDropdownOptions";
import DefaultModal from "../../../components/Atoms/Modal/DefaultRightSideModal";

const FIELD_LIMITS = { name: 50, slug: 50, description: 500 };
const FIELD_MIN_LENGTHS = { name: 2, slug: 2 };
const LIMIT_MESSAGES = {
  name: `Name cannot exceed ${FIELD_LIMITS.name} characters.`,
  slug: `Slug cannot exceed ${FIELD_LIMITS.slug} characters.`,
  description: `Description cannot exceed ${FIELD_LIMITS.description} characters.`,
};

const DISPLAY_TYPE_META = {
  button: { label: "Button", color: "bg-blue-100 text-blue-700" },
  dropdown: { label: "Dropdown", color: "bg-gray-100 text-gray-600" },
  color_swatch: { label: "Color Swatch", color: "bg-pink-100 text-pink-700" },
  radio: { label: "Radio", color: "bg-purple-100 text-purple-700" },
  thumbnail: { label: "Thumbnail", color: "bg-yellow-100 text-yellow-700" },
};

const emptyForm = {
  name: "",
  slug: "",
  displayType: "dropdown",
  description: "",
  active: true,
};
const idOf = (r) => r?._id || r?.id || "";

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

export default function ProductOptions() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const list = useListPage({
    defaultPageSize: 10,
    defaultSortKey: "createdAt",
    defaultSortDir: "desc",
  });

  const platformOptions = useSelector((s) => s.adminCore.platformOptionsData);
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
  const displayTypes = useDropdownOptions("product-option-display-types");
  const { toQueryParams, setSearch, setFilter, clearFilters, clearSearch } = list;

  const [items, setItems] = useState(() => getListPayload(platformOptions));
  const total = getTotal(platformOptions, items.length);
  const loading = Boolean(platformOptions?.loading);

  useEffect(() => {
    setItems(getListPayload(platformOptions));
  }, [platformOptions]);

  const load = useCallback(() => {
    const params = toQueryParams();
    return dispatch(
      getPlatformOptions({
        page: params.page,
        limit: params.limit || 15,
        q: params.search || undefined,
        active: params.active || undefined,
        sortBy: params.sortBy,
        sortDir: params.sortDir,
      }),
    ).unwrap();
  }, [dispatch, toQueryParams]);

  const handleRefresh = useCallback(async () => {
    setSelectedKeys([]);
    try {
      await load();
    } catch (err) {
      toast.error(
        typeof err === "string"
          ? err
          : err?.message || "Failed to load option masters",
      );
    }
  }, [load]);

  useEffect(() => {
    handleRefresh();
  }, [handleRefresh]);

  // Automatic search & filter handling when search input or status filter changes
  useEffect(() => {
    const timer = setTimeout(() => {
      const searchVal = filters.search || "";
      const statusVal =
        filters.activationStatus?.value === "All"
          ? ""
          : filters.activationStatus?.value === "active"
            ? "true"
            : filters.activationStatus?.value === "inactive"
              ? "false"
              : "";

      if (list.search !== searchVal) {
        setSearch(searchVal);
      }
      if ((list.filters.active || "") !== statusVal) {
        setFilter("active", statusVal);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [
    filters.search,
    filters.activationStatus?.value,
    list.search,
    list.filters.active,
    setSearch,
    setFilter,
  ]);

  const handleSearchClear = () => {
    setFilters({
      search: "",
      activationStatus: { value: "All", label: "All" },
    });
    clearFilters();
    clearSearch();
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
              updatePlatformOption({
                id,
                active: isNextActive,
              }),
            ).unwrap(),
          ),
        );
        toast.success(
          `Selected option masters ${isNextActive ? "activated" : "deactivated"} successfully`,
        );
        const changedIds = new Set(targetKeys.map(String));
        setItems((current) =>
          current.map((item) =>
            changedIds.has(String(idOf(item)))
              ? { ...item, active: isNextActive }
              : item,
          ),
        );
        setSelectedKeys([]);
        await load();
      } catch (err) {
        toast.error(err?.message || "Failed to update option masters status");
      } finally {
        setSaving(false);
      }
    }
  };

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setErrors({});
    setModalOpen(true);
  };
  const openEdit = (row) => {
    setEditing(row);
    setForm({
      name: row.name || "",
      slug: row.slug || "",
      displayType: row.displayType || "dropdown",
      description: row.description || "",
      active: row.active !== false,
    });
    setErrors({});
    setModalOpen(true);
  };
  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
  };

  const handleInputChange = ({ target: { name, value } }) => {
    setForm((current) => ({ ...current, [name]: value }));
    if (errors[name]) {
      setErrors((current) => ({ ...current, [name]: undefined }));
    }
  };

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = "Name is required";
    else if (form.name.trim().length < FIELD_MIN_LENGTHS.name)
      e.name = `Name must be at least ${FIELD_MIN_LENGTHS.name} characters.`;
    else if (form.name.length > FIELD_LIMITS.name) e.name = LIMIT_MESSAGES.name;
    if (form.slug) {
      if (form.slug.length < FIELD_MIN_LENGTHS.slug)
        e.slug = `Slug must be at least ${FIELD_MIN_LENGTHS.slug} characters.`;
      else if (form.slug.length > FIELD_LIMITS.slug)
        e.slug = LIMIT_MESSAGES.slug;
      else if (!/^[a-z0-9-]+$/.test(form.slug))
        e.slug = "Use lowercase letters, numbers, and hyphens only";
    }
    if (form.description.length > FIELD_LIMITS.description)
      e.description = LIMIT_MESSAGES.description;
    setErrors(e);
    return !Object.keys(e).length;
  };

  const handleSave = async () => {
    if (!validate()) return;
    setSaving(true);
    try {
      if (editing) {
        await dispatch(
          updatePlatformOption({ id: idOf(editing), ...form }),
        ).unwrap();
        toast.success("Option master updated");
        setItems((current) =>
          current.map((item) =>
            idOf(item) === idOf(editing) ? { ...item, ...form } : item,
          ),
        );
      } else {
        await dispatch(createPlatformOption(form)).unwrap();
        toast.success("Option master created");
        handleSearchClear();
        list.setSort("createdAt", "desc");
      }
      closeModal();
      if (editing) await load();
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
      await dispatch(deletePlatformOption({ id: idOf(deleteTarget) })).unwrap();
      toast.success("Option master deleted");
      setItems((current) =>
        current.filter((item) => idOf(item) !== idOf(deleteTarget)),
      );
      setDeleteTarget(null);
      await load();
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
        updatePlatformOption({ id: idOf(row), active: !row.active }),
      ).unwrap();
      toast.success(row.active ? "Disabled" : "Enabled");
      setItems((current) =>
        current.map((item) =>
          idOf(item) === idOf(row) ? { ...item, active: !row.active } : item,
        ),
      );
      setStatusTarget(null);
      await load();
    } catch (err) {
      toast.error(err?.message || "Failed");
    } finally {
      setSaving(false);
    }
  };

  const handleReview = async (row, action) => {
    const rejectionReason =
      action === "reject"
        ? window.prompt("Why is this Option Master being rejected?")
        : "";
    if (action === "reject" && !rejectionReason?.trim()) return;
    setSaving(true);
    try {
      await dispatch(
        reviewProductOptionSubmission({
          id: idOf(row),
          action,
          rejectionReason: rejectionReason || "",
        }),
      ).unwrap();
      toast.success(
        `Option Master ${action === "approve" ? "approved" : "rejected"}`,
      );
      setItems((current) =>
        current.map((item) =>
          idOf(item) === idOf(row)
            ? {
                ...item,
                approvalStatus: action === "approve" ? "approved" : "rejected",
                needsApprovalReview: false,
              }
            : item,
        ),
      );
      await load();
    } catch (err) {
      toast.error(err?.message || "Review failed");
    } finally {
      setSaving(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: "name",
        label: "Attribute Name",
        sortable: true,
        render: (v, row) => (
          <div>
            <p className="font-semibold text-gray-800">{v}</p>
            <p className="font-mono text-xs text-gray-400">{row.slug || "—"}</p>
          </div>
        ),
      },
      {
        key: "displayType",
        label: "Display Type",
        render: (v) => {
          const meta = DISPLAY_TYPE_META[v] || DISPLAY_TYPE_META.button;
          return (
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${meta.color}`}
            >
              {meta.label}
            </span>
          );
        },
      },
      {
        key: "description",
        label: "Description",
        render: (v) => (
          <span className="text-gray-500 text-xs max-w-[200px] truncate block">
            {v || "—"}
          </span>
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
    [],
  );

  const exportData = useMemo(() => {
    if (selectedKeys.length > 0) {
      return items.filter((it) => selectedKeys.includes(idOf(it)));
    }
    return items;
  }, [items, selectedKeys]);

  const loadAllExportRows = useCallback(async () => {
    const params = toQueryParams();
    const query = {
      q: params.search || undefined,
      active: params.active || undefined,
      sortBy: params.sortBy,
      sortDir: params.sortDir,
    };
    const pageSize = 100;
    const firstPage = await dispatch(
      getPlatformOptions({ ...query, page: 1, limit: pageSize }),
    ).unwrap();
    const firstRows = getListPayload({ data: firstPage });
    const totalRows = getTotal({ data: firstPage }, firstRows.length);
    const pageCount = Math.ceil(totalRows / pageSize);

    if (pageCount <= 1) return firstRows;

    const remainingPages = await Promise.all(
      Array.from({ length: pageCount - 1 }, (_, index) =>
        dispatch(
          getPlatformOptions({ ...query, page: index + 2, limit: pageSize }),
        ).unwrap(),
      ),
    );

    return [
      ...firstRows,
      ...remainingPages.flatMap((pageData) =>
        getListPayload({ data: pageData }),
      ),
    ];
  }, [dispatch, toQueryParams]);

  return (
    <div>
      <PageHeader
        title="Product Option Masters"
        subtitle="Define reusable option attributes like Size, Color, RAM, Material"
        breadcrumbs={[
          { label: "Product Management" },
          { label: "Option Masters" },
        ]}
        actions={
          <PermissionGuard module="products" action={ACTIONS.CREATE} hide>
              <button onClick={openAdd}>
                <MdAdd size={16} /> Add Option
              </button>
          </PermissionGuard>
        }
      />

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
            loading={loading || saving}
            isActionButton={true}
            isStatusAction={true}
            handleAction={handleBulkAction}
            searchActionsAfterStatus={
              <ExportButton
                data={exportData}
                loadRows={selectedKeys.length > 0 ? undefined : loadAllExportRows}
                filename="product-option-masters"
                format="excel"
                sheetName="Product Option Masters"
                columns={columns}
                requiredModule="products"
              />
            }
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
            rowKey={(row) => idOf(row)}
            emptyText="No option masters yet."
            emptyIcon={<MdSettings size={40} className="text-gray-200" />}
            requiredModule="products"
            cardClassName="overflow-hidden rounded-none border-0 shadow-none"
            rowActions={(row) => [
              ...(row.approvalStatus === "pending"
                ? [
                    {
                      label: "Approve submission",
                      requiredModule: "products",
                      requiredAction: ACTIONS.UPDATE,
                      onClick: () => handleReview(row, "approve"),
                    },
                    {
                      label: "Reject submission",
                      danger: true,
                      requiredModule: "products",
                      requiredAction: ACTIONS.UPDATE,
                      onClick: () => handleReview(row, "reject"),
                    },
                  ]
                : []),
              {
                label: "Manage Values",
                icon: <MdListAlt size={16} className="text-blue-600" />,
                requiredModule: "products",
                requiredAction: ACTIONS.VIEW,
                onClick: () =>
                  navigate(`/app/product-option-value/${idOf(row)}`),
              },
              {
                label: "Edit Option",
                icon: <MdEdit size={16} className="text-emerald-600" />,
                requiredModule: "products",
                requiredAction: ACTIONS.UPDATE,
                onClick: () => openEdit(row),
              },
              {
                label: "Delete Option",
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

      {/* Add / Edit Option Master Side Drawer */}
      <DefaultModal
        isOpen={Boolean(modalOpen)}
        onClose={closeModal}
        onSubmit={handleSave}
        title={editing ? "Edit Option Master" : "New Option Master"}
        isButtonView={true}
        submitButtonText={editing ? "Update" : "Create"}
        closeButtonText="Cancel"
        loading={saving}
        width="600px"
      >
        <div className="space-y-5">
          {/* ==================== Basic Information ==================== */}
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="mb-4">
              <h3 className="text-sm font-semibold text-[#1E293B]">
                Basic Information
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                Enter the basic details for this option master.
              </p>
            </div>

            <div className="space-y-4">
              <FormInput
                label="Name"
                name="name"
                autoFocus
                required
                value={form.name}
                onChange={handleInputChange}
                minLength={FIELD_MIN_LENGTHS.name}
                maxLength={FIELD_LIMITS.name}
                limitMessage={LIMIT_MESSAGES.name}
                error={errors.name}
                placeholder="e.g. Color, Size, RAM, Material"
              />

              <FormInput
                label="Slug"
                name="slug"
                value={form.slug}
                onChange={handleInputChange}
                minLength={FIELD_MIN_LENGTHS.slug}
                maxLength={FIELD_LIMITS.slug}
                limitMessage={LIMIT_MESSAGES.slug}
                error={errors.slug}
                placeholder="e.g. sleeve-length"
              />
            </div>
          </div>

          {/* ==================== Display Type ==================== */}
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="mb-4">
              <label
                htmlFor="displayType"
                className="block text-sm font-semibold text-[#1E293B]"
              >
                Display Type
              </label>
              <p className="mt-1 text-xs text-gray-500">
                Choose how values appear on product and variant forms.
              </p>
            </div>

            <FilterSelect
              name="displayType"
              options={displayTypes.options}
              value={
                displayTypes.options.find(
                  (option) => option.value === form.displayType,
                ) || null
              }
              onChange={(option) =>
                setForm((f) => ({ ...f, displayType: option.value }))
              }
              placeholder="Select display type"
              isSearchable={false}
              isClearable={false}
              isLoading={displayTypes.loading}
              error={displayTypes.error}
            />
          </div>

          {/* ==================== Description ==================== */}
          <div className="rounded-xl border border-gray-200 bg-white p-4">
            <div className="mb-4">
              <label
                htmlFor="description"
                className="block text-sm font-semibold text-[#1E293B]"
              >
                Description
              </label>
              <p className="mt-1 text-xs text-gray-500">
                Add an optional description to explain this option.
              </p>
            </div>

            <FormInput
              name="description"
              type="textarea"
              rows={3}
              value={form.description}
              onChange={handleInputChange}
              maxLength={FIELD_LIMITS.description}
              limitMessage={LIMIT_MESSAGES.description}
              error={errors.description}
              placeholder="e.g. Available color options for this product"
            />
          </div>

          {/* ==================== Status ==================== */}
        </div>
      </DefaultModal>
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Option Master"
        message={`Delete option master "${deleteTarget?.name}"? This cannot be undone.`}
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
            ? "Enable Option Master?"
            : "Disable Option Master?"
        }
        message={`This will mark "${statusTarget?.name || "this option"}" as ${statusTarget?.active === false ? "active" : "inactive"}.`}
        variant={statusTarget?.active === false ? "success" : "warning"}
        confirmLabel={statusTarget?.active === false ? "Enable" : "Disable"}
        loading={saving}
      />
    </div>
  );
}
