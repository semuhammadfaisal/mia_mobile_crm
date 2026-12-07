const Supplier = require('../models/Supplier');
const Purchase = require('../models/Purchase');
const SupplierTransaction = require('../models/SupplierTransaction');
const AppError = require('../utils/AppError');
const { withTransaction } = require('./transactionService');
const { pagination, pageResult } = require('../utils/pagination');

async function list(query, canViewFinancial = false) {
  const { page, limit, skip } = pagination(query, { limit: 25 }); const filter = {};
  if (query.status === 'active') filter.isActive = true; if (query.status === 'inactive') filter.isActive = false;
  if (query.q) filter.$or = ['name','contactPerson','phone'].map((field) => ({ [field]: { $regex: String(query.q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } }));
  let find = Supplier.find(filter).sort('name').skip(skip).limit(limit); if (canViewFinancial) find = find.select('+openingBalanceMinor +payableBalanceMinor');
  const [items,total] = await Promise.all([find,Supplier.countDocuments(filter)]); return pageResult(items,total,page,limit);
}
async function create(input, actor) {
  return withTransaction(async (session) => {
    let supplier;
    try { [supplier] = await Supplier.create([{ ...input, payableBalanceMinor: input.openingBalanceMinor || 0, createdBy: actor._id }], { session, ordered: true }); }
    catch (error) { if (error.code === 11000) throw new AppError('Supplier phone already exists',409,'SUPPLIER_EXISTS'); throw error; }
    if (supplier.openingBalanceMinor > 0) await SupplierTransaction.create([{ supplier: supplier._id, type: 'opening_balance', debitMinor: supplier.openingBalanceMinor, resultingBalanceMinor: supplier.openingBalanceMinor, notes: 'Approved opening balance', recordedBy: actor._id }], { session, ordered: true });
    return supplier;
  });
}
async function update(id,input,actor) { const supplier=await Supplier.findById(id).select('+openingBalanceMinor +payableBalanceMinor'); if(!supplier) throw new AppError('Supplier not found',404,'SUPPLIER_NOT_FOUND'); if(input.isActive===false&&supplier.payableBalanceMinor>0)throw new AppError('A supplier with an outstanding payable cannot be deactivated',409,'SUPPLIER_HAS_PAYABLE'); const fields=['name','contactPerson','phone','email','address','notes','isActive']; fields.forEach((f)=>{if(input[f]!==undefined)supplier[f]=input[f];}); supplier.updatedBy=actor._id; return supplier.save(); }
async function details(id, canViewFinancial) {
  let query=Supplier.findById(id); if(canViewFinancial) query=query.select('+openingBalanceMinor +payableBalanceMinor'); const supplier=await query; if(!supplier) throw new AppError('Supplier not found',404,'SUPPLIER_NOT_FOUND');
  const [purchases,transactions]=await Promise.all([Purchase.find({supplier:id}).sort({purchaseDate:-1}).limit(100),canViewFinancial?SupplierTransaction.find({supplier:id}).populate('recordedBy','name').sort({createdAt:-1}).limit(100):[]]); return {supplier,purchases,transactions};
}
async function recordPayment(id,input,actor) { return withTransaction(async(session)=>{ const supplier=await Supplier.findById(id).select('+payableBalanceMinor').session(session); if(!supplier)throw new AppError('Supplier not found',404,'SUPPLIER_NOT_FOUND'); if(input.amountMinor<=0||input.amountMinor>supplier.payableBalanceMinor)throw new AppError('Payment cannot exceed the recorded payable balance',422,'INVALID_PAYMENT'); supplier.payableBalanceMinor-=input.amountMinor; await supplier.save({session}); await SupplierTransaction.create([{supplier:id,type:'payment',creditMinor:input.amountMinor,resultingBalanceMinor:supplier.payableBalanceMinor,reference:input.reference,notes:input.notes,recordedBy:actor._id}], { session, ordered: true }); return supplier;}); }
module.exports={list,create,update,details,recordPayment};
