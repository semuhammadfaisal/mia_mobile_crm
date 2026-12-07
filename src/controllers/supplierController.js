const service=require('../services/supplierService');
const canFinancial=(req)=>req.user.role.permissions.includes('suppliers.manage');
async function index(req,res){res.render('suppliers/index',{title:'Suppliers',breadcrumbs:[{label:'Purchasing'},{label:'Suppliers'}],...(await service.list(req.query,canFinancial(req))),query:req.query,canViewFinancial:canFinancial(req)});}
function map(data){return {...data,openingBalanceMinor:data.openingBalance,amountMinor:data.amount};}
async function showCreate(req,res){res.render('suppliers/form',{title:'New supplier',breadcrumbs:[{label:'Suppliers',url:'/suppliers'},{label:'New'}],supplier:null,values:{isActive:true},errors:[]});}
async function create(req,res){const input=map(req.validated);if(!req.user.role.permissions.includes('suppliers.approve'))input.openingBalanceMinor=0;const supplier=await service.create(input,req.user);req.flash('success','Supplier created.');res.redirect(`/suppliers/${supplier.id}`);}
async function showEdit(req,res){const data=await service.details(req.params.id,true);res.render('suppliers/form',{title:'Edit supplier',breadcrumbs:[{label:'Suppliers',url:'/suppliers'},{label:data.supplier.name}],supplier:data.supplier,values:data.supplier.toObject(),errors:[]});}
async function update(req,res){await service.update(req.params.id,map(req.validated),req.user);req.flash('success','Supplier updated.');res.redirect(`/suppliers/${req.params.id}`);}
async function show(req,res){res.render('suppliers/show',{title:'Supplier profile',breadcrumbs:[{label:'Suppliers',url:'/suppliers'},{label:'Profile'}],...(await service.details(req.params.id,canFinancial(req))),canViewFinancial:canFinancial(req)});}
async function payment(req,res){await service.recordPayment(req.params.id,map(req.validated),req.user);req.flash('success','Supplier payment recorded.');res.redirect(`/suppliers/${req.params.id}`);}
module.exports={index,showCreate,create,showEdit,update,show,payment};
