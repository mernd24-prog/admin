import { shouldForceLogoutForResponse } from './authSession';

test.each([
  {}, { code: 'ERR_NETWORK' }, { code: 'ECONNABORTED' },
  { code: 'BACKEND_UNREACHABLE' }, { status: 503, code: 'SERVICE_UNAVAILABLE' },
  { status: 403, code: 'ACCESS_DENIED' },
])('temporary failures and ordinary permissions errors preserve the session: %j', error => {
  expect(shouldForceLogoutForResponse(error)).toBe(false);
});
test.each([
  { status: 401 }, { code: 'TOKEN_EXPIRED' }, { code: 'TOKEN_INVALID' },
  { code: 'SESSION_INVALID' }, { code: 'USER_BLOCKED' },
])('definitive authentication rejections still invalidate the session: %j', error => {
  expect(shouldForceLogoutForResponse(error)).toBe(true);
});
