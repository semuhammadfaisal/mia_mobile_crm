const crypto = require('crypto');
const { env } = require('../config/env');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32Encode(buffer) { let bits = ''; for (const byte of buffer) bits += byte.toString(2).padStart(8, '0'); let output = ''; for (let i = 0; i < bits.length; i += 5) output += ALPHABET[parseInt(bits.slice(i, i + 5).padEnd(5, '0'), 2)]; return output; }
function base32Decode(value) { let bits = ''; for (const char of String(value).replace(/=+$/,'').toUpperCase()) { const index = ALPHABET.indexOf(char); if (index >= 0) bits += index.toString(2).padStart(5, '0'); } const bytes = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(bytes); }
function generateSecret() { return base32Encode(crypto.randomBytes(20)); }
function token(secret, counter = Math.floor(Date.now() / 30000)) { const buffer = Buffer.alloc(8); buffer.writeBigUInt64BE(BigInt(counter)); const hash = crypto.createHmac('sha1', base32Decode(secret)).update(buffer).digest(); const offset = hash[hash.length - 1] & 15; return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0'); }
function verify(secret, value) { const supplied = String(value || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(supplied)) return false; const current = Math.floor(Date.now() / 30000); return [-1,0,1].some((drift) => crypto.timingSafeEqual(Buffer.from(token(secret, current + drift)), Buffer.from(supplied))); }
function key() { return crypto.createHash('sha256').update(env.sessionSecret).digest(); }
function encrypt(secret) { const iv = crypto.randomBytes(12); const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv); const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]); return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${encrypted.toString('base64url')}`; }
function decrypt(value) { const [iv, tag, encrypted] = String(value).split('.').map((x) => Buffer.from(x, 'base64url')); const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv); decipher.setAuthTag(tag); return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8'); }
function uri(secret, email) { return `otpauth://totp/${encodeURIComponent(`Mobile Shop CRM:${email}`)}?secret=${secret}&issuer=${encodeURIComponent('Mobile Shop CRM')}&digits=6&period=30`; }
module.exports = { generateSecret, token, verify, encrypt, decrypt, uri };
