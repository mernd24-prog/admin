import React, { useEffect, useState, useRef } from "react";
import { BsCamera, BsSave } from "react-icons/bs";
import { FiEdit3, FiEye, FiFileText } from "react-icons/fi";
import { PiX } from "react-icons/pi";
import { useDispatch } from "react-redux";
import { getProfile, updateProfile } from "../../Redux/userSlice";
import { toast } from "sonner";
import { apiRequest } from "../../_helpers/apiConfig";
import { ENDPOINTS } from "../../_helpers/endpoints";
import { uploadFile } from "../../_helpers/globalFunctions";
import Loader from "../../components/Loader/Loader";
import { DocumentPreviewModal, PageHeader } from "../../components/Shared";
import {
  formatDate as formatDateOnly,
  formatDateTime12Hour,
  formatLabel,
} from "../../utils/formatters";
import OrangeButton from "../../components/Atoms/buttons/OrangeButton";
import TransparentButton from "../../components/Atoms/buttons/TransParentButton";
import FormInput from "../../components/Atoms/FormInput/FormInput";

const profileToForm = (user = {}) => {
  const profile = user.profile || {};
  const fullName =
    user.full_name ||
    [profile.firstName, profile.lastName].filter(Boolean).join(" ");

  return {
    ...user,
    userName: user.userName || user.email?.split("@")?.[0] || "",
    email: user.email || "",
    full_name: fullName || "",
    user_image: user.user_image || profile.avatarUrl || null,
  };
};

const FIELD_COL_SPAN_3 = "md:col-span-3";
const FIELD_COL_SPAN_6 = "md:col-span-6";
const FIELD_COL_SPAN_12 = "md:col-span-12";
const PRIMARY_BUTTON_CLASS = "admin-btn-primary";

const SELLER_ROLES = new Set(["seller", "seller-admin", "seller-sub-admin"]);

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

const unwrapSellerProfileResponse = (response = {}) => {
  const root = response?.data?.data || response?.data || response || {};
  return {
    sellerProfile: root.profile || {},
    sellerSettings: root.settings || {},
    sellerKyc: root.kyc || null,
    sellerOrganization: root.organization || null,
  };
};

const mergeSellerProfileData = (user = {}, sellerResponse = {}) => {
  const sellerData = unwrapSellerProfileResponse(sellerResponse);
  const documents = {
    ...parseDocumentMap(sellerData.sellerProfile.documents),
    ...parseDocumentMap(sellerData.sellerProfile.kycDocuments),
    ...parseDocumentMap(sellerData.sellerKyc?.documents),
    ...parseDocumentMap(sellerData.sellerOrganization?.documents),
  };

  return {
    ...user,
    ...sellerData,
    sellerProfile: {
      ...(user.sellerProfile || {}),
      ...(sellerData.sellerProfile || {}),
      documents,
    },
  };
};

const formatDate = (value, withTime = true) => {
  if (withTime) return formatDateTime12Hour(value, "-");
  return formatDateOnly(value, "-");
};

const formatValue = (value) => {
  if (value === true) return "Yes";
  if (value === false) return "No";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "-";
  return value === undefined || value === null || value === ""
    ? "-"
    : String(value);
};

const getProfileInitials = (user = {}) => {
  const profile = user.profile || {};
  const firstName = profile.firstName || user.firstName || "";
  const lastName = profile.lastName || user.lastName || "";

  if (firstName || lastName) {
    return `${firstName?.[0] || ""}${lastName?.[0] || ""}`.toUpperCase();
  }

  const name =
    user.full_name ||
    user.fullName ||
    user.userName ||
    user.email?.split("@")?.[0] ||
    "User";
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  const firstInitial = parts[0]?.[0] || "U";
  const lastInitial = parts.length > 1 ? parts[parts.length - 1]?.[0] : "";

  return `${firstInitial}${lastInitial}`.toUpperCase();
};

