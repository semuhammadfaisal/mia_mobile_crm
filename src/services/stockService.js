const Product = require('../models/Product');
const SerializedUnit = require('../models/SerializedUnit');
const StockMovement = require('../models/StockMovement');
const StockAdjustment = require('../models/StockAdjustment');
const AppError = require('../utils/AppError');
const { withTransaction } = require('./transactionService');
const { nextNumber } = require('./documentNumberService');
const { createUnits, validateIdentifiers } = require('./serializedInventoryService');
const { pagination, pageResult } = require('../utils/pagination');

async function adjust(input, actor) {
  return withTransaction(async (session) => {
    const product = await Product.findById(input.product).select('+averageCostMinor +purchaseCostMinor').session(session);
    if (!product) throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    if (input.adjustmentType === 'opening' && product.stockQuantity !== 0) throw new AppError('Opening stock is only allowed when current stock is zero', 409, 'OPENING_STOCK_EXISTS');
    const increase = ['opening', 'increase'].includes(input.adjustmentType);
    const delta = increase ? input.quantity : -input.quantity;
    if (!increase && product.stockQuantity < input.quantity) throw new AppError('Adjustment would create negative inventory', 409, 'NEGATIVE_INVENTORY');
    if (product.isSerialized && increase) validateIdentifiers(input.identifiers, input.quantity);
    if (product.isSerialized && !increase && (!Array.isArray(input.serializedUnitIds) || input.serializedUnitIds.length !== input.quantity)) throw new AppError('Select each serialized unit being removed', 422, 'SERIALIZED_UNITS_REQUIRED');
    const adjustmentNumber = await nextNumber('stock_adjustment', { prefix: 'ADJ-', padding: 6, session });
    const [adjustment] = await StockAdjustment.create([{ ...input, adjustmentNumber, approvedBy: actor._id, createdBy: actor._id }], { session, ordered: true });
    const previous = product.stockQuantity; product.stockQuantity += delta;
    if (increase) product.averageCostMinor = previous === 0 ? input.unitCostMinor : Math.round((previous * product.averageCostMinor + input.quantity * input.unitCostMinor) / product.stockQuantity);
    await product.save({ session });
    const movementType = input.adjustmentType === 'opening' ? 'opening' : input.adjustmentType === 'damaged' ? 'damaged' : increase ? 'adjustment_in' : 'adjustment_out';
    if (product.isSerialized && increase) {
      const units = await createUnits({ product: product._id, identifiers: input.identifiers, unitCostMinor: input.unitCostMinor, actor: actor._id, sourceType: 'StockAdjustment', sourceId: adjustment._id, session });
      let running = previous;
      await StockMovement.insertMany(units.map((unit) => ({ product: product._id, serializedUnit: unit._id, movementType, quantityChange: 1, previousQuantity: running, resultingQuantity: ++running, sourceType: 'StockAdjustment', sourceId: adjustment._id, unitCostMinor: unit.acquisitionCostMinor, responsibleUser: actor._id, reason: input.reason })), { session });
    } else if (product.isSerialized) {
      const units = await SerializedUnit.find({ _id: { $in: input.serializedUnitIds }, product: product._id, status: 'in_stock' }).select('+acquisitionCostMinor').session(session);
      if (units.length !== input.quantity) throw new AppError('One or more selected units are unavailable', 409, 'SERIALIZED_UNIT_UNAVAILABLE');
      let running = previous;
      for (const unit of units) { unit.status = input.adjustmentType === 'damaged' ? 'damaged' : 'unavailable'; unit.history.push({ status: unit.status, actor: actor._id, reason: input.reason, sourceType: 'StockAdjustment', sourceId: adjustment._id }); await unit.save({ session }); await StockMovement.create([{ product: product._id, serializedUnit: unit._id, movementType, quantityChange: -1, previousQuantity: running, resultingQuantity: --running, sourceType: 'StockAdjustment', sourceId: adjustment._id, unitCostMinor: unit.acquisitionCostMinor, responsibleUser: actor._id, reason: input.reason }], { session, ordered: true }); }
    } else await StockMovement.create([{ product: product._id, movementType, quantityChange: delta, previousQuantity: previous, resultingQuantity: product.stockQuantity, sourceType: 'StockAdjustment', sourceId: adjustment._id, unitCostMinor: input.unitCostMinor, responsibleUser: actor._id, reason: input.reason }], { session, ordered: true });
    return adjustment;
  });
}
async function overview(query, canViewCost) {
  const { page, limit, skip } = pagination(query, { limit: 25 }); const filter = {};
  if (query.view === 'low') filter.$expr = { $and: [{ $gt: ['$stockQuantity', 0] }, { $lte: ['$stockQuantity', '$lowStockThreshold'] }] };
  if (query.view === 'out') filter.stockQuantity = 0;
  if (query.q) filter.$or = ['name','sku'].map((field)=>({[field]:{$regex:String(query.q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),$options:'i'}}));
  let find=Product.find(filter).populate('category brand unit','name').sort({stockQuantity:1,name:1}).skip(skip).limit(limit); if(canViewCost)find=find.select('+averageCostMinor +purchaseCostMinor');
  const [items,total,summary]=await Promise.all([find,Product.countDocuments(filter),Product.aggregate([{$group:{_id:null,products:{$sum:1},units:{$sum:'$stockQuantity'},outOfStock:{$sum:{$cond:[{$eq:['$stockQuantity',0]},1,0]}},valuationMinor:{$sum:{$multiply:['$stockQuantity','$averageCostMinor']}}}}])]);
  return {...pageResult(items,total,page,limit),summary:summary[0]||{products:0,units:0,outOfStock:0,valuationMinor:0}};
}
async function movements(query, canViewCost) { const {page,limit,skip}=pagination(query,{limit:30});const filter={};if(query.product)filter.product=query.product;if(query.type)filter.movementType=query.type;let find=StockMovement.find(filter).populate('product','name sku').populate('serializedUnit','imei1 imei2 serialNumber').populate('responsibleUser','name').sort({createdAt:-1}).skip(skip).limit(limit);if(canViewCost)find=find.select('+unitCostMinor');const[items,total]=await Promise.all([find,StockMovement.countDocuments(filter)]);return pageResult(items,total,page,limit); }
async function serialized(query, canViewCost){const{page,limit,skip}=pagination(query,{limit:30});const filter={};if(query.status)filter.status=query.status;if(query.product)filter.product=query.product;if(query.q){const q=String(query.q).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');filter.$or=['imei1','imei2','serialNumber'].map(f=>({[f]:{$regex:q,$options:'i'}}));}let find=SerializedUnit.find(filter).populate('product','name sku').populate('supplier','name').populate('purchase','purchaseNumber').sort({createdAt:-1}).skip(skip).limit(limit);if(canViewCost)find=find.select('+acquisitionCostMinor');const[items,total]=await Promise.all([find,SerializedUnit.countDocuments(filter)]);return pageResult(items,total,page,limit);}
module.exports={adjust,overview,movements,serialized};
