import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useFormik } from "formik";
import { toast } from "sonner";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { EmptyState } from "../../../pages/OrdersManagement/Orders/components/ViewOrders";
import {
  MdAdd,
  MdCheckCircle,
  MdDelete,
  MdDeleteSweep,
  MdEdit,
  MdLocalShipping,
  MdStar,
  MdStarBorder,
} from "react-icons/md";
import FilterSelect from "../../../components/Atoms/FilterSelect/FilterSelect";
import {
  ConfirmModal,
  ContentPanel,
  DataTable,
  FilterBar,
  PageHeader,
  SellerIdentity,
  StatusBadge,
  SummaryCard,
} from "../../../components/Shared";
import { dropdownApi } from "../../../_helpers/dropdownApi";
import { getStoredUser } from "../../../_helpers/authStorage";
import { getSelectedSellerOrganizationId } from "../../../_helpers/sellerOrganizationContext";
import { ACTIONS, usePermission } from "../../../_helpers/usePermission";
import { useListPage } from "../../../hooks/useListPage";
import {
  bulkDeleteShippingProfiles,
  createShippingProfile,
  createShippingProfileTemplate,
  deleteShippingProfile,
  cloneShippingProfileTemplate,
  getShippingProfileTemplates,
  getShippingProfiles,
  setDefaultShippingProfile,
  updateShippingProfile,
  updateShippingProfileTemplate,
} from "../../../Redux/deliverySlice";
import { MdKeyboardArrowDown } from "react-icons/md";
import DefaultModal from "../../../components/Atoms/Modal/DefaultRightSideModal";
import FormSection from "../../../components/Atoms/FormSection/FormSection";
import FormInput from "../../../components/Atoms/FormInput/FormInput";
import Input from "../../../components/Atoms/Input/Input";
import {
  shippingProfileCloneValidationSchema,
  shippingProfileValidationSchema,
} from "../../../_helpers/validationSchemas";
import { truncateToWordBoundary } from "../../../utils/formatters";

// ── Constants ────────────────────────────────────────────────────────────────

const SERVICEABILITY_MODES = [
  {
    value: "all_india",
    label: "All Locations",
    description: "Deliver everywhere supported by configured locations",
  },
  {
    value: "selected_pincodes",
    label: "Custom Selection",
    description: "Select zip codes according to your needs",
  },
];

const MAX_SHIPPING_AMOUNT = 10_000;
const MAX_ETA_DAYS = 365;

const normalizeServiceabilityMode = (value) =>
  value === "custom" ? "selected_pincodes" : value || "all_india";

const SHIPPING_METHODS = [
  { value: "standard", label: "Standard" },
  { value: "express", label: "Express" },
  { value: "same_day", label: "Same Day" },
  { value: "hyperlocal", label: "Hyperlocal" },
];

const getShippingNumericErrors = (form = {}) => {
  const errors = {};
  for (const [key, label] of [
    ["shippingCharge", "Shipping charge"],
    ["freeShippingThreshold", "Free shipping threshold"],
    ["etaMin", "ETA Min"],
    ["etaMax", "ETA Max"],
  ]) {
    const value = form[key];
    if (value === "" || value == null) continue;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0) {
      errors[key] = `${label} must be a valid non-negative number`;
    } else if (key.startsWith("eta") && number > MAX_ETA_DAYS) {
      errors[key] = `${label} cannot exceed ${MAX_ETA_DAYS} days`;
    } else if (
      ["shippingCharge", "freeShippingThreshold"].includes(key) &&
      number > MAX_SHIPPING_AMOUNT
    ) {
      errors[key] = `${label} cannot exceed ₹10,000`;
    } else if (key.startsWith("eta") && !Number.isInteger(number)) {
      errors[key] = `${label} must be a whole number of days`;
    }
  }
  if (
    !errors.etaMin &&
    !errors.etaMax &&
    form.etaMin !== "" &&
    form.etaMin != null &&
    form.etaMax !== "" &&
    form.etaMax != null &&
    Number(form.etaMin) > Number(form.etaMax)
  ) {
    errors.etaMax = "ETA Max must be greater than or equal to ETA Min";
  }
  return errors;
};

const EMPTY_FORM = {
  name: "",
  description: "",
  shippingMethod: "standard",
  serviceabilityMode: "all_india",
  allowedPincodes: [],
  codAvailable: true,
  shippingCharge: 0,
  freeShippingThreshold: "",
  etaMin: "",
  etaMax: "",
  pincodeDraft: "",
  isDefault: false,
  active: true,
};

const EMPTY_CLONE_FORM = {
  templateId: "",
  sellerId: "",
  organizationId: "",
  name: "",
  description: "",
  isDefault: false,
  active: true,
};

const optionLabel = (option = {}) =>
  option.label ||
  option.name ||
  option.title ||
  option.code ||
  option.pincode ||
  option.value ||
  "";

const optionValue = (option = {}) =>
  String(
    option.rawValue ||
      option.value ||
      option.name ||
      option.code ||
      option.pincode ||
      option.label ||
      "",
  ).trim();

const optionId = (option = {}) =>
  option.id || option.value || option._id || optionLabel(option);

const optionParentId = (option = {}) =>
  option.id || option._id || option.value || "";

// API-backed multi-select dropdown for states, cities, and pincodes.
// function OptionMultiSelect({
//   value = [],
//   onChange,
//   options = [],
//   placeholder = "Select values...",
//   searchPlaceholder = "Search...",
//   emptyText = "No options found",
//   disabled = false,
//   loading = false,
//   getValue = optionValue,
// }) {
//   const [open, setOpen] = useState(false);
//   const [search, setSearch] = useState("");
//   const ref = useRef(null);

//   useEffect(() => {
//     const handler = (e) => {
//       if (ref.current && !ref.current.contains(e.target)) setOpen(false);
//     };
//     document.addEventListener("mousedown", handler);
//     return () => document.removeEventListener("mousedown", handler);
//   }, []);

//   const filtered = options.filter((option) =>
//     optionLabel(option).toLowerCase().includes(search.toLowerCase()),
//   );

//   const toggle = (option) => {
//     const nextValue = getValue(option);
//     if (!nextValue) return;
//     if (value.includes(nextValue))
//       onChange(value.filter((item) => item !== nextValue));
//     else onChange([...value, nextValue]);
//   };

//   return (
//     <div ref={ref} className="relative">
//     <div
//   className={`admin-input min-h-[42px] flex items-center justify-between gap-2 ${
//     disabled
//       ? "cursor-not-allowed bg-gray-50 text-gray-400"
//       : "cursor-pointer"
//   }`}
//   onClick={() => {
//     if (!disabled) setOpen((current) => !current);
//   }}
// >
//   <div className="flex min-w-0 flex-1 flex-wrap gap-1">
//     {value.length === 0 && (
//       <span className="truncate text-sm text-gray-400">
//         {placeholder}
//       </span>
//     )}

//     {value.map((item) => (
//       <span
//         key={item}
//         className="inline-flex items-center gap-1 rounded bg-[var(--admin-blue)]/10 px-2 py-0.5 text-xs font-medium text-[var(--admin-blue)]"
//       >
//         {item}

//         <button
//           type="button"
//           onClick={(e) => {
//             e.stopPropagation();
//             onChange(value.filter((tag) => tag !== item));
//           }}
//           className="ml-0.5 leading-none hover:text-red-500"
//         >
//           ×
//         </button>
//       </span>
//     ))}
//   </div>

