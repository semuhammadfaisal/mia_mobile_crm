const service=require('../services/productService');const master=require('../services/masterDataService');const {toMinorUnits}=require('../utils/money');
const canCost=(req)=>req.user.role.permissions.includes('inventory.manage');
function mapInput(data, includeCost = true){const input={...data,sellingPriceMinor:data.sellingPrice};if(includeCost)input.purchaseCostMinor=data.purchaseCost;return input;}
async function index(req,res){const [result,options]=await Promise.all([service.list(req.query,canCost(req)),master.options()]);res.render('products/index',{title:'Products',breadcrumbs:[{label:'Inventory'},{label:'Products'}],...result,options,query:req.query,canViewCost:canCost(req)});}
async function showCreate(req,res){res.render('products/form',{title:'New product',breadcrumbs:[{label:'Products',url:'/products'},{label:'New'}],product:null,options:await master.options(),values:{isActive:true},errors:[]});}
async function create(req,res){const product=await service.create(mapInput(req.validated,canCost(req)),req.user);req.flash('success','Product created. Add opening stock through an authorized stock adjustment.');res.redirect(`/products/${product.id}`);}
async function showEdit(req,res){const [product,options]=await Promise.all([service.get(req.params.id,canCost(req)),master.options()]);res.render('products/form',{title:'Edit product',breadcrumbs:[{label:'Products',url:'/products'},{label:product.name}],product,options,values:product.toObject(),errors:[]});}
async function update(req,res){await service.update(req.params.id,mapInput(req.validated,canCost(req)),req.user);req.flash('success','Product updated.');res.redirect(`/products/${req.params.id}`);}
async function show(req,res){const data=await service.details(req.params.id,canCost(req));res.render('products/show',{title:data.product.name,breadcrumbs:[{label:'Products',url:'/products'},{label:data.product.name}],...data,canViewCost:canCost(req)});}
module.exports={index,showCreate,create,showEdit,update,show};
