const Product = require('../models/Product');
const MasterData = require('../models/MasterData');
const SerializedUnit = require('../models/SerializedUnit');
const StockMovement = require('../models/StockMovement');
const AppError = require('../utils/AppError');
const { pagination, pageResult } = require('../utils/pagination');

const refTypes = { category: 'category', brand: 'brand', model: 'model', variant: 'variant', condition: 'condition', storage: 'storage', color: 'color', unit: 'unit' };
async function validateReferences(input) {
  for (const [field, type] of Object.entries(refTypes)) {
    if (!input[field]) { if (['category', 'unit'].includes(field)) throw new AppError(`${field} is required`, 422, 'INVALID_PRODUCT_REFERENCE'); continue; }
    if (!await MasterData.exists({ _id: input[field], type, isActive: true })) throw new AppError(`Select a valid active ${field}`, 422, 'INVALID_PRODUCT_REFERENCE');
  }
}
function stockFilter(query) {
  if (query.stock === 'out') return { stockQuantity: 0 };
  if (query.stock === 'available') return { stockQuantity: { $gt: 0 } };
  return {};
}
async function list(query, canViewCost = false) {
  const { page, limit, skip } = pagination(query, { limit: 25 });
  const filter = { ...stockFilter(query) };
  if (query.status === 'active') filter.isActive = true;
  if (query.status === 'inactive') filter.isActive = false;
  if (query.category) filter.category = query.category;
  if (query.serialized === 'yes') filter.isSerialized = true;
  if (query.serialized === 'no') filter.isSerialized = false;
  if (query.q) filter.$or = ['name', 'sku'].map((field) => ({ [field]: { $regex: String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
  let find = Product.find(filter).populate('category brand model variant condition storage color unit', 'name code').sort({ name: 1 }).skip(skip).limit(limit);
  if (canViewCost) find = find.select('+purchaseCostMinor +averageCostMinor');
  const [items, total] = await Promise.all([find, Product.countDocuments(filter)]);
  return pageResult(items, total, page, limit);
}
async function get(id, canViewCost = false) {
  let query = Product.findById(id).populate('category brand model variant condition storage color unit', 'name code');
  if (canViewCost) query = query.select('+purchaseCostMinor +averageCostMinor');
  const product = await query;
  if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  return product;
}
async function create(input, actor) {
  await validateReferences(input);
  try { return await Product.create({ ...input, stockQuantity: 0, averageCostMinor: input.purchaseCostMinor, createdBy: actor._id }); }
  catch (error) { if (error.code === 11000) throw new AppError('SKU already exists', 409, 'SKU_EXISTS'); throw error; }
}
async function update(id, input, actor) {
  await validateReferences(input);
  const product = await Product.findById(id).select('+purchaseCostMinor +averageCostMinor');
  if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  if (product.stockQuantity > 0 && input.isSerialized !== product.isSerialized) throw new AppError('Serialization cannot change while stock exists', 409, 'SERIALIZATION_LOCKED');
  if (product.stockQuantity > 0 && input.isActive === false) throw new AppError('A product with stock cannot be deactivated', 409, 'PRODUCT_HAS_STOCK');
  const fields = ['name','sku','productType','category','brand','model','variant','condition','storage','color','unit','purchaseCostMinor','sellingPriceMinor','lowStockThreshold','description','isActive','isSerialized'];
  fields.forEach((field) => { if (input[field] !== undefined) product[field] = input[field]; });
  product.updatedBy = actor._id;
  try { return await product.save(); } catch (error) { if (error.code === 11000) throw new AppError('SKU already exists', 409, 'SKU_EXISTS'); throw error; }
}
async function details(id, canViewCost) {
  const product = await get(id, canViewCost);
  const [units, movements] = await Promise.all([
    product.isSerialized ? SerializedUnit.find({ product: id }).select(canViewCost ? '+acquisitionCostMinor' : '-acquisitionCostMinor').sort({ createdAt: -1 }).limit(100) : [],
    StockMovement.find({ product: id }).select(canViewCost ? '+unitCostMinor' : '-unitCostMinor').populate('responsibleUser', 'name').sort({ createdAt: -1 }).limit(100)
  ]);
  return { product, units, movements };
}
module.exports = { list, get, create, update, details, validateReferences };