const hasValue = (value) => {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === "object")
    return Object.values(value).some(hasValue);
  return value !== undefined && value !== null && value !== "";
};

const hasAddressValue = (address = {}) =>
  Boolean(
    address.line1 ||
    address.line2 ||
    address.addressLine1 ||
    address.addressLine2 ||
    address.address ||
    address.city ||
    address.state ||
    address.postalCode ||
    address.zipCode ||
    address.pincode ||
    address.country,
  );

const getAddressValue = (address = {}, key) =>
  address[key] ||
  (key === "line1" ? address.addressLine1 || address.address : "") ||
  (key === "line2" ? address.addressLine2 : "") ||
  (key === "postalCode" ? address.zipCode || address.pincode : "");

const DocumentCard = ({
  title,
  hint = "JPG, PNG or PDF",
  url,
  tone = "blue",
  onView,
}) => {
  const toneClass =
    {
      purple: "border-[#d7c4ff] bg-[#f5efff] text-[#7c3aed]",
      red: "border-[#ffd8ca] bg-[#fff4ed] text-[#ef4444]",
      green: "border-[#b9e9c6] bg-[#effcf3] text-[#15803d]",
      blue: "border-[#b9cdfd] bg-[#eff5ff] text-[#2563eb]",
    }[tone] || "border-[#b9cdfd] bg-[#eff5ff] text-[#2563eb]";

  return (
    <button
      type="button"
      onClick={() => url && onView?.({ label: title, url })}
      disabled={!url}
      className="group flex min-h-[150px] flex-col items-center justify-center rounded-lg border border-[#efd7a6] bg-white px-4 py-5 text-center transition hover:border-[#d9a33c] hover:shadow-sm disabled:cursor-not-allowed disabled:opacity-70"
    >
      <span
        className={`flex h-[54px] w-[64px] items-center justify-center rounded-md border ${toneClass}`}
      >
        <FiFileText className="h-7 w-7" />
      </span>
      <span className="mt-3 text-sm font-bold text-[#3b344a]">{title}</span>
      <span className="mt-1 text-[11px] text-[#5f6070]">{hint}</span>
      <span className="mt-3 inline-flex min-h-[26px] items-center gap-1 rounded-md border border-[#3b73ff] px-3 py-1 text-[11px] font-semibold text-[#1d5cff] transition group-hover:bg-[#eef4ff]">
        <FiEye className="h-3.5 w-3.5" />
        {url ? "View Document" : "Not Uploaded"}
      </span>
    </button>
  );
};

const EditableField = ({
  label,
  name,
  value,
  onChange,
  disabled,
  isEditing = false,
  className = "",
  multiline = false,
  rows = 5,
  inputRef,
  type = "text",
  placeholder,
  helperText,
  maxLength,
  minLength,
  limitMessage,
}) => {
  const isEditableNow = isEditing && !disabled;
  const isDisabledInEditMode = isEditing && disabled;

  const inputClass = `transition-all ${
    isEditableNow
      ? "border-2 border-[var(--admin-gold)] bg-white !text-slate-900 font-medium shadow-sm ring-2 ring-[var(--admin-gold)]/30 focus:border-[var(--admin-gold)] focus:ring-4 focus:ring-[var(--admin-gold)]/20"
      : isDisabledInEditMode
        ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed font-normal"
        : ""
  } ${multiline ? "min-h-[120px] resize-y py-3 leading-6" : ""}`;

  return (
    <FormInput
      label={label}
      name={name}
      type={multiline ? "textarea" : type}
      value={value || ""}
      onChange={onChange}
      disabled={disabled}
      placeholder={placeholder}
      rows={rows}
      helperText={helperText}
      maxLength={maxLength}
      minLength={minLength}
      limitMessage={limitMessage}
      className={className}
      inputClassName={inputClass}
      inputRef={inputRef}
    />
  );
};

