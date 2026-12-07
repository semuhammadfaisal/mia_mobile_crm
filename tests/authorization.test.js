const authorize = require('../src/middleware/authorize');
test('authorization permits every required permission', () => { const next = jest.fn(); authorize('users.view')({ user: { role: { permissions: ['users.view'] } } }, {}, next); expect(next.mock.calls[0][0]).toBeUndefined(); });
test('authorization rejects missing backend permission', () => { const next = jest.fn(); authorize('settings.manage')({ user: { role: { permissions: ['settings.view'] } } }, {}, next); expect(next.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' }); });
