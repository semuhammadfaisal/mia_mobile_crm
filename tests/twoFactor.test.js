const service = require('../src/services/twoFactorService');

test('generates and verifies a TOTP code across encrypted storage', () => {
  const secret = service.generateSecret();
  expect(secret).toMatch(/^[A-Z2-7]+$/);
  const encrypted = service.encrypt(secret);
  expect(encrypted).not.toContain(secret);
  expect(service.decrypt(encrypted)).toBe(secret);
  expect(service.verify(secret, service.token(secret))).toBe(true);
  expect(service.verify(secret, '000000')).toBe(false);
});

test('builds a standards-compatible otpauth URI', () => {
  const uri = service.uri('ABC234', 'owner@example.com');
  expect(uri).toMatch(/^otpauth:\/\/totp\//);
  expect(uri).toContain('secret=ABC234');
  expect(uri).toContain('issuer=Mobile%20Shop%20CRM');
});
