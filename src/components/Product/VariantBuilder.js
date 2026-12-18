import React, {
  useState,
  useCallback,
  useRef,
  useEffect,
  useMemo,
} from "react";
import { uploadFileMulti } from "../../_helpers/globalFunctions";
import { validateImage } from "../../utils/imageValidation";
import { toast } from "sonner";
import {
  optionSubmissionSchema,
  bulkSalePriceSchema,
} from "../../_helpers/validationSchemas";
import useDropdownOptions from "../../hooks/useDropdownOptions";
import { MdDragIndicator, MdAdd } from "react-icons/md";
import { FaInfoCircle } from "react-icons/fa";
import FilterSelect from "../Atoms/FilterSelect/FilterSelect";
import FormInput from "../Atoms/FormInput/FormInput";
import { Circle, Copy, ChevronDown, Trash2 } from "lucide-react";
import { useFormik } from "formik";

const MAX_VARIANT_IMAGES = 5;
const MAX_PRODUCT_MONEY = 999999999.99;
const MAX_PRODUCT_STOCK = 1000000000;

const sanitizeDecimalInput = (value, { max = null, decimals = 2 } = {}) => {
  let next = String(value ?? "")
    .replace(/[^0-9.]/g, "")
    .replace(/(\..*)\./g, "$1");

  if (next.startsWith(".")) {
    next = `0${next}`;
  }

  const [whole = "", decimal = ""] = next.split(".");

  next =
    next.includes(".") && decimals > 0
      ? `${whole}.${decimal.slice(0, decimals)}`
      : whole;

  if (next === "") return "";

  if (max !== null && Number(next) > max) {
    return String(max);
  }

  return next;
};

const blockInvalidNumberKeys = (event) => {
  if (["e", "E", "+", "-", "_", "?", "*", " "].includes(event.key)) {
    event.preventDefault();
  }
};

const DISPLAY_TYPES = [
  { value: "button", label: "Button" },
  { value: "dropdown", label: "Dropdown" },
  { value: "color_swatch", label: "Color Swatch" },
  { value: "radio", label: "Radio" },
  { value: "thumbnail", label: "Thumbnail" },
];

const DEFAULT_VARIANT = {
  sku: "",
  title: "",
  description: "",
  shortDescription: "",
  price: "",
  mrp: "",
  salePrice: "",
  gstRate: 18,
  stock: 0,
  barcode: "",
  weight: "",
  status: "active",
  isDefault: false,
  attributes: {},
  images: [],
};

const slugifyVariantAxis = (value = "") =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const getAxisKey = (option = {}) =>
  String(option.slug || slugifyVariantAxis(option.name)).trim();

const getVariantAttributeValue = (variant = {}, option = {}) => {
  const attributes = variant.attributes || {};
  const canonicalKey = getAxisKey(option);
  const legacyKeys = [
    canonicalKey,
    String(option.name || "")
      .trim()
      .toLowerCase(),
    canonicalKey.replace(/-/g, "_"),
  ].filter(Boolean);

  const matchingKey = legacyKeys.find((key) => attributes[key] != null);
  return matchingKey ? attributes[matchingKey] : "";
};

const getCombinationKey = (variant = {}, optionAxes = []) =>
  optionAxes
    .map(
      (option) =>
        `${getAxisKey(option)}=${String(getVariantAttributeValue(variant, option)).trim().toLowerCase()}`,
    )
    .join("|");

