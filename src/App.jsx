import { useEffect, useMemo, useState } from "react";
import { supabase, isSupabaseConfigured } from "./lib/supabase";
import "./App.css";

const ADMIN_MENU = [
  ["dashboard", "Ringkasan", "▦"],
  ["sales", "Manajemen Sales", "♙"],
  ["products", "Manajemen Produk", "▣"],
  ["categories", "Kategori Produk", "▤"],
  ["stock", "Manajemen Stok", "⇄"],
  ["customers", "Data Pelanggan", "♧"],
  ["orders", "Semua Pesanan", "▾"],
  ["profits", "Profit Penjualan", "↗"],
  ["cash", "KAS", "▣"],
  ["analytics", "Dashboard Penjualan", "▥"],
  ["rincian", "Rincian", "▤"],
  ["activities", "Riwayat Aktivitas", "≡"],

];
const SALES_MENU = [
  ["dashboard", "Ringkasan", "▦"],
  ["catalog", "Katalog Produk", "▣"],
  ["new-order", "Pesanan", "🛒"],
  ["my-orders", "Pesanan Saya", "▾"],
  ["earnings", "Penghasilan Saya", "Rp"],
  ["customers", "Data Pelanggan", "♧"],
  ["rincian", "Rincian", "▤"],

];
const TITLES = Object.fromEntries([...ADMIN_MENU, ...SALES_MENU].map(([key,title])=>[key,title]));
const fmt = (v) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(Number(v||0));
const dateFmt = (v) => v ? new Date(v).toLocaleDateString("id-ID") : "—";
const safeErr = (e) => e?.message || "Terjadi kesalahan.";
const statusLabel = (v) => {
  const labels = {
    pending: "Pre-order",
    pre_order: "Pre-order",
    approved: "Dikonfirmasi",
    processing: "Dalam Proses",
    shipped: "Dikirim",
    completed: "Pesanan Selesai",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
    draft: "Draft",
  };
  return labels[String(v || "").toLowerCase()] || v || "—";
};

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [showPassword,setShowPassword] = useState(false);
  const [notice,setNotice] = useState("");
  const [busy,setBusy] = useState(false);
  const [page,setPage] = useState("dashboard");
  const [search,setSearch] = useState("");
  const [dateFilter,setDateFilter] = useState("30");
  const [adminDateFrom,setAdminDateFrom] = useState("");
  const [adminDateTo,setAdminDateTo] = useState("");
  const [adminTodayOnly,setAdminTodayOnly] = useState(false);
  const [data,setData] = useState([]);
  const [dashboard,setDashboard] = useState({});
  const [pageLoading,setPageLoading] = useState(false);
  const [cart,setCart] = useState([]);

  async function loadProfile(user) {
    const {data:p,error} = await supabase.from("profiles").select("id,full_name,username,email,phone,role,is_active").eq("id",user.id).maybeSingle();
    if(error) throw new Error("Profil: "+error.message);
    if(!p) throw new Error("Profil akun tidak ditemukan.");
    if(p.is_active===false) throw new Error("Akun tidak aktif. Hubungi Admin.");
    if(!["admin","sales"].includes(String(p.role).toLowerCase())) throw new Error("Role harus admin atau sales.");
    setProfile(p); setSession(user); return p;
  }
  useEffect(()=>{
    if(!isSupabaseConfigured){setLoading(false);return;}
    supabase.auth.getSession().then(async ({data:{session:s}})=>{
      if(s?.user){try{await loadProfile(s.user)}catch(e){setNotice(safeErr(e));await supabase.auth.signOut();}}
      setLoading(false);
    });
    const {data:listener}=supabase.auth.onAuthStateChange((_event,s)=>{
      if(!s){setSession(null);setProfile(null);}
    });
    return ()=>listener.subscription.unsubscribe();
  },[]);
  async function login(e){
    e.preventDefault();setNotice("");setBusy(true);
    try{
      const {data,error}=await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(error)throw error;
      await loadProfile(data.user);
    }catch(e){setNotice(safeErr(e));}
    finally{setBusy(false);}
  }
  async function logout(){
    await supabase.auth.signOut();setSession(null);setProfile(null);setPage("dashboard");setNotice("");
  }
  const isAdmin=String(profile?.role||"").toLowerCase()==="admin";
  const menus=isAdmin?ADMIN_MENU:SALES_MENU;

  async function fetchRows(table,query="*"){
    const {data:d,error}=await supabase.from(table).select(query).limit(500);
    if(error)throw error; return d||[];
  }
  async function loadDashboard(){
    setPageLoading(true);setNotice("");
    try{
      const productsPromise=fetchRows(isAdmin?"products":"sales_catalog","id,name,sku,selling_price_pcs,selling_price_carton,is_active");
      let orderQuery=supabase.from("orders").select("id,order_number,status,total_amount,created_at,sales_id,customer_id").limit(500);
      if(!isAdmin) orderQuery=orderQuery.eq("sales_id",session.id);
      // Tabel customers pada schema pengguna tidak memiliki kolom sales_id.
      // Pembatasan akses pelanggan dilakukan oleh RLS Supabase.
      let customerQuery=supabase.from("customers").select("*").limit(500);
      if(!isAdmin) customerQuery=customerQuery.eq("created_by",session.id);
      const [products,orderResult,customerResult,profiles]=await Promise.all([
        productsPromise,orderQuery,customerQuery,
        isAdmin?fetchRows("profiles","id,full_name,role,is_active"):Promise.resolve([]),
      ]);
      if(orderResult.error) throw orderResult.error;
      if(customerResult.error) throw customerResult.error;
      setDashboard({products,orders:orderResult.data||[],customers:customerResult.data||[],profiles});
    }catch(e){setNotice("Dashboard belum dapat memuat data: "+safeErr(e));}
    finally{setPageLoading(false);}
  }
  async function loadPage(key){
    setPage(key);setSearch("");setNotice("");
    if(key==="dashboard"){await loadDashboard();return;}
    const map={
      products:["products","*"],catalog:["sales_catalog","*"],categories:["categories","*"],stock:["stock_batches","*"],
      customers:["customers","*"],orders:["orders",isAdmin?"*":"id,order_number,status,total_amount,created_at,sales_id,customer_id"],"my-orders":["orders","id,order_number,status,total_amount,created_at,sales_id,customer_id"],
      profits:["order_item_costs","*"],
      sales:["profiles","*"],activities:["activity_logs","*"],
    };
    if(["new-order","stock","customers","orders","my-orders","sales","profits","analytics","earnings","profile","catalog","products"].includes(key)){setData([]);return;}
    const [table,cols]=map[key]||[];
    if(!table){setData([]);return;}
    setPageLoading(true);
    try{
      let q=supabase.from(table).select(cols).limit(500);
      if(!isAdmin && ["orders","my-orders","my-sales"].includes(key)) q=q.eq("sales_id",session.id);
      if(!isAdmin && key==="customers") q=q.eq("created_by",session.id);
      if(["orders","my-orders","activities","profits"].includes(key))q=q.order("created_at",{ascending:false});
      const {data:d,error}=await q;
      if(error)throw error;
      setData(d||[]);
    }catch(e){setData([]);setNotice(`Gagal membaca ${TITLES[key]||key}: ${safeErr(e)}. Pastikan nama kolom dan izin RLS tabel sesuai.`);}
    finally{setPageLoading(false);}
  }
  useEffect(()=>{if(profile)loadDashboard();},[profile]);
  useEffect(()=>{if(profile&&page!=="dashboard")loadPage(page);},[page]);
  const filtered=useMemo(()=>data.filter(row=>JSON.stringify(row).toLowerCase().includes(search.toLowerCase())),[data,search]);
  const orders=dashboard.orders||[],products=dashboard.products||[];
  const localDateKey=(value)=>{const d=new Date(value);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
  const todayKey=localDateKey(new Date());
  const dashboardOrders=isAdmin?orders.filter(o=>{
    const day=localDateKey(o.created_at);
    if(adminTodayOnly)return day===todayKey;
    return (!adminDateFrom||day>=adminDateFrom)&&(!adminDateTo||day<=adminDateTo);
  }):orders;
  const completedOrders=dashboardOrders.filter(o=>String(o.status).toLowerCase()==="completed");
  const preorderOrders=dashboardOrders.filter(o=>["pre_order","pending"].includes(String(o.status).toLowerCase()));
  const adminStats=[["Penghasilan",completedOrders.reduce((s,o)=>s+Number(o.total_amount||0),0),"pesanan selesai"],["Nilai Pre-order",preorderOrders.reduce((s,o)=>s+Number(o.total_amount||0),0),"belum selesai"],["Total Pesanan Selesai",completedOrders.length,"pesanan"],["Total Pre-order",preorderOrders.length,"pesanan"]];
  const salesStats=[
    ["Penghasilan",orders.filter(o=>o.sales_id===session?.id&&o.status==="completed").reduce((s,o)=>s+Number(o.total_amount||0),0),"pesanan selesai"],
    ["Nilai Pre-order",orders.filter(o=>o.sales_id===session?.id&&["pre_order","pending"].includes(o.status)).reduce((s,o)=>s+Number(o.total_amount||0),0),"belum selesai"],
  ];
  const statCards=isAdmin?adminStats:salesStats;
  const visibleMenus=menus;

  if(loading)return <div className="splash">Memeriksa sesi RichGirl…</div>;
  if(!session||!profile)return <Login email={email} setEmail={setEmail} password={password} setPassword={setPassword} showPassword={showPassword} setShowPassword={setShowPassword} notice={notice} busy={busy} login={login}/>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">R</span><span>RichGirl<small>SALES & INVENTORY</small></span></div>
      <div className="role-chip">{isAdmin?"ADMINISTRATOR":"SALES"}</div>
      <nav>{visibleMenus.map(([key,title,icon])=><button key={key} className={`nav-item ${page===key?"active":""}`} onClick={()=>loadPage(key)}><span>{icon}</span>{title}{key==="new-order"&&cart.length>0&&<b className="cart-badge">{cart.reduce((n,x)=>n+x.qty,0)}</b>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="user-mini"><span className="avatar">{(profile.full_name||session.email||"R").slice(0,1).toUpperCase()}</span><div><b>{profile.full_name||session.email}</b><small>{profile.role}</small></div></div><button className="logout" onClick={logout}>↪ Keluar</button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="breadcrumb">RichGirl / </span><b>{TITLES[page]||"Ringkasan"}</b></div><button className="top-user profile-link" onClick={()=>loadPage("profile")}><span className="avatar small">{(profile.full_name||"R").slice(0,1).toUpperCase()}</span><div><b>{profile.full_name||session.email}</b><small>{isAdmin?"Administrator":"Sales"}</small></div></button></header>
      <section className="content">
        {notice&&<div className="notice">{notice}<button onClick={()=>setNotice("")}>×</button></div>}
        {page==="earnings"&&!isAdmin?<SalesEarnings salesId={session.id} profile={profile} notice={setNotice}/>:page==="analytics"&&isAdmin?<SalesAnalytics notice={setNotice}/>:page==="dashboard"?<Dashboard title={isAdmin?"Dashboard Admin":"Dashboard Sales"} stats={statCards} isAdmin={isAdmin} orders={dashboardOrders} products={products} dateFilter={dateFilter} setDateFilter={setDateFilter} dateFrom={adminDateFrom} setDateFrom={setAdminDateFrom} dateTo={adminDateTo} setDateTo={setAdminDateTo} todayOnly={adminTodayOnly} setTodayOnly={setAdminTodayOnly} refresh={loadDashboard} loading={pageLoading}/>:page==="new-order"?<OrderStart salesId={session.id} initialItems={cart} setGlobalCart={setCart} onDone={()=>{setCart([]);loadPage("my-orders");}} notice={setNotice}/>:page==="products"&&isAdmin?<ProductManager notice={setNotice}/>:page==="catalog"?<CatalogPage notice={setNotice} addToCart={(p)=>setCart(old=>{const x=old.find(i=>i.id===p.id);return x?old.map(i=>i.id===p.id?{...i,qty:i.qty+1}:i):[...old,{...p,qty:1,unit:"pcs"}]})}/>:page==="customers"?<CustomerManager userId={session.id} isAdmin={isAdmin} notice={setNotice}/>:page==="orders"||page==="my-orders"?<OrderManager isAdmin={isAdmin} salesId={session.id} notice={setNotice}/>:page==="sales"&&isAdmin?<SalesManager notice={setNotice}/>:page==="profits"?<ProfitManager notice={setNotice}/>:page==="cash"&&isAdmin?<CashManager notice={setNotice}/>:page==="rincian"?<SalesDetail notice={setNotice} isAdmin={isAdmin} salesId={session.id}/>:page==="stock"?<StockManager notice={setNotice}/>:page==="profile"?<ProfilePage profile={profile} session={session} onSaved={loadProfile} notice={setNotice}/>:<DataPage page={page} rows={filtered} rawRows={data} isAdmin={isAdmin} loading={pageLoading} search={search} setSearch={setSearch} refresh={()=>loadPage(page)} notice={setNotice}/> }
      </section>
    </main>
  </div>;
}

function Login(props){
 return <main className="login-page"><section className="login-card"><div className="login-left"><div className="brand"><div className="brand-icon">R</div><span>RichGirl</span></div><div className="welcome"><span className="eyebrow">SALES & INVENTORY SYSTEM</span><h1>Kelola Bisnis<br/>Lebih Mudah.</h1><p>Kelola produk, penjualan, persediaan, dan pelanggan dari satu sistem terpadu.</p></div><div className="left-footer">PLATFORM MANAJEMEN BISNIS</div></div><div className="login-right"><div className="form-heading"><h2>Selamat Datang!</h2><p>Masuk ke akun RichGirl Anda.</p></div>{!isSupabaseConfigured&&<div className="login-message">Konfigurasi Supabase belum tersedia. Periksa file .env dan restart Vite.</div>}<form onSubmit={props.login}><label>Email</label><input type="email" value={props.email} onChange={e=>props.setEmail(e.target.value)} placeholder="Email akun" required/><label>Password</label><div className="password-field"><input type={props.showPassword?"text":"password"} value={props.password} onChange={e=>props.setPassword(e.target.value)} placeholder="Password" required/><button type="button" className="show-password" onClick={()=>props.setShowPassword(!props.showPassword)}>{props.showPassword?"Sembunyikan":"Lihat"}</button></div><button className="login-button" disabled={props.busy||!isSupabaseConfigured}>{props.busy?"Memeriksa…":"Masuk ke Sistem"}</button>{props.notice&&<div className="login-message">{props.notice}</div>}</form><div className="form-footer">© RichGirl • Sistem Manajemen Penjualan</div></div></section></main>;
}
function Dashboard({title,stats,isAdmin,orders,products,dateFilter,setDateFilter,dateFrom,setDateFrom,dateTo,setDateTo,todayOnly,setTodayOnly,refresh,loading}){
 const recent=[...orders].sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,7);
 const topProducts=products.slice(0,6);
 return <><div className="page-title"><div><h1>{title}</h1><p>Ringkasan aktivitas dan data operasional.</p></div><button className="outline-button" onClick={refresh}>↻ Perbarui</button></div>
 
 {isAdmin&&<div className="toolbar dashboard-date-filter"><label>Dari tanggal<input type="date" value={dateFrom} disabled={todayOnly} onChange={e=>setDateFrom(e.target.value)}/></label><label>Sampai tanggal<input type="date" value={dateTo} disabled={todayOnly} min={dateFrom||undefined} onChange={e=>setDateTo(e.target.value)}/></label><label className="today-filter"><input type="checkbox" checked={todayOnly} onChange={e=>setTodayOnly(e.target.checked)}/> Hari ini</label><button className="outline-button" onClick={()=>{setDateFrom("");setDateTo("");setTodayOnly(false);}}>Reset Filter</button></div>}
 <div className="stat-grid">{stats.map(([label,value,sub])=><div className="stat-card" key={label}><span className="stat-label">{label}</span><strong>{["Penghasilan","Nilai Pre-order"].includes(label)?fmt(value):value}</strong><small>{sub}</small></div>)}</div>
 <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><h3>Pesanan Terbaru</h3><span>7 terbaru</span></div>{loading?<p className="empty">Memuat data…</p>:recent.length?<div className="table-wrap"><table><thead><tr><th>No. Pesanan</th><th>Status</th><th>Tanggal</th><th>Total</th></tr></thead><tbody>{recent.map((o,i)=><tr key={o.id||i}><td>{o.order_number||o.id||"—"}</td><td><Status value={o.status}/></td><td>{dateFmt(o.created_at)}</td><td>{fmt(o.total_amount)}</td></tr>)}</tbody></table></div>:<p className="empty">Belum ada pesanan yang tercatat.</p>}</section><section className="panel"><div className="panel-heading"><h3>Produk</h3><span>{products.length} data</span></div>{topProducts.length?<div className="product-quick">{topProducts.map((p,i)=><div key={p.id||i}><span className="product-dot">{(p.name||"P").slice(0,1)}</span><div><b>{p.name||"Produk"}</b><small>{p.sku||"Tanpa SKU"}</small></div><strong>{fmt(p.selling_price_pcs)}</strong></div>)}</div>:<p className="empty">Data produk belum tersedia.</p>}</section></div></>;
}
function Status({value}){let v=String(value||"").toLowerCase();return <span className={`status ${v}`}>{statusLabel(value)}</span>;}

function ProductManager({notice}){
 const emptyForm={name:"",sku:"",description:"",category_id:"",selling_price_pcs:"",selling_price_carton:"",purchase_price_pcs:"",cartons_stock:"",carton_qty:"",min_stock:"",photo_url:"",is_active:true};
 const [rows,setRows]=useState([]);const [categories,setCategories]=useState([]);const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);
 const [autoCarton,setAutoCarton]=useState(true);const [modal,setModal]=useState(false);const [editing,setEditing]=useState(null);const [form,setForm]=useState(emptyForm);const [search,setSearch]=useState("");const [photoFile,setPhotoFile]=useState(null);const [photoPreview,setPhotoPreview]=useState("");
 async function load(){
  setLoading(true);
  const [productResult,categoryResult]=await Promise.all([
   supabase.from("products").select("id,name,sku,description,category_id,selling_price_pcs,selling_price_carton,purchase_price_pcs,carton_qty,stock_pcs,min_stock,photo_url,is_active,created_at,updated_at").order("created_at",{ascending:false}),
   supabase.from("categories").select("*").limit(500)
  ]);
  if(productResult.error)notice("Gagal memuat produk: "+productResult.error.message);
  setRows(productResult.data||[]);
  if(categoryResult.error){setCategories([]);}else{setCategories(categoryResult.data||[]);}
  setLoading(false);
 }
 useEffect(()=>{load();},[]);
 function openAdd(){setEditing(null);setAutoCarton(true);setForm(emptyForm);setPhotoFile(null);setPhotoPreview("");setModal(true);}
 function openEdit(row){setEditing(row);setAutoCarton(false);setForm({...emptyForm,...row,category_id:row.category_id||"",selling_price_pcs:row.selling_price_pcs??"",selling_price_carton:row.selling_price_carton??"",carton_qty:row.carton_qty??"",purchase_price_pcs:row.purchase_price_pcs??"",cartons_stock:row.carton_qty?Math.floor(Number(row.stock_pcs||0)/Number(row.carton_qty)):0,min_stock:row.min_stock??"",photo_url:row.photo_url||""});setPhotoFile(null);setPhotoPreview(row.photo_url||"");setModal(true);}
 function choosePhoto(file){if(!file)return;if(!file.type.startsWith("image/")){notice("Pilih file gambar (JPG, PNG, WEBP).");return;}if(file.size>5*1024*1024){notice("Ukuran foto maksimal 5 MB.");return;}setPhotoFile(file);setPhotoPreview(URL.createObjectURL(file));}
 function change(key,value){setForm(old=>({...old,[key]:value,...(key==="selling_price_pcs"&&autoCarton?{selling_price_carton:String(Number(value||0)*Math.max(1,Number(old.carton_qty||1)))}:{}),...(key==="carton_qty"&&autoCarton?{selling_price_carton:String(Number(old.selling_price_pcs||0)*Math.max(1,Number(value||1)))}:{})}));}
 function numberOrZero(value){const n=Number(value);return Number.isFinite(n)&&n>=0?n:0;}
 async function save(e){
  e.preventDefault();
  if(!form.name.trim()){notice("Nama produk wajib diisi.");return;}
  setSaving(true);
  try{
   let photoUrl=form.photo_url.trim()||null;
   if(photoFile){
    const ext=(photoFile.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");
    const path=`${crypto.randomUUID()}.${ext}`;
    const {error:uploadError}=await supabase.storage.from("product-images").upload(path,photoFile,{upsert:true,contentType:photoFile.type});
    if(uploadError)throw new Error("Upload foto gagal: "+uploadError.message+" Pastikan bucket product-images dan policy Storage sudah dibuat.");
    const {data:publicData}=supabase.storage.from("product-images").getPublicUrl(path);
    photoUrl=publicData.publicUrl;
   }
   const payload={
    name:form.name.trim(),sku:form.sku.trim()||null,description:form.description.trim()||null,
    category_id:form.category_id||null,
    selling_price_pcs:numberOrZero(form.selling_price_pcs),
    selling_price_carton:numberOrZero(form.selling_price_carton),purchase_price_pcs:numberOrZero(form.purchase_price_pcs),
    carton_qty:Math.max(1,numberOrZero(form.carton_qty)),stock_pcs:numberOrZero(form.cartons_stock)*Math.max(1,numberOrZero(form.carton_qty)),
    min_stock:numberOrZero(form.min_stock),photo_url:photoUrl,
    is_active:Boolean(form.is_active),updated_at:new Date().toISOString()
   };
   const result=editing?await supabase.from("products").update(payload).eq("id",editing.id):await supabase.from("products").insert(payload);
   if(result.error)throw result.error;
   setModal(false);notice(editing?"Produk berhasil diperbarui.":"Produk berhasil ditambahkan.");await load();
  }catch(err){notice("Gagal menyimpan produk: "+(err?.message||"Kesalahan tidak diketahui"));}
  finally{setSaving(false);}
 }
 async function toggleActive(row){const {error}=await supabase.from("products").update({is_active:!row.is_active,updated_at:new Date().toISOString()}).eq("id",row.id);if(error){notice("Gagal mengubah status: "+error.message);return;}notice(row.is_active?"Produk dinonaktifkan.":"Produk diaktifkan kembali.");load();}
 const visible=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase()));
 const categoryName=(id)=>{const c=categories.find(x=>x.id===id);return c?(c.name||c.category_name||c.title||c.label||"Kategori"):"—";};
 const categoryLabel=(c)=>c.name||c.category_name||c.title||c.label||c.id;
 return <>
  <div className="page-title"><div><h1>Manajemen Produk</h1><p>Tambah produk, atur kategori, harga jual, dan batas minimum stok.</p></div><button className="primary-button" onClick={openAdd}>＋ Tambah Produk</button></div>
  <div className="product-toolbar"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama produk atau SKU…"/><span>{rows.length} produk terdaftar</span></div>
  <section className="panel product-admin-panel">{loading?<p className="empty">Memuat produk…</p>:visible.length===0?<div className="empty-state"><div>▣</div><b>Belum ada produk</b><p>Tambahkan produk pertama melalui tombol Tambah Produk.</p></div>:<div className="table-wrap"><table><thead><tr><th>Produk</th><th>SKU</th><th>Kategori</th><th>Stok (Pcs)</th><th>Harga Jual / Pcs</th><th>Harga Jual / Karton</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{visible.map(row=><tr key={row.id}><td><div className="product-cell">{row.photo_url?<img src={row.photo_url} alt={row.name}/>:<span className="product-placeholder">{(row.name||"P").slice(0,1)}</span>}<div><b>{row.name}</b><small>{row.description||"Tanpa deskripsi"}</small></div></div></td><td>{row.sku||"—"}</td><td>{categoryName(row.category_id)}</td><td>{Number(row.stock_pcs||0).toLocaleString("id-ID")}</td><td>{fmt(row.selling_price_pcs)}</td><td>{fmt(row.selling_price_carton)}</td><td><span className={`status ${row.is_active?"approved":"rejected"}`}>{row.is_active?"Aktif":"Nonaktif"}</span></td><td><div className="product-actions"><button className="small-action" onClick={()=>openEdit(row)}>Edit</button><button className="small-action muted-action" onClick={()=>toggleActive(row)}>{row.is_active?"Nonaktifkan":"Aktifkan"}</button></div></td></tr>)}</tbody></table></div>}</section>
  {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setModal(false);}}><section className="product-modal"><div className="modal-heading"><div><h2>{editing?"Edit Produk":"Tambah Produk"}</h2><p>Lengkapi informasi produk, harga, dan stok.</p></div><button type="button" className="modal-close" onClick={()=>setModal(false)}>×</button></div>
   <form onSubmit={save}><div className="product-form-grid">
    <label className="form-span">Nama Produk *<input value={form.name} onChange={e=>change("name",e.target.value)} placeholder="Contoh: Serum Whitening" required/></label>
    <label>SKU / Kode Produk<input value={form.sku||""} onChange={e=>change("sku",e.target.value)} placeholder="RG-001"/></label>
    <label>Kategori<select value={form.category_id||""} onChange={e=>change("category_id",e.target.value)}><option value="">Pilih kategori produk</option>{categories.map(c=><option key={c.id} value={c.id}>{categoryLabel(c)}</option>)}</select></label>
    <label>Harga Jual per Pcs (Rp) *<input type="number" min="0" step="1" value={form.selling_price_pcs} onChange={e=>change("selling_price_pcs",e.target.value)} required placeholder="0"/></label>
    <label>Harga Beli per Pcs (Rp) <input type="number" min="0" step="1" value={form.purchase_price_pcs} onChange={e=>change("purchase_price_pcs",e.target.value)} placeholder="0"/></label>
    <label className="active-check"><input type="checkbox" checked={autoCarton} onChange={e=>{setAutoCarton(e.target.checked);if(e.target.checked)change("selling_price_carton",String(Number(form.selling_price_pcs||0)*Math.max(1,Number(form.carton_qty||1))));}}/> Sesuaikan otomatis (harga pcs × isi karton)</label><label>Harga Jual per Karton (Rp)<input type="number" min="0" step="1" value={form.selling_price_carton} onChange={e=>change("selling_price_carton",e.target.value)} placeholder="0"/></label>
    <label>Jumlah Karton Stok<input type="number" min="0" step="1" value={form.cartons_stock} onChange={e=>change("cartons_stock",e.target.value)} placeholder="0"/></label>
    <label>Isi per Karton (Pcs)<input type="number" min="1" step="1" value={form.carton_qty} onChange={e=>change("carton_qty",e.target.value)} placeholder="0"/></label>
    <div className="form-hint">Total stok otomatis: {numberOrZero(form.cartons_stock)*Math.max(1,numberOrZero(form.carton_qty))} pcs</div>
    <label>Batas Minimum Stok (Pcs)<input type="number" min="0" step="1" value={form.min_stock} onChange={e=>change("min_stock",e.target.value)} placeholder="0"/><small>Ambang peringatan. Produk akan ditandai stok minimum saat stok tersedia mencapai angka ini atau lebih rendah.</small></label>
    <div className="form-span photo-upload-field"><label>Foto Produk</label><div className="photo-upload-control">{photoPreview?<img className="photo-preview" src={photoPreview} alt="Preview foto produk"/>:<div className="photo-preview-empty">▣<small>Preview foto</small></div>}<div><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>choosePhoto(e.target.files?.[0])}/><small>Pilih foto dari komputer (JPG, PNG, WEBP), maksimal 5 MB. Foto disimpan di Supabase Storage.</small>{form.photo_url&&!photoFile&&<button type="button" className="text-button" onClick={()=>{change("photo_url","");setPhotoPreview("");}}>Hapus foto</button>}</div></div></div>
    <label className="form-span">Deskripsi<textarea rows="3" value={form.description||""} onChange={e=>change("description",e.target.value)} placeholder="Keterangan produk…"/></label>
    <label className="active-check"><input type="checkbox" checked={Boolean(form.is_active)} onChange={e=>change("is_active",e.target.checked)}/> Produk aktif dan tampil di katalog Sales</label>
   </div><div className="modal-actions"><button type="button" className="outline-button" onClick={()=>setModal(false)}>Batal</button><button className="primary-button" disabled={saving}>{saving?"Menyimpan…":editing?"Simpan Perubahan":"Simpan Produk"}</button></div></form>
  </section></div>}
 </>;
}