//   <MdKeyboardArrowDown
//     className={`shrink-0 text-xl transition-transform ${
//       open ? "rotate-180" : ""
//     }`}
//   />
// </div>
//       {open && !disabled && (
//         <div className="absolute z-50 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-64 overflow-auto">
//           <div className="p-2 border-b sticky top-0 bg-white">
//             <input
//               className="admin-input text-sm py-1"
//               placeholder={searchPlaceholder}
//               value={search}
//               onChange={(e) => setSearch(e.target.value)}
//               onClick={(e) => e.stopPropagation()}
//               autoFocus
//             />
//           </div>
//           {loading && (
//             <div className="px-3 py-4 text-center text-sm text-gray-400">
//               Loading...
//             </div>
//           )}
//           {!loading &&
//             filtered.map((option) => {
//               const selectedValue = getValue(option);
//               const selected = value.includes(selectedValue);
//               return (
//                 <div
//                   key={optionId(option)}
//                   className={`flex items-center gap-2 px-3 py-2 hover:bg-gray-50 cursor-pointer text-sm ${selected ? "text-[var(--admin-blue)] font-medium" : "text-gray-700"}`}
//                   onClick={(e) => {
//                     e.stopPropagation();
//                     toggle(option);
//                   }}
//                 >
//                   <span
//                     className={`w-4 h-4 rounded border flex items-center justify-center ${selected ? "bg-[var(--admin-blue)] border-[var(--admin-blue)]" : "border-gray-300"}`}
//                   >
//                     {selected && (
//                       <MdCheckCircle className="text-white text-xs" />
//                     )}
//                   </span>
//                   {optionLabel(option)}
//                 </div>
//               );
//             })}
//           {!loading && filtered.length === 0 && (
//             <div className="px-3 py-4 text-center text-sm text-gray-400">
//               {emptyText}
//             </div>
//           )}
//         </div>
//       )}
//     </div>
//   );
// }

// ── Profile Form (inside modal) ──────────────────────────────────────────────

