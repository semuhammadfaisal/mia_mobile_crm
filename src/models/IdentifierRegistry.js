const mongoose = require('mongoose');
const identifierRegistrySchema = new mongoose.Schema({
  value: { type: String, required: true, unique: true, trim: true, uppercase: true },
  kind: { type: String, required: true, enum: ['imei', 'serial'] },
  serializedUnit: { type: mongoose.Schema.Types.ObjectId, ref: 'SerializedUnit', required: true }
}, { timestamps: { createdAt: true, updatedAt: false } });
module.exports = mongoose.model('IdentifierRegistry', identifierRegistrySchema);