function CatalogPage({notice,addToCart}){
 const [rows,setRows]=useState([]);const [categories,setCategories]=useState([]);
 const [loading,setLoading]=useState(true);const [search,setSearch]=useState("");const [category,setCategory]=useState("all");const [selected,setSelected]=useState(null);
 useEffect(()=>{(async()=>{
  setLoading(true);
  const [p,c]=await Promise.all([
   supabase.from("sales_catalog").select("*").limit(500),
   supabase.from("categories").select("*").order("name").limit(500)
  ]);
  if(p.error)notice("Gagal memuat katalog: "+p.error.message);
  if(c.error)notice("Gagal memuat kategori: "+c.error.message);
  setRows(p.data||[]);setCategories(c.data||[]);setLoading(false);
 })();},[]);
 const label=c=>c?.name||c?.category_name||c?.title||c?.label||"Tanpa kategori";
 const visible=rows.filter(p=>{
  const text=[p.name,p.product_name,p.sku,p.description].filter(Boolean).join(" ").toLowerCase();
  return text.includes(search.toLowerCase())&&(category==="all"||p.category_id===category);
 });
 return <><div className="page-title"><div><h1>Katalog Produk</h1><p>Pilih produk, klik untuk melihat informasi lengkap dan harga.</p></div></div>
 <div className="catalog-toolbar"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama produk, SKU, atau deskripsi…"/>
 <select value={category} onChange={e=>setCategory(e.target.value)}><option value="all">Semua kategori</option>{categories.map(c=><option key={c.id} value={c.id}>{label(c)}</option>)}</select><span className="catalog-count">{visible.length} produk</span></div>
 {loading?<p className="empty">Memuat katalog…</p>:visible.length===0?<div className="empty-state"><b>Produk belum tersedia</b><p>Coba kata kunci atau kategori lain.</p></div>:
 <div className="catalog-grid">{visible.map(p=><button type="button" className="catalog-card catalog-card-clickable" key={p.id} onClick={()=>setSelected(p)} aria-label={`Lihat detail ${p.name||p.product_name}`}>
  <div className="catalog-image">{(p.photo_url||p.image_url)?<img src={p.photo_url||p.image_url} alt={p.name||"Produk"} loading="lazy"/>:<div className="catalog-no-image">▣<small>Foto belum tersedia</small></div>}</div>
  <div className="catalog-card-body"><span className="catalog-category">{label(categories.find(c=>c.id===p.category_id))}</span><h3>{p.name||p.product_name||"Produk"}</h3>
   <p>{p.description||"Belum ada deskripsi produk."}</p><strong>{fmt(p.selling_price_pcs)}</strong>
   {Number(p.selling_price_carton)>0&&<small>Harga karton: {fmt(p.selling_price_carton)}</small>}<span className="catalog-detail-link">Lihat detail produk →</span>
  </div></button>)}</div>}
 {selected&&<div className="modal-backdrop" role="presentation" onClick={()=>setSelected(null)}><section className="product-modal catalog-detail-modal" role="dialog" aria-modal="true" aria-label="Detail produk" onClick={e=>e.stopPropagation()}>
  <div className="modal-heading"><div><h2>Detail Produk</h2><p>Informasi produk dari katalog RichGirl</p></div><button type="button" className="modal-close" onClick={()=>setSelected(null)}>×</button></div>
  <div className="catalog-detail-layout"><div className="catalog-detail-photo">{(selected.photo_url||selected.image_url)?<img src={selected.photo_url||selected.image_url} alt={selected.name||"Produk"}/>:<div className="catalog-no-image">▣<small>Foto belum tersedia</small></div>}</div>
   <div className="catalog-detail-info"><span className="catalog-category">{label(categories.find(c=>c.id===selected.category_id))}</span><h2>{selected.name||selected.product_name}</h2><p>{selected.description||"Belum ada deskripsi produk."}</p><dl><div><dt>SKU</dt><dd>{selected.sku||"—"}</dd></div><div><dt>Harga satuan (pcs)</dt><dd>{fmt(selected.selling_price_pcs)}</dd></div><div><dt>Harga karton</dt><dd>{Number(selected.selling_price_carton)>0?fmt(selected.selling_price_carton):"Belum tersedia"}</dd></div><div><dt>Isi per karton</dt><dd>{selected.carton_qty||"—"} pcs</dd></div></dl><button className="primary-button" type="button" onClick={()=>{addToCart(selected);notice(`${selected.name||selected.product_name} ditambahkan ke keranjang.`);}}>＋ Tambahkan ke Keranjang</button></div></div>
 </section></div>}
 </>;
}

