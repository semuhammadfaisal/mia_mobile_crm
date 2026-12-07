const mongoose = require('mongoose');
const SerializedUnit = require('../models/SerializedUnit');
const IdentifierRegistry = require('../models/IdentifierRegistry');
const AppError = require('../utils/AppError');

function normalize(value) { return value ? String(value).replace(/[\s-]/g, '').toUpperCase() : undefined; }
function validImei(value) {
  if (!/^\d{15}$/.test(value || '')) return false;
  let sum = 0;
  for (let i = 0; i < 15; i += 1) { let digit = Number(value[i]); if (i % 2 === 1) { digit *= 2; if (digit > 9) digit -= 9; } sum += digit; }
  return sum % 10 === 0;
}
function validateIdentifiers(items, expectedQuantity) {
  if (!Array.isArray(items) || items.length !== expectedQuantity) throw new AppError(`Enter identifiers for all ${expectedQuantity} serialized units`, 422, 'IDENTIFIER_COUNT');
  const seen = new Set();
  return items.map((raw, index) => {
    const item = { imei1: normalize(raw.imei1), imei2: normalize(raw.imei2), serialNumber: normalize(raw.serialNumber), acquisitionCostMinor: raw.acquisitionCostMinor };
    if (!item.imei1 && !item.serialNumber) throw new AppError(`Unit ${index + 1} requires IMEI 1 or a serial number`, 422, 'IDENTIFIER_REQUIRED');
    if (item.imei1 && !validImei(item.imei1)) throw new AppError(`Unit ${index + 1} has an invalid IMEI 1`, 422, 'INVALID_IMEI');
    if (item.imei2 && !validImei(item.imei2)) throw new AppError(`Unit ${index + 1} has an invalid IMEI 2`, 422, 'INVALID_IMEI');
    for (const value of [item.imei1, item.imei2, item.serialNumber].filter(Boolean)) { if (seen.has(value)) throw new AppError(`Duplicate identifier ${value} in this request`, 409, 'DUPLICATE_IDENTIFIER'); seen.add(value); }
    return item;
  });
}
async function createUnits({ product, supplier, purchase, identifiers, unitCostMinor, actor, sourceType, sourceId, session }) {
  const validated = validateIdentifiers(identifiers, identifiers.length);
  const units = validated.map((item) => ({
    _id: new mongoose.Types.ObjectId(), product, supplier, purchase, imei1: item.imei1, imei2: item.imei2, serialNumber: item.serialNumber,
    acquisitionCostMinor: item.acquisitionCostMinor ?? unitCostMinor, status: 'in_stock',
    history: [{ status: 'in_stock', actor, reason: 'Added to inventory', sourceType, sourceId }]
  }));
  const registry = units.flatMap((unit) => [
    unit.imei1 && { value: unit.imei1, kind: 'imei', serializedUnit: unit._id }, unit.imei2 && { value: unit.imei2, kind: 'imei', serializedUnit: unit._id }, unit.serialNumber && { value: unit.serialNumber, kind: 'serial', serializedUnit: unit._id }
  ].filter(Boolean));
  try { await IdentifierRegistry.insertMany(registry, { session }); await SerializedUnit.insertMany(units, { session }); }
  catch (error) { if (error.code === 11000) throw new AppError('An IMEI or serial number already exists', 409, 'DUPLICATE_IDENTIFIER'); throw error; }
  return units;
}
async function search(term, canViewCost = false) {
  const value = normalize(term); let query=SerializedUnit.findOne({$or:[{imei1:value},{imei2:value},{serialNumber:value}]}).populate('product supplier purchase'); if(canViewCost)query=query.select('+acquisitionCostMinor'); return query;
}
module.exports = { normalize, validImei, validateIdentifiers, createUnits, search };
