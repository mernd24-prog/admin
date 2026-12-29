import React, { useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import { MdStar, MdStarBorder } from "react-icons/md";
import { createProductReview } from "../../../../Redux/adminCoreSlice";
import { ENDPOINTS } from "../../../../_helpers/endpoints";
import { axiosPrivate } from "../../../../_helpers/axiosProvider";
import { getStoredUser } from "../../../../_helpers/authStorage";
import MultiImageUpload from "../../../../components/Atoms/ImageGallery/MultiImageUpload";
import FilterSelect from "../../../../components/Atoms/FilterSelect/FilterSelect";
import FormInput from "../../../../components/Atoms/FormInput/FormInput";
import DefaultModal from "../../../../components/Atoms/Modal/DefaultRightSideModal";

const FIELD_LIMITS = { buyerName: 50, title: 200, reviewText: 2000 };
const LIMIT_MESSAGES = {
  buyerName: `Reviewer name cannot exceed ${FIELD_LIMITS.buyerName} characters.`,
  title: `Title cannot exceed ${FIELD_LIMITS.title} characters.`,
  reviewText: `Review cannot exceed ${FIELD_LIMITS.reviewText} characters.`,
};

const STATUSES = [
  { value: "published", label: "Published" },
  { value: "pending", label: "Pending" },
  { value: "hidden", label: "Hidden" },
];

const EMPTY_REVIEW = {
  buyerName: "",
  rating: 0,
  title: "",
  reviewText: "",
  media: [],
  status: "published",
};

const normalizeList = (response) => {
  const root = response?.data?.data || response?.data || {};
  const items = Array.isArray(root)
    ? root
    : root.list || root.items || root.rows || root.products || [];
  return Array.isArray(items) ? items : [];
};

const productId = (product = {}) =>
  product._id || product.id || product.productId || "";

const productLabel = (product = {}) =>
  product.title ||
  product.name ||
  product.productName ||
  product.slug ||
  productId(product);

const loadProductOptions = async (input = "") => {
  const search = input.trim() || undefined;
  try {
    const response = await axiosPrivate.get(ENDPOINTS.products.list, {
      params: { q: search, search, limit: 12, includeAllStatuses: true },
    });
    return normalizeList(response).map((product) => ({
      value: productId(product),
      label: productLabel(product),
    }));
  } catch (error) {
    toast.error(error?.response?.data?.message || "Failed to load products");
    return [];
  }
};

const readSessionUser = () => {
  try {
    return JSON.parse(sessionStorage.getItem("EcomAdmin") || "null") || {};
  } catch {
    return {};
  }
};

const getCurrentAdminId = () => {
  const user = getStoredUser() || {};
  const sessionUser = readSessionUser();
  return (
    user._id ||
    user.id ||
    user.userId ||
    sessionUser._id ||
    sessionUser.id ||
    sessionUser.userId ||
    ""
  );
};

function StarRating({ value, onChange }) {
  const [hovered, setHovered] = useState(0);
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          onClick={() => onChange(star)}
          onMouseEnter={() => setHovered(star)}
          onMouseLeave={() => setHovered(0)}
          className="text-2xl transition-colors"
          aria-label={`${star} star`}
        >
          {star <= (hovered || value) ? (
            <MdStar className="text-yellow-400" />
          ) : (
            <MdStarBorder className="text-gray-300" />
          )}
        </button>
      ))}
      <span className="ml-1 text-xs text-gray-500">{value || 0}/5</span>
    </div>
  );
}

