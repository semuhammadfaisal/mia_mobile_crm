const mongoose = require('mongoose');
const migrationSchema = new mongoose.Schema({ id: { type: String, required: true, unique: true }, appliedAt: { type: Date, default: Date.now } }, { versionKey: false });
module.exports = mongoose.model('Migration', migrationSchema);
