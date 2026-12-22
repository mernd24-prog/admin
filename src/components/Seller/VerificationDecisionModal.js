import React, { useState, useEffect } from "react";
import DefaultMiddleModal from "../Atoms/Modal/DefaultMiddleModal ";

/**
 * Reusable modal for KYC / bank / onboarding verification decisions.
 *
 * Props:
 *  isOpen          - boolean
 *  onClose         - () => void
 *  onSubmit        - (decision: string, rejectionReason?: string) => Promise<void>
 *  title           - string  (modal heading)
 *  decisionLabel   - string  (label for the dropdown, e.g. "KYC Decision")
 *  options         - Array<{ value: string, label: string }>
 *  defaultDecision - string  (pre-selected option value)
 *  rejectionValue  - string  (which option value triggers the reason textarea, e.g. "rejected")
 *  rejectionLabel  - string  (label for the rejection reason field)
 *  submitText      - string
 */
const VerificationDecisionModal = ({
  isOpen,
  onClose,
  onSubmit,
  title = "Verification Decision",
  description = "",
  decisionLabel = "Decision",
  options = [],
  defaultDecision = "",
  rejectionValue = "rejected",
  rejectionLabel = "Rejection Reason",
  submitText = "Submit",
  showNoteField = false,
  noteLabel = "Note",
  notePlaceholder = "Add a note...",
  noteRequired = false,
  referenceLabel = "",
  referencePlaceholder = "",
  referenceOptions = {},
  rejectionValues = [],
  rejectionFieldOptions = [],
}) => {
  const [decision, setDecision] = useState(defaultDecision);
  const [rejectionReason, setRejectionReason] = useState("");
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [rejectionFields, setRejectionFields] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setDecision(defaultDecision);
      setRejectionReason("");
      setNote("");
      setReference("");
      setRejectionFields([]);
      setError("");
    }
  }, [isOpen, defaultDecision]);

  const needsReason = !showNoteField && (decision === rejectionValue || rejectionValues.includes(decision));
  const referenceConfig = referenceOptions[decision];
  const currentReferenceLabel = referenceConfig?.label ?? referenceLabel;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (referenceConfig?.required && !reference.trim()) {
      setError(`${currentReferenceLabel} is required`);
      return;
    }

    if (showNoteField) {
      if (noteRequired && !note.trim()) {
        setError(`${noteLabel} is required`);
        return;
      }
      setError("");
      setLoading(true);
      try {
        await onSubmit(decision, note.trim(), reference.trim());
        onClose();
      } catch (err) {
        setError(err?.message || "Something went wrong");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (needsReason && !rejectionReason.trim()) {
      setError(`${rejectionLabel} is required`);
      return;
    }
    if (needsReason && rejectionFieldOptions.length && !rejectionFields.length) {
      setError("Select at least one rejected detail.");
      return;
    }

    setError("");
    setLoading(true);
    try {
      await onSubmit(
        decision,
        showNoteField ? note.trim() : needsReason ? rejectionReason.trim() : null,
        reference.trim(),
        rejectionFields,
      );
      onClose();
    } catch (err) {
      setError(err?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <DefaultMiddleModal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      isButtonView={false}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {description && <p className="text-sm text-gray-600">{description}</p>}
        {currentReferenceLabel && <div className="space-y-1">
          <label htmlFor="verification-provider-reference" className="block text-sm font-medium text-gray-700">{currentReferenceLabel}</label>
          <input id="verification-provider-reference" className="admin-input" value={reference} placeholder={referenceConfig?.placeholder ?? referencePlaceholder}
            onChange={(event) => setReference(event.target.value)} autoComplete="off" />
        </div>}
        {!showNoteField && (
          <div className="space-y-1">
            <label className="block text-sm font-medium text-gray-700">
              {decisionLabel}
            </label>
            <select
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--admin-blue)]"
              value={decision}
              onChange={(e) => {
                setDecision(e.target.value);
                setReference("");
                setError("");
              }}
            >
              {options.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {needsReason && !showNoteField && (
          <div className="space-y-1">
            {rejectionFieldOptions.length > 0 && (
              <fieldset className="mb-3 space-y-2">
                <legend className="text-sm font-medium text-gray-700">Select rejected details</legend>
                {rejectionFieldOptions.map((option) => (
                  <label key={option.value} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={rejectionFields.includes(option.value)}
                      onChange={(event) => {
                        setRejectionFields((current) => event.target.checked
                          ? [...current, option.value]
                          : current.filter((value) => value !== option.value));
                        setError("");
                      }}
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
            )}
            <label className="block text-sm font-medium text-gray-700">
              {rejectionLabel} <span className="text-red-500">*</span>
            </label>
            <textarea
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--admin-blue)] resize-none"
              rows={3}
              placeholder="Explain this decision..."
              value={rejectionReason}
              onChange={(e) => {
                setRejectionReason(e.target.value);
                setError("");
              }}
            />
          </div>
        )}

        {showNoteField && (
          <div className="space-y-1">
            <label className="block text-sm font-medium text-gray-700">
              {noteLabel} {noteRequired && <span className="text-red-500">*</span>}
            </label>
            <textarea
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--admin-blue)] resize-none"
              rows={4}
              placeholder={notePlaceholder}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setError("");
              }}
            />
          </div>
        )}

        {error && <p className="text-xs text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            className="px-4 py-2 text-sm rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50"
            onClick={onClose}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm rounded-md bg-[var(--admin-blue)] text-white hover:bg-[#2e3074] disabled:opacity-60"
            disabled={loading}
          >
            {loading ? "Submitting…" : submitText}
          </button>
        </div>
      </form>
    </DefaultMiddleModal>
  );
};

export default VerificationDecisionModal;
