import { referralPartnerIdentity } from "../../utils/referralPartnerIdentity";
import PermissionGuard from "../../components/Atoms/PermissionGuard/PermissionGuard";
import { usePermission } from "../../_helpers/usePermission";
import React, { useEffect, useMemo, useState } from "react";
import { useFormik } from "formik";
import {
  ArrowLeft,
  BadgeIndianRupee,
  Check,
  Coins,
  Eye,
  FileText,
  GitBranch,
  Gift,
  Landmark,
  Link,
  Loader2,
  Pencil,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import { useListPage } from "../../hooks/useListPage";
import { useDispatch, useSelector } from "react-redux";
import { Link as RouterLink, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import DataTable from "../../components/Shared/DataTable";
import CopyButton from "../../components/Atoms/CopyButton/CopyButton";
import {
  ContentPanel,
  OrderLink,
  PageHeader,
  StatusBadge,
  SummaryCard,
} from "../../components/Shared";
import { SkeletonLoader } from "../../components/Loader/SkeletonLoader";
import {
  getReferralBonusAchievements,
  getReferralBonusProgress,
  getReferralBrandAssociates,
  getReferralCodes,
  updateReferralCode,
  getReferralCommissions,
  getReferralInfluencers,
  getReferralOrders,
  getReferralPayouts,
  promoteReferralInfluencer,
  reviewReferralInfluencerVerification,
  updateReferralInfluencerChildPermission,
  updateReferralInfluencerProfile,
  updateReferralInfluencerStatus,
} from "../../Redux/referralCommerceSlice";
import { formatDateTime12Hour, formatLabel } from "../../utils/formatters";
import DocumentPreviewModal from "../../components/Shared/DocumentPreviewModal";
import Tabs from "../../components/Shared/Tabs";
import VerificationDecisionModal from "../../components/Seller/VerificationDecisionModal";
import DefaultModal from "../../components/Atoms/Modal/DefaultRightSideModal";
import FormInput from "../../components/Atoms/FormInput/FormInput";
import { referralPartnerEditProfileValidationSchema } from "../../_helpers/validationSchemas";

const getBranchPayload = (branch = {}) =>
  branch?.normalized?.data || branch?.data?.data || branch?.data || {};

const getBranchList = (branch = {}) => {
  const payload = getBranchPayload(branch);
  if (Array.isArray(payload)) return payload;
  return payload?.list || payload?.items || [];
};

const getId = (record = {}) =>
  record.id ||
  record._id ||
  record.influencerId ||
  record.codeId ||
  record.payoutId;

const getReferralOrderOwnerId = (order = {}) =>
  order.codeOwnerInfluencerId ||
  order.code_owner_influencer_id ||
  order.influencerId ||
  order.influencer_id;

const fullName = (record = {}) => referralPartnerIdentity(record).name;

const shortId = (value) => (value ? String(value).slice(0, 12) : "-");

const formatAmount = (value) =>
  `INR ${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const formatCoins = (value) =>
  `${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} coins`;

const commissionTypeLabel = (entry = {}) => {
  if (entry.commissionType === "code_owner_base") {
    return entry.metadata?.recipientPartnerType === "growth_partner"
      ? "Growth Partner Base"
      : "Brand Associate Base";
  }
  return entry.commissionType || "-";
};

const commissionBasis = (entry = {}) => {
  const pool = Number(entry.metadata?.referralPoolAmount);
  const percent = Number(entry.percent);
  const coinValue = Number(entry.metadata?.coinValue || 1);
  if (Number.isFinite(pool) && Number.isFinite(percent)) {
    return `${formatAmount(pool)} pool × ${percent}% @ INR ${coinValue}/coin`;
  }
  return formatAmount(entry.basisAmount);
};

const formatDate = (value) => formatDateTime12Hour(value, "-");

const humanize = (value) => formatLabel(value, "-");

const firstValue = (...values) =>
  values.find((value) => String(value || "").trim().length > 0) || "";

const getVerificationData = (influencer = {}) => {
  const user = influencer.user || {};
  const profile = user.profile || {};
  const sellerProfile = influencer.sellerProfile || user.sellerProfile || {};
  const metadataDetails = influencer.metadata?.details || {};
  const kyc =
    influencer.kyc || user.kyc || influencer.sellerKyc || user.sellerKyc || {};
  const documents = {
    ...(metadataDetails.documents || {}),
    ...(sellerProfile.documents || {}),
    ...(sellerProfile.kycDocuments || {}),
    ...(kyc.documents || {}),
    ...(influencer.documents || {}),
    ...(influencer.kycDocuments || {}),
    ...(user.documents || {}),
    ...(user.kycDocuments || {}),
  };
  const payout = metadataDetails.payout || {};
  const bankDetails = {
    ...payout,
    ...(sellerProfile.bankDetails || {}),
    ...(user.bankDetails || {}),
    ...(influencer.bankDetails || {}),
    ...(influencer.bank || {}),
    ...(user.bank || {}),
  };

  return {
    documents,
    kyc,
    kycStatus: firstValue(
      influencer.kycStatus,
      influencer.kycVerificationStatus,
      kyc.verificationStatus,
      kyc.status,
      user.kycStatus,
      user.sellerProfile?.kycStatus,
      sellerProfile.kycStatus,
    ),
    bankStatus: firstValue(
      influencer.bankVerificationStatus,
      influencer.payoutProfileStatus,
      influencer.bankStatus,
      bankDetails.verificationStatus,
      bankDetails.status,
      user.bankVerificationStatus,
      user.sellerProfile?.bankVerificationStatus,
      sellerProfile.bankVerificationStatus,
    ),
    bankDetails,
    profile,
    panNumber: firstValue(
      influencer.pan,
      influencer.panNumber,
      user.pan,
      user.panNumber,
      profile.pan,
      profile.panNumber,
      kyc.pan,
      kyc.panNumber,
    ),
  };
};

const documentLabel = (key) =>
  String(key || "")
    .replace(/Url$/i, "")
    .replace(/([A-Z])/g, " $1")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^./, (character) => character.toUpperCase());

const documentEntries = (documents = {}) =>
  Object.entries(documents)
    .map(([key, value]) => [
      key,
      typeof value === "object"
        ? value?.url || value?.fileUrl || value?.path || value?.name || ""
        : value,
    ])
    .filter(([, value]) => value);

const CopyableValue = ({ value }) => (
  <span className="flex items-center gap-1.5">
    <span className="font-medium text-gray-800">{value || "-"}</span>
    <CopyButton
      value={value}
      label="Account number"
      className="h-7 w-7 border-0"
      size={14}
    />
  </span>
);

const refreshPartner = (dispatch, id, can) =>
  Promise.all(
    [
      [getReferralInfluencers, "influencer-management"],
      [getReferralCodes, "referral-codes"],
      [getReferralOrders, "referral-orders"],
      [getReferralPayouts, "referral-payouts"],
      [getReferralBonusProgress, "referral-bonus-progress"],
      [getReferralBonusAchievements, "referral-bonus-history"],
    ].map(([action, module]) =>
      can(module, "view")
        ? dispatch(action({ page: 1, limit: 200, influencerId: id }))
        : Promise.resolve(),
    ),
  );

const partnerTypeLabel = (value) =>
  value === "parent"
    ? "Growth Partner"
    : value === "child"
      ? "Brand Associate"
      : humanize(value);

const baseActionButtonClass =
  "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold tracking-wide transition-all duration-150 shadow-xs active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed";
const pendingApprovalButtonClass =
  "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300 hover:shadow-xs";
const approvedActionButtonClass =
  "border-emerald-500 bg-emerald-600 text-white hover:bg-emerald-700 hover:shadow-sm";
const rejectedActionButtonClass =
  "border-rose-200 bg-white text-rose-600 hover:bg-rose-50 hover:border-rose-300 hover:shadow-xs";

const findInfluencer = (items = [], influencerId) =>
  items.find((item) => String(getId(item)) === String(influencerId)) || null;

const ReferralPartnerDetailsSkeleton = ({ onBack }) => (
  <div className="space-y-5">
    <PageHeader
      title="Referral Partner Details"
      subtitle="Loading partner profile..."
      breadcrumbs={[
        { label: "Marketing" },
        { label: "Referral Partners" },
        { label: "Details" },
      ]}
      actions={
        <button type="button" className="admin-btn-primary" onClick={onBack}>
          <ArrowLeft size={16} />
          Back to partners
        </button>
      }
    />

    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="admin-card p-4">
          <SkeletonLoader height={14} width="45%" />
          <div className="mt-4">
            <SkeletonLoader height={28} width="60%" />
          </div>
        </div>
      ))}
    </div>

    <div className="admin-card overflow-hidden border-0 shadow-none">
      <div className="bg-[#f9f4eb] px-4 py-4">
        <div className="flex flex-wrap gap-2 rounded-md border-0 bg-[var(--admin-blue-soft)] p-1.5">
          {Array.from({ length: 4 }).map((_, index) => (
            <SkeletonLoader key={index} height={36} width={120} />
          ))}
        </div>
      </div>
      <div className="space-y-5 p-4">
        <div>
          <SkeletonLoader height={20} width={160} />
          <div className="mt-2">
            <SkeletonLoader height={14} width={280} />
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <div
              key={index}
              className="rounded-lg border border-gray-200 bg-gray-50 p-3"
            >
              <SkeletonLoader height={10} width="45%" />
              <div className="mt-3">
                <SkeletonLoader height={16} width="70%" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

const ReferralPartnerDetails = () => {
  const { can, permMap } = usePermission();
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const { id } = useParams();
  const referralState = useSelector((state) => state.referralCommerce || {});
  const navigatedInfluencer = location.state?.influencer;
  const returnTo = location.state?.returnTo;
  const [activeTab, setActiveTab] = useState("overview");
  const [previewDocument, setPreviewDocument] = useState(null);
  const [loadedDetailId, setLoadedDetailId] = useState(null);
  const [loadingAction, setLoadingAction] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editingCode, setEditingCode] = useState(null);
  const [codeLimit, setCodeLimit] = useState("");
  const commissionsList = useListPage({
    defaultPageSize: 10,
  });

  const [verificationModal, setVerificationModal] = useState({
    open: false,
    section: "kyc",
    title: "Reject verification",
    noteLabel: "Reason",
    notePlaceholder: "Add a reason...",
  });

  const influencers = useMemo(
    () => getBranchList(referralState.influencersData),
    [referralState.influencersData],
  );
  const brandAssociates = useMemo(
    () => getBranchList(referralState.brandAssociatesData),
    [referralState.brandAssociatesData],
  );
  const codes = useMemo(
    () =>
      getBranchList(referralState.codesData).filter(
        (code) => String(code.influencerId) === String(id),
      ),
    [id, referralState.codesData],
  );
  const orders = useMemo(
    () =>
      getBranchList(referralState.ordersData).filter(
        (order) => String(getReferralOrderOwnerId(order)) === String(id),
      ),
    [id, referralState.ordersData],
  );
  const commissions = useMemo(
    () =>
      getBranchList(referralState.commissionsData).filter(
        (entry) => String(entry.influencerId) === String(id),
      ),
    [id, referralState.commissionsData],
  );
  const payouts = useMemo(
    () =>
      getBranchList(referralState.payoutsData).filter(
        (payout) => String(payout.influencerId) === String(id),
      ),
    [id, referralState.payoutsData],
  );
  const bonusProgress = useMemo(
    () =>
      getBranchList(referralState.bonusProgressData).filter(
        (row) => String(row.influencer?.id) === String(id),
      ),
    [id, referralState.bonusProgressData],
  );
  const bonusAchievements = useMemo(
    () =>
      getBranchList(referralState.bonusAchievementsData).filter(
        (achievement) => String(achievement.influencerId) === String(id),
      ),
    [id, referralState.bonusAchievementsData],
  );

  const influencer = useMemo(
    () => findInfluencer(influencers, id) || navigatedInfluencer,
    [id, influencers, navigatedInfluencer],
  );
  const isAssociate = influencer?.influencerType === "child";
  const detailLoading = loadedDetailId !== id;

  const handleBack = () => {
    navigate(returnTo?.pathname || "/app/referral-commerce/influencers", {
      state: returnTo?.state,
    });
  };

  const openEditProfile = () => {
    if (!can("influencer-management", "update")) return;
    const user = influencer?.user || {};
    profileFormik.resetForm({
      values: {
        firstName: user.profile?.firstName || "",
        lastName: user.profile?.lastName || "",
        email: user.email || "",
        phone: user.phone || user.profile?.phone || "",
      },
    });

    setEditOpen(true);
  };

  const saveProfile = async (values) => {
    if (!can("influencer-management", "update")) return;

    setLoadingAction("profile");

    try {
      await dispatch(
        updateReferralInfluencerProfile({
          influencerId: id,
          ...values,
        }),
      ).unwrap();

      toast.success("Referral partner profile updated");
      setEditOpen(false);
      refreshPartner(dispatch, id, can);
    } catch (error) {
      toast.error(error || "Unable to update referral partner");
    } finally {
      setLoadingAction(null);
    }
  };

  const profileFormik = useFormik({
    initialValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
    },
    validationSchema: referralPartnerEditProfileValidationSchema,
    validateOnBlur: true,
    validateOnChange: true,
    onSubmit: saveProfile,
  });

  useEffect(() => {
    setActiveTab("overview");
  }, [id, influencer?.influencerType]);

  useEffect(() => {
    if (!id) return;

    setLoadedDetailId(null);
    refreshPartner(dispatch, id, can).finally(() => setLoadedDetailId(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, id, permMap]);

  useEffect(() => {
    if (
      !id ||
      influencer?.influencerType !== "parent" ||
      !can("influencer-management", "view")
    )
      return;
    dispatch(getReferralBrandAssociates({ parentId: id, page: 1, limit: 200 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, id, influencer?.influencerType, permMap]);

  useEffect(() => {
    if (!id) return;

    dispatch(
      getReferralCommissions({
        page: commissionsList.page,
        limit: commissionsList.pageSize,
        influencerId: id,
      }),
    );
  }, [dispatch, id, commissionsList.page, commissionsList.pageSize]);

  const getBranchTotal = (branch = {}) => {
    const payload = getBranchPayload(branch);

    return Number(
      payload?.total ??
        payload?.totalCount ??
        payload?.pagination?.total ??
        payload?.meta?.total ??
        payload?.meta?.totalItems ??
        branch?.total ??
        getBranchList(branch).length,
    );
  };

  const infoRows = useMemo(() => {
    if (!influencer) return [];
    const profileUser = influencer.user || {};
    const profile = profileUser.profile || {};
    return [
      { label: "Full name", value: fullName(profileUser) },
      { label: "Email", value: profileUser.email || "-" },
      { label: "Phone", value: profile.phone || profileUser.phone || "-" },
      // { label: "Profile ID", value: shortId(getId(influencer)) },
      // { label: "User ID", value: shortId(influencer.userId) },
      {
        label: "Role type",
        value: partnerTypeLabel(influencer.influencerType),
      },
      {
        label: "Status",
        value: <StatusBadge status={influencer.status} size="sm" />,
      },
      { label: "Primary code", value: influencer.primaryCode?.code || "-" },
      { label: "Hierarchy level", value: `Level ${influencer.level || 1}` },
      ...(influencer.influencerType === "child" ? [{
        label: "Growth Partner",
        value: (() => {
          const parentId = influencer.growthPartner?.id || influencer.parentInfluencerId;
          const parent = findInfluencer(influencers, parentId);
          const name = influencer.growthPartner?.name || (parent ? fullName(parent) : parentId ? "Name unavailable" : "Not assigned");
          return parentId ? (
            <RouterLink
              to={`/app/referral-commerce/influencers/view/${encodeURIComponent(parentId)}`}
              className="font-medium text-indigo-700 hover:underline focus-visible:underline"
              aria-label={`View Growth Partner: ${name}`}
            >
              {name}
            </RouterLink>
          ) : name;
        })(),
      }] : []),
      {
        label: "Available coins",
        value: formatCoins(influencer.wallet?.availableBalance),
      },
      { label: "Created", value: formatDate(influencer.createdAt) },
    ];
  }, [influencer, influencers]);

  const verificationData = useMemo(
    () => getVerificationData(influencer || {}),
    [influencer],
  );
  const isKycApproved = verificationData.kycStatus === "verified";
  const isBankApproved = verificationData.bankStatus === "verified";
  const verificationApproved = isKycApproved && isBankApproved;

  const runPartnerAction = async (action, actionKey) => {
    if (
      !can(
        "influencer-management",
        actionKey === "status" ? "status_change" : "update",
      )
    )
      return;
    if (!influencer || loadingAction) return;
    setLoadingAction(actionKey || "action");
    try {
      await action();
      refreshPartner(dispatch, id, can);
    } catch (error) {
      toast.error(error || "Unable to update referral partner");
    } finally {
      setLoadingAction(null);
    }
  };

  const reviewVerification = (section, decision) => {
    if (!can("influencer-management", "update")) return;
    if (decision === "rejected") {
      setVerificationModal({
        open: true,
        section,
        title:
          section === "kyc" ? "Reject KYC Documents" : "Reject Bank Details",
        noteLabel:
          section === "kyc" ? "KYC Rejection Reason" : "Bank Rejection Reason",
        notePlaceholder:
          section === "kyc"
            ? "Add a reason for rejecting KYC documents..."
            : "Add a reason for rejecting bank details...",
      });
      return;
    }

    runPartnerAction(async () => {
      await dispatch(
        reviewReferralInfluencerVerification({
          influencerId: getId(influencer),
          section,
          decision,
          reason: null,
        }),
      ).unwrap();
      toast.success(`${section === "kyc" ? "KYC" : "Bank"} ${decision}`);
    }, `${section}_${decision}`);
  };

  const handleVerificationDecisionSubmit = async (selectedDecision, note) => {
    const section = verificationModal.section;
    const reason = String(note || "").trim();
    const decision = selectedDecision || "rejected";

    if (decision === "rejected" && !reason) {
      throw new Error(
        `${section === "kyc" ? "KYC" : "Bank"} rejection reason is required`,
      );
    }

    setLoadingAction(`${section}_${decision}`);

    try {
      await dispatch(
        reviewReferralInfluencerVerification({
          influencerId: getId(influencer),
          section,
          decision,
          reason: reason || null,
        }),
      ).unwrap();

      toast.success(`${section === "kyc" ? "KYC" : "Bank"} ${decision}`);
      setVerificationModal((current) => ({ ...current, open: false }));
      refreshPartner(dispatch, id, can);
    } catch (error) {
      toast.error(
        error?.message || "Unable to update referral partner verification",
      );
      throw error;
    } finally {
      setLoadingAction(null);
    }
  };

  const updatePartnerStatus = () =>
    runPartnerAction(async () => {
      const nextStatus =
        influencer.status === "active" ? "suspended" : "active";
      await dispatch(
        updateReferralInfluencerStatus({
          influencerId: getId(influencer),
          status: nextStatus,
        }),
      ).unwrap();
      toast.success("Referral Partner status updated");
    }, "status");

  const togglePermission = () =>
    runPartnerAction(async () => {
      const canCreateChildren = !influencer.canCreateChildren;
      await dispatch(
        updateReferralInfluencerChildPermission({
          influencerId: getId(influencer),
          canCreateChildren,
          reason: canCreateChildren ? "Granted by Admin" : "Revoked by Admin",
        }),
      ).unwrap();
      toast.success(
        canCreateChildren
          ? "Child account permission granted"
          : "Child account permission revoked",
      );
    }, "permission");

  const promotePartner = () =>
    runPartnerAction(async () => {
      await dispatch(
        promoteReferralInfluencer({
          influencerId: getId(influencer),
          canCreateChildren: true,
        }),
      ).unwrap();
      toast.success("Brand Associate promoted to Growth Partner");
    }, "promote");

  const copyRegistrationLink = async () => {
    const link = influencer?.childRegistration?.registrationUrl;
    if (!link || !influencer.childRegistration?.shareable) {
      toast.error(
        "Grant child account permission before sharing this registration link",
      );
      return;
    }
    await navigator.clipboard.writeText(link);
    toast.success("Associate registration link copied");
  };

  const codeRows = useMemo(
    () =>
      codes.map((code) => ({
        key: getId(code),
        code: code.code,
        status: <StatusBadge status={code.status} size="sm" />,
        usage: `${code.usageCount || 0}${code.usageLimit ? ` / ${code.usageLimit}` : ""}`,
        created: formatDate(code.createdAt),
        actions: can("referral-codes", "update") ? (
          <button
            type="button"
            className="admin-btn-secondary !px-2 !py-1"
            onClick={() => {
              setEditingCode(code);
              setCodeLimit(code.usageLimit ?? "");
            }}
          >
            <Pencil size={14} aria-hidden="true" /> Edit limit
          </button>
        ) : null,
      })),
    [codes, can],
  );

  const orderRows = useMemo(
    () =>
      orders.map((order) => {
        const orderId =
          order.orderId || order.order_id || order.id || order._id;
        const orderNumber = order.orderNumber || order.order_number;
        const orderLabel = orderNumber || orderId || "-";

        return {
          key: getId(order) || orderId,
          order: orderId ? (
            <OrderLink orderId={orderId} orderNumber={orderNumber}>
              {orderLabel}
            </OrderLink>
          ) : (
            orderLabel
          ),
          code: order.code || "-",
          amount: formatAmount(order.eligibleAmount),
          status: <StatusBadge status={order.status} size="sm" />,
          created: formatDate(order.createdAt),
        };
      }),
    [orders],
  );

  const commissionRows = useMemo(
    () =>
      commissions.map((entry) => ({
        key: getId(entry),
        order: entry.orderNumber || entry.orderId || "-",
        type: commissionTypeLabel(entry),
        amount: formatCoins(entry.amount),
        basis: commissionBasis(entry),
        status: <StatusBadge status={entry.status} size="sm" />,
      })),
    [commissions],
  );

  const payoutRows = useMemo(
    () =>
      payouts.map((payout) => ({
        key: getId(payout),
        coins: formatCoins(payout.coinAmount ?? payout.amount),
        payable: formatAmount(
          payout.currencyAmount ??
            Number((payout.coinAmount ?? payout.amount) || 0) *
              Number(payout.coinValue || 1),
        ),
        method: payout.payoutMethod || "-",
        status: <StatusBadge status={payout.status} size="sm" />,
        requested: formatDate(payout.requestedAt || payout.createdAt),
      })),
    [payouts],
  );

  const brandAssociateRows = useMemo(
    () =>
      brandAssociates.map((associate) => ({
        key: getId(associate),
        associate: (
          <div className="min-w-0">
            <div className="truncate font-medium text-gray-900">
              {fullName(associate)}
            </div>
            <div className="truncate text-xs text-gray-500">
              {referralPartnerIdentity(associate).contact}
            </div>
          </div>
        ),
        code: associate.primaryCode?.code || "-",
        level: `Level ${associate.level || 2}`,
        wallet: formatCoins(associate.wallet?.availableBalance),
        status: <StatusBadge status={associate.status} size="sm" />,
        created: formatDate(associate.createdAt),
        actions: (
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded bg-[var(--admin-blue-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--admin-blue)] transition hover:bg-[var(--admin-blue)] hover:text-white"
            onClick={(event) => {
              event.stopPropagation();
              const associateId = getId(associate);
              if (!associateId) return;
              navigate(
                `/app/referral-commerce/influencers/view/${associateId}`,
                {
                  state: {
                    influencer: associate,
                    returnTo: {
                      pathname: `/app/referral-commerce/influencers/view/${id}`,
                      state: { influencer },
                    },
                  },
                },
              );
            }}
          >
            <Eye aria-hidden="true" size={14} /> View
          </button>
        ),
      })),
    [brandAssociates, id, influencer, navigate],
  );

  const activeSummaryCards = [
    {
      label: "Status",
      value: influencer?.status ? formatLabel(influencer.status) : "-",
      icon: <ShieldCheck aria-hidden="true" size={18} />,
      accent: "#e0f2fe",
      color: "#0284c7",
    },
    {
      label: "Wallet balance",
      value: formatCoins(influencer?.wallet?.availableBalance),
      icon: <Coins aria-hidden="true" size={18} />,
      accent: "#dcfce7",
      color: "#15803d",
    },
    {
      label:
        influencer?.influencerType === "parent"
          ? "Brand Associates"
          : "Referral codes",
      value: String(
        influencer?.influencerType === "parent"
          ? brandAssociates.length
          : codes.length,
      ),
      icon:
        influencer?.influencerType === "parent" ? (
          <GitBranch aria-hidden="true" size={18} />
        ) : (
          <Gift aria-hidden="true" size={18} />
        ),
      accent: "#ede9fe",
      color: "#7c3aed",
    },
    {
      label: "Total orders",
      value: String(orders.length),
      icon: <BadgeIndianRupee aria-hidden="true" size={18} />,
      accent: "#fef3c7",
      color: "#b45309",
    },
  ].filter((card) =>
    card.label === "Total orders"
      ? can("referral-orders", "view")
      : card.label === "Referral codes"
        ? can("referral-codes", "view")
        : true,
  );

  const detailTabs = useMemo(
    () =>
      [
        { value: "overview", label: "Overview" },
        { value: "codes", label: "Referral Codes", count: codeRows.length },
        ...(influencer?.influencerType === "parent"
          ? [
              {
                value: "associated-brands",
                label: "Brand Associate",
                count: brandAssociateRows.length,
              },
            ]
          : []),
        { value: "orders", label: "Orders", count: orderRows.length },
        {
          value: "commissions",
          label: "Commissions",
          count: commissionRows.length,
        },
        { value: "payouts", label: "Payouts", count: payoutRows.length },
        {
          value: "progress",
          label: "Bonus Progress",
          count: bonusProgress.length,
        },
        {
          value: "achievements",
          label: "Bonus History",
          count: bonusAchievements.length,
        },
        { value: "verification", label: "Verification" },
        { value: "actions", label: "Actions" },
      ].filter((tab) => {
        const modules = {
          codes: "referral-codes",
          orders: "referral-orders",
          commissions: "referral-ledger",
          payouts: "referral-payouts",
          progress: "referral-bonus-progress",
          achievements: "referral-bonus-history",
        };
        return !modules[tab.value] || can(modules[tab.value], "view");
      }),
    [
      can,
      codeRows.length,
      influencer?.influencerType,
      brandAssociateRows.length,
      orderRows.length,
      commissionRows.length,
      payoutRows.length,
      bonusProgress.length,
      bonusAchievements.length,
    ],
  );

  useEffect(() => {
    if (
      activeTab === "associated-brands" &&
      influencer &&
      influencer.influencerType !== "parent"
    ) {
      setActiveTab("overview");
    }
  }, [activeTab, influencer]);

  if (!influencer && id && detailLoading) {
    return <ReferralPartnerDetailsSkeleton onBack={handleBack} />;
  }

  if (!influencer && id) {
    return (
      <div className="space-y-4">
        <PageHeader
          title="Referral Partner Details"
          subtitle="Partner profile could not be found."
          breadcrumbs={[
            { label: "Marketing" },
            { label: "Referral Partners" },
            { label: "Details" },
          ]}
          actions={
            <button
              type="button"
              className="admin-btn-secondary !border-[var(--admin-navy)] !bg-[var(--admin-navy)] !text-white hover:!bg-[var(--admin-navy-dark)]"
              onClick={handleBack}
            >
              <ArrowLeft aria-hidden="true" size={16} />
              Back
            </button>
          }
        />
        <div className="admin-card p-6 text-sm text-gray-500">
          No partner matches this profile ID.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Referral Partner Details"
        backPath="/app/referral-commerce/influencers"
        onBack={() => navigate("/app/referral-commerce/influencers")}
        subtitle={fullName(influencer || {})}
        status={partnerTypeLabel(influencer?.influencerType)}
        breadcrumbs={[
          { label: "Marketing" },
          { label: "Referral Partners" },
          { label: "Details" },
        ]}
        actions={
          <div className="flex flex-wrap gap-2">
            <PermissionGuard module="influencer-management" action="update">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={openEditProfile}
              >
                <Pencil size={16} /> Edit profile
              </button>
            </PermissionGuard>
          </div>
        }
      />

      <DefaultModal
        isOpen={editOpen && can("influencer-management", "update")}
        onClose={() => setEditOpen(false)}
        onSubmit={() =>
          document.getElementById("edit-referral-partner-form")?.requestSubmit()
        }
        title="Edit Referral Partner"
        width="600px"
        isButtonView={false}
        showCloseButton={false}
        closeButtonText="Cancel"
        loading={loadingAction === "profile"}
      >
        <form
          id="edit-referral-partner-form"
          onSubmit={profileFormik.handleSubmit}
          noValidate
          className="space-y-5"
        >
          <div>
            <h3 className="text-sm font-semibold text-[var(--admin-navy)]">
              Personal Information
            </h3>
            <p className="mt-1 text-xs text-[var(--admin-muted)]">
              Update the referral partner's profile details.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <FormInput
              label="First name"
              name="firstName"
              type="text"
              required
              maxLength={80}
              limitMessage="First name cannot exceed 80 characters"
              value={profileFormik.values.firstName}
              error={
                profileFormik.touched.firstName &&
                profileFormik.errors.firstName
              }
              onChange={profileFormik.handleChange}
              onBlur={profileFormik.handleBlur}
              disabled={loadingAction === "profile"}
            />

            <FormInput
              label="Last name"
              name="lastName"
              type="text"
              required
              maxLength={80}
              limitMessage="Last name cannot exceed 80 characters"
              value={profileFormik.values.lastName}
              error={
                profileFormik.touched.lastName && profileFormik.errors.lastName
              }
              onChange={profileFormik.handleChange}
              onBlur={profileFormik.handleBlur}
              disabled={loadingAction === "profile"}
            />
            <FormInput
              label="Email"
              name="email"
              type="email"
              required
              value={profileFormik.values.email}
              error={profileFormik.touched.email && profileFormik.errors.email}
              onChange={profileFormik.handleChange}
              onBlur={profileFormik.handleBlur}
              disabled={loadingAction === "profile"}
            />

            <FormInput
              label="Phone"
              name="phone"
              type="text"
              inputMode="numeric"
              value={profileFormik.values.phone}
              error={profileFormik.touched.phone && profileFormik.errors.phone}
              onChange={(event) => {
                const value = event.target.value.replace(/\D/g, "");

                if (value.length > 10) return;

                profileFormik.setFieldValue("phone", value);
              }}
              onBlur={profileFormik.handleBlur}
              disabled={loadingAction === "profile"}
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-gray-200 pt-4">
            <button
              type="button"
              className="admin-btn-secondary"
              onClick={() => setEditOpen(false)}
              disabled={loadingAction === "profile"}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="button-primary-white"
              disabled={loadingAction === "profile"}
            >
              {loadingAction === "profile" ? (
                <span className="inline-flex items-center gap-2">
                  <Loader2 size={15} className="animate-spin" />
                  Saving...
                </span>
              ) : (
                "Save changes"
              )}
            </button>
          </div>
        </form>
      </DefaultModal>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {activeSummaryCards.map((card) => (
          <SummaryCard
            key={card.label}
            title={card.label}
            value={card.value}
            icon={card.icon}
            iconStyle={{ background: card.accent, color: card.color }}
          />
        ))}
      </div>

      <Tabs tabs={detailTabs} activeTab={activeTab} onChange={setActiveTab} />

      <div className="mt-4">
        {activeTab === "overview" && (
          <ContentPanel
            title="Partner Overview"
            description="View the partner's profile and referral hierarchy."
            bodyClassName="p-5"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {infoRows.map((row) => (
                <div
                  key={row.label}
                  className="rounded-lg border border-gray-200 bg-gray-50/70 p-3.5 transition hover:bg-gray-50"
                >
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                    {row.label}
                  </div>
                  <div className="mt-1.5 text-sm font-medium text-gray-800">
                    {row.value}
                  </div>
                </div>
              ))}
            </div>
          </ContentPanel>
        )}

        {activeTab === "codes" && can("referral-codes", "view") && (
          <ContentPanel
            title="Referral Codes"
            description="View and manage referral codes assigned to this partner, including their status and usage."
          >
            <DataTable
              columns={[
                { key: "code", label: "Referral Code" },
                { key: "status", label: "Status" },
                { key: "usage", label: "Usage" },
                { key: "created", label: "Created" },
                ...(can("referral-codes", "update")
                  ? [{ key: "actions", label: "Actions" }]
                  : []),
              ]}
              data={codeRows}
              loading={
                detailLoading || Boolean(referralState.codesData?.loading)
              }
              rowKey="key"
              emptyText="No referral codes found for this partner."
              cardClassName="overflow-hidden"
            />
          </ContentPanel>
        )}

        {influencer?.influencerType === "parent" &&
          activeTab === "associated-brands" && (
            <ContentPanel
              title="Associated Brands"
              description="View and manage brands associated with this Growth Partner, including their referral codes, hierarchy, available coins, and status."
            >
              <DataTable
                columns={[
                  { key: "associate", label: "Brand Associate" },
                  { key: "code", label: "Referral Code" },
                  { key: "level", label: "Hierarchy" },
                  { key: "wallet", label: "Available Coins" },
                  { key: "status", label: "Status" },
                  { key: "created", label: "Associated On" },
                  { key: "actions", label: "Actions" },
                ]}
                data={brandAssociateRows}
                loading={
                  detailLoading ||
                  Boolean(referralState.brandAssociatesData?.loading)
                }
                rowKey="key"
                onRowClick={(row) =>
                  navigate(
                    `/app/referral-commerce/influencers/view/${row.key}`,
                    {
                      state: {
                        influencer: brandAssociates.find(
                          (item) => String(getId(item)) === String(row.key),
                        ),
                        returnTo: {
                          pathname: `/app/referral-commerce/influencers/view/${id}`,
                          state: { influencer },
                        },
                      },
                    },
                  )
                }
                emptyText="No Brand Associates are linked to this Growth Partner."
                cardClassName="overflow-hidden"
              />
            </ContentPanel>
          )}

        {activeTab === "orders" && can("referral-orders", "view") && (
          <ContentPanel
            title="Referral Orders"
            description="View orders generated through this partner's referral codes, including order amounts and statuses."
          >
            <DataTable
              columns={[
                { key: "order", label: "Order" },
                { key: "code", label: "Code" },
                { key: "amount", label: "Amount" },
                { key: "status", label: "Status" },
                { key: "created", label: "Created" },
              ]}
              data={orderRows}
              loading={
                detailLoading || Boolean(referralState.ordersData?.loading)
              }
              rowKey="key"
              emptyText="No partner orders yet."
              cardClassName="overflow-hidden"
            />
          </ContentPanel>
        )}

        {activeTab === "commissions" && can("referral-ledger", "view") && (
          <ContentPanel
            title="Commission History"
            description="View commission transactions, including their type, calculation basis, earned coins, and status."
          >
            <DataTable
              columns={[
                { key: "type", label: "Type" },
                { key: "basis", label: "Basis" },
                { key: "amount", label: "Coins" },
                { key: "status", label: "Status" },
              ]}
              data={commissionRows}
              loading={
                detailLoading || Boolean(referralState.commissionsData?.loading)
              }
              rowKey="key"
              totalCount={getBranchTotal(referralState.commissionsData)}
              page={commissionsList.page}
              pageSize={commissionsList.pageSize}
              onPageChange={commissionsList.setPage}
              onPageSizeChange={commissionsList.setPageSize}
              emptyText="No commission entries found."
              cardClassName="overflow-hidden"
            />
          </ContentPanel>
        )}

        {activeTab === "payouts" && can("referral-payouts", "view") && (
          <ContentPanel
            title="Payout History"
            description="View payout requests, including coins, payable amounts, payment methods, statuses, and request dates."
          >
            <DataTable
              columns={[
                { key: "coins", label: "Coins" },
                { key: "payable", label: "Payable" },
                { key: "method", label: "Method" },
                { key: "status", label: "Status" },
                { key: "requested", label: "Requested" },
              ]}
              data={payoutRows}
              loading={
                detailLoading || Boolean(referralState.payoutsData?.loading)
              }
              rowKey="key"
              emptyText="No payout requests for this partner."
              cardClassName="overflow-hidden"
            />
          </ContentPanel>
        )}

        {activeTab === "progress" && can("referral-bonus-progress", "view") && (
          <ContentPanel
            title="Bonus Progress"
            description="Track the partner's bonus progress against assigned rules, including targets, completion percentages, and achievement status."
          >
            <DataTable
              columns={[
                { key: "rule", label: "Rule" },
                { key: "cycle", label: "Cycle" },
                { key: "target", label: "Target" },
                { key: "progress", label: "Progress" },
                { key: "status", label: "Status" },
              ]}
              data={bonusProgress.map((row) => ({
                key: `${getId(row.rule)}-${row.influencer?.id}-${row.cycleKey}`,
                rule: row.rule?.ruleName || "-",
                cycle: row.cycleKey || "-",
                target: Number(row.targetValue || 0).toLocaleString("en-IN"),
                progress: `${Number(row.progressPercent || 0).toFixed(2)}%`,
                status: row.existingAchievement ? (
                  <StatusBadge
                    status={row.existingAchievement.status}
                    size="sm"
                  />
                ) : (
                  <StatusBadge
                    status={row.achieved ? "achieved" : "in_progress"}
                    size="sm"
                  />
                ),
              }))}
              loading={
                detailLoading ||
                Boolean(referralState.bonusProgressData?.loading)
              }
              rowKey="key"
              emptyText="No bonus progress recorded."
              cardClassName="overflow-hidden"
            />
          </ContentPanel>
        )}

        {activeTab === "achievements" &&
          can("referral-bonus-history", "view") && (
            <ContentPanel
              title="Bonus Achievements"
              description="View the partner's completed bonus achievements, including bonus rules, cycles, earned coins, and achievement dates."
            >
              <DataTable
                columns={[
                  { key: "rule", label: "Rule" },
                  { key: "cycle", label: "Cycle" },
                  { key: "bonus", label: "Bonus Coins" },
                  { key: "status", label: "Status" },
                  { key: "achievedAt", label: "Achieved At" },
                ]}
                data={bonusAchievements.map((achievement) => ({
                  key: getId(achievement),
                  rule: achievement.ruleName || "-",
                  cycle: achievement.cycleKey || "-",
                  bonus: `${Number(achievement.bonusCoins || 0).toLocaleString("en-IN")} coins`,
                  status: <StatusBadge status={achievement.status} size="sm" />,
                  achievedAt: formatDate(
                    achievement.achievedAt || achievement.createdAt,
                  ),
                }))}
                loading={
                  detailLoading ||
                  Boolean(referralState.bonusAchievementsData?.loading)
                }
                rowKey="key"
                emptyText="No bonus achievements for this partner."
                cardClassName="overflow-hidden"
              />
            </ContentPanel>
          )}
        {activeTab === "verification" && (
          <ContentPanel
            title="Verification Details"
            description="Review the partner's submitted verification documents and bank account details."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* Document Cards */}
              {documentEntries(verificationData.documents).map(
                ([key, value], index) => {
                  const isAvailable = String(value).startsWith("http");
                  const iconColors = [
                    "border-purple-100 bg-purple-50 text-purple-600",
                    "border-red-100 bg-red-50 text-red-500",
                    "border-blue-100 bg-blue-50 text-blue-600",
                    "border-emerald-100 bg-emerald-50 text-emerald-600",
                  ];

                  return (
                    <div
                      key={key}
                      className="flex min-h-[155px] flex-col items-center justify-center rounded-lg border border-[#EADCC8] bg-white px-3 py-4 text-center transition-colors hover:border-[#D6A323] hover:bg-[#FFFCF7]"
                    >
                      <div
                        className={`mb-3 flex h-11 w-11 items-center justify-center rounded-lg border ${
                          iconColors[index % iconColors.length]
                        }`}
                      >
                        <FileText aria-hidden="true" size={20} />
                      </div>

                      <h4 className="text-sm font-semibold text-[#252345]">
                        {documentLabel(key)}
                      </h4>

                      <p className="mt-1 text-[11px] text-gray-400">
                        {isAvailable
                          ? "Document uploaded"
                          : value
                            ? String(value)
                            : "Document not uploaded"}
                      </p>

                      {isAvailable && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDocument({
                              label: documentLabel(key),
                              url: value,
                            })
                          }
                          className="mt-4 inline-flex items-center justify-center gap-2 rounded-md border border-[#BBD3FF] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2F6BFF] transition-colors hover:border-[#2F6BFF] hover:bg-blue-50"
                        >
                          <Eye aria-hidden="true" size={14} />
                          View Document
                        </button>
                      )}
                    </div>
                  );
                },
              )}

              {/* Bank Details Card */}
              <div className="flex min-h-[155px] flex-col items-center justify-center rounded-lg border border-[#EADCC8] bg-white px-3 py-4 text-center transition-colors hover:border-[#D6A323] hover:bg-[#FFFCF7]">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-600">
                  <Landmark aria-hidden="true" size={20} />
                </div>

                <h4 className="text-sm font-semibold text-[#252345]">
                  Bank Details
                </h4>

                <div className="mt-1 space-y-1 text-[11px] text-gray-400">
                  <p>
                    Bank:{" "}
                    <span className="font-medium text-[#252345]">
                      {verificationData.bankDetails.method === "upi"
                        ? `UPI: ${verificationData.bankDetails.upiId || "-"}`
                        : firstValue(
                            verificationData.bankDetails.bankName,
                            verificationData.bankDetails.bank,
                          ) || "-"}
                    </span>
                  </p>

                  <p className="flex items-center justify-center gap-1">
                    <span>Account:</span>
                    <span className="font-medium text-[#252345]">
                      <CopyableValue
                        value={firstValue(
                          verificationData.bankDetails.accountNumber,
                          verificationData.bankDetails.bankAccountNumber,
                          verificationData.bankDetails.accountNo,
                        )}
                      />
                    </span>
                  </p>

                  <p>
                    IFSC:{" "}
                    <span className="font-medium text-[#252345]">
                      {firstValue(
                        verificationData.bankDetails.ifscCode,
                        verificationData.bankDetails.ifsc,
                      ) || "-"}
                    </span>
                  </p>
                </div>
              </div>

              {/* Empty State */}
              {!documentEntries(verificationData.documents).length && (
                <div className="flex min-h-[155px] flex-col items-center justify-center rounded-lg border border-dashed border-gray-200 bg-gray-50/50 px-4 py-6 text-center">
                  <FileText
                    aria-hidden="true"
                    size={25}
                    className="mb-2 text-gray-400"
                  />
                  <p className="text-sm font-medium text-gray-600">
                    No documents submitted
                  </p>
                  <p className="mt-1 text-xs text-gray-400">
                    Uploaded documents will appear here.
                  </p>
                </div>
              )}
            </div>
          </ContentPanel>
        )}

        {activeTab === "actions" && (
          <ContentPanel
            title="Partner Actions"
            description="Manage the partner's account status, verification approvals, permissions, and partnership settings."
          >
            <div className="mb-4 flex items-center justify-between border-b border-gray-100 pb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Partner Actions
              </span>
              <StatusBadge status={influencer?.status} size="sm" />
            </div>

            <div className="flex flex-wrap gap-2.5">
              {(influencer?.kycStatus === "submitted" ||
                influencer?.kycStatus === "rejected") && (
                <PermissionGuard module="influencer-management" action="update">
                  <button
                    type="button"
                    className={`${baseActionButtonClass} ${pendingApprovalButtonClass}`}
                    disabled={!!loadingAction}
                    onClick={() => reviewVerification("kyc", "verified")}
                  >
                    {loadingAction === "kyc_verified" ? (
                      <Loader2
                        aria-hidden="true"
                        size={14}
                        className="animate-spin"
                      />
                    ) : (
                      <Check
                        aria-hidden="true"
                        size={14}
                        className="stroke-[2.5]"
                      />
                    )}
                    Approve KYC
                  </button>
                </PermissionGuard>
              )}
              {(influencer?.kycStatus === "submitted" ||
                influencer?.kycStatus === "verified") && (
                <PermissionGuard module="influencer-management" action="update">
                  <button
                    type="button"
                    className={`${baseActionButtonClass} ${rejectedActionButtonClass}`}
                    disabled={!!loadingAction}
                    onClick={() => reviewVerification("kyc", "rejected")}
                  >
                    {loadingAction === "kyc_rejected" ? (
                      <Loader2
                        aria-hidden="true"
                        size={14}
                        className="animate-spin"
                      />
                    ) : (
                      <X
                        aria-hidden="true"
                        size={14}
                        className="stroke-[2.5]"
                      />
                    )}
                    Reject KYC
                  </button>
                </PermissionGuard>
              )}
              {(influencer?.payoutProfileStatus === "submitted" ||
                influencer?.payoutProfileStatus === "rejected") && (
                <PermissionGuard module="influencer-management" action="update">
                  <button
                    type="button"
                    className={`${baseActionButtonClass} ${pendingApprovalButtonClass}`}
                    disabled={!!loadingAction}
                    onClick={() => reviewVerification("bank", "verified")}
                  >
                    {loadingAction === "bank_verified" ? (
                      <Loader2
                        aria-hidden="true"
                        size={14}
                        className="animate-spin"
                      />
                    ) : (
                      <Check
                        aria-hidden="true"
                        size={14}
                        className="stroke-[2.5]"
                      />
                    )}
                    Verify Bank
                  </button>
                </PermissionGuard>
              )}
              {(influencer?.payoutProfileStatus === "submitted" ||
                influencer?.payoutProfileStatus === "verified") && (
                <PermissionGuard module="influencer-management" action="update">
                  <button
                    type="button"
                    className={`${baseActionButtonClass} ${rejectedActionButtonClass}`}
                    disabled={!!loadingAction}
                    onClick={() => reviewVerification("bank", "rejected")}
                  >
                    {loadingAction === "bank_rejected" ? (
                      <Loader2
                        aria-hidden="true"
                        size={14}
                        className="animate-spin"
                      />
                    ) : (
                      <X
                        aria-hidden="true"
                        size={14}
                        className="stroke-[2.5]"
                      />
                    )}
                    Reject Bank
                  </button>
                </PermissionGuard>
              )}
              <PermissionGuard
                module="influencer-management"
                action="status_change"
              >
                <button
                  type="button"
                  className={`${baseActionButtonClass} ${
                    influencer?.status === "active"
                      ? "border-amber-200 bg-white text-amber-700 hover:bg-amber-50 hover:border-amber-300 hover:shadow-xs"
                      : verificationApproved
                        ? approvedActionButtonClass
                        : pendingApprovalButtonClass
                  }`}
                  disabled={!!loadingAction}
                  onClick={updatePartnerStatus}
                >
                  {loadingAction === "status" ? (
                    <Loader2
                      aria-hidden="true"
                      size={14}
                      className="animate-spin"
                    />
                  ) : influencer?.status === "active" ? (
                    <X aria-hidden="true" size={14} className="stroke-[2.5]" />
                  ) : (
                    <Check
                      aria-hidden="true"
                      grid
                      grid-cols-1
                      gap-4
                      size={14}
                      className="stroke-[2.5]"
                    />
                  )}
                  {influencer?.status === "pending"
                    ? "Approve account"
                    : influencer?.status === "active"
                      ? "Suspend partner"
                      : "Reactivate partner"}
                </button>
              </PermissionGuard>
              <PermissionGuard module="influencer-management" action="update">
                <button
                  type="button"
                  className={`${baseActionButtonClass} ${
                    influencer?.canCreateChildren
                      ? "border-orange-200 bg-white text-orange-700 hover:bg-orange-50 hover:border-orange-300 hover:shadow-xs"
                      : "border-sky-200 bg-sky-50/70 text-sky-700 hover:bg-sky-100 hover:border-sky-300 hover:shadow-xs"
                  }`}
                  disabled={!!loadingAction}
                  onClick={togglePermission}
                >
                  {loadingAction === "permission" ? (
                    <Loader2
                      aria-hidden="true"
                      size={14}
                      className="animate-spin"
                    />
                  ) : influencer?.canCreateChildren ? (
                    <X aria-hidden="true" size={14} className="stroke-[2.5]" />
                  ) : (
                    <UserPlus aria-hidden="true" size={14} />
                  )}
                  {influencer?.canCreateChildren
                    ? "Revoke child creation"
                    : "Grant child creation"}
                </button>
              </PermissionGuard>
              {influencer?.childRegistration?.shareable && (
                <button
                  type="button"
                  className={`${baseActionButtonClass} border-[var(--admin-navy)]/15 bg-white text-[var(--admin-navy)] hover:bg-[var(--admin-blue-soft)] hover:border-[var(--admin-navy)]/30 hover:shadow-xs`}
                  onClick={copyRegistrationLink}
                >
                  <Link aria-hidden="true" size={14} />
                  Copy registration link
                </button>
              )}
              {!(
                influencer?.influencerType === "parent" &&
                influencer?.canCreateChildren
              ) && (
                <PermissionGuard module="influencer-management" action="update">
                  <button
                    type="button"
                    className={`${baseActionButtonClass} border-violet-200 bg-white text-violet-700 hover:bg-violet-50 hover:border-violet-300 hover:shadow-xs`}
                    disabled={!!loadingAction}
                    onClick={promotePartner}
                  >
                    {loadingAction === "promote" ? (
                      <Loader2
                        aria-hidden="true"
                        size={14}
                        className="animate-spin"
                      />
                    ) : (
                      <GitBranch aria-hidden="true" size={14} />
                    )}
                    Promote to Growth Partner
                  </button>
                </PermissionGuard>
              )}
            </div>
          </ContentPanel>
        )}
      </div>

      <DefaultModal
        isOpen={Boolean(editingCode) && can("referral-codes", "update")}
        onClose={() => {
          if (loadingAction !== "code-limit") setEditingCode(null);
        }}
        title="Edit referral code limit"
        onSubmit={() =>
          document.getElementById("edit-code-limit-form")?.requestSubmit()
        }
        submitButtonText="Save limit"
        loading={loadingAction === "code-limit"}
      >
        <form
          id="edit-code-limit-form"
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (
              !editingCode ||
              !can("referral-codes", "update") ||
              loadingAction === "code-limit"
            )
              return;
            const usageLimit = codeLimit === "" ? null : Number(codeLimit);
            if (
              usageLimit !== null &&
              (!Number.isSafeInteger(usageLimit) ||
                usageLimit < Math.max(1, Number(editingCode.usageCount || 0)))
            ) {
              toast.error(
                "Limit must be a whole number at least equal to current usage, or blank for unlimited.",
              );
              return;
            }
            setLoadingAction("code-limit");
            try {
              await dispatch(
                updateReferralCode({ codeId: getId(editingCode), usageLimit }),
              ).unwrap();
              await refreshPartner(dispatch, id, can);
              setEditingCode(null);
              toast.success("Referral code limit updated");
            } catch (error) {
              toast.error(
                error?.message ||
                  error ||
                  "Unable to update referral code limit",
              );
            } finally {
              setLoadingAction(null);
            }
          }}
        >
          <p>
            {editingCode?.code} · Used {editingCode?.usageCount || 0} times
          </p>
          <label className="admin-label" htmlFor="referral-code-limit">
            Total usage limit
          </label>
          <input
            id="referral-code-limit"
            className="admin-input"
            type="number"
            step="1"
            min={Math.max(1, Number(editingCode?.usageCount || 0))}
            value={codeLimit}
            onChange={(event) => setCodeLimit(event.target.value)}
            disabled={loadingAction === "code-limit"}
          />
          <p className="text-sm text-[var(--admin-muted)]">
            Leave blank for unlimited usage. Existing usage is preserved.
          </p>
        </form>
      </DefaultModal>

      <VerificationDecisionModal
        isOpen={
          verificationModal.open && can("influencer-management", "update")
        }
        onClose={() =>
          setVerificationModal((current) => ({ ...current, open: false }))
        }
        onSubmit={handleVerificationDecisionSubmit}
        title={verificationModal.title}
        decisionLabel={
          verificationModal.section === "kyc" ? "KYC Decision" : "Bank Decision"
        }
        options={[{ value: "rejected", label: "Reject" }]}
        defaultDecision="rejected"
        rejectionValue="rejected"
        rejectionLabel={verificationModal.noteLabel}
        submitText="Submit"
        showNoteField
        noteLabel={verificationModal.noteLabel}
        notePlaceholder={verificationModal.notePlaceholder}
        noteRequired
      />

      {previewDocument && (
        <DocumentPreviewModal
          document={previewDocument}
          onClose={() => setPreviewDocument(null)}
        />
      )}
    </div>
  );
};

export default ReferralPartnerDetails;
