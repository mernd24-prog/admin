export const clearedShippingProfile = (pincodes = []) => ({
  shippingProfileId: null,
  copiedFromShippingTemplateId: '', copiedFromShippingTemplateName: '',
  shippingCharge: '', additionalCost: '', handlingCharge: '', freeShippingMinOrder: '',
  processingDays: '', estimatedDaysMin: '', estimatedDaysMax: '',
  shippingMethod: '', freeShipping: false,
  serviceabilityMode: pincodes.length ? 'allowlist' : 'all_pincodes',
  allowPincodes: pincodes, serviceablePincodes: pincodes,
  regions: [], states: [], cities: [],
});

export const isDeletedShippingProfile = (profile) =>
  Boolean(profile?.deletedAt || profile?.isDeleted || profile?.status === 'deleted');

// A missing profile can be detached. An inconclusive lookup must leave it alone.
export const resolveShippingProfileDetail = ({ meta, payload }, profileId) => {
  if (meta.requestStatus === 'rejected') {
    return [404, 410].includes(meta.httpStatus) ? null : undefined;
  }
  if (payload?.success === false) return undefined;

  const data = payload?.data;
  const record = data?.data !== undefined ? data.data : data;
  const profile = record?.profile !== undefined ? record.profile : record;
  if (profile === null) return null;
  if (String(profile?.id || profile?._id) !== String(profileId)) return undefined;
  return isDeletedShippingProfile(profile) ? null : profile;
};

// null means intentionally removed. Omitting this field retains the saved profile.
export const preserveShippingProfileSelection = (shipping, profileId) => ({
  ...shipping, shippingProfileId: profileId || null,
});