const ProfileSection = ({ number, title, children }) => (
  <section className="mt-9 first:mt-0">
    <h3 className="admin-section-title">
      <span className="flex h-6 w-6  items-center justify-center rounded-full bg-[#e49e1c] text-[10px] text-white">
        {number}
      </span>
      {title}
    </h3>
    <div className="mt-5 space-y-5">{children}</div>
  </section>
);

const FieldGrid = ({ children }) => (
  <div className="grid grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-12">
    {children}
  </div>
);

const AddressBlock = ({ title, address, isEditing = false }) => (
  <div className="r">
    <p className="mb-4 text-xs font-semibold text-[var(--admin-navy)]">
      {title}
    </p>
    <FieldGrid>
      <FormInput
        label="Address Line 1"
        value={formatValue(getAddressValue(address, "line1"))}
        className={FIELD_COL_SPAN_6}
        readOnly
        disabled={isEditing}
        inputClassName={`capitalize ${
          isEditing
            ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
            : ""
        }`}
      />
      <FormInput
        label="Address Line 2"
        value={formatValue(getAddressValue(address, "line2"))}
        className={FIELD_COL_SPAN_6}
        readOnly
        disabled={isEditing}
        inputClassName={`capitalize ${
          isEditing
            ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
            : ""
        }`}
      />
      <FormInput
        label="City"
        value={formatValue(address.city)}
        className={FIELD_COL_SPAN_6}
        readOnly
        disabled={isEditing}
        inputClassName={`capitalize ${
          isEditing
            ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
            : ""
        }`}
      />
      <FormInput
        label="State"
        value={formatValue(address.state)}
        className={FIELD_COL_SPAN_3}
        readOnly
        disabled={isEditing}
        inputClassName={`capitalize ${
          isEditing
            ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
            : ""
        }`}
      />
      <FormInput
        label="Zip Code"
        value={formatValue(getAddressValue(address, "postalCode"))}
        className={FIELD_COL_SPAN_3}
        readOnly
        disabled={isEditing}
        inputClassName={`capitalize ${
          isEditing
            ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
            : ""
        }`}
      />
      <FormInput
        label="Country"
        value={formatValue(address.country)}
        className={FIELD_COL_SPAN_6}
        readOnly
        disabled={isEditing}
        inputClassName={`capitalize ${
          isEditing
            ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
            : ""
        }`}
      />
    </FieldGrid>
  </div>
);

