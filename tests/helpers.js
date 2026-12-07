const session = require('express-session');
const createApp = require('../src/app');
function app() { return createApp({ sessionStore: new session.MemoryStore(), sessionSecret: process.env.SESSION_SECRET }); }
function csrfFrom(html) { const match = html.match(/name="_csrf" value="([^"]+)"/); if (!match) throw new Error('CSRF token not found'); return match[1]; }
module.exports = { app, csrfFrom };