function DataPage({page,rows,rawRows,isAdmin,loading,search,setSearch,refresh,notice}){
 const titles=TITLES[page]||page;
 const [actors,setActors]=useState({}),[ordersById,setOrdersById]=useState({});
 useEffect(()=>{if(page!=="activities"||!rows.length)return;(async()=>{
  const actorIds=[...new Set(rows.map(x=>x.actor_id).filter(Boolean))];
  const orderIds=[...new Set(rows.filter(x=>x.entity_type==="order"&&x.entity_id).map(x=>x.entity_id))];
  const [a,o]=await Promise.all([
   actorIds.length?supabase.from("profiles").select("id,full_name,username").in("id",actorIds):Promise.resolve({data:[]}),
   orderIds.length?supabase.from("orders").select("id,order_number,customer_name").in("id",orderIds):Promise.resolve({data:[]})
  ]);
  setActors(Object.fromEntries((a.data||[]).map(x=>[x.id,x.full_name||x.username||"—"])));
  setOrdersById(Object.fromEntries((o.data||[]).map(x=>[x.id,x])));
 })();},[page,rows]);
 const excluded=["purchase_price","cost_price","unit_cost","margin","profit","total_cost","cost_total"];
 const columns=rows.length?Object.keys(rows[0]).filter(c=>!(!isAdmin&&excluded.some(x=>c.toLowerCase().includes(x)))):[];
 const actionLabel=(action)=>({create_order:"Membuat pesanan",update_order:"Mengedit pesanan",update_order_status:"Mengubah status pesanan",add_order_item:"Menambahkan barang ke pesanan",update_order_item:"Mengubah jumlah barang",delete_order_item:"Menghapus barang dari pesanan",delete_order:"Menghapus pesanan"}[action]||String(action||"Aktivitas").replaceAll("_"," "));
 const detailsText=(r)=>{
  const d=r.details||{};const bits=[];
  if(d.product_name)bits.push(`Produk: ${d.product_name}`);
  if(d.items_count!==undefined)bits.push(`${d.items_count} jenis barang`);
  if(d.item_count!==undefined)bits.push(`${d.item_count} jenis barang`);
  if(d.quantity!==undefined)bits.push(`Jumlah: ${d.quantity} ${d.unit||"pcs"}`);
  if(d.old_status||d.new_status)bits.push(`Status: ${statusLabel(d.old_status)||"—"} → ${statusLabel(d.new_status)}`);
  if(d.note)bits.push(`Catatan: ${d.note}`);
  if(d.total_amount!==undefined)bits.push(`Total: ${fmt(d.total_amount)}`);
  if(d.changed_fields?.length)bits.push(`Diubah: ${d.changed_fields.join(", ")}`);
  return bits.length?bits.join(" · "):"—";
 };
 const display=(value,key)=>{if(value===null||value===undefined||value==="")return "—";if(typeof value==="boolean")return value?"Aktif":"Nonaktif";if(/price|amount|total|cost|profit|paid/i.test(key)&&typeof value==="number")return fmt(value);if(/created_at|date|updated_at/i.test(key))return dateFmt(value);if(key==="status")return <Status value={value}/>;if(typeof value==="object")return JSON.stringify(value);return String(value);};
 const visible=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase()));
 if(page==="activities")return <><div className="page-title"><div><h1>Riwayat Aktivitas</h1><p>Jejak aktivitas Sales dan Admin pada pesanan.</p></div><button className="outline-button" onClick={refresh}>↻ Muat ulang</button></div><div className="toolbar"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Cari nama Sales, aktivitas, nomor pesanan…"/><span>{visible.length} aktivitas</span></div><section className="panel table-panel"><div className="table-wrap"><table className="activity-table"><thead><tr><th>No.</th><th>ID Aktivitas</th><th>Nama Sales / Aktor</th><th>Aktivitas</th><th>Nama Pelanggan</th><th>No. Pesanan</th><th>Detail</th><th>Waktu</th></tr></thead><tbody>{visible.map((r,i)=>{const order=ordersById[r.entity_id];return <tr key={r.id}><td>{i+1}</td><td><span className="mono-id">{r.id}</span></td><td>{actors[r.actor_id]||"—"}</td><td><b>{actionLabel(r.action)}</b></td><td>{order?.customer_name||r.details?.customer_name||"—"}</td><td>{order?.order_number||r.details?.order_number||"—"}</td><td>{detailsText(r)}</td><td>{new Date(r.created_at).toLocaleString("id-ID")}</td></tr>})}</tbody></table></div>{visible.length===0&&!loading&&<p className="empty">Belum ada aktivitas yang tercatat.</p>}</section></>;
 return <><div className="page-title"><div><h1>{titles}</h1><p>Data terhubung ke Supabase. Gunakan pencarian untuk menemukan data.</p></div><button className="outline-button" onClick={refresh}>↻ Muat ulang</button></div><div className="toolbar"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder={`Cari pada ${titles.toLowerCase()}…`}/><span>{rows.length} data</span></div><section className="panel table-panel">{loading?<p className="empty">Memuat data…</p>:rows.length===0?<div className="empty-state"><div>▤</div><b>Belum ada data atau akses belum tersedia</b><p>{notice?"Periksa pesan error di bagian atas.":"Data tabel kosong."}</p></div>:<div className="table-wrap"><table><thead><tr>{columns.map(c=><th key={c}>{c.replaceAll("_"," ")}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={row.id||i}>{columns.map(c=><td key={c}>{display(row[c],c)}</td>)}</tr>)}</tbody></table></div>}</section></>;
}
function OrderStart({salesId,initialItems=[],setGlobalCart,onDone,notice}){
 const [customer,setCustomer]=useState("");const [ownerName,setOwnerName]=useState("");const [phone,setPhone]=useState("");const [address,setAddress]=useState("");const [district,setDistrict]=useState("");const [village,setVillage]=useState("");const [note,setNote]=useState("");
 const [items,setItems]=useState(initialItems);const [customers,setCustomers]=useState([]);const [selectedCustomer,setSelectedCustomer]=useState("");const [catalog,setCatalog]=useState([]);const [categories,setCategories]=useState([]);const [loading,setLoading]=useState(true);const [saving,setSaving]=useState(false);const [productSearch,setProductSearch]=useState("");const [productCategory,setProductCategory]=useState("all");
 useEffect(()=>{(async()=>{const [p,c,cu]=await Promise.all([supabase.from("sales_catalog").select("*").limit(500),supabase.from("categories").select("*").order("name"),supabase.from("customers").select("*").eq("created_by",salesId).order("name")]);if(p.error)notice("Katalog: "+p.error.message);if(c.error)notice("Kategori: "+c.error.message);setCatalog((p.data||[]).filter(x=>x.is_active!==false));setCategories(c.data||[]);setCustomers(cu.data||[]);setLoading(false);})();},[]);
 function add(product){setItems(old=>{const existing=old.find(x=>x.id===product.id);return existing?old.map(x=>x.id===product.id?{...x,qty:x.qty+1}:x):[...old,{...product,qty:1,unit:"pcs"}];});}
 const lineTotal=x=>Number(x.unit==="carton"?x.selling_price_carton:x.selling_price_pcs||0)*x.qty;
 const total=items.reduce((sum,x)=>sum+lineTotal(x),0);
 const visibleCatalog=catalog.filter(p=>{const text=[p.name,p.product_name,p.sku,p.description].filter(Boolean).join(" ").toLowerCase();return text.includes(productSearch.toLowerCase())&&(productCategory==="all"||p.category_id===productCategory);});
 async function submit(){
  if(!customer.trim()){notice("Nama pelanggan/toko wajib diisi.");return;}
  if(!items.length){notice("Pilih setidaknya satu produk.");return;}
  if(items.some(x=>x.unit==="carton"&&Number(x.selling_price_carton||0)<=0)){notice("Harga karton belum diatur untuk salah satu produk. Pilih satuan pcs atau minta Admin melengkapi harga karton.");return;}
  setSaving(true);
  try{
   const payload=items.map(x=>({product_id:x.id,unit:x.unit,quantity:x.qty}));
   const chosen=customers.find(c=>c.id===selectedCustomer);
   const {data,error}=await supabase.rpc("create_sales_order",{p_customer_name:customer.trim(),p_customer_phone:phone.trim()||null,p_customer_address:address.trim()||null,p_note:note.trim()||null,p_items:payload,p_customer_id:selectedCustomer||null,p_customer_owner_name:ownerName.trim()||null,p_customer_district:district.trim()||null,p_customer_village:village.trim()||null});
   if(error)throw error;
   notice("Pesanan berhasil dibuat dan langsung tercatat. Nomor pesanan: "+(data?.order_number||data||"berhasil"));
   setCustomer("");setOwnerName("");setPhone("");setAddress("");setDistrict("");setVillage("");setNote("");setItems([]);setGlobalCart?.([]);if(onDone)onDone();
  }catch(e){notice("Gagal membuat pesanan: "+safeErr(e)+". Pastikan SQL fungsi transaksi sudah dijalankan dan policy/RPC mengizinkan akun ini.");}
  finally{setSaving(false);}
 }
 return <><div className="page-title"><div><h1>Pesanan</h1><p>Isi data pelanggan, cari produk, lalu tambahkan ke keranjang.</p></div></div><div className="order-layout"><section className="panel"><h3>Informasi Pelanggan</h3><label>Pilih pelanggan tersimpan</label><select value={selectedCustomer} onChange={e=>{const id=e.target.value;setSelectedCustomer(id);const c=customers.find(x=>x.id===id);if(c){setCustomer(c.name||"");setOwnerName(c.owner_name||"");setPhone(c.phone||"");setAddress(c.address||"");setDistrict(c.district||"");setVillage(c.village||"");}else{setCustomer("");setOwnerName("");setPhone("");setAddress("");setDistrict("");setVillage("");}}}><option value="">＋ Pelanggan baru / isi manual</option>{customers.map(c=><option key={c.id} value={c.id}>{c.name}{c.phone?` — ${c.phone}`:""}</option>)}</select><label>Nama toko / pelanggan *</label><input value={customer} onChange={e=>setCustomer(e.target.value)} placeholder="Contoh: Warung Ibu Kokom"/><label>Nama Pemilik / Penanggung Jawab</label><input value={ownerName} onChange={e=>setOwnerName(e.target.value)} placeholder="Nama pemilik toko"/><label>Nomor WhatsApp</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="08xxxxxxxxxx"/><label>Alamat pengiriman</label><textarea value={address} onChange={e=>setAddress(e.target.value)} placeholder="Alamat lengkap"/><label>Kecamatan</label><input value={district} onChange={e=>setDistrict(e.target.value)} placeholder="Kecamatan"/><label>Desa/Kelurahan</label><input value={village} onChange={e=>setVillage(e.target.value)} placeholder="Desa/Kelurahan"/><label>Catatan pesanan</label><textarea value={note} onChange={e=>setNote(e.target.value)} placeholder="Catatan tambahan (opsional)"/><hr/><h3>Katalog produk</h3>
 <div className="order-product-filters"><input value={productSearch} onChange={e=>setProductSearch(e.target.value)} placeholder="Cari nama produk atau SKU…"/><select value={productCategory} onChange={e=>setProductCategory(e.target.value)}><option value="all">Semua kategori</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
 {loading?<p className="empty">Memuat katalog…</p>:visibleCatalog.length===0?<p className="empty">Produk tidak ditemukan. Coba kata kunci lain.</p>:<div className="catalog-grid">{visibleCatalog.map((p,i)=><article className="catalog-card" key={p.id||i}><div className="catalog-image">{p.photo_url?<img src={p.photo_url} alt={p.name||"Produk"}/>:<div className="catalog-no-image">▣<small>Foto belum tersedia</small></div>}</div><div className="catalog-card-body"><b>{p.name||p.product_name}</b><small>SKU: {p.sku||"—"}</small><strong>{fmt(p.selling_price_pcs)}</strong><button type="button" onClick={()=>add(p)}>＋ Tambahkan</button></div></article>)}</div>}</section>
 <section className="panel cart-panel"><h3>🛒 Keranjang ({items.reduce((n,x)=>n+x.qty,0)})</h3>{items.length===0?<p className="empty">Belum ada produk dipilih.</p>:items.map((x,i)=><div className="cart-item" key={x.id||i}><div><b>{x.name||x.product_name}</b><small>{fmt(x.unit==="carton"?x.selling_price_carton:x.selling_price_pcs)} × {x.qty}</small><select aria-label="Satuan produk" value={x.unit} onChange={e=>setItems(it=>it.map(y=>y.id===x.id?{...y,unit:e.target.value}:y))}><option value="pcs">Pcs</option><option value="carton" disabled={Number(x.selling_price_carton||0)<=0}>Karton</option></select></div><div className="qty"><button type="button" onClick={()=>setItems(it=>it.map(y=>y.id===x.id?{...y,qty:Math.max(1,y.qty-1)}:y))}>−</button><span>{x.qty}</span><button type="button" onClick={()=>setItems(it=>it.map(y=>y.id===x.id?{...y,qty:y.qty+1}:y))}>＋</button><button type="button" onClick={()=>setItems(it=>it.filter(y=>y.id!==x.id))}>×</button></div></div>)}<div className="cart-total"><span>Total sementara</span><strong>{fmt(total)}</strong></div><button className="login-button" disabled={saving||!items.length} onClick={submit}>{saving?"Menyimpan pesanan…":"Buat Pesanan Sekarang"}</button><p className="hint">Pesanan langsung tercatat saat dibuat. Admin dapat langsung melihat dan menyiapkan pesanan. Stok langsung berkurang saat checkout; jika pesanan dibatalkan, stok dikembalikan.</p></section></div></>;
}




