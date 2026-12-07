const request = require('supertest');
const { app, csrfFrom } = require('./helpers');
test('login validation rejects malformed email', async () => { const agent = request.agent(app()); const page = await agent.get('/login'); const response = await agent.post('/login').type('form').send({ _csrf: csrfFrom(page.text), email: 'not-email', password: '' }); expect(response.status).toBe(422); expect(response.text).toContain('valid email'); });
