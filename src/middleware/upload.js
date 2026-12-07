const multer = require('multer');
const AppError = require('../utils/AppError');

const uploadLogo = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    callback(allowed.includes(file.mimetype) ? null : new AppError('Logo must be PNG, JPG, or WebP', 422, 'INVALID_FILE_TYPE'), allowed.includes(file.mimetype));
  }
}).single('logo');
module.exports = { uploadLogo };