function ProfitManager({notice}){
 const [rows,setRows]=useState([]),[from,setFrom]=useState(""),[to,setTo]=useState(""),[sales,setSales]=useState("all"),[salesList,setSalesList]=useState([]),[product,setProduct]=useState("all"),[todayOnly,setTodayOnly]=useState(false),[shiftDiff,setShiftDiff]=useState(0);
 async function load(){
  let q=supabase.from("order_items").select("id,product_id,product_name,quantity,qty_pcs,unit,unit_price,subtotal,orders!inner(id,order_number,status,created_at,sales_id,sales:profiles!orders_sales_id_fkey(full_name)),order_item_costs(unit_cost_pcs,total_cogs)").eq("orders.status","completed").limit(5000);
  if(todayOnly){const d=new Date();const key=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;q=q.gte("orders.created_at",key+"T00:00:00").lte("orders.created_at",key+"T23:59:59");}
  else {if(from)q=q.gte("orders.created_at",from+"T00:00:00");if(to)q=q.lte("orders.created_at",to+"T23:59:59");}
  if(sales!=="all")q=q.eq("orders.sales_id",sales);
  const {data,error}=await q;
  if(error){notice("Gagal memuat profit: "+error.message);return;}
  const items=data||[];
  // Snapshot HPP diprioritaskan. Untuk pesanan selesai lama yang belum memiliki
  // snapshot, gunakan Harga Beli per Pcs pada master produk sebagai fallback.
  const productIds=[...new Set(items.map(r=>r.product_id).filter(Boolean))];
  let costByProduct={};
  if(productIds.length){
   const {data:productRows,error:productError}=await supabase.from("products").select("id,purchase_price_pcs").in("id",productIds);
   if(productError)notice("Data harga beli produk tidak dapat dimuat: "+productError.message);
   else costByProduct=Object.fromEntries((productRows||[]).map(p=>[p.id,Number(p.purchase_price_pcs||0)]));
  }
  setRows(items.map(r=>({...r,_fallback_unit_cost_pcs:costByProduct[r.product_id]??0})));
  let cq=supabase.from("sales_shift_closings").select("expected_amount,available_amount,work_date,sales_id").limit(3000);
  if(todayOnly){const d=new Date().toLocaleDateString("en-CA");cq=cq.eq("work_date",d);}else{if(from)cq=cq.gte("work_date",from);if(to)cq=cq.lte("work_date",to);}
  if(sales!=="all")cq=cq.eq("sales_id",sales);
  const {data:closingRows}=await cq;setShiftDiff((closingRows||[]).reduce((n,x)=>n+Number(x.available_amount||0)-Number(x.expected_amount||0),0));
 }
 useEffect(()=>{supabase.from("profiles").select("id,full_name").eq("role","sales").then(({data})=>setSalesList(data||[]));load();},[]);
 const products=[...new Map(rows.map(r=>[r.product_id,{id:r.product_id,name:r.product_name}])).values()];
 const visible=rows.filter(r=>product==="all"||r.product_id===product);
 const getQty=r=>Number(r.qty_pcs||0);
 const getUnitCost=r=>Number(r.order_item_costs?.[0]?.unit_cost_pcs??r._fallback_unit_cost_pcs??0);
 const getCost=r=>Number(r.order_item_costs?.[0]?.total_cogs??(getUnitCost(r)*getQty(r)));
 const getGross=r=>Number(r.subtotal??(Number(r.unit_price||0)*Number(r.quantity||0)));
 const pcs=visible.reduce((n,r)=>n+getQty(r),0);
 const gross=visible.reduce((n,r)=>n+getGross(r),0);
 const cogs=visible.reduce((n,r)=>n+getCost(r),0);
 const net=visible.reduce((n,r)=>n+(getGross(r)-getCost(r)),0);
 return <><div className="page-title"><div><h1>Profit Penjualan</h1><p>Perhitungan hanya mencakup barang dari pesanan berstatus Pesanan Selesai.</p></div><button className="outline-button" onClick={load}>↻ Terapkan Filter</button></div><div className="toolbar"><label className="today-filter"><input type="checkbox" checked={todayOnly} onChange={e=>setTodayOnly(e.target.checked)}/> Hari ini</label><label>Dari <input type="date" disabled={todayOnly} value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Sampai <input type="date" disabled={todayOnly} value={to} onChange={e=>setTo(e.target.value)}/></label><select value={sales} onChange={e=>setSales(e.target.value)}><option value="all">Semua Sales</option>{salesList.map(x=><option key={x.id} value={x.id}>{x.full_name}</option>)}</select><select value={product} onChange={e=>setProduct(e.target.value)}><option value="all">Semua Produk</option>{products.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></div><div className="stat-grid profit-stat-grid"><div className="stat-card"><span className="stat-label">Total Penjualan (Pcs)</span><strong>{new Intl.NumberFormat("id-ID").format(pcs)} pcs</strong></div><div className="stat-card"><span className="stat-label">Total Harga Beli / HPP</span><strong>{fmt(cogs)}</strong></div><div className="stat-card"><span className="stat-label">Laba Kotor / Total Penjualan</span><strong>{fmt(gross)}</strong></div><div className="stat-card"><span className="stat-label">Laba Bersih</span><strong>{fmt(net)}</strong></div><div className="stat-card"><span className="stat-label">Selisih Penjualan - HPP</span><strong>{fmt(shiftDiff)}</strong><small>Selisih uang fisik saat close shift</small></div></div><section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>No. Pesanan</th><th>Sales</th><th>Produk</th><th>Jumlah (Pcs)</th><th>Harga Jual/Pcs</th><th>Harga Beli/Pcs</th><th>Laba Kotor</th><th>HPP</th><th>Laba Bersih</th></tr></thead><tbody>{visible.map(r=>{const qty=getQty(r),grossLine=getGross(r),unitCost=getUnitCost(r),cost=getCost(r),unitSelling=qty?grossLine/qty:Number(r.unit_price||0);return <tr key={r.id}><td>{dateFmt(r.orders?.created_at)}</td><td>{r.orders?.order_number}</td><td>{r.orders?.sales?.full_name||"—"}</td><td>{r.product_name}</td><td>{qty}</td><td>{fmt(unitSelling)}</td><td>{fmt(unitCost)}</td><td>{fmt(grossLine)}</td><td>{fmt(cost)}</td><td>{fmt(grossLine-cost)}</td></tr>})}</tbody></table></div>{visible.length===0&&<p className="empty">Belum ada penjualan selesai pada filter ini.</p>}</section></>;
}

function StockManager({notice}){
 const [rows,setRows]=useState([]),[amounts,setAmounts]=useState({});
 async function load(){const {data,error}=await supabase.from("products").select("id,name,sku,stock_pcs,min_stock,carton_qty,is_active").eq("is_active",true).order("name");if(error)notice("Gagal memuat stok: "+error.message);setRows(data||[]);}
 useEffect(()=>{load();},[]);
 async function add(row){const qty=Math.floor(Number(amounts[row.id]||0));if(qty<=0){notice("Masukkan jumlah pcs yang valid.");return;}const {error}=await supabase.from("products").update({stock_pcs:Number(row.stock_pcs||0)+qty,updated_at:new Date().toISOString()}).eq("id",row.id);if(error){notice("Gagal menambah stok: "+error.message);return;}await supabase.from("stock_movements").insert({product_id:row.id,movement_type:"in",qty_pcs:qty,note:"Penambahan stok oleh Admin"});notice("Stok berhasil ditambahkan.");load();}
 const low=rows.filter(r=>Number(r.stock_pcs||0)<=Number(r.min_stock||0));return <><div className="page-title"><div><h1>Manajemen Stok</h1><p>Produk habis atau mencapai batas minimum stok. Tambahkan stok saat barang tersedia kembali.</p></div><button className="outline-button" onClick={load}>↻ Perbarui</button></div><section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>No.</th><th>Produk</th><th>SKU</th><th>Stok Saat Ini (Pcs)</th><th>Minimum</th><th>Tambah Stok (Pcs)</th><th>Aksi</th></tr></thead><tbody>{low.map((r,i)=><tr key={r.id}><td>{i+1}</td><td>{r.name}</td><td>{r.sku||"—"}</td><td>{r.stock_pcs}</td><td>{r.min_stock}</td><td><input type="number" min="1" value={amounts[r.id]||""} onChange={e=>setAmounts({...amounts,[r.id]:e.target.value})} placeholder="Jumlah pcs"/></td><td><button className="small-action" onClick={()=>add(r)}>Tambah Stok</button></td></tr>)}</tbody></table></div>{low.length===0&&<p className="empty">Tidak ada produk yang stoknya habis atau rendah.</p>}</section></>;
}

function ProfilePage({profile,session,onSaved,notice}){
 const [form,setForm]=useState({full_name:profile.full_name||"",username:profile.username||"",email:profile.email||session.email||"",phone:profile.phone||""});const [saving,setSaving]=useState(false);
 async function save(e){e.preventDefault();setSaving(true);const {error}=await supabase.from("profiles").update({full_name:form.full_name,username:form.username,email:form.email,phone:form.phone,updated_at:new Date().toISOString()}).eq("id",session.id);setSaving(false);if(error){notice("Gagal memperbarui profil: "+error.message);return;}notice("Profil berhasil diperbarui. Email autentikasi login mungkin perlu disinkronkan melalui Supabase Auth.");onSaved(session);}
 return <><div className="page-title"><div><h1>Profil {profile.full_name}</h1><p>Informasi akun pengguna yang sedang masuk.</p></div></div><section className="panel" style={{maxWidth:700,padding:24}}><form onSubmit={save} className="product-form-grid"><label>Nama Lengkap<input required value={form.full_name} onChange={e=>setForm({...form,full_name:e.target.value})}/></label><label>Username<input required value={form.username} onChange={e=>setForm({...form,username:e.target.value})}/></label><label>Email Profil<input type="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})}/><small>Perubahan email di profil tidak otomatis mengubah email login Supabase Auth.</small></label><label>Nomor Telepon<input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/></label><div className="form-span"><button className="primary-button" disabled={saving}>{saving?"Menyimpan…":"Simpan Profil"}</button></div></form></section></>;
}

function CustomerManager({userId,isAdmin,notice}){
 const [rows,setRows]=useState([]),[form,setForm]=useState({name:"",owner_name:"",phone:"",address:"",district:"",village:""}),[editing,setEditing]=useState(null),[show,setShow]=useState(false),[search,setSearch]=useState("");
 async function load(){let q=supabase.from("customers").select("*").order("created_at",{ascending:false});if(!isAdmin)q=q.eq("created_by",userId);const {data,error}=await q;if(error){notice("Gagal memuat pelanggan: "+error.message);setRows([]);return;}const ids=[...new Set((data||[]).map(x=>x.created_by).filter(Boolean))];const pr=ids.length?await supabase.from("profiles").select("id,full_name").in("id",ids):{data:[]};const names=new Map((pr.data||[]).map(x=>[x.id,x.full_name]));setRows((data||[]).map(x=>({...x,created_by_name:names.get(x.created_by)||"—"})));}
 useEffect(()=>{load();},[]);
 function open(row){setEditing(row||null);setForm(row?{name:row.name||"",owner_name:row.owner_name||"",phone:row.phone||"",address:row.address||"",district:row.district||"",village:row.village||""}:{name:"",owner_name:"",phone:"",address:"",district:"",village:""});setShow(true);}
 async function save(e){e.preventDefault();const payload={...form,updated_at:new Date().toISOString()};const result=editing?await supabase.from("customers").update(payload).eq("id",editing.id):await supabase.from("customers").insert({...payload,created_by:userId});if(result.error){notice("Gagal menyimpan pelanggan: "+result.error.message);return;}setShow(false);notice("Data pelanggan berhasil disimpan.");load();}
 async function remove(row){if(!confirm(`Hapus pelanggan ${row.name}?`))return;const {error}=await supabase.from("customers").delete().eq("id",row.id);if(error){notice("Gagal menghapus pelanggan: "+error.message);return;}notice("Pelanggan dihapus.");load();}
 const visible=rows.filter(r=>JSON.stringify(r).toLowerCase().includes(search.toLowerCase()));
 return <><div className="page-title"><div><h1>Data Pelanggan</h1><p>Data pelanggan tersimpan dan dapat digunakan kembali saat membuat pesanan.</p></div><button className="primary-button" onClick={()=>open()}>＋ Tambah Pelanggan</button></div><div className="toolbar"><input placeholder="Cari nama toko, pemilik, atau telepon…" value={search} onChange={e=>setSearch(e.target.value)}/><span>{visible.length} pelanggan</span></div><section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>No.</th><th>Nama Toko/Pelanggan</th><th>Nama Pemilik</th><th>Telepon</th><th>Alamat</th><th>Kecamatan</th><th>Desa/Kelurahan</th><th>Diinput Oleh</th><th>Aksi</th></tr></thead><tbody>{visible.map((r,i)=><tr key={r.id}><td>{i+1}</td><td>{r.name}</td><td>{r.owner_name||"—"}</td><td>{r.phone||"—"}</td><td>{r.address||"—"}</td><td>{r.district||"—"}</td><td>{r.village||"—"}</td><td>{r.created_by_name||"—"}</td><td><div className="product-actions"><button className="small-action" onClick={()=>open(r)}>Edit</button><button className="small-action muted-action" onClick={()=>remove(r)}>Hapus</button></div></td></tr>)}</tbody></table></div></section>{show&&<div className="modal-backdrop"><section className="product-modal"><div className="modal-heading"><h2>{editing?"Edit Pelanggan":"Tambah Pelanggan"}</h2><button className="modal-close" onClick={()=>setShow(false)}>×</button></div><form onSubmit={save}><div className="product-form-grid">{[["name","Nama Toko/Pelanggan *"],["owner_name","Nama Pemilik"],["phone","Nomor Telepon"],["address","Alamat"],["district","Kecamatan"],["village","Desa/Kelurahan"]].map(([k,l])=><label key={k}>{l}<input required={k==="name"} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}</div><div className="modal-actions"><button type="button" className="outline-button" onClick={()=>setShow(false)}>Batal</button><button className="primary-button">Simpan</button></div></form></section></div>}</>;
}


async function downloadReceiptPNG(order,brand="richgirl"){
 const items=order.order_items||[];
 const total=Number(order.total_amount||items.reduce((s,x)=>s+Number(x.subtotal||0),0));
 const payment=(order.payments||[]).slice().sort((a,b)=>new Date(b.paid_at)-new Date(a.paid_at))[0]||{};
 const received=Number(payment.received_amount??total),change=Number(payment.change_amount??Math.max(0,received-total));
 const money=v=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:0}).format(Number(v||0));
 const when=payment.paid_at||order.updated_at||order.created_at;
 const width=756,pad=45,canvas=document.createElement("canvas");
 canvas.width=width;canvas.height=1500+items.length*105;
 const c=canvas.getContext("2d");c.fillStyle="#fff";c.fillRect(0,0,width,canvas.height);
 c.fillStyle="#111";c.textBaseline="top";
 const center=(txt,y,font="30px monospace")=>{c.font=font;c.textAlign="center";c.fillText(txt,width/2,y);};
 const left=(txt,y,font="29px monospace")=>{c.font=font;c.textAlign="left";c.fillText(txt,pad,y);};
 const right=(txt,y,font="29px monospace")=>{c.font=font;c.textAlign="right";c.fillText(txt,width-pad,y);};
 const divider=y=>{c.save();c.setLineDash([11,8]);c.strokeStyle="#111";c.lineWidth=2;c.beginPath();c.moveTo(pad,y);c.lineTo(width-pad,y);c.stroke();c.restore();};
 let y=28;
 if(brand==="kopdes"){
  const logo=new Image();logo.src="/kopdes-logo.webp";
  try{await new Promise((res,rej)=>{logo.onload=res;logo.onerror=rej;});c.save();c.filter="grayscale(1) contrast(2)";c.drawImage(logo,245,y,266,202);c.restore();y+=211;}
  catch{center("KOPDES KEL MERAH PUTIH",y,"bold 38px Arial");y+=75;}
 }else{
  center("R",y,"bold 142px Arial");y+=138;
  center("R SALES & INVENTORY",y,"bold 38px Arial");y+=48;
 }
 center("KDKMP MEKARMULYA",y,"bold 39px Arial");y+=48;
 center("kdkmp_mekarmulya_lemahsugih",y,"bold 29px monospace");y+=75;
 center("Majalengka, Jawa Barat",y,"29px monospace");y+=48;
 center("Jam Operasional : 07.00 - 19.00",y,"29px monospace");y+=55;
 divider(y);y+=28;
 const meta=(label,value)=>{c.font="29px monospace";c.textAlign="left";c.fillText(label,pad,y);c.fillText(":",pad+172,y);c.fillText(String(value??"—"),pad+200,y);y+=46;};
 meta("WAKTU",new Date(when).toLocaleString("id-ID",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}).toUpperCase());
 meta("INVOICE",order.order_number);
 meta("KASIR",order.sales?.full_name||"—");
 divider(y);y+=30;
 items.forEach(it=>{
  left(String(it.product_name||"Produk").toUpperCase(),y,"bold 29px monospace");y+=45;
  left(`${it.quantity} ${it.unit||"pcs"}  x`,y,"28px monospace");
  c.font="28px monospace";c.textAlign="center";c.fillText("@"+money(it.unit_price),width*0.47,y);
  right(money(it.subtotal),y,"28px monospace");y+=42;
 });
 divider(y);y+=30;
 const line=(label,value,bold=false)=>{left(label,y,bold?"bold 29px monospace":"28px monospace");right(value,y,bold?"bold 29px monospace":"28px monospace");y+=47;};
 const totalQty=items.reduce((n,it)=>n+Number(it.quantity||0),0);
 line("JUMLAH BARANG",String(totalQty));
 line("GRAND TOTAL",money(total),true);
 line("VOUCHER DISKON","(0)",true);
 line("TOTAL PEMBAYARAN",money(total),true);
 y+=15;divider(y);y+=30;
 line("UANG TUNAI",money(received));
 line("KEMBALIAN",money(change));
 left("DPP",y,"28px monospace");c.font="28px monospace";c.textAlign="center";c.fillText(money(total),width*0.47,y);c.textAlign="right";c.fillText("|  PPN",width*0.72,y);right("0",y,"28px monospace");y+=47;
 divider(y);y+=35;center("Terima Kasih, Selamat Belanja Kembali",y,"29px monospace");
 const finalCanvas=document.createElement("canvas");finalCanvas.width=width;finalCanvas.height=y+55;
 finalCanvas.getContext("2d").drawImage(canvas,0,0);
 const link=document.createElement("a");link.download=`Struk-${brand}-${order.order_number||"pesanan"}.png`;link.href=finalCanvas.toDataURL("image/png");link.click();
}

