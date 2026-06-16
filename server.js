const express = require('express');
const session = require('express-session');
const multer  = require('multer');
const bcrypt  = require('bcryptjs');
const http    = require('http');
const path    = require('path');
const fs      = require('fs');
const db      = require('./db');
const { t }   = require('./i18n');

const app    = express();
const server = http.createServer(app);

// Socket.IO for live GPS tracking
let io;
try {
  const { Server } = require('socket.io');
  io = new Server(server);
  io.on('connection', socket => {
    socket.on('agent-location', data => io.emit('agent-location-update', data));
  });
} catch(e) { console.log('socket.io not available, GPS tracking disabled'); }

const PORT = 3000;
const MIN_ORDER = 500;
const AGENT_SHARE = 0.7;
const PLATFORM_SHARE = 0.3;

// ── middleware ──────────────────────────────────────────────────────────────
app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use(session({ secret: 'sk-secret-2024', resave: false, saveUninitialized: true }));

const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (_, __, cb) => cb(null, uploadDir),
  filename:    (_, f, cb) => cb(null, Date.now() + '-' + f.originalname.replace(/\s+/g,'_'))
});
const upload = multer({ storage });

app.use((req, res, next) => {
  res.locals.lang  = req.session.lang  || 'en';
  res.locals.theme = req.session.theme || 'light';
  res.locals.t     = k => t(res.locals.lang, k);
  res.locals.user  = req.session.user  || null;
  res.locals.showSplash = false;
  next();
});

// ── helpers ─────────────────────────────────────────────────────────────────
const requireLogin  = (req,res,next) => req.session.user ? next() : res.redirect('/login');
const requireAdmin  = (req,res,next) => req.session.user?.role==='admin' ? next() : res.redirect('/login');
const requireAgent  = (req,res,next) => req.session.user?.role==='agent' ? next() : res.redirect('/login');
const requireShop   = (req,res,next) => req.session.user?.role==='shopkeeper' ? next() : res.redirect('/login');
const isExpired     = d => d && new Date(d) < new Date(new Date().toDateString());
const money         = n => Number((+n).toFixed(2));
const nextId        = key => { const id = db.get(key).value()+1; db.set(key,id).write(); return id; };
const stars         = n => '★'.repeat(Math.round(n||0)) + '☆'.repeat(5-Math.round(n||0));
const avgRating     = arr => arr.length ? money(arr.reduce((a,b)=>a+b,0)/arr.length) : 0;

// ── util routes ─────────────────────────────────────────────────────────────
app.get('/', (req,res) => res.redirect(req.session.user ? (req.session.user.role==='admin'?'/admin': req.session.user.role==='agent'?'/agent/dashboard':'/dashboard') : '/login'));
app.get('/set-language/:lang', (req,res) => { req.session.lang=req.params.lang; res.redirect(req.headers.referer||'/'); });
app.get('/set-theme/:theme',   (req,res) => { req.session.theme=req.params.theme; res.json({ok:true}); });

// ── AUTH: shopkeeper ─────────────────────────────────────────────────────────
app.get('/register', (req,res) => res.render('register', {error:null}));
app.post('/register', upload.fields([{name:'avatarPhoto'},{name:'shopPhoto'}]), (req,res) => {
  const { name,mobile,password,shopName,category,licenseNo,aadhaar,address,lat,lng,language } = req.body;
  if (!name||!mobile||!password||!shopName||!licenseNo||!aadhaar||!address)
    return res.render('register',{error:'Please fill all required fields.'});
  if (db.get('users').find({mobile}).value())
    return res.render('register',{error:'Mobile number already registered.'});
  const id = nextId('userCounter');
  db.get('users').push({
    id, role:'shopkeeper', name, mobile,
    password: bcrypt.hashSync(password,8),
    shopName, category:category||'General', licenseNo, aadhaar,
    address, lat:lat||'', lng:lng||'',
    language:language||'en', status:'pending',
    avatarPhoto: req.files?.avatarPhoto?.[0] ? '/uploads/'+req.files.avatarPhoto[0].filename : '',
    shopPhoto:   req.files?.shopPhoto?.[0]   ? '/uploads/'+req.files.shopPhoto[0].filename   : '',
    ratings:[], bio:'', createdAt: new Date().toISOString()
  }).write();
  req.session.lang = language||'en';
  res.redirect('/login?registered=1');
});

