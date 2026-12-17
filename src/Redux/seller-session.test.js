import { configureStore } from '@reduxjs/toolkit';
import sellerReducer, { fetchAuthStatus } from './seller-slice';
import { apiRequest } from '../_helpers/apiConfig';
jest.mock('../_helpers/apiConfig', () => ({ apiRequest: jest.fn() }));
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
const store = () => configureStore({ reducer: { seller: sellerReducer } });
test('reload status uses the access token from sessionStorage', async () => {
  sessionStorage.setItem('accessToken', 'access');
  apiRequest.mockResolvedValue({ data: { requiresOnboarding: false } });
  await store().dispatch(fetchAuthStatus());
  expect(apiRequest).toHaveBeenCalledWith('GET', expect.any(String), null, 'json', 'access');
});
test('onboarding status preserves the explicit onboarding token and error status', async () => {
  localStorage.setItem('sellerOnboardingToken', 'onboarding');
  apiRequest.mockRejectedValue({ status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Retry later' });
  const result = await store().dispatch(fetchAuthStatus());
  expect(result.payload.status).toBe(503);
  expect(localStorage.getItem('sellerOnboardingToken')).toBe('onboarding');
});
