import { configureStore } from '@reduxjs/toolkit';
import delivery, { getShippingProfile } from '../Redux/deliverySlice';
import { axiosPrivate } from '../_helpers/axiosProvider';
import {
  clearedShippingProfile,
  preserveShippingProfileSelection,
  resolveShippingProfileDetail,
} from './productShippingProfile';

jest.mock('../_helpers/axiosProvider', () => ({ axiosPrivate: jest.fn() }));

const lookup = async () => {
  const store = configureStore({ reducer: { delivery } });
  const action = await store.dispatch(getShippingProfile({ profileId: 'saved' }));
  return resolveShippingProfileDetail(action, 'saved');
};

test.each([404, 410])('a missing profile (%i) is detached', async (status) => {
  axiosPrivate.mockRejectedValueOnce({ status, message: 'Unavailable' });
  expect(await lookup()).toBeNull();
});

test.each([403, 500, undefined])('a failed lookup (%s) keeps the selection', async (status) => {
  axiosPrivate.mockRejectedValueOnce({ status, message: 'Unavailable' });
  expect(await lookup()).toBeUndefined();
});

test.each([null, { id: 'saved', deletedAt: '2026-01-01' }, { id: 'saved', isDeleted: true }])(
  'an empty or deleted detail is detached (%j)',
  async (profile) => {
    axiosPrivate.mockResolvedValueOnce({ data: { profile } });
    expect(await lookup()).toBeNull();
  },
);

test('an inactive profile excluded from the list can still be restored', async () => {
  const profile = { _id: 'saved', name: 'Standard', active: false };
  axiosPrivate.mockResolvedValueOnce({ data: { profile } });
  expect(await lookup()).toEqual(profile);
});

test('removing a deleted profile resets its rates and retains product delivery settings', () => {
  const shipping = {
    shippingProfileId: 'saved',
    shippingCharge: 75,
    estimatedDaysMin: 2,
    codAvailable: true,
    allowPincodes: ['452001'],
  };
  const next = { ...shipping, ...clearedShippingProfile(shipping.allowPincodes) };
  expect(preserveShippingProfileSelection(next, next.shippingProfileId)).toMatchObject({
    shippingProfileId: null,
    shippingCharge: '',
    estimatedDaysMin: '',
    codAvailable: true,
    allowPincodes: ['452001'],
    serviceablePincodes: ['452001'],
    serviceabilityMode: 'allowlist',
  });
});