// ── AUTH: delivery agent ─────────────────────────────────────────────────────
app.get('/register-agent', (req,res) => res.render('register-agent', {error:null}));
app.post('/register-agent', upload.fields([
  {name:'avatarPhoto'},{name:'vehiclePhoto'},{name:'licenceDoc'},{name:'rcDoc'},{name:'pollutionDoc'},{name:'insuranceDoc'}
]), (req,res) => {
  const { name,mobile,password,aadhaar,vehicleType,vehicleNumber,language } = req.body;
  if (!name||!mobile||!password||!aadhaar||!vehicleNumber)
    return res.render('register-agent',{error:'Please fill all required fields.'});
  if (db.get('users').find({mobile}).value())
    return res.render('register-agent',{error:'Mobile already registered.'});
  const id = nextId('userCounter');
  const f = req.files||{};
  db.get('users').push({
    id, role:'agent', name, mobile,
    password: bcrypt.hashSync(password,8),
    aadhaar, vehicleType:vehicleType||'Bike', vehicleNumber,
    language:language||'en', status:'pending',
    agentStatus:'offline',
    avatarPhoto:  f.avatarPhoto?.[0]  ? '/uploads/'+f.avatarPhoto[0].filename  : '',
    vehiclePhoto: f.vehiclePhoto?.[0] ? '/uploads/'+f.vehiclePhoto[0].filename : '',
    licenceDoc:   f.licenceDoc?.[0]   ? '/uploads/'+f.licenceDoc[0].filename   : '',
    rcDoc:        f.rcDoc?.[0]        ? '/uploads/'+f.rcDoc[0].filename        : '',
    pollutionDoc: f.pollutionDoc?.[0] ? '/uploads/'+f.pollutionDoc[0].filename : '',
    insuranceDoc: f.insuranceDoc?.[0] ? '/uploads/'+f.insuranceDoc[0].filename : '',
    ratings:[], lat:'', lng:'', createdAt: new Date().toISOString()
  }).write();
  res.redirect('/login?registered=1');
});

// ── AUTH: login/logout ───────────────────────────────────────────────────────
app.get('/login', (req,res) => res.render('login',{error:null, registered:req.query.registered}));
app.post('/login', (req,res) => {
  const u = db.get('users').find({mobile:req.body.mobile}).value();
  if (!u || !bcrypt.compareSync(req.body.password, u.password))
    return res.render('login',{error:'Invalid mobile or password.',registered:null});
  req.session.user  = { id:u.id, role:u.role, shopName:u.shopName||u.name, name:u.name, status:u.status };
  req.session.lang  = u.language||'en';
  res.redirect(u.role==='admin'?'/admin': u.role==='agent'?'/agent/dashboard':'/dashboard');
});
app.get('/logout', (req,res) => req.session.destroy(()=>res.redirect('/login')));

// ── PROFILE ──────────────────────────────────────────────────────────────────
app.get('/profile', requireLogin, (req,res) => {
  const u = db.get('users').find({id:req.session.user.id}).value();
  const myProducts = u.role==='shopkeeper' ? db.get('products').filter({shopId:u.id}).value() : [];
  res.render('profile', {profile:u, myProducts, stars, avgRating, isExpired});
});
app.post('/profile/update', requireLogin, upload.fields([{name:'avatarPhoto'},{name:'shopPhoto'}]), (req,res) => {
  const updates = { bio: req.body.bio||'' };
  if (req.files?.avatarPhoto?.[0]) updates.avatarPhoto = '/uploads/'+req.files.avatarPhoto[0].filename;
  if (req.files?.shopPhoto?.[0])   updates.shopPhoto   = '/uploads/'+req.files.shopPhoto[0].filename;
  db.get('users').find({id:req.session.user.id}).assign(updates).write();
  res.redirect('/profile');
});

// ── DASHBOARD ────────────────────────────────────────────────────────────────
app.get('/dashboard', requireShop, (req,res) => {
  const u = db.get('users').find({id:req.session.user.id}).value();
  res.locals.showSplash = req.session.firstLogin !== false;
  req.session.firstLogin = false;
  res.render('dashboard', {
    shop: u,
    productCount: db.get('products').filter({shopId:u.id}).value().length,
    purchaseCount: db.get('orders').filter({buyerShopId:u.id}).value().length,
    salesCount:    db.get('orders').filter({sellerShopId:u.id}).value().length,
    pendingSales:  db.get('orders').filter({sellerShopId:u.id,status:'placed'}).value().length,
    stars, avgRating
  });
});

