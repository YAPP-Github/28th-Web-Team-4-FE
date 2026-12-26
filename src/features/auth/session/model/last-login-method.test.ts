import {
  clearLastLoginMethod,
  readLastLoginMethod,
  recordLastLoginMethod,
} from './last-login-method';

describe('last login method', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(['email', 'google'] as const)('keeps %s until it is cleared', (method) => {
    recordLastLoginMethod(method);
    expect(readLastLoginMethod()).toBe(method);

    clearLastLoginMethod();
    expect(readLastLoginMethod()).toBeNull();
  });

  it('treats an unknown value as no record', () => {
    localStorage.setItem('last-login-method', 'kakao');

    expect(readLastLoginMethod()).toBeNull();
  });

  it('does not throw when storage is unavailable', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    expect(() => recordLastLoginMethod('email')).not.toThrow();
    expect(() => clearLastLoginMethod()).not.toThrow();
    expect(readLastLoginMethod()).toBeNull();
  });
});
