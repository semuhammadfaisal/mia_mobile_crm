const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const { env } = require('../config/env');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', required: true, index: true },
  isActive: { type: Boolean, default: true, index: true },
  sessionVersion: { type: Number, default: 0, select: false },
  twoFactorEnabled: { type: Boolean, default: false },
  twoFactorSecret: { type: String, default: '', select: false },
  passwordChangedAt: { type: Date, default: Date.now },
  lastLoginAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });

userSchema.methods.verifyPassword = function verifyPassword(password) { return bcrypt.compare(password, this.passwordHash); };
userSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  this.passwordChangedAt = new Date();
};
userSchema.methods.toSafeObject = function toSafeObject() {
  return { id: this.id, name: this.name, email: this.email, role: this.role, isActive: this.isActive, twoFactorEnabled: this.twoFactorEnabled };
};

module.exports = mongoose.model('User', userSchema);