// ── PRODUCTS ─────────────────────────────────────────────────────────────────
app.get('/products', requireShop, (req,res) => {
  res.render('products', { products: db.get('products').filter({shopId:req.session.user.id}).value(), isExpired });
});
app.get('/products/add', requireShop, (req,res) => res.render('product-add',{error:null}));
app.post('/products/add', requireShop, upload.single('photo'), (req,res) => {
  const {name,qty,price,commission,mfgDate,expDate,description} = req.body;
  if (!name||!qty||!price||!expDate) return res.render('product-add',{error:'Fill all required fields.'});
  const id = nextId('productCounter');
  db.get('products').push({
    id, shopId:req.session.user.id, name,
    qty:parseInt(qty), price:parseFloat(price), commission:parseFloat(commission||0),
    photo: req.file ? '/uploads/'+req.file.filename : '',
    mfgDate:mfgDate||'', expDate, description:description||'',
    status:'active', ratings:[], createdAt: new Date().toISOString()
  }).write();
  res.redirect('/products');
});
app.post('/products/:id/delete', requireShop, (req,res) => {
  db.get('products').remove(p=>p.id==req.params.id && p.shopId===req.session.user.id).write();
  res.redirect('/products');
});

// ── BROWSE ────────────────────────────────────────────────────────────────────
app.get('/browse', requireShop, (req,res) => {
  const users = db.get('users').value();
  const available = db.get('products').value()
    .filter(p => p.shopId!==req.session.user.id && p.status==='active' && p.qty>0 && !isExpired(p.expDate))
    .map(p => {
      const seller = users.find(u=>u.id===p.shopId)||{};
      return {...p, shopName:seller.shopName||'?', shopRating: avgRating(seller.ratings||[]) };
    });
  res.render('browse', {products:available, stars, avgRating});
});

// ── RATINGS ───────────────────────────────────────────────────────────────────
app.post('/rate/product/:id', requireShop, (req,res) => {
  const score = parseInt(req.body.score)||0;
  if (score<1||score>5) return res.redirect('/browse');
  const p = db.get('products').find({id:parseInt(req.params.id)}).value();
  if (!p) return res.redirect('/browse');
  const ratings = p.ratings||[];
  ratings.push(score);
  db.get('products').find({id:p.id}).assign({ratings}).write();
  res.redirect('/browse');
});
app.post('/rate/shop/:id', requireShop, (req,res) => {
  const score = parseInt(req.body.score)||0;
  if (score<1||score>5) return res.redirect('/browse');
  const shop = db.get('users').find({id:parseInt(req.params.id)}).value();
  if (!shop) return res.redirect('/browse');
  const ratings = shop.ratings||[];
  ratings.push(score);
  db.get('users').find({id:shop.id}).assign({ratings}).write();
  res.redirect('/browse');
});
app.post('/rate/agent/:id', requireShop, (req,res) => {
  const score = parseInt(req.body.score)||0;
  if (score<1||score>5) return res.redirect('/orders');
  const agent = db.get('users').find({id:parseInt(req.params.id)}).value();
  if (!agent) return res.redirect('/orders');
  const ratings = agent.ratings||[];
  ratings.push(score);
  db.get('users').find({id:agent.id}).assign({ratings}).write();
  res.redirect('/orders');
});

