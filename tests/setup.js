process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test-secret-with-at-least-thirty-two-characters';
process.env.BCRYPT_ROUNDS = '4';
jest.setTimeout(60000);