const Profile = () => {
  const dispatch = useDispatch();
  const [formData, setFormData] = useState({
    userName: "",
    email: "",
    full_name: "",
    user_image: null,
  });

  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [previewDocument, setPreviewDocument] = useState(null);
  const firstInputRef = useRef(null);

  const handleStartEditing = () => {
    setIsEditing(true);
    setTimeout(() => {
      firstInputRef.current?.focus();
    }, 50);
  };

  useEffect(() => {
    const fetchProfile = async () => {
      setLoading(true);
      try {
        const res = await dispatch(getProfile()).unwrap();
        if (res) {
          const userProfile = profileToForm(res?.data);
          if (SELLER_ROLES.has(userProfile.role)) {
            try {
              const sellerResponse = await apiRequest(
                "GET",
                ENDPOINTS.sellers.profile,
              );
              setFormData(
                profileToForm(
                  mergeSellerProfileData(userProfile, sellerResponse),
                ),
              );
            } catch (sellerError) {
              console.error("Seller profile fetch failed:", sellerError);
              setFormData(userProfile);
              toast.error(
                sellerError?.message || "Unable to load seller profile details",
              );
            }
          } else {
            setFormData(userProfile);
          }
        }
      } catch (error) {
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [dispatch]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name.includes(".")) {
      const [parent, child] = name.split(".");

      setFormData((prev) => ({
        ...prev,
        [parent]: {
          ...(prev[parent] || {}),
          [child]: value,
        },
      }));

      return;
    }

    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleImageChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const allowedTypes = ["image/png", "image/jpg", "image/jpeg", "image/webp"];
    if (!allowedTypes.includes(file.type)) {
      toast.error("Only JPG/PNG/JPEG/WEBP files are allowed");
      return;
    }

    const maxSize = 5 * 1024 * 1024;
    if (file.size > maxSize) {
      toast.error("File size should not exceed 5MB");
      return;
    }

    try {
      setLoading(true);
      const uploadedImage = await uploadFile(file, "PROFILES");
      const res = await dispatch(
        updateProfile({
          user_image: uploadedImage,
          full_name: formData?.full_name,
        }),
      ).unwrap();
      const nextProfile = res?.data
        ? profileToForm(res.data)
        : {
            ...formData,
            user_image: uploadedImage,
          };
      setFormData((prev) => ({
        ...prev,
        ...nextProfile,
      }));
      window.dispatchEvent(
        new CustomEvent("profile:updated", {
          detail: res?.data || nextProfile,
        }),
      );
      toast.success("Profile picture updated successfully!");
    } catch (error) {
      console.error("File upload failed:", error);
      toast.error("File upload failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleImageRemove = async () => {
    if (!formData.user_image) return;

    try {
      setLoading(true);
      const res = await dispatch(
        updateProfile({
          user_image: null,
          full_name: formData?.full_name,
        }),
      ).unwrap();
      const nextProfile = res?.data
        ? profileToForm(res.data)
        : {
            ...formData,
            user_image: null,
            profile: {
              ...(formData.profile || {}),
              avatarUrl: null,
            },
          };

      setFormData((prev) => ({
        ...prev,
        ...nextProfile,
        user_image: null,
        profile: {
          ...(nextProfile.profile || prev.profile || {}),
          avatarUrl: null,
        },
      }));
      window.dispatchEvent(
        new CustomEvent("profile:updated", {
          detail: {
            ...(res?.data || nextProfile),
            user_image: null,
            profile: {
              ...((res?.data || nextProfile)?.profile || {}),
              avatarUrl: null,
            },
          },
        }),
      );
      toast.success("Profile picture removed successfully!");
    } catch (error) {
      console.error("Image remove failed:", error);
      toast.error(error?.message || "Failed to remove profile picture");
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async () => {
    const description = String(formData.sellerProfile?.description || "").trim();
    if (SELLER_ROLES.has(formData.role) && (description.length < 20 || description.length > 2000)) {
      toast.error("Description must be 20–2000 characters");
      return;
    }

    const businessWebsite = String(
      formData.sellerProfile?.businessWebsite || "",
    ).trim();
    if (SELLER_ROLES.has(formData.role) && businessWebsite) {
      try {
        const url = new URL(businessWebsite);
        if (!["http:", "https:"].includes(url.protocol)) throw new Error();
      } catch {
        toast.error("Business website must be a valid http:// or https:// URL");
        return;
      }
    }
    setUpdating(true);
    try {
      const apiPayload = {
        user_image: formData?.user_image,
        full_name: formData?.full_name,
        description: formData?.sellerProfile?.description || "",
        ...(SELLER_ROLES.has(formData.role)
          ? { businessWebsite: businessWebsite || null }
          : {}),
        profile: {
          ...(formData?.profile || {}),
          firstName: formData?.profile?.firstName || "",
          lastName: formData?.profile?.lastName || "",
        },
      };
      const res = await dispatch(updateProfile(apiPayload)).unwrap();
      if (res?.data) {
        setFormData(profileToForm(res.data));
        window.dispatchEvent(
          new CustomEvent("profile:updated", { detail: res.data }),
        );

        setIsEditing(false);
        toast.success("Profile updated successfully!");
      }
    } catch (error) {
      console.error(error);
      toast.error(error?.message || "Error updating profile");
    } finally {
      setUpdating(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
  };
  const profile = formData.profile || {};
  const sellerProfile = formData.sellerProfile || {};
  const sellerKyc = formData.sellerKyc || {};
  const sellerDocuments = {
    ...parseDocumentMap(sellerProfile.documents),
    ...parseDocumentMap(sellerProfile.kycDocuments),
    ...parseDocumentMap(sellerKyc.documents),
    ...parseDocumentMap(formData.sellerOrganization?.documents),
  };
  const bankDetails = sellerProfile.bankDetails || {};
  const businessAddress = sellerProfile.businessAddress || {};
  const pickupAddress = sellerProfile.pickupAddress || {};
  // const addresses = Array.isArray(formData.addresses) ? formData.addresses : [];
  const isSeller = SELLER_ROLES.has(formData.role);
  const hasSellerProfile = isSeller && Object.keys(sellerProfile).length > 0;
  const hasSellerAddresses =
    isSeller &&
    (hasAddressValue(businessAddress) || hasAddressValue(pickupAddress));
  const documentCards = [
    {
      key: "panDocumentUrl",
      title: "PAN Card",
      url: sellerDocuments.panDocumentUrl,
      tone: "purple",
    },
    {
      key: "aadhaarFrontUrl",
      title: "Aadhaar Front",
      url: sellerDocuments.aadhaarFrontUrl,
      tone: "red",
    },
    {
      key: "aadhaarBackUrl",
      title: "Aadhaar Back",
      url: sellerDocuments.aadhaarBackUrl,
      tone: "red",
    },
    {
      key: "gstCertificateUrl",
      title: "GST Certificate",
      url: sellerDocuments.gstCertificateUrl,
      tone: "blue",
    },
    {
      key: "bankProofUrl",
      title: "Cancel Cheque Copy",
      url: sellerDocuments.bankProofUrl,
      tone: "green",
    },
    {
      key: "addressProofUrl",
      title: "Address Proof",
      url: sellerDocuments.addressProofUrl,
      tone: "blue",
    },
  ];
  let currentSection = 0;
  const nextSectionNumber = () => String(++currentSection).padStart(2, "0");

  return (
    <div className="admin-page">
      <Loader loading={loading} />
      <div className="mb-7">
        <PageHeader
          title={isSeller ? "Seller Profile" : "My Profile"}
          subtitle="Manage your personal and account details"
          breadcrumbs={[
            { label: isSeller ? "Seller Profile" : "My Profile" },
            { label: "Edit" },
          ]}
        />

        <div className="admin-card px-5 py-6 sm:px-10">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-5">
              <div className="relative">
                {/* Profile image */}
                <label className="group relative block h-20 w-20 cursor-pointer overflow-hidden rounded-full border-2 border-white bg-[var(--admin-surface-soft)] shadow-md">
                  {formData.user_image ? (
                    <img
                      src={formData.user_image}
                      alt="Profile"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">
                      <span className="text-xl font-bold text-[var(--admin-navy)]">
                        {getProfileInitials(formData)}
                      </span>
                    </span>
                  )}

                  <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-0 transition group-hover:opacity-100">
                    <BsCamera className="h-5 w-5 text-white" />
                  </span>

                  <FormInput
                    type="file"
                    name="user_image"
                    accept=".png,.jpg,.jpeg,.webp"
                    onChange={handleImageChange}
                    disabled={loading}
                    className="hidden"
                  />
                </label>

                {/* Remove image */}
                {formData.user_image && (
                  <button
                    type="button"
                    onClick={handleImageRemove}
                    disabled={loading}
                    className="absolute -right-1 -top-1 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-red-100 bg-white text-red-500 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                    aria-label="Remove profile picture"
                    title="Remove profile picture"
                  >
                    <PiX className="h-4 w-4" />
                  </button>
                )}

                {/* Upload instruction */}
                <div className="group absolute top-0 left-0 z-30">
                  <span className="flex h-4 w-4 cursor-help items-center justify-center rounded-full bg-[var(--admin-navy)] text-[9px] font-bold text-white shadow-sm">
                    i
                  </span>

                  <div className="pointer-events-none absolute bottom-6 left-1/2 w-56 -translate-x-1/2 rounded-md bg-slate-900 px-3 py-2 text-center text-[10px] leading-4 text-white opacity-0 shadow-lg transition-opacity duration-200 group-hover:opacity-100">
                    Supported formats: PNG, JPG, JPEG, WEBP
                    <br />
                    Maximum file size: 5 MB
                  </div>
                </div>
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {formatLabel(formData.full_name, "Your Profile")}
                </h2>
                <p className="mt-1 text-xs text-slate-500">{formData.email}</p>
              </div>
            </div>
            {!isEditing ? (
              <OrangeButton type="button" onClick={handleStartEditing}>
                <FiEdit3 />
                Edit Profile
              </OrangeButton>
            ) : (
              <div className="flex  flex-wrap items-center gap-3">
                <TransparentButton
                  type="button"
                  onClick={handleCancel}
                  label="Cancel"
                  className="text-xs"
                />
                <OrangeButton
                  type="button"
                  onClick={handleUpdate}
                  disabled={updating}
                >
                  <BsSave />
                  {updating ? "Saving..." : "Save Changes"}
                </OrangeButton>
              </div>
            )}
          </div>

          <ProfileSection
            number={nextSectionNumber()}
            title="Personal / Owner Details"
          >
            <FieldGrid>
              <EditableField
                label="First Name"
                name="profile.firstName"
                value={profile.firstName}
                className={FIELD_COL_SPAN_3}
                disabled={!isEditing}
                isEditing={isEditing}
                onChange={handleChange}
                inputRef={firstInputRef}
              />

              <EditableField
                label="Last Name"
                name="profile.lastName"
                value={profile.lastName}
                className={FIELD_COL_SPAN_3}
                disabled={!isEditing}
                isEditing={isEditing}
                onChange={handleChange}
              />
              <FormInput
                label="Email Address"
                value={formatValue(formData.email)}
                className={FIELD_COL_SPAN_6}
                readOnly
                disabled={isEditing}
                inputClassName={`capitalize ${
                  isEditing
                    ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                    : ""
                }`}
              />
              {isSeller && (
                <>
                  <FormInput
                    label="Date of Birth"
                    value={formatValue(
                      formatDate(sellerProfile.dateOfBirth, false),
                    )}
                    className={FIELD_COL_SPAN_6}
                    readOnly
                    disabled={isEditing}
                    inputClassName={`capitalize ${
                      isEditing
                        ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                        : ""
                    }`}
                  />
                  <FormInput
                    label="City"
                    value={formatValue(
                      pickupAddress.city || businessAddress.city,
                    )}
                    className={FIELD_COL_SPAN_3}
                    readOnly
                    disabled={isEditing}
                    inputClassName={`capitalize ${
                      isEditing
                        ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                        : ""
                    }`}
                  />
                  <FormInput
                    label="Zip Code"
                    value={formatValue(
                      pickupAddress.postalCode || businessAddress.postalCode,
                    )}
                    className={FIELD_COL_SPAN_3}
                    readOnly
                    disabled={isEditing}
                    inputClassName={`capitalize ${
                      isEditing
                        ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                        : ""
                    }`}
                  />
                </>
              )}
              <FormInput
                label="Phone Number"
                value={formatValue(formData.phone)}
                className={FIELD_COL_SPAN_6}
                readOnly
                disabled={isEditing}
                inputClassName={`capitalize ${
                  isEditing
                    ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                    : ""
                }`}
              />
              <FormInput
                label="Referral Code"
                value={formatValue(formData.referralCode)}
                className={FIELD_COL_SPAN_6}
                readOnly
                disabled={isEditing}
                inputClassName={`capitalize ${
                  isEditing
                    ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                    : ""
                }`}
              />
            </FieldGrid>
          </ProfileSection>

          {hasSellerProfile && (
            <ProfileSection
              number={nextSectionNumber()}
              title="Business & KYC Details"
            >
              <FieldGrid>
                <FormInput
                  label="Display Name"
                  value={formatValue(sellerProfile.displayName)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="Legal Business Name"
                  value={formatValue(sellerProfile.legalBusinessName)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="Business Type"
                  value={formatValue(sellerProfile.businessType)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />

                <EditableField
                  label="Business Website"
                  name="sellerProfile.businessWebsite"
                  value={sellerProfile.businessWebsite}
                  type="url"
                  placeholder="https://example.com"
                  onChange={handleChange}
                  disabled={!isEditing}
                  className={FIELD_COL_SPAN_6}
                  isEditing={isEditing}
                />
                <FormInput
                  label="GST Number"
                  value={formatValue(sellerProfile.gstNumber)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="PAN Number"
                  value={formatValue(sellerProfile.panNumber)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />

                <FormInput
                  label="Aadhaar Number"
                  value={formatValue(sellerProfile.aadhaarNumber)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />

                <FormInput
                  label="Support Email"
                  value={formatValue(sellerProfile.supportEmail)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="Support Phone"
                  value={formatValue(sellerProfile.supportPhone)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <EditableField
                  label="Description"
                  name="sellerProfile.description"
                  value={sellerProfile.description}
                  onChange={handleChange}
                  disabled={!isEditing}
                  isEditing={isEditing}
                  multiline
                  rows={5}
                  maxLength={2000}
                  minLength={20}
                  helperText="Description must be 20–2000 characters."
                  limitMessage="Description limit reached (2000 characters)."
                  className={FIELD_COL_SPAN_12}
                />
              </FieldGrid>
            </ProfileSection>
          )}

          {hasSellerAddresses && (
            <ProfileSection
              number={nextSectionNumber()}
              title="Seller Addresses"
            >
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
                {hasAddressValue(businessAddress) && (
                  <AddressBlock
                    title="Business Address"
                    address={businessAddress}
                    isEditing={isEditing}
                  />
                )}
                {hasAddressValue(pickupAddress) && (
                  <AddressBlock
                    title="Pickup Address"
                    address={pickupAddress}
                    isEditing={isEditing}
                  />
                )}
              </div>
            </ProfileSection>
          )}

          {isSeller && hasValue(bankDetails) && (
            <ProfileSection number={nextSectionNumber()} title="Bank Details">
              <FieldGrid>
                <FormInput
                  label="Account Holder Name"
                  value={formatValue(bankDetails.accountHolderName)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="Account Number"
                  value={formatValue(bankDetails.accountNumber)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="IFSC Code"
                  value={formatValue(bankDetails.ifscCode)}
                  className={FIELD_COL_SPAN_6}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="Bank Name"
                  value={formatValue(bankDetails.bankName)}
                  className={FIELD_COL_SPAN_3}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
                <FormInput
                  label="Branch Name"
                  value={formatValue(bankDetails.branchName)}
                  className={FIELD_COL_SPAN_3}
                  readOnly
                  disabled={isEditing}
                  inputClassName={`capitalize ${
                    isEditing
                      ? "!bg-slate-100/80 !text-slate-400 border-slate-200 cursor-not-allowed select-none font-normal"
                      : ""
                  }`}
                />
              </FieldGrid>
            </ProfileSection>
          )}

          {hasSellerProfile && (
            <ProfileSection number={nextSectionNumber()} title="Documents">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-3">
                {documentCards.map((item) => (
                  <DocumentCard
                    key={item.key}
                    title={item.title}
                    url={item.url}
                    tone={item.tone}
                    onView={setPreviewDocument}
                  />
                ))}
              </div>
            </ProfileSection>
          )}
        </div>
      </div>
      <DocumentPreviewModal
        document={previewDocument}
        onClose={() => setPreviewDocument(null)}
      />
    </div>
  );
};

export default Profile;
