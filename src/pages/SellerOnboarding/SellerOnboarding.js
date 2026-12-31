import { waitForDocument } from "./utils/waitForDocument";
import { prepareDocumentImage } from "./utils/prepareDocumentImage";
import { validateIdentityDocument } from "./utils/validateIdentityDocument";
import {
  routeOnboardingError,
  onboardingErrorField,
} from "./utils/onboardingErrorRouting";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { createPortal } from "react-dom";
import {
  CheckCircle2,
  ChevronDown,
  FileText,
  UploadCloud,
  X,
} from "lucide-react";
import { LuView } from "react-icons/lu";
import { FaCalendarAlt } from "react-icons/fa";
import { BiSolidEdit } from "react-icons/bi";
import { LuClipboardList } from "react-icons/lu";
import Image from "../../assets/cheque.png";
import {
  fetchAuthStatus,
  precheckSellerAadhaar,
  precheckSellerPan,
  sendSellerAadhaarOtp,
  submitSellerKyc,
  updateSellerOnboardingProfile,
  verifySellerAadhaarOtp,
  verifySellerPan,
  submitSellerBankForManualReview,
  fetchSellerBankVerification,
} from "../../Redux/seller-slice";
import { getSellerStatusRoute } from "../../components/Seller/sellerVerificationStatus";
import { useKYC } from "../../context/KycContext";
import { apiRequest } from "../../_helpers/apiConfig";
import { ENDPOINTS } from "../../_helpers/endpoints";
import useDropdownOptions, {
  withSelectedOption,
} from "../../hooks/useDropdownOptions";
import { AUTH_ROUTES } from "../auth/authRoutes";

const getResponseData = (response = {}) =>
  response?.data?.data || response?.data || response || {};

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
const GST_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][A-Z0-9]{3}$/;
const GST_EXAMPLE = "27ABCDE1234F1Z2";
const AADHAAR_REGEX = /^(?!([0-9])\1{11}$)[0-9]{12}$/;
// Temporarily paused alongside ENABLE_SELLER_AADHAAR_OTP_FLOW in the backend.
const AADHAAR_OTP_UI_ENABLED = false;
const maskIdentityForReview = (value = "") => {
  const normalized = String(value || "").trim();
  return normalized ? `********${normalized.slice(-4)}` : "-";
};
const BANK_HOLDER_NAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9 .,&'()/-]{1,179}$/;
const BANK_ACCOUNT_REGEX = /^[0-9]{9,18}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const canCheckBankDestination = ({
  accountHolderName,
  accountNumber,
  ifscCode,
}) =>
  Boolean(accountHolderName?.trim()) &&
  BANK_ACCOUNT_REGEX.test(accountNumber?.trim() || "") &&
  !/^0+$/.test(accountNumber?.trim() || "") &&
  IFSC_REGEX.test(ifscCode?.trim().toUpperCase() || "");