const AddProductReview = ({ isOpen, onClose, onCreated }) => {
  const dispatch = useDispatch();
  const [selectedProduct, setSelectedProduct] = useState(null);
  const selectedProductId = selectedProduct?.value;
  const [form, setForm] = useState(EMPTY_REVIEW);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [existingReview, setExistingReview] = useState(null);
  const [saving, setSaving] = useState(false);

  const handleTextChange = ({ target: { name, value } }) =>
    setForm((current) => ({ ...current, [name]: value }));

  const lengthError = (name) =>
    form[name].length > FIELD_LIMITS[name] ? LIMIT_MESSAGES[name] : undefined;

  useEffect(() => {
    if (!isOpen) {
      setSelectedProduct(null);
      setForm(EMPTY_REVIEW);
      setExistingReview(null);
    }
  }, [isOpen]);

  useEffect(() => {
    let cancelled = false;
    const loadExistingReview = async () => {
      const adminId = getCurrentAdminId();
      if (!isOpen || !selectedProductId || !adminId) {
        setExistingReview(null);
        setLoadingExisting(false);
        return;
      }

      setLoadingExisting(true);
      try {
        const response = await axiosPrivate.get(
          ENDPOINTS.platform.productReviews,
          {
            params: {
              productId: selectedProductId,
              buyerId: adminId,
              limit: 1,
              sortBy: "createdAt",
              sortOrder: "desc",
            },
          },
        );
        if (cancelled) return;
        const [review] = normalizeList(response);
        setExistingReview(review || null);
        setForm((current) => {
          return {
            ...current,
            buyerName:
              review?.buyerName === "Admin Review"
                ? ""
                : review?.buyerName || "",
            rating: review?.rating ?? EMPTY_REVIEW.rating,
            title: review?.title || "",
            reviewText: review?.reviewText || "",
            media: Array.isArray(review?.media) ? review.media : [],
            status: review?.status || "published",
          };
        });
      } catch (error) {
        if (cancelled) return;
        setExistingReview(null);
        toast.error(
          error?.response?.data?.message || "Failed to check existing review",
        );
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    };

    loadExistingReview();
    return () => {
      cancelled = true;
    };
  }, [selectedProductId, isOpen]);

  const handleSubmit = async () => {
    if (!selectedProductId) {
      toast.warning("Please select a product");
      return;
    }
    if (!form.rating) {
      toast.warning("Please select a rating");
      return;
    }
    if (!form.reviewText.trim()) {
      toast.warning("Please write a review");
      return;
    }
    if (Object.keys(FIELD_LIMITS).some(lengthError)) return;

    setSaving(true);
    try {
      await dispatch(
        createProductReview({
          ...form,
          productId: selectedProductId,
          buyerName: form.buyerName.trim(),
          reviewText: form.reviewText.trim(),
          title: form.title.trim(),
        }),
      ).unwrap();
      toast.success(
        existingReview
          ? "Review updated successfully"
          : "Review added successfully",
      );
      onCreated?.();
      onClose();
    } catch (error) {
      toast.error(error?.message || error || "Failed to add review");
    } finally {
      setSaving(false);
    }
  };

  const setMedia = (updater) => {
    setForm((current) => ({
      ...current,
      media:
        typeof updater === "function" ? updater(current.media || []) : updater,
    }));
  };
  if (!isOpen) return null;

  return (
    <DefaultModal
      isOpen={isOpen}
      onClose={onClose}
      onSubmit={handleSubmit}
      title={existingReview ? "Edit Product Review" : "Add Product Review"}
      isButtonView={true}
      submitButtonText={existingReview ? "Update Review" : "Add Review"}
      closeButtonText="Cancel"
      loading={saving || loadingExisting}
      width="600px"
    >
      <div className="space-y-5">
        {/* ==================== Review Information ==================== */}
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Review Information
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              {existingReview
                ? "Update the selected product review details."
                : "Add a review for a selected product."}
            </p>
          </div>

          <div className="space-y-4">
            {/* Product */}
            <div>
              <FilterSelect
                label="Product"
                name="productId"
                inputId="review-product"
                required
                loadOptions={loadProductOptions}
                value={selectedProduct}
                onChange={(product) => {
                  setSelectedProduct(product);
                  setForm((current) => ({
                    ...current,
                    rating: EMPTY_REVIEW.rating,
                  }));
                }}
                placeholder="Select product"
                isSearchable
                isClearable
              />

              {selectedProduct && (
                <p className="mt-1.5 truncate text-xs text-gray-400">
                  Product ID: {selectedProductId}
                </p>
              )}

              {loadingExisting && (
                <p className="mt-1.5 text-xs text-gray-400">
                  Checking existing review...
                </p>
              )}

              {!loadingExisting && existingReview && (
                <div className="mt-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2">
                  <p className="text-xs font-medium text-[var(--admin-navy)]">
                    Existing review found. You are editing the saved review.
                  </p>
                </div>
              )}
            </div>

            {/* Reviewer + Status */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                label="Reviewer Name"
                name="buyerName"
                value={form.buyerName}
                onChange={handleTextChange}
                placeholder="Admin name"
                helperText="Leave blank to use the logged-in admin name."
                maxLength={FIELD_LIMITS.buyerName}
                limitMessage={LIMIT_MESSAGES.buyerName}
                error={lengthError("buyerName")}
                showLengthCount={false}
              />

              {/* Status */}
              <div>
                <FilterSelect
                  label="Status"
                  options={STATUSES}
                  value={
                    STATUSES.find(
                      (option) =>
                        String(option.value) === String(form.status || ""),
                    ) || null
                  }
                  onChange={(option) => {
                    setForm((current) => ({
                      ...current,
                      status: option?.value || "",
                    }));
                  }}
                  placeholder="Select status"
                  isSearchable={false}
                  isClearable={false}
                />
              </div>
            </div>
          </div>
        </div>

        {/* ==================== Rating & Content ==================== */}
        <div className="rounded-xl border border-gray-200 bg-white p-4">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-[#1E293B]">
              Rating & Content
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Add the rating and written feedback for the product.
            </p>
          </div>

          <div className="space-y-4">
            {/* Rating */}
            <div>
              <label className="mb-1.5 block text-sm font-medium text-[#1E293B]">
                Rating <span className="text-red-500">*</span>
              </label>

              <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5">
                <StarRating
                  value={form.rating}
                  onChange={(rating) =>
                    setForm((current) => ({
                      ...current,
                      rating,
                    }))
                  }
                />
              </div>
            </div>

            <FormInput
              label="Title"
              name="title"
              value={form.title}
              onChange={handleTextChange}
              placeholder="Enter review title"
              maxLength={FIELD_LIMITS.title}
              limitMessage={LIMIT_MESSAGES.title}
              error={lengthError("title")}
            />

            <FormInput
              label="Review"
              name="reviewText"
              type="textarea"
              rows={4}
              required
              value={form.reviewText}
              onChange={handleTextChange}
              placeholder="Write review..."
              maxLength={FIELD_LIMITS.reviewText}
              limitMessage={LIMIT_MESSAGES.reviewText}
              error={lengthError("reviewText")}
            />
          </div>
        </div>

        {/* ==================== Review Photos ==================== */}
        <div className="rounded-xl">
          <div className="rounded-lg border border-dashed border-gray-300 bg-gray-50/60 p-3">
            <MultiImageUpload
              label="Review Photos"
              images={form.media}
              setImages={setMedia}
              maxFiles={5}
              type="PRODUCT_REVIEWS"
              isDisabled={saving}
            />
          </div>
        </div>
      </div>
    </DefaultModal>
  );
};

export default AddProductReview;
