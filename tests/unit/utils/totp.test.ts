import {
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  createSessionToken,
  verifySessionToken,
  buildOtpAuthUri,
} from '../../../src/utils/totp';

describe('TOTP 2FA & Admin Session Utilities', () => {
  it('generates Base32 secret and verifies valid 6-digit TOTP code', () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);

    const code = generateTotpCode(secret);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code)).toBe(true);
    expect(verifyTotpCode(secret, '000000')).toBe(code === '000000');
    expect(verifyTotpCode(secret, 'invalid')).toBe(false);
  });

  it('builds a valid otpauth:// URI for authenticator apps', () => {
    const uri = buildOtpAuthUri('admin', 'AfricaCryptoVault', 'JBSWY3DPEHPK3PXP');
    expect(uri).toContain('otpauth://totp/');
    expect(uri).toContain('secret=JBSWY3DPEHPK3PXP');
  });

  it('creates and verifies HMAC-signed session tokens', () => {
    const signingSecret = 'super-secret-signing-key-for-admin-session-tests-12345';
    const token = createSessionToken('admin', signingSecret);
    expect(verifySessionToken(token, signingSecret)).toEqual({ username: 'admin' });
    expect(verifySessionToken(token + 'x', signingSecret)).toBeNull();
    expect(verifySessionToken(token, 'wrong-secret')).toBeNull();
  });
});