const PERSON_NAME_REGEX = /^[A-Za-z][A-Za-z .'-]{1,119}$/;
const BANK_NAME_REGEX = /^[A-Za-z][A-Za-z .&'-]{1,119}$/;
const BRANCH_NAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9 .,&'/-]{1,119}$/;
const BUSINESS_NAME_REGEX = /^[A-Za-z][A-Za-z ]{1,179}$/;
const UDYOG_AADHAAR_REGEX = /^UDYAM-[A-Z0-9-]{1,14}$/;
const POSTAL_CODE_REGEX = /^[1-9][0-9]{5}$/;
const ADDRESS_LINE_REGEX = /^(?=.*\p{L})[\p{L}\p{N}][\p{L}\p{N} ,.'#()/\-]*$/u;
const ADDRESS_LINE_2_REGEX = /^(?=.*\p{L})[\p{L}\p{N} ,.'#()/\-]+$/u;
const ADDRESS_LINE_MAX_LENGTH = 120;
const URL_MAX_LENGTH = 2048;
const DESCRIPTION_MIN_LENGTH = 20;
const DESCRIPTION_MAX_LENGTH = 2000;
const CITY_MIN_LENGTH = 2;
const CITY_MAX_LENGTH = 100;
const PERSON_NAME_MAX_LENGTH = 30;
const FULL_NAME_MAX_LENGTH = 120;
const BUSINESS_NAME_MAX_LENGTH = 30;
const BANK_NAME_MIN_LENGTH = 2;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_EMAIL_TLDS = new Set([
  "com",
  "in",
  "org",
  "net",
  "edu",
  "gov",
  "co",
  "io",
  "ai",
  "biz",
  "info",
]);
const isValidEmailAddress = (value) => {
  const email = String(value || "")
    .trim()
    .toLowerCase();
  if (!EMAIL_REGEX.test(email) || email.length > 254) return false;

  const [localPart = "", domain = ""] = email.split("@");
  const topLevelDomain = domain.split(".").pop();
  return (
    localPart.length <= 64 &&
    !localPart.startsWith(".") &&
    !localPart.endsWith(".") &&
    !localPart.includes("..") &&
    !domain.includes("..") &&
    VALID_EMAIL_TLDS.has(topLevelDomain)
  );
};
const URL_REGEX = /^https?:\/\/.+/i;
const KYC_DOCUMENT_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const KYC_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const MIN_SELLER_AGE = 18;

const ERROR_CLASS = "mt-1 text-xs text-red-600";
const BUSINESS_FIELD_ERROR_CLASS =
  "mt-[6px] mb-0 block text-xs leading-4 text-red-600";
const STEP_ONE_INPUT_CLASS =
  "admin-input h-[46px] text-[14px] font-medium text-[#111827] placeholder:font-normal placeholder:text-[#9a96a6]";
const DATE_FIELD_CLASS =
  "admin-input h-[46px] text-[14px] font-medium text-[#111827] placeholder:font-normal placeholder:text-[#9a96a6]";
const ONBOARDING_FIELD_LABEL_CLASS =
  "mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]";
const STEP_ONE_REQUIRED = <span className="text-[var(--admin-danger)]">*</span>;
const SECONDARY_BUTTON_CLASS =
  "admin-btn-secondary min-w-0 flex-[0.7] text-[14px] sm:w-auto sm:flex-none sm:min-w-[220px]";
const PRIMARY_BUTTON_CLASS = "admin-btn-primary min-w-0 flex-[1.3] text-[14px]";
const ONBOARDING_CARD_CLASS = "admin-card w-full px-5 py-4 sm:px-8 md:px-10";
const REVIEW_INPUT_CLASS =
  "admin-input h-[35px] text-[13px] placeholder:text-[13px] truncate";
const REVIEW_SECONDARY_BUTTON_CLASS =
  "admin-btn-secondary min-w-0 flex-[0.7] text-[14px] sm:w-[260px] sm:flex-none";
const REVIEW_PRIMARY_BUTTON_CLASS =
  "admin-btn-primary min-w-0 flex-[1.3] text-[14px]";

const ONBOARDING_STEP_META = {
  0: {
    badge: "KYC VERIFICATION",
    title: "Mobile/Email Verification Complete",
    subtitle:
      "Next, submit KYC and business details. After that, your account goes under review.",
  },
  1: {
    badge: "KYC VERIFICATION",
    title: "Personal / Owner Details",
    subtitle:
      "Complete your basic identity details to continue your vendor verification.",
  },
  2: {
    badge: "BUSINESS VERIFICATION",
    title: "Business Details",
    subtitle:
      "Complete your basic identity details to continue your vendor verification.",
  },
  3: {
    badge: "BANK VERIFICATION",
    title: "Bank Details",
    subtitle:
      "Complete your basic identity details to continue your vendor verification.",
  },
  4: {
    badge: "REVIEW",
    title: "Review Details",
    subtitle:
      "Complete your basic identity details to continue your vendor verification.",
  },
  5: {
    badge: "STATUS",
    title: "Under Review",
    subtitle:
      "Your account is under review. Our team will verify your details within 24–48 hours.",
  },
};

const getOnboardingStepMeta = (step) =>
  ONBOARDING_STEP_META[step] || ONBOARDING_STEP_META[1];

const CharacterLimitHint = ({ value, maxLength }) => {
  const length = String(value || "").length;
  return (
    <div className="mt-[6px] flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]">
      <span>
        {length >= maxLength
          ? `Maximum limit of ${maxLength} characters reached.`
          : `Maximum ${maxLength} characters.`}
      </span>
      <span>
        {length} / {maxLength}
      </span>
    </div>
  );
};

const OnboardingSelect = ({
  name,
  label,
  value,
  options,
  onChange,
  loading,
  error,
  required = false,
  disabled = false,
  placeholder,
}) => (
  <div>
    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
      {label} {required && STEP_ONE_REQUIRED}
    </label>
    <div className="relative">
      <select
        name={name}
        className={`${STEP_ONE_INPUT_CLASS} appearance-none pr-10`}
        value={value}
        onChange={onChange}
        disabled={disabled || loading}
        required={required}
        aria-required={required}
      >
        <option value="">
          {loading ? "Loading..." : placeholder || `Select ${label}`}
        </option>
        {withSelectedOption(options, value).map((option) => (
          <option
            key={`${name}-${option.id || option.value}`}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>
      <span
        className={`pointer-events-none absolute right-3 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-full transition-colors ${
          disabled || loading
            ? "bg-gray-300 text-gray-500"
            : "bg-[#082f91] text-white"
        }`}
      >
        <ChevronDown size={12} />
      </span>
    </div>
    {error && <p className={ERROR_CLASS}>{error}</p>}
  </div>
);

const OnboardingScreen = ({ step, children, metaOverride = {} }) => {
  const meta = { ...getOnboardingStepMeta(step), ...metaOverride };
  const progress = Math.min(Math.max(step, 1), 5) * 20;

  return (
    <div className="w-full">
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex rounded-[4px] font-inter bg-[#FBEBD7] px-3 py-2 text-[12px]  font-bold uppercase tracking-[0.08em] text-[#DB971A]">
            <LuClipboardList className="my-auto mr-2 text-lg" />
            {meta.badge}
          </span>
          <h1 className="mt-3 text-[24px]  font-inter font-bold  text-[#082f91] sm:text-[26px]">
            {meta.title}
          </h1>
          <p className="mt-1 max-w-2xl text-[14px] font-medium font-inter  text-[#182D50B2]/70">
            {meta.subtitle}
          </p>
        </div>
        <div className="min-w-[150px]">
          <p className="mb-2 text-[10px] text-end font-bold uppercase tracking-[0.18em] text-[#182D5066]/40 font-inter">
            Progress
          </p>
          <div className="flex items-center gap-3">
            <span className="whitespace-nowrap font-inter text-[16px] font-bold text-[#182D50]">
              Step {Math.min(Math.max(step, 1), 5)} / 5
            </span>
            <div className="h-[6px] w-28 overflow-hidden rounded-full bg-[#d7d4cf]">
              <span
                className="block h-full rounded-full bg-[#f2a900]"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
};

const OnboardingSection = ({ number, title, children }) => (
  <section className="space-y-5">
    <div className="flex items-center gap-3 my-6">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E49E1C] text-[12px] font-bold text-white">
        {number}
      </span>
      <h2 className="whitespace-nowrap font-inter text-[18px] my-auto font-semibold text-[#042586]">
        {title}
      </h2>
      <span className="h-px min-w-0 flex-1 bg-[#E49E1C]" />
    </div>
    {children}
  </section>
);

const OnboardingGridDivider = ({ number, title }) => (
  <div className="md:col-span-2">
    <div className="flex items-center gap-3 my-6">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E49E1C] text-[12px] font-bold text-white">
        {number}
      </span>
      <h2 className="whitespace-nowrap font-inter text-[18px] my-auto font-semibold text-[#042586]">
        {title}
      </h2>
      <span className="h-px min-w-0 flex-1 bg-[#E49E1C]" />
    </div>
  </div>
);

const OnboardingActions = ({ children }) => (
  <div className="mt-8 flex flex-row items-center gap-3 border-t border-[#eee7dd] pt-6 sm:justify-end">
    {children}
  </div>
);

const ReviewSection = ({ number, title, onEdit, children }) => (
  <section className="space-y-4">
    <div className="flex items-center gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E49E1C] text-[10px] font-bold text-white">
        {number}
      </span>
      <h2 className="whitespace-nowrap font-inter text-[16px] my-auto font-semibold text-[#042586]">
        {title}
      </h2>
      <span className="h-px flex-1 bg-[#E49E1C]" />
      <button
        type="button"
        onClick={onEdit}
        title="Edit"
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#082f91] transition hover:bg-[#eef2ff]"
      >
        <BiSolidEdit size={20} />
      </button>
    </div>
    {children}
  </section>
);

const ReviewInput = ({ label, value, className = "", masked = false }) => (
  <div className={className}>
    <label className="admin-label font-inter">{label}</label>
    <input
      className={`${REVIEW_INPUT_CLASS} ${masked ? "!font-mono !text-[13px] !tracking-normal" : ""}`}
      value={value || "-"}
      readOnly
    />
  </div>
);

const ReviewFileInput = ({
  label,
  value,
  previewUrl = "",
  onPreview,
  className = "",
}) => (
  <div className={className}>
    <label className="mb-[6px] block text-[12px] font-medium leading-[16px] text-[#484555]">
      {label}
    </label>
    <div
      className={`${REVIEW_INPUT_CLASS} !flex min-w-0 !flex-row items-center gap-2 overflow-hidden whitespace-nowrap`}
      title={value || "-"}
    >
      <FileText size={16} className="shrink-0 text-[#484555]" />
      <span className="w-0 flex-1 truncate !text-[#667085]">
        {value || "-"}
      </span>
      {previewUrl && onPreview && isPreviewableImageUrl(previewUrl) && (
        <button
          type="button"
          onClick={onPreview}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#082f91] transition hover:bg-[#eef2ff]"
          title={`View ${label}`}
          aria-label={`View ${label}`}
        >
          <LuView size={17} />
        </button>
      )}
    </div>
  </div>
);

const ReviewImagePreviewModal = ({ document: documentData, onClose }) => {
  useEffect(() => {
    if (!documentData) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [documentData, onClose]);

  if (
    !documentData ||
    typeof window === "undefined" ||
    !window.document?.body
  ) {
    return null;
  }
  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${documentData.label} preview`}
    >
      <div
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3">
          <h2 className="font-semibold text-[#082f91]">{documentData.label}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
            aria-label="Close image preview"
          >
            <X size={20} />
          </button>
        </div>
        <div
          className="flex max-h-[calc(100dvh-7rem)] items-center justify-center overflow-auto bg-slate-100 p-4"
          tabIndex={0}
          role="region"
          aria-label="Scrollable document preview"
        >
          <img
            src={documentData.url}
            alt={documentData.label}
            className="block h-auto max-h-[calc(100dvh-7rem)] max-w-full object-contain"
          />
        </div>
      </div>
    </div>,
    window.document.body,
  );
};

const parseApiError = (error, fallbackMessage) => {
  if (!error) return { message: fallbackMessage, details: [] };
  if (typeof error === "string") return { message: error, details: [] };
  const normalizeDetails = (value) => {
    if (Array.isArray(value)) return value;
    if (value && typeof value === "object") {
      if (Array.isArray(value.fields)) return value.fields;
      if (value.field && value.message) return [value];
      return Object.entries(value)
        .filter(([, message]) => Boolean(message))
        .map(([field, message]) => ({ field, message }));
    }
    return [];
  };
  const details =
    [
      error?.details,
      error?.error?.details?.fields,
      error?.error?.details,
      error?.fields,
    ]
      .map(normalizeDetails)
      .find((items) => items.length) || [];
  return {
    message: error.message || fallbackMessage,
    details,
  };
};

const getBackendDetailField = (detail = {}) => {
  const path = Array.isArray(detail.path) ? detail.path : [];
  const rawField = detail.field || path[path.length - 1] || "";
  const normalizedField = String(rawField).replace(/^body\./, "");
  const field = normalizedField.split(".").pop();
  const fullPath = [...path, ...normalizedField.split(".")];
  const addressFieldMap = {
    line1: "Line1",
    line2: "Line2",
    city: "City",
    state: "State",
    country: "Country",
    postalCode: "PostalCode",
  };
  if (fullPath.includes("businessAddress") && addressFieldMap[field]) {
    return `businessAddress${addressFieldMap[field]}`;
  }
  if (fullPath.includes("pickupAddress") && addressFieldMap[field]) {
    return `pickup${addressFieldMap[field]}`;
  }
  return (
    {
      gstin: "gstNumber",
      gstNumber: "gstNumber",
      pan: "panNumber",
      aadhaar: "aadhaarNumber",
      aadhaar_number: "aadhaarNumber",
    }[field] || field
  );
};

const toDateInputValue = (value) => {
  if (!value) return "";
  const matchedDate = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return matchedDate
    ? `${matchedDate[1]}-${matchedDate[2]}-${matchedDate[3]}`
    : "";
};

const formatDateForDisplay = (value) => {
  const dateValue = toDateInputValue(value);
  if (!dateValue) return "";
  const [year, month, day] = dateValue.split("-");
  return `${day}/${month}/${year}`;
};

const getIsoDateYearsAgo = (years) => {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  return date.toISOString().slice(0, 10);
};

const MAX_DOB_FOR_SELLER = getIsoDateYearsAgo(MIN_SELLER_AGE);
const SELLER_ONBOARDING_DRAFT_KEY = "sellerOnboardingDraft";
const REVIEW_LOCKED_APPROVAL_STATUSES = new Set([
  "pending_review",
  "resubmitted",
]);
const REVIEW_LOCKED_KYC_STATUSES = new Set(["submitted", "under_review"]);
const REVIEW_LOCKED_BANK_STATUSES = new Set(["submitted", "under_review"]);
const REVIEW_LOCKED_ONBOARDING_STATUSES = new Set([
  "submitted",
  "under_review",
  "pending_review",
]);

const MAX_DOB = new Date();
MAX_DOB.setFullYear(MAX_DOB.getFullYear() - 18);

const MAX_DOB_DATE = MAX_DOB.toISOString().split("T")[0];

const composeRegistrationName = (firstName = "", lastName = "") => {
  const first = String(firstName || "").trim();
  const last = String(lastName || "").trim();
  if (!last) return first;
  if (!first) return last;

  const firstParts = first.toLowerCase().split(/\s+/);
  const lastParts = last.toLowerCase().split(/\s+/);
  const firstAlreadyIncludesLast =
    lastParts.length <= firstParts.length &&
    lastParts.every(
      (part, index) =>
        firstParts[firstParts.length - lastParts.length + index] === part,
    );

  return firstAlreadyIncludesLast ? first : `${first} ${last}`;
};

const getRegistrationContact = (...sources) => {
  const contact = {
    fullName: "",
    rawFullName: "",
    emailAddress: "",
    mobileNumber: "",
  };

  sources.filter(Boolean).forEach((source) => {
    const user = source?.user || source;
    const profile = user?.profile || {};
    const rawFullName = [profile.firstName, profile.lastName]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join(" ");
    const fullName = composeRegistrationName(
      profile.firstName,
      profile.lastName,
    );

    if (!contact.fullName) contact.fullName = fullName;
    if (!contact.rawFullName) contact.rawFullName = rawFullName;
    if (!contact.emailAddress)
      contact.emailAddress = String(user?.email || "").trim();
    if (!contact.mobileNumber)
      contact.mobileNumber = String(user?.phone || "").trim();
  });

  return contact;
};

const clearAutoFilledBusinessName = (value = "", registeredContact = {}) => {
  const currentValue = String(value || "").trim();
  const generatedNames = [
    registeredContact.fullName,
    registeredContact.rawFullName,
  ].filter(Boolean);

  return generatedNames.includes(currentValue) ? "" : value;
};

const getSellerOnboardingDraftKey = (token) =>
  `${SELLER_ONBOARDING_DRAFT_KEY}:${token || "guest"}`;

const getOrganizationId = (organization = {}) =>
  organization?.id || organization?.organizationId || "";

const parseDocumentMap = (value = {}) => {
  if (!value) return {};
  if (typeof value === "object") return value;
  if (typeof value !== "string") return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const hasCompleteReviewDetails = (state = {}) => {
  if (!state) return false;
  const organization = state.organization || state;
  const sellerProfile = state.sellerProfile || {};
  const documents = parseDocumentMap(
    organization.documents || state.documents || state.kyc?.documents || {},
  );
  const bankDetails =
    organization.bankDetails || sellerProfile.bankDetails || {};
  const pickupAddress =
    organization.pickupAddress ||
    sellerProfile.pickupAddress ||
    state.pickupAddress ||
    {};
  const billingAddress =
    organization.billingAddress ||
    organization.businessAddress ||
    sellerProfile.businessAddress ||
    state.billingAddress ||
    {};
  const hasText = (value) => String(value || "").trim().length > 0;

  return (
    hasText(
      organization.legalBusinessName ||
        sellerProfile.legalBusinessName ||
        sellerProfile.businessName,
    ) &&
    hasText(organization.businessType || sellerProfile.businessType) &&
    hasText(organization.supportEmail || sellerProfile.supportEmail) &&
    hasText(organization.supportPhone || sellerProfile.supportPhone) &&
    hasText(
      organization.gstin || sellerProfile.gstNumber || state.kyc?.gstNumber,
    ) &&
    hasText(
      organization.pan || state.kyc?.panNumber || sellerProfile.panNumber,
    ) &&
    hasText(
      organization.aadhaarNumber ||
        state.kyc?.aadhaarNumber ||
        state.kyc?.aadhaar_number ||
        sellerProfile.aadhaarNumber,
    ) &&
    hasText(pickupAddress.line1) &&
    hasText(pickupAddress.city) &&
    hasText(pickupAddress.state) &&
    hasText(pickupAddress.postalCode) &&
    hasText(billingAddress.line1 || pickupAddress.line1) &&
    hasText(billingAddress.city || pickupAddress.city) &&
    hasText(billingAddress.state || pickupAddress.state) &&
    hasText(billingAddress.postalCode || pickupAddress.postalCode) &&
    hasText(bankDetails.accountHolderName) &&
    hasText(bankDetails.accountNumber) &&
    hasText(bankDetails.ifscCode) &&
    hasText(bankDetails.bankName) &&
    hasText(documents.panDocumentUrl) &&
    hasText(documents.gstCertificateUrl) &&
    hasText(documents.aadhaarFrontUrl) &&
    hasText(documents.aadhaarBackUrl) &&
    hasText(documents.addressProofUrl) &&
    hasText(documents.bankProofUrl)
  );
};

const isSellerReviewLocked = (state = {}) => {
  if (!state) return false;
  // Saving KYC or bank details does not submit the final onboarding review.
  if (
    !state.onboardingSubmittedAt &&
    !state.sellerProfile?.onboardingSubmittedAt
  )
    return false;
  if (!hasCompleteReviewDetails(state)) return false;
  const organization = state.organization || {};
  const sellerProfile = state.sellerProfile || {};
  const approvalStatus =
    state.organizationApprovalStatus ||
    state.approvalStatus ||
    organization.approvalStatus;
  const kycStatus =
    state.kycStatus ||
    state.kyc?.verificationStatus ||
    sellerProfile.kycStatus ||
    organization.kycStatus;
  const bankStatus =
    state.bankVerificationStatus ||
    sellerProfile.bankVerificationStatus ||
    organization.bankVerificationStatus;
  const onboardingStatus = state.onboardingStatus || state.status;

  if (
    [approvalStatus, kycStatus, bankStatus, onboardingStatus].some((status) =>
      ["rejected", "blocked", "suspended"].includes(String(status || "")),
    )
  ) {
    return false;
  }

  return (
    REVIEW_LOCKED_APPROVAL_STATUSES.has(String(approvalStatus || "")) ||
    REVIEW_LOCKED_KYC_STATUSES.has(String(kycStatus || "")) ||
    REVIEW_LOCKED_BANK_STATUSES.has(String(bankStatus || "")) ||
    REVIEW_LOCKED_ONBOARDING_STATUSES.has(String(onboardingStatus || ""))
  );
};

const unwrapOrganizationList = (response = {}) => {
  const root =
    response?.data?.data ||
    response?.normalized?.data ||
    response?.data ||
    response ||
    {};
  const items =
    root.organizations || root.items || root.list || root.rows || [];
  return Array.isArray(items) ? items : [];
};

const isOrganizationApprovedForBusiness = (organization = {}) =>
  organization.canSell === true ||
  (["approved", "active"].includes(organization.approvalStatus) &&
    organization.kycStatus === "verified" &&
    organization.bankVerificationStatus === "verified" &&
    !["blocked", "rejected"].includes(String(organization.goLiveStatus || "")));

const pickOnboardingOrganization = (organizations = [], preferredId = "") => {
  const preferred = preferredId
    ? organizations.find(
        (item) => String(getOrganizationId(item)) === String(preferredId),
      )
    : null;
  if (preferred) return preferred;
  return (
    organizations.find(
      (item) => !isOrganizationApprovedForBusiness(item) && item.isDefault,
    ) ||
    organizations.find((item) =>
      ["rejected", "blocked"].includes(item.approvalStatus),
    ) ||
    organizations.find((item) => !isOrganizationApprovedForBusiness(item)) ||
    organizations.find((item) => item.isDefault) ||
    organizations[0] ||
    null
  );
};

const isRepeatedSingleWordName = (value = "") => {
  const parts = String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (
    parts.length === 2 && parts[0].toLowerCase() === parts[1].toLowerCase()
  );
};

const stripFileFieldsFromDraft = (draft = {}) => ({
  ...draft,
  kycForm: draft.kycForm
    ? {
        ...draft.kycForm,
        panDocumentFile: null,
        aadhaarFrontFile: null,
        aadhaarBackFile: null,
        addressProofFile: null,
        bankProofFile: null,
      }
    : undefined,
  profileForm: draft.profileForm
    ? {
        ...draft.profileForm,
        businessName: isRepeatedSingleWordName(draft.profileForm.businessName)
          ? ""
          : draft.profileForm.businessName,
        displayName: isRepeatedSingleWordName(draft.profileForm.displayName)
          ? ""
          : draft.profileForm.displayName,
        gstCertificateFile: null,
      }
    : undefined,
});

const detectDocumentMimeType = (bytes) => {
  if (!bytes?.length) return "";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "application/pdf";
  }
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return "";
};

const arrayBufferToBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return window.btoa(binary);
};

const readFileAsUploadPayload = async (file) => {
  const buffer = await (typeof file.arrayBuffer === "function"
    ? file.arrayBuffer()
    : new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsArrayBuffer(file);
      }));
  const bytes = new Uint8Array(buffer);
  const mimeType =
    detectDocumentMimeType(bytes) || String(file.type || "").toLowerCase();

  return {
    contentBase64: arrayBufferToBase64(buffer),
    mimeType,
    fileName: file.name,
  };
};

const isPreviewableImage = (file) =>
  file?.type && file.type.startsWith("image/");

const isPreviewableImageUrl = (url = "") =>
  /\.(png|jpe?g|webp|gif|bmp|avif)(\?.*)?$/i.test(String(url || ""));

const isDocumentTooLarge = (file) => file?.size > MAX_DOCUMENT_BYTES;

const onlyDigits = (value = "", limit = 255) =>
  String(value || "")
    .replace(/\D/g, "")
    .slice(0, limit);

const onlyAlphaNumericUpper = (value = "", limit = 255) =>
  String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, limit);

const getGstValidationError = (value = "") => {
  const gst = String(value || "")
    .trim()
    .toUpperCase();

  if (!gst) {
    return "Please enter your GST number.";
  }

  if (gst.length !== 15) {
    return `GST number must be exactly 15 characters, like ${GST_EXAMPLE}.`;
  }

  // Characters 1–2: State code
  if (!/^[0-9]{2}/.test(gst)) {
    return "The first 2 characters of your GST number must be digits (0–9).";
  }

  // Characters 3–7: PAN letters
  if (!/^[0-9]{2}[A-Z]{5}/.test(gst)) {
    return "Characters 3–7 of your GST number must be letters (A–Z).";
  }

  // Characters 8–11: PAN digits
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}/.test(gst)) {
    return "Characters 8–11 of your GST number must be digits (0–9).";
  }

  // Character 12: PAN's final letter
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]/.test(gst)) {
    return "The 12th character of your GST number must be a letter (A–Z).";
  }

  // Character 13: Entity registration code
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]/.test(gst)) {
    return "The 13th character must be a letter or digit (A–Z or 0–9).";
  }

  // Character 14: Default character
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z/.test(gst)) {
    return "The 14th character of your GST number must be Z.";
  }

  // Character 15: Check character
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]/.test(gst)) {
    return "The last character of your GST number must be a letter or digit (A–Z or 0–9).";
  }

  // Complete GST number format
  if (!GST_REGEX.test(gst)) {
    return `Please enter a valid GST number, like ${GST_EXAMPLE}.`;
  }

  return "";
};

const onlyNameCharacters = (value = "", limit = 255) =>
  String(value || "")
    .replace(/[^A-Za-z .'-]/g, "")
    .slice(0, limit);

const onlyBankNameCharacters = (value = "", limit = 255) =>
  String(value || "")
    .replace(/[^A-Za-z .&'-]/g, "")
    .slice(0, limit);

const onlyBranchCharacters = (value = "", limit = 255) =>
  String(value || "")
    .replace(/[^A-Za-z0-9 .,&'/-]/g, "")
    .slice(0, limit);

const onlyBusinessCharacters = (value = "", limit = 255) =>
  String(value || "")
    .replace(/[^A-Za-z ]/g, "")
    .slice(0, limit);

const sanitizeEmailInput = (value = "", limit = 180) => {
  const text = String(value || "")
    .replace(/\s/g, "")
    .replace(/[^A-Za-z0-9@._%+-]/g, "")
    .slice(0, limit);
  const [localPart, ...domainParts] = text.split("@");
  return domainParts.length
    ? `${localPart}@${domainParts.join("")}`
    : localPart;
};

const onlyUdyogAadhaarCharacters = (value = "") => {
  const text = String(value || "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "");
  if (!text) return "";
  const withoutPrefix = text.startsWith("UDYAM-")
    ? text.slice(6)
    : text.replace(/^UDYAM-?/, "");
  return `UDYAM-${withoutPrefix}`.slice(0, 19);
};

const isBlankUdyogAadhaarNumber = (value = "") => {
  const text = String(value || "")
    .trim()
    .toUpperCase();
  return !text || text === "UDYAM" || text === "UDYAM-";
};

const getUdyogAadhaarPayloadValue = (value = "") =>
  isBlankUdyogAadhaarNumber(value)
    ? null
    : String(value || "")
        .trim()
        .toUpperCase();

const getFileNameFromUrl = (url = "", fallback = "Uploaded document") => {
  try {
    const pathname = new URL(url).pathname;
    const name = pathname.split("/").filter(Boolean).pop();
    return name ? decodeURIComponent(name) : fallback;
  } catch {
    const name = String(url || "")
      .split("/")
      .filter(Boolean)
      .pop();
    return name || fallback;
  }
};

const unwrapKycDocuments = (response = {}) => {
  const root = response?.data?.data || response?.data || response || {};
  return parseDocumentMap(
    root.documents || root.kycDocuments || root.kyc?.documents || {},
  );
};

const DocumentUploadField = ({
  id,
  label,
  required = false,
  file,
  existingUrl = "",
  error,
  accept,
  onChange,
  onDrop,
  emptyText,
  helpAction = null,
}) => {
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    let isActive = true;

    if (!isPreviewableImage(file)) {
      setPreviewUrl("");
      return undefined;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (isActive) {
        setPreviewUrl(reader.result || "");
      }
    };

    reader.onerror = () => {
      if (isActive) {
        setPreviewUrl("");
      }
    };

    reader.readAsDataURL(file);

    return () => {
      isActive = false;
    };
  }, [file]);

  const inputId = `${id}-input`;

  return (
    <div className="space-y-2" data-onboarding-field={id}>
      <label htmlFor={inputId} className="text-sm font-medium text-gray-700">
        {label} {required && STEP_ONE_REQUIRED}
      </label>

      <div
        className={`flex min-h-[200px] flex-col items-center justify-center rounded-[8px] border-2 border-dashed bg-[#F4F1ED] px-4 py-3 transition ${
          error ? "border-red-400" : "border-[#f2b84b]"
        }`}
        onDragOver={(event) => {
          event.preventDefault();
        }}
        onDrop={(event) => {
          event.preventDefault();
          onDrop?.(event);
        }}
      >
        {/* Hidden file input */}
        <input
          id={inputId}
          type="file"
          accept={accept}
          onChange={onChange}
          className="hidden"
        />

        {file || existingUrl ? (
          <div className="flex w-full flex-col items-center gap-3">
            {previewUrl || isPreviewableImageUrl(existingUrl) ? (
              <img
                src={previewUrl || existingUrl}
                alt={label}
                className="h-24 max-w-full rounded-md border border-[#F4F1ED] bg-white object-contain"
              />
            ) : (
              <div className="flex flex-col items-center gap-1">
                <p className="max-w-[260px] truncate text-sm font-medium text-gray-700">
                  {file?.name || getFileNameFromUrl(existingUrl, label)}
                </p>
              </div>
            )}

            <p className="max-w-[280px] truncate text-xs text-gray-500">
              {file?.name || getFileNameFromUrl(existingUrl, label)}
            </p>

            <label
              htmlFor={inputId}
              className="cursor-pointer rounded-[6px] border border-[#d9d9d9] bg-white px-4 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
            >
              Change
            </label>
          </div>
        ) : (
          <>
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-sm font-medium text-gray-700">{emptyText}</p>

              <p className="text-xs text-gray-500">
                PNG, JPG, WEBP or PDF • Max 5 MB
              </p>

              <label
                htmlFor={inputId}
                className="mt-2 cursor-pointer rounded-[6px] border border-[#d9d9d9] bg-white px-4 py-2 text-xs font-semibold text-gray-700 transition hover:bg-gray-50"
              >
                Browse
              </label>
            </div>
          </>
        )}
      </div>

      {helpAction}

      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
};

const BankProofGuidanceModal = ({ open, onClose }) => {
  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/40 px-4 backdrop-blur-[2px]">
      <div className="w-full max-w-lg rounded-[10px] bg-white p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[20px] font-bold text-[#082f91]">
              Bank proof upload suggestions
            </p>
            <p className="mt-1 text-sm text-[#5f6678]">
              Upload a clear cancelled cheque.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#5f6678] transition hover:bg-[#f1f4fb]"
            aria-label="Close bank proof suggestions"
          >
            <X size={18} />
          </button>
        </div>
        <div className="mt-4 space-y-3 text-sm text-[#30384d]">
          <p>Make sure these details are visible:</p>

          <ul className="list-disc space-y-2 pl-5">
            <li>Account holder name</li>
            <li>Account number</li>
            <li>IFSC code</li>
            <li>Bank name or branch name</li>
          </ul>

          {/* Example Image */}
          <div className="flex justify-center">
            <img
              src={Image}
              alt="Sample Bank Document"
              className="w-full max-w-md rounded-lg border border-gray-200 shadow-sm"
            />
          </div>

          <p className="rounded-md bg-[#fff8e6] px-3 py-2 text-xs text-[#7a5610]">
            Do not upload cropped, password-protected, or unclear documents.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full rounded-[7px] bg-[#082f91] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#062779]"
        >
          Got it
        </button>
      </div>
    </div>,
    document.body,
  );
};

const OnboardingPageLoader = ({ visible, message = "Saving your details..." }) => {
  if (!visible) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 top-[64px] z-20 flex items-center justify-center bg-white/60 backdrop-blur-[1px] lg:left-[350px] lg:top-[75px]">
      <div className="flex flex-col items-center gap-3 rounded-lg bg-white/90 px-6 py-5 shadow-sm">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-[#eadfcb] border-t-[#082f91]" />
        <p className="text-sm font-medium text-[#082f91]">{message}</p>
      </div>
    </div>
  );
};

const SellerOnboarding = () => {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { setStep, step } = useKYC();
  const { seller } = useSelector((state) => state);
  const onboardingToken =
    seller?.onboardingToken || localStorage.getItem("sellerOnboardingToken");
  const loading = Boolean(seller?.loading);
  const flowState = seller?.flowState;
  const accessToken =
    typeof window !== "undefined"
      ? sessionStorage.getItem("accessToken")
      : null;

  const [pageLoading, setPageLoading] = useState(false);
  const [pageLoadingMessage, setPageLoadingMessage] = useState("Saving your details...");
  const [kycSubmittedApi, setKycSubmittedApi] = useState(false);
  const [requiresKycRefresh, setRequiresKycRefresh] = useState(false);
  const [kycErrors, setKycErrors] = useState({});
  const [profileErrors, setProfileErrors] = useState({});
  const [businessCorrections, setBusinessCorrections] = useState({
    gstNumber: false,
    gstCertificate: false,
  });
  const [showBankProofGuidance, setShowBankProofGuidance] = useState(false);
  const [reviewImagePreview, setReviewImagePreview] = useState(null);
  const [aadhaarOtpModalOpen, setAadhaarOtpModalOpen] = useState(false);
  const [aadhaarOtp, setAadhaarOtp] = useState("");
  const [aadhaarOtpSending, setAadhaarOtpSending] = useState(false);
  const [aadhaarOtpVerifying, setAadhaarOtpVerifying] = useState(false);
  const [panVerifying, setPanVerifying] = useState(false);
  const [aadhaarVerification, setAadhaarVerification] = useState({
    verified: false,
    number: "",
    referenceId: "",
    verifiedAt: "",
    testMode: false,
    message: "",
  });
  const [panVerification, setPanVerification] = useState({
    verified: false,
    number: "",
    verifiedAt: "",
    message: "",
  });
  const [draftLoaded, setDraftLoaded] = useState(false);
  const stepRestoredRef = useRef(false);
  const lastRejectionRef = useRef(null);
  const dateOfBirthRef = useRef(null);
  const gstNumberRef = useRef(null);
  const aadhaarOtpInputRefs = useRef([]);
  const descriptionRef = useRef(null);
  const editSection = useMemo(
    () => new URLSearchParams(location.search).get("edit"),
    [location.search],
  );
  const organizationIdParam = useMemo(
    () => new URLSearchParams(location.search).get("organizationId") || "",
    [location.search],
  );
  // Background status, dropdown and verification requests must not block the
  // whole onboarding form. Only an explicit step submission uses the page
  // overlay; individual controls already expose their own loading state.
  const isOnboardingLoading = pageLoading;

  const [kycForm, setKycForm] = useState({
    panNumber: "",
    gstNumber: "",
    aadhaarNumber: "",
    legalName: "",
    mobileNumber: "",
    emailAddress: "",
    dateOfBirth: "",
    panDocumentFile: null,
    aadhaarFrontFile: null,
    aadhaarBackFile: null,
    addressProofFile: null,
    bankProofFile: null,
  });
  const documentUploadAbortRef = useRef(null);
  const documentReferencesRef = useRef(new Map());
  useEffect(() => {
    const controller = new AbortController();
    documentUploadAbortRef.current = controller;
    return () => controller.abort();
  }, []);
  const documentUploadsRef = useRef(new WeakMap());
  const kycSavePromiseRef = useRef(null);
  const businessSaveInFlightRef = useRef(false);
  const documentPollingRef = useRef(new Map());
  const [documentJobs, setDocumentJobs] = useState({});
  const documentSelectionRef = useRef({});
  const identityPrecheckRef = useRef({ pan: "", aadhaar: "" });
  const changedIdentityNumberRef = useRef({ pan: false, aadhaar: false });
  const [documentUploadStatus, setDocumentUploadStatus] = useState({});

  const [documentUrls, setDocumentUrls] = useState({
    panDocumentUrl: "",
    gstCertificateUrl: "",
    aadhaarFrontUrl: "",
    aadhaarBackUrl: "",
    addressProofUrl: "",
    bankProofUrl: "",
    udyogAadhaarDocumentUrl: "",
  });

  const rejectedKycFieldsKey = JSON.stringify(
    flowState?.sellerProfile?.kycRejectedFields || flowState?.kycRejectedFields || [],
  );
  useEffect(() => {
    if (!draftLoaded || flowState?.kycStatus !== "rejected") return;
    const rejectedFields = new Set(JSON.parse(rejectedKycFieldsKey));
    setBusinessCorrections({ gstNumber: false, gstCertificate: false });
    setKycErrors((previous) => ({
      ...previous,
      ...(rejectedFields.has("pan")
        ? {
            panNumber: "Admin requested a corrected PAN number. Enter and verify it again.",
            panDocumentFile: "Upload a corrected PAN document.",
          }
        : {}),
      ...(rejectedFields.has("aadhaar")
        ? {
            aadhaarNumber: "Admin requested a corrected Aadhaar number.",
            aadhaarFrontFile: "Upload a corrected Aadhaar front document.",
            aadhaarBackFile: "Upload a corrected Aadhaar back document.",
          }
        : {}),
    }));
    setProfileErrors((previous) => ({
      ...previous,
      ...(rejectedFields.has("gst")
        ? {
            gstNumber: "Admin requested a corrected GST number. Enter a valid GST number again.",
            gstCertificateFile: "Upload a corrected GST certificate.",
          }
        : {}),
      ...(rejectedFields.has("address")
        ? {
            businessAddressLine1: "Admin requested a corrected business address.",
            businessAddressState: "Confirm the corrected business address.",
            businessAddressCity: "Confirm the corrected business address.",
            businessAddressPostalCode: "Confirm the corrected business address.",
          }
        : {}),
      ...(rejectedFields.has("documents")
        ? {
            addressProofFile: "Upload corrected business address proof.",
          }
        : {}),
    }));
  }, [draftLoaded, flowState?.kycStatus, rejectedKycFieldsKey]);

  const [profileForm, setProfileForm] = useState({
    businessType: "",
    businessName: "",
    gstNumber: "",
    gstCertificateFile: null,
    displayName: "",
    legalBusinessName: "",
    supportEmail: "",
    supportPhone: "",
    description: "",
    businessWebsite: "",
    udyogAadhaarNumber: "",
    udyogAadhaarDocumentFile: null,
    primaryContactName: "",
    businessAddressLine1: "",
    businessAddressLine2: "",
    businessAddressCity: "",
    businessAddressState: "",
    businessAddressCountry: "India",
    businessAddressPostalCode: "",
    pickupLine1: "",
    pickupLine2: "",
    pickupCity: "",
    pickupState: "",
    pickupCountry: "India",
    pickupPostalCode: "",
  });
  const [pickupSameAsBusiness, setPickupSameAsBusiness] = useState(false);
  const [bankForm, setBankForm] = useState({
    accountHolderName: "",
    accountNumber: "",
    ifscCode: "",
    bankName: "",
    branchName: "",
  });
  const [accountNumberConfirmation, setAccountNumberConfirmation] =
    useState("");
  const [bankVerification, setBankVerification] = useState({
    status: "not_submitted",
  });
  const [bankChecking, setBankChecking] = useState(false);
  const bankSignature = JSON.stringify([
    bankForm.accountHolderName.trim().toLowerCase(),
    bankForm.accountNumber.trim(),
    bankForm.ifscCode.trim().toUpperCase(),
  ]);
  const bankSignatureRef = useRef(bankSignature);
  bankSignatureRef.current = bankSignature;
  const bankFormRef = useRef(bankForm);
  bankFormRef.current = bankForm;
  const [targetOrganization, setTargetOrganization] = useState(null);
  const bankOrganizationId =
    getOrganizationId(targetOrganization) ||
    organizationIdParam ||
    flowState?.organization?.id ||
    "";
  const bankVerified =
    bankVerification.status === "verified" &&
    bankVerification.signature === bankSignature;
  const bankReadyForSubmission = bankVerification.signature === bankSignature &&
    (bankVerification.status === "verified" ||
      (bankVerification.mode === "manual" && bankVerification.status === "review_required" &&
        bankVerification.stage === "manual_submitted"));

  useEffect(() => {
    if (step !== 3) return;
    const details = bankFormRef.current;
    if (!canCheckBankDestination(details)) return;
    let cancelled = false;
    const signature = bankSignatureRef.current;
    const timer = setTimeout(
      () =>
        dispatch(
          fetchSellerBankVerification({
            ...(bankOrganizationId
              ? { organizationId: bankOrganizationId }
              : {}),
            bankDetails: details,
          }),
        )
          .unwrap()
          .then((response) => {
            const data = response?.data?.data || response?.data || response;
            if (!cancelled && signature === bankSignatureRef.current)
              setBankVerification({ ...data, signature });
          })
          .catch(() => {}),
      0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dispatch, step, bankOrganizationId]);
  const businessTypes = useDropdownOptions("business-types");
  const countries = useDropdownOptions("countries", { limit: 250 });
  const optionIdByValue = (options, value) =>
    options.find((option) => String(option.value) === String(value))?.id || "";
  const pickupCountryId = optionIdByValue(
    countries.options,
    profileForm.pickupCountry,
  );
  const pickupStates = useDropdownOptions(
    "states",
    { parentId: pickupCountryId, limit: 250 },
    { enabled: Boolean(pickupCountryId) },
  );
  // Older seller profiles may store the state's Mongo ID, while this form
  // stores and submits the state name. Resolve IDs to their display names as
  // soon as the dropdown options are available.
  useEffect(() => {
    if (!pickupStates.options.length || !profileForm.pickupState) return;
    const match = pickupStates.options.find(
      (option) => String(option.id) === String(profileForm.pickupState),
    );
    if (match && match.value !== profileForm.pickupState) {
      setProfileForm((previous) =>
        previous.pickupState === profileForm.pickupState
          ? { ...previous, pickupState: match.value }
          : previous,
      );
    }
  }, [pickupStates.options, profileForm.pickupState]);
  const businessCountryId = optionIdByValue(
    countries.options,
    profileForm.businessAddressCountry,
  );
  const businessStates = useDropdownOptions(
    "states",
    { parentId: businessCountryId, limit: 250 },
    { enabled: Boolean(businessCountryId) },
  );
  useEffect(() => {
    if (!businessStates.options.length || !profileForm.businessAddressState) return;
    const match = businessStates.options.find(
      (option) => String(option.id) === String(profileForm.businessAddressState),
    );
    if (match && match.value !== profileForm.businessAddressState) {
      setProfileForm((previous) =>
        previous.businessAddressState === profileForm.businessAddressState
          ? { ...previous, businessAddressState: match.value }
          : previous,
      );
    }
  }, [businessStates.options, profileForm.businessAddressState]);
  const getStateDisplayName = (value) => {
    const stateValue = String(value || "").trim();
    if (!stateValue) return "";
    const stateOption = [...pickupStates.options, ...businessStates.options].find(
      (option) =>
        String(option.id || "") === stateValue ||
        String(option.value || "") === stateValue,
    );
    return stateOption?.label || stateValue;
  };
  const registeredContact = useMemo(
    () => getRegistrationContact(seller?.onboardingUser, flowState),
    [flowState, seller?.onboardingUser],
  );
  const registrationUser = flowState?.user || seller?.onboardingUser?.user || seller?.onboardingUser;
  const normalizeContactPhone = value => String(value || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  const mobileNumberVerified = registrationUser?.phoneVerified === true &&
    Boolean(normalizeContactPhone(registrationUser.phone)) &&
    normalizeContactPhone(registrationUser.phone) === normalizeContactPhone(kycForm.mobileNumber);
  const getResolvedSupportEmail = () =>
    String(
      profileForm.supportEmail ||
        targetOrganization?.supportEmail ||
        flowState?.organization?.supportEmail ||
        flowState?.sellerProfile?.supportEmail ||
        registeredContact.emailAddress ||
        kycForm.emailAddress ||
        "",
    ).trim();
  const getResolvedSupportPhone = () =>
    String(
      profileForm.supportPhone ||
        targetOrganization?.supportPhone ||
        flowState?.organization?.supportPhone ||
        flowState?.sellerProfile?.supportPhone ||
        registeredContact.mobileNumber ||
        kycForm.mobileNumber ||
        "",
    ).trim();
  const businessTypeLabel =
    withSelectedOption(businessTypes.options, profileForm.businessType).find(
      (option) => String(option.value) === String(profileForm.businessType),
    )?.label || profileForm.businessType;
  const aadhaarNumber = kycForm.aadhaarNumber.trim();
  const storedKyc = flowState?.kyc || {};
  const isAadhaarVerified =
    (aadhaarVerification.verified &&
      aadhaarVerification.number === aadhaarNumber) ||
    ((storedKyc.aadhaarVerified === true ||
      storedKyc.aadhaar_verified === true) &&
      String(
        storedKyc.aadhaarNumber || storedKyc.aadhaar_number || "",
      ).trim() === aadhaarNumber);
  const panNumber = kycForm.panNumber.trim();
  const isPanVerified =
    (panVerification.verified && panVerification.number === panNumber) ||
    ((storedKyc.panVerified === true || storedKyc.pan_verified === true) &&
      String(storedKyc.panNumber || storedKyc.pan_number || "")
        .trim()
        .toUpperCase() === panNumber);

  const canAccess = useMemo(
    () => !!onboardingToken || !!accessToken,
    [accessToken, onboardingToken],
  );
  const reviewLockedStatusRoute = useMemo(() => {
    // An explicit edit link from the rejected status page must remain editable
    // after reload, even if another status source still reports review locked.
    if (editSection === "kyc" || editSection === "business" || editSection === "bank") return null;
    if (isSellerReviewLocked(flowState)) return getSellerStatusRoute(flowState);
    if (isSellerReviewLocked(targetOrganization))
      return AUTH_ROUTES.SELLER_STATUS_PENDING;
    return null;
  }, [editSection, flowState, targetOrganization]);
  const draftKey = useMemo(
    () => getSellerOnboardingDraftKey(onboardingToken || accessToken),
    [accessToken, onboardingToken],
  );

  const applyOrganizationToForms = (organization = {}) => {
    if (!organization?.id && !organization?.organizationId) return;
    const billingAddress =
      organization.billingAddress || organization.businessAddress || {};
    const pickupAddress = organization.pickupAddress || {};
    const bankDetails = organization.bankDetails || {};
    const organizationDocuments = parseDocumentMap(
      organization.documents || organization.kycDocuments || {},
    );

    setTargetOrganization(organization);
    setDocumentUrls((prev) => ({
      ...prev,
      panDocumentUrl:
        prev.panDocumentUrl ||
        (changedIdentityNumberRef.current.pan ? "" : organizationDocuments.panDocumentUrl || ""),
      gstCertificateUrl:
        prev.gstCertificateUrl || organizationDocuments.gstCertificateUrl || "",
      aadhaarFrontUrl:
        prev.aadhaarFrontUrl ||
        (changedIdentityNumberRef.current.aadhaar ? "" : organizationDocuments.aadhaarFrontUrl || ""),
      aadhaarBackUrl:
        prev.aadhaarBackUrl ||
        (changedIdentityNumberRef.current.aadhaar ? "" : organizationDocuments.aadhaarBackUrl || ""),
      addressProofUrl:
        prev.addressProofUrl || organizationDocuments.addressProofUrl || "",
      udyogAadhaarDocumentUrl:
        prev.udyogAadhaarDocumentUrl ||
        organizationDocuments.udyogAadhaarDocumentUrl ||
        "",
      bankProofUrl:
        prev.bankProofUrl || organizationDocuments.bankProofUrl || "",
    }));
    setKycForm((prev) => ({
      ...prev,
      panNumber: prev.panNumber || organization.pan || "",
      gstNumber: prev.gstNumber || organization.gstin || "",
      aadhaarNumber: prev.aadhaarNumber || organization.aadhaarNumber || "",
      legalName:
        prev.legalName ||
        organization.primaryContactName ||
        organization.legalBusinessName ||
        "",
      dateOfBirth: toDateInputValue(
        prev.dateOfBirth || organization.dateOfBirth,
      ),
    }));
    setProfileForm((prev) => ({
      ...prev,
      businessType: prev.businessType || organization.businessType || "",
      businessName:
        clearAutoFilledBusinessName(prev.businessName, registeredContact) ||
        clearAutoFilledBusinessName(
          organization.legalBusinessName,
          registeredContact,
        ) ||
        "",
      gstNumber: prev.gstNumber || organization.gstin || "",
      displayName: "",
      legalBusinessName:
        prev.legalBusinessName || organization.legalBusinessName || "",
      supportEmail:
        organization.supportEmail &&
        (!prev.supportEmail ||
          prev.supportEmail === registeredContact.emailAddress)
          ? organization.supportEmail
          : prev.supportEmail || "",
      supportPhone:
        organization.supportPhone &&
        (!prev.supportPhone ||
          prev.supportPhone === registeredContact.mobileNumber)
          ? organization.supportPhone
          : prev.supportPhone || "",
      description: prev.description || organization.description || "",
      businessWebsite:
        prev.businessWebsite || organization.businessWebsite || "",
      udyogAadhaarNumber:
        prev.udyogAadhaarNumber ||
        organization.metadata?.udyogAadhaarNumber ||
        organization.udyogAadhaarNumber ||
        "",
      primaryContactName: "",
      businessAddressLine1:
        prev.businessAddressLine1 || billingAddress.line1 || "",
      businessAddressLine2:
        prev.businessAddressLine2 || billingAddress.line2 || "",
      businessAddressCity:
        prev.businessAddressCity || billingAddress.city || "",
      businessAddressState:
        prev.businessAddressState || billingAddress.state || "",
      businessAddressCountry:
        prev.businessAddressCountry || billingAddress.country || "India",
      businessAddressPostalCode:
        prev.businessAddressPostalCode || billingAddress.postalCode || "",
      pickupLine1: prev.pickupLine1 || pickupAddress.line1 || "",
      pickupLine2: prev.pickupLine2 || pickupAddress.line2 || "",
      pickupCity: prev.pickupCity || pickupAddress.city || "",
      pickupState: prev.pickupState || pickupAddress.state || "",
      pickupCountry: prev.pickupCountry || pickupAddress.country || "India",
      pickupPostalCode: prev.pickupPostalCode || pickupAddress.postalCode || "",
    }));
    setBankForm((prev) => ({
      ...prev,
      accountHolderName:
        prev.accountHolderName || bankDetails.accountHolderName || "",
      accountNumber: prev.accountNumber || bankDetails.accountNumber || "",
      ifscCode: prev.ifscCode || bankDetails.ifscCode || "",
      bankName: prev.bankName || bankDetails.bankName || "",
      branchName: prev.branchName || bankDetails.branchName || "",
    }));
  };

  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem(draftKey);
      if (!savedDraft) {
        setDraftLoaded(true);
        return;
      }

      const draft = stripFileFieldsFromDraft(JSON.parse(savedDraft));
      if (draft.kycForm) {
        setKycForm((prev) => ({
          ...prev,
          ...draft.kycForm,
          dateOfBirth: toDateInputValue(draft.kycForm.dateOfBirth),
        }));
      }
      if (draft.profileForm) {
        setProfileForm((prev) => ({ ...prev, ...draft.profileForm }));
      }
      if (draft.documentJobs) setDocumentJobs(draft.documentJobs);
      if (draft.documentUrls) setDocumentUrls(prev => ({ ...prev, ...draft.documentUrls }));
      if (draft.bankForm) {
        setBankForm((prev) => ({ ...prev, ...draft.bankForm }));
      }
      if (draft.step && draft.step >= 1 && draft.step <= 4) {
        setStep(draft.step);
      }
    } catch {
      localStorage.removeItem(draftKey);
    } finally {
      setDraftLoaded(true);
    }
  }, [draftKey, setStep]);

  useEffect(() => {
    if (!draftLoaded) return;
    if (step >= 5) {
      localStorage.removeItem(draftKey);
      return;
    }

    const draft = stripFileFieldsFromDraft({
      kycForm,
      profileForm,
      bankForm,
      step,
      documentJobs,
      documentUrls,
    });
    localStorage.setItem(draftKey, JSON.stringify(draft));
  }, [bankForm, draftKey, draftLoaded, kycForm, profileForm, step, documentJobs, documentUrls]);

  useEffect(() => {
    // App bootstraps auth status before this route. Only fetch here for a direct
    // route entry that has not populated the seller flow state yet.
    if (!flowState) dispatch(fetchAuthStatus({ token: onboardingToken }));
  }, [dispatch, flowState, onboardingToken]);

  useEffect(() => {
    if (
      !registeredContact.fullName &&
      !registeredContact.emailAddress &&
      !registeredContact.mobileNumber
    ) {
      return;
    }

    setKycForm((prev) => ({
      ...prev,
      legalName:
        !prev.legalName ||
        (registeredContact.rawFullName !== registeredContact.fullName &&
          prev.legalName === registeredContact.rawFullName)
          ? registeredContact.fullName
          : prev.legalName,
      emailAddress: registeredContact.emailAddress || prev.emailAddress,
      mobileNumber: registeredContact.mobileNumber || prev.mobileNumber,
    }));
    setProfileForm((prev) => ({
      ...prev,
      businessName: clearAutoFilledBusinessName(
        prev.businessName,
        registeredContact,
      ),
      supportEmail: prev.supportEmail || registeredContact.emailAddress || "",
      supportPhone: prev.supportPhone || registeredContact.mobileNumber || "",
    }));
  }, [registeredContact]);

  useEffect(() => {
    if (!accessToken) return;

    let isMounted = true;
    const hydrateSellerOnboarding = async () => {
      try {
        setPageLoading(true);
        const [response, organizationResponse] = await Promise.all([
          apiRequest("GET", ENDPOINTS.auth.me),
          apiRequest("GET", ENDPOINTS.sellers.myOrganizations, { limit: 100 }).catch(() => null),
        ]);
        if (!isMounted) return;

        const user = response?.data || response || {};
        const sellerProfile = user?.sellerProfile || {};
        const kyc = user?.kyc || {};
        const businessAddress = sellerProfile?.businessAddress || {};
        const pickupAddress = sellerProfile?.pickupAddress || {};
        const registrationContact = getRegistrationContact(user);
        const onboarding = user?.onboarding || {};
        const isBankRejected =
          user?.bankVerificationStatus === "rejected" ||
          onboarding?.bankVerificationStatus === "rejected" ||
          sellerProfile?.bankVerificationStatus === "rejected";
        const bankDetails = isBankRejected
          ? {}
          : sellerProfile?.bankDetails || {};
        const kycStatus =
          onboarding?.kycStatus ||
          kyc?.verificationStatus ||
          sellerProfile?.kycStatus;
        const kycDocuments = parseDocumentMap(kyc?.documents || {});
        hydrateAadhaarVerification({
          ...sellerProfile,
          ...kyc,
        });
        hydratePanVerification({
          ...sellerProfile,
          ...kyc,
        });
        const hasSubmittedKyc =
          onboarding?.checklist?.kycSubmitted ||
          ["submitted", "under_review", "verified"].includes(kycStatus);
        const hasCompleteStoredKyc =
          !!kyc?.panNumber &&
          !!kyc?.aadhaarNumber &&
          !!kycDocuments?.panDocumentUrl &&
          !!kycDocuments?.aadhaarFrontUrl &&
          !!kycDocuments?.aadhaarBackUrl;
        const shouldRefreshKyc =
          Boolean(hasSubmittedKyc) &&
          kycStatus !== "rejected" &&
          !hasCompleteStoredKyc;

        setRequiresKycRefresh(shouldRefreshKyc);
        setKycSubmittedApi(
          Boolean(
            hasSubmittedKyc && kycStatus !== "rejected" && !shouldRefreshKyc,
          ),
        );
        setDocumentUrls((prev) => ({
          ...prev,
          panDocumentUrl:
            prev.panDocumentUrl ||
            (changedIdentityNumberRef.current.pan ? "" : kycDocuments?.panDocumentUrl || ""),
          gstCertificateUrl:
            prev.gstCertificateUrl || kycDocuments?.gstCertificateUrl || "",
          aadhaarFrontUrl:
            prev.aadhaarFrontUrl ||
            (changedIdentityNumberRef.current.aadhaar ? "" : kycDocuments?.aadhaarFrontUrl || ""),
          aadhaarBackUrl:
            prev.aadhaarBackUrl ||
            (changedIdentityNumberRef.current.aadhaar ? "" : kycDocuments?.aadhaarBackUrl || ""),
          addressProofUrl:
            prev.addressProofUrl || kycDocuments?.addressProofUrl || "",
          udyogAadhaarDocumentUrl:
            prev.udyogAadhaarDocumentUrl ||
            kycDocuments?.udyogAadhaarDocumentUrl ||
            "",
          bankProofUrl: isBankRejected
            ? ""
            : prev.bankProofUrl || kycDocuments?.bankProofUrl || "",
        }));
        setKycForm((prev) => ({
          ...prev,
          panNumber:
            prev.panNumber ||
            kyc?.panNumber ||
            kyc?.pan_number ||
            sellerProfile?.panNumber ||
            "",
          gstNumber:
            prev.gstNumber || kyc?.gstNumber || sellerProfile?.gstNumber || "",
          aadhaarNumber:
            prev.aadhaarNumber ||
            kyc?.aadhaarNumber ||
            kyc?.aadhaar_number ||
            sellerProfile?.aadhaarNumber ||
            "",
          legalName:
            kyc?.legalName ||
            prev.legalName ||
            registrationContact.fullName ||
            sellerProfile?.legalBusinessName ||
            sellerProfile?.displayName ||
            "",
          emailAddress:
            registrationContact.emailAddress ||
            prev.emailAddress ||
            sellerProfile?.supportEmail ||
            "",
          mobileNumber:
            registrationContact.mobileNumber ||
            prev.mobileNumber ||
            sellerProfile?.supportPhone ||
            "",
          dateOfBirth: toDateInputValue(
            prev.dateOfBirth || sellerProfile?.dateOfBirth,
          ),
        }));
        const storedBusinessName =
          sellerProfile?.businessName || sellerProfile?.legalBusinessName || "";
        const storedBusinessType =
          sellerProfile?.businessType ||
          kyc?.businessType ||
          kyc?.business_type ||
          "";
        setProfileForm((prev) => ({
          ...prev,
          businessType:
            storedBusinessName?.trim() && storedBusinessType
              ? storedBusinessType
              : clearAutoFilledBusinessName(
                    prev.businessName,
                    registrationContact,
                  )?.trim()
                ? prev.businessType
                : "",
          businessName:
            clearAutoFilledBusinessName(
              storedBusinessName,
              registrationContact,
            ) ||
            clearAutoFilledBusinessName(
              prev.businessName,
              registrationContact,
            ) ||
            "",
          gstNumber:
            prev.gstNumber || sellerProfile?.gstNumber || kyc?.gstNumber || "",
          displayName: "",
          legalBusinessName:
            prev.legalBusinessName || sellerProfile?.legalBusinessName || "",
          supportEmail:
            sellerProfile?.supportEmail &&
            (!prev.supportEmail ||
              prev.supportEmail === registrationContact.emailAddress)
              ? sellerProfile.supportEmail
              : prev.supportEmail || "",
          supportPhone:
            sellerProfile?.supportPhone &&
            (!prev.supportPhone ||
              prev.supportPhone === registrationContact.mobileNumber)
              ? sellerProfile.supportPhone
              : prev.supportPhone || "",
          description: prev.description || sellerProfile?.description || "",
          businessWebsite:
            prev.businessWebsite || sellerProfile?.businessWebsite || "",
          udyogAadhaarNumber:
            prev.udyogAadhaarNumber ||
            sellerProfile?.metadata?.udyogAadhaarNumber ||
            sellerProfile?.udyogAadhaarNumber ||
            "",
          primaryContactName: "",
          businessAddressLine1:
            prev.businessAddressLine1 || businessAddress?.line1 || "",
          businessAddressLine2:
            prev.businessAddressLine2 || businessAddress?.line2 || "",
          businessAddressCity:
            prev.businessAddressCity || businessAddress?.city || "",
          businessAddressState:
            prev.businessAddressState || businessAddress?.state || "",
          businessAddressCountry:
            prev.businessAddressCountry || businessAddress?.country || "India",
          businessAddressPostalCode:
            prev.businessAddressPostalCode || businessAddress?.postalCode || "",
          pickupLine1: prev.pickupLine1 || pickupAddress?.line1 || "",
          pickupLine2: prev.pickupLine2 || pickupAddress?.line2 || "",
          pickupCity: prev.pickupCity || pickupAddress?.city || "",
          pickupState: prev.pickupState || pickupAddress?.state || "",
          pickupCountry:
            prev.pickupCountry || pickupAddress?.country || "India",
          pickupPostalCode:
            prev.pickupPostalCode || pickupAddress?.postalCode || "",
        }));
        setBankForm((prev) =>
          isBankRejected
            ? {
                ...prev,
                accountHolderName: "",
                accountNumber: "",
                ifscCode: "",
                bankName: "",
                branchName: "",
              }
            : {
                ...prev,
                accountHolderName:
                  prev.accountHolderName ||
                  bankDetails?.accountHolderName ||
                  "",
                accountNumber:
                  prev.accountNumber || bankDetails?.accountNumber || "",
                ifscCode: prev.ifscCode || bankDetails?.ifscCode || "",
                bankName: prev.bankName || bankDetails?.bankName || "",
                branchName: prev.branchName || bankDetails?.branchName || "",
              },
        );

        if (!isMounted) return;
        const onboardingOrganization = pickOnboardingOrganization(
          unwrapOrganizationList(organizationResponse),
          organizationIdParam ||
            onboarding?.onboardingTargetOrganizationId ||
            user?.onboardingTargetOrganizationId ||
            user?.organization?.id ||
            user?.organization?.organizationId ||
            "",
        );
        if (onboardingOrganization) {
          applyOrganizationToForms(onboardingOrganization);
        }
      } catch (error) {
        toast.error(error?.message || "Unable to load seller account details");
      } finally {
        if (isMounted) {
          setPageLoading(false);
        }
      }
    };

    hydrateSellerOnboarding();
    return () => {
      isMounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, organizationIdParam]);

  useEffect(() => {
    if (!flowState?.sellerProfile && !flowState?.kyc) return;

    const sellerProfile = flowState?.sellerProfile || {};
    const kyc = flowState?.kyc || {};
    const registrationContact = getRegistrationContact(
      flowState,
      seller?.onboardingUser,
    );
    const isBankRejected =
      flowState?.bankVerificationStatus === "rejected" ||
      sellerProfile?.bankVerificationStatus === "rejected";
    const bankDetails = isBankRejected ? {} : sellerProfile?.bankDetails || {};
    const businessAddress = sellerProfile?.businessAddress || {};
    const pickupAddress = sellerProfile?.pickupAddress || {};
    const kycStatus =
      flowState?.kycStatus ||
      kyc?.verificationStatus ||
      sellerProfile?.kycStatus;
    const kycDocuments = parseDocumentMap(kyc?.documents || {});
    hydrateAadhaarVerification({
      ...sellerProfile,
      ...kyc,
    });
    hydratePanVerification({
      ...sellerProfile,
      ...kyc,
    });
    const hasSubmittedKyc =
      flowState?.checklist?.kycSubmitted ||
      ["submitted", "under_review", "verified"].includes(kycStatus);
    const hasCompleteStoredKyc =
      !!kyc?.panNumber &&
      !!kyc?.aadhaarNumber &&
      !!kycDocuments?.panDocumentUrl &&
      !!kycDocuments?.aadhaarFrontUrl &&
      !!kycDocuments?.aadhaarBackUrl;
    const shouldRefreshKyc =
      Boolean(hasSubmittedKyc) &&
      kycStatus !== "rejected" &&
      !hasCompleteStoredKyc;

    setRequiresKycRefresh(shouldRefreshKyc);
    setKycSubmittedApi(
      Boolean(hasSubmittedKyc && kycStatus !== "rejected" && !shouldRefreshKyc),
    );
    setDocumentUrls((prev) => ({
      ...prev,
      panDocumentUrl:
        prev.panDocumentUrl ||
        (changedIdentityNumberRef.current.pan ? "" : kycDocuments?.panDocumentUrl || ""),
      gstCertificateUrl:
        prev.gstCertificateUrl || kycDocuments?.gstCertificateUrl || "",
      aadhaarFrontUrl:
        prev.aadhaarFrontUrl ||
        (changedIdentityNumberRef.current.aadhaar ? "" : kycDocuments?.aadhaarFrontUrl || ""),
      aadhaarBackUrl:
        prev.aadhaarBackUrl ||
        (changedIdentityNumberRef.current.aadhaar ? "" : kycDocuments?.aadhaarBackUrl || ""),
      addressProofUrl:
        prev.addressProofUrl || kycDocuments?.addressProofUrl || "",
      udyogAadhaarDocumentUrl:
        prev.udyogAadhaarDocumentUrl ||
        kycDocuments?.udyogAadhaarDocumentUrl ||
        "",
      bankProofUrl: isBankRejected
        ? ""
        : prev.bankProofUrl || kycDocuments?.bankProofUrl || "",
    }));
    setKycForm((prev) => ({
      ...prev,
      panNumber:
        prev.panNumber ||
        kyc?.panNumber ||
        kyc?.pan_number ||
        sellerProfile?.panNumber ||
        "",
      gstNumber:
        prev.gstNumber || kyc?.gstNumber || sellerProfile?.gstNumber || "",
      aadhaarNumber:
        prev.aadhaarNumber ||
        kyc?.aadhaarNumber ||
        kyc?.aadhaar_number ||
        sellerProfile?.aadhaarNumber ||
        "",
      legalName:
        kyc?.legalName ||
        prev.legalName ||
        registrationContact.fullName ||
        sellerProfile?.legalBusinessName ||
        sellerProfile?.displayName ||
        "",
      emailAddress:
        registrationContact.emailAddress ||
        prev.emailAddress ||
        sellerProfile?.supportEmail ||
        "",
      mobileNumber:
        registrationContact.mobileNumber ||
        prev.mobileNumber ||
        sellerProfile?.supportPhone ||
        "",
      dateOfBirth: toDateInputValue(
        prev.dateOfBirth || sellerProfile?.dateOfBirth,
      ),
    }));
    const storedBusinessName =
      sellerProfile?.businessName || sellerProfile?.legalBusinessName || "";
    const storedBusinessType =
      sellerProfile?.businessType ||
      kyc?.businessType ||
      kyc?.business_type ||
      "";
    setProfileForm((prev) => ({
      ...prev,
      businessType:
        storedBusinessName?.trim() && storedBusinessType
          ? storedBusinessType
          : clearAutoFilledBusinessName(
                prev.businessName,
                registrationContact,
              )?.trim()
            ? prev.businessType
            : "",
      businessName:
        clearAutoFilledBusinessName(storedBusinessName, registrationContact) ||
        clearAutoFilledBusinessName(prev.businessName, registrationContact) ||
        "",
      gstNumber:
        prev.gstNumber || sellerProfile?.gstNumber || kyc?.gstNumber || "",
      displayName: "",
      legalBusinessName:
        prev.legalBusinessName || sellerProfile?.legalBusinessName || "",
      supportEmail:
        sellerProfile?.supportEmail &&
        (!prev.supportEmail ||
          prev.supportEmail === registrationContact.emailAddress)
          ? sellerProfile.supportEmail
          : prev.supportEmail || "",
      supportPhone:
        sellerProfile?.supportPhone &&
        (!prev.supportPhone ||
          prev.supportPhone === registrationContact.mobileNumber)
          ? sellerProfile.supportPhone
          : prev.supportPhone || "",
      description: prev.description || sellerProfile?.description || "",
      businessWebsite:
        prev.businessWebsite || sellerProfile?.businessWebsite || "",
      udyogAadhaarNumber:
        prev.udyogAadhaarNumber ||
        sellerProfile?.metadata?.udyogAadhaarNumber ||
        sellerProfile?.udyogAadhaarNumber ||
        "",
      primaryContactName: "",
      businessAddressLine1:
        prev.businessAddressLine1 || businessAddress?.line1 || "",
      businessAddressLine2:
        prev.businessAddressLine2 || businessAddress?.line2 || "",
      businessAddressCity:
        prev.businessAddressCity || businessAddress?.city || "",
      businessAddressState:
        prev.businessAddressState || businessAddress?.state || "",
      businessAddressCountry:
        prev.businessAddressCountry || businessAddress?.country || "India",
      businessAddressPostalCode:
        prev.businessAddressPostalCode || businessAddress?.postalCode || "",
      pickupLine1: prev.pickupLine1 || pickupAddress?.line1 || "",
      pickupLine2: prev.pickupLine2 || pickupAddress?.line2 || "",
      pickupCity: prev.pickupCity || pickupAddress?.city || "",
      pickupState: prev.pickupState || pickupAddress?.state || "",
      pickupCountry: prev.pickupCountry || pickupAddress?.country || "India",
      pickupPostalCode:
        prev.pickupPostalCode || pickupAddress?.postalCode || "",
    }));
    setBankForm((prev) =>
      isBankRejected
        ? {
            ...prev,
            accountHolderName: "",
            accountNumber: "",
            ifscCode: "",
            bankName: "",
            branchName: "",
          }
        : {
            ...prev,
            accountHolderName:
              prev.accountHolderName || bankDetails?.accountHolderName || "",
            accountNumber:
              prev.accountNumber || bankDetails?.accountNumber || "",
            ifscCode: prev.ifscCode || bankDetails?.ifscCode || "",
            bankName: prev.bankName || bankDetails?.bankName || "",
            branchName: prev.branchName || bankDetails?.branchName || "",
          },
    );
  }, [flowState, seller?.onboardingUser]);

  const hydrateAadhaarVerification = (source = {}) => {
    const verified =
      source?.aadhaarVerified === true || source?.aadhaar_verified === true;
    const number =
      source?.aadhaar_number || source?.aadhaarNumber || kycForm.aadhaarNumber;

    if (!verified || !number) {
      if (
        source?.aadhaarVerified === false ||
        source?.aadhaar_verified === false
      ) {
        setAadhaarVerification({
          verified: false,
          number: "",
          referenceId: "",
          verifiedAt: "",
          testMode: false,
          message: "",
        });
      }
      return;
    }

    setAadhaarVerification({
      verified: true,
      number: String(number).trim(),
      referenceId:
        source?.aadhaarReferenceId || source?.aadhaar_reference_id || "",
      verifiedAt:
        source?.aadhaarVerifiedAt || source?.aadhaar_verified_at || "",
      testMode: false,
      message: "",
    });
  };

  const hydratePanVerification = (source = {}) => {
    const verified =
      source?.panVerified === true || source?.pan_verified === true;
    const number = source?.pan_number || source?.panNumber || kycForm.panNumber;

    if (!verified || !number) {
      if (source?.panVerified === false || source?.pan_verified === false) {
        setPanVerification({
          verified: false,
          number: "",
          verifiedAt: "",
          message: "",
        });
      }
      return;
    }

    setPanVerification({
      verified: true,
      number: String(number).trim().toUpperCase(),
      verifiedAt: source?.panVerifiedAt || source?.pan_verified_at || "",
      message: "",
    });
  };

  useEffect(() => {
    if (!flowState || !draftLoaded) return;
    const rejection =
      flowState.kycStatus === "rejected"
        ? String(
            flowState.kyc?.reviewedAt ||
              flowState.organization?.updatedAt ||
              "rejected",
          )
        : null;
    const newRejection = rejection && rejection !== lastRejectionRef.current;
    lastRejectionRef.current = rejection;
    // Restore once; later status fetches must not move a seller out of an edited step.
    if (stepRestoredRef.current && !newRejection) return;
    stepRestoredRef.current = true;
    const restoreStep = (nextStep) => {
      let savedStep;
      try {
        savedStep = JSON.parse(localStorage.getItem(draftKey) || "null")?.step;
      } catch {}
      const canResumeDraft =
        !newRejection &&
        !editSection &&
        nextStep < 5 &&
        Number.isInteger(savedStep) &&
        savedStep >= 1 &&
        savedStep <= nextStep;
      setStep(canResumeDraft ? savedStep : nextStep);
    };
    if (editSection === "kyc") {
      restoreStep(1);
      return;
    }
    if (editSection === "bank") {
      restoreStep(3);
      return;
    }
    if (editSection === "business") {
      restoreStep(2);
      return;
    }
    const sellerProfile = flowState?.sellerProfile || {};
    const pickupAddress = sellerProfile?.pickupAddress || {};
    const hasStoredBusinessProfile =
      Boolean(
        (
          sellerProfile?.businessName || sellerProfile?.legalBusinessName
        )?.trim(),
      ) &&
      Boolean(sellerProfile?.businessType?.trim()) &&
      Boolean(sellerProfile?.gstNumber?.trim()) &&
      Boolean(sellerProfile?.supportEmail?.trim()) &&
      Boolean(sellerProfile?.supportPhone?.trim()) &&
      Boolean(pickupAddress?.line1?.trim()) &&
      Boolean(pickupAddress?.city?.trim()) &&
      Boolean(pickupAddress?.state?.trim()) &&
      Boolean(pickupAddress?.postalCode?.trim());
    const profileCompleted =
      hasStoredBusinessProfile &&
      (!!flowState?.checklist?.profileCompleted ||
        !!flowState?.requirements?.profile?.completed);
    const bankRejected =
      flowState?.bankVerificationStatus === "rejected" ||
      flowState?.sellerProfile?.bankVerificationStatus === "rejected";
    const bankLinked =
      !bankRejected &&
      (flowState?.checklist?.bankLinked === true ||
        flowState?.bankVerificationStatus === "verified" ||
        flowState?.sellerProfile?.bankVerificationStatus === "verified");
    const kycSubmitted =
      !requiresKycRefresh &&
      (!!flowState?.checklist?.kycSubmitted ||
        ["submitted", "under_review", "verified"].includes(
          flowState?.kycStatus,
        ));
    const statusMeansReview = Boolean(
      flowState?.sellerProfile?.onboardingSubmittedAt,
    );

    setKycSubmittedApi(
      Boolean(kycSubmitted && flowState?.kycStatus !== "rejected"),
    );

    if (!organizationIdParam && flowState?.requiresOnboarding === false) {
      restoreStep(5);
      return;
    }
    if (flowState?.kycStatus === "rejected") {
      const rejectedFields = new Set(
        flowState?.sellerProfile?.kycRejectedFields || flowState?.kycRejectedFields || [],
      );
      restoreStep(
        ["gst", "address", "documents"].some((field) => rejectedFields.has(field))
          ? 2
          : 1,
      );
      return;
    }
    if (requiresKycRefresh) {
      // KYC documents are incomplete (not rejected) - go directly to KYC form
      restoreStep(1);
      return;
    }
    if (statusMeansReview && profileCompleted && kycSubmitted && bankLinked) {
      restoreStep(5);
      return;
    }
    if (bankRejected && profileCompleted && kycSubmitted) {
      restoreStep(3);
      return;
    }
    if (profileCompleted && kycSubmitted && bankLinked) {
      restoreStep(4);
      return;
    }
    if (profileCompleted && kycSubmitted) {
      restoreStep(3);
      return;
    }
    if (kycSubmitted) {
      restoreStep(2);
      return;
    }

    restoreStep(1);
  }, [
    draftLoaded,
    draftKey,
    editSection,
    flowState,
    organizationIdParam,
    requiresKycRefresh,
    setStep,
  ]);

  const monitorDocument = (job) => {
    const cached = documentPollingRef.current.get(job.documentId);
    if (cached) return cached;
    const signal = documentUploadAbortRef.current?.signal;
    const pending = waitForDocument({ documentId: job.documentId, signal,
      readStatus: async documentId => getResponseData(await apiRequest("GET",
        `${ENDPOINTS.sellers.onboardingKyc}/document-uploads/${documentId}`, undefined, "json", onboardingToken, { signal })),
    });
    documentPollingRef.current.set(job.documentId, pending);
    pending.catch(() => documentPollingRef.current.delete(job.documentId));
    return pending;
  };

  // Persist document IDs so reloading does not discard background uploads.
  useEffect(() => {
    if (!draftLoaded || !canAccess || reviewLockedStatusRoute) return;
    let cancelled = false;
    Object.entries(documentJobs).forEach(([fieldName, job]) => {
      if (documentSelectionRef.current[fieldName]) return;
      monitorDocument(job).then(ready => {
        if (cancelled) return;
        documentReferencesRef.current.set(ready.url, ready.documentId);
        setDocumentUrls(prev => prev[job.urlKey] === ready.url ? prev : { ...prev, [job.urlKey]: ready.url });
      }).catch(error => {
        if (cancelled || error.name === 'AbortError') return;
        setDocumentUploadStatus(prev => ({ ...prev, [fieldName]: "Document not accepted" }));
        setKycErrors(prev => ({ ...prev, [fieldName]: error.message }));
        setStep(1);
      });
    });
    return () => { cancelled = true; };
    // Each job is immutable; monitoring is restarted only after restoration/replacement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentJobs, draftLoaded, onboardingToken, canAccess, reviewLockedStatusRoute]);

  if (!canAccess) return <Navigate to="/login" />;

  if (reviewLockedStatusRoute) {
    return <Navigate to={reviewLockedStatusRoute} replace />;
  }

  const setBackendFieldErrors = (details, setErrors) => {
    const nextErrors = {};
    details.forEach((detail) => {
      const field = onboardingErrorField(getBackendDetailField(detail));
      if (field) {
        const message = String(detail.message || "").trim();
        const normalizedMessage = message.toLowerCase();
        const isGstDuplicate = field === "gstNumber" &&
          /already linked|already registered|duplicate|already exists/.test(normalizedMessage);
        const isGstInvalid = field === "gstNumber" &&
          (/^not[_\s-]?valid$/i.test(message) || /invalid|not valid/.test(normalizedMessage));
        const isGenericGstError = field === "gstNumber" &&
          /something went wrong|validation error|invalid value|please try again/.test(normalizedMessage);
        nextErrors[field] = field === "supportEmail"
          ? "Please enter a valid business official email"
          : isGstDuplicate
            ? "This GST number is already registered."
            : isGstInvalid
              ? "Invalid GST number. Please check and try again."
              : isGenericGstError
                ? "This GST number is not valid. Please check and enter a valid GST number."
            : message;
      }
    });
    setErrors((prev) => ({ ...prev, ...nextErrors }));
    if (Object.keys(nextErrors).length > 0) {
      scrollToFirstValidationError(nextErrors);
    }
  };

  const handleOnboardingError = (error, fallbackMessage, currentStep) => {
    const parsed = parseApiError(error, fallbackMessage);
    const { groups, step: errorStep } = routeOnboardingError(
      parsed,
      currentStep,
      getBackendDetailField,
    );
    if (groups[1].length) setBackendFieldErrors(groups[1], setKycErrors);
    const profileDetails = [...groups[2], ...groups[3]];
    if (profileDetails.length)
      setBackendFieldErrors(profileDetails, setProfileErrors);
    setStep(errorStep);
    const gstError = profileDetails.find((detail) =>
      onboardingErrorField(getBackendDetailField(detail)) === "gstNumber",
    );
    const gstMessage = String(gstError?.message || "").trim().toLowerCase();
    const isGstDuplicate = /already linked|already registered|duplicate|already exists/.test(gstMessage);
    const isGstInvalid = gstError &&
      (/^not[_\s-]?valid$/i.test(String(gstError.message || "").trim()) ||
        /invalid|not valid/.test(gstMessage));
    const isGenericGstError = gstError &&
      /something went wrong|validation error|invalid value|please try again/.test(gstMessage);
    toast.error(isGstDuplicate
      ? "This GST number is already registered."
      : isGstInvalid
        ? "Invalid GST number. Please check and try again."
        : isGenericGstError
          ? "This GST number is not valid. Please check and enter a valid GST number."
        : parsed.message);
  };

  const getAadhaarPrefill = (data = {}) =>
    data.prefill ||
    data.aadhaarProfile ||
    data.verificationResponse?.prefill ||
    data.verificationResponse?.aadhaarProfile ||
    {};

  const applyAadhaarPrefill = (prefill = {}) => {
    const legalName = String(
      prefill.legalName || prefill.fullName || "",
    ).trim();
    const dateOfBirth = toDateInputValue(prefill.dateOfBirth);

    if (!legalName && !dateOfBirth) return;

    setKycForm((prev) => ({
      ...prev,
      ...(!prev.legalName && legalName ? { legalName } : {}),
      ...(!prev.dateOfBirth && dateOfBirth ? { dateOfBirth } : {}),
    }));
  };

  const applyAadhaarCachedVerification = async (
    data = {},
    number = "",
    { showToast = true, refreshStatus = true } = {},
  ) => {
    const prefill = getAadhaarPrefill(data);
    applyAadhaarPrefill(prefill);
    setAadhaarVerification({
      verified: true,
      number: number || kycForm.aadhaarNumber.trim(),
      referenceId:
        data.aadhaarReferenceId ||
        data.reference_id ||
        data.referenceId ||
        aadhaarVerification.referenceId ||
        "",
      verifiedAt: data.aadhaarVerifiedAt || new Date().toISOString(),
      testMode: Boolean(
        data.testMode ||
        data.verificationMode === "TEST_MODE" ||
        data.provider === "static",
      ),
      message: data.message || "Aadhaar is already verified.",
    });
    setAadhaarOtpModalOpen(false);
    setAadhaarOtp("");
    setKycErrors((prev) => ({ ...prev, aadhaarNumber: null }));
    if (showToast) {
      toast.success(data.message || "Aadhaar is already verified.");
    }
    if (refreshStatus) {
      await dispatch(fetchAuthStatus({ token: onboardingToken })).unwrap();
    }
  };

  const runAadhaarLocalPrecheck = async ({
    aadhaarNumber,
    referenceId = "",
    showCachedToast = true,
  } = {}) => {
    const response = await dispatch(
      precheckSellerAadhaar({
        aadhaarNumber,
        reference_id: referenceId,
        onboardingToken,
      }),
    ).unwrap();
    const data = getResponseData(response);
    identityPrecheckRef.current.aadhaar = String(aadhaarNumber || "").replace(/\D/g, "");

    if (
      data.aadhaarVerified ||
      data.cached ||
      data.reason === "aadhaar_already_verified"
    ) {
      await applyAadhaarCachedVerification(data, aadhaarNumber, {
        showToast: showCachedToast,
        refreshStatus: showCachedToast,
      });
      return { canProceed: false, data };
    }

    return { canProceed: data.canProceed !== false, data };
  };

  const runPanLocalPrecheck = async ({ panNumber } = {}) => {
    const response = await dispatch(
      precheckSellerPan({
        panNumber,
        onboardingToken,
      }),
    ).unwrap();
    const data = getResponseData(response);
    identityPrecheckRef.current.pan = String(panNumber || "").trim().toUpperCase();

    if (
      data.panVerified ||
      data.cached ||
      data.reason === "pan_already_verified"
    ) {
      setPanVerification({
        verified: true,
        number: String(panNumber || kycForm.panNumber)
          .trim()
          .toUpperCase(),
        verifiedAt: data.panVerifiedAt || new Date().toISOString(),
        message: data.message || "",
      });
      setKycErrors((prev) => ({ ...prev, panNumber: null }));
      return { canProceed: false, data };
    }

    return { canProceed: data.canProceed !== false, data };
  };

  const runIdentityLocalPrechecks = async () => {
    const panNumber = kycForm.panNumber.trim();
    const aadhaarNumber = kycForm.aadhaarNumber.trim();
    const normalizedPan = panNumber.toUpperCase();
    const normalizedAadhaar = aadhaarNumber.replace(/\D/g, "");
    const needsPanPrecheck = PAN_REGEX.test(normalizedPan) && identityPrecheckRef.current.pan !== normalizedPan;
    const needsAadhaarPrecheck = AADHAAR_REGEX.test(normalizedAadhaar) && identityPrecheckRef.current.aadhaar !== normalizedAadhaar;
    const [panPrecheck, aadhaarPrecheck] = await Promise.all([
      needsPanPrecheck ? runPanLocalPrecheck({ panNumber: normalizedPan }) : null,
      needsAadhaarPrecheck ? runAadhaarLocalPrecheck({
        aadhaarNumber: normalizedAadhaar,
        referenceId: aadhaarVerification.referenceId,
        showCachedToast: false,
      }) : null,
    ]);

    if (panPrecheck && !panPrecheck.canProceed && !panPrecheck.data?.panVerified) return false;
    if (PAN_REGEX.test(normalizedPan) && !isPanVerified && !panPrecheck?.data?.panVerified) {
      setKycErrors((prev) => ({ ...prev, panNumber: "Verify PAN before continuing." }));
      toast.error("Verify PAN before continuing.");
      return false;
    }
    if (aadhaarPrecheck && !aadhaarPrecheck.canProceed && !aadhaarPrecheck.data?.aadhaarVerified) return false;

    return true;
  };

  const handleVerifyPan = async () => {
    const number = kycForm.panNumber.trim().toUpperCase();
    const legalName = kycForm.legalName.trim();
    const dateOfBirth = toDateInputValue(kycForm.dateOfBirth);

    if (!PAN_REGEX.test(number)) {
      setKycErrors((prev) => ({
        ...prev,
        panNumber: "PAN format should be like ABCDE1234F",
      }));
      return;
    }
    if (!legalName) {
      setKycErrors((prev) => ({
        ...prev,
        legalName: "Full name is required for PAN verification",
      }));
      toast.error("Enter full name before PAN verification.");
      return;
    }
    if (!dateOfBirth) {
      setKycErrors((prev) => ({
        ...prev,
        dateOfBirth: "Date of birth is required for PAN verification",
      }));
      toast.error("Enter date of birth before PAN verification.");
      return;
    }
    if (dateOfBirth > MAX_DOB_FOR_SELLER) {
      setKycErrors((prev) => ({
        ...prev,
        dateOfBirth: "Seller must be at least 18 years old",
      }));
      toast.error("Seller must be at least 18 years old.");
      return;
    }

    try {
      if (panVerifying || isPanVerified) return;
      setPanVerifying(true);
      const precheck = await runPanLocalPrecheck({ panNumber: number });
      if (!precheck.canProceed) return;

      const response = await dispatch(
        verifySellerPan({
          panNumber: number,
          legalName,
          dateOfBirth,
          onboardingToken,
        }),
      ).unwrap();
      const data = getResponseData(response);
      setPanVerification({
        verified: true,
        number,
        verifiedAt: data.panVerifiedAt || new Date().toISOString(),
        message: data.message || "",
      });
      setKycErrors((prev) => ({ ...prev, panNumber: null }));
      toast.success(data.message || "PAN verified successfully");
      await dispatch(fetchAuthStatus({ token: onboardingToken })).unwrap();
    } catch (error) {
      const parsed = parseApiError(error, "Unable to verify PAN");
      setBackendFieldErrors(parsed.details, setKycErrors);
      toast.error(parsed.message);
    } finally {
      setPanVerifying(false);
    }
  };

  const handleSendAadhaarOtp = async () => {
    const number = kycForm.aadhaarNumber.trim();
    if (!AADHAAR_REGEX.test(number)) {
      setKycErrors((prev) => ({
        ...prev,
        aadhaarNumber:
          "Enter a 12-digit Aadhaar number; all digits cannot be the same.",
      }));
      return;
    }

    try {
      if (aadhaarOtpSending || aadhaarOtpVerifying) return;
      setAadhaarOtpSending(true);
      const precheck = await runAadhaarLocalPrecheck({ aadhaarNumber: number });
      if (!precheck.canProceed) return;

      const response = await dispatch(
        sendSellerAadhaarOtp({
          aadhaarNumber: number,
          onboardingToken,
        }),
      ).unwrap();
      const data = getResponseData(response);
      const referenceId =
        data.reference_id ||
        data.referenceId ||
        data.response?.reference_id ||
        data.response?.referenceId ||
        data.response?.data?.reference_id ||
        data.response?.data?.referenceId ||
        "";

      if (!referenceId) {
        toast.error(
          "Aadhaar OTP reference was not returned. Please try again.",
        );
        return;
      }

      setAadhaarVerification({
        verified: false,
        number,
        referenceId,
        verifiedAt: "",
        testMode: Boolean(
          data.testMode ||
          data.verificationMode === "TEST_MODE" ||
          data.provider === "static",
        ),
        message: data.message || "",
      });
      setAadhaarOtp("");
      setAadhaarOtpModalOpen(true);
      if (
        data.testMode ||
        data.verificationMode === "TEST_MODE" ||
        data.provider === "static"
      ) {
        toast.info(data.message || "TEST_MODE: use OTP 123456");
      } else {
        toast.success(data.message || "Aadhaar OTP sent successfully");
      }
    } catch (error) {
      const parsed = parseApiError(error, "Unable to send Aadhaar OTP");
      setBackendFieldErrors(parsed.details, setKycErrors);
      toast.error(parsed.message);
    } finally {
      setAadhaarOtpSending(false);
    }
  };

  const handleVerifyAadhaarOtp = async () => {
    const otp = aadhaarOtp.trim();
    if (!/^[0-9]{6}$/.test(otp)) {
      toast.error("Enter the 6-digit Aadhaar OTP");
      return;
    }

    try {
      if (aadhaarOtpVerifying) return;
      setAadhaarOtpVerifying(true);
      const precheck = await runAadhaarLocalPrecheck({
        aadhaarNumber: aadhaarVerification.number || kycForm.aadhaarNumber,
        referenceId: aadhaarVerification.referenceId,
      });
      if (!precheck.canProceed) return;

      const response = await dispatch(
        verifySellerAadhaarOtp({
          aadhaarNumber: aadhaarVerification.number || kycForm.aadhaarNumber,
          reference_id: aadhaarVerification.referenceId,
          otp,
          onboardingToken,
        }),
      ).unwrap();
      const data = getResponseData(response);
      applyAadhaarPrefill(getAadhaarPrefill(data));
      setAadhaarVerification({
        verified: true,
        number: aadhaarVerification.number || kycForm.aadhaarNumber.trim(),
        referenceId:
          data.aadhaarReferenceId ||
          data.reference_id ||
          aadhaarVerification.referenceId,
        verifiedAt: data.aadhaarVerifiedAt || new Date().toISOString(),
        testMode: Boolean(
          aadhaarVerification.testMode ||
          data.testMode ||
          data.verificationMode === "TEST_MODE" ||
          data.provider === "static",
        ),
        message: data.message || aadhaarVerification.message || "",
      });
      setAadhaarOtpModalOpen(false);
      setAadhaarOtp("");
      setKycErrors((prev) => ({ ...prev, aadhaarNumber: null }));
      toast.success("Aadhaar verified successfully");
      await dispatch(fetchAuthStatus({ token: onboardingToken })).unwrap();
    } catch (error) {
      const parsed = parseApiError(error, "Unable to verify Aadhaar OTP");
      toast.error(parsed.message);
    } finally {
      setAadhaarOtpVerifying(false);
    }
  };

  const focusAadhaarOtpInput = (index) => {
    aadhaarOtpInputRefs.current[index]?.focus();
    aadhaarOtpInputRefs.current[index]?.select();
  };

  const handleAadhaarOtpDigitChange = (index, value) => {
    const digits = onlyDigits(value, 6);
    if (!digits) {
      setAadhaarOtp((prev) => {
        const chars = prev.padEnd(6, " ").split("");
        chars[index] = " ";
        return chars.join("").replace(/\s/g, "");
      });
      return;
    }

    setAadhaarOtp((prev) => {
      const chars = prev.padEnd(6, " ").split("");
      digits.split("").forEach((digit, offset) => {
        if (index + offset < 6) chars[index + offset] = digit;
      });
      return chars.join("").replace(/\s/g, "");
    });

    focusAadhaarOtpInput(Math.min(index + digits.length, 5));
  };

  const handleAadhaarOtpKeyDown = (index, event) => {
    if (event.key === "Backspace" && !aadhaarOtp[index] && index > 0) {
      event.preventDefault();
      setAadhaarOtp((prev) => {
        const chars = prev.padEnd(6, " ").split("");
        chars[index - 1] = " ";
        return chars.join("").replace(/\s/g, "");
      });
      focusAadhaarOtpInput(index - 1);
    }
    if (event.key === "ArrowLeft" && index > 0) {
      event.preventDefault();
      focusAadhaarOtpInput(index - 1);
    }
    if (event.key === "ArrowRight" && index < 5) {
      event.preventDefault();
      focusAadhaarOtpInput(index + 1);
    }
  };

  const handleAadhaarOtpPaste = (index, event) => {
    event.preventDefault();
    handleAadhaarOtpDigitChange(index, event.clipboardData.getData("text"));
  };

  const onKycChange = (event) => {
    const { name, value } = event.target;
    let normalized = value;
    if (name === "panNumber") normalized = onlyAlphaNumericUpper(value, 10);
    if (name === "gstNumber") normalized = onlyAlphaNumericUpper(value, 15);
    if (name === "aadhaarNumber") normalized = onlyDigits(value, 12);
    if (name === "legalName") {
      normalized = onlyNameCharacters(value, FULL_NAME_MAX_LENGTH);
    }
    if ((name === "panNumber" || name === "aadhaarNumber") && normalized !== kycForm[name]) {
      if (name === "panNumber") changedIdentityNumberRef.current.pan = true;
      if (name === "aadhaarNumber") changedIdentityNumberRef.current.aadhaar = true;
      const fields = name === "panNumber"
        ? [["panDocumentFile", "panDocumentUrl"]]
        : [["aadhaarFrontFile", "aadhaarFrontUrl"], ["aadhaarBackFile", "aadhaarBackUrl"]];
      fields.forEach(([field, url]) => {
        const previous = kycForm[field];
        if (previous) documentUploadsRef.current.delete(previous);
        documentSelectionRef.current[field] = null;
        setDocumentJobs(prev => { const next = { ...prev }; delete next[field]; return next; });
        setKycForm(prev => ({ ...prev, [field]: null }));
        setDocumentUrls(prev => ({ ...prev, [url]: "" }));
        setDocumentUploadStatus(prev => ({ ...prev, [field]: "" }));
      });
    }
    setKycForm((prev) => ({ ...prev, [name]: normalized }));
    if (
      name === "aadhaarNumber" &&
      aadhaarVerification.number &&
      aadhaarVerification.number !== normalized
    ) {
      setAadhaarVerification({
        verified: false,
        number: "",
        referenceId: "",
        verifiedAt: "",
        testMode: false,
        message: "",
      });
    }
    if (
      name === "panNumber" &&
      panVerification.number &&
      panVerification.number !== normalized
    ) {
      setPanVerification({
        verified: false,
        number: "",
        verifiedAt: "",
        message: "",
      });
    }
    setKycErrors((prev) => ({ ...prev, [name]: null }));
  };

  const openDatePicker = () => {
    const input = dateOfBirthRef.current;
    if (!input) return;
    if (typeof input.showPicker === "function") {
      input.showPicker();
      return;
    }
    input.focus();
    input.click();
  };

  const ALLOWED_KYC_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ];

  const ALLOWED_KYC_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "pdf"];

  const isInvalidKycDocumentType = (file) => {
    if (!file) return false;

    const extension = file.name?.split(".").pop()?.toLowerCase();

    return (
      !ALLOWED_KYC_TYPES.includes(file.type) ||
      !ALLOWED_KYC_EXTENSIONS.includes(extension)
    );
  };

  const startDocumentUpload = (file, fieldName, urlKey) => {
    const cached = documentUploadsRef.current.get(file);
    if (cached) return cached;
    documentSelectionRef.current[fieldName] = file;
    setDocumentUploadStatus(prev => ({ ...prev, [fieldName]: "Preparing and uploading…" }));
    const pending = (async () => {
      if (["panDocumentFile", "aadhaarFrontFile", "aadhaarBackFile"].includes(fieldName)) {
        try {
          await validateIdentityDocument(file, fieldName, {
            panNumber: kycForm.panNumber.trim(),
            aadhaarNumber: kycForm.aadhaarNumber.trim(),
          });
        } catch (validationError) {
          const message = String(validationError?.message || "");
          const panReadUncertain = fieldName === "panDocumentFile" &&
            (/PAN number could not be read|Unable to read this document/i.test(message));
          if (!panReadUncertain) throw validationError;
          // Browser OCR is best-effort. Let backend OCR mark unclear PANs for
          // manual review; a readable but mismatching PAN still fails here.
        }
        if (documentSelectionRef.current[fieldName] !== file) {
          throw new Error("Document selection changed. Please retry.");
        }
      }
      const prepared = await prepareDocumentImage(file);
      if (documentSelectionRef.current[fieldName] !== file) throw new Error("Document selection changed. Please retry.");
      const payload = await readFileAsUploadPayload(prepared);
      if (!detectDocumentMimeType(new Uint8Array(await prepared.slice(0, 12).arrayBuffer()))) {
        throw new Error("File content must be a valid JPG, PNG, WEBP or PDF document.");
      }
      const signal = documentUploadAbortRef.current?.signal;
      const response = await apiRequest("POST", `${ENDPOINTS.sellers.onboardingKyc}/document-uploads`,
        { documents: { [urlKey]: payload }, identity: {
          panNumber: PAN_REGEX.test(kycForm.panNumber.trim()) ? kycForm.panNumber.trim() : '',
          aadhaarNumber: AADHAAR_REGEX.test(kycForm.aadhaarNumber.trim()) ? kycForm.aadhaarNumber.trim() : '',
        } }, "json", onboardingToken, { signal });
      const staged = getResponseData(response)?.documents?.[urlKey];
      if (!staged?.documentId) throw new Error("Upload did not return a document ID. Please retry.");
      if (documentSelectionRef.current[fieldName] !== file) throw new Error("Document selection changed. Please retry.");
      const job = { documentId: staged.documentId, urlKey };
      setDocumentJobs(prev => ({ ...prev, [fieldName]: job }));
      const ready = await monitorDocument(job);
      if (documentSelectionRef.current[fieldName] === file) {
        documentReferencesRef.current.set(ready.url, ready.documentId);
        setDocumentUrls(prev => ({ ...prev, [urlKey]: ready.url }));
        setKycErrors(prev => ({ ...prev, [fieldName]: null }));
        if (fieldName === "gstCertificateFile") {
          setBusinessCorrections((previous) => ({ ...previous, gstCertificate: true }));
          setProfileErrors((previous) => ({ ...previous, gstCertificateFile: null }));
        }
        setDocumentUploadStatus(prev => ({ ...prev, [fieldName]: "" }));
      }
      return { documentId: ready.documentId };
    })().catch(error => {
      error.details = [{ field: fieldName, message: error.message }];
      throw error;
    });
    documentUploadsRef.current.set(file, pending);
    pending.catch(error => {
      documentUploadsRef.current.delete(file);
      if (!documentUploadAbortRef.current?.signal.aborted && documentSelectionRef.current[fieldName] === file) {
        setDocumentUploadStatus(prev => ({ ...prev, [fieldName]: "Document not accepted — select a clear matching card to retry" }));
        setKycErrors(prev => ({ ...prev, [fieldName]: error?.message || "Document upload failed" }));
        if (["panDocumentFile", "aadhaarFrontFile", "aadhaarBackFile"].includes(fieldName)) setStep(1);
      }
    });
    return pending;
  };

  const onKycDocumentFileChange = (fieldName) => (event) => {
    const file = event.target.files?.[0] || null;

    if (!file) return;
    documentSelectionRef.current[fieldName] = file;
    setDocumentUploadStatus(prev => ({ ...prev, [fieldName]: "" }));

    // File type validation
    if (isInvalidKycDocumentType(file)) {
      const message = "Only PNG, JPG, JPEG, WEBP or PDF files are allowed";

      setKycForm((prev) => ({
        ...prev,
        [fieldName]: null,
      }));

      setKycErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      event.target.value = "";
      return;
    }

    // File size validation
    if (isDocumentTooLarge(file)) {
      const message = "Document file must be 5 MB or smaller";

      setKycForm((prev) => ({
        ...prev,
        [fieldName]: null,
      }));

      setKycErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      event.target.value = "";
      return;
    }

    // Valid file
    documentSelectionRef.current[fieldName] = file;
    setKycForm((prev) => ({
      ...prev,
      [fieldName]: file,
    }));

    const urlFieldMap = {
      panDocumentFile: "panDocumentUrl",
      aadhaarFrontFile: "aadhaarFrontUrl",
      aadhaarBackFile: "aadhaarBackUrl",
      addressProofFile: "addressProofUrl",
      bankProofFile: "bankProofUrl",
    };

    if (file && urlFieldMap[fieldName]) {
      setDocumentUrls((prev) => ({
        ...prev,
        [urlFieldMap[fieldName]]: "",
      }));
    }

    setKycErrors((prev) => ({
      ...prev,
      [fieldName]: null,
    }));

    setProfileErrors((prev) => ({
      ...prev,
      [fieldName]: null,
    }));

    if (urlFieldMap[fieldName]) startDocumentUpload(file, fieldName, urlFieldMap[fieldName]);
    event.target.value = "";
  };

  const onKycDocumentDrop = (fieldName) => (event) => {
    event.preventDefault();

    const file = event.dataTransfer.files?.[0] || null;

    if (!file) return;
    documentSelectionRef.current[fieldName] = file;
    setDocumentUploadStatus(prev => ({ ...prev, [fieldName]: "" }));

    // File type validation
    if (isInvalidKycDocumentType(file)) {
      const message = "Only PNG, JPG, JPEG, WEBP or PDF files are allowed";

      setKycForm((prev) => ({
        ...prev,
        [fieldName]: null,
      }));

      setKycErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      return;
    }

    // File size validation
    if (isDocumentTooLarge(file)) {
      const message = "Document file must be 5 MB or smaller";

      setKycForm((prev) => ({
        ...prev,
        [fieldName]: null,
      }));

      setKycErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: message,
      }));

      return;
    }

    // Valid file
    documentSelectionRef.current[fieldName] = file;
    setKycForm((prev) => ({
      ...prev,
      [fieldName]: file,
    }));

    const urlFieldMap = {
      panDocumentFile: "panDocumentUrl",
      aadhaarFrontFile: "aadhaarFrontUrl",
      aadhaarBackFile: "aadhaarBackUrl",
      addressProofFile: "addressProofUrl",
      bankProofFile: "bankProofUrl",
    };

    if (urlFieldMap[fieldName]) {
      setDocumentUrls((prev) => ({
        ...prev,
        [urlFieldMap[fieldName]]: "",
      }));
    }

    setKycErrors((prev) => ({
      ...prev,
      [fieldName]: null,
    }));

    setProfileErrors((prev) => ({
      ...prev,
      [fieldName]: null,
    }));
    if (urlFieldMap[fieldName]) startDocumentUpload(file, fieldName, urlFieldMap[fieldName]);
  };

  const onProfileDocumentFileChange = (fieldName, urlFieldName) => (event) => {
    const file = event.target.files?.[0] || null;
    if (isDocumentTooLarge(file)) {
      setProfileForm((prev) => ({ ...prev, [fieldName]: null }));
      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: "Document file must be 5 MB or smaller",
      }));
      setKycErrors((prev) => ({ ...prev, [fieldName]: null }));
      event.target.value = "";
      return;
    }
    setProfileForm((prev) => ({ ...prev, [fieldName]: file }));
    if (file) {
      documentSelectionRef.current[fieldName] = file;
      startDocumentUpload(file, fieldName, urlFieldName);
      setDocumentUrls((prev) => ({ ...prev, [urlFieldName]: "" }));
    }
    setProfileErrors((prev) => ({ ...prev, [fieldName]: null }));
    setKycErrors((prev) => ({ ...prev, [fieldName]: null }));
    event.target.value = "";
  };

  const onProfileDocumentDrop = (fieldName, urlFieldName) => (event) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0] || null;
    if (!file) return;
    if (isDocumentTooLarge(file)) {
      setProfileForm((prev) => ({ ...prev, [fieldName]: null }));
      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: "Document file must be 5 MB or smaller",
      }));
      setKycErrors((prev) => ({ ...prev, [fieldName]: null }));
      return;
    }
    documentSelectionRef.current[fieldName] = file;
    startDocumentUpload(file, fieldName, urlFieldName);
    setProfileForm((prev) => ({ ...prev, [fieldName]: file }));
    setDocumentUrls((prev) => ({ ...prev, [urlFieldName]: "" }));
    setProfileErrors((prev) => ({ ...prev, [fieldName]: null }));
    setKycErrors((prev) => ({ ...prev, [fieldName]: null }));
  };

  const onGstCertificateFileChange = onProfileDocumentFileChange(
    "gstCertificateFile",
    "gstCertificateUrl",
  );
  const onGstCertificateDrop = onProfileDocumentDrop(
    "gstCertificateFile",
    "gstCertificateUrl",
  );
  const onUdyogAadhaarDocumentFileChange = onProfileDocumentFileChange(
    "udyogAadhaarDocumentFile",
    "udyogAadhaarDocumentUrl",
  );
  const onUdyogAadhaarDocumentDrop = onProfileDocumentDrop(
    "udyogAadhaarDocumentFile",
    "udyogAadhaarDocumentUrl",
  );

  const onProfileChange = (event) => {
    const { name, value } = event.target;
    const upperCaseFields = [
      "gstNumber",
      "udyogAadhaarNumber",
      "pickupPostalCode",
      "businessAddressPostalCode",
    ];
    const normalized = upperCaseFields.includes(name)
      ? value.toUpperCase()
      : value;
    let nextValue = normalized;
    if (
      name === "businessName" ||
      name === "displayName" ||
      name === "legalBusinessName"
    ) {
      nextValue = onlyBusinessCharacters(value, BUSINESS_NAME_MAX_LENGTH);
    } else if (name === "primaryContactName") {
      nextValue = onlyNameCharacters(value, PERSON_NAME_MAX_LENGTH);
    } else if (name === "supportEmail") {
      nextValue = sanitizeEmailInput(value);
    } else if (name === "businessWebsite") {
      nextValue = String(value || "")
        .replace(/\s/g, "")
        .slice(0, URL_MAX_LENGTH);
    } else if (name === "gstNumber") {
      nextValue = onlyAlphaNumericUpper(value, 15);
    } else if (name === "udyogAadhaarNumber") {
      nextValue = onlyUdyogAadhaarCharacters(value);
    } else if (name === "supportPhone") {
      nextValue = onlyDigits(value, 10);
    } else if (
      name === "pickupPostalCode" ||
      name === "businessAddressPostalCode"
    ) {
      nextValue = onlyDigits(value, 6);
    }
    if (name === "description") {
      nextValue = value.slice(0, DESCRIPTION_MAX_LENGTH);
    }
    if (name === "businessAddressCity" || name === "pickupCity") {
      nextValue = value.slice(0, CITY_MAX_LENGTH);
    }
    setProfileForm((prev) => {
      const nextForm = {
        ...prev,
        [name]:
          name === "gstNumber"
            ? nextValue
            : name === "udyogAadhaarNumber"
              ? nextValue
              : name === "supportPhone"
                ? nextValue
                : upperCaseFields.includes(name)
                  ? nextValue
                  : nextValue,
      };
      if (name === "businessName") {
        nextForm.legalBusinessName = nextValue;
        nextForm.displayName = nextValue;
      }
      if (pickupSameAsBusiness) {
        nextForm.pickupLine1 = nextForm.businessAddressLine1;
        nextForm.pickupLine2 = nextForm.businessAddressLine2;
        nextForm.pickupCity = nextForm.businessAddressCity;
        nextForm.pickupState = nextForm.businessAddressState;
        nextForm.pickupCountry = nextForm.businessAddressCountry;
        nextForm.pickupPostalCode = nextForm.businessAddressPostalCode;
      }
      return nextForm;
    });
    const isRejectedGst = name === "gstNumber" &&
      (flowState?.sellerProfile?.kycRejectedFields || flowState?.kycRejectedFields || []).includes("gst");
    setProfileErrors((prev) => ({
      ...prev,
      [name]: isRejectedGst ? getGstValidationError(nextValue) || null : null,
    }));
    if (name === "gstNumber") {
      setBusinessCorrections((previous) => ({
        ...previous,
        gstNumber: !getGstValidationError(nextValue),
      }));
    }
    if (name === "gstNumber")
      setKycErrors((prev) => ({ ...prev, gstNumber: null }));
  };

  const handlePickupSameAsBusinessChange = (event) => {
    const checked = event.target.checked;
    setPickupSameAsBusiness(checked);
    if (!checked) return;

    setProfileForm((previous) => ({
      ...previous,
      pickupLine1: previous.businessAddressLine1,
      pickupLine2: previous.businessAddressLine2,
      pickupCity: previous.businessAddressCity,
      pickupState: previous.businessAddressState,
      pickupCountry: previous.businessAddressCountry,
      pickupPostalCode: previous.businessAddressPostalCode,
    }));
  };

  const onAddressSelectChange =
    (field, resetFields = []) =>
    (event) => {
      const { value } = event.target;
      setProfileForm((prev) => ({
        ...prev,
        [field]: value,
        ...resetFields.reduce(
          (result, childField) => ({ ...result, [childField]: "" }),
          {},
        ),
        ...(pickupSameAsBusiness && field.startsWith("businessAddress")
          ? {
              pickupLine1:
                field === "businessAddressLine1" ? value : prev.businessAddressLine1,
              pickupLine2:
                field === "businessAddressLine2" ? value : prev.businessAddressLine2,
              pickupCity:
                field === "businessAddressCity" ? value : prev.businessAddressCity,
              pickupState:
                field === "businessAddressState" ? value : prev.businessAddressState,
              pickupCountry:
                field === "businessAddressCountry" ? value : prev.businessAddressCountry,
              pickupPostalCode:
                field === "businessAddressPostalCode" ? value : prev.businessAddressPostalCode,
            }
          : {}),
      }));
      setProfileErrors((prev) => ({
        ...prev,
        [field]: null,
        ...resetFields.reduce(
          (result, childField) => ({ ...result, [childField]: null }),
          {},
        ),
      }));
    };
  const onBankChange = (event) => {
    const { name, value } = event.target;
    let normalized = name === "ifscCode" ? value.toUpperCase() : value;
    if (name === "ifscCode") {
      normalized = onlyAlphaNumericUpper(value, 11);
    }
    if (name === "accountNumber") {
      normalized = onlyDigits(value, 18);
      setAccountNumberConfirmation("");
    }
    if (name === "accountHolderName") {
      normalized = value.replace(/[^A-Za-z0-9 .,&'()/-]/g, "").slice(0, 180);
    }
    if (name === "bankName") {
      normalized = onlyBankNameCharacters(value, 120);
    }
    if (name === "branchName") {
      normalized = onlyBranchCharacters(value, 120);
    }
    setBankForm((prev) => ({ ...prev, [name]: normalized }));
    setProfileErrors((prev) => ({ ...prev, [name]: null }));
  };

  const scrollToFirstValidationError = (errors, attempt = 0) => {
    const errorFields = Object.keys(errors || {});
    if (!errorFields.length || typeof document === "undefined") return;

    // Wait for React to render the error message before measuring the field.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const explicitRefs = {
          dateOfBirth: dateOfBirthRef,
          gstNumber: gstNumberRef,
          description: descriptionRef,
        };
        const fields = errorFields
          .map((fieldName) => ({
            field:
              explicitRefs[fieldName]?.current ||
              document.querySelector(
                `[data-onboarding-field="${fieldName}"]`,
              ) ||
              document.querySelector(`[name="${fieldName}"]`) ||
              document.getElementById(fieldName),
          }))
          .filter(({ field }) => field)
          .sort((left, right) => {
            if (left.field === right.field) return 0;
            const position = left.field.compareDocumentPosition(right.field);
            return position &
              document.defaultView.Node.DOCUMENT_POSITION_FOLLOWING
              ? -1
              : 1;
          });
        const field = fields[0]?.field;
        if (!field) {
          if (attempt < 5) {
            setTimeout(
              () => scrollToFirstValidationError(errors, attempt + 1),
              150,
            );
          }
          return;
        }

        const scrollContainer = field.closest?.(".kyc-content-scroll");
        if (scrollContainer) {
          const fieldTop = field.getBoundingClientRect().top;
          const containerTop = scrollContainer.getBoundingClientRect().top;
          const targetTop =
            scrollContainer.scrollTop + fieldTop - containerTop - 24;
          scrollContainer.scrollTo({
            top: Math.max(0, targetTop),
            behavior: "smooth",
          });
        } else {
          field.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        const focusTarget = field.matches?.("input, select, textarea")
          ? field
          : field.querySelector?.(
              "input:not([type='hidden']), select, textarea",
            );
        if (focusTarget && focusTarget.type !== "file") {
          focusTarget.focus({ preventScroll: true });
        }
      });
    });
  };

  const validateKyc = (fieldName) => {
    const errors = {};
    const dateOfBirth = toDateInputValue(kycForm.dateOfBirth);
    for (const key of ["panDocumentFile", "aadhaarFrontFile", "aadhaarBackFile"]) {
      if (documentUploadStatus[key]?.startsWith("Document not accepted")) {
        errors[key] = kycErrors[key] || "Upload a clear matching identity card.";
      }
    }
    if (!kycForm.legalName.trim()) errors.legalName = "Legal name is required";
    else if (kycForm.legalName.trim().length > FULL_NAME_MAX_LENGTH)
      errors.legalName = `Full name cannot be more than ${FULL_NAME_MAX_LENGTH} characters`;
    else if (!PERSON_NAME_REGEX.test(kycForm.legalName.trim()))
      errors.legalName =
        "Legal name can contain only letters, spaces, dot, apostrophe, or hyphen";
    if (!kycForm.mobileNumber.trim()) {
      errors.mobileNumber = "Mobile number is required";
    } else if (!/^[0-9]{10,15}$/.test(kycForm.mobileNumber.trim())) {
      errors.mobileNumber = "Mobile number must be 10 to 15 digits";
    }
    if (!kycForm.emailAddress.trim()) {
      errors.emailAddress = "Email address is required";
    } else if (!isValidEmailAddress(kycForm.emailAddress)) {
      errors.emailAddress = "Email address is invalid";
    }
    if (!dateOfBirth) {
      errors.dateOfBirth = "Date of birth is required";
    } else if (dateOfBirth > MAX_DOB_FOR_SELLER) {
      errors.dateOfBirth = "Seller must be at least 18 years old";
    }
    if (!kycForm.panNumber.trim()) {
      errors.panNumber = "PAN number is required";
    } else if (!/^[A-Z0-9]{10}$/.test(kycForm.panNumber.trim())) {
      errors.panNumber = "PAN must be 10 letters/numbers without spaces";
    } else if (!PAN_REGEX.test(kycForm.panNumber.trim())) {
      errors.panNumber = "PAN format should be like ABCDE1234F";
    } else if (!isPanVerified) {
      errors.panNumber = "Verify PAN before continuing.";
    }
    if (!kycForm.panDocumentFile && !documentUrls.panDocumentUrl && !documentJobs.panDocumentFile)
      errors.panDocumentFile = "PAN document is required";
    if (!kycForm.aadhaarNumber.trim()) {
      errors.aadhaarNumber = "Aadhaar number is required";
    } else if (!AADHAAR_REGEX.test(kycForm.aadhaarNumber.trim())) {
      errors.aadhaarNumber =
        "Enter a 12-digit Aadhaar number; all digits cannot be the same.";
    } else if (AADHAAR_OTP_UI_ENABLED && !isAadhaarVerified) {
      errors.aadhaarNumber = "Verify Aadhaar OTP before continuing.";
    }
    if (!kycForm.aadhaarFrontFile && !documentUrls.aadhaarFrontUrl && !documentJobs.aadhaarFrontFile)
      errors.aadhaarFrontFile = "Aadhaar front image is required";
    if (!kycForm.aadhaarBackFile && !documentUrls.aadhaarBackUrl && !documentJobs.aadhaarBackFile)
      errors.aadhaarBackFile = "Aadhaar back image is required";
    if (fieldName) {
      setKycErrors((prev) => ({
        ...prev,
        [fieldName]: errors[fieldName] || null,
      }));
      return !errors[fieldName];
    }
    setKycErrors(errors);
    if (Object.keys(errors).length > 0) {
      scrollToFirstValidationError(errors);
    }
    return Object.keys(errors).length === 0;
  };

  const getDocumentUploadValue = async (file, existingUrl, identityField) => {
    if (!(file instanceof File || file instanceof Blob)) {
      const savedJob = identityField && documentJobs[identityField];
      if (savedJob) {
        const ready = await monitorDocument(savedJob);
        return { documentId: ready.documentId };
      }
      const documentId = documentReferencesRef.current.get(existingUrl);
      return documentId ? { documentId } : existingUrl || null;
    }
    const pending = documentUploadsRef.current.get(file);
    if (pending) return pending;
    const keys = { panDocumentFile: "panDocumentUrl", aadhaarFrontFile: "aadhaarFrontUrl",
      aadhaarBackFile: "aadhaarBackUrl", addressProofFile: "addressProofUrl", bankProofFile: "bankProofUrl",
      gstCertificateFile: "gstCertificateUrl", udyogAadhaarDocumentFile: "udyogAadhaarDocumentUrl" };
    const fieldName = Object.keys(keys).find(key => kycForm[key] === file || profileForm[key] === file);
    if (fieldName) return startDocumentUpload(file, fieldName, keys[fieldName]);
    throw new Error("Unknown document field. Please select the document again.");
  };

  const buildKycPayload = async ({
    includeGstCertificate = false,
    includeBusinessType = false,
  } = {}) => ({
    panNumber: kycForm.panNumber.trim(),
    gstNumber: profileForm.gstNumber.trim() || kycForm.gstNumber.trim(),
    aadhaarNumber: kycForm.aadhaarNumber.trim(),
    legalName: kycForm.legalName.trim(),
    ...(includeBusinessType && profileForm.businessType
      ? { businessType: profileForm.businessType }
      : {}),
    dateOfBirth: toDateInputValue(kycForm.dateOfBirth),
    documents: await (async () => {
      const entries = await Promise.all([
        ["panDocumentUrl", getDocumentUploadValue(kycForm.panDocumentFile, documentUrls.panDocumentUrl, "panDocumentFile")],
        ...(includeGstCertificate ? [["gstCertificateUrl", getDocumentUploadValue(profileForm.gstCertificateFile, documentUrls.gstCertificateUrl)]] : []),
        ["aadhaarFrontUrl", getDocumentUploadValue(kycForm.aadhaarFrontFile, documentUrls.aadhaarFrontUrl, "aadhaarFrontFile")],
        ["aadhaarBackUrl", getDocumentUploadValue(kycForm.aadhaarBackFile, documentUrls.aadhaarBackUrl, "aadhaarBackFile")],
        ["addressProofUrl", getDocumentUploadValue(kycForm.addressProofFile, documentUrls.addressProofUrl)],
        ["udyogAadhaarDocumentUrl", getDocumentUploadValue(profileForm.udyogAadhaarDocumentFile, documentUrls.udyogAadhaarDocumentUrl)],
        ["bankProofUrl", getDocumentUploadValue(kycForm.bankProofFile, documentUrls.bankProofUrl)],
      ].map(async ([key, promise]) => [key, await promise]));
      return Object.fromEntries(entries);
    })(),
  });

  const buildProfilePayload = ({ includeBankDetails = false } = {}) => {
    const legalBusinessName = profileForm.businessName.trim();
    const payload = {
      ...(bankOrganizationId ? { organizationId: bankOrganizationId } : {}),
      submitOnboarding: false,
      businessName: legalBusinessName,
      displayName: legalBusinessName,
      legalBusinessName,
      description: profileForm.description.trim(),
      supportEmail: getResolvedSupportEmail(),
      supportPhone: getResolvedSupportPhone(),
      businessType: profileForm.businessType,
      gstNumber: profileForm.gstNumber.trim(),
      businessWebsite: profileForm.businessWebsite.trim(),
      metadata: {
        udyogAadhaarNumber: getUdyogAadhaarPayloadValue(
          profileForm.udyogAadhaarNumber,
        ),
      },
      businessAddress: {
        line1: profileForm.businessAddressLine1.trim(),
        line2: profileForm.businessAddressLine2.trim(),
        city: profileForm.businessAddressCity.trim(),
        state: profileForm.businessAddressState.trim(),
        country: profileForm.businessAddressCountry.trim() || "India",
        postalCode: profileForm.businessAddressPostalCode.trim(),
      },
      pickupAddress: {
        line1: profileForm.pickupLine1.trim(),
        line2: profileForm.pickupLine2.trim(),
        city: profileForm.pickupCity.trim(),
        state: profileForm.pickupState.trim(),
        country: profileForm.pickupCountry.trim() || "India",
        postalCode: profileForm.pickupPostalCode.trim(),
      },
      // billingAddress: use business address when filled, otherwise fall back to pickup address
      billingAddress: {
        line1: (
          profileForm.businessAddressLine1 || profileForm.pickupLine1
        ).trim(),
        line2: (
          profileForm.businessAddressLine2 || profileForm.pickupLine2
        ).trim(),
        city: (
          profileForm.businessAddressCity || profileForm.pickupCity
        ).trim(),
        state: (
          profileForm.businessAddressState || profileForm.pickupState
        ).trim(),
        country: (
          profileForm.businessAddressCountry ||
          profileForm.pickupCountry ||
          "India"
        ).trim(),
        postalCode: (
          profileForm.businessAddressPostalCode || profileForm.pickupPostalCode
        ).trim(),
      },
    };

    if (kycForm.panNumber.trim()) payload.panNumber = kycForm.panNumber.trim();
    if (kycForm.aadhaarNumber.trim()) {
      payload.aadhaarNumber = kycForm.aadhaarNumber.trim();
    }
    if (toDateInputValue(kycForm.dateOfBirth)) {
      payload.dateOfBirth = toDateInputValue(kycForm.dateOfBirth);
    }
    if (includeBankDetails) {
      payload.bankDetails = {
        accountHolderName: bankForm.accountHolderName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        ifscCode: bankForm.ifscCode.trim(),
        bankName: bankForm.bankName.trim(),
        branchName: bankForm.branchName.trim(),
      };
    }

    return payload;
  };

  const buildOrganizationPayload = async () => {
    const legalBusinessName = profileForm.businessName.trim();
    const billingAddress = {
      line1: (
        profileForm.businessAddressLine1 || profileForm.pickupLine1
      ).trim(),
      line2: (
        profileForm.businessAddressLine2 || profileForm.pickupLine2
      ).trim(),
      city: (profileForm.businessAddressCity || profileForm.pickupCity).trim(),
      state: (
        profileForm.businessAddressState || profileForm.pickupState
      ).trim(),
      country: (
        profileForm.businessAddressCountry ||
        profileForm.pickupCountry ||
        "India"
      ).trim(),
      postalCode: (
        profileForm.businessAddressPostalCode || profileForm.pickupPostalCode
      ).trim(),
    };
    const pickupAddress = {
      line1: profileForm.pickupLine1.trim(),
      line2: profileForm.pickupLine2.trim(),
      city: profileForm.pickupCity.trim(),
      state: profileForm.pickupState.trim(),
      country: profileForm.pickupCountry.trim() || "India",
      postalCode: profileForm.pickupPostalCode.trim(),
    };

    return {
      legalBusinessName,
      storeDisplayName: legalBusinessName,
      businessType: profileForm.businessType,
      description: profileForm.description.trim() || null,
      supportEmail: getResolvedSupportEmail(),
      supportPhone: getResolvedSupportPhone(),
      gstin: profileForm.gstNumber.trim(),
      pan: kycForm.panNumber.trim(),
      aadhaarNumber: kycForm.aadhaarNumber.trim(),
      dateOfBirth: toDateInputValue(kycForm.dateOfBirth),
      businessWebsite: profileForm.businessWebsite.trim() || null,
      documents: {
        panDocumentUrl: await getDocumentUploadValue(
          kycForm.panDocumentFile,
          documentUrls.panDocumentUrl,
        ),
        gstCertificateUrl: await getDocumentUploadValue(
          profileForm.gstCertificateFile,
          documentUrls.gstCertificateUrl,
        ),
        aadhaarFrontUrl: await getDocumentUploadValue(
          kycForm.aadhaarFrontFile,
          documentUrls.aadhaarFrontUrl,
        ),
        aadhaarBackUrl: await getDocumentUploadValue(
          kycForm.aadhaarBackFile,
          documentUrls.aadhaarBackUrl,
        ),
        addressProofUrl: await getDocumentUploadValue(
          kycForm.addressProofFile,
          documentUrls.addressProofUrl,
        ),
        udyogAadhaarDocumentUrl: await getDocumentUploadValue(
          profileForm.udyogAadhaarDocumentFile,
          documentUrls.udyogAadhaarDocumentUrl,
        ),
        bankProofUrl: await getDocumentUploadValue(
          kycForm.bankProofFile,
          documentUrls.bankProofUrl,
        ),
      },
      metadata: {
        udyogAadhaarNumber: getUdyogAadhaarPayloadValue(
          profileForm.udyogAadhaarNumber,
        ),
      },
      bankDetails: {
        accountHolderName: bankForm.accountHolderName.trim(),
        accountNumber: bankForm.accountNumber.trim(),
        ifscCode: bankForm.ifscCode.trim().toUpperCase(),
        bankName: bankForm.bankName.trim(),
        branchName: bankForm.branchName.trim(),
      },
      billingAddress,
      businessAddress: billingAddress,
      pickupAddress,
      returnAddress: pickupAddress,
      taxSettings: {
        gstin: profileForm.gstNumber.trim(),
        pan: kycForm.panNumber.trim(),
        state: billingAddress.state || pickupAddress.state,
      },
      invoiceSettings: {
        invoicePrefix: "INV",
        state: billingAddress.state || pickupAddress.state,
      },
      payoutSettings: {
        payoutSchedule: "weekly",
      },
    };
  };

  const saveOrganizationFromOnboarding = async () => {
    if (!accessToken) return null;
    const payload = await buildOrganizationPayload();
    let organizationId =
      getOrganizationId(targetOrganization) ||
      organizationIdParam ||
      flowState?.onboardingTargetOrganizationId ||
      flowState?.organization?.id ||
      flowState?.organization?.organizationId ||
      "";

    if (!organizationId) {
      const organizationResponse = await apiRequest(
        "GET",
        ENDPOINTS.sellers.myOrganizations,
        { limit: 100 },
      ).catch(() => null);
      const onboardingOrganization = pickOnboardingOrganization(
        unwrapOrganizationList(organizationResponse),
        organizationIdParam,
      );
      organizationId = getOrganizationId(onboardingOrganization);
    }

    const response = organizationId
      ? await apiRequest(
          "PATCH",
          ENDPOINTS.sellers.myOrganization(organizationId),
          payload,
        )
      : await apiRequest("POST", ENDPOINTS.sellers.myOrganizations, payload);
    const organization = response?.data?.data || response?.data || response;
    if (organization?.id || organization?.organizationId) {
      setTargetOrganization(organization);
    }
    return organization;
  };

  const validateProfile = (fieldName) => {
    const errors = {};
    if (!profileForm.businessType.trim())
      errors.businessType = "Business type is required";
    if (!profileForm.businessName.trim())
      errors.businessName = "Legal business name is required";
    else if (profileForm.businessName.trim().length > BUSINESS_NAME_MAX_LENGTH)
      errors.businessName = `Legal business name cannot be more than ${BUSINESS_NAME_MAX_LENGTH} characters`;
    else if (!BUSINESS_NAME_REGEX.test(profileForm.businessName.trim()))
      errors.businessName =
        "Legal business name can contain only letters and spaces";
    if (!profileForm.description.trim()) {
      errors.description = "Description is required";
    } else if (
      profileForm.description.trim().length < DESCRIPTION_MIN_LENGTH ||
      profileForm.description.trim().length > DESCRIPTION_MAX_LENGTH
    ) {
      errors.description = `Description must be ${DESCRIPTION_MIN_LENGTH}–${DESCRIPTION_MAX_LENGTH} characters`;
    } else {
      const wordCount = profileForm.description.trim().split(/\s+/).length;

      if (wordCount < 5) {
        errors.description = "Description must contain at least 5 words";
      }
    }
    const gstError = getGstValidationError(profileForm.gstNumber);
    if (gstError) errors.gstNumber = gstError;
    if (!profileForm.gstCertificateFile && !documentUrls.gstCertificateUrl)
      errors.gstCertificateFile = "GST certificate is required";

    if (!kycForm.addressProofFile && !documentUrls.addressProofUrl)
      errors.addressProofFile = "Address proof document is required";
    const supportEmail = profileForm.supportEmail.trim();
    const supportPhone = profileForm.supportPhone.trim();
    if (!supportEmail)
      errors.supportEmail = "Business official email is required";
    else if (!isValidEmailAddress(supportEmail))
      errors.supportEmail = "Please enter a valid business official email";
    if (!supportPhone)
      errors.supportPhone = "Business phone number is required";
    else if (!/^[6-9][0-9]{9}$/.test(supportPhone))
      errors.supportPhone =
        "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9";
    if (
      !isBlankUdyogAadhaarNumber(profileForm.udyogAadhaarNumber) &&
      !UDYOG_AADHAAR_REGEX.test(profileForm.udyogAadhaarNumber.trim())
    )
      errors.udyogAadhaarNumber =
        "Udhyog Aadhaar number should start with UDYAM-";
    if (profileForm.businessWebsite.trim().length > URL_MAX_LENGTH)
      errors.businessWebsite = `Website URL cannot exceed ${URL_MAX_LENGTH} characters`;
    else if (
      profileForm.businessWebsite.trim() &&
      !URL_REGEX.test(profileForm.businessWebsite.trim())
    )
      errors.businessWebsite = "Website must start with http:// or https://";
    const pickupLine1 = profileForm.pickupLine1.trim();
    if (!pickupLine1) errors.pickupLine1 = "Pickup address line 1 is required";
    else if (
      pickupLine1.length < 5 ||
      pickupLine1.length > ADDRESS_LINE_MAX_LENGTH
    )
      errors.pickupLine1 = "Pickup address line 1 must be 5–120 characters";
    else if (!ADDRESS_LINE_REGEX.test(pickupLine1))
      errors.pickupLine1 =
        "Use letters, numbers, spaces, and common address punctuation";

    const pickupLine2 = profileForm.pickupLine2.trim();
    if (pickupLine2.length > ADDRESS_LINE_MAX_LENGTH)
      errors.pickupLine2 =
        "Pickup address line 2 must be 120 characters or fewer";
    else if (pickupLine2 && !ADDRESS_LINE_2_REGEX.test(pickupLine2))
      errors.pickupLine2 = "Enter a valid address with at least one letter";

    if (!profileForm.pickupCountry.trim())
      errors.pickupCountry = "Pickup country is required";
    if (!profileForm.pickupCity.trim())
      errors.pickupCity = "Pickup city is required";
    else if (
      profileForm.pickupCity.trim().length < CITY_MIN_LENGTH ||
      profileForm.pickupCity.trim().length > CITY_MAX_LENGTH
    )
      errors.pickupCity = `Pickup city must be ${CITY_MIN_LENGTH}–${CITY_MAX_LENGTH} characters`;
    if (!profileForm.pickupState.trim())
      errors.pickupState = "Pickup state is required";
    if (!profileForm.pickupPostalCode.trim())
      errors.pickupPostalCode = "Pickup postal code is required";
    else if (!POSTAL_CODE_REGEX.test(profileForm.pickupPostalCode.trim()))
      errors.pickupPostalCode = "Enter a valid 6-digit Indian PIN code";
    const businessAddressLine1 = profileForm.businessAddressLine1.trim();
    if (!businessAddressLine1)
      errors.businessAddressLine1 = "Business address line 1 is required";
    else if (
      businessAddressLine1.length < 5 ||
      businessAddressLine1.length > ADDRESS_LINE_MAX_LENGTH
    )
      errors.businessAddressLine1 =
        "Business address line 1 must be 5–120 characters";
    else if (!ADDRESS_LINE_REGEX.test(businessAddressLine1))
      errors.businessAddressLine1 =
        "Use letters, numbers, spaces, and common address punctuation";

    const businessAddressLine2 = profileForm.businessAddressLine2.trim();
    if (businessAddressLine2.length > ADDRESS_LINE_MAX_LENGTH)
      errors.businessAddressLine2 =
        "Business address line 2 must be 120 characters or fewer";
    else if (
      businessAddressLine2 &&
      !ADDRESS_LINE_2_REGEX.test(businessAddressLine2)
    )
      errors.businessAddressLine2 =
        "Enter a valid address with at least one letter";

    if (!profileForm.businessAddressCountry.trim())
      errors.businessAddressCountry = "Business country is required";
    if (!profileForm.businessAddressState.trim())
      errors.businessAddressState = "Business state is required";
    if (!profileForm.businessAddressCity.trim())
      errors.businessAddressCity = "Business city is required";
    else if (
      profileForm.businessAddressCity.trim().length < CITY_MIN_LENGTH ||
      profileForm.businessAddressCity.trim().length > CITY_MAX_LENGTH
    )
      errors.businessAddressCity = `Business city must be ${CITY_MIN_LENGTH}–${CITY_MAX_LENGTH} characters`;
    if (!profileForm.businessAddressPostalCode.trim()) {
      errors.businessAddressPostalCode = "Business postal code is required";
    } else if (
      !POSTAL_CODE_REGEX.test(profileForm.businessAddressPostalCode.trim())
    ) {
      errors.businessAddressPostalCode =
        "Enter a valid 6-digit Indian PIN code";
    }
    if (fieldName) {
      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: errors[fieldName] || null,
      }));
      return !errors[fieldName];
    }
    setProfileErrors(errors);
    if (Object.keys(errors).length > 0) {
      scrollToFirstValidationError(errors);
    }
    return Object.keys(errors).length === 0;
  };

  const submitKycStep = async (event) => {
    event.preventDefault();
    if (!validateKyc()) return;
    setPageLoadingMessage("Submitting KYC and loading business details...");
    setPageLoading(true);
    try {
      let save = kycSavePromiseRef.current;
      if (!save) {
        setProfileForm((prev) => ({
          ...prev,
          gstNumber: prev.gstNumber || kycForm.gstNumber,
        }));
        save = (async () => {
          try {
            const localIdentityOk = await runIdentityLocalPrechecks();
            if (!localIdentityOk) return false;
            const kycPayload = await buildKycPayload();
            const kycResponse = await dispatch(submitSellerKyc(kycPayload)).unwrap();
            const uploadedDocuments = unwrapKycDocuments(kycResponse);
            if (Object.keys(uploadedDocuments).length) {
              setDocumentUrls((prev) => ({ ...prev, ...uploadedDocuments }));
            }
            setKycSubmittedApi(true);
            setRequiresKycRefresh(false);
            return true;
          } catch (error) {
            handleOnboardingError(error, "Unable to submit KYC details", 1);
            return false;
          } finally {
            kycSavePromiseRef.current = null;
          }
        })();
        kycSavePromiseRef.current = save;
      }

      if (await save) setStep(2);
    } finally {
      setPageLoading(false);
    }
  };

  const submitBusinessStep = async (event) => {
    event.preventDefault();
    if (businessSaveInFlightRef.current) return;
    if (!validateProfile()) {
      setStep(2);
      return;
    }
    businessSaveInFlightRef.current = true;
    try {
      setPageLoadingMessage("Saving business details...");
      setPageLoading(true);
      // Wait for the initial background KYC save, then validate the current
      // identity/business payload before allowing the seller to reach Bank Details.
      if (kycSavePromiseRef.current) {
        const initialKycSaveReady = await kycSavePromiseRef.current;
        if (!initialKycSaveReady) return;
      }
      const localIdentityOk = await runIdentityLocalPrechecks();
      if (!localIdentityOk) return;
      const kycPayload = await buildKycPayload({
        includeGstCertificate: true,
        includeBusinessType: true,
      });
      const kycResponse = await dispatch(submitSellerKyc(kycPayload)).unwrap();
      const uploadedDocuments = unwrapKycDocuments(kycResponse);
      if (Object.keys(uploadedDocuments).length) {
        setDocumentUrls((prev) => ({ ...prev, ...uploadedDocuments }));
      }
      setKycSubmittedApi(true);
      setRequiresKycRefresh(false);
      await dispatch(
        updateSellerOnboardingProfile(buildProfilePayload()),
      ).unwrap();
      setStep(3);
    } catch (error) {
      handleOnboardingError(error, "Unable to save business details", 2);
    } finally {
      businessSaveInFlightRef.current = false;
      setPageLoading(false);
    }
  };

  const validateBankDetails = (fieldName) => {
    const errors = {};
    if (!bankForm.accountHolderName.trim())
      errors.accountHolderName = "Account holder name is required";
    else if (bankForm.accountHolderName.trim().length > 180)
      errors.accountHolderName =
        "Account holder name cannot be more than 180 characters";
    else if (!BANK_HOLDER_NAME_REGEX.test(bankForm.accountHolderName.trim()))
      errors.accountHolderName =
        "Enter the account holder name as registered with the bank";

    if (!bankForm.accountNumber.trim()) {
      errors.accountNumber = "Account number is required";
    } else if (!BANK_ACCOUNT_REGEX.test(bankForm.accountNumber.trim())) {
      errors.accountNumber =
        "Enter a valid account number (9–18 digits), e.g. 123456789012";
    } else if (/^0+$/.test(bankForm.accountNumber.trim())) {
      errors.accountNumber = "Account number cannot contain only zeros";
    }
    if (!bankForm.ifscCode.trim()) {
      errors.ifscCode = "IFSC code is required";
    } else if (!IFSC_REGEX.test(bankForm.ifscCode.trim())) {
      errors.ifscCode = "Enter a valid IFSC code, e.g. ABCD0123456";
    }
    if (!bankForm.bankName.trim()) {
      errors.bankName = "Bank name is required";
    } else if (bankForm.bankName.trim().length < BANK_NAME_MIN_LENGTH) {
      errors.bankName = `Bank name must be at least ${BANK_NAME_MIN_LENGTH} characters`;
    } else if (!BANK_NAME_REGEX.test(bankForm.bankName.trim())) {
      errors.bankName = "Bank name can contain only letters and spaces";
    }
    if (!bankForm.branchName.trim())
      errors.branchName = "Branch name is required";
    else if (!BRANCH_NAME_REGEX.test(bankForm.branchName.trim()))
      errors.branchName =
        "Branch name can contain only letters, numbers, spaces, and basic punctuation";
    if (!kycForm.bankProofFile && !documentUrls.bankProofUrl)
      errors.bankProofFile = "Bank proof document is required";
    if (fieldName) {
      setProfileErrors((prev) => ({
        ...prev,
        [fieldName]: errors[fieldName] || null,
      }));
      return !errors[fieldName];
    }
    if (Object.keys(errors).length > 0) {
      setProfileErrors((prev) => ({ ...prev, ...errors }));
      scrollToFirstValidationError(errors);
      return false;
    }
    return true;
  };

  const checkBankVerification = async () => {
    if (
      bankChecking ||
      isOnboardingLoading ||
      !canCheckBankDestination(bankForm)
    )
      return;
    const signature = bankSignatureRef.current;
    setBankChecking(true);
    try {
      const response = await dispatch(
        fetchSellerBankVerification({
          ...(bankOrganizationId ? { organizationId: bankOrganizationId } : {}),
          bankDetails: bankForm,
        }),
      ).unwrap();
      const data = response?.data?.data || response?.data || response;
      if (signature === bankSignatureRef.current)
        setBankVerification({ ...data, signature });
      if (data.status === "verified") toast.success(data.message);
    } catch (error) {
      toast.error(error.message || "Unable to check bank verification");
    } finally {
      setBankChecking(false);
    }
  };

  const submitBankStep = async (event) => {
    event.preventDefault();
    if (isOnboardingLoading || bankChecking) return;
    if (!validateBankDetails()) return;
    if (
      !bankVerified &&
      accountNumberConfirmation !== bankForm.accountNumber.trim()
    ) {
      setProfileErrors((prev) => ({
        ...prev,
        accountNumberConfirmation: "Account numbers must match",
      }));
      return;
    }
    try {
      setPageLoadingMessage("Saving bank details and proof...");
      setPageLoading(true);
      if (kycForm.bankProofFile) {
        const kycPayload = await buildKycPayload({
          includeGstCertificate: true,
          includeBusinessType: true,
        });
        const kycResponse = await dispatch(
          submitSellerKyc(kycPayload),
        ).unwrap();
        const uploadedDocuments = unwrapKycDocuments(kycResponse);
        if (!uploadedDocuments.bankProofUrl) {
          throw new Error("Bank proof could not be saved. Please try again.");
        }
        setDocumentUrls((prev) => ({ ...prev, ...uploadedDocuments }));
        setKycForm((prev) => ({ ...prev, bankProofFile: null }));
      }
      const payload = buildProfilePayload({ includeBankDetails: true });
      await dispatch(updateSellerOnboardingProfile(payload)).unwrap();
      if (organizationIdParam) await saveOrganizationFromOnboarding();
      const signature = bankSignatureRef.current;
      const response = await dispatch(
        bankReadyForSubmission
          ? fetchSellerBankVerification({
              ...(bankOrganizationId
                ? { organizationId: bankOrganizationId }
                : {}),
              bankDetails: bankForm,
            })
          : submitSellerBankForManualReview({
              ...(bankOrganizationId
                ? { organizationId: bankOrganizationId }
                : {}),
              bankDetails: bankForm,
              ...(documentUrls.bankProofUrl ? { bankProofUrl: documentUrls.bankProofUrl } : {}),
            }),
      ).unwrap();
      const verification = response?.data?.data || response?.data || response;
      if (signature !== bankSignatureRef.current) return;
      setBankVerification({ ...verification, signature });
      const readyForReview = verification.status === "verified" ||
        (verification.mode === "manual" && verification.status === "review_required" &&
          verification.stage === "manual_submitted");
      if (!readyForReview) {
        toast.info(verification.message || "Bank verification is pending");
        return;
      }
      if (verification.status !== "verified") toast.info(verification.message);
      await dispatch(fetchAuthStatus({ token: onboardingToken })).unwrap();
      setStep(4);
    } catch (error) {
      handleOnboardingError(error, "Unable to save bank details", 3);
    } finally {
      setPageLoading(false);
    }
  };

  const submitFinalOnboarding = async () => {
    if (!kycSubmittedApi && !validateKyc()) {
      setStep(1);
      return;
    }
    if (!validateProfile()) {
      setStep(2);
      return;
    }
    if (!validateBankDetails()) {
      setStep(3);
      return;
    }
    const bankStatusResponse = await dispatch(
      fetchSellerBankVerification({
        ...(bankOrganizationId ? { organizationId: bankOrganizationId } : {}),
        bankDetails: bankForm,
      }),
    )
      .unwrap()
      .catch(() => null);
    const bankStatus =
      bankStatusResponse?.data?.data ||
      bankStatusResponse?.data ||
      bankStatusResponse;
    const bankCanSubmit = bankStatus?.status === "verified" ||
      (bankStatus?.mode === "manual" && bankStatus.status === "review_required" &&
        bankStatus.stage === "manual_submitted");
    if (!bankCanSubmit) {
      toast.error("Submit your bank proof for admin review before submitting onboarding");
      setStep(3);
      return;
    }
    const shouldSubmitKyc =
      !kycSubmittedApi ||
      Boolean(profileForm.gstCertificateFile) ||
      Boolean(profileForm.udyogAadhaarDocumentFile) ||
      Boolean(kycForm.bankProofFile) ||
      Boolean(kycForm.addressProofFile);
    try {
      setPageLoadingMessage("Submitting your onboarding for review...");
      setPageLoading(true);
      const localIdentityOk = await runIdentityLocalPrechecks();
      if (!localIdentityOk) return;
      if (shouldSubmitKyc) {
        const kycPayload = await buildKycPayload({
          includeGstCertificate: true,
        });
        const kycResponse = await dispatch(
          submitSellerKyc(kycPayload),
        ).unwrap();
        const uploadedDocuments = unwrapKycDocuments(kycResponse);
        if (Object.keys(uploadedDocuments).length) {
          setDocumentUrls((prev) => ({ ...prev, ...uploadedDocuments }));
        }
        setKycSubmittedApi(true);
        setRequiresKycRefresh(false);
      }
      const payload = buildProfilePayload({ includeBankDetails: true });
      await dispatch(updateSellerOnboardingProfile(payload)).unwrap();
      await saveOrganizationFromOnboarding();
      await dispatch(
        updateSellerOnboardingProfile({
          ...payload,
          submitOnboarding: true,
        }),
      ).unwrap();
      await dispatch(fetchAuthStatus({ token: onboardingToken })).unwrap();
      localStorage.removeItem(draftKey);
      setStep(5);
      toast.success("Onboarding submitted for approval");
      navigate(AUTH_ROUTES.ONBOARDING_COMPLETE, { replace: true });
    } catch (error) {
      handleOnboardingError(error, "Unable to submit business profile", 4);
    } finally {
      setPageLoading(false);
    }
  };

  const stepRejections =
    flowState?.organization?.stepRejections ||
    flowState?.sellerProfile?.metadata?.stepRejections ||
    {};
  const rejectedBusinessFields = new Set(
    flowState?.sellerProfile?.kycRejectedFields || flowState?.kycRejectedFields || [],
  );
  const unresolvedBusinessRejections = [
    ...((rejectedBusinessFields.has("gst") || stepRejections.gst) &&
    !(businessCorrections.gstNumber && businessCorrections.gstCertificate)
      ? ["GST number and GST certificate"]
      : []),
    ...(rejectedBusinessFields.has("address") || stepRejections.address ? ["business address"] : []),
    ...(rejectedBusinessFields.has("documents") || stepRejections.documents ? ["business documents"] : []),
  ];
  const businessRejectionMessage = unresolvedBusinessRejections.length
    ? `${[...new Set(unresolvedBusinessRejections)].join(" and ")} need updates.`
    : (editSection === "business" && rejectedBusinessFields.size === 0 &&
      !stepRejections.gst && !stepRejections.address && !stepRejections.documents
      ? flowState?.organization?.rejectionReason ||
        flowState?.sellerProfile?.organizationRejectionReason ||
        flowState?.kycRejectionReason ||
        flowState?.sellerProfile?.kycRejectionReason ||
        flowState?.sellerProfile?.rejectionReason ||
        ""
      : "");

  if (
    step === 5 &&
    editSection !== "kyc" &&
    editSection !== "business" &&
    editSection !== "bank"
  ) {
    return <Navigate to={getSellerStatusRoute(flowState)} replace />;
  }

  return (
    <>
      <ReviewImagePreviewModal
        document={reviewImagePreview}
        onClose={() => setReviewImagePreview(null)}
      />
      <BankProofGuidanceModal
        open={showBankProofGuidance}
        onClose={() => setShowBankProofGuidance(false)}
      />
      {AADHAAR_OTP_UI_ENABLED &&
        aadhaarOtpModalOpen &&
        createPortal(
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-4">
            <div className="w-full max-w-md rounded-[2px] bg-white p-5 shadow-xl">
              <div className="mb-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold text-[#082f91]">
                    Verify Aadhaar OTP
                  </h2>
                  <p className="mt-1 text-sm text-[#64748b]">
                    Enter the OTP sent to the Aadhaar-linked mobile number.
                  </p>
                </div>
                {aadhaarVerification.testMode ? (
                  <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                    TEST_MODE
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => setAadhaarOtpModalOpen(false)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#64748b] transition hover:bg-slate-100"
                  aria-label="Close Aadhaar OTP modal"
                >
                  <X size={18} />
                </button>
              </div>
              <label className="admin-label">6-Digit OTP</label>
              <input
                className="admin-input h-12 pl-[0.35em] text-center font-mono text-[20px] font-semibold tracking-[0.35em] text-[#082f91] placeholder:tracking-normal"
                value={aadhaarOtp}
                onChange={(event) =>
                  setAadhaarOtp(onlyDigits(event.target.value, 6))
                }
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="000000"
                autoFocus
              />
              {aadhaarVerification.testMode ? (
                <div className="mt-3 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                  {aadhaarVerification.message || "TEST_MODE: use OTP 123456"}
                </div>
              ) : null}
              <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleSendAadhaarOtp}
                  disabled={aadhaarOtpSending || aadhaarOtpVerifying}
                  className="admin-btn-secondary justify-center sm:min-w-[120px]"
                >
                  {aadhaarOtpSending ? "Sending..." : "Resend"}
                </button>
                <button
                  type="button"
                  onClick={handleVerifyAadhaarOtp}
                  disabled={aadhaarOtpVerifying}
                  className="admin-btn-primary justify-center sm:min-w-[150px]"
                >
                  {aadhaarOtpVerifying ? "Verifying..." : "Verify OTP"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
      <div className="relative min-h-[calc(100vh-96px)]">
        <OnboardingPageLoader
          visible={isOnboardingLoading}
          message={pageLoadingMessage}
        />
        <OnboardingScreen step={step}>
          {step === 0 && (
            <div className={ONBOARDING_CARD_CLASS}>
              <button
                type="button"
                className={PRIMARY_BUTTON_CLASS}
                onClick={() => setStep(1)}
              >
                Start KYC Verification
              </button>
            </div>
          )}

          {step === 1 && (
            <form
              onSubmit={submitKycStep}
              noValidate
              onBlurCapture={(event) => {
                if (event.target.name) validateKyc(event.target.name);
              }}
              className={ONBOARDING_CARD_CLASS}
            >
              <OnboardingSection number="01" title="Personal Information">
                <div className="grid w-full grid-cols-1 gap-x-5 gap-y-6   md:grid-cols-2">
                  {/* Full Name */}
                  <div>
                    <label
                      htmlFor="legalName"
                      className="text-[#484555] font-medium font-inter text-base"
                    >
                      Full Name{" "}
                      <span className="text-red-500" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <input
                      id="legalName"
                      aria-required="true"
                      name="legalName"
                      placeholder="e.g. John Doe"
                      className={STEP_ONE_INPUT_CLASS}
                      value={kycForm.legalName}
                      onChange={onKycChange}
                      maxLength={FULL_NAME_MAX_LENGTH}
                      aria-describedby="legalName-count legalName-error"
                      aria-invalid={Boolean(kycErrors.legalName)}
                      data-has-value={Boolean(kycForm.legalName)}
                    />
                    <p
                      id="legalName-count"
                      className="mt-1 text-right text-xs text-[#6b7280]"
                    >
                      {kycForm.legalName.length} / {FULL_NAME_MAX_LENGTH}{" "}
                      characters
                    </p>
                    {kycErrors.legalName && (
                      <p id="legalName-error" className={ERROR_CLASS}>
                        {kycErrors.legalName}
                      </p>
                    )}
                  </div>

                  {/* Date of Birth */}
                  <div>
                    <div className="relative">
                      <label
                        htmlFor="dateOfBirth"
                        className="text-[#484555] font-medium font-inter text-base"
                      >
                        Date of Birth{" "}
                        <span className="text-red-500" aria-hidden="true">
                          *
                        </span>
                      </label>
                      <div
                        className={`${DATE_FIELD_CLASS} flex items-center justify-between gap-3 ${
                          kycForm.dateOfBirth
                            ? "text-[#111827]"
                            : "text-[#9a96a6]"
                        }`}
                        data-has-value={Boolean(kycForm.dateOfBirth)}
                        onClick={openDatePicker}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            openDatePicker();
                          }
                        }}
                      >
                        <span>
                          {kycForm.dateOfBirth
                            ? formatDateForDisplay(kycForm.dateOfBirth)
                            : "mm/dd/yyyy"}
                        </span>
                        <button
                          type="button"
                          className="flex h-6 w-6 items-center justify-center rounded-full text-[#082f91] transition hover:bg-[#eef2ff]"
                          onClick={(event) => {
                            event.stopPropagation();
                            openDatePicker();
                          }}
                          aria-label="Open date picker"
                        >
                          <FaCalendarAlt className="shrink-0 text-[18px]" />
                        </button>
                      </div>
                      <input
                        ref={dateOfBirthRef}
                        id="dateOfBirth"
                        aria-required="true"
                        name="dateOfBirth"
                        type="date"
                        className="pointer-events-none absolute inset-0 h-[40px] w-full opacity-0"
                        value={toDateInputValue(kycForm.dateOfBirth)}
                        max={MAX_DOB_DATE}
                        onChange={onKycChange}
                        aria-label="Date of Birth"
                      />
                    </div>
                    {kycErrors.dateOfBirth && (
                      <p className={ERROR_CLASS}>{kycErrors.dateOfBirth}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="mobileNumber"
                      className="text-[#484555] font-medium font-inter text-base"
                    >
                      Mobile Number{" "}
                      <span className="text-red-500" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <div className="relative">
                    <input
                      id="mobileNumber"
                      aria-required="true"
                      name="mobileNumber"
                      type="tel"
                      className={`${STEP_ONE_INPUT_CLASS} bg-[#f5f1eb] ${mobileNumberVerified ? 'pr-28' : ''}`}
                      value={kycForm.mobileNumber}
                      readOnly
                      aria-readonly="true"
                      data-has-value={Boolean(kycForm.mobileNumber)}
                    />
                    {mobileNumberVerified && (
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center gap-1 text-xs font-semibold text-green-700">
                        <CheckCircle2 size={16} aria-hidden="true" /> Verified
                      </span>
                    )}
                    </div>
                    {kycErrors.mobileNumber && (
                      <p className={ERROR_CLASS}>{kycErrors.mobileNumber}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="emailAddress"
                      className="text-[#484555] font-medium font-inter text-base"
                    >
                      Email Address{" "}
                      <span className="text-red-500" aria-hidden="true">
                        *
                      </span>
                    </label>
                    <input
                      id="emailAddress"
                      aria-required="true"
                      name="emailAddress"
                      type="email"
                      className={`${STEP_ONE_INPUT_CLASS} bg-[#f5f1eb]`}
                      value={kycForm.emailAddress}
                      readOnly
                      aria-readonly="true"
                      data-has-value={Boolean(kycForm.emailAddress)}
                    />
                    {kycErrors.emailAddress && (
                      <p className={ERROR_CLASS}>{kycErrors.emailAddress}</p>
                    )}
                  </div>
                </div>
              </OnboardingSection>

              <OnboardingSection number="02" title="Identity Number">
                <div className="mt-8 grid w-full grid-cols-1 gap-x-5 gap-y-6 md:grid-cols-2">
                  {/* PAN Number */}
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="font-inter text-base font-medium text-[#484555]">
                        PAN Number <span className="text-red-500">*</span>
                      </label>
                      {/* {isPanVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
                          <CheckCircle2 size={14} />
                          Verified
                        </span>
                      ) : null} */}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="panNumber"
                        name="panNumber"
                        placeholder="ABCDE1122F"
                        className={STEP_ONE_INPUT_CLASS}
                        value={kycForm.panNumber}
                        onChange={onKycChange}
                        maxLength={10}
                        pattern="[A-Za-z0-9]{10}"
                        required
                        data-has-value={Boolean(kycForm.panNumber)}
                      />
                      <button
                        type="button"
                        onClick={handleVerifyPan}
                        disabled={
                          panVerifying ||
                          isPanVerified ||
                          !PAN_REGEX.test(panNumber)
                        }
                        className="admin-btn-secondary h-[26px] justify-center whitespace-nowrap px-2 text-[13px] sm:w-[150px]"
                      >
                        {panVerifying
                          ? "Verifying..."
                          : isPanVerified
                            ? "Verified"
                            : "Verify PAN"}
                      </button>
                    </div>
                    {/* <CharacterLimitHint
                      value={kycForm.panNumber}
                      maxLength={10}
                    /> */}
                    {kycErrors.panNumber && (
                      <p className={ERROR_CLASS}>{kycErrors.panNumber}</p>
                    )}
                    {/* {!isPanVerified && PAN_REGEX.test(panNumber) && (
                      <p className="mt-1 text-xs text-[#6b7280]">
                        Verify PAN before final KYC submission.
                      </p>
                    )} */}
                  </div>

                  {/* Aadhaar Number */}
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <label className="font-inter text-base font-medium text-[#484555]">
                        Aadhaar Number <span className="text-red-500">*</span>
                      </label>
                      {/* {isAadhaarVerified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-1 text-[11px] font-semibold text-green-700">
                          <CheckCircle2 size={14} />
                          Verified
                        </span>
                      ) : null} */}
                    </div>

                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        id="aadhaarNumber"
                        name="aadhaarNumber"
                        placeholder="1234 5678 9012"
                        className={STEP_ONE_INPUT_CLASS}
                        value={kycForm.aadhaarNumber}
                        onChange={onKycChange}
                        inputMode="numeric"
                        pattern="[0-9]{12}"
                        maxLength={12}
                        required
                        data-has-value={Boolean(kycForm.aadhaarNumber)}
                      />
                      {AADHAAR_OTP_UI_ENABLED && (
                        <button
                          type="button"
                          onClick={handleSendAadhaarOtp}
                          disabled={
                            aadhaarOtpSending ||
                            isAadhaarVerified ||
                            !AADHAAR_REGEX.test(aadhaarNumber)
                          }
                          className="admin-btn-secondary h-[26px] justify-center whitespace-nowrap px-2 text-[13px] sm:w-[150px]"
                        >
                          {aadhaarOtpSending
                            ? "Sending..."
                            : isAadhaarVerified
                              ? "Verified"
                              : aadhaarVerification.referenceId
                                ? "Resend OTP"
                                : "Verify OTP"}
                        </button>
                      )}
                    </div>
                    {/* <CharacterLimitHint
                      value={kycForm.aadhaarNumber}
                      maxLength={12}
                    /> */}
                    {kycErrors.aadhaarNumber && (
                      <p className={ERROR_CLASS}>{kycErrors.aadhaarNumber}</p>
                    )}
                    {/* {!isAadhaarVerified &&
                      AADHAAR_REGEX.test(aadhaarNumber) && (
                        <p className="mt-1 text-xs text-[#6b7280]">
                          Verify Aadhaar with OTP before final KYC submission.
                        </p>
                      )} */}
                    {AADHAAR_OTP_UI_ENABLED &&
                    aadhaarVerification.testMode &&
                    aadhaarVerification.referenceId &&
                    !isAadhaarVerified ? (
                      <p className="mt-1 inline-flex rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-700">
                        TEST_MODE: use OTP 123456
                      </p>
                    ) : null}
                  </div>
                </div>
              </OnboardingSection>

              <OnboardingSection number="03" title="Identity Documents">
                <div className="mt-8 grid w-full grid-cols-1 gap-x-5 gap-y-6 md:grid-cols-2">
                  <DocumentUploadField
                    id="aadhaarFrontFile"
                    label="Upload Aadhaar Front Image"
                    required
                    file={kycForm.aadhaarFrontFile}
                    existingUrl={documentUrls.aadhaarFrontUrl}
                    error={kycErrors.aadhaarFrontFile}
                    accept={KYC_IMAGE_ACCEPT}
                    onDrop={onKycDocumentDrop("aadhaarFrontFile")}
                    onChange={onKycDocumentFileChange("aadhaarFrontFile")}
                    emptyText="Drag Aadhaar front image here"
                  />

                  <DocumentUploadField
                    id="aadhaarBackFile"
                    label="Upload Aadhaar Back Image"
                    required
                    file={kycForm.aadhaarBackFile}
                    existingUrl={documentUrls.aadhaarBackUrl}
                    error={kycErrors.aadhaarBackFile}
                    accept={KYC_IMAGE_ACCEPT}
                    onDrop={onKycDocumentDrop("aadhaarBackFile")}
                    onChange={onKycDocumentFileChange("aadhaarBackFile")}
                    emptyText="Drag Aadhaar back image here"
                  />

                  <div className="md:col-span-2">
                    <DocumentUploadField
                      id="panDocumentFile"
                      label="Upload PAN Document"
                      required
                      file={kycForm.panDocumentFile}
                      existingUrl={documentUrls.panDocumentUrl}
                      error={kycErrors.panDocumentFile}
                      accept={KYC_DOCUMENT_ACCEPT}
                      onDrop={onKycDocumentDrop("panDocumentFile")}
                      onChange={onKycDocumentFileChange("panDocumentFile")}
                      emptyText="Drag PAN file here"
                    />
                  </div>
                </div>
              </OnboardingSection>

              <OnboardingActions>
                <div className="flex w-full flex-col-reverse gap-3 sm:flex-row sm:items-start sm:justify-start sm:gap-4">
                  <button
                    disabled={isOnboardingLoading}
                    className={PRIMARY_BUTTON_CLASS}
                    type="submit"
                  >
                    {isOnboardingLoading
                      ? "Submitting..."
                      : "Continue to Business Details"}
                  </button>
                </div>
              </OnboardingActions>
            </form>
          )}

          {step === 2 && (
            <form
              onSubmit={submitBusinessStep}
              noValidate
              onBlurCapture={(event) => {
                if (event.target.name) validateProfile(event.target.name);
              }}
              className={ONBOARDING_CARD_CLASS}
            >
              {editSection === "business" && businessRejectionMessage && (
                <div
                  role="alert"
                  className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
                >
                  Business details need updates: {businessRejectionMessage}
                </div>
              )}
              <OnboardingSection number="01" title="Business Details">
                <div className="grid w-full grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
                  <div>
                    <OnboardingSelect
                      name="businessType"
                      label="Business Type"
                      value={profileForm.businessType}
                      options={businessTypes.options}
                      onChange={onProfileChange}
                      loading={businessTypes.loading}
                      error={businessTypes.error}
                      required
                    />
                    {profileErrors.businessType && (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.businessType}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
                      Legal Business Name {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="businessName"
                      placeholder="Legal Business Name"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.businessName}
                      onChange={onProfileChange}
                      maxLength={BUSINESS_NAME_MAX_LENGTH}
                      required
                    />
                    {/* <CharacterLimitHint
                      value={profileForm.businessName}
                      maxLength={BUSINESS_NAME_MAX_LENGTH}
                    /> */}
                    {profileErrors.businessName && (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.businessName}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
                      GST Number {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      ref={gstNumberRef}
                      name="gstNumber"
                      placeholder="GST Number"
                      className={`${STEP_ONE_INPUT_CLASS}${profileErrors.gstNumber ? " border-red-500 ring-1 ring-red-300" : ""}`}
                      value={profileForm.gstNumber}
                      onChange={onProfileChange}
                      maxLength={15}
                      required
                    />
                    {!profileErrors.gstNumber &&
                      !profileForm.gstNumber.trim() && (
                        <p className="mt-1 text-xs text-[#7a7488]">
                          Example: {GST_EXAMPLE}
                        </p>
                      )}
                    {/* <CharacterLimitHint
                      value={profileForm.gstNumber}
                      maxLength={15}
                    /> */}
                    {profileErrors.gstNumber && (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.gstNumber}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
                      Business Official Email {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="supportEmail"
                      placeholder="Business official email"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.supportEmail}
                      onChange={onProfileChange}
                      onBlur={() => validateProfile("supportEmail")}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      maxLength={180}
                      pattern="^[^\s@]+@[^\s@]+\.[^\s@]+$"
                      required
                    />
                    {/* <CharacterLimitHint
                      value={profileForm.supportEmail}
                      maxLength={180}
                    /> */}
                    {profileErrors.supportEmail ? (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.supportEmail}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-[#8a93a5]">
                        Used for organization support, invoices, and business
                        communication. Login still uses your seller account
                        email.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
                      Business Phone Number {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="supportPhone"
                      placeholder="Business phone number"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.supportPhone}
                      onChange={onProfileChange}
                      inputMode="numeric"
                      pattern="[6-9][0-9]{9}"
                      maxLength={10}
                      required
                    />
                    {/* <CharacterLimitHint
                      value={profileForm.supportPhone}
                      maxLength={10}
                    /> */}
                    {profileErrors.supportPhone && (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.supportPhone}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
                      Udhyog Aadhaar Number (Optional)
                    </label>
                    <input
                      name="udyogAadhaarNumber"
                      placeholder="UDYAM-XX-00-0000000"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.udyogAadhaarNumber}
                      onChange={onProfileChange}
                      maxLength={19}
                    />
                    {/* <CharacterLimitHint
                      value={profileForm.udyogAadhaarNumber}
                      maxLength={19}
                    /> */}
                    {profileErrors.udyogAadhaarNumber && (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.udyogAadhaarNumber}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
                      Business Website (Optional)
                    </label>
                    <input
                      name="businessWebsite"
                      maxLength={URL_MAX_LENGTH}
                      placeholder="https://example.com"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.businessWebsite}
                      onChange={onProfileChange}
                    />
                    {/* <CharacterLimitHint
                      value={profileForm.businessWebsite}
                      maxLength={URL_MAX_LENGTH}
                    /> */}
                    {profileErrors.businessWebsite && (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.businessWebsite}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className={ONBOARDING_FIELD_LABEL_CLASS}>
                      Description {STEP_ONE_REQUIRED}
                    </label>
                    <textarea
                      ref={descriptionRef}
                      data-onboarding-field="description"
                      name="description"
                      minLength={DESCRIPTION_MIN_LENGTH}
                      maxLength={DESCRIPTION_MAX_LENGTH}
                      aria-describedby="description-count"
                      placeholder="Business Description"
                      className="admin-input block min-h-[96px] resize-y !pt-4 !pb-3 text-[14px] font-medium leading-5 text-[#111827] placeholder:font-normal placeholder:text-[#9a96a6]"
                      value={profileForm.description}
                      onChange={onProfileChange}
                      required
                    />
                    <div
                      id="description-count"
                      className="mt-[6px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]"
                    >
                      <span>
                        {(profileForm.description || "").length >=
                        DESCRIPTION_MAX_LENGTH
                          ? `Maximum limit of ${DESCRIPTION_MAX_LENGTH} characters reached.`
                          : `Use ${DESCRIPTION_MIN_LENGTH}–${DESCRIPTION_MAX_LENGTH} characters and at least 5 words.`}
                      </span>
                      <span>
                        {(profileForm.description || "").length} /{" "}
                        {DESCRIPTION_MAX_LENGTH}
                      </span>
                    </div>
                    {profileErrors.description && (
                      <p className={BUSINESS_FIELD_ERROR_CLASS}>
                        {profileErrors.description}
                      </p>
                    )}
                  </div>

                  <OnboardingGridDivider
                    number="02"
                    title="Business Documents"
                  />

                  <div className="col-span-full grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    <DocumentUploadField
                      id="gstCertificateFile"
                      label="Upload GST Certificate"
                      required
                      file={profileForm.gstCertificateFile}
                      existingUrl={documentUrls.gstCertificateUrl}
                      error={profileErrors.gstCertificateFile || (editSection === "business" && rejectedBusinessFields.has("gst") && !businessCorrections.gstCertificate ? "Admin requested a corrected GST certificate." : "")}
                      accept={KYC_DOCUMENT_ACCEPT}
                      onDrop={onGstCertificateDrop}
                      onChange={onGstCertificateFileChange}
                      emptyText="Drag GST certificate here"
                    />

                    <DocumentUploadField
                      id="addressProofFile"
                      label="Upload Address Proof"
                      required
                      file={kycForm.addressProofFile}
                      existingUrl={documentUrls.addressProofUrl}
                      error={profileErrors.addressProofFile}
                      accept={KYC_DOCUMENT_ACCEPT}
                      onDrop={onKycDocumentDrop("addressProofFile")}
                      onChange={onKycDocumentFileChange("addressProofFile")}
                      emptyText="Upload PAN card or business licence as address proof (must match your GST Certificate address)"
                    />

                    <DocumentUploadField
                      id="udyogAadhaarDocumentFile"
                      label="Upload Udhyog Aadhaar Document"
                      file={profileForm.udyogAadhaarDocumentFile}
                      existingUrl={documentUrls.udyogAadhaarDocumentUrl}
                      error={profileErrors.udyogAadhaarDocumentFile}
                      accept={KYC_DOCUMENT_ACCEPT}
                      onDrop={onUdyogAadhaarDocumentDrop}
                      onChange={onUdyogAadhaarDocumentFileChange}
                      emptyText="Drag Udhyog Aadhaar document here"
                    />
                  </div>

                  <OnboardingGridDivider number="03" title="Business Address" />
                  <div className="md:col-span-2">
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Business Address Line 1 {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      aria-describedby="businessAddressLine1-count"
                      name="businessAddressLine1"
                      placeholder="Business Address Line 1"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.businessAddressLine1}
                      onChange={onProfileChange}
                      maxLength={ADDRESS_LINE_MAX_LENGTH}
                      required
                    />
                    <div
                      id="businessAddressLine1-count"
                      className="mt-[6px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]"
                    >
                      <span>
                        {(profileForm.businessAddressLine1 || "").length >=
                        ADDRESS_LINE_MAX_LENGTH
                          ? `Maximum limit of ${ADDRESS_LINE_MAX_LENGTH} characters reached.`
                          : `Maximum ${ADDRESS_LINE_MAX_LENGTH} characters.`}
                      </span>
                      <span>
                        {(profileForm.businessAddressLine1 || "").length} /{" "}
                        {ADDRESS_LINE_MAX_LENGTH}
                      </span>
                    </div>
                    {profileErrors.businessAddressLine1 && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.businessAddressLine1}
                      </p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Business Address Line 2
                    </label>
                    <input
                      aria-describedby="businessAddressLine2-count"
                      name="businessAddressLine2"
                      placeholder="Business Address Line 2"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.businessAddressLine2}
                      onChange={onProfileChange}
                      maxLength={ADDRESS_LINE_MAX_LENGTH}
                    />
                    <div
                      id="businessAddressLine2-count"
                      className="mt-[6px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]"
                    >
                      <span>
                        {(profileForm.businessAddressLine2 || "").length >=
                        ADDRESS_LINE_MAX_LENGTH
                          ? `Maximum limit of ${ADDRESS_LINE_MAX_LENGTH} characters reached.`
                          : `Maximum ${ADDRESS_LINE_MAX_LENGTH} characters.`}
                      </span>
                      <span>
                        {(profileForm.businessAddressLine2 || "").length} /{" "}
                        {ADDRESS_LINE_MAX_LENGTH}
                      </span>
                    </div>
                    {profileErrors.businessAddressLine2 && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.businessAddressLine2}
                      </p>
                    )}
                  </div>

                  <div>
                    <OnboardingSelect
                      name="businessAddressCountry"
                      label="Business Country"
                      value={profileForm.businessAddressCountry}
                      options={countries.options}
                      onChange={onAddressSelectChange(
                        "businessAddressCountry",
                        [
                          "businessAddressState",
                          "businessAddressCity",
                          "businessAddressPostalCode",
                        ],
                      )}
                      loading={countries.loading}
                      error={countries.error}
                      disabled
                      required
                    />
                    {profileErrors.businessAddressCountry && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.businessAddressCountry}
                      </p>
                    )}
                  </div>

                  <div>
                    <OnboardingSelect
                      name="businessAddressState"
                      label="Business State"
                      value={profileForm.businessAddressState}
                      options={businessStates.options}
                      onChange={onAddressSelectChange("businessAddressState", [
                        "businessAddressCity",
                        "businessAddressPostalCode",
                      ])}
                      loading={businessStates.loading}
                      error={businessStates.error}
                      disabled={!businessCountryId}
                      required
                    />
                    {profileErrors.businessAddressState && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.businessAddressState}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Business City {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      aria-describedby="businessAddressCity-count"
                      minLength={CITY_MIN_LENGTH}
                      maxLength={CITY_MAX_LENGTH}
                      name="businessAddressCity"
                      placeholder="Business City"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.businessAddressCity}
                      onChange={onProfileChange}
                      required
                    />
                    <div
                      id="businessAddressCity-count"
                      className="mt-[6px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]"
                    >
                      <span>
                        {(profileForm.businessAddressCity || "").length >=
                        CITY_MAX_LENGTH
                          ? `Maximum limit of ${CITY_MAX_LENGTH} characters reached.`
                          : `Use ${CITY_MIN_LENGTH}–${CITY_MAX_LENGTH} characters.`}
                      </span>
                      <span>
                        {(profileForm.businessAddressCity || "").length} /{" "}
                        {CITY_MAX_LENGTH}
                      </span>
                    </div>
                    {profileErrors.businessAddressCity && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.businessAddressCity}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Business Postal Code {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="businessAddressPostalCode"
                      placeholder="Business Postal Code"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.businessAddressPostalCode}
                      onChange={onProfileChange}
                      inputMode="numeric"
                      pattern="[1-9][0-9]{5}"
                      maxLength={6}
                      title="Enter a valid 6-digit Indian PIN code"
                      required
                    />
                    {/* <CharacterLimitHint
                      value={profileForm.businessAddressPostalCode}
                      maxLength={6}
                    /> */}
                    {profileErrors.businessAddressPostalCode && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.businessAddressPostalCode}
                      </p>
                    )}
                  </div>

                  <OnboardingGridDivider number="04" title="Pickup Address" />

                  <label className="md:col-span-2 flex items-center gap-2 text-sm font-medium text-[#484555]">
                    <input
                      type="checkbox"
                      checked={pickupSameAsBusiness}
                      onChange={handlePickupSameAsBusinessChange}
                      className="h-4 w-4 accent-[#082f91]"
                    />
                    Same as Business Address
                  </label>

                  <div className="md:col-span-2">
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Pickup Address Line 1 {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      aria-describedby="pickupLine1-count"
                      name="pickupLine1"
                      placeholder="Pickup Address Line 1"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.pickupLine1}
                      onChange={onProfileChange}
                      maxLength={ADDRESS_LINE_MAX_LENGTH}
                      disabled={pickupSameAsBusiness}
                      required
                    />
                    <div
                      id="pickupLine1-count"
                      className="mt-[6px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]"
                    >
                      <span>
                        {(profileForm.pickupLine1 || "").length >=
                        ADDRESS_LINE_MAX_LENGTH
                          ? `Maximum limit of ${ADDRESS_LINE_MAX_LENGTH} characters reached.`
                          : `Maximum ${ADDRESS_LINE_MAX_LENGTH} characters.`}
                      </span>
                      <span>
                        {(profileForm.pickupLine1 || "").length} /{" "}
                        {ADDRESS_LINE_MAX_LENGTH}
                      </span>
                    </div>
                    {profileErrors.pickupLine1 && (
                      <p className={ERROR_CLASS}>{profileErrors.pickupLine1}</p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Pickup Address Line 2
                    </label>
                    <input
                      aria-describedby="pickupLine2-count"
                      name="pickupLine2"
                      placeholder="Pickup Address Line 2"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.pickupLine2}
                      onChange={onProfileChange}
                      maxLength={ADDRESS_LINE_MAX_LENGTH}
                      disabled={pickupSameAsBusiness}
                    />
                    <div
                      id="pickupLine2-count"
                      className="mt-[6px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]"
                    >
                      <span>
                        {(profileForm.pickupLine2 || "").length >=
                        ADDRESS_LINE_MAX_LENGTH
                          ? `Maximum limit of ${ADDRESS_LINE_MAX_LENGTH} characters reached.`
                          : `Maximum ${ADDRESS_LINE_MAX_LENGTH} characters.`}
                      </span>
                      <span>
                        {(profileForm.pickupLine2 || "").length} /{" "}
                        {ADDRESS_LINE_MAX_LENGTH}
                      </span>
                    </div>
                    {profileErrors.pickupLine2 && (
                      <p className={ERROR_CLASS}>{profileErrors.pickupLine2}</p>
                    )}
                  </div>

                  <div>
                    <OnboardingSelect
                      name="pickupCountry"
                      label="Pickup Country"
                      value={profileForm.pickupCountry}
                      options={countries.options}
                      onChange={onAddressSelectChange("pickupCountry", [
                        "pickupState",
                        "pickupCity",
                        "pickupPostalCode",
                      ])}
                      loading={countries.loading}
                      error={countries.error}
                      disabled
                      required
                    />
                    {profileErrors.pickupCountry && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.pickupCountry}
                      </p>
                    )}
                  </div>

                  <div>
                    <OnboardingSelect
                      name="pickupState"
                      label="Pickup State"
                      value={profileForm.pickupState}
                      options={pickupStates.options}
                      onChange={onAddressSelectChange("pickupState", [
                        "pickupCity",
                        "pickupPostalCode",
                      ])}
                      loading={pickupStates.loading}
                      error={pickupStates.error}
                      disabled={pickupSameAsBusiness || !pickupCountryId}
                      required
                    />
                    {profileErrors.pickupState && (
                      <p className={ERROR_CLASS}>{profileErrors.pickupState}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Pickup City {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      aria-describedby="pickupCity-count"
                      minLength={CITY_MIN_LENGTH}
                      maxLength={CITY_MAX_LENGTH}
                      name="pickupCity"
                      placeholder="Pickup City"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.pickupCity}
                      onChange={onProfileChange}
                      disabled={pickupSameAsBusiness}
                      required
                    />
                    <div
                      id="pickupCity-count"
                      className="mt-[6px] flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs leading-4 text-[#6b7280]"
                    >
                      <span>
                        {(profileForm.pickupCity || "").length >=
                        CITY_MAX_LENGTH
                          ? `Maximum limit of ${CITY_MAX_LENGTH} characters reached.`
                          : `Use ${CITY_MIN_LENGTH}–${CITY_MAX_LENGTH} characters.`}
                      </span>
                      <span>
                        {(profileForm.pickupCity || "").length} /{" "}
                        {CITY_MAX_LENGTH}
                      </span>
                    </div>
                    {profileErrors.pickupCity && (
                      <p className={ERROR_CLASS}>{profileErrors.pickupCity}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Pickup Postal Code {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="pickupPostalCode"
                      placeholder="Pickup Postal Code"
                      className={STEP_ONE_INPUT_CLASS}
                      value={profileForm.pickupPostalCode}
                      onChange={onProfileChange}
                      disabled={pickupSameAsBusiness}
                      inputMode="numeric"
                      pattern="[1-9][0-9]{5}"
                      maxLength={6}
                      title="Enter a valid 6-digit Indian PIN code"
                      required
                    />
                    {/* <CharacterLimitHint
                      value={profileForm.pickupPostalCode}
                      maxLength={6}
                    /> */}
                    {profileErrors.pickupPostalCode && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.pickupPostalCode}
                      </p>
                    )}
                  </div>
                </div>
              </OnboardingSection>

              <OnboardingActions>
                <button
                  className={SECONDARY_BUTTON_CLASS}
                  type="button"
                  onClick={() => setStep(1)}
                >
                  Back
                </button>
                <button
                  disabled={isOnboardingLoading}
                  className={PRIMARY_BUTTON_CLASS}
                  type="submit"
                >
                  Continue
                </button>
              </OnboardingActions>
            </form>
          )}

          {step === 3 && (
            <form
              onSubmit={submitBankStep}
              onBlurCapture={(event) => {
                if (event.target.name) validateBankDetails(event.target.name);
              }}
              className={ONBOARDING_CARD_CLASS}
            >
              <OnboardingSection number="01" title="Bank Information">
                {(flowState?.bankVerificationStatus === "rejected" ||
                  flowState?.sellerProfile?.bankVerificationStatus ===
                    "rejected") &&
                  (flowState?.bankRejectionReason ||
                    flowState?.sellerProfile?.bankRejectionReason) && (
                    <div className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3">
                      <p className="text-sm font-semibold text-red-700">
                        Bank Rejection Reason
                      </p>
                      <p className="mt-1 text-sm text-red-600">
                        {flowState.bankRejectionReason ||
                          flowState.sellerProfile.bankRejectionReason}
                      </p>
                      <p className="mt-2 text-xs font-medium text-red-700">
                        Please update your bank details and submit again for
                        review.
                      </p>
                    </div>
                  )}

                {!(bankVerification.mode === "manual" &&
                  ["review_required", "manual_submitted"].includes(
                    bankVerification.status,
                  )) && (
                <div
                  className="mb-5 rounded-md border border-gray-200 bg-gray-50 px-4 py-3"
                  role="status"
                  aria-live="polite"
                >
                  <p className="text-sm font-semibold">
                    Bank verification:{" "}
                    {bankVerified
                      ? "Verified"
                      : bankVerification.signature === bankSignature
                        ? String(
                            bankVerification.status || "not_submitted",
                          ).replaceAll("_", " ")
                        : "Not verified"}
                  </p>
                  <p className="mt-1 text-sm">
                    {bankVerification.signature === bankSignature
                      ? bankVerification.message ||
                        "Upload bank proof and submit it for admin review to continue."
                      : "Your bank details and proof will be reviewed by an admin."}
                  </p>
                  {bankVerification.signature === bankSignature &&
                    bankVerification.beneficiaryName && (
                      <p className="mt-1 text-sm">
                        Bank beneficiary: {bankVerification.beneficiaryName}
                      </p>
                    )}
                  <button
                    type="button"
                    className="admin-btn-secondary mt-3"
                    disabled={
                      isOnboardingLoading ||
                      bankChecking ||
                      !canCheckBankDestination(bankForm)
                    }
                    onClick={checkBankVerification}
                  >
                    {bankChecking ? "Checking..." : "Check verification status"}
                  </button>
                </div>
                )}
                <fieldset
                  disabled={isOnboardingLoading || bankChecking}
                  className="grid w-full grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2"
                >
                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Account Holder Name {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="accountHolderName"
                      placeholder="Account Holder Name"
                      className={STEP_ONE_INPUT_CLASS}
                      value={bankForm.accountHolderName}
                      onChange={onBankChange}
                      maxLength={180}
                    />
                    {/* <CharacterLimitHint
                      value={bankForm.accountHolderName}
                      maxLength={PERSON_NAME_MAX_LENGTH}
                    /> */}
                    {profileErrors.accountHolderName && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.accountHolderName}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Bank Name {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="bankName"
                      placeholder="Bank Name"
                      className={STEP_ONE_INPUT_CLASS}
                      value={bankForm.bankName}
                      onChange={onBankChange}
                      minLength={BANK_NAME_MIN_LENGTH}
                      maxLength={120}
                    />
                    {/* <CharacterLimitHint
                      value={bankForm.bankName}
                      maxLength={120}
                    /> */}
                    {profileErrors.bankName && (
                      <p className={ERROR_CLASS}>{profileErrors.bankName}</p>
                    )}
                  </div>
                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Account Number {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="accountNumber"
                      placeholder="Account Number"
                      className={STEP_ONE_INPUT_CLASS}
                      value={bankForm.accountNumber}
                      onChange={onBankChange}
                      maxLength={18}
                    />
                    {/* <CharacterLimitHint
                      value={bankForm.accountNumber}
                      maxLength={18}
                    /> */}
                    {profileErrors.accountNumber && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.accountNumber}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="bankAccountConfirmation"
                      className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]"
                    >
                      Confirm Account Number {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      id="bankAccountConfirmation"
                      name="accountNumberConfirmation"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={18}
                      className={STEP_ONE_INPUT_CLASS}
                      value={accountNumberConfirmation}
                      onChange={(event) => {
                        setAccountNumberConfirmation(
                          onlyDigits(event.target.value, 18),
                        );
                        setProfileErrors((prev) => ({
                          ...prev,
                          accountNumberConfirmation: null,
                        }));
                      }}
                    />
                    {profileErrors.accountNumberConfirmation && (
                      <p className={ERROR_CLASS}>
                        {profileErrors.accountNumberConfirmation}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      IFSC Code {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="ifscCode"
                      placeholder="IFSC Code"
                      className={STEP_ONE_INPUT_CLASS}
                      value={bankForm.ifscCode}
                      onChange={onBankChange}
                      maxLength={11}
                    />
                    {/* <CharacterLimitHint
                      value={bankForm.ifscCode}
                      maxLength={11}
                    /> */}
                    {profileErrors.ifscCode && (
                      <p className={ERROR_CLASS}>{profileErrors.ifscCode}</p>
                    )}
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-[6px] block text-[13px] font-medium leading-[17px] text-[#484555]">
                      Branch Name {STEP_ONE_REQUIRED}
                    </label>
                    <input
                      name="branchName"
                      placeholder="Branch Name"
                      className={STEP_ONE_INPUT_CLASS}
                      value={bankForm.branchName}
                      onChange={onBankChange}
                      maxLength={120}
                    />
                    {/* <CharacterLimitHint
                      value={bankForm.branchName}
                      maxLength={120}
                    /> */}
                    {profileErrors.branchName && (
                      <p className={ERROR_CLASS}>{profileErrors.branchName}</p>
                    )}
                  </div>

                  <div className="md:col-span-2">
                    <DocumentUploadField
                      id="bankProofFile"
                      label="Upload Bank Proof"
                      required
                      file={kycForm.bankProofFile}
                      existingUrl={documentUrls.bankProofUrl}
                      error={profileErrors.bankProofFile}
                      accept={KYC_DOCUMENT_ACCEPT}
                      onDrop={onKycDocumentDrop("bankProofFile")}
                      onChange={onKycDocumentFileChange("bankProofFile")}
                      emptyText="Drag bank statement or cancelled cheque here"
                      helpAction={
                        <button
                          type="button"
                          onClick={() => setShowBankProofGuidance(true)}
                          className="mt-3 inline-flex items-center gap-2 rounded-[6px] border border-[#e3d2ad] bg-[#fff8e6] px-3 py-2 text-xs font-semibold text-[#8a640f] transition hover:bg-[#fff1c7]"
                        >
                          <LuView size={14} />
                          Preview Cancelled Cheque
                        </button>
                      }
                    />
                  </div>
                </fieldset>
              </OnboardingSection>

              <OnboardingActions>
                <button
                  className={SECONDARY_BUTTON_CLASS}
                  type="button"
                  onClick={() => setStep(2)}
                >
                  Back
                </button>
                <button
                  disabled={isOnboardingLoading || bankChecking}
                  className={PRIMARY_BUTTON_CLASS}
                  type="submit"
                >
                  {isOnboardingLoading
                    ? "Saving..."
                    : bankReadyForSubmission
                      ? "Continue"
                      : "Submit bank proof for admin review and continue"}
                </button>
              </OnboardingActions>
            </form>
          )}

          {step === 4 && (
            <div className={ONBOARDING_CARD_CLASS}>
              <div className="space-y-8">
                <ReviewSection
                  number="01"
                  title="Personal / Owner Details"
                  onEdit={() => setStep(1)}
                >
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
                    <ReviewInput label="Full Name" value={kycForm.legalName} />
                    <ReviewInput
                      label="Email Address"
                      value={kycForm.emailAddress}
                    />
                    <ReviewInput
                      label="Mobile Number"
                      value={kycForm.mobileNumber}
                    />
                    <ReviewInput
                      label="Date of Birth"
                      value={formatDateForDisplay(kycForm.dateOfBirth)}
                    />
                    <ReviewInput
                      label="PAN Number"
                      masked
                      value={maskIdentityForReview(kycForm.panNumber)}
                    />
                    <ReviewInput
                      label="Aadhaar Number"
                      masked
                      value={maskIdentityForReview(kycForm.aadhaarNumber)}
                    />
                    <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
                      <ReviewInput
                        label="City"
                        value={
                          profileForm.businessAddressCity ||
                          profileForm.pickupCity
                        }
                      />
                      <ReviewInput
                        label="Zip Code"
                        value={
                          profileForm.businessAddressPostalCode ||
                          profileForm.pickupPostalCode
                        }
                      />
                    </div>
                    <ReviewFileInput
                      label="PAN Card Softcopy"
                      value={
                        kycForm.panDocumentFile?.name ||
                        getFileNameFromUrl(documentUrls.panDocumentUrl, "-")
                      }
                      previewUrl={documentUrls.panDocumentUrl}
                      onPreview={() =>
                        setReviewImagePreview({
                          label: "PAN Card Softcopy",
                          url: documentUrls.panDocumentUrl,
                        })
                      }
                    />
                    <ReviewFileInput
                      label="Aadhaar Front Softcopy"
                      value={
                        kycForm.aadhaarFrontFile?.name ||
                        getFileNameFromUrl(documentUrls.aadhaarFrontUrl, "-")
                      }
                      previewUrl={documentUrls.aadhaarFrontUrl}
                      onPreview={() =>
                        setReviewImagePreview({
                          label: "Aadhaar Front Softcopy",
                          url: documentUrls.aadhaarFrontUrl,
                        })
                      }
                    />
                    <ReviewFileInput
                      label="Aadhaar Back Softcopy"
                      value={
                        kycForm.aadhaarBackFile?.name ||
                        getFileNameFromUrl(documentUrls.aadhaarBackUrl, "-")
                      }
                      previewUrl={documentUrls.aadhaarBackUrl}
                      onPreview={() =>
                        setReviewImagePreview({
                          label: "Aadhaar Back Softcopy",
                          url: documentUrls.aadhaarBackUrl,
                        })
                      }
                    />
                  </div>
                </ReviewSection>

                <ReviewSection
                  number="02"
                  title="Business Information"
                  onEdit={() => setStep(2)}
                >
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
                    <ReviewInput
                      label="Business Type"
                      value={businessTypeLabel}
                    />
                    <ReviewInput
                      label="Legal Business Name"
                      value={profileForm.businessName}
                    />
                    <ReviewInput
                      label="Business PAN Number"
                      masked
                      value={maskIdentityForReview(kycForm.panNumber)}
                    />
                    <ReviewInput
                      label="Udyog Aadhaar Number"
                      value={profileForm.udyogAadhaarNumber}
                    />
                    <ReviewInput
                      label="Business Address"
                      value={[
                        profileForm.businessAddressLine1 ||
                          profileForm.pickupLine1,
                        profileForm.businessAddressLine2 ||
                          profileForm.pickupLine2,
                        profileForm.businessAddressCity ||
                          profileForm.pickupCity,
                        profileForm.businessAddressState ||
                          profileForm.pickupState,
                        profileForm.businessAddressPostalCode ||
                          profileForm.pickupPostalCode,
                      ]
                        .map((value, index) =>
                          index === 3 ? getStateDisplayName(value) : value,
                        )
                        .filter(Boolean)
                        .join(", ")}
                    />
                    <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
                      <ReviewInput
                        label="Business Official Email"
                        value={profileForm.supportEmail}
                      />
                      <ReviewInput
                        label="Business Phone Number"
                        value={profileForm.supportPhone}
                      />
                    </div>
                    <ReviewInput
                      label="GST Number"
                      value={profileForm.gstNumber || kycForm.gstNumber}
                    />
                    <ReviewInput
                      label="Corporate Address"
                      value={[
                        profileForm.businessAddressLine1,
                        profileForm.businessAddressLine2,
                        profileForm.businessAddressCity,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    />
                    <ReviewFileInput
                      label="GST Certificate Softcopy"
                      value={
                        profileForm.gstCertificateFile?.name ||
                        getFileNameFromUrl(documentUrls.gstCertificateUrl, "-")
                      }
                      previewUrl={documentUrls.gstCertificateUrl}
                      onPreview={() =>
                        setReviewImagePreview({
                          label: "GST Certificate Softcopy",
                          url: documentUrls.gstCertificateUrl,
                        })
                      }
                    />
                    {(profileForm.udyogAadhaarDocumentFile?.name ||
                      documentUrls.udyogAadhaarDocumentUrl) && (
                      <ReviewFileInput
                        label="Udhyog Aadhaar Document"
                        value={
                          profileForm.udyogAadhaarDocumentFile?.name ||
                          getFileNameFromUrl(
                            documentUrls.udyogAadhaarDocumentUrl,
                            "-",
                          )
                        }
                        previewUrl={documentUrls.udyogAadhaarDocumentUrl}
                        onPreview={() =>
                          setReviewImagePreview({
                            label: "Udhyog Aadhaar Document",
                            url: documentUrls.udyogAadhaarDocumentUrl,
                          })
                        }
                      />
                    )}
                  </div>
                </ReviewSection>

                <ReviewSection
                  number="03"
                  title="Pickup Address"
                  onEdit={() => setStep(2)}
                >
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
                    <ReviewInput
                      label="Pickup Address Line 1"
                      value={profileForm.pickupLine1}
                    />
                    <ReviewInput
                      label="Pickup Address Line 2"
                      value={profileForm.pickupLine2}
                    />
                    <ReviewInput
                      label="Pickup City"
                      value={profileForm.pickupCity}
                    />
                    <ReviewInput
                      label="Pickup State"
                      value={getStateDisplayName(profileForm.pickupState)}
                    />
                    <ReviewInput
                      label="Pickup Postal Code"
                      value={profileForm.pickupPostalCode}
                    />
                    <ReviewInput
                      label="Pickup Full Address"
                      value={[
                        profileForm.pickupLine1,
                        profileForm.pickupLine2,
                        profileForm.pickupCity,
                        getStateDisplayName(profileForm.pickupState),
                        profileForm.pickupPostalCode,
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    />
                  </div>
                </ReviewSection>

                <ReviewSection
                  number="04"
                  title="Bank Details"
                  onEdit={() => setStep(3)}
                >
                  <div className="grid grid-cols-1 gap-x-5 gap-y-4 md:grid-cols-2">
                    <ReviewInput
                      label="Account Holder Name"
                      value={bankForm.accountHolderName}
                    />
                    <ReviewInput label="Bank Name" value={bankForm.bankName} />
                    <ReviewInput
                      label="Account Number"
                      value={bankForm.accountNumber}
                    />
                    <ReviewInput label="IFSC Code" value={bankForm.ifscCode} />
                    <ReviewInput
                      label="Branch Name"
                      value={bankForm.branchName}
                      className="md:col-span-2"
                    />
                    <ReviewFileInput
                      label="Bank Proof / Cancelled Cheque"
                      value={
                        kycForm.bankProofFile?.name ||
                        getFileNameFromUrl(documentUrls.bankProofUrl, "-")
                      }
                      previewUrl={documentUrls.bankProofUrl}
                      onPreview={() =>
                        setReviewImagePreview({
                          label: "Bank Proof / Cancelled Cheque",
                          url: documentUrls.bankProofUrl,
                        })
                      }
                      className="md:col-span-2"
                    />
                  </div>
                </ReviewSection>
              </div>

              <OnboardingActions>
                <button
                  className={REVIEW_SECONDARY_BUTTON_CLASS}
                  type="button"
                  onClick={() => setStep(3)}
                >
                  Back
                </button>
                <button
                  disabled={isOnboardingLoading}
                  className={REVIEW_PRIMARY_BUTTON_CLASS}
                  type="button"
                  onClick={submitFinalOnboarding}
                >
                  {isOnboardingLoading
                    ? "Submitting..."
                    : "Submit For Verification"}
                </button>
              </OnboardingActions>
            </div>
          )}
        </OnboardingScreen>
      </div>
    </>
  );
};

export default SellerOnboarding;