function OrderManager({isAdmin,salesId,notice}){
 const [rows,setRows]=useState([]),[filter,setFilter]=useState("pre_order"),[search,setSearch]=useState(""),[date,setDate]=useState("");
 const [selected,setSelected]=useState(null),[showAllCompleted,setShowAllCompleted]=useState(false),[products,setProducts]=useState([]),[addProduct,setAddProduct]=useState(""),[addQty,setAddQty]=useState(1),[saving,setSaving]=useState(false),[editingItem,setEditingItem]=useState(null),[editQty,setEditQty]=useState(""),[receivedAmount,setReceivedAmount]=useState("");
 async function load(){let q=supabase.from("orders").select("*,sales:profiles!orders_sales_id_fkey(full_name),order_items(*),order_status_history(*),payments(*)").order("created_at",{ascending:false}).limit(1000);if(!isAdmin)q=q.eq("sales_id",salesId);const {data,error}=await q;if(error){notice("Gagal memuat pesanan: "+error.message);return;}setRows(data||[]);if(selected){const fresh=(data||[]).find(x=>x.id===selected.id);if(fresh)setSelected(fresh);}}
 useEffect(()=>{load();supabase.from("products").select("id,name,sku,stock_pcs,selling_price_pcs,selling_price_carton,carton_qty,purchase_price_pcs,is_active").eq("is_active",true).order("name").then(({data})=>setProducts(data||[]));},[]);
 const editable=(o)=>["pre_order","pending","processing"].includes(String(o.status).toLowerCase());
 const itemsEditable=(o)=>editable(o);
 async function logActivity(action,order,details={}){const {error}=await supabase.rpc("richgirl_log_activity",{p_action:action,p_entity_type:"order",p_entity_id:order.id,p_details:{order_number:order.order_number,customer_name:order.customer_name,...details}});if(error)console.warn("Activity log:",error.message);}
 async function updateOrder(row,patch){if(row.status==="cancelled"&&!isAdmin){notice("Pesanan yang sudah dibatalkan tidak dapat diubah oleh Sales.");return;}const {error}=await supabase.from("orders").update({...patch,updated_at:new Date().toISOString()}).eq("id",row.id);if(error){notice("Gagal memperbarui pesanan: "+error.message);return;}await logActivity("update_order",row,{changed_fields:Object.keys(patch),...(patch.note!==undefined?{note:patch.note}: {})});notice("Pesanan diperbarui.");await load();}
 async function savePayment(row){
  const total=Number(row.total_amount||0),received=Number(receivedAmount);
  if(!receivedAmount.trim()||!Number.isFinite(received)||received<total){notice(`Uang yang diterima wajib minimal ${fmt(total)}.`);return;}
  const alreadySaved=(row.payments||[]).some(p=>Number(p.amount||0)>=total);
  if(alreadySaved){notice("Pembayaran untuk pesanan ini sudah tersimpan.");return;}
  setSaving(true);
  const {data:{user},error:userError}=await supabase.auth.getUser();
  if(userError||!user){setSaving(false);notice("Sesi login tidak ditemukan. Silakan login ulang.");return;}
  const paymentRecord={order_id:row.id,amount:total,method:"cash",received_amount:received,change_amount:received-total,created_by:user.id,note:"Pembayaran POS"};
  const {error}=await supabase.from("payments").insert(paymentRecord);
  if(error){setSaving(false);notice("Pembayaran gagal disimpan: "+error.message);return;}
  const update=await supabase.from("orders").update({payment_status:"paid",payment_method:"cash",updated_at:new Date().toISOString()}).eq("id",row.id);
  if(update.error){setSaving(false);notice("Pembayaran tersimpan, tetapi status pesanan gagal diperbarui: "+update.error.message);await load();return;}
  setSaving(false);setReceivedAmount("");notice("Pembayaran berhasil disimpan ke database.");await load();
 }
 async function changeStatus(row,next){
  if(next===row.status)return;
  let cancelNote=null;
  if(next==="cancelled"){
   if(!isAdmin&&row.status==="completed"){notice("Sales tidak dapat membatalkan pesanan yang sudah selesai. Hubungi Admin.");return;}
   cancelNote=window.prompt("Wajib isi alasan pembatalan pesanan:");if(cancelNote===null)return;if(!cancelNote.trim()){notice("Catatan pembatalan wajib diisi.");return;}
  }
  if(next==="completed"){
   const saved=(row.payments||[]).some(p=>Number(p.amount||0)>=Number(row.total_amount||0)&&Number(p.received_amount||0)>=Number(row.total_amount||0));
   if(!saved){notice("Simpan pembayaran terlebih dahulu. Pesanan belum dapat diselesaikan.");return;}
  }
  setSaving(true);
  const {error}=await supabase.rpc("richgirl_update_order_status",{p_order_id:row.id,p_new_status:next,p_note:cancelNote});
  if(error){setSaving(false);notice("Gagal mengubah status: "+error.message);return;}
  setSaving(false);setReceivedAmount("");notice("Status pesanan diubah menjadi "+statusLabel(next)+".");await load();
 }
 async function saveQuantity(order,item){if(!itemsEditable(order))return;const qty=Math.floor(Number(editQty));if(!Number.isInteger(qty)||qty<=0){notice("Jumlah harus bilangan bulat lebih dari nol.");return;}const factor=Number(item.quantity)>0?Number(item.qty_pcs)/Number(item.quantity):1;const {error}=await supabase.from("order_items").update({quantity:qty,qty_pcs:qty*factor,subtotal:qty*Number(item.unit_price)}).eq("id",item.id);if(error){notice("Gagal mengubah jumlah/stok: "+error.message);return;}setEditingItem(null);await recalc(order,{action:"update_order_item",details:{product_name:item.product_name,quantity:qty,unit:item.unit}});}
 async function deleteItem(order,item){if(!itemsEditable(order)){notice("Isi barang hanya dapat dihapus saat Pre-order atau Dalam Proses.");return;}if(!window.confirm(`Hapus ${item.product_name} dari pesanan? Stok akan disesuaikan otomatis.`))return;const {error}=await supabase.from("order_items").delete().eq("id",item.id);if(error){notice("Gagal menghapus barang: "+error.message);return;}await recalc(order,{action:"delete_order_item",details:{product_name:item.product_name}});}
 async function recalc(order,activity){const {data,error}=await supabase.from("order_items").select("subtotal").eq("order_id",order.id);if(error){notice(error.message);return;}const total=(data||[]).reduce((n,x)=>n+Number(x.subtotal||0),0);const upd=await supabase.from("orders").update({total_amount:total,updated_at:new Date().toISOString()}).eq("id",order.id);if(upd.error){notice("Barang berubah, tetapi total pesanan gagal diperbarui: "+upd.error.message);return;}await logActivity(activity.action,order,activity.details);notice("Rincian barang dan stok diperbarui.");await load();}
 async function addItem(order){if(!itemsEditable(order)){notice("Barang hanya dapat ditambahkan saat Pre-order atau Dalam Proses.");return;}if(!addProduct){notice("Pilih produk terlebih dahulu.");return;}const {error}=await supabase.rpc("richgirl_add_order_item",{p_order_id:order.id,p_product_id:addProduct,p_quantity:Math.max(1,Math.floor(Number(addQty)||1)),p_unit:"pcs"});if(error){notice("Gagal menambahkan barang: "+error.message);return;}setAddProduct("");setAddQty(1);notice("Barang ditambahkan dan stok disesuaikan.");await load();}
 async function removeOrder(row){if(!isAdmin){notice("Hanya Admin yang dapat menghapus pesanan.");return;}if(row.status!=="cancelled"){notice("Pesanan hanya dapat dihapus setelah berstatus Dibatalkan.");return;}if(!window.confirm(`Hapus pesanan ${row.order_number}? Tindakan ini tidak dapat dibatalkan.`))return;const {error}=await supabase.rpc("richgirl_admin_delete_order",{p_order_id:row.id});if(error){notice("Gagal menghapus pesanan: "+error.message);return;}notice("Pesanan dihapus oleh Admin.");setSelected(null);await load();}
 const groups=[{key:"pre_order",label:"Pre-order"},{key:"processing",label:"Dalam Proses"},{key:"completed",label:"Pesanan Selesai"},{key:"cancelled",label:"Dibatalkan"}];
 const visible=rows.filter(r=>(filter==="all"||r.status===filter||(filter==="pre_order"&&r.status==="pending"))&&JSON.stringify(r).toLowerCase().includes(search.toLowerCase())&&(!date||String(r.created_at).slice(0,10)===date));
 return <><div className="page-title"><div><h1>{isAdmin?"Semua Pesanan":"Pesanan Saya"}</h1><p>Kelola pesanan, lihat seluruh barang, dan pantau perubahan stok.</p></div><button className="outline-button" onClick={load}>↻ Perbarui</button></div><div className="order-filter-panel"><div className="order-filter-fields"><label className="order-search-field">Cari pesanan<input placeholder="Nomor pesanan, pelanggan, atau sales…" value={search} onChange={e=>setSearch(e.target.value)}/></label><label>Tanggal pesanan<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><span className="order-result-count">{visible.length} pesanan ditemukan</span></div><div className="order-status-tabs">{groups.map(g=><button key={g.key} className={filter===g.key?"active":""} onClick={()=>setFilter(g.key)}>{g.label} <span>{rows.filter(r=>r.status===g.key||(g.key==="pre_order"&&r.status==="pending")).length}</span></button>)}</div></div>{groups.filter(g=>g.key===filter).map(g=>{const allInGroup=visible.filter(r=>r.status===g.key||(g.key==="pre_order"&&r.status==="pending"));const list=g.key==="completed"&&!showAllCompleted?allInGroup.slice(0,5):allInGroup;return <section className="panel order-group" key={g.key}><div className="panel-heading"><div><h3>{g.label}</h3><small>Daftar pesanan pada kategori ini</small></div><span className="count-pill">{list.length} pesanan</span></div>{list.length===0?<p className="empty">Tidak ada pesanan.</p>:<div className="order-card-list">{list.map((r,i)=><article className="order-summary-card" key={r.id}><div className="order-summary-main"><div><span className="order-index">#{i+1}</span><b>{r.order_number}</b><Status value={r.status}/></div><h4>{r.customer_name}</h4><p>{r.sales?.full_name?`Sales: ${r.sales.full_name} · `:""}{dateFmt(r.created_at)} · {(r.order_items||[]).length} jenis barang</p><div className="order-product-preview">{(r.order_items||[]).slice(0,3).map(x=><span key={x.id}>{x.product_name} × {x.quantity} {x.unit}</span>)}{r.order_items?.length>3&&<span>+{r.order_items.length-3} barang lainnya</span>}</div></div><div className="order-summary-side"><strong>{fmt(r.total_amount)}</strong>{r.status==="completed"&&!isAdmin&&<div className="receipt-actions"><button className="small-action" onClick={()=>downloadReceiptPNG(r,"richgirl")}>↓ Struk R Sales</button><button className="small-action" onClick={()=>downloadReceiptPNG(r,"kopdes")}>↓ Struk Kopdes</button></div>}<button className="primary-button" onClick={()=>{setReceivedAmount("");setSelected(r);}}>Lihat / Edit Detail</button>{r.status==="completed"&&isAdmin&&<div className="receipt-actions"><button className="small-action" onClick={()=>downloadReceiptPNG(r,"richgirl")}>↓ Struk R Sales</button><button className="small-action" onClick={()=>downloadReceiptPNG(r,"kopdes")}>↓ Struk Kopdes</button></div>}{isAdmin&&r.status==="cancelled"&&<button className="small-action muted-action" onClick={()=>removeOrder(r)}>Hapus Pesanan</button>}</div></article>)}</div>}{g.key==="completed"&&allInGroup.length>5&&<button className="outline-button show-more-orders" onClick={()=>setShowAllCompleted(v=>!v)}>{showAllCompleted?"Tampilkan lebih sedikit":"Lihat lainnya ("+(allInGroup.length-5)+")"}</button>}</section>})}
 {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><section className="product-modal order-detail-modal" onClick={e=>e.stopPropagation()}><div className="modal-heading"><div><h2>Detail Pesanan</h2><p>{selected.order_number}</p></div><button className="modal-close" onClick={()=>setSelected(null)}>×</button></div><div className="order-detail-meta"><div><small>Pelanggan</small><b>{selected.customer_name}</b></div><div><small>Sales</small><b>{selected.sales?.full_name||"—"}</b></div><div><small>Tanggal dibuat</small><b>{new Date(selected.created_at).toLocaleString("id-ID")}</b></div><div><small>Status</small><b>{statusLabel(selected.status)}</b></div><div><small>Telepon</small><b>{selected.customer_phone||"—"}</b></div><div><small>Alamat</small><b>{selected.customer_address||"—"}</b></div></div><div className="order-original-note"><b>Catatan pesanan</b><p>{selected.note||"Tidak ada catatan awal."}</p></div><div className="order-detail-section"><div className="panel-heading"><h3>Daftar Barang ({selected.order_items?.length||0})</h3><b>{fmt(selected.total_amount)}</b></div><div className="table-wrap"><table><thead><tr><th>No.</th><th>Nama Produk</th><th>Jumlah</th><th>Harga Satuan</th><th>Subtotal</th>{itemsEditable(selected)&&<th>Aksi</th>}</tr></thead><tbody>{(selected.order_items||[]).map((it,i)=><tr key={it.id}><td>{i+1}</td><td>{it.product_name}</td><td>{editingItem===it.id?<div className="inline-qty-edit"><input type="number" min="1" value={editQty} onChange={e=>setEditQty(e.target.value)}/><button className="small-action" onClick={()=>saveQuantity(selected,it)}>Simpan</button><button className="small-action muted-action" onClick={()=>setEditingItem(null)}>Batal</button></div>:<>{it.quantity} {it.unit} <small>({it.qty_pcs} pcs)</small></>}</td><td>{fmt(it.unit_price)}</td><td>{fmt(it.subtotal)}</td>{itemsEditable(selected)&&<td><button className="small-action" onClick={()=>{setEditingItem(it.id);setEditQty(String(it.quantity));}}>Ubah jumlah</button><button className="small-action muted-action" onClick={()=>deleteItem(selected,it)}>Hapus</button></td>}</tr>)}</tbody></table></div>{itemsEditable(selected)&&<div className="add-order-item"><b>Tambah barang ke pesanan</b><select value={addProduct} onChange={e=>setAddProduct(e.target.value)}><option value="">Pilih produk…</option>{products.map(p=><option key={p.id} value={p.id}>{p.name} · stok {p.stock_pcs} pcs</option>)}</select><input type="number" min="1" value={addQty} onChange={e=>setAddQty(e.target.value)}/><button className="primary-button" onClick={()=>addItem(selected)}>＋ Tambahkan</button></div>}{!itemsEditable(selected)&&<p className="hint">Isi barang terkunci karena pesanan sudah {statusLabel(selected.status).toLowerCase()}.</p>}</div><div className="order-detail-section"><h3>Riwayat Status</h3><div className="order-history-list">{[...(selected.order_status_history||[])].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)).map((h,i)=><div className="order-history-row" key={h.id||i}><span className="history-dot"/><div><b>{h.old_status?statusLabel(h.old_status)+" → ":"Pesanan dibuat: "}{statusLabel(h.new_status)}</b><small>{new Date(h.created_at).toLocaleString("id-ID")}</small>{h.note&&<p>{h.note}</p>}</div></div>)}</div></div><div className="order-detail-section"><h3>Catatan dan Status</h3><label>Catatan pesanan<input value={selected.note||""} disabled={selected.status==="cancelled"} onChange={e=>setSelected({...selected,note:e.target.value})}/></label><button className="outline-button" disabled={selected.status==="cancelled"} onClick={()=>updateOrder(selected,{note:selected.note||null})}>Simpan Catatan</button><label>Ubah status<select value={selected.status==="pending"?"pre_order":selected.status} disabled={selected.status==="cancelled"||saving} onChange={e=>changeStatus(selected,e.target.value)}><option value="pre_order" disabled={selected.status==="completed"}>Pre-order</option><option value="processing" disabled={selected.status==="completed"}>Dalam Proses</option><option value="completed">Pesanan Selesai</option><option value="cancelled" disabled={!isAdmin&&selected.status==="completed"}>Dibatalkan</option></select></label>{selected.status==="processing"&&(()=>{const savedPayment=(selected.payments||[]).slice().sort((a,b)=>new Date(b.paid_at)-new Date(a.paid_at))[0];const isSaved=!!savedPayment;return <div className="payment-capture"><label>Uang yang diberikan pelanggan (Rp)<input type="number" min={Number(selected.total_amount||0)} value={isSaved?String(savedPayment.received_amount||0):receivedAmount} disabled={isSaved||saving} onChange={e=>setReceivedAmount(e.target.value)} placeholder={`Minimal ${Number(selected.total_amount||0)}`}/></label><div className="payment-change"><span>Total belanja</span><b>{fmt(selected.total_amount)}</b><span>Kembalian otomatis</span><b>{fmt(isSaved?savedPayment.change_amount:Math.max(0,Number(receivedAmount||0)-Number(selected.total_amount||0)))}</b></div>{isSaved?<small>✓ Pembayaran sudah tersimpan di database pada {new Date(savedPayment.paid_at).toLocaleString("id-ID")}.</small>:<><small>Isi uang yang diterima, lalu klik Simpan Pembayaran. Pesanan hanya dapat diselesaikan setelah pembayaran tersimpan.</small><button className="primary-button" disabled={saving||!receivedAmount.trim()||Number(receivedAmount)<Number(selected.total_amount||0)} onClick={()=>savePayment(selected)}>{saving?"Menyimpan…":"Simpan Pembayaran"}</button></>}</div>})()}{selected.status==="completed"&&<div className="payment-capture"><b>Status pembayaran: {String(selected.payment_status||"paid").toUpperCase()}</b><small>Pembayaran sudah direkam saat pesanan diselesaikan.</small></div>}{selected.status==="completed"&&!isAdmin&&<p className="hint">Sales tidak dapat membatalkan pesanan yang sudah selesai. Hanya Admin yang dapat melakukannya.</p>}{selected.status==="cancelled"&&<p className="hint">Pesanan dibatalkan dan terkunci. Sales tidak dapat mengedit, menghapus, atau mengubah statusnya lagi.</p>}</div><div className="modal-actions"><button className="outline-button" onClick={()=>setSelected(null)}>Tutup</button>{isAdmin&&selected.status==="cancelled"&&<button className="small-action muted-action" onClick={()=>removeOrder(selected)}>Hapus Pesanan</button>}</div></section></div>}
 </>;
}

function SalesEarnings({salesId,profile,notice}){
 const [date,setDate]=useState(new Date().toLocaleDateString("en-CA"));const [payments,setPayments]=useState([]);const [history,setHistory]=useState([]);const [loading,setLoading]=useState(false);
 const today=new Date().toLocaleDateString("en-CA");
 async function load(){setLoading(true);const start=date+"T00:00:00",end=date+"T23:59:59";const [p,h]=await Promise.all([supabase.from("payments").select("id,order_id,amount,received_amount,change_amount,paid_at,method,orders!inner(sales_id,order_number,customer_name)").eq("orders.sales_id",salesId).neq("orders.status","cancelled").gte("paid_at",start).lte("paid_at",end).order("paid_at",{ascending:false}),supabase.from("sales_shift_closings").select("*").eq("sales_id",salesId).order("work_date",{ascending:false}).limit(90)]);if(p.error)notice("Gagal memuat penghasilan: "+p.error.message);else setPayments(p.data||[]);if(!h.error)setHistory(h.data||[]);setLoading(false);}
 useEffect(()=>{load();},[date]);const income=payments.reduce((n,p)=>n+Number(p.amount||0),0);const closed=history.find(h=>h.work_date===date);
 async function closeShift(){if(date!==today){notice("Close shift hanya dapat dilakukan untuk hari ini.");return;}if(closed){notice("Shift hari ini sudah ditutup.");return;}const raw=window.prompt(`Masukkan uang fisik di laci setelah tutup toko (Rp), tanpa koma. Omzet sistem: ${fmt(income)}`,"0");if(raw===null)return;const available=Math.max(0,Math.floor(Number(String(raw).replace(/[^0-9-]/g,""))||0));const difference=available-income;const shortage=Math.max(0,-difference);const {error}=await supabase.from("sales_shift_closings").insert({sales_id:salesId,work_date:today,expected_amount:income,shortage_amount:shortage,available_amount:available,confirmed_available:difference>=0,closed_at:new Date().toISOString()});if(error){notice("Gagal menutup shift: "+error.message+". Jalankan SQL migrasi shift terlebih dahulu.");return;}notice("Shift berhasil ditutup.");load();}
 return <><div className="page-title"><div><h1>Penghasilan Saya</h1><p>Rekap uang penjualan yang diterima dan riwayat tutup shift.</p></div><button className="outline-button" onClick={load}>↻ Perbarui</button></div><section className="panel earnings-filter"><label>Pilih tanggal penghasilan<input type="date" value={date} max={today} onChange={e=>setDate(e.target.value)}/></label><div className="earnings-total"><span>Total penghasilan {date===today?"hari ini":"tanggal terpilih"}</span><strong>{fmt(income)}</strong><small>{payments.length} transaksi pembayaran</small></div>{date===today&&<button className="primary-button" disabled={!!closed||loading} onClick={closeShift}>{closed?"Shift Sudah Ditutup":"Close Shift"}</button>}</section><section className="panel table-panel"><div className="panel-heading"><h3>Rincian Penghasilan</h3><span>{payments.length} transaksi</span></div>{loading?<p className="empty">Memuat…</p>:payments.length?<div className="table-wrap"><table><thead><tr><th>Waktu</th><th>No. Pesanan</th><th>Pelanggan</th><th>Uang diterima</th><th>Kembalian</th><th>Penghasilan</th></tr></thead><tbody>{payments.map(p=><tr key={p.id}><td>{new Date(p.paid_at).toLocaleTimeString("id-ID")}</td><td>{p.orders?.order_number||"—"}</td><td>{p.orders?.customer_name||"—"}</td><td>{fmt(p.received_amount)}</td><td>{fmt(p.change_amount)}</td><td><b>{fmt(p.amount)}</b></td></tr>)}</tbody></table></div>:<p className="empty">Belum ada pembayaran pada tanggal ini.</p>}</section><section className="panel table-panel"><div className="panel-heading"><h3>Riwayat Close Shift</h3></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Penghasilan</th><th>Kekurangan</th><th>Uang tersedia</th><th>Status</th></tr></thead><tbody>{history.map(h=><tr key={h.id}><td>{dateFmt(h.work_date)}</td><td>{fmt(h.expected_amount)}</td><td>{fmt(h.shortage_amount)}</td><td>{fmt(h.available_amount)}</td><td>{h.confirmed_available?"Dikonfirmasi tersedia":"Ada kekurangan"}</td></tr>)}</tbody></table></div></section></>;
}

function SalesAnalytics({notice}){
 const [orders,setOrders]=useState([]),[items,setItems]=useState([]);
 const [dateFrom,setDateFrom]=useState(new Date(new Date().getFullYear(),new Date().getMonth(),1).toLocaleDateString("en-CA"));
 const [dateTo,setDateTo]=useState(new Date().toLocaleDateString("en-CA"));
 const [loading,setLoading]=useState(false);
 async function load(from=dateFrom,to=dateTo){
  if(from&&to&&from>to){notice("Tanggal awal tidak boleh melewati tanggal akhir.");return;}
  setLoading(true);
  let oq=supabase.from("orders").select("id,total_amount,created_at,status").eq("status","completed").order("created_at",{ascending:true}).limit(5000);
  let iq=supabase.from("order_items").select("product_name,qty_pcs,subtotal,orders!inner(status,created_at)").eq("orders.status","completed").limit(10000);
  if(from){oq=oq.gte("created_at",from+"T00:00:00");iq=iq.gte("orders.created_at",from+"T00:00:00");}
  if(to){oq=oq.lte("created_at",to+"T23:59:59.999");iq=iq.lte("orders.created_at",to+"T23:59:59.999");}
  const [o,i]=await Promise.all([oq,iq]);
  if(o.error)notice(o.error.message);else setOrders(o.data||[]);
  if(i.error)notice(i.error.message);else setItems(i.data||[]);
  setLoading(false);
 }
 useEffect(()=>{load();},[]);
 const map={};items.forEach(x=>{map[x.product_name]=(map[x.product_name]||0)+Number(x.qty_pcs||0)});
 const top=Object.entries(map).sort((a,b)=>b[1]-a[1]).slice(0,8),max=Math.max(1,...top.map(x=>x[1]));
 const daily={};orders.forEach(o=>{const k=String(o.created_at).slice(0,10);daily[k]=(daily[k]||0)+Number(o.total_amount||0)});
 const days=Object.entries(daily).sort((a,b)=>a[0].localeCompare(b[0]));
 const total=orders.reduce((n,o)=>n+Number(o.total_amount||0),0);
 const chartWidth=Math.max(760,days.length*105), left=48,right=chartWidth-32, topY=34,bottomY=224;
 const maxDay=Math.max(1,...days.map(x=>x[1]));
 const xy=days.map((d,i)=>({x:days.length<2?(left+right)/2:left+i*(right-left)/Math.max(1,days.length-1),y:bottomY-(d[1]/maxDay)*(bottomY-topY),date:d[0],value:d[1],pct:total?d[1]/total*100:0}));
 const points=xy.map(p=>`${p.x},${p.y}`).join(" ");
 const label=d=>new Date(d+"T00:00:00").toLocaleDateString("id-ID",{day:"2-digit",month:"short"});
 return <><div className="page-title"><div><h1>Dashboard Penjualan</h1><p>Analisis omzet berdasarkan rentang tanggal yang dipilih.</p></div><button className="outline-button" onClick={load} disabled={loading}>↻ {loading?"Memuat…":"Perbarui"}</button></div>
 <section className="panel analytics-range-panel"><div className="analytics-range-fields"><label>Dari tanggal<input type="date" value={dateFrom} max={dateTo||undefined} onChange={e=>setDateFrom(e.target.value)}/></label><label>Sampai tanggal<input type="date" value={dateTo} min={dateFrom||undefined} onChange={e=>setDateTo(e.target.value)}/></label><button className="primary-button" onClick={load} disabled={loading}>Terapkan Filter</button><button className="outline-button" onClick={()=>{setDateFrom("");setDateTo("");load("","");}}>Semua tanggal</button></div></section>
 <div className="stat-grid"><div className="stat-card"><span className="stat-label">Omzet</span><strong>{fmt(total)}</strong><small>Transaksi selesai dalam rentang tanggal</small></div><div className="stat-card"><span className="stat-label">Transaksi Selesai</span><strong>{orders.length}</strong><small>Jumlah pesanan</small></div><div className="stat-card"><span className="stat-label">Produk Terjual</span><strong>{items.reduce((n,x)=>n+Number(x.qty_pcs||0),0).toLocaleString("id-ID")}</strong><small>Total pcs</small></div></div>
 <div className="dashboard-grid analytics-grid"><section className="panel"><div className="panel-heading"><h3>Produk Terlaris</h3><span>berdasarkan pcs</span></div>{top.length?top.map(([name,qty])=><div className="top-product-bar" key={name}><div><b>{name}</b><span>{qty} pcs</span></div><div className="bar-track"><i style={{width:`${qty/max*100}%`}}/></div></div>):<p className="empty">Belum ada data penjualan.</p>}</section>
 <section className="panel analytics-chart-panel"><div className="panel-heading"><h3>Tren Omzet</h3><span>{days.length} tanggal transaksi</span></div>{days.length?<div className="sales-chart-scroll"><svg className="sales-line-chart professional-line-chart" viewBox={`0 0 ${chartWidth} 280`} role="img" aria-label="Grafik omzet dengan nominal, persentase, dan tanggal per titik"><line x1={left} y1={bottomY} x2={right} y2={bottomY} stroke="currentColor" opacity=".18"/><line x1={left} y1={topY} x2={left} y2={bottomY} stroke="currentColor" opacity=".18"/><polyline points={points} fill="none" stroke="#b5122b" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round"/>{xy.map((p,i)=><g key={p.date}><circle cx={p.x} cy={p.y} r="5" fill="#b5122b" stroke="white" strokeWidth="2"/><text x={p.x} y={Math.max(17,p.y-18)} textAnchor="middle" className="chart-point-value">{fmt(p.value)}</text><text x={p.x} y={Math.max(29,p.y-5)} textAnchor="middle" className="chart-point-percent">{p.pct.toFixed(1)}%</text><line x1={p.x} y1={bottomY} x2={p.x} y2={bottomY+5} stroke="currentColor" opacity=".45"/><text x={p.x} y={bottomY+25} textAnchor="middle" className="chart-date-label">{label(p.date)}</text></g>)}</svg></div>:<p className="empty">{loading?"Memuat grafik…":"Belum ada omzet pada rentang tanggal ini."}</p>}</section></div>
 <section className="panel table-panel"><div className="panel-heading"><h3>Rekap Omzet Per Tanggal</h3></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Omzet</th><th>Kontribusi</th></tr></thead><tbody>{days.map(([d,v])=><tr key={d}><td>{label(d)}</td><td>{fmt(v)}</td><td>{total?`${(v/total*100).toFixed(1)}%`:"0%"}</td></tr>)}</tbody></table></div></section></>;
}

function SalesDetail({notice,isAdmin,salesId}){
 const [date,setDate]=useState(new Date().toLocaleDateString("en-CA"));
 const [rows,setRows]=useState([]),[loading,setLoading]=useState(false);
 async function load(){
  setLoading(true);
  let q=supabase.from("order_items").select("product_id,product_name,qty_pcs,subtotal,orders!inner(status,created_at,sales_id),products(photo_url)").eq("orders.status","completed").gte("orders.created_at",date+"T00:00:00").lte("orders.created_at",date+"T23:59:59");
  if(!isAdmin)q=q.eq("orders.sales_id",salesId);
  const {data,error}=await q.limit(5000);
  if(error)notice("Gagal memuat rincian penjualan: "+error.message);
  else setRows(data||[]);
  setLoading(false);
 }
 useEffect(()=>{load();},[date]);
 const grouped=Object.values(rows.reduce((a,r)=>{const k=r.product_id||r.product_name;if(!a[k])a[k]={name:r.product_name,qty:0,total:0,photo:r.products?.photo_url};a[k].qty+=Number(r.qty_pcs||0);a[k].total+=Number(r.subtotal||0);return a;},{}));
 const grand=grouped.reduce((n,r)=>n+r.total,0);
 return <><div className="page-title"><div><h1>Rincian Penjualan</h1><p>Produk yang terjual pada tanggal terpilih, jumlah pcs, dan total omzet.</p></div><button className="outline-button" onClick={load}>↻ Perbarui</button></div><section className="panel earnings-filter"><label>Tanggal penjualan<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><div className="earnings-total"><span>Grand Total</span><strong>{fmt(grand)}</strong><small>{grouped.reduce((n,x)=>n+x.qty,0)} pcs terjual</small></div></section><section className="panel"><div className="detail-product-grid">{grouped.map((r,i)=><article className="detail-product-card" key={i}>{r.photo?<img src={r.photo} alt={r.name}/>:<div className="detail-product-placeholder">▣</div>}<div><b>{r.name}</b><span>{r.qty.toLocaleString("id-ID")} pcs terjual</span><strong>{fmt(r.total)}</strong></div></article>)}</div>{loading&&<p className="empty">Memuat rincian…</p>}{!loading&&!grouped.length&&<p className="empty">Belum ada produk terjual pada tanggal ini.</p>}</section></>;
}
function CashManager({notice}){
 const [rows,setRows]=useState([]),[net,setNet]=useState(0),[date,setDate]=useState(new Date().toLocaleDateString("en-CA")),[description,setDescription]=useState(""),[amount,setAmount]=useState(""),[editing,setEditing]=useState(null);
 async function load(){
  const [items,cash]=await Promise.all([
   supabase.from("order_items").select("id,product_id,qty_pcs,quantity,unit_price,subtotal,order_item_costs(unit_cost_pcs,total_cogs),orders!inner(status)").eq("orders.status","completed").limit(10000),
   supabase.from("cash_entries").select("*").order("entry_date",{ascending:false}).limit(500)
  ]);
  if(items.error)notice("Gagal menghitung laba bersih: "+items.error.message);
  else {
   const completed=items.data||[], ids=[...new Set(completed.map(x=>x.product_id).filter(Boolean))];
   let costs={};
   if(ids.length){const p=await supabase.from("products").select("id,purchase_price_pcs").in("id",ids);if(p.error)notice("Gagal memuat harga beli: "+p.error.message);else costs=Object.fromEntries((p.data||[]).map(x=>[x.id,Number(x.purchase_price_pcs||0)]));}
   const total=completed.reduce((sum,r)=>{const qty=Number(r.qty_pcs||0),gross=Number(r.subtotal??(Number(r.unit_price||0)*Number(r.quantity||0))),cost=Number(r.order_item_costs?.[0]?.total_cogs??(Number(r.order_item_costs?.[0]?.unit_cost_pcs??costs[r.product_id]??0)*qty));return sum+gross-cost;},0);
   setNet(total);
  }
  if(cash.error)notice("Gagal memuat kas: "+cash.error.message+" — jalankan SQL migrasi KAS.");
  else setRows(cash.data||[]);
 }
 useEffect(()=>{load();},[]);
 function reset(){setEditing(null);setDescription("");setAmount("");setDate(new Date().toLocaleDateString("en-CA"));}
 async function save(e){e.preventDefault();const value=Math.floor(Number(amount));if(!description.trim()||value<=0){notice("Keterangan dan nominal positif wajib diisi.");return;}
  const payload={entry_date:date,description:description.trim(),amount:value};
  const result=editing?await supabase.from("cash_entries").update(payload).eq("id",editing):await supabase.from("cash_entries").insert(payload);
  if(result.error){notice("Gagal menyimpan tambahan kas: "+result.error.message);return;}
  notice(editing?"Tambahan kas berhasil diperbarui.":"Tambahan kas berhasil disimpan.");reset();load();
 }
 async function remove(row){if(!window.confirm(`Hapus tambahan kas "${row.description}" sebesar ${fmt(row.amount)}?`))return;const {error}=await supabase.from("cash_entries").delete().eq("id",row.id);if(error){notice("Gagal menghapus tambahan kas: "+error.message);return;}notice("Riwayat tambahan kas berhasil dihapus.");if(editing===row.id)reset();load();}
 const extra=rows.reduce((n,r)=>n+Number(r.amount||0),0);
 return <><div className="page-title"><div><h1>KAS</h1><p>Laba bersih penjualan selesai ditambah pemasukan kas tambahan.</p></div><button className="outline-button" onClick={load}>↻ Perbarui</button></div><div className="stat-grid"><div className="stat-card"><span className="stat-label">Laba Bersih</span><strong>{fmt(net)}</strong><small>Sesuai perhitungan Profit Penjualan (seluruh tanggal dan sales)</small></div><div className="stat-card"><span className="stat-label">Tambahan Kas</span><strong>{fmt(extra)}</strong><small>Total catatan tambahan kas</small></div><div className="stat-card"><span className="stat-label">Total Service</span><strong>{fmt(net+extra)}</strong><small>Laba Bersih + Tambahan Kas</small></div></div><section className="panel cash-form-panel"><h3>{editing?"Edit Tambahan Kas":"Form Tambahan Kas"}</h3><form className="cash-form" onSubmit={save}><label>Tanggal<input type="date" value={date} onChange={e=>setDate(e.target.value)} required/></label><label>Keterangan<input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Contoh: pemasukan tambahan" required/></label><label>Nominal (Rp)<input type="number" min="1" step="1" value={amount} onChange={e=>setAmount(e.target.value)} placeholder="50000" required/></label><button className="primary-button">{editing?"Simpan Perubahan":"Simpan"}</button>{editing&&<button type="button" className="outline-button" onClick={reset}>Batal</button>}</form></section><section className="panel table-panel"><div className="panel-heading"><h3>Riwayat Tambahan Kas</h3></div><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Keterangan</th><th>Nominal</th><th>Aksi</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{dateFmt(r.entry_date)}</td><td>{r.description}</td><td>{fmt(r.amount)}</td><td><button type="button" className="outline-button" onClick={()=>{setEditing(r.id);setDate(r.entry_date);setDescription(r.description);setAmount(String(r.amount));}}>Edit</button> <button type="button" className="danger-button" onClick={()=>remove(r)}>Hapus</button></td></tr>)}</tbody></table></div>{!rows.length&&<p className="empty">Belum ada tambahan kas.</p>}</section></>;
}

function SalesManager({notice}){
 const [rows,setRows]=useState([]);
 async function load(){const {data,error}=await supabase.from("profiles").select("id,full_name,username,email,phone,role,is_active,created_at").eq("role","sales").order("full_name");if(error)notice("Gagal memuat sales: "+error.message);setRows(data||[]);}
 useEffect(()=>{load();},[]);
 return <><div className="page-title"><div><h1>Manajemen Sales</h1><p>Daftar akun Sales. Untuk menambah akun, buat user di Supabase Authentication → Users, lalu pastikan profilnya tersinkron ke public.profiles dengan role sales dan aktif.</p></div><button className="outline-button" onClick={load}>↻ Perbarui</button></div><section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>No.</th><th>Nama Sales</th><th>Username</th><th>Email</th><th>Nomor Telepon</th><th>Status</th></tr></thead><tbody>{rows.map((r,i)=><tr key={r.id}><td>{i+1}</td><td>{r.full_name}</td><td>{r.username}</td><td>{r.email}</td><td>{r.phone||"—"}</td><td>{r.is_active?"Aktif":"Nonaktif"}</td></tr>)}</tbody></table></div>{rows.length===0&&<p className="empty">Belum ada akun Sales.</p>}</section></>;
}

export default App;