const VariantBuilder = ({
  variants = [],
  options = [],
  platformOptions = [],
  platformValues = {},
  onChange,
  onOptionsChange,
  onOptionSearch,
  canSubmitOption = false,
  onSubmitOption,
  errors = {},
  onClearError,
  onUploadingChange,
  validationAttempted = false,
}) => {
  const productStatuses = useDropdownOptions("product-statuses");
  const [optionSearch, setOptionSearch] = useState("");
  const [showOptionDropdown, setShowOptionDropdown] = useState(false);
  const [activeOptionIdx, setActiveOptionIdx] = useState(null);
  const [expandedVariants, setExpandedVariants] = useState(new Set());
  const [uploadingVariants, setUploadingVariants] = useState(new Set());
  const [pendingDeleteVariant, setPendingDeleteVariant] = useState(null);
  const [bulkValues, setBulkValues] = useState({});
  const [showOptionSubmission, setShowOptionSubmission] = useState(false);
  const [submittingOption, setSubmittingOption] = useState(false);
  const [touchedVariants, setTouchedVariants] = useState({});
  const optionSearchRef = useRef(null);
  const dragOptionIdx = useRef(null);
  const dragVariantIdx = useRef(null);
  const dragImage = useRef(null);
  const [bulkFieldErrors, setBulkFieldErrors] = useState({});
  const [touchedDescriptionFields, setTouchedDescriptionFields] = useState({});
  const touchDescriptionField = (idx, field) => {
    setTouchedDescriptionFields((prev) => ({
      ...prev,
      [`${idx}.${field}`]: true,
    }));
  };

  const getDescriptionError = (idx, field, value) => {
    if (!touchedDescriptionFields[`${idx}.${field}`]) return "";

    const text = String(value || "").trim();

    // Optional field: empty hone par error nahi dikhega
    if (!text) return "";

    const maxLength = field === "shortDescription" ? 500 : 5000;

    if (text.length < 10 || text.length > maxLength) {
      return field === "shortDescription"
        ? "Variant short description must be between 10 and 500 characters."
        : "Variant description must be between 10 and 5000 characters.";
    }

    return "";
  };

  const optionFormik = useFormik({
    initialValues: { name: "", displayType: "button", values: "" },
    validationSchema: optionSubmissionSchema,
    validateOnChange: false,
    validateOnBlur: true,
    onSubmit: async (formValues, { resetForm }) => {
      const parsedValues = formValues.values
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
      setSubmittingOption(true);
      try {
        const option = await onSubmitOption({
          name: formValues.name.trim(),
          displayType: formValues.displayType,
          values: parsedValues,
        });
        addOptionFromPlatform(option);
        resetForm();
        setShowOptionSubmission(false);
      } catch (error) {
        toast.error(error?.message || "Could not submit Option Master");
      } finally {
        setSubmittingOption(false);
      }
    },
  });

  const touchVariantField = (idx, field) => {
    setTouchedVariants((prev) => ({
      ...prev,
      [idx]: {
        ...prev[idx],
        [field]: true,
      },
    }));
  };

  const getVariantFieldError = (idx, field) => {
    const isTouched = touchedVariants[idx]?.[field];
    const existingError = errors?.[idx]?.[field];

    // Parent validation may run while edit data is being initialized. Keep
    // its errors hidden until the user touches the field or submits the form.
    if (!isTouched && !validationAttempted) return "";

    const value = variants[idx]?.[field];

    if (value === "" || value === null || value === undefined) {
      if (field === "salePrice") return "";
      const labels = {
        price: "Price",
        mrp: "MRP",
        status: "Status",
      };

      return labels[field] ? `${labels[field]} is required` : "";
    }

    return existingError || "";
  };

  const bulkSalePriceValidator = useMemo(
    () => bulkSalePriceSchema(variants),
    [variants],
  );

  useEffect(() => {
    onUploadingChange?.(uploadingVariants.size > 0 || submittingOption);
  }, [uploadingVariants, submittingOption, onUploadingChange]);

  useEffect(() => {
    onOptionSearch?.(optionSearch);
  }, [optionSearch, onOptionSearch]);

  const step =
    options.length === 0
      ? 1
      : options.some((o) => !(o.values || []).length)
        ? 2
        : variants.length === 0
          ? 3
          : 4;

  const existingNames = options.map((o) => o.name.toLowerCase());
  const filteredPlatformOptions = platformOptions.filter(
    (po) =>
      !existingNames.includes((po.name || "").toLowerCase()) &&
      (!optionSearch ||
        (po.name || "").toLowerCase().includes(optionSearch.toLowerCase())),
  );

  const addOptionFromPlatform = (po) => {
    onOptionsChange([
      ...options,
      {
        name: po.name,
        slug: po.slug || slugifyVariantAxis(po.name),
        platformOptionId: po._id || po.id,
        displayType: po.displayType || "button",
        values: [],
        valueCodes: {},
        required: true,
        sortOrder: options.length,
      },
    ]);
    setOptionSearch("");
    setShowOptionDropdown(false);
  };
  const submitNewOption = () => {
    optionFormik.handleSubmit();
  };
  const removeOption = (idx) =>
    onOptionsChange(options.filter((_, i) => i !== idx));
  const updateOption = (idx, field, value) =>
    onOptionsChange(
      options.map((o, i) => (i !== idx ? o : { ...o, [field]: value })),
    );

  const addValueToOption = (optIdx, label, colorHex = "") => {
    const opt = options[optIdx];
    if (!label || (opt.values || []).includes(label)) return;
    const updatedValues = [...(opt.values || []), label];
    const updatedCodes = { ...(opt.valueCodes || {}) };
    if (colorHex) updatedCodes[label] = colorHex;
    onOptionsChange(
      options.map((o, i) =>
        i !== optIdx
          ? o
          : { ...o, values: updatedValues, valueCodes: updatedCodes },
      ),
    );
  };
  const removeValueFromOption = (optIdx, val) => {
    const opt = options[optIdx];
    const codes = { ...(opt.valueCodes || {}) };
    delete codes[val];
    onOptionsChange(
      options.map((o, i) =>
        i !== optIdx
          ? o
          : {
              ...o,
              values: (o.values || []).filter((v) => v !== val),
              valueCodes: codes,
            },
      ),
    );
  };

  const getPlatformValuesForOption = (optIdx) => {
    const opt = options[optIdx];
    if (!opt?.platformOptionId) return [];
    return platformValues[opt.platformOptionId] || [];
  };

  const handleOptionDragStart = (idx) => {
    dragOptionIdx.current = idx;
  };
  const handleOptionDragOver = (e, idx) => {
    e.preventDefault();
    if (dragOptionIdx.current === null || dragOptionIdx.current === idx) return;
    const next = [...options];
    const [d] = next.splice(dragOptionIdx.current, 1);
    next.splice(idx, 0, d);
    dragOptionIdx.current = idx;
    onOptionsChange(next.map((o, i) => ({ ...o, sortOrder: i })));
  };

  const generateCombinations = useCallback(() => {
    if (!options.length || options.some((o) => !(o.values || []).length))
      return;
    const cartesian = (axes) => {
      if (!axes.length) return [{}];
      const [head, ...tail] = axes;
      return head.values.flatMap((v) =>
        cartesian(tail).map((c) => ({ [getAxisKey(head)]: v, ...c })),
      );
    };
    const existingMap = new Map(
      variants.map((v) => [getCombinationKey(v, options), v]),
    );
    onChange(
      cartesian(options).map((attributes, idx) => {
        const key = getCombinationKey({ attributes }, options);
        const existing = existingMap.get(key);
        if (existing) return existing;
        return {
          ...DEFAULT_VARIANT,
          sku: "",
          title: Object.values(attributes).join(" / "),
          attributes,
          isDefault: idx === 0,
          sortOrder: idx,
        };
      }),
    );
  }, [options, variants, onChange]);

  const updateVariant = (idx, field, value) => {
    setExpandedVariants((previous) => {
      const next = new Set(previous);
      next.add(idx);
      return next;
    });

    if (field === "shortDescription") {
      const trimmedValue = String(value || "").trim();

      if (trimmedValue.length >= 10 && trimmedValue.length <= 500) {
        onClearError?.(idx, field);
      }
    } else if (field === "description") {
      const trimmedValue = String(value || "").trim();

      if (trimmedValue.length >= 10 && trimmedValue.length <= 5000) {
        onClearError?.(idx, field);
      }
    } else {
      onClearError?.(idx, field);
    }

    onChange(
      variants.map((v, i) => (i === idx ? { ...v, [field]: value } : v)),
    );
  };

  const updateVariantAttribute = (idx, option, value) => {
    const canonicalKey = getAxisKey(option);
    const legacyKeys = [
      String(option.name || "")
        .trim()
        .toLowerCase(),
      canonicalKey.replace(/-/g, "_"),
    ].filter((key) => key && key !== canonicalKey);
    const nextAttributes = { ...(variants[idx]?.attributes || {}) };
    legacyKeys.forEach((key) => delete nextAttributes[key]);
    if (value === "") delete nextAttributes[canonicalKey];
    else nextAttributes[canonicalKey] = value;
    updateVariant(idx, "attributes", nextAttributes);
  };

  const removeVariant = (idx) => {
    onChange(variants.filter((_, i) => i !== idx));
    setExpandedVariants((prev) => {
      const n = new Set(prev);
      n.delete(idx);
      return n;
    });
  };
  const duplicateVariant = (idx) => {
    const copy = {
      ...variants[idx],
      sku: "",
      isDefault: false,
    };
    delete copy._id;
    delete copy.id;
    delete copy.skuNormalized;
    const next = [...variants];
    next.splice(idx + 1, 0, copy);
    onChange(next);
  };
  const setDefaultVariant = (idx) =>
    onChange(variants.map((v, i) => ({ ...v, isDefault: i === idx })));
  const toggleExpand = (idx) =>
    setExpandedVariants((prev) => {
      const n = new Set(prev);
      if (n.has(idx)) n.delete(idx);
      else n.add(idx);
      return n;
    });

  const uploadVariantImages = async (idx, files) => {
    if (!files || !files.length) return;

    const current = variants[idx]?.images || [];
    const remaining = MAX_VARIANT_IMAGES - current.length;

    if (remaining <= 0) {
      toast.error(`Maximum ${MAX_VARIANT_IMAGES} images per variant`);
      return;
    }

    // Keep existing maximum-image behavior
    const filesArray = Array.from(files).slice(0, remaining);

    try {
      for (const file of filesArray) {
        const validationResult = await validateImage(file);

        if (!validationResult.valid) {
          toast.error(`${file.name}: ${validationResult.message}`);
          return;
        }
      }

      setUploadingVariants((prev) => new Set([...prev, idx]));

      const urls = await uploadFileMulti(filesArray, "PRODUCT");

      updateVariant(idx, "images", [...current, ...urls]);

      toast.success(
        `${urls.length} image${urls.length > 1 ? "s" : ""} uploaded`,
      );
    } catch (err) {
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploadingVariants((prev) => {
        const next = new Set(prev);
        next.delete(idx);
        return next;
      });
    }
  };

  const removeVariantImage = (vIdx, imgIdx) =>
    updateVariant(
      vIdx,
      "images",
      variants[vIdx].images.filter((_, i) => i !== imgIdx),
    );

  const handleImageDragStart = (event, vIdx, imgIdx) => {
    dragImage.current = { vIdx, imgIdx };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(imgIdx));
  };

  const handleImageDrop = (event, vIdx, targetIdx) => {
    event.preventDefault();
    const source = dragImage.current;
    dragImage.current = null;
    if (!source || source.vIdx !== vIdx || source.imgIdx === targetIdx) return;

    const images = [...(variants[vIdx]?.images || [])];
    const [image] = images.splice(source.imgIdx, 1);
    images.splice(targetIdx, 0, image);
    updateVariant(vIdx, "images", images);
  };

  const handleVariantDragStart = (idx) => {
    dragVariantIdx.current = idx;
  };
  const handleVariantDragOver = (e, idx) => {
    e.preventDefault();
    if (dragVariantIdx.current === null || dragVariantIdx.current === idx)
      return;
    const next = [...variants];
    const [d] = next.splice(dragVariantIdx.current, 1);
    next.splice(idx, 0, d);
    dragVariantIdx.current = idx;
    onChange(next.map((v, i) => ({ ...v, sortOrder: i })));
  };

  const applyToAll = (field, value) => {
    if (value === "" || value === undefined) return false;

    const numVal = Number(value);

    // Validate Price against existing MRP values
    if (field === "price") {
      const hasInvalidPrice = variants.some(
        (variant) =>
          variant.mrp !== "" &&
          variant.mrp !== null &&
          variant.mrp !== undefined &&
          numVal > Number(variant.mrp),
      );

      if (hasInvalidPrice) {
        setBulkFieldErrors((prev) => ({
          ...prev,
          price: "Price cannot be greater than MRP.",
        }));
        return false;
      }
    }

    // Validate MRP against existing Price values
    if (field === "mrp") {
      const hasInvalidMrp = variants.some(
        (variant) =>
          variant.price !== "" &&
          variant.price !== null &&
          variant.price !== undefined &&
          Number(variant.price) > numVal,
      );

      if (hasInvalidMrp) {
        setBulkFieldErrors((prev) => ({
          ...prev,
          mrp: "MRP must be greater than or equal to Price.",
        }));
        return false;
      }
    }

    // Special price validation
    if (field === "salePrice") {
      try {
        bulkSalePriceValidator.validateSync(numVal);
      } catch (err) {
        setBulkFieldErrors((prev) => ({
          ...prev,
          salePrice: err.message,
        }));
        return false;
      }
    }

    // Update all variants
    const updatedVariants = variants.map((variant, idx) => {
      // Clear the corresponding Formik error
      onClearError?.(idx, field);

      return {
        ...variant,
        [field]: numVal,
      };
    });

    onChange(updatedVariants);

    // Clear bulk validation error
    setBulkFieldErrors((prev) => ({
      ...prev,
      [field]: "",
    }));

    toast.success(`Applied to all ${variants.length} variants`);

    return true;
  };

  const totalCombinations =
    options.every((o) => (o.values || []).length > 0) && options.length
      ? options.reduce((acc, o) => acc * (o.values || []).length, 1)
      : 0;

  const STEPS = [
    { n: 1, label: "Add Options" },
    { n: 2, label: "Pick Values" },
    { n: 3, label: "Generate" },
    { n: 4, label: "Edit Prices" },
  ];

  return (
    <div className="space-y-6">
      {/* ── Step Guide ──────────────────────────────────────────────── */}
      <div className="flex items-center">
        {STEPS.map((s, i) => (
          <React.Fragment key={s.n}>
            <div className="flex flex-col items-center gap-1 flex-shrink-0">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors
                ${
                  step > s.n
                    ? "bg-emerald-500 text-white"
                    : step === s.n
                      ? "bg-[var(--admin-blue)] text-white ring-4 ring-[var(--admin-blue)]/20"
                      : "bg-gray-100 text-gray-400 border border-gray-200"
                }`}
              >
                {step > s.n ? "✓" : s.n}
              </div>
              <span
                className={`text-[10px] font-medium text-center whitespace-nowrap
                ${step > s.n ? "text-emerald-600" : step === s.n ? "text-[var(--admin-blue)]" : "text-gray-400"}`}
              >
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-1 mb-4 transition-colors ${step > s.n ? "bg-emerald-400" : "bg-gray-200"}`}
              />
            )}
          </React.Fragment>
        ))}
      </div>

      {/* ── Option Axes ──────────────────────────────────────────────── */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-gray-800">Variant Options</p>
          <p className="text-xs text-gray-400">Drag to reorder</p>
        </div>

        {options.length === 0 && (
          <div className="rounded-xl border-2 border-dashed border-gray-200 py-8 text-center">
            <p className="text-sm font-medium text-gray-500">
              No options added yet
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Search and add an option below (Color, Size, RAM…)
            </p>
          </div>
        )}

        {options.map((option, optIdx) => {
          const pValues = getPlatformValuesForOption(optIdx);
          const selectedValues = new Set(option.values || []);
          const isOpen = activeOptionIdx === optIdx;
          return (
            <div
              key={optIdx}
              draggable
              onDragStart={() => handleOptionDragStart(optIdx)}
              onDragOver={(e) => handleOptionDragOver(e, optIdx)}
              onDragEnd={() => {
                dragOptionIdx.current = null;
              }}
              className="rounded-xl border border-gray-200 bg-white overflow-hidden"
            >
              {/* Option header */}
              <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 bg-gray-50 px-3 py-2.5">
                <MdDragIndicator className="text-gray-300 text-lg flex-shrink-0 cursor-grab" />
                <span className="text-sm font-semibold text-gray-800 flex-1 min-w-0">
                  {option.name}
                </span>
                <div className="ml-auto flex h-8 shrink-0 items-center gap-1.5">
                  <div
                    className="min-w-[130px] shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FilterSelect
                      controlHeight={32}
                      options={DISPLAY_TYPES}
                      value={
                        DISPLAY_TYPES.find(
                          (dt) => dt.value === (option.displayType || "button"),
                        ) || null
                      }
                      onChange={(selected) =>
                        updateOption(
                          optIdx,
                          "displayType",
                          selected?.value || "button",
                        )
                      }
                      isSearchable={false}
                      isClearable={false}
                      className="!mb-0 text-xs"
                    />
                  </div>
                  <div className="flex h-8 shrink-0 items-stretch overflow-hidden rounded-md border border-gray-200 bg-white">
                    <label className="flex h-full cursor-pointer items-center gap-1.5 whitespace-nowrap px-2.5 text-xs text-gray-600 hover:bg-gray-50">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-[var(--admin-blue)]"
                        checked={Boolean(option.required)}
                        onChange={(e) =>
                          updateOption(optIdx, "required", e.target.checked)
                        }
                      />
                      Required
                    </label>
                    <button
                      type="button"
                      onClick={() => setActiveOptionIdx(isOpen ? null : optIdx)}
                      className="inline-flex h-full items-center whitespace-nowrap border-l border-gray-200 px-2.5 text-xs font-medium leading-none text-[var(--admin-blue)] hover:bg-blue-50"
                    >
                      {isOpen ? "Done" : "+ Values"}
                    </button>
                    <button
                      type="button"
                      onClick={() => removeOption(optIdx)}
                      className="inline-flex h-full items-center whitespace-nowrap border-l border-gray-200 px-2.5 text-xs font-medium leading-none text-red-500 hover:bg-red-50 hover:text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>

              {/* Selected values */}
              <div className="px-3 py-2.5 flex flex-wrap gap-1.5 min-h-[40px]">
                {(option.values || []).map((val) => {
                  const hex = option.valueCodes?.[val];
                  const pv = pValues.find((p) => p.name === val);
                  const displayHex = hex || pv?.colorHex || "";
                  return (
                    <span
                      key={val}
                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 bg-gray-100 border border-gray-200 text-gray-700 text-xs rounded-full"
                    >
                      {option.displayType === "color_swatch" && displayHex && (
                        <span
                          className="w-3 h-3 rounded-full border border-white/50 flex-shrink-0"
                          style={{ backgroundColor: displayHex }}
                        />
                      )}
                      {val}
                      <button
                        type="button"
                        onClick={() => removeValueFromOption(optIdx, val)}
                        className="ml-0.5 w-4 h-4 flex items-center justify-center rounded-full hover:bg-red-100 hover:text-red-500 text-gray-400 transition-colors"
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
                {!(option.values || []).length && (
                  <span className="text-xs text-gray-400 italic">
                    No values selected — click &quot;+ Values&quot;
                  </span>
                )}
              </div>

              {/* Value picker panel */}
              {isOpen && (
                <div className="border-t border-gray-100 px-3 py-3 bg-blue-50/50 space-y-3">
                  {pValues.length > 0 ? (
                    <>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">
                        Click values to toggle
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {pValues.map((pv) => {
                          const isSelected = selectedValues.has(pv.name);
                          return (
                            <button
                              key={pv.name}
                              type="button"
                              onClick={() => {
                                if (isSelected)
                                  removeValueFromOption(optIdx, pv.name);
                                else
                                  addValueToOption(
                                    optIdx,
                                    pv.name,
                                    pv.colorHex || "",
                                  );
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-full border font-medium transition-all
                                ${
                                  isSelected
                                    ? "bg-[var(--admin-blue)] text-white border-[var(--admin-blue)] shadow-sm"
                                    : "bg-white text-gray-600 border-gray-200 hover:border-[var(--admin-blue)] hover:text-[var(--admin-blue)]"
                                }`}
                            >
                              {option.displayType === "color_swatch" &&
                                pv.colorHex && (
                                  <span
                                    className="w-3 h-3 rounded-full border border-white/40 flex-shrink-0"
                                    style={{ backgroundColor: pv.colorHex }}
                                  />
                                )}
                              {pv.name}
                              {isSelected && (
                                <span className="text-[10px]">✓</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                      No values found for this option. Add values in Product
                      Option Values first.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Search & add option */}
        <div className="relative" ref={optionSearchRef}>
          <div className="flex items-center gap-2 rounded-lg border bg-[var(--admin-field)] px-3 py-2 transition-all focus-within:border-[var(--admin-gold)] focus-within:ring-[var(--admin-gold)]/15">
            <MdAdd className="text-gray-800 flex-shrink-0" size={18} />
            <input
              type="text"
              className="product-variant-search-input min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-gray-800 shadow-none placeholder:text-gray-500 focus:border-0 focus:outline-none focus:ring-0"
              maxLength={50}
              placeholder="Search option master (Color, Size, RAM…)"
              value={optionSearch}
              onChange={(e) => {
                setOptionSearch(e.target.value);
                setShowOptionDropdown(true);
              }}
              onFocus={() => setShowOptionDropdown(true)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (filteredPlatformOptions.length === 1)
                    addOptionFromPlatform(filteredPlatformOptions[0]);
                }
              }}
            />
          </div>
          {showOptionDropdown &&
            (filteredPlatformOptions.length > 0 || optionSearch.trim()) && (
              <div className="absolute z-30 w-full mt-1.5 bg-white border border-gray-200 rounded-xl shadow-xl max-h-52 overflow-y-auto">
                {filteredPlatformOptions.map((po) => (
                  <button
                    key={po._id || po.id}
                    type="button"
                    onClick={() => addOptionFromPlatform(po)}
                    className="w-full flex items-center justify-between px-4 py-2.5 text-sm text-left hover:bg-gray-50 border-b border-gray-100 last:border-0 transition-colors"
                  >
                    <span className="font-medium text-gray-800">{po.name}</span>
                    <span className="text-xs text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full capitalize">
                      {(po.displayType || "button").replace("_", " ")}
                    </span>
                  </button>
                ))}
                {optionSearch.trim() && !filteredPlatformOptions.length && (
                  <div className="px-4 py-3 text-center">
                    <p className="text-sm text-gray-400">
                      No matching option found
                    </p>
                    {canSubmitOption && (
                      <button
                        type="button"
                        className="mt-2 text-xs font-semibold text-[var(--admin-blue)] hover:underline"
                        onClick={() => {
                          optionFormik.setValues({
                            name: optionSearch.trim(),
                            displayType: "button",
                            values: "",
                          });
                          optionFormik.setTouched({}, false);
                          setShowOptionSubmission(true);
                          setShowOptionDropdown(false);
                        }}
                      >
                        + Submit “{optionSearch.trim()}” for approval
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          {showOptionDropdown && (
            <div
              className="fixed inset-0 z-20"
              onClick={() => setShowOptionDropdown(false)}
            />
          )}
        </div>

        {showOptionSubmission && (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4">
            <div>
              <p className="text-sm font-semibold text-gray-800">
                Submit new Option Master
              </p>
              <p className="text-xs text-gray-500">
                Only your seller account can use it while Admin approval is
                pending.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <FormInput
                  label="Option name"
                  required
                  name="name"
                  value={optionFormik.values.name}
                  maxLength={50}
                  onChange={optionFormik.handleChange}
                  onBlur={optionFormik.handleBlur}
                  error={
                    optionFormik.touched.name && optionFormik.errors.name
                      ? optionFormik.errors.name
                      : ""
                  }
                  placeholder="e.g. Sleeve Length"
                  showLengthCount={false}
                  className="!mb-0"
                />
              </div>
              <div>
                <FilterSelect
                  label="Display type"
                  name="displayType"
                  options={DISPLAY_TYPES}
                  value={
                    DISPLAY_TYPES.find(
                      (type) => type.value === optionFormik.values.displayType,
                    ) || null
                  }
                  onChange={(selected) =>
                    optionFormik.setFieldValue(
                      "displayType",
                      selected?.value || "button",
                    )
                  }
                  isSearchable={false}
                  isClearable={false}
                  className="!mb-0"
                />
              </div>
            </div>
            <div>
              <FormInput
                label="Initial values"
                required
                name="values"
                value={optionFormik.values.values}
                maxLength={1000}
                onChange={(event) => {
                  const sanitized = event.target.value
                    .slice(0, 1000)
                    .split(",")
                    .map((value) => value.slice(0, 80))
                    .join(",");
                  optionFormik.setFieldValue("values", sanitized);
                }}
                onBlur={optionFormik.handleBlur}
                error={
                  optionFormik.touched.values && optionFormik.errors.values
                    ? optionFormik.errors.values
                    : ""
                }
                placeholder="Short, Long, Three Quarter"
                helperText="Separate values with commas."
                showLengthCount={false}
                className="!mb-0"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowOptionSubmission(false)}
                className="rounded-md border bg-white px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingOption}
                onClick={submitNewOption}
                className="rounded-md bg-[var(--admin-blue)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                {submittingOption ? "Submitting…" : "Submit and use"}
              </button>
            </div>
          </div>
        )}

        {/* Generate CTA */}
        {totalCombinations > 0 && (
          <div
            className="rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{ background: "linear-gradient(135deg, #1e3a8a, #2f2882)" }}
          >
            <div>
              <p className="text-white text-sm font-bold">
                Generate {totalCombinations} Variant Combination
                {totalCombinations !== 1 ? "s" : ""}
              </p>
              <p className="text-white/60 text-xs mt-0.5">
                {options
                  .map((o) => `${o.name} (${(o.values || []).length})`)
                  .join(" × ")}
              </p>
            </div>
            <button
              type="button"
              onClick={generateCombinations}
              className="flex-shrink-0 px-5 py-2 bg-yellow-400 text-blue-900 text-sm font-bold rounded-lg hover:bg-yellow-300 transition-colors whitespace-nowrap"
            >
              Generate →
            </button>
          </div>
        )}
      </div>

      {/* ── Bulk Actions ──────────────────────────────────────────────── */}
      {variants.length > 0 && (
        <div className="w-full rounded-xl border border-gray-200 bg-white p-5">
          <div className="mb-5">
            <h3 className="text-base font-semibold text-gray-800">
              Apply to All Variants
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              Update the same value for all variants at once.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {[
              { field: "price", label: "Price (₹)", placeholder: "0" },
              { field: "mrp", label: "MRP (₹)", placeholder: "0" },
              {
                field: "salePrice",
                label: "Special Price (₹)",
                placeholder: "0",
              },
              // { field: "gstRate", label: "GST (%)", placeholder: "18" },
            ].map(({ field, label, placeholder }) => (
              <div key={field} className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">
                  {label}
                </label>

                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <FormInput
                      type="text"
                      inputMode="decimal"
                      placeholder={placeholder}
                      value={bulkValues[field] ?? ""}
                      maxLength={12}
                      showLengthCount={false}
                      className="!mb-0"
                      onChange={(e) => {
                        const nextValue = sanitizeDecimalInput(e.target.value, {
                          max: MAX_PRODUCT_MONEY,
                          decimals: 2,
                        });

                        setBulkValues((prev) => ({
                          ...prev,
                          [field]: nextValue,
                        }));

                        setBulkFieldErrors((prev) => ({
                          ...prev,
                          [field]: "",
                        }));
                      }}
                      onKeyDown={(e) => {
                        blockInvalidNumberKeys(e);

                        if (e.key === "Enter") {
                          const applied = applyToAll(field, bulkValues[field]);
                          if (applied) {
                            setBulkValues((prev) => ({
                              ...prev,
                              [field]: "",
                            }));
                          }
                        }
                      }}
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const applied = applyToAll(field, bulkValues[field]);
                      if (applied) {
                        setBulkValues((prev) => ({
                          ...prev,
                          [field]: "",
                        }));
                      }
                    }}
                    className="flex-shrink-0 rounded-md border border-[var(--admin-gold)] bg-[var(--admin-gold-soft)]/40 px-2.5 py-1 text-sm font-semibold text-[var(--admin-gold-dark)] transition-colors hover:bg-[var(--admin-gold)] hover:text-[var(--admin-navy)] focus:outline-none focus:ring-1 focus:ring-[var(--admin-gold)]"
                  >
                    Set
                  </button>
                </div>
                {bulkFieldErrors[field] && (
                  <p className="text-xs text-red-600" role="alert">
                    {bulkFieldErrors[field]}
                  </p>
                )}
              </div>
            ))}
          </div>

          <p className="mt-5 text-xs text-gray-500">
            Type a value and click <strong>Set</strong> or press{" "}
            <strong>Enter</strong> to apply it to all variants.
          </p>
        </div>
      )}

      {/* ── Variant Cards ──────────────────────────────────────────────── */}
      {variants.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-800">
              {variants.length} Variant{variants.length !== 1 ? "s" : ""}
            </p>
            <p className="text-xs text-gray-400">
              Drag to reorder · click row to expand
            </p>
          </div>

          {variants.map((variant, idx) => {
            const imageCount = (variant.images || []).length;
            const hasImages = imageCount > 0;
            const variantErrors =
              errors && typeof errors === "object" ? errors[idx] || {} : {};
            const statusError =
              variantErrors.status || getVariantFieldError(idx, "status");
            const hasVariantErrors = Object.keys(variantErrors).length > 0;
            const isExpanded = expandedVariants.has(idx) || hasVariantErrors;
            const isUploading = uploadingVariants.has(idx);
            const variantLabel =
              variant.attributes && Object.keys(variant.attributes).length
                ? Object.values(variant.attributes).join(" / ")
                : variant.title || `Variant ${idx + 1}`;

            return (
              <div
                key={idx}
                draggable
                onDragStart={() => handleVariantDragStart(idx)}
                onDragOver={(e) => handleVariantDragOver(e, idx)}
                onDragEnd={() => {
                  dragVariantIdx.current = null;
                }}
                className={`overflow-hidden rounded-xl border transition-colors
                  ${variant.isDefault ? "border-[var(--admin-gold)] bg-[var(--admin-gold-soft)]/15" : "border-[var(--admin-field-line)] bg-white hover:border-[var(--admin-line-strong)]"}`}
              >
                {/* Collapsed row */}
                <div
                  className="flex min-w-0 items-center gap-2.5 px-3 py-3 cursor-pointer select-none"
                  onClick={() => toggleExpand(idx)}
                >
                  {/* Drag handle */}
                  <span
                    title="Drag to reorder"
                    className="flex h-7 w-5 flex-shrink-0 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-600"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <MdDragIndicator className="text-lg cursor-grab" />
                  </span>

                  {/* Default indicator */}
                  <button
                    type="button"
                    title={
                      variant.isDefault ? "Default variant" : "Set as default"
                    }
                    aria-label={
                      variant.isDefault
                        ? "Default variant"
                        : `Set variant ${idx + 1} as default`
                    }
                    aria-pressed={Boolean(variant.isDefault)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDefaultVariant(idx);
                    }}
                    className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--admin-gold)]/30 ${
                      variant.isDefault
                        ? "border-[var(--admin-gold)] bg-[var(--admin-gold)] text-white"
                        : "border-gray-300 bg-white text-transparent hover:border-[var(--admin-gold)]"
                    }`}
                  >
                    <Circle className="h-2.5 w-2.5 fill-current stroke-current" />
                  </button>

                  {/* Variant label */}
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-sm font-semibold text-gray-800">
                        {variantLabel}
                      </p>

                      {variant.isDefault && (
                        <span className="flex-shrink-0 rounded-full border border-[var(--admin-gold)]/30 bg-[var(--admin-gold-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--admin-gold-dark)]">
                          Default
                        </span>
                      )}
                    </div>

                    {variant.sku && (
                      <p className="mt-0.5 truncate text-[11px] text-gray-500">
                        SKU: {variant.sku}
                      </p>
                    )}
                  </div>

                  {/* Quick stats */}
                  <div className="hidden flex-shrink-0 items-center gap-3 sm:flex lg:gap-5">
                    <div className="min-w-[48px] text-center">
                      <p className="text-[10px] uppercase tracking-wide text-gray-400">
                        Price
                      </p>
                      <p className="text-xs font-semibold text-gray-700">
                        ₹{variant.price ?? "—"}
                      </p>
                    </div>

                    <div className="min-w-[38px] text-center">
                      <p className="text-[10px] uppercase tracking-wide text-gray-400">
                        Stock
                      </p>
                      <p className="text-xs font-semibold text-gray-700">
                        {variant.stock ?? "—"}
                      </p>
                    </div>

                    <div className="min-w-[48px] text-center">
                      <p className="text-[10px] uppercase tracking-wide text-gray-400">
                        Status
                      </p>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          variant.status === "active"
                            ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200"
                            : "bg-gray-100 text-gray-600 ring-1 ring-inset ring-gray-200"
                        }`}
                      >
                        {variant.status || "Not set"}
                      </span>
                    </div>

                    <div className="min-w-[45px] text-center">
                      <p className="text-[10px] uppercase tracking-wide text-gray-400">
                        Images
                      </p>
                      <p
                        className={`text-xs font-semibold ${
                          hasImages
                            ? "text-[var(--admin-blue)]"
                            : "text-amber-600"
                        }`}
                      >
                        {hasImages
                          ? `${imageCount}/${MAX_VARIANT_IMAGES}`
                          : "None"}
                      </p>
                    </div>
                  </div>

                  {/* Actions */}
                  <div
                    className="ml-1 flex flex-shrink-0 items-center gap-1 border-l border-gray-200 pl-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      title="Duplicate variant"
                      aria-label={`Duplicate variant ${idx + 1}`}
                      onClick={() => duplicateVariant(idx)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-transparent text-gray-500 transition-colors hover:bg-blue-50 hover:text-[var(--admin-blue)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-blue)]/20"
                    >
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>

                    <button
                      type="button"
                      title="Remove variant"
                      aria-label={`Remove variant ${idx + 1}`}
                      onClick={() =>
                        setPendingDeleteVariant({
                          index: idx,
                          label: variantLabel,
                          sku: variant.sku,
                        })
                      }
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-transparent bg-white text-gray-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} />
                    </button>

                    <button
                      type="button"
                      title={isExpanded ? "Collapse variant" : "Expand variant"}
                      aria-label={
                        isExpanded
                          ? "Collapse variant details"
                          : "Expand variant details"
                      }
                      aria-expanded={isExpanded}
                      onClick={() => toggleExpand(idx)}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--admin-blue)]/20 ${
                        isExpanded
                          ? "border-[var(--admin-blue)]/20 bg-blue-50 text-[var(--admin-blue)]"
                          : "border-gray-200 bg-white text-gray-500 hover:border-gray-300 hover:bg-gray-50 hover:text-gray-800"
                      }`}
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-200 ${
                          isExpanded ? "rotate-180" : ""
                        }`}
                        strokeWidth={2}
                      />
                    </button>
                  </div>
                </div>

                {/* Expanded panel */}
                {isExpanded && (
                  <div className="border-t border-gray-100 bg-gray-50 px-4 py-4 space-y-5">
                    {options.length > 0 && (
                      <div className="space-y-2">
                        <div>
                          <p className="text-xs font-semibold text-gray-700">
                            Variant combination
                          </p>
                          <p className="text-[10px] text-gray-400">
                            Choose the option values that uniquely identify this
                            SKU.
                          </p>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                          {options.map((option) => {
                            const axisKey = getAxisKey(option);
                            const selectedValue = getVariantAttributeValue(
                              variant,
                              option,
                            );
                            const attributeError =
                              variantErrors.attributes?.[axisKey];
                            return (
                              <div
                                className="space-y-1"
                                key={axisKey}
                                data-error-field={
                                  attributeError ? "variants" : undefined
                                }
                              >
                                <FilterSelect
                                  label={option.name}
                                  required={option.required}
                                  inputId={`variant-${idx}-attribute-${axisKey}`}
                                  options={(option.values || []).map(
                                    (value) => ({
                                      value: String(value),
                                      label: String(value),
                                    }),
                                  )}
                                  value={
                                    (option.values || []).some(
                                      (value) =>
                                        String(value) === String(selectedValue),
                                    )
                                      ? {
                                          value: String(selectedValue),
                                          label: String(selectedValue),
                                        }
                                      : null
                                  }
                                  onChange={(selected) =>
                                    updateVariantAttribute(
                                      idx,
                                      option,
                                      selected?.value || "",
                                    )
                                  }
                                  error={attributeError || ""}
                                  placeholder={
                                    option.required
                                      ? "Select value"
                                      : "Not applicable"
                                  }
                                  isClearable={true}
                                />
                              </div>
                            );
                          })}
                        </div>
                        {variantErrors.attributes?._combination && (
                          <p
                            className="text-[10px] text-red-600"
                            role="alert"
                            data-variant-error-index={idx}
                            tabIndex={-1}
                          >
                            {variantErrors.attributes._combination}
                          </p>
                        )}
                      </div>
                    )}
                    {/* Core fields grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {/* <div>
                        <FormInput
                          label="SKU"
                          name={`variants.${idx}.sku`}
                          data-error-field={
                            variantErrors.sku ? "variants" : undefined
                          }
                          error={variantErrors.sku}
                          value={variant.sku || ""}
                          readOnly
                          disabled
                          placeholder="Assigned when saved"
                          title="The server assigns a unique SKU when this product is saved"
                          maxLength={64}
                          showLengthCount={false}
                          className="!mb-0"
                        />
                      </div> */}
                      <div>
                        <FormInput
                          label="Price (₹)"
                          name={`variants.${idx}.price`}
                          required
                          data-error-field={
                            variantErrors.price ? "variants" : undefined
                          }
                          error={getVariantFieldError(idx, "price")}
                          onFocus={() => touchVariantField(idx, "price")}
                          type="text"
                          inputMode="decimal"
                          value={variant.price ?? ""}
                          onKeyDown={blockInvalidNumberKeys}
                          onChange={(e) => {
                            const nextValue = sanitizeDecimalInput(
                              e.target.value,
                              {
                                max: MAX_PRODUCT_MONEY,
                                decimals: 2,
                              },
                            );

                            updateVariant(
                              idx,
                              "price",
                              nextValue === "" ? "" : Number(nextValue),
                            );
                          }}
                          placeholder=""
                          maxLength={12}
                          showLengthCount={false}
                          className="!mb-0"
                        />
                      </div>
                      <div>
                        <FormInput
                          label="MRP (₹)"
                          required
                          name={`variants.${idx}.mrp`}
                          data-error-field={
                            variantErrors.mrp ? "variants" : undefined
                          }
                          error={getVariantFieldError(idx, "mrp")}
                          onFocus={() => touchVariantField(idx, "mrp")}
                          type="text"
                          inputMode="decimal"
                          value={variant.mrp ?? ""}
                          onKeyDown={blockInvalidNumberKeys}
                          onChange={(e) => {
                            const nextValue = sanitizeDecimalInput(
                              e.target.value,
                              {
                                max: MAX_PRODUCT_MONEY,
                                decimals: 2,
                              },
                            );

                            updateVariant(
                              idx,
                              "mrp",
                              nextValue === "" ? "" : Number(nextValue),
                            );
                          }}
                          placeholder=""
                          maxLength={12}
                          showLengthCount={false}
                          className="!mb-0"
                        />
                      </div>
                      <div>
                        <FormInput
                          label="Special Price (₹)"
                          name={`variants.${idx}.salePrice`}
                          data-error-field={
                            variantErrors.salePrice ? "variants" : undefined
                          }
                          error={getVariantFieldError(idx, "salePrice")}
                          onFocus={() => touchVariantField(idx, "salePrice")}
                          type="text"
                          inputMode="decimal"
                          value={variant.salePrice ?? ""}
                          onKeyDown={blockInvalidNumberKeys}
                          onChange={(e) => {
                            const nextValue = sanitizeDecimalInput(
                              e.target.value,
                              {
                                max: MAX_PRODUCT_MONEY,
                                decimals: 2,
                              },
                            );

                            updateVariant(
                              idx,
                              "salePrice",
                              nextValue === "" ? "" : Number(nextValue),
                            );
                          }}
                          placeholder=""
                          maxLength={12}
                          showLengthCount={false}
                          className="!mb-0"
                        />
                      </div>
                      <div>
                        <FormInput
                          label="GST Rate (%)"
                          required
                          name={`variants.${idx}.gstRate`}
                          data-error-field={
                            variantErrors.gstRate ? "variants" : undefined
                          }
                          error={variantErrors.gstRate}
                          type="text"
                          inputMode="decimal"
                          value={variant.gstRate ?? ""}
                          maxLength={6}
                          onKeyDown={blockInvalidNumberKeys}
                          onChange={(e) => {
                            const nextValue = sanitizeDecimalInput(
                              e.target.value,
                              { max: 100, decimals: 2 },
                            );
                            updateVariant(
                              idx,
                              "gstRate",
                              nextValue === "" ? "" : Number(nextValue),
                            );
                          }}
                          placeholder="18"
                          showLengthCount={false}
                          className="!mb-0"
                        />
                      </div>
                      <div>
                        <FormInput
                          label="Stock"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          min={0}
                          max={MAX_PRODUCT_STOCK}
                          maxLength={10}
                          error={
                            variantErrors.stock || variantErrors.reservedStock
                          }
                          helperText="Managed this in Inventory as well."
                          value={variant.stock ?? ""}
                          showLengthCount={false}
                          className="!mb-0"
                          onChange={(e) => {
                            const digitsOnly = e.target.value
                              .replace(/\D/g, "")
                              .slice(0, 10);

                            updateVariant(
                              idx,
                              "stock",
                              digitsOnly === ""
                                ? ""
                                : Math.min(
                                    Number(digitsOnly),
                                    MAX_PRODUCT_STOCK,
                                  ),
                            );
                          }}
                        />
                      </div>

                      <div
                        data-error-field={statusError ? "variants" : undefined}
                      >
                        <FilterSelect
                          label="Status"
                          required
                          options={productStatuses.options.filter((o) =>
                            ["active", "inactive"].includes(o.value),
                          )}
                          value={
                            productStatuses.options.find(
                              (o) => o.value === variant.status,
                            ) || null
                          }
                          onChange={(selected) =>
                            updateVariant(idx, "status", selected?.value ?? "")
                          }
                          onBlur={() => touchVariantField(idx, "status")}
                          isClearable={true}
                          isSearchable={false}
                          placeholder="Select status"
                          error={statusError}
                          className="!mb-0"
                        />
                      </div>

                      <div>
                        <FormInput
                          label="Variant Title Detail"
                          value={variant.title || ""}
                          minLength={3}
                          maxLength={100}
                          limitMessage="Varient title should not exceed more than 100 character"
                          error={variantErrors.title}
                          showLengthCount={false}
                          onChange={(e) => {
                            updateVariant(
                              idx,
                              "title",
                              e.target.value.slice(0, 100),
                            );
                          }}
                          placeholder="e.g. 20 L / Coral (added after product title)"
                          className="!mb-0"
                        />
                      </div>
                      <div>
                        <FormInput
                          label="Sort Order"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          maxLength={3}
                          limitMessage="Sort order should not exceed more than 3 digit"
                          error={variantErrors.sortOrder}
                          value={variant.sortOrder ?? ""}
                          showLengthCount={false}
                          className="!mb-0"
                          onChange={(e) => {
                            const digitsOnly = e.target.value.replace(
                              /\D/g,
                              "",
                            );
                            updateVariant(
                              idx,
                              "sortOrder",
                              digitsOnly === "" ? "" : Number(digitsOnly),
                            );
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid gap-3 lg:grid-cols-2">
                      <FormInput
                        type="textarea"
                        label="Additional Short Description"
                        limitMessage="Short description should not exceed more than 500 character"
                        value={variant.shortDescription || ""}
                        name={`variants.${idx}.shortDescription`}
                        data-error-field={`variants.${idx}.shortDescription`}
                        data-variant-index={idx}
                        minLength={10}
                        maxLength={500}
                        rows={3}
                        error={getDescriptionError(
                          idx,
                          "shortDescription",
                          variant.shortDescription,
                        )}
                        showLengthCount={true}
                        className="!mb-0"
                        onChange={(e) => {
                          touchDescriptionField(idx, "shortDescription");
                          updateVariant(
                            idx,
                            "shortDescription",
                            e.target.value,
                          );
                        }}
                        placeholder="Optional variant detail. Added to the product short description (10–500 chars)."
                      />

                      <FormInput
                        type="textarea"
                        label="Additional Full Description"
                        name={`variants.${idx}.description`}
                        data-error-field={`variants.${idx}.description`}
                        data-variant-index={idx}
                        limitMessage="Full description should not exceed more than 5000 character"
                        value={variant.description || ""}
                        minLength={10}
                        maxLength={5000}
                        rows={3}
                        error={getDescriptionError(
                          idx,
                          "description",
                          variant.description,
                        )}
                        showLengthCount={true}
                        className="!mb-0"
                        onChange={(e) => {
                          touchDescriptionField(idx, "description");
                          updateVariant(idx, "description", e.target.value);
                        }}
                        placeholder="Optional variant detail. Added after the main product description (10–5000 chars)."
                      />
                    </div>

                    {/* Images section */}
                    <div
                      name={`variants.${idx}.images`}
                      data-error-field={`variants.${idx}.images`}
                      data-variant-index={idx}
                      className="space-y-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-xs font-semibold text-gray-700">
                            Variant Images{" "}
                            <span className="text-red-400">*</span>
                          </p>

                          <span className="text-[10px] text-gray-400 bg-gray-200 px-1.5 py-0.5 rounded-full">
                            {imageCount}/{MAX_VARIANT_IMAGES}
                          </span>
                        </div>

                        {/* Image upload instructions */}
                        <p className="text-[10px] text-gray-500 mt-1">
                          Upload JPG, JPEG, PNG or WEBP images · Max 5 MB per
                          image
                        </p>
                      </div>

                      {hasImages && (
                        <div className="flex items-center gap-1.5 rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
                          <FaInfoCircle
                            className="text-blue-400 flex-shrink-0"
                            size={11}
                          />

                          <p className="text-xs text-blue-700">
                            These images replace the product gallery for{" "}
                            <strong>{variantLabel}</strong>.
                          </p>
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        {(variant.images || []).map((img, imgIdx) => (
                          <div
                            key={imgIdx}
                            draggable
                            onDragStart={(event) => handleImageDragStart(event, idx, imgIdx)}
                            onDragOver={(event) => event.preventDefault()}
                            onDrop={(event) => handleImageDrop(event, idx, imgIdx)}
                            onDragEnd={() => { dragImage.current = null; }}
                            className="relative w-16 h-16 rounded-lg border border-gray-200 overflow-hidden group flex-shrink-0 bg-gray-100 cursor-grab active:cursor-grabbing"
                            title="Drag to reorder images"
                          >
                            <img
                              src={img}
                              alt=""
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.target.src =
                                  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZD0iTTIxIDNIM0MyIDMgMSA0IDEgNXYxNGMwIDEgMSAyIDIgMmgxOGMxIDAgMi0xIDItMlY1YzAtMS0xLTItMi0yem0tMSAxNUg0di0ybDMtMyAzLjUgMy41IDQuNS01LjUgNSA3LjV6bTAtOS42YzAgLjgtLjcgMS41LTEuNSAxLjVTNS40IDkuMiA1LjQgOC40IDYuMSA2LjkgNi45IDYuOXMxLjUuNyAxLjUgMS41eiIvPjwvc3ZnPg==";
                              }}
                            />

                            {imgIdx === 0 && (
                              <div className="absolute bottom-0.5 left-0.5 bg-black/60 text-white text-[8px] font-bold px-1 rounded">
                                Cover
                              </div>
                            )}

                            <span className="absolute top-0.5 left-0.5 rounded bg-black/55 p-0.5 text-white opacity-0 group-hover:opacity-100" aria-hidden="true">
                              <MdDragIndicator size={12} />
                            </span>

                            <button
                              type="button"
                              onClick={() => removeVariantImage(idx, imgIdx)}
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] leading-none flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                              aria-label={`Remove variant image ${imgIdx + 1}`}
                            >
                              ✕
                            </button>
                          </div>
                        ))}

                        {imageCount < MAX_VARIANT_IMAGES && (
                          <label
                            className={`w-16 h-16 rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-0.5 flex-shrink-0 transition-colors ${
                              isUploading
                                ? "border-[var(--admin-blue)] bg-blue-50 cursor-wait"
                                : "border-gray-200 hover:border-[var(--admin-blue)] text-gray-300 hover:text-[var(--admin-blue)] cursor-pointer"
                            }`}
                          >
                            {isUploading ? (
                              <>
                                <div className="w-4 h-4 border-2 border-blue-200 border-t-[var(--admin-blue)] rounded-full animate-spin" />

                                <span className="text-[8px] font-medium text-[var(--admin-blue)]">
                                  Checking...
                                </span>
                              </>
                            ) : (
                              <>
                                <MdAdd size={20} />

                                <span className="text-[9px]">Upload</span>
                              </>
                            )}

                            {!isUploading && (
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                multiple
                                className="hidden"
                                onChange={(event) => {
                                  uploadVariantImages(idx, event.target.files);

                                  event.target.value = "";
                                }}
                              />
                            )}
                          </label>
                        )}
                      </div>

                      {variantErrors.images && (
                        <p className="text-[10px] text-red-600" role="alert">
                          {variantErrors.images}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add manually */}
      <button
        type="button"
        disabled={
          !options.length ||
          options.some((option) => !(option.values || []).length)
        }
        onClick={() =>
          onChange([
            ...variants,
            {
              ...DEFAULT_VARIANT,
              sku: "",
              isDefault: variants.length === 0,
              sortOrder: variants.length,
            },
          ])
        }
        className="w-full py-3 border-2 border-dashed border-black/25 rounded-xl text-sm text-gray-800 transition-colors font-medium disabled:cursor-not-allowed disabled:opacity-45"
      >
        + Add Variant Manually
      </button>
      {(!options.length ||
        options.some((option) => !(option.values || []).length)) && (
        <p className="-mt-4 text-center text-[11px] text-amber-700">
          Add at least one variant option and select its values before adding a
          manual variant.
        </p>
      )}

      {pendingDeleteVariant && (
        <div
          className="fixed inset-0 z-[11000] flex items-center justify-center bg-[#000000]/20 px-4 backdrop-blur-[1px]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setPendingDeleteVariant(null);
            }
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-variant-confirm-title"
            className="relative w-full max-w-[450px] rounded-lg bg-white p-6 shadow-[0_12px_30px_rgba(17,24,39,0.12)]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPendingDeleteVariant(null)}
              aria-label="Close"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-[#1B1D60]/25 bg-white text-[20px] font-medium leading-none text-[#1B1D60] transition-colors hover:bg-[#f5f7ff]"
            >
              ×
            </button>

            <div className="pr-10">
              <h2
                id="delete-variant-confirm-title"
                className="text-[19px] font-bold leading-[1.2] text-[#1B1D60]"
              >
                Delete Variant
              </h2>

              <p className="mt-3 text-[15px] leading-[1.5] text-[#1B1D60]">
                Are you sure you want to delete {pendingDeleteVariant.label}?
              </p>

              {pendingDeleteVariant.sku && (
                <p className="mt-1 text-sm text-gray-500">
                  SKU: {pendingDeleteVariant.sku}
                </p>
              )}

              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setPendingDeleteVariant(null)}
                  className="h-[40px] min-w-[96px] rounded-lg border border-[#1B1D60] bg-white px-4 text-[15px] font-semibold text-[#1B1D60] transition-colors hover:bg-[#f4f6ff]"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => {
                    removeVariant(pendingDeleteVariant.index);
                    setPendingDeleteVariant(null);
                  }}
                  className="h-[40px] min-w-[96px] rounded-lg border border-[#D93C3C] bg-[#D93C3C] px-4 text-[15px] font-semibold text-white transition-colors hover:bg-[#c52f2f]"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VariantBuilder;