function ProfileForm({
  form,
  setForm,
  formik,
  isTemplate = false,
  isSeller = false,
  sellerOptions = [],
  organizationOptions = [],
  onSellerSearch,
}) {
  const descriptionValue = String(
    form.description ?? formik?.values.description ?? "",
  );
  const numericErrors = getShippingNumericErrors(form);
  const [shippingAmountLimitReached, setShippingAmountLimitReached] = useState(
    {},
  );
  const patch = (key, val) => {
    setForm((prev) => ({ ...prev, [key]: val }));

    if (key === "allowedPincodes" && formik) {
      formik.setFieldValue(key, val, false);

      let pincodeError;
      if (form.serviceabilityMode === "selected_pincodes") {
        if (!val.length) {
          pincodeError = "Add at least one allowed pincode";
        } else if (val.some((pincode) => !/^[1-9]\d{5}$/.test(pincode))) {
          pincodeError =
            "Each pincode must contain 6 digits and cannot start with 0";
        }
      }

      formik.setFieldError(key, pincodeError);
      return;
    }

    formik?.setFieldValue(key, val, key !== "description");
  };
  const patchShippingAmount = (key, rawValue) => {
    let value = rawValue.replace(/[^\d.]/g, "");
    const decimalIndex = value.indexOf(".");

    if (decimalIndex >= 0) {
      value = `${value.slice(0, decimalIndex)}.${value
        .slice(decimalIndex + 1)
        .replace(/\./g, "")
        .slice(0, 2)}`;
    }

    if (value.startsWith(".")) value = value.slice(1);
    if (value && Number(value) > MAX_SHIPPING_AMOUNT) {
      setShippingAmountLimitReached((previous) => ({
        ...previous,
        [key]: true,
      }));
      return;
    }

    setShippingAmountLimitReached((previous) => ({
      ...previous,
      [key]: false,
    }));
    patch(key, value);
  };

  const [pincodeInput, setPincodeInput] = useState("");
  const currentPincodeInput = formik?.values.pincodeDraft ?? pincodeInput;

  const addPincode = () => {
    const pincode = currentPincodeInput.trim();

    if (!pincode) return;

    if (!/^[1-9]\d{5}$/.test(pincode)) {
      formik?.setFieldTouched("pincodeDraft", true, false);
      formik?.validateField("pincodeDraft");
      if (!formik) {
        toast.error("Pincode must contain 6 digits and cannot start with 0");
      }
      return;
    }

    if (form.allowedPincodes.includes(pincode)) {
      formik?.setFieldTouched("pincodeDraft", true, false);
      formik?.validateField("pincodeDraft");
      if (!formik) toast.error("This pincode is already added");
      return;
    }

    patch("allowedPincodes", [...form.allowedPincodes, pincode]);
    setPincodeInput("");
    formik?.setFieldValue("pincodeDraft", "", false);
    formik?.setFieldError("pincodeDraft", undefined);
    formik?.setFieldTouched("pincodeDraft", false, false);
  };

  const removePincode = (pincode) => {
    patch(
      "allowedPincodes",
      form.allowedPincodes.filter((item) => item !== pincode),
    );
  };

  const handlePincodeKeyDown = (event) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addPincode();
    }
  };

  return (
    <div className="space-y-5 py-2">
      {/* Profile Identity */}
      <FormSection
        title="Profile Identity"
        description="Enter the basic details and ownership information for this shipping profile."
      >
        <div className="space-y-4">
          {!isTemplate && !isSeller && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Target Seller */}
              <div className="flex min-w-0 flex-col gap-1.5">
                <label className="admin-label !mb-0">
                  Target Seller <span className="text-red-500">*</span>
                </label>

                {/* <input
                  className="admin-input"
                  placeholder="Search seller by name, email, or business..."
                  onChange={(event) => onSellerSearch?.(event.target.value)}
                /> */}

                <FilterSelect
                  options={sellerOptions}
                  value={
                    sellerOptions.find(
                      (seller) => seller.value === form.sellerId,
                    ) || null
                  }
                  onChange={(option) => {
                    patch("sellerId", option?.value || "");
                    patch("organizationId", "");
                  }}
                  onBlur={() => formik?.setFieldTouched("sellerId", true)}
                  error={formik?.touched.sellerId && formik.errors.sellerId}
                  isSearchable
                  placeholder="Select seller..."
                  isClearable
                />
              </div>

              {/* Organization */}
              <div className="flex min-w-0 flex-col gap-1.5">
                <label className="admin-label !mb-0">Organization</label>

                <FilterSelect
                  options={organizationOptions}
                  value={
                    organizationOptions.find(
                      (option) => option.value === form.organizationId,
                    ) || null
                  }
                  onChange={(option) =>
                    patch("organizationId", option?.value || "")
                  }
                  isDisabled={!form.sellerId}
                  placeholder="Seller-wide default"
                  isSearchable
                  isClearable
                />
              </div>
            </div>
          )}

          {/* Profile Name & Shipping Method */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormInput
              label="Profile Name"
              name="name"
              maxLength={100}
              showLengthCount={false}
              limitMessage="Profile name is limited to 100 characters."
              value={form.name}
              onChange={(event) => patch("name", event.target.value)}
              onBlur={() => formik?.setFieldTouched("name", true)}
              error={formik?.touched.name && formik.errors.name}
              placeholder="e.g. Standard Shipping, Express, Heavy Products"
              required
            />

            <div className="flex min-w-0 flex-col gap-1.5">
              <label
                htmlFor="shipping-profile-method"
                className="admin-label !mb-0"
              >
                Shipping Method
              </label>

              <FilterSelect
                inputId="shipping-profile-method"
                controlHeight={36}
                options={SHIPPING_METHODS}
                value={
                  SHIPPING_METHODS.find(
                    (method) => method.value === form.shippingMethod,
                  ) || null
                }
                onChange={(option) =>
                  patch("shippingMethod", option?.value || "")
                }
                onBlur={() => formik?.setFieldTouched("shippingMethod", true)}
                error={
                  formik?.touched.shippingMethod && formik.errors.shippingMethod
                }
                isSearchable={false}
                placeholder="Select shipping method..."
              />
              {formik?.touched.shippingMethod &&
                formik.errors.shippingMethod && (
                  <p className="text-xs text-red-600">
                    {formik.errors.shippingMethod}
                  </p>
                )}
            </div>
          </div>

          {/* Description */}
          <div>
            <FormInput
              label="Description"
              name="description"
              type="textarea"
              minLength={3}
              maxLength={500}
              showLengthCount
              limitMessage="Description is limited to 500 characters."
              value={descriptionValue}
              onChange={(event) => {
                const value = event.target.value;
                setForm((prev) => ({ ...prev, description: value }));
                formik?.setFieldValue("description", value, true);
                formik?.setFieldTouched("description", true, false);
              }}
              onBlur={() => formik?.setFieldTouched("description", true)}
              error={formik?.touched.description && formik.errors.description}
              placeholder="Optional description"
              rows={4}
              inputClassName="min-h-[100px] resize-y"
            />
          </div>
        </div>
      </FormSection>

      {/* Serviceability */}
      <FormSection
        title="Serviceability"
        description="Choose where this shipping profile can be used."
      >
        <div className="space-y-3">
          {SERVICEABILITY_MODES.map((mode) => {
            const isSelected = form.serviceabilityMode === mode.value;
            const isPincodeMode = mode.value === "selected_pincodes";

            return (
              <div
                key={mode.value}
                className="overflow-hidden rounded-lg border border-[var(--admin-field-line)] bg-white transition-all"
              >
                <label className="flex cursor-pointer items-start gap-3 p-4">
                  <input
                    type="radio"
                    name="serviceabilityMode"
                    value={mode.value}
                    checked={isSelected}
                    onChange={() => patch("serviceabilityMode", mode.value)}
                    className="sr-only"
                  />

                  <span
                    className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      isSelected
                        ? "border-[var(--admin-gold)]"
                        : "border-[var(--admin-field-line)] bg-white"
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected && (
                      <span className="h-2 w-2 rounded-full bg-[var(--admin-gold)]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-800">
                      {mode.label}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-gray-500">
                      {mode.description}
                    </p>
                  </div>
                </label>

                {isSelected && isPincodeMode && (
                  <div className="border-t border-gray-100 bg-gray-50/80 px-4 py-4">
                    <div className="mb-3">
                      <label className="admin-label">
                        Allowed Pincodes <span className="text-red-500">*</span>
                      </label>

                      <p className="mt-1 text-xs text-gray-500">
                        Add the 6-digit pincodes where this profile is
                        available.
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                      <Input
                        type="text"
                        name="pincodeDraft"
                        value={currentPincodeInput}
                        onChange={(event) => {
                          const value = event.target.value
                            .replace(/\D/g, "")
                            .slice(0, 6);

                          setPincodeInput(value);
                          formik?.setFieldValue("pincodeDraft", value);
                        }}
                        onBlur={() =>
                          formik?.setFieldTouched("pincodeDraft", true)
                        }
                        onKeyDown={handlePincodeKeyDown}
                        placeholder="Enter 6-digit pincode"
                        className="mb-0 min-w-0 flex-1"
                        inputClassName="w-full"
                        maxLength={6}
                        showLengthCount={false}
                        inputMode="numeric"
                        error={
                          formik?.touched.pincodeDraft &&
                          formik.errors.pincodeDraft
                        }
                      />

                      <button
                        type="button"
                        onClick={addPincode}
                        className="admin-btn-primary h-8 shrink-0 whitespace-nowrap px-4"
                      >
                        Add
                      </button>
                    </div>

                    {form.allowedPincodes.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2 rounded-lg border border-gray-200 bg-white p-3">
                        {form.allowedPincodes.map((pincode) => (
                          <span
                            key={pincode}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--admin-blue)]/10 px-2 py-1 text-xs font-medium text-gray-500"
                          >
                            {pincode}

                            <button
                              type="button"
                              onClick={() => removePincode(pincode)}
                              className="ml-1 inline-flex h-4 w-4 shrink-0 -translate-y-0.5 items-center justify-center text-sm leading-none transition-colors hover:text-gray-800"
                              aria-label={`Remove ${pincode}`}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <p className="mt-2 text-xs text-gray-500">
                      {form.allowedPincodes.length} pincode(s) selected
                    </p>

                    {formik?.touched.allowedPincodes &&
                      formik.errors.allowedPincodes && (
                        <p className="mt-1 text-xs text-red-600">
                          {formik.errors.allowedPincodes}
                        </p>
                      )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </FormSection>

      {/* Charges */}
      <FormSection
        title="Charges"
        description="Configure shipping charges and free-shipping eligibility."
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormInput
            label="Shipping Charge (₹)"
            name="shippingCharge"
            type="text"
            inputMode="decimal"
            maxLength={8}
            showLengthCount={false}
            limitMessage="Shipping charge cannot exceed ₹10,000."
            limitReached={shippingAmountLimitReached.shippingCharge}
            placeholder="0"
            value={form.shippingCharge}
            onChange={(event) =>
              patchShippingAmount("shippingCharge", event.target.value)
            }
            onBlur={() => formik?.setFieldTouched("shippingCharge", true)}
            error={
              numericErrors.shippingCharge ||
              (formik?.touched.shippingCharge && formik.errors.shippingCharge)
            }
            helperText="Set 0 for free shipping"
          />

          <FormInput
            label="Free Shipping Above (₹)"
            name="freeShippingThreshold"
            type="text"
            inputMode="decimal"
            maxLength={8}
            showLengthCount={false}
            limitMessage="Free shipping threshold cannot exceed ₹10,000."
            limitReached={shippingAmountLimitReached.freeShippingThreshold}
            placeholder="Leave blank to disable"
            value={form.freeShippingThreshold}
            onChange={(event) =>
              patchShippingAmount("freeShippingThreshold", event.target.value)
            }
            onBlur={() =>
              formik?.setFieldTouched("freeShippingThreshold", true)
            }
            error={
              numericErrors.freeShippingThreshold ||
              (formik?.touched.freeShippingThreshold &&
                formik.errors.freeShippingThreshold)
            }
            helperText="Order value threshold"
          />
        </div>
      </FormSection>

      {/* Estimated Delivery */}
      <FormSection
        title="Estimated Delivery Time"
        description="Define the expected delivery range for this shipping profile."
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormInput
            label="ETA Min (days)"
            name="etaMin"
            type="text"
            required
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={3}
            showLengthCount={false}
            limitMessage="ETA is limited to 3 digits and 365 days."
            placeholder="e.g. 2"
            value={form.etaMin}
            onChange={(event) =>
              patch("etaMin", event.target.value.replace(/\D/g, ""))
            }
            onBlur={() => formik?.setFieldTouched("etaMin", true)}
            error={
              numericErrors.etaMin ||
              (formik?.touched.etaMin && formik.errors.etaMin)
            }
          />

          <FormInput
            label="ETA Max (days)"
            name="etaMax"
            type="text"
            required
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={3}
            showLengthCount={false}
            limitMessage="ETA is limited to 3 digits and 365 days."
            placeholder="e.g. 5"
            value={form.etaMax}
            onChange={(event) =>
              patch("etaMax", event.target.value.replace(/\D/g, ""))
            }
            onBlur={() => formik?.setFieldTouched("etaMax", true)}
            error={
              numericErrors.etaMax ||
              (formik?.touched.etaMax && formik.errors.etaMax)
            }
          />
        </div>
      </FormSection>

      {/* Options */}
      <FormSection
        title="Options"
        description="Manage the default and active status of this shipping profile."
      >
        <div className="space-y-3">
          {!isTemplate && (
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 transition-colors hover:bg-gray-100">
              <div>
                <p className="text-sm font-semibold text-gray-800">
                  Set as Default Profile
                </p>

                <p className="mt-0.5 text-xs text-gray-500">
                  Products with no profile assigned will use this profile.
                </p>
              </div>

              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--admin-blue)]"
                checked={Boolean(form.isDefault)}
                onChange={(e) => patch("isDefault", e.target.checked)}
              />
            </label>
          )}

          <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 transition-colors hover:bg-gray-100">
            <div>
              <p className="text-sm font-semibold text-gray-800">
                {isTemplate ? "Published / Active" : "Active"}
              </p>

              <p className="mt-0.5 text-xs text-gray-500">
                {isTemplate
                  ? "Inactive templates cannot be cloned by sellers."
                  : "Inactive profiles cannot be assigned to products."}
              </p>
            </div>

            <input
              type="checkbox"
              className="h-4 w-4 accent-[var(--admin-blue)]"
              checked={Boolean(form.active)}
              onChange={(e) => patch("active", e.target.checked)}
            />
          </label>
        </div>
      </FormSection>
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

const unwrapProfiles = (payload = {}) => {
  const data = payload?.data?.data || payload?.data || payload || {};
  const profiles = Array.isArray(data)
    ? data
    : data.profiles || data.items || data.list || [];
  return {
    list: Array.isArray(profiles) ? profiles : [],
    total: Number(data.total || profiles.length || 0),
  };
};

const profileCreatedAt = (profile = {}) => {
  const timestamp = Date.parse(
    profile.createdAt ||
      profile.created_at ||
      profile.createdOn ||
      profile.created_on ||
      "",
  );
  if (Number.isFinite(timestamp)) return timestamp;

  const id = String(profile._id || profile.id || "");
  return /^[a-f\d]{24}$/i.test(id)
    ? Number.parseInt(id.slice(0, 8), 16) * 1000
    : 0;
};

const unwrapTemplates = (payload = {}) => {
  const data = payload?.data?.data || payload?.data || payload || {};
  const templates = Array.isArray(data)
    ? data
    : data.templates || data.items || data.list || [];
  return {
    list: Array.isArray(templates) ? templates : [],
    total: Number(data.total || templates.length || 0),
  };
};

const getSellerIdFromUser = (user = {}) =>
  String(
    user.ownerSellerId ||
      user.sellerId ||
      user._id ||
      user.id ||
      user.userId ||
      "",
  );

const getSellerLabelFromUser = (user = {}) =>
  user.sellerProfile?.displayName ||
  user.sellerProfile?.businessName ||
  user.profile?.firstName ||
  user.email ||
  getSellerIdFromUser(user) ||
  "Current seller";

const displayStatus = (value = "") => String(value || "N/A").replace(/_/g, " ");
const formatMoney = (value) =>
  Number(value || 0) === 0 ? "Free" : `₹${Number(value || 0).toFixed(0)}`;
const shortId = (value = "") => String(value || "").slice(0, 8) || "N/A";
const profileId = (profile = {}) =>
  profile.id || profile._id || profile.profileId;
const initialLetter = (value = "") =>
  String(value || "S")
    .trim()
    .charAt(0)
    .toUpperCase() || "S";

const modeLabel = (value) =>
  SERVICEABILITY_MODES.find((mode) => mode.value === value)?.label ||
  displayStatus(value);

const methodLabel = (value) =>
  SHIPPING_METHODS.find((method) => method.value === value)?.label ||
  displayStatus(value);

const etaLabel = (profile = {}) => {
  const values = [profile.etaMin, profile.etaMax].filter(
    (value) => value !== undefined && value !== null && value !== "",
  );
  return values.length ? `${values.join("-")} days` : "N/A";
};

const coverageLabel = (profile = {}) => {
  if (profile.serviceabilityMode === "all_india") return "All locations";
  const parts = [
    profile.allowedPincodes?.length
      ? `${profile.allowedPincodes.length} pincodes`
      : "",
  ].filter(Boolean);
  return parts.length
    ? parts.join(" · ")
    : modeLabel(profile.serviceabilityMode);
};

export default function ShippingProfiles() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { can, isSeller } = usePermission();
  const canCreateProfile = can("delivery", ACTIONS.CREATE);
  const canUpdateProfile = can("delivery", ACTIONS.UPDATE);
  const canDeleteProfile = can("delivery", ACTIONS.DELETE);
  const storedUser = useMemo(() => getStoredUser() || {}, []);
  const sellerSessionId = useMemo(
    () => getSellerIdFromUser(storedUser),
    [storedUser],
  );
  const sellerSessionLabel = useMemo(
    () => getSellerLabelFromUser(storedUser),
    [storedUser],
  );
  const list = useListPage({
    defaultPageSize: 10,
    defaultSortKey: "created_at",
    defaultSortDir: "desc",
  });
  const {
    page,
    pageSize,
    search,
    sortKey,
    sortDir,
    filters,
    setPage,
    setPageSize,
    setSearch,
    setSort,
    setFilter,
    clearFilters,
    activeFilterCount,
  } = list;

  const [selectedOrganizationId, setSelectedOrganizationIdState] = useState(
    getSelectedSellerOrganizationId(),
  );
  const [modal, setModal] = useState({
    open: false,
    mode: "create",
    profile: null,
  });
  const [templateModal, setTemplateModal] = useState({
    open: false,
    mode: "create",
    template: null,
  });
  const [cloneModal, setCloneModal] = useState({ open: false, template: null });
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [, setDeleteTemplateTarget] = useState(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [selectedProfileIds, setSelectedProfileIds] = useState([]);
  const [sellerOptions, setSellerOptions] = useState([]);
  const [organizationOptions, setOrganizationOptions] = useState([]);
  const [formOrganizationOptions, setFormOrganizationOptions] = useState([]);
  const [cloneOrganizationOptions, setCloneOrganizationOptions] = useState([]);
  const [cloneSellerSearch, setCloneSellerSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const openedEditProfileRef = useRef("");
  const profileFormik = useFormik({
    initialValues: EMPTY_FORM,
    validationSchema: shippingProfileValidationSchema,
    onSubmit: (values) => handleSave(values),
  });
  const cloneFormik = useFormik({
    initialValues: EMPTY_CLONE_FORM,
    validationSchema: shippingProfileCloneValidationSchema,
    onSubmit: (values) => handleCloneTemplate(values),
  });

  const { shippingProfilesData, shippingProfileTemplatesData } = useSelector(
    (state) => state.delivery,
  );
  const profilesPayload = useMemo(
    () => unwrapProfiles(shippingProfilesData),
    [shippingProfilesData],
  );
  const templatesPayload = useMemo(
    () => unwrapTemplates(shippingProfileTemplatesData),
    [shippingProfileTemplatesData],
  );
  const visibleProfiles = useMemo(() => {
    return profilesPayload.list
      .map((profile, index) => ({
        profile,
        index,
        createdAt: profileCreatedAt(profile),
      }))
      .sort((a, b) => {
        const defaultFirst =
          Number(Boolean(b.profile.isDefault)) -
          Number(Boolean(a.profile.isDefault));
        if (defaultFirst) return defaultFirst;

        if (
          sortKey === "created_at" &&
          sortDir === "desc" &&
          a.createdAt &&
          b.createdAt &&
          a.createdAt !== b.createdAt
        ) {
          return b.createdAt - a.createdAt;
        }
        if (sortKey === "created_at" && sortDir === "desc") {
          return b.index - a.index;
        }
        return a.index - b.index;
      })
      .map(({ profile }) => profile);
  }, [profilesPayload.list, sortDir, sortKey]);

  // const templateOptions = useMemo(() =>
  //   templatesPayload.list.map((template) => ({
  //     value: profileId(template),
  //     label: `${template.name} · v${template.version || 1}`,
  //   })),
  //   [templatesPayload.list]
  // );

  useEffect(() => {
    const visibleIds = new Set(
      profilesPayload.list.map(profileId).filter(Boolean),
    );
    setSelectedProfileIds((ids) => ids.filter((id) => visibleIds.has(id)));
  }, [profilesPayload.list]);

  useEffect(() => {
    if (!isSeller) return undefined;
    const handler = (event) => {
      setSelectedOrganizationIdState(
        event?.detail?.organizationId || getSelectedSellerOrganizationId(),
      );
    };
    window.addEventListener("seller:organizationChanged", handler);
    return () =>
      window.removeEventListener("seller:organizationChanged", handler);
  }, [isSeller]);

  const loadSellerOptions = useCallback(
    (term = "") => {
      if (isSeller) return Promise.resolve([]);
      const searchTerm = term.trim();
      return dropdownApi
        .getSellers({
          keyWord: searchTerm,
          keyword: searchTerm,
          search: searchTerm,
          q: searchTerm,
          searchFields: "full_name,email,businessName,displayName",
          limit: 100,
        })
        .then((options) => {
          setSellerOptions(options || []);
          return options || [];
        })
        .catch(() => {
          setSellerOptions([]);
          return [];
        });
    },
    [isSeller],
  );

  useEffect(() => {
    loadSellerOptions("");
  }, [loadSellerOptions]);

  const activeSellerId = isSeller ? sellerSessionId : filters.sellerId;
  const activeOrganizationId = isSeller
    ? selectedOrganizationId
    : filters.organizationId;

  useEffect(() => {
    if (!activeSellerId) {
      setOrganizationOptions([]);
      if (!isSeller && filters.organizationId) setFilter("organizationId", "");
      return;
    }

    let active = true;
    dropdownApi
      .getSellerOrganizations(activeSellerId)
      .then((options) => {
        if (active) setOrganizationOptions(options || []);
      })
      .catch(() => {
        if (active) setOrganizationOptions([]);
      });
    return () => {
      active = false;
    };
  }, [activeSellerId, filters.organizationId, isSeller, setFilter]);

  useEffect(() => {
    if (!isSeller && !filters.sellerId && filters.organizationId) {
      setFilter("organizationId", "");
    }
  }, [filters.organizationId, filters.sellerId, isSeller, setFilter]);

  useEffect(() => {
    const cloneSellerId = isSeller
      ? sellerSessionId
      : cloneFormik.values.sellerId;
    if (!cloneModal.open || !cloneSellerId) {
      setCloneOrganizationOptions([]);
      return undefined;
    }

    let active = true;
    dropdownApi
      .getSellerOrganizations(cloneSellerId)
      .then((options) => {
        if (active) setCloneOrganizationOptions(options || []);
      })
      .catch(() => {
        if (active) setCloneOrganizationOptions([]);
      });
    return () => {
      active = false;
    };
  }, [cloneFormik.values.sellerId, cloneModal.open, isSeller, sellerSessionId]);

  useEffect(() => {
    const formSellerId = isSeller ? sellerSessionId : form.sellerId;
    if (!modal.open || !formSellerId) {
      setFormOrganizationOptions([]);
      return undefined;
    }

    let active = true;
    dropdownApi
      .getSellerOrganizations(formSellerId)
      .then((options) => {
        if (active) setFormOrganizationOptions(options || []);
      })
      .catch(() => {
        if (active) setFormOrganizationOptions([]);
      });
    return () => {
      active = false;
    };
  }, [form.sellerId, isSeller, modal.open, sellerSessionId]);

  useEffect(() => {
    if (!cloneModal.open || isSeller) return undefined;
    const timeout = window.setTimeout(() => {
      loadSellerOptions(cloneSellerSearch);
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [cloneModal.open, cloneSellerSearch, isSeller, loadSellerOptions]);

  const fetchProfiles = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const params = {
        limit: pageSize,
        offset: (page - 1) * pageSize,
        sortBy: sortKey,
        sortDir,
      };
      if (search) params.search = search;
      if (activeSellerId) params.sellerId = activeSellerId;
      if (activeOrganizationId) params.organizationId = activeOrganizationId;
      if (filters.active !== undefined && filters.active !== "") {
        params.active = filters.active === "true";
      }
      await dispatch(getShippingProfiles(params)).unwrap();
    } catch (requestError) {
      const message =
        requestError?.message ||
        requestError ||
        "Failed to load shipping profiles";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [
    activeOrganizationId,
    activeSellerId,
    dispatch,
    filters.active,
    page,
    pageSize,
    search,
    sortDir,
    sortKey,
  ]);

  useEffect(() => {
    fetchProfiles();
  }, [fetchProfiles]);

  const fetchTemplates = useCallback(async () => {
    try {
      await dispatch(
        getShippingProfileTemplates({
          limit: 100,
          offset: 0,
          ...(isSeller ? {} : { status: "published" }),
          active: true,
        }),
      ).unwrap();
    } catch {
      // Template access is non-blocking for manual profile management.
    }
  }, [dispatch, isSeller]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const filterFields = useMemo(() => {
    const fields = [];
    if (!isSeller) {
      fields.push({
        key: "sellerId",
        type: "asyncDropdown",
        label: "Seller",
        width: "w-52",
        load: loadSellerOptions,
      });
      if (filters.sellerId) {
        fields.push({
          key: "organizationId",
          type: "select",
          label: "Organization",
          width: "w-56",
          placeholder: "All Organizations",
          options: organizationOptions.map((option) => ({
            value: option.value,
            label: option.label,
          })),
        });
      }
    }
    fields.push({
      key: "active",
      type: "select",
      label: "Status",
      options: [
        { value: "true", label: "Active" },
        { value: "false", label: "Inactive" },
      ],
    });
    return fields;
  }, [filters.sellerId, isSeller, loadSellerOptions, organizationOptions]);

  const sellerDetails = useCallback(
    (row = {}) => {
      const sellerId =
        row.sellerId || row.seller_id || row.seller?.id || row.seller?._id;
      const option = sellerOptions.find(
        (item) => String(item.value) === String(sellerId),
      );
      const name =
        row.seller?.name ||
        (isSeller ? sellerSessionLabel : option?.label) ||
        shortId(sellerId);

      return {
        id: sellerId,
        name,
        email: row.seller?.email || "",
        avatarUrl: row.seller?.avatarUrl || "",
      };
    },
    [isSeller, sellerOptions, sellerSessionLabel],
  );

  const organizationLabel = useCallback(
    (organizationId) =>
      organizationOptions.find(
        (option) => String(option.value) === String(organizationId),
      )?.label || shortId(organizationId),
    [organizationOptions],
  );

  const openCreate = () => {
    if (!canCreateProfile) {
      toast.error("You do not have permission to create shipping profiles");
      return;
    }
    const sellerId = activeSellerId;
    if (isSeller && !sellerId) {
      toast.error("Seller session not found. Please sign in again.");
      return;
    }
    const nextForm = {
      ...EMPTY_FORM,
      sellerId: sellerId || "",
      organizationId: activeOrganizationId || "",
    };
    setForm(nextForm);
    profileFormik.resetForm({ values: nextForm });
    setModal({ open: true, mode: "create", profile: null });
  };

  const openTemplateCreate = () => {
    setForm({ ...EMPTY_FORM, active: true });
    setTemplateModal({ open: true, mode: "create", template: null });
  };

  const openTemplateEdit = (template) => {
    setForm({
      name: template.name || "",
      description: template.description || "",
      shippingMethod: template.shippingMethod || "standard",
      serviceabilityMode: normalizeServiceabilityMode(
        template.serviceabilityMode,
      ),
      allowedPincodes: template.allowedPincodes || [],
      codAvailable: template.codAvailable !== false,
      shippingCharge: template.shippingCharge ?? 0,
      freeShippingThreshold: template.freeShippingThreshold ?? "",
      etaMin: template.etaMin ?? "",
      etaMax: template.etaMax ?? "",
      isDefault: false,
      active: template.active !== false,
    });
    setTemplateModal({ open: true, mode: "edit", template });
  };

  const openClone = (template = null) => {
    if (!canCreateProfile) {
      toast.error("You do not have permission to copy shipping templates");
      return;
    }
    const sellerId = activeSellerId;
    if (isSeller && !sellerId) {
      toast.error("Seller session not found. Please sign in again.");
      return;
    }
    setCloneSellerSearch("");
    if (!isSeller) loadSellerOptions("");
    const selectedTemplate = template || templatesPayload.list[0] || null;
    cloneFormik.resetForm({
      values: {
        ...EMPTY_CLONE_FORM,
        templateId: profileId(selectedTemplate || {}) || "",
        sellerId: sellerId || "",
        organizationId: activeOrganizationId || "",
        name: selectedTemplate?.name ? `${selectedTemplate.name}` : "",
        description: selectedTemplate?.description || "",
        isDefault: profilesPayload.list.length === 0,
        active: true,
      },
    });
    setCloneModal({ open: true, template: selectedTemplate });
  };

  const openEdit = (profile) => {
    if (!canUpdateProfile) {
      toast.error("You do not have permission to edit shipping profiles");
      return;
    }
    const nextForm = {
      name: profile.name || "",
      description: profile.description || "",
      shippingMethod: profile.shippingMethod || "standard",
      serviceabilityMode: normalizeServiceabilityMode(
        profile.serviceabilityMode,
      ),
      allowedPincodes: profile.allowedPincodes || [],
      codAvailable: profile.codAvailable !== false,
      shippingCharge: profile.shippingCharge ?? 0,
      freeShippingThreshold: profile.freeShippingThreshold ?? "",
      etaMin: profile.etaMin ?? "",
      etaMax: profile.etaMax ?? "",
      isDefault: Boolean(profile.isDefault),
      active: profile.active !== false,
      sellerId: profile.sellerId || activeSellerId,
      organizationId: profile.organizationId || "",
    };
    setForm(nextForm);
    profileFormik.resetForm({ values: nextForm });
    setModal({ open: true, mode: "edit", profile });
  };

  useEffect(() => {
    const requestedId =
      new URLSearchParams(window.location.search).get("edit") || "";
    if (!requestedId || openedEditProfileRef.current === requestedId) return;
    const requestedProfile = profilesPayload.list.find(
      (profile) => String(profileId(profile)) === String(requestedId),
    );
    if (!requestedProfile) return;
    openedEditProfileRef.current = requestedId;
    openEdit(requestedProfile);
  }, [profilesPayload.list]);

  const closeModal = () => {
    profileFormik.resetForm({ values: EMPTY_FORM });
    setForm({ ...EMPTY_FORM });
    setModal({ open: false, mode: "create", profile: null });
  };
  const closeTemplateModal = () =>
    setTemplateModal({ open: false, mode: "create", template: null });
  const closeCloneModal = () => setCloneModal({ open: false, template: null });

  const buildPayload = (source = form) => {
    const serviceabilityMode = normalizeServiceabilityMode(
      source.serviceabilityMode,
    );
    const payloadSource = { ...source };
    delete payloadSource.pincodeDraft;
    return {
      ...payloadSource,
      serviceabilityMode,
      allowedPincodes:
        serviceabilityMode === "selected_pincodes"
          ? source.allowedPincodes
          : [],
      sellerId: source.sellerId || activeSellerId || undefined,
      organizationId: source.organizationId || null,
      shippingCharge:
        source.shippingCharge !== "" ? Number(source.shippingCharge) : 0,
      freeShippingThreshold:
        source.freeShippingThreshold !== ""
          ? Number(source.freeShippingThreshold)
          : null,
      etaMin: source.etaMin !== "" ? Number(source.etaMin) : null,
      etaMax: source.etaMax !== "" ? Number(source.etaMax) : null,
    };
  };

  const buildTemplatePayload = () => {
    const payload = buildPayload();
    delete payload.sellerId;
    delete payload.organizationId;
    delete payload.isDefault;
    return {
      ...payload,
      status: payload.active === false ? "draft" : "published",
    };
  };

  const handleSave = async (values) => {
    if (modal.mode === "create" && !canCreateProfile) {
      toast.error("You do not have permission to create shipping profiles");
      return;
    }
    if (modal.mode !== "create" && !canUpdateProfile) {
      toast.error("You do not have permission to edit shipping profiles");
      return;
    }
    setSaving(true);
    try {
      if (modal.mode === "create") {
        await dispatch(createShippingProfile(buildPayload(values))).unwrap();
        toast.success("Shipping profile created");
      } else {
        await dispatch(
          updateShippingProfile({
            profileId: profileId(modal.profile),
            ...buildPayload(values),
          }),
        ).unwrap();
        toast.success("Shipping profile updated");
      }
      closeModal();
      if (modal.mode === "create" && page !== 1) {
        setPage(1);
      } else {
        fetchProfiles();
      }
    } catch (err) {
      toast.error(err?.message || err || "Failed to save shipping profile");
    } finally {
      setSaving(false);
    }
  };

  const handleTemplateSave = async () => {
    const numericError = Object.values(getShippingNumericErrors(form))[0];
    if (numericError) {
      toast.error(numericError);
      return;
    }
    if (!form.name?.trim()) {
      toast.error("Template name is required");
      return;
    }
    if (
      normalizeServiceabilityMode(form.serviceabilityMode) ===
        "selected_pincodes" &&
      !form.allowedPincodes?.length
    ) {
      toast.error("Add at least one allowed pincode");
      return;
    }
    setSaving(true);
    try {
      if (templateModal.mode === "create") {
        await dispatch(
          createShippingProfileTemplate(buildTemplatePayload()),
        ).unwrap();
        toast.success("Admin shipping template created");
      } else {
        await dispatch(
          updateShippingProfileTemplate({
            templateId: profileId(templateModal.template),
            ...buildTemplatePayload(),
          }),
        ).unwrap();
        toast.success("Admin shipping template updated");
      }
      closeTemplateModal();
      fetchTemplates();
    } catch (err) {
      toast.error(err?.message || err || "Failed to save shipping template");
    } finally {
      setSaving(false);
    }
  };

  const handleCloneTemplate = async (values) => {
    if (!canCreateProfile) {
      toast.error("You do not have permission to copy shipping templates");
      return;
    }
    const targetSellerId = isSeller ? activeSellerId : values.sellerId;
    const targetOrganizationId = isSeller
      ? activeOrganizationId
      : values.organizationId;
    if (!targetSellerId) {
      toast.error("Select a seller before cloning a template");
      return;
    }
    setSaving(true);
    try {
      await dispatch(
        cloneShippingProfileTemplate({
          templateId: values.templateId,
          sellerId: targetSellerId,
          organizationId: targetOrganizationId || null,
          name: values.name || undefined,
          description: values.description || undefined,
          isDefault: Boolean(values.isDefault),
          active: values.active !== false,
        }),
      ).unwrap();
      toast.success("Template copied to seller shipping profiles");
      closeCloneModal();
      if (page !== 1) {
        setPage(1);
      } else {
        fetchProfiles();
      }
    } catch (err) {
      toast.error(err?.message || err || "Failed to clone template");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (!canDeleteProfile) {
      toast.error("You do not have permission to delete shipping profiles");
      return;
    }
    try {
      setSaving(true);
      await dispatch(
        deleteShippingProfile({ profileId: profileId(deleteTarget) }),
      ).unwrap();
      toast.success("Profile deleted");
      setDeleteTarget(null);
      fetchProfiles();
    } catch (err) {
      toast.error(err?.message || err || "Failed to delete profile");
    } finally {
      setSaving(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedProfileIds.length) return;
    if (!canDeleteProfile) {
      toast.error("You do not have permission to delete shipping profiles");
      return;
    }
    try {
      setSaving(true);
      await dispatch(
        bulkDeleteShippingProfiles({ profileIds: selectedProfileIds }),
      ).unwrap();
      toast.success(
        `${selectedProfileIds.length} shipping profile${selectedProfileIds.length > 1 ? "s" : ""} deleted`,
      );
      setSelectedProfileIds([]);
      setBulkDeleteOpen(false);
      fetchProfiles();
    } catch (err) {
      toast.error(err?.message || err || "Failed to delete selected profiles");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (profile) => {
    if (!canUpdateProfile) {
      toast.error("You do not have permission to update shipping profiles");
      return;
    }
    try {
      setLoading(true);
      await dispatch(
        setDefaultShippingProfile({ profileId: profileId(profile) }),
      ).unwrap();
      toast.success(`"${profile.name}" set as default`);
      fetchProfiles();
    } catch (err) {
      toast.error(err?.message || err || "Failed to set default profile");
    } finally {
      setLoading(false);
    }
  };

  const columns = useMemo(() => {
    const baseColumns = [
      {
        key: "name",
        label: "Profile",
        sortable: true,
        headerClassName: "w-[400px]",
        cellClassName: "w-[400px] max-w-[400px] whitespace-normal pr-4",
        render: (value, row) => (
          <div className="flex min-w-0 w-full max-w-full items-start gap-4">
            <span
              className={`mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md ${row.active !== false ? "bg-[var(--admin-blue-soft)] text-[var(--admin-blue)]" : "bg-gray-100 text-gray-400"}`}
            >
              <MdLocalShipping aria-hidden="true" size={18} />
            </span>
            <div className="min-w-0 max-w-full flex-1 overflow-hidden">
              <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <span
                  className="block max-w-[320px] truncate font-semibold text-[var(--admin-ink)]"
                  title={value || "N/A"}
                >
                  {truncateToWordBoundary(value, 45)}
                </span>
                {row.isDefault && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--admin-blue-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--admin-blue)]">
                    <MdStar aria-hidden="true" size={12} /> Default
                  </span>
                )}
                {row.sourceTemplateId && (
                  <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Template copy
                  </span>
                )}
              </div>
              <div
                className="mt-0.5 max-w-[320px] truncate text-xs text-[var(--admin-muted)]"
                title={row.description || "Reusable product delivery rules"}
              >
                {truncateToWordBoundary(
                  row.description || "Reusable product delivery rules",
                  64,
                )}
              </div>
            </div>
          </div>
        ),
      },
      {
        key: "sellerId",
        label: "Seller",
        headerClassName: "w-[240px]",
        cellClassName: "w-[240px] max-w-[240px] whitespace-normal",
        render: (_, row) => {
          const seller = sellerDetails(row);
          return (
            <div
              className="min-w-0 max-w-full overflow-hidden [&>div>div:first-child]:truncate"
              title={
                seller.name || row.storeName || row.organizationName || "Seller"
              }
            >
              <SellerIdentity
                row={row}
                sellerId={seller.id}
                storeName={
                  row.organizationId
                    ? organizationLabel(row.organizationId)
                    : row.storeName || row.organizationName
                }
                loginName={seller.name}
                className="min-w-0 max-w-full"
              />
            </div>
          );
        },
      },
      {
        key: "shippingMethod",
        label: "Method",
        headerClassName: "w-[150px]",
        cellClassName: "w-[150px] max-w-[150px]",
        render: (value) => (
          <span title={methodLabel(value)}>
            {truncateToWordBoundary(methodLabel(value), 18)}
          </span>
        ),
      },
      {
        key: "serviceabilityMode",
        label: "Serviceability",
        headerClassName: "w-[200px]",
        cellClassName: "w-[200px] max-w-[200px] whitespace-normal",
        render: (value, row) => (
          <div className="min-w-0">
            <div className="text-sm font-medium text-[var(--admin-ink)]">
              {truncateToWordBoundary(modeLabel(value), 24)}
            </div>
            <div className="text-xs text-[var(--admin-muted)]">
              {truncateToWordBoundary(coverageLabel(row), 28)}
            </div>
          </div>
        ),
      },
      {
        key: "shippingCharge",
        label: "Charge",
        headerClassName: "w-[160px]",
        cellClassName: "w-[160px] max-w-[160px] whitespace-normal",
        render: (value, row) => (
          <div className="min-w-0">
            <div className="font-medium text-[var(--admin-ink)]">
              {formatMoney(value)}
            </div>
            {row.freeShippingThreshold != null && (
              <div className="text-xs text-[var(--admin-muted)]">
                Free above ₹{Number(row.freeShippingThreshold).toFixed(0)}
              </div>
            )}
          </div>
        ),
      },
      {
        key: "etaMin",
        label: "ETA",
        headerClassName: "w-[100px]",
        cellClassName: "w-[100px] max-w-[100px]",
        render: (_, row) => etaLabel(row),
      },
      {
        key: "active",
        label: "Status",
        headerClassName: "w-[120px]",
        cellClassName: "w-[120px] max-w-[120px]",
        render: (value) => (
          <StatusBadge status={value === false ? "inactive" : "active"} dot />
        ),
      },
    ];

    return isSeller
      ? baseColumns.filter((column) => column.key !== "sellerId")
      : baseColumns;
  }, [isSeller, navigate, organizationLabel, sellerDetails]);

  return (
    <div>
      <PageHeader
        title="Shipping Profiles"
        subtitle={
          isSeller
            ? "Manage reusable delivery rules for your products."
            : "Manage reusable seller delivery configurations"
        }
        breadcrumbs={[
          { label: isSeller ? "Shipping" : "Shipping & Fulfilment" },
          { label: "Shipping Profiles" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!isSeller && canCreateProfile && (
              <button onClick={openTemplateCreate}>
                <MdAdd aria-hidden="true" size={17} />
                Create Global Template
              </button>
            )}
            {canCreateProfile && (
              <button onClick={openCreate}>
                <MdAdd aria-hidden="true" size={17} /> Create Shipping Template
              </button>
            )}
          </div>
        }
      />
      <ContentPanel
        title="Admin Shipping Templates"
        description="Sellers copy these templates into their own profile, then edit only their private copy. The admin template never changes."
        className="mb-5"
        bodyClassName="p-4"
      >
        {templatesPayload.list.length === 0 ? (
          <EmptyState>
            <p className="mt-3 text-center">
              No published templates available yet.
            </p>
          </EmptyState>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {templatesPayload.list.slice(0, 6).map((template) => (
              <SummaryCard
                key={profileId(template)}
                title={template.name}
                description={template.description || "Reusable admin template"}
                // icon={<MdLocalShipping size={18} />}
                titleClassName="text-[16px] leading-5"
                descriptionClassName="text-[12px] leading-[18px]"
                footer={
                  <>
                    <div className="flex flex-wrap gap-2 text-xs text-[var(--admin-muted)]">
                      <span>{methodLabel(template.shippingMethod)}</span>
                      <span>•</span>
                      <span>{modeLabel(template.serviceabilityMode)}</span>
                      <span>•</span>
                      <span>{formatMoney(template.shippingCharge)}</span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="admin-btn-secondary text-xs"
                        onClick={() => openClone(template)}
                      >
                        Use Template
                      </button>

                      {!isSeller && (
                        <>
                          <button
                            type="button"
                            className="admin-btn-secondary text-xs"
                            onClick={() => openTemplateEdit(template)}
                          >
                            Edit Template
                          </button>

                          {/* <button
                      type="button"
                      className="text-xs font-semibold text-red-500 hover:underline"
                      onClick={() => setDeleteTemplateTarget(template)}
                    >
                      Archive
                    </button> */}
                        </>
                      )}
                    </div>
                  </>
                }
              />
            ))}
          </div>
        )}
      </ContentPanel>

      <DataTable
        columns={columns}
        tableClassName="w-full table-fixed"
        data={visibleProfiles}
        loading={loading || shippingProfilesData?.loading}
        totalCount={profilesPayload.total || profilesPayload.list.length}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        onSearch={setSearch}
        onSort={setSort}
        sortKey={sortKey}
        sortDir={sortDir}
        searchPlaceholder="Search shipping profile name…"
        emptyText="No shipping profiles found."
        emptyIcon={
          <MdLocalShipping
            aria-hidden="true"
            size={42}
            className="text-gray-200"
          />
        }
        onRefresh={fetchProfiles}
        error={error}
        requiredModule="delivery"
        rowKey={profileId}
        selectable={!isSeller}
        selectedKeys={selectedProfileIds}
        onSelectionChange={setSelectedProfileIds}
        filterBar={
          <FilterBar
            filters={filterFields}
            values={filters}
            onChange={setFilter}
            onClear={clearFilters}
            loading={loading}
            activeCount={activeFilterCount}
          />
        }
        bulkActionBar={
          !isSeller && canDeleteProfile && selectedProfileIds.length ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--admin-line)] bg-white p-2 m-2 shadow-sm">
              <span className="text-sm font-semibold text-[var(--admin-ink)]">
                {selectedProfileIds.length} profile
                {selectedProfileIds.length > 1 ? "s" : ""} selected
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="rounded-md border border-[var(--admin-line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--admin-muted)] transition hover:border-[var(--admin-gold)] hover:text-[var(--admin-gold-dark)]"
                  onClick={() => setSelectedProfileIds([])}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-md border border-red-200 bg-white px-3 py-2 text-sm font-semibold text-red-600 shadow-sm transition hover:bg-red-50"
                  onClick={() => setBulkDeleteOpen(true)}
                >
                  <MdDeleteSweep aria-hidden="true" size={17} /> Delete Selected
                </button>
              </div>
            </div>
          ) : null
        }
        rowActions={(row) =>
          [
            canUpdateProfile && {
              label: "Edit",
              icon: <MdEdit aria-hidden="true" size={16} />,
              onClick: () => openEdit(row),
            },
            canUpdateProfile && {
              label: "Set Default",
              icon: <MdStarBorder aria-hidden="true" size={16} />,
              hidden: row.isDefault,
              onClick: () => handleSetDefault(row),
            },
            canDeleteProfile && {
              label: "Delete",
              icon: <MdDelete aria-hidden="true" size={16} />,
              danger: true,
              onClick: () => setDeleteTarget(row),
            },
          ].filter(Boolean)
        }
      />

      <DefaultModal
        isOpen={modal.open}
        onClose={closeModal}
        title={
          modal.mode === "create" ? (
            "Create Shipping Profile"
          ) : (
            <div className="flex min-w-0 flex-col">
              <span className="text-lg leading-6">Edit Profile</span>
              <span className="mt-1 inline-flex w-fit max-w-full break-all py-0.5 text-xs font-medium leading-5 text-gray-600">
                {modal.profile?.name || "Untitled Profile"}
              </span>
            </div>
          )
        }
        titleClassName="min-w-0 flex-1"
        onSubmit={profileFormik.handleSubmit}
        submitButtonText={
          modal.mode === "create" ? "Create Profile" : "Save Changes"
        }
        closeButtonText="Cancel"
        loading={saving}
      >
        <ProfileForm
          form={form}
          setForm={setForm}
          formik={profileFormik}
          isSeller={isSeller}
          sellerOptions={sellerOptions}
          organizationOptions={formOrganizationOptions}
          onSellerSearch={loadSellerOptions}
        />
      </DefaultModal>

      <DefaultModal
        isOpen={templateModal.open}
        onClose={closeTemplateModal}
        title={
          templateModal.mode === "create"
            ? "Create Admin Shipping Template"
            : `Edit Template - ${templateModal.template?.name}`
        }
        onSubmit={handleTemplateSave}
        submitDisabled={Object.keys(getShippingNumericErrors(form)).length > 0}
        submitButtonText={
          templateModal.mode === "create" ? "Create Template" : "Save Template"
        }
        closeButtonText="Cancel"
        loading={saving}
      >
        <ProfileForm
          form={form}
          setForm={setForm}
          isTemplate
          isSeller={isSeller}
        />
      </DefaultModal>

      <DefaultModal
        isOpen={cloneModal.open}
        onClose={closeCloneModal}
        title="Copy Admin Template"
        onSubmit={cloneFormik.handleSubmit}
        submitButtonText="Copy to Seller Profiles"
        closeButtonText="Cancel"
        loading={saving}
      >
        <div className="space-y-5 py-2">
          {/* Copy Information */}
          <FormSection
            title="Copy Information"
            description="Create a private seller profile from the selected admin template."
          >
            <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-4 py-3">
              <p className="text-xs leading-5 text-emerald-800">
                This creates a private seller profile. Editing pincodes,
                charges, ETA, or status after copying will not change the admin
                template.
              </p>
            </div>
          </FormSection>

          {/* Seller Assignment */}
          {!isSeller && (
            <FormSection
              title="Seller Assignment"
              description="Select the seller and organization that will receive the private copy."
            >
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Target Seller */}
                <div className="space-y-1.5">
                  <label className="admin-label">Target Seller</label>
                  <FilterSelect
                    options={sellerOptions}
                    error={
                      cloneFormik.touched.sellerId &&
                      cloneFormik.errors.sellerId
                    }
                    value={
                      sellerOptions.find(
                        (seller) =>
                          seller.value === cloneFormik.values.sellerId,
                      ) || null
                    }
                    onChange={(option) => {
                      cloneFormik.setFieldValue(
                        "sellerId",
                        option?.value || "",
                      );
                      cloneFormik.setFieldValue("organizationId", "");
                    }}
                    onBlur={() => cloneFormik.setFieldTouched("sellerId", true)}
                    isSearchable
                    placeholder="Select seller..."
                    isClearable
                  />

                  <p className="text-xs text-gray-400">
                    This is the seller who will receive the private copy.
                  </p>
                </div>

                {/* Organization */}
                <div className="space-y-1.5">
                  <label className="admin-label">Organization</label>

                  <FilterSelect
                    options={cloneOrganizationOptions}
                    value={
                      cloneOrganizationOptions.find(
                        (option) =>
                          option.value === cloneFormik.values.organizationId,
                      ) || null
                    }
                    onChange={(option) =>
                      cloneFormik.setFieldValue(
                        "organizationId",
                        option?.value || "",
                      )
                    }
                    isDisabled={!cloneFormik.values.sellerId}
                    placeholder="Seller-wide default"
                    isSearchable
                    isClearable
                  />

                  <p className="text-xs text-gray-400">
                    Select an organization or use the seller-wide default.
                  </p>
                </div>
              </div>
            </FormSection>
          )}

          {/* Profile Details */}
          <FormSection
            title="Profile Details"
            description="Customize the name and description for the seller profile copy."
          >
            <div className="space-y-4">
              {/* Template Name */}
              <FormInput
                label="Profile Name"
                name="name"
                value={cloneFormik.values.name}
                onChange={cloneFormik.handleChange}
                onBlur={cloneFormik.handleBlur}
                maxLength={100}
                showLengthCount={false}
                limitMessage="Profile name limited to 100 characters"
                error={cloneFormik.touched.name && cloneFormik.errors.name}
                placeholder="e.g. Standard Shipping - Delhi NCR"
              />

              <FormInput
                label="Description"
                name="description"
                type="textarea"
                value={cloneFormik.values.description}
                onChange={cloneFormik.handleChange}
                onBlur={cloneFormik.handleBlur}
                minLength={3}
                maxLength={500}
                showLengthCount
                limitMessage="Description is limited to 500 characters"
                rows={4}
                inputClassName="min-h-[100px] resize-y"
                error={
                  cloneFormik.touched.description &&
                  cloneFormik.errors.description
                }
                placeholder="Optional description"
              />
            </div>
          </FormSection>

          {/* Options */}
          <FormSection
            title="Options"
            description="Configure how the copied profile should be used."
          >
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 transition-colors hover:bg-gray-100">
              <div>
                <p className="text-sm font-semibold text-gray-800">
                  Set as Default
                </p>

                <p className="mt-0.5 text-xs text-gray-500">
                  Use this profile for products without a specific profile
                  assigned in this seller or organization.
                </p>
              </div>

              <input
                type="checkbox"
                className="h-4 w-4 accent-[var(--admin-blue)]"
                checked={Boolean(cloneFormik.values.isDefault)}
                onChange={(event) =>
                  cloneFormik.setFieldValue("isDefault", event.target.checked)
                }
              />
            </label>
          </FormSection>
        </div>
      </DefaultModal>
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Shipping Profile"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? Products using this profile will fall back to seller charge settings.`}
        confirmLabel="Delete"
        variant="danger"
        loading={saving}
      />

      <ConfirmModal
        open={bulkDeleteOpen}
        onClose={() => setBulkDeleteOpen(false)}
        onConfirm={handleBulkDelete}
        title="Delete Selected Shipping Profiles"
        message={`Are you sure you want to delete ${selectedProfileIds.length} selected shipping profile${selectedProfileIds.length > 1 ? "s" : ""}? Products using these profiles will fall back to seller charge settings.`}
        confirmLabel="Delete Selected"
        variant="danger"
        loading={saving}
      />
    </div>
  );
}
