import {
  auth, onAuthStateChanged, signInWithEmailAndPassword,
  createUserWithEmailAndPassword, GoogleAuthProvider,
  signInWithPopup, signOut, getCloudData, saveCloudData
} from "./firebase.js";
(() => {
"use strict";
const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const DB_NAME = "finglass_db_v1", DB_VERSION = 1;
const DEFAULT_CATEGORIES = {
  expense:["Makanan","Transportasi","Belanja","Tagihan","Kesehatan","Hiburan","Pendidikan","Keluarga","Rumah tangga","Lainnya"],
  income:["Gaji","Bonus","Freelance","Bisnis","Investasi","Hadiah","Penjualan","Lainnya"]
};
const ACCOUNT_TYPES = ["Bank konvensional","E-wallet","Cash","Tabungan"];
const ICONS = {"Bank konvensional":"landmark","E-wallet":"smartphone","Cash":"banknote","Tabungan":"piggy-bank"};
let currentUser = null;
let cloudReady = false;
let authMode = "login";
const state = {db:null, data:{accounts:[],transactions:[],categories:structuredClone(DEFAULT_CATEGORIES),settings:{theme:"dark",sound:true,privacy:false}}, view:"home", filter:"all", reportDate:new Date(), modalType:"", editingId:null, pendingInstall:null, hideBalance:false};
const money = n => "Rp " + new Intl.NumberFormat("id-ID",{maximumFractionDigits:0}).format(Number(n)||0);
const digits = v => String(v ?? "").replace(/[^0-9]/g, "");
const groupDigits = v => digits(v).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
// Format only the display; calculations always use ungrouped integers.
document.addEventListener("input", e => {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || !el.matches('input[name="amount"], input[name="balance"]')) return;
  const before = el.value.slice(0, el.selectionStart ?? el.value.length);
  const count = digits(before).length;
  el.value = groupDigits(el.value);
  let pos = 0, seen = 0;
  while (pos < el.value.length && seen < count) { if (/[0-9]/.test(el.value[pos])) seen++; pos++; }
  el.setSelectionRange(pos, pos);
});
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2));
const dateLocal = d => {const x=new Date(d);return new Date(x.getTime()-x.getTimezoneOffset()*60000).toISOString().slice(0,16)};
const fmtDate = d => new Intl.DateTimeFormat("id-ID",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}).format(new Date(d));
const monthKey = d => {const x=new Date(d);return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,"0")}`};
const safeText = s => String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains("kv"))db.createObjectStore("kv");};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
function dbGet(key){return new Promise((resolve,reject)=>{const r=state.db.transaction("kv","readonly").objectStore("kv").get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
function dbPut(key,value){return new Promise((resolve,reject)=>{const tx=state.db.transaction("kv","readwrite");tx.objectStore("kv").put(value,key);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
async function persist(){
  if(!state.db)return;
  if(currentUser&&cloudReady){
    const key="data:"+currentUser.uid;
    await dbPut(key,state.data);
    try{await saveCloudData(currentUser.uid,state.data);setSyncStatus("Tersimpan dan tersinkronisasi");}
    catch(err){console.error("Firebase sync:",err);setSyncStatus("Tersimpan di perangkat · cloud gagal");toast("Data lokal tersimpan, tetapi cloud gagal diperbarui.");}
  }else if(!currentUser){
    await dbPut("data",state.data);
  }
}
function setSyncStatus(value){const el=document.querySelector(".status-pill");if(el)el.innerHTML='<span class="status-dot"></span> '+safeText(value);}
function showAuth(){$("#authScreen").hidden=false;$("#appShell").hidden=true;}
function showApp(){$("#authScreen").hidden=true;$("#appShell").hidden=false;}
function authMessage(message){$("#authMessage").textContent=message||"";}
function bindAuthEvents(){
  $("#authToggle").addEventListener("click",()=>{
    authMode=authMode==="login"?"register":"login";
    $("#authSubmit").textContent=authMode==="login"?"Masuk":"Buat akun";
    $("#authDescription").textContent=authMode==="login"?"Kelola keuanganmu dengan lebih tenang.":"Buat akun untuk menyimpan keuanganmu dengan aman.";
    $("#authSwitchText").textContent=authMode==="login"?"Belum punya akun?":"Sudah punya akun?";
    $("#authToggle").textContent=authMode==="login"?"Daftar":"Masuk";
    $("#authPassword").autocomplete=authMode==="login"?"current-password":"new-password";
    authMessage("");
  });
  $("#authForm").addEventListener("submit",async e=>{
    e.preventDefault();const email=$("#authEmail").value.trim(),password=$("#authPassword").value,button=$("#authSubmit");
    button.disabled=true;authMessage("Menghubungkan ke Firebase...");
    try{if(authMode==="login")await signInWithEmailAndPassword(auth,email,password);else await createUserWithEmailAndPassword(auth,email,password);}
    catch(err){console.error(err);const messages={"auth/invalid-email":"Format email tidak valid.","auth/user-not-found":"Akun tidak ditemukan.","auth/wrong-password":"Password salah.","auth/invalid-credential":"Email atau password salah.","auth/email-already-in-use":"Email sudah terdaftar.","auth/weak-password":"Password minimal 6 karakter.","auth/network-request-failed":"Periksa koneksi internet."};authMessage(messages[err.code]||("Gagal masuk: "+err.message));}
    finally{button.disabled=false;}
  });
  $("#googleLoginBtn").addEventListener("click",async()=>{try{authMessage("");await signInWithPopup(auth,new GoogleAuthProvider());}catch(err){console.error(err);authMessage("Login Google gagal: "+err.message);}});
  $("#signOutBtn").addEventListener("click",async()=>{try{await signOut(auth);}catch(err){console.error(err);toast("Gagal keluar: "+err.message);}});
}
async function loadUserData(user){
  cloudReady=false;
  const key="data:"+user.uid;
  let saved=await getCloudData(user.uid);
  if(!saved){
    saved=await dbGet(key);
    // Migrasi satu kali data lama dari versi lokal ke akun Firebase pertama.
    const migrated=await dbGet("legacyDataMigrated");
    if(!saved&&!migrated){const legacy=await dbGet("data");if(legacy&&typeof legacy==="object")saved=legacy;await dbPut("legacyDataMigrated",true);}
  }
  if(saved&&typeof saved==="object"){
    state.data={...state.data,...saved,settings:{...state.data.settings,...(saved.settings||{})},categories:{...DEFAULT_CATEGORIES,...(saved.categories||{})}};
  }else{
    state.data={accounts:[{id:uid(),name:"Cash",type:"Cash",balance:0}],transactions:[],categories:structuredClone(DEFAULT_CATEGORIES),settings:{theme:"dark",sound:true,privacy:false}};
  }
  await dbPut(key,state.data);
  await saveCloudData(user.uid,state.data);
  cloudReady=true;
}
async function init(){
  try{
    state.db=await openDB();bindEvents();bindAuthEvents();showAuth();registerSW();lucideRefresh();
    onAuthStateChanged(auth,async user=>{
      if(!user){currentUser=null;cloudReady=false;showAuth();return;}
      try{
        currentUser=user;await loadUserData(user);
        $("#signedInEmail").textContent=user.email||"Akun Google";
        applyTheme();renderAll();setToday();showApp();setSyncStatus("Tersimpan dan tersinkronisasi");
      }catch(err){console.error("Gagal memuat data akun:",err);cloudReady=false;showAuth();authMessage("Gagal memuat data dari cloud. Periksa koneksi dan aturan Firestore.");}
    });
  }catch(err){console.error(err);showAuth();authMessage("FinGlass gagal dibuka: "+err.message);}
}
function applyTheme(){let t=state.data.settings.theme||"dark";if(t==="system")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.dataset.theme=t;$("#themeSelect").value=state.data.settings.theme||"dark";$("#soundToggle").checked=state.data.settings.sound!==false;$("#privacyToggle").checked=!!state.data.settings.privacy;state.hideBalance=!!state.data.settings.privacy;}
function setToday(){$("#todayLabel").textContent=new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long"}).format(new Date()).toUpperCase();}
let audioContext;
function sound(kind="tap"){
  if(!state.data.settings.sound)return;
  try{
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    if(!audioContext||audioContext.state==="closed")audioContext=new AC();
    const ctx=audioContext;
    const play=()=>{if(ctx.state!=="running")return;
      const now=ctx.currentTime;
      const notes=kind==="success"?[620,830]:kind==="delete"?[330,260]:kind==="error"?[220,180]:[520];
      notes.forEach((f,i)=>{const osc=ctx.createOscillator(),gain=ctx.createGain(),t=now+i*.075;
        osc.type="sine";osc.frequency.setValueAtTime(f,t);osc.frequency.exponentialRampToValueAtTime(f*.96,t+.09);
        gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.12,t+.009);gain.gain.exponentialRampToValueAtTime(.0001,t+.11);
        osc.connect(gain);gain.connect(ctx.destination);osc.start(t);osc.stop(t+.12);osc.onended=()=>{osc.disconnect();gain.disconnect();};});
    };
    if(ctx.state==="suspended")ctx.resume().then(play).catch(()=>{});else play();
  }catch(e){console.warn("Audio tidak tersedia",e);}
}
let toastTimer;
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2400);}
// Local SVG icon library: no CDN or internet required.
const iconPaths={
 layers:'<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 16l9 5 9-5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
 'sun-moon':'<path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9Z"/><path d="M18 2v4m-2-2h4"/>',
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
 'eye-off':'<path d="m3 3 18 18M10 5c7-1 12 7 12 7a18 18 0 0 1-4 4M6 7a20 20 0 0 0-4 5s4 7 10 7c2 0 3-.4 5-1"/>',
 'trending-up':'<path d="m3 17 6-6 4 4 8-9m-6 0h6v6"/>',
 'trending-down':'<path d="m3 7 6 6 4-4 8 9m-6 0h6v-6"/>',
 'arrow-up-right':'<path d="M7 17 17 7M8 7h9v9"/>',
 'arrow-left-right':'<path d="M3 8h17l-4-4m4 12H3l4 4"/>',
 'chevron-left':'<path d="m15 6-6 6 6 6"/>','chevron-right':'<path d="m9 6 6 6-6 6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',x:'<path d="m6 6 12 12M18 6 6 18"/>',
 house:'<path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z"/>',
 'chart-no-axes-combined':'<path d="M3 20h18M6 17v-5m5 5V9m5 8V6M3 9l6-5 5 3 7-5"/>',
 'settings-2':'<path d="M4 7h10m4 0h2M4 17h2m4 0h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
 palette:'<path d="M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-4c-1-1 0-3 2-3h2c4-5-1-11-7-11Z"/><circle cx="8" cy="9" r="1"/><circle cx="13" cy="7" r="1"/>',
 'volume-2':'<path d="M3 9h4l5-5v16l-5-5H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 tags:'<path d="M3 4h9l9 9-8 8-10-10Z"/><circle cx="8" cy="8" r="1"/>',
 'trash-2':'<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
 landmark:'<path d="m3 9 9-6 9 6ZM4 21h16M6 11v8m6-8v8m6-8v8"/>',
 smartphone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 18h4"/>',
 banknote:'<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/><path d="M5 10h1m12 4h1"/>',
 'piggy-bank':'<path d="M4 10c1-4 5-6 10-5l3-2v4l3 3 2 1v5l-3 1-1 4h-3l-1-3H9l-1 3H5l-1-5-2-2v-3Z"/><path d="M9 8h4m4 3h.1"/>',
 wallet:'<path d="M3 6h16v3H5a2 2 0 0 1 0-4l12-3v4M3 7v13h18V9H5"/><path d="M16 13h5v4h-5Z"/>',
 inbox:'<path d="m3 13 3-8h12l3 8v7H3Zm0 0h5l2 3h4l2-3h5"/>',
 ellipsis:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 pencil:'<path d="m4 16 12-12 4 4L8 20l-5 1Z"/>',
 'sliders-horizontal':'<path d="M3 7h5m4 0h9M3 17h11m4 0h3"/><circle cx="10" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>',
 utensils:'<path d="M4 3v7h6V3M7 3v18m11 0V3c-4 3-4 9 0 9"/>',
 car:'<path d="m3 13 3-7h12l3 7v6H3Zm0 0h18M6 19v2m12-2v2"/>',
 'shopping-bag':'<path d="M4 8h16l1 13H3ZM8 8V6a4 4 0 0 1 8 0v2"/>',
 receipt:'<path d="M5 3h14v18l-3-2-4 2-4-2-3 2ZM8 8h8m-8 4h8"/>',
 'heart-pulse':'<path d="M2 9c0-6 7-8 10-2 3-6 10-4 10 2 0 5-10 12-10 12S2 14 2 9Z"/><path d="M4 12h4l2-4 3 8 2-4h5"/>',
 clapperboard:'<path d="M3 9h18v12H3ZM3 9l-1-5 18-3 1 5ZM7 3l3 4m3-5 3 4"/>',
 'book-open':'<path d="M12 6c-3-3-7-3-10-2v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-3-1-7-1-10 2Zm0 0v15"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m0-15a3 3 0 0 1 0 6m2 3c3 1 4 3 4 6"/>',
 'briefcase-business':'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V3h8v4M3 13h18"/>',
 gift:'<path d="M3 10h18v4H3Zm2 4v7h14v-7M12 10v11m0-11c-10 0-7-9 0 0 7-9 10 0 0 0Z"/>',
 'arrow-down-left':'<path d="M18 6 6 18m0-9v9h9"/>'
};
function lucideRefresh(){
  document.querySelectorAll("[data-lucide]").forEach(el=>{
    const name=el.getAttribute("data-lucide");
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    const attrs={"class":"fg-icon",viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":"1.8","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true",width:"20",height:"20"};
    Object.keys(attrs).forEach(k=>svg.setAttribute(k,attrs[k]));
    const holder=document.createElement("div"); holder.innerHTML='<svg xmlns="http://www.w3.org/2000/svg">'+(iconPaths[name]||iconPaths.wallet)+'</svg>';
    const parsed=holder.firstElementChild;
    while(parsed.firstChild) svg.appendChild(parsed.firstChild);
    el.parentNode.replaceChild(svg,el);
  });
}
function totalBalance(){return state.data.accounts.reduce((s,a)=>s+Number(a.balance||0),0);}
function getAccount(id){return state.data.accounts.find(a=>a.id===id);}
function getTx(id){return state.data.transactions.find(t=>t.id===id);}
function txIcon(t){if(t.type==="transfer")return "arrow-left-right";const map={"Makanan":"utensils","Transportasi":"car","Belanja":"shopping-bag","Tagihan":"receipt","Kesehatan":"heart-pulse","Hiburan":"clapperboard","Pendidikan":"book-open","Keluarga":"users","Gaji":"briefcase-business","Bonus":"gift","Investasi":"chart-no-axes-combined"};return map[t.category]|| (t.type==="income"?"arrow-down-left":"wallet");}
function txLabel(t){if(t.type==="transfer")return `Transfer ${safeText(getAccount(t.fromAccountId)?.name||"Akun")} → ${safeText(getAccount(t.toAccountId)?.name||"Akun")}`;return safeText(t.category||"Transaksi");}
function amountText(t){return `${t.type==="income"?"+":t.type==="expense"?"−":""}${money(t.amount)}`;}
function renderAll(){renderHome();renderTransactions();renderAccounts();renderReports();lucideRefresh();}
function balanceDisplay(n){return state.hideBalance?"••••••":money(n);}
function renderHome(){
  $("#totalBalance").textContent=balanceDisplay(totalBalance());
  const m=monthKey(new Date()),tx=state.data.transactions.filter(t=>monthKey(t.date)===m);
  $("#monthIncome").textContent=balanceDisplay(tx.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0));
  $("#monthExpense").textContent=balanceDisplay(tx.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0));
  $("#toggleBalance").innerHTML=state.hideBalance?'<i data-lucide="eye-off"></i>':'<i data-lucide="eye"></i>';
  const accounts=state.data.accounts.slice(0,4);
  $("#homeAccounts").innerHTML=accounts.length?accounts.map(a=>`<article class="account-mini"><div class="account-icon"><i data-lucide="${ICONS[a.type]||"wallet"}"></i></div><p class="name">${safeText(a.name)}</p><strong>${balanceDisplay(a.balance)}</strong></article>`).join(""):`<div class="empty-state">Belum ada akun. Tambahkan akun pertamamu.</div>`;
  const recent=[...state.data.transactions].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,5);
  $("#recentTransactions").innerHTML=recent.length?recent.map(txRow).join(""):empty("Belum ada transaksi","Catatan keuanganmu akan muncul di sini.");
  $("#accountTotal").textContent=balanceDisplay(totalBalance());
}
function empty(title,desc){return `<div class="empty-state"><i data-lucide="inbox"></i><strong>${title}</strong><div>${desc}</div></div>`;}
function txRow(t){const meta=t.type==="transfer"?"Transfer antar akun":`${safeText(getAccount(t.accountId)?.name||"Akun dihapus")} · ${fmtDate(t.date)}`;return `<div class="tx-row" data-tx="${t.id}"><div class="tx-icon"><i data-lucide="${txIcon(t)}"></i></div><div class="tx-copy"><strong>${txLabel(t)}</strong><span>${meta}${t.note?` · ${safeText(t.note)}`:""}</span></div><div class="tx-amount ${t.type==="income"?"positive":t.type==="expense"?"negative":""}">${state.hideBalance?"••••":amountText(t)}</div><button class="mini-icon edit-tx" aria-label="Edit transaksi" data-id="${t.id}"><i data-lucide="ellipsis"></i></button></div>`;}
function renderTransactions(){let list=[...state.data.transactions].sort((a,b)=>new Date(b.date)-new Date(a.date));if(state.filter!=="all")list=list.filter(t=>t.type===state.filter);$("#allTransactions").innerHTML=list.length?list.map(txRow).join(""):empty("Belum ada transaksi","Coba ubah filter atau tambahkan transaksi baru.");}
function renderAccounts(){
  $("#accountList").innerHTML=state.data.accounts.length?state.data.accounts.map(a=>`<article class="account-card"><div class="account-icon"><i data-lucide="${ICONS[a.type]||"wallet"}"></i></div><div class="account-meta"><strong>${safeText(a.name)}</strong><small>${safeText(a.type)}</small></div><div class="acc-balance">${balanceDisplay(a.balance)}</div><div class="account-actions"><button class="mini-icon edit-account" data-id="${a.id}" aria-label="Edit akun"><i data-lucide="pencil"></i></button><button class="mini-icon adjust-account" data-id="${a.id}" aria-label="Koreksi saldo"><i data-lucide="sliders-horizontal"></i></button></div></article>`).join(""):empty("Belum ada akun","Tambahkan akun untuk mulai mencatat saldo.");
}
function renderReports(){
  const d=state.reportDate,m=monthKey(d),tx=state.data.transactions.filter(t=>monthKey(t.date)===m);
  $("#reportMonth").textContent=new Intl.DateTimeFormat("id-ID",{month:"long",year:"numeric"}).format(d);
  const inc=tx.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0),exp=tx.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
  $("#reportIncome").textContent=balanceDisplay(inc);$("#reportExpense").textContent=balanceDisplay(exp);$("#reportNet").textContent=balanceDisplay(inc-exp);
  const cats={};tx.filter(t=>t.type==="expense").forEach(t=>cats[t.category]=(cats[t.category]||0)+t.amount);
  const sorted=Object.entries(cats).sort((a,b)=>b[1]-a[1]),max=sorted[0]?.[1]||1;
  $("#categoryReport").innerHTML=sorted.length?sorted.map(([name,val])=>`<div class="category-line"><div class="category-line-head"><strong>${safeText(name)}</strong><span>${balanceDisplay(val)}</span></div><div class="bar-track"><div class="bar-fill" style="width:${Math.max(2,val/max*100)}%"></div></div></div>`).join(""):empty("Belum ada pengeluaran","Kategori akan muncul setelah ada transaksi.");
}
function showView(name){state.view=name;$$(".view").forEach(v=>v.classList.toggle("active",v.id===`view-${name}`));$$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===name));renderAll();window.scrollTo({top:0,behavior:"smooth"});}
function openModal(title,eyebrow,html){$("#modalTitle").textContent=title;$("#modalEyebrow").textContent=eyebrow;$("#modalBody").innerHTML=html;$("#modalBackdrop").hidden=false;document.body.style.overflow="hidden";lucideRefresh();setTimeout(()=>$("#modalBody input, #modalBody select")?.focus(),100);}
function closeModal(){$("#modalBackdrop").hidden=true;document.body.style.overflow="";}
function accountOptions(selected=""){return state.data.accounts.map(a=>`<option value="${a.id}" ${a.id===selected?"selected":""}>${safeText(a.name)} · ${safeText(a.type)}</option>`).join("");}
function categoryOptions(type,selected=""){return (state.data.categories[type]||[]).map(c=>`<option ${c===selected?"selected":""} value="${safeText(c)}">${safeText(c)}</option>`).join("")+`<option value="__custom">+ Tambah kategori sendiri</option>`;}
function transactionForm(type="expense",tx=null){
  state.modalType="transaction";state.editingId=tx?.id||null;
  const selectedType=tx?.type||type;
  const date=tx?.date?dateLocal(tx.date):dateLocal(new Date());
  const amount=tx?.amount??"";
  const isTransfer=selectedType==="transfer";
  openModal(tx?"Edit transaksi":"Tambah transaksi","CATATAN KEUANGAN",`
    <form id="transactionForm" class="form-grid">
      <div class="type-switch"><button type="button" data-type="expense" class="${selectedType==="expense"?"selected":""}">Keluar</button><button type="button" data-type="income" class="${selectedType==="income"?"selected":""}">Masuk</button><button type="button" data-type="transfer" class="${isTransfer?"selected":""}">Transfer</button></div>
      <div class="form-field"><label for="txAmount">Nominal (Rp)</label><input id="txAmount" name="amount" type="text" inputmode="numeric" placeholder="Contoh: 25.000" required value="${groupDigits(amount)}"></div>
      <div class="form-field" id="categoryField" ${isTransfer?"hidden":""}><label for="txCategory">Kategori</label><select id="txCategory" name="category">${categoryOptions(selectedType==="income"?"income":"expense",tx?.category||"")}</select></div>
      <div class="form-field" id="accountField" ${isTransfer?"hidden":""}><label for="txAccount"> ${selectedType==="income"?"Uang masuk ke akun":"Uang keluar dari akun"}</label><select id="txAccount" name="accountId" required>${accountOptions(tx?.accountId)}</select></div>
      <div id="transferFields" class="form-grid" ${isTransfer?"":"hidden"}>
        <div class="form-field"><label for="fromAccount">Dari akun</label><select id="fromAccount" name="fromAccountId">${accountOptions(tx?.fromAccountId)}</select></div>
        <div class="form-field"><label for="toAccount">Ke akun</label><select id="toAccount" name="toAccountId">${accountOptions(tx?.toAccountId)}</select></div>
      </div>
      <div class="form-field"><label for="txDate">Tanggal dan waktu</label><input id="txDate" name="date" type="datetime-local" required value="${date}"></div>
      <div class="form-field"><label for="txNote">Catatan (opsional)</label><textarea id="txNote" name="note" placeholder="Contoh: makan siang setelah kerja">${safeText(tx?.note||"")}</textarea></div>
      <div class="form-actions"><button class="primary-btn" type="submit">${tx?"Simpan perubahan":"Simpan transaksi"}</button>${tx?'<button class="danger-btn" type="button" id="deleteTxBtn">Hapus transaksi</button>':""}</div>
      <p class="modal-note">Saldo akun akan diperbarui otomatis. Transfer tidak dihitung sebagai pemasukan atau pengeluaran.</p>
    </form>`);
  const form=$("#transactionForm");
  form.dataset.type=selectedType;
  $$("[data-type]",form).forEach(b=>b.addEventListener("click",()=>{sound();const old=Object.fromEntries(new FormData(form));transactionForm(b.dataset.type,tx?{...tx,...old,type:b.dataset.type,amount:validateAmount(old.amount)||tx.amount}:null);}));
  $("#txCategory").addEventListener("change",e=>{if(e.target.value==="__custom")addCategory(selectedType==="income"?"income":"expense",tx);});
  form.addEventListener("submit",saveTransaction);
  $("#deleteTxBtn")?.addEventListener("click",()=>deleteTransaction(tx.id));
}
async function addCategory(type,tx){const name=prompt("Nama kategori baru:");if(!name||!name.trim()){$("#txCategory").value=tx?.category||"";return;}const clean=name.trim().slice(0,35);if(state.data.categories[type].some(c=>c.toLowerCase()===clean.toLowerCase())){toast("Kategori sudah ada.");return;}state.data.categories[type].push(clean);await persist();transactionForm(type,tx?{...tx,category:clean}:null);$("#txCategory").value=clean;}
function validateAmount(v){const n=Number(digits(v));return Number.isSafeInteger(n)&&n>0?n:null;}
async function saveTransaction(e){
  e.preventDefault();const f=e.currentTarget,type=f.dataset.type,fd=new FormData(f),amount=validateAmount(fd.get("amount"));
  if(!amount){toast("Masukkan nominal rupiah yang valid.");sound("error");return;}
  const date=new Date(fd.get("date"));if(Number.isNaN(date.getTime())){toast("Tanggal transaksi tidak valid.");return;}
  let item={id:state.editingId||uid(),type,amount,date:date.toISOString(),note:String(fd.get("note")||"").trim().slice(0,180)};
  if(type==="transfer"){
    item.fromAccountId=fd.get("fromAccountId");item.toAccountId=fd.get("toAccountId");
    if(!item.fromAccountId||!item.toAccountId||item.fromAccountId===item.toAccountId){toast("Pilih dua akun yang berbeda.");return;}
  }else{
    item.category=fd.get("category");item.accountId=fd.get("accountId");
    if(!item.accountId||!getAccount(item.accountId)){toast("Pilih akun yang tersedia.");return;}
    if(item.category==="__custom"||!item.category){toast("Pilih kategori transaksi.");return;}
  }
  const old=state.editingId?getTx(state.editingId):null;
  if(old)applyBalance(old,1);
  if(type==="transfer"){
    if(!getAccount(item.fromAccountId)||!getAccount(item.toAccountId)){if(old)applyBalance(old,-1);toast("Akun transfer tidak ditemukan.");return;}
    const from=getAccount(item.fromAccountId),to=getAccount(item.toAccountId);
    if(from.balance<amount){if(old)applyBalance(old,-1);toast("Saldo akun asal tidak mencukupi.");return;}
  }else if(type==="expense"){
    if(getAccount(item.accountId).balance<amount){if(old)applyBalance(old,-1);toast("Saldo akun tidak mencukupi. Koreksi saldo atau pilih akun lain.");return;}
  }
  if(type==="expense")getAccount(item.accountId).balance-=amount;
  if(type==="income")getAccount(item.accountId).balance+=amount;
  if(type==="transfer"){getAccount(item.fromAccountId).balance-=amount;getAccount(item.toAccountId).balance+=amount;}
  if(old)state.data.transactions=state.data.transactions.filter(t=>t.id!==old.id);
  state.data.transactions.push(item);await persist();closeModal();renderAll();sound("success");toast(old?"Transaksi berhasil diperbarui.":"Transaksi berhasil disimpan.");
}
function applyBalance(t,sign){if(t.type==="expense"){const a=getAccount(t.accountId);if(a)a.balance+=sign*t.amount;}else if(t.type==="income"){const a=getAccount(t.accountId);if(a)a.balance-=sign*t.amount;}else if(t.type==="transfer"){const a=getAccount(t.fromAccountId),b=getAccount(t.toAccountId);if(a)a.balance+=sign*t.amount;if(b)b.balance-=sign*t.amount;}}
async function deleteTransaction(id){const t=getTx(id);if(!t)return;if(!confirm("Hapus transaksi ini? Saldo akun akan dikembalikan sesuai catatan transaksi."))return;applyBalance(t,1);state.data.transactions=state.data.transactions.filter(x=>x.id!==id);await persist();closeModal();renderAll();sound("delete");toast("Transaksi dihapus dan saldo diperbarui.");}
function accountForm(a=null){openModal(a?"Edit akun":"Tambah akun","AKUN KEUANGAN",`<form id="accountForm" class="form-grid"><div class="form-field"><label>Nama akun</label><input name="name" maxlength="35" required placeholder="Contoh: BCA Utama" value="${safeText(a?.name||"")}"></div><div class="form-field"><label>Jenis akun</label><select name="type">${ACCOUNT_TYPES.map(t=>`<option ${a?.type===t?"selected":""}>${t}</option>`).join("")}</select></div>${a?'<p class="modal-note">Untuk mengubah saldo, gunakan menu koreksi saldo. Saldo transaksi sebelumnya tetap tercatat.</p>':'<div class="form-field"><label>Saldo awal (Rp)</label><input name="balance" type="text" inputmode="numeric" value="0" required></div>'}<div class="form-actions"><button class="primary-btn">Simpan akun</button>${a?'<button type="button" class="danger-btn" id="deleteAccountBtn">Hapus akun</button>':""}</div></form>`);
  $("#accountForm").addEventListener("submit",async e=>{e.preventDefault();const fd=new FormData(e.currentTarget),name=String(fd.get("name")).trim(),type=fd.get("type");if(!name){toast("Nama akun wajib diisi.");return;}if(a){a.name=name;a.type=type;}else state.data.accounts.push({id:uid(),name,type,balance:Number(digits(fd.get("balance")))||0});await persist();closeModal();renderAll();sound("success");toast("Akun tersimpan.");});
  $("#deleteAccountBtn")?.addEventListener("click",()=>deleteAccount(a.id));
}
async function deleteAccount(id){const linked=state.data.transactions.some(t=>t.accountId===id||t.fromAccountId===id||t.toAccountId===id);if(linked){toast("Akun memiliki riwayat transaksi. Pindahkan/catat ulang transaksi sebelum menghapus.");return;}if(!confirm("Hapus akun ini?"))return;state.data.accounts=state.data.accounts.filter(a=>a.id!==id);await persist();closeModal();renderAll();sound("delete");toast("Akun dihapus.");}
function adjustAccount(id){const a=getAccount(id);if(!a)return;openModal("Koreksi saldo","PENYESUAIAN AKUN",`<form id="adjustForm" class="form-grid"><p class="modal-note">Sesuaikan saldo aplikasi dengan saldo sebenarnya. Penyesuaian ini tidak dihitung sebagai pemasukan atau pengeluaran.</p><div class="form-field"><label>Akun</label><input value="${safeText(a.name)} · ${safeText(a.type)}" disabled></div><div class="form-field"><label>Saldo sebenarnya (Rp)</label><input name="balance" type="text" inputmode="numeric" value="${groupDigits(a.balance)}" required></div><div class="form-actions"><button class="primary-btn">Simpan koreksi saldo</button></div></form>`);$("#adjustForm").addEventListener("submit",async e=>{e.preventDefault();const n=Number(digits(new FormData(e.currentTarget).get("balance")));if(!Number.isSafeInteger(n)||n<0){toast("Saldo harus berupa angka rupiah yang valid.");return;}a.balance=n;await persist();closeModal();renderAll();sound("success");toast("Saldo berhasil disesuaikan.");});}
function categoryManager(){openModal("Kelola kategori","KATEGORI TRANSAKSI",`<div class="form-grid">${["expense","income"].map(type=>`<div class="form-field"><label>${type==="expense"?"Kategori pengeluaran":"Kategori pemasukan"}</label><div class="category-manage-list">${state.data.categories[type].map(c=>`<div class="tx-row"><div class="tx-copy"><strong>${safeText(c)}</strong></div><button class="mini-icon remove-category" data-type="${type}" data-name="${safeText(c)}" aria-label="Hapus kategori"><i data-lucide="x"></i></button></div>`).join("")}</div><button class="secondary-btn add-category" data-type="${type}"><i data-lucide="plus"></i> Tambah kategori</button></div>`).join("")}</div>`);$$(".add-category").forEach(b=>b.addEventListener("click",async()=>{const name=prompt("Nama kategori:");if(!name?.trim())return;const t=b.dataset.type,clean=name.trim().slice(0,35);if(state.data.categories[t].some(x=>x.toLowerCase()===clean.toLowerCase())){toast("Kategori sudah ada.");return;}state.data.categories[t].push(clean);await persist();categoryManager();}));$$(".remove-category").forEach(b=>b.addEventListener("click",async()=>{const t=b.dataset.type,n=b.dataset.name;if(state.data.transactions.some(x=>x.type===t&&x.category===n)){toast("Kategori sudah dipakai transaksi dan tidak bisa dihapus.");return;}state.data.categories[t]=state.data.categories[t].filter(x=>x!==n);await persist();categoryManager();}));}
function bindEvents(){
  $$(".nav-item").forEach(b=>b.addEventListener("click",()=>{sound();showView(b.dataset.view);}));
  $$("[data-go]").forEach(b=>b.addEventListener("click",()=>{sound();showView(b.dataset.go);}));
  $("#quickAdd").addEventListener("click",()=>{sound();if(!state.data.accounts.length){toast("Tambahkan akun terlebih dahulu.");showView("accounts");return;}transactionForm();});
  $("#closeModal").addEventListener("click",closeModal);$("#modalBackdrop").addEventListener("click",e=>{if(e.target.id==="modalBackdrop")closeModal();});
  $("#addAccountBtn").addEventListener("click",()=>{sound();accountForm();});
  $("#toggleBalance").addEventListener("click",()=>{state.hideBalance=!state.hideBalance;state.data.settings.privacy=state.hideBalance;persist();renderAll();sound();});
  $("#themeQuick").addEventListener("click",async()=>{state.data.settings.theme=document.documentElement.dataset.theme==="dark"?"light":"dark";await persist();applyTheme();renderAll();sound();});
  $("#themeSelect").addEventListener("change",async e=>{state.data.settings.theme=e.target.value;await persist();applyTheme();renderAll();sound();});
  $("#soundToggle").addEventListener("change",async e=>{state.data.settings.sound=e.target.checked;await persist();if(e.target.checked)sound("success");toast(e.target.checked?"Suara diaktifkan.":"Suara dimatikan.");});
  $("#privacyToggle").addEventListener("change",async e=>{state.data.settings.privacy=e.target.checked;state.hideBalance=e.target.checked;await persist();renderAll();sound();});
  $$(".filter-chip").forEach(b=>b.addEventListener("click",()=>{state.filter=b.dataset.filter;$$(".filter-chip").forEach(x=>x.classList.toggle("selected",x===b));renderTransactions();lucideRefresh();sound();}));
  $("#allTransactions").addEventListener("click",e=>{const b=e.target.closest(".edit-tx");if(b){const t=getTx(b.dataset.id);if(t)transactionForm(t.type,t);}});
  $("#recentTransactions").addEventListener("click",e=>{const b=e.target.closest(".edit-tx");if(b){const t=getTx(b.dataset.id);if(t)transactionForm(t.type,t);}});
  $("#accountList").addEventListener("click",e=>{const edit=e.target.closest(".edit-account"),adj=e.target.closest(".adjust-account");if(edit)accountForm(getAccount(edit.dataset.id));if(adj)adjustAccount(adj.dataset.id);});
  $("#prevMonth").addEventListener("click",()=>{state.reportDate.setMonth(state.reportDate.getMonth()-1);renderReports();sound();});
  $("#nextMonth").addEventListener("click",()=>{state.reportDate.setMonth(state.reportDate.getMonth()+1);renderReports();sound();});
  $("#exportBtn").addEventListener("click",exportBackup);$("#importBtn").addEventListener("click",()=>$("#restoreFile").click());$("#restoreFile").addEventListener("change",restoreBackup);
  $("#categoryManageBtn").addEventListener("click",categoryManager);
  $("#resetBtn").addEventListener("click",async()=>{if(!confirm("PERINGATAN: semua akun dan transaksi lokal akan dihapus permanen. Sudah membuat backup?"))return;if(!confirm("Yakin ingin menghapus seluruh data FinGlass di perangkat ini?"))return;state.data={accounts:[{id:uid(),name:"Cash",type:"Cash",balance:0}],transactions:[],categories:structuredClone(DEFAULT_CATEGORIES),settings:{theme:"dark",sound:true,privacy:false}};await persist();applyTheme();renderAll();sound("delete");toast("Data lokal telah direset.");});
  document.addEventListener("click",e=>{if(e.target.closest("button")){if(!e.target.closest(".nav-item,.nav-add,.filter-chip,.type-switch button,.icon-btn,.ghost-icon,.primary-btn,.secondary-btn,.danger-btn,.primary-small,.text-button,.setting-action,.mini-icon"))sound();}});
}
function exportBackup(){const payload={app:"FinGlass",version:1,exportedAt:new Date().toISOString(),data:state.data};const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`finglass-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();URL.revokeObjectURL(url);sound("success");toast("Backup berhasil dibuat.");}
async function restoreBackup(e){const file=e.target.files?.[0];e.target.value="";if(!file)return;try{const parsed=JSON.parse(await file.text()),d=parsed.data;if(parsed.app!=="FinGlass"||!d||!Array.isArray(d.accounts)||!Array.isArray(d.transactions)||!d.settings)throw new Error("Format backup tidak dikenali.");if(!confirm("Restore akan mengganti seluruh data FinGlass saat ini. Lanjutkan?"))return;const ids=new Set(d.accounts.map(a=>a.id));for(const t of d.transactions){if(!t.id||!["income","expense","transfer"].includes(t.type)||!Number.isSafeInteger(Number(t.amount))||Number(t.amount)<=0)throw new Error("Ada transaksi tidak valid di file backup.");if(t.type==="transfer"&&(!ids.has(t.fromAccountId)||!ids.has(t.toAccountId)))throw new Error("Referensi akun transfer tidak valid.");if(t.type!=="transfer"&&!ids.has(t.accountId))throw new Error("Referensi akun transaksi tidak valid.");}state.data={...state.data,...d,categories:{...DEFAULT_CATEGORIES,...d.categories},settings:{...state.data.settings,...d.settings}};await persist();applyTheme();renderAll();sound("success");toast("Backup berhasil dipulihkan.");}catch(err){console.error(err);toast("Gagal restore: "+err.message);sound("error");}}
async function registerSW(){if("serviceWorker"in navigator&&location.protocol!=="file:"){try{await navigator.serviceWorker.register("./sw.js");}catch(e){console.warn("Service worker gagal:",e);}}}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();state.pendingInstall=e;$("#installBtn").hidden=false;});
$("#installBtn").addEventListener("click",async()=>{if(!state.pendingInstall)return;state.pendingInstall.prompt();await state.pendingInstall.userChoice;state.pendingInstall=null;$("#installBtn").hidden=true;});
window.addEventListener("appinstalled",()=>toast("FinGlass berhasil dipasang."));
window.addEventListener("online",()=>toast("Koneksi internet tersedia."));
window.addEventListener("offline",()=>toast("Mode offline: data tetap tersimpan di perangkat."));
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#modalBackdrop").hidden)closeModal();});
init();
})();