// ── CART ──────────────────────────────────────────────────────────────────────
const getCart = req => { if(!req.session.cart) req.session.cart=[]; return req.session.cart; };
app.post('/cart/add/:pid', requireShop, (req,res) => {
  const cart=getCart(req); const pid=parseInt(req.params.pid);
  const ex=cart.find(c=>c.productId===pid);
  ex ? ex.qty++ : cart.push({productId:pid,qty:1});
  res.redirect('/browse');
});
app.post('/cart/remove/:pid', requireShop, (req,res) => {
  req.session.cart = getCart(req).filter(c=>c.productId!==parseInt(req.params.pid));
  res.redirect('/cart');
});
app.get('/cart', requireShop, (req,res) => {
  const users=db.get('users').value();
  let sub=0, comm=0;
  const items = getCart(req).map(c => {
    const p=db.get('products').find({id:c.productId}).value();
    if(!p) return null;
    const s=users.find(u=>u.id===p.shopId)||{};
    sub  += p.price*c.qty;
    comm += p.commission*c.qty;
    return {...p, cartQty:c.qty, lineTotal:money(p.price*c.qty), lineComm:money(p.commission*c.qty), shopName:s.shopName||'?'};
  }).filter(Boolean);
  const agentFee=money(comm*AGENT_SHARE), platFee=money(comm*PLATFORM_SHARE), grand=money(sub+comm);
  res.render('cart',{items, subtotal:money(sub), agentFee, platFee, grand, MIN_ORDER, canCheckout:grand>=MIN_ORDER&&items.length>0});
});
app.post('/cart/checkout', requireShop, (req,res) => {
  const cart=getCart(req); if(!cart.length) return res.redirect('/cart');
  let sub=0,comm=0; const full=[];
  for(const c of cart){
    const p=db.get('products').find({id:c.productId}).value();
    if(!p||p.qty<c.qty) continue;
    sub+=p.price*c.qty; comm+=p.commission*c.qty; full.push({...c,p});
  }
  if(money(sub+comm)<MIN_ORDER) return res.redirect('/cart');
  const grouped={};
  for(const i of full){ const s=i.p.shopId; if(!grouped[s]) grouped[s]=[]; grouped[s].push(i); }
  for(const sid in grouped){
    const items=grouped[sid]; let s=0,c=0;
    const oi=items.map(i=>{ s+=i.p.price*i.qty; c+=i.p.commission*i.qty;
      const nq=i.p.qty-i.qty;
      db.get('products').find({id:i.p.id}).assign({qty:nq,status:nq<=0?'sold_out':'active'}).write();
      return {productId:i.p.id,name:i.p.name,qty:i.qty,price:i.p.price,commission:i.p.commission};
    });
    const id=nextId('orderCounter');
    db.get('orders').push({
      id, buyerShopId:req.session.user.id, sellerShopId:parseInt(sid),
      items:oi, subtotal:money(s), commissionTotal:money(c),
      agentFee:money(c*AGENT_SHARE), platformFee:money(c*PLATFORM_SHARE), total:money(s+c),
      status:'placed', agentId:null,
      createdAt:new Date().toISOString()
    }).write();
  }
  req.session.cart=[];
  res.redirect('/orders');
});

// ── ORDERS ────────────────────────────────────────────────────────────────────
app.get('/orders', requireShop, (req,res) => {
  const users=db.get('users').value();
  const myId=req.session.user.id;
  const decorate = (o,field) => ({...o, otherShop:(users.find(u=>u.id===o[field])||{}).shopName||'?',
    agent: o.agentId ? users.find(u=>u.id===o.agentId)||null : null });
  const purchases = db.get('orders').filter({buyerShopId:myId}).value().map(o=>decorate(o,'sellerShopId')).reverse();
  const sales     = db.get('orders').filter({sellerShopId:myId}).value().map(o=>decorate(o,'buyerShopId')).reverse();
  res.render('orders',{purchases,sales,stars});
});
app.post('/orders/:id/cancel',  requireShop, (req,res) => {
  const o=db.get('orders').find({id:parseInt(req.params.id)}).value();
  if(o && o.buyerShopId===req.session.user.id && o.status==='placed')
    db.get('orders').find({id:o.id}).assign({status:'cancelled'}).write();
  res.redirect('/orders');
});
app.post('/orders/:id/accept',  requireShop, (req,res) => {
  const o=db.get('orders').find({id:parseInt(req.params.id)}).value();
  if(o && o.sellerShopId===req.session.user.id && o.status==='placed')
    db.get('orders').find({id:o.id}).assign({status:'accepted'}).write();
  res.redirect('/orders');
});
app.post('/orders/:id/pickup',  requireShop, (req,res) => {
  const o=db.get('orders').find({id:parseInt(req.params.id)}).value();
  if(o && o.sellerShopId===req.session.user.id && o.status==='accepted')
    db.get('orders').find({id:o.id}).assign({status:'picked_up'}).write();
  res.redirect('/orders');
});
app.post('/orders/:id/deliver', requireShop, (req,res) => {
  const o=db.get('orders').find({id:parseInt(req.params.id)}).value();
  if(o && o.buyerShopId===req.session.user.id && o.status==='picked_up')
    db.get('orders').find({id:o.id}).assign({status:'delivered'}).write();
  res.redirect('/orders');
});

