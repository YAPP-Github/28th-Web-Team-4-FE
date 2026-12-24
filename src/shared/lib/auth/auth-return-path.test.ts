import { resolveAuthReturnPath, withAuthReturnPath } from './auth-return-path';

describe('resolveAuthReturnPath', () => {
  it('keeps a same-origin path', () => {
    expect(resolveAuthReturnPath('/recommend/onboarding-87')).toBe('/recommend/onboarding-87');
  });

  it('uses the first value when the query parameter is repeated', () => {
    expect(resolveAuthReturnPath(['/recommend/onboarding-87', '/mypage'])).toBe(
      '/recommend/onboarding-87',
    );
  });

  it.each([undefined, '', 'https://attacker.example', '//attacker.example'])(
    'falls back home for an unsafe return path: %s',
    (value) => {
      expect(resolveAuthReturnPath(value)).toBe('/');
    },
  );
});

describe('withAuthReturnPath', () => {
  it('omits the default home path', () => {
    expect(withAuthReturnPath('/password-recovery', '/')).toBe('/password-recovery');
  });

  it('encodes the return path as a query parameter', () => {
    expect(withAuthReturnPath('/login', '/compare?channels=a&b=1')).toBe(
      '/login?returnTo=%2Fcompare%3Fchannels%3Da%26b%3D1',
    );
  });
});
