const settingsService = require('../services/settingsService');
const { timezones } = require('../validators/settingsValidators');
const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const AppError = require('../utils/AppError');

function verifiedImageExtension(file) {
  const buffer = file.buffer;
  if (file.mimetype === 'image/png' && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return '.png';
  if (file.mimetype === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (file.mimetype === 'image/webp' && buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP') return '.webp';
  throw new AppError('The uploaded logo content is not a valid image', 422, 'INVALID_IMAGE');
}

async function show(req, res) {
  const settings = await settingsService.getSettings();
  res.render('settings/index', { title: 'Business settings', breadcrumbs: [{ label: 'Administration' }, { label: 'Business settings' }], settings, timezones, errors: [], values: {} });
}
async function update(req, res) {
  const input = { ...req.validated };
  if (req.file) {
    const filename = `logo-${crypto.randomUUID()}${verifiedImageExtension(req.file)}`;
    await fs.writeFile(path.resolve(process.cwd(), 'public', 'uploads', filename), req.file.buffer, { flag: 'wx' });
    input.logoPath = `/uploads/${filename}`;
  }
  await settingsService.updateSettings(input, req.user, req); req.flash('success', 'Business settings saved.'); res.redirect('/settings');
}
module.exports = { show, update };