// Order tracking page with live map
app.get('/orders/:id/track', requireLogin, (req,res) => {
  const o=db.get('orders').find({id:parseInt(req.params.id)}).value();
  if(!o) return res.redirect('/orders');
  const agent = o.agentId ? db.get('users').find({id:o.agentId}).value() : null;
  const buyer  = db.get('users').find({id:o.buyerShopId}).value();
  const seller = db.get('users').find({id:o.sellerShopId}).value();
  res.render('track',{order:o, agent, buyer, seller});
});

// ── AGENT ROUTES ─────────────────────────────────────────────────────────────
app.get('/agent/dashboard', requireAgent, (req,res) => {
  const u = db.get('users').find({id:req.session.user.id}).value();
  const myDeliveries = db.get('orders').filter({agentId:u.id}).value();
  res.locals.showSplash = req.session.firstLogin !== false;
  req.session.firstLogin = false;
  res.render('agent-dashboard',{agent:u, myDeliveries, stars, avgRating});
});
app.post('/agent/status', requireAgent, (req,res) => {
  const s = req.body.status;
  if(!['active','rest','offline'].includes(s)) return res.redirect('/agent/dashboard');
  db.get('users').find({id:req.session.user.id}).assign({agentStatus:s}).write();
  req.session.user.agentStatus = s;
  res.redirect('/agent/dashboard');
});
app.post('/agent/location', requireAgent, (req,res) => {
  const {lat,lng} = req.body;
  db.get('users').find({id:req.session.user.id}).assign({lat,lng}).write();
  if(io) io.emit('agent-location-update',{agentId:req.session.user.id,lat,lng});
  res.json({ok:true});
});
app.get('/agent/orders', requireAgent, (req,res) => {
  const myId=req.session.user.id;
  const agent=db.get('users').find({id:myId}).value();
  const available = agent.agentStatus==='active'
    ? db.get('orders').filter({status:'accepted',agentId:null}).value()
        .map(o=>({ ...o,
          buyer:  db.get('users').find({id:o.buyerShopId}).value()||{},
          seller: db.get('users').find({id:o.sellerShopId}).value()||{}
        }))
    : [];
  const mine = db.get('orders').filter({agentId:myId}).value()
    .map(o=>({ ...o,
      buyer:  db.get('users').find({id:o.buyerShopId}).value()||{},
      seller: db.get('users').find({id:o.sellerShopId}).value()||{}
    })).reverse();
  res.render('agent-orders',{available, mine, agent});
});
app.post('/agent/orders/:id/accept', requireAgent, (req,res) => {
  const o=db.get('orders').find({id:parseInt(req.params.id)}).value();
  if(o && o.status==='accepted' && !o.agentId)
    db.get('orders').find({id:o.id}).assign({agentId:req.session.user.id,status:'agent_assigned'}).write();
  res.redirect('/agent/orders');
});

// ── ADMIN ─────────────────────────────────────────────────────────────────────
app.get('/admin', requireAdmin, (req,res) => {
  const shops  = db.get('users').filter({role:'shopkeeper'}).value();
  const agents = db.get('users').filter({role:'agent'}).value();
  const orders = db.get('orders').value();
  const allUsers = db.get('users').value();
  res.render('admin',{shops,agents,orders,allUsers,stars,avgRating,money});
});
app.get('/admin/shop/:id', requireAdmin, (req,res) => {
  const shop = db.get('users').find({id:parseInt(req.params.id)}).value();
  if(!shop) return res.redirect('/admin');
  const products = db.get('products').filter({shopId:shop.id}).value();
  const orders   = db.get('orders').filter({sellerShopId:shop.id}).value();
  res.render('admin-shop-detail',{shop, products, orders, stars, avgRating, isExpired});
});
app.post('/admin/verify/:id',  requireAdmin, (req,res) => {
  db.get('users').find({id:parseInt(req.params.id)}).assign({status:'verified'}).write();
  res.redirect(req.headers.referer||'/admin');
});
app.post('/admin/reject/:id',  requireAdmin, (req,res) => {
  db.get('users').find({id:parseInt(req.params.id)}).assign({status:'rejected'}).write();
  res.redirect(req.headers.referer||'/admin');
});

// ── START ─────────────────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`\nShopKEeper running at http://localhost:${PORT}`);
  console.log(`Admin: 9999999999 / admin123\n`);
});
