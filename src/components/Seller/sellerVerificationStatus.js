import { AUTH_ROUTES } from "../../pages/auth/authRoutes";

export const VERIFICATION_REJECTED_CASES = [
  "kyc_rejected",
  "bank_rejected",
  "both_rejected",
  "organization_rejected",
];

export const VERIFICATION_PENDING_CASES = [
  "pending",
  "kyc_approved_bank_pending",
  "bank_approved_kyc_pending",
  "store_approval_pending",
];

export const VERIFICATION_APPROVED_CASES = [
  "both_approved",
  "already_approved",
];

export const hasApprovedSellerOrganization = (flowState = {}) =>
  flowState.hasApprovedOrganization === true ||
  flowState.organizationSummary?.hasApprovedOrganization === true ||
  flowState.onboarding?.organizationSummary?.hasApprovedOrganization === true;

export const getVerificationCase = (flowState) => {
  if (!flowState) return null;

  const kycStatus = flowState.kycStatus || "not_started";
  const bankStatus =
    flowState.bankStatus ||
    flowState.bankVerificationStatus ||
    flowState.sellerProfile?.bankVerificationStatus ||
    "not_started";

  const approvalModalSeen =
    flowState.approvalModalSeen ||
    localStorage.getItem("sellerApprovalModalSeen") === "true";

  const kycRejected =
    kycStatus === "rejected" || kycStatus === "resubmit_required";
  const bankRejected =
    bankStatus === "rejected" || bankStatus === "resubmit_required";
  const kycApproved = kycStatus === "approved" || kycStatus === "verified";
  const bankApproved = bankStatus === "approved" || bankStatus === "verified";
  const organizationApprovalStatus =
    flowState.organization?.approvalStatus ||
    flowState.sellerProfile?.organizationApprovalStatus ||
    flowState.sellerProfile?.approvalStatus;
  const organizationRejected = ["rejected", "resubmit_required"].includes(
    String(organizationApprovalStatus || "").toLowerCase(),
  );
  const bankDetailsCompleted =
    flowState.requirements?.bankDetails?.completed === true ||
    Boolean(flowState.sellerProfile?.bankDetails);
  const kycPending = ["pending", "submitted", "under_review"].includes(
    kycStatus,
  );
  const bankPending =
    ["pending", "submitted", "under_review"].includes(bankStatus) ||
    (bankStatus === "not_submitted" && bankDetailsCompleted);

  const isFullyApproved = kycApproved && bankApproved;

  if (kycRejected && bankRejected) return "both_rejected";
  if (kycRejected) return "kyc_rejected";
  if (bankRejected) return "bank_rejected";
  if (organizationRejected) return "organization_rejected";
  if (isFullyApproved && !hasApprovedSellerOrganization(flowState)) return "store_approval_pending";
  if (isFullyApproved && approvalModalSeen) return "already_approved";
  if (isFullyApproved) return "both_approved";
  if (kycApproved && bankPending) return "kyc_approved_bank_pending";
  if (bankApproved && kycPending) return "bank_approved_kyc_pending";
  return "pending";
};

export const getRejectedOnboardingEditSection = (flowState, verificationCase) => {
  const rejectedFields = new Set(
    flowState?.sellerProfile?.kycRejectedFields || flowState?.kycRejectedFields || [],
  );
  if (["gst", "address", "documents"].some((field) => rejectedFields.has(field))) {
    return "business";
  }
  if (["pan", "aadhaar"].some((field) => rejectedFields.has(field))) {
    return "kyc";
  }
  if (verificationCase === "bank_rejected") return "bank";
  if (verificationCase === "kyc_rejected" || verificationCase === "both_rejected") {
    return "kyc";
  }

  const stepRejections =
    flowState?.organization?.stepRejections ||
    flowState?.sellerProfile?.metadata?.stepRejections ||
    {};
  if (stepRejections.kyc) return "kyc";
  if (stepRejections.gst || stepRejections.address || stepRejections.documents) {
    return "business";
  }
  if (stepRejections.bank) return "bank";
  return verificationCase === "organization_rejected" ? "business" : "kyc";
};

export const getSellerStatusRoute = (
  flowState,
  fallback = AUTH_ROUTES.SELLER_STATUS_PENDING,
) => {
  const verificationCase = getVerificationCase(flowState);

  if (VERIFICATION_APPROVED_CASES.includes(verificationCase)) {
    return AUTH_ROUTES.SELLER_STATUS_APPROVED;
  }

  if (VERIFICATION_REJECTED_CASES.includes(verificationCase)) {
    return AUTH_ROUTES.SELLER_STATUS_REJECTED;
  }

  return fallback;
};

export const isSellerFlowPath = (pathname = "") =>
  pathname.startsWith(AUTH_ROUTES.ONBOARDING) ||
  pathname.startsWith(AUTH_ROUTES.SELLER_STATUS_BASE) ||
  pathname === AUTH_ROUTES.VERIFICATION_COMPLETE;
