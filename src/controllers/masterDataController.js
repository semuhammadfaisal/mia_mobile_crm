const service=require('../services/masterDataService');const {TYPES}=require('../models/MasterData');
async function index(req,res){const result=await service.list(req.query);const groups=await service.options(false);res.render('master-data/index',{title:'Product master data',breadcrumbs:[{label:'Inventory'},{label:'Master data'}],...result,groups,TYPES,query:req.query});}
async function create(req,res){await service.create(req.validated,req.user);req.flash('success','Master data record created.');res.redirect('/inventory/master-data');}
async function update(req,res){await service.update(req.params.id,req.validated,req.user);req.flash('success','Master data record updated.');res.redirect('/inventory/master-data');}
module.exports={index,create,update};
