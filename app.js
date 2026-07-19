/* =========================================================
   Second Thread — Donation & Reuse Platform
   Client-side data layer (localStorage) + UI wiring
   ========================================================= */

const DB_KEY = "secondthread_db_v1";
const SESSION_KEY = "secondthread_session_v1";

function uid(prefix){
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2,7);
}
function nowISO(){ return new Date().toISOString(); }
function fmtDate(iso){
  if(!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString(undefined,{ day:"numeric", month:"short", year:"numeric" }) +
         " · " + d.toLocaleTimeString(undefined,{ hour:"2-digit", minute:"2-digit" });
}

/* ---------------- seed & persistence ---------------- */
function seedDB(){
  const admin = { id: uid("u"), name:"Platform Admin", email:"admin@secondthread.org", password:"admin123", role:"admin", city:"Purnia", phone:"" };

  const ngoUser1 = { id: uid("u"), name:"Hope Care Foundation", email:"contact@hopecare.org", password:"ngo123", role:"ngo", city:"Purnia", phone:"9000000001" };
  const ngoUser2 = { id: uid("u"), name:"Sunrise Orphanage", email:"hello@sunriseorphanage.org", password:"ngo123", role:"ngo", city:"Patna", phone:"9000000002" };
  const ngoUser3 = { id: uid("u"), name:"Warm Hands Shelter", email:"info@warmhands.org", password:"ngo123", role:"ngo", city:"Purnia", phone:"9000000003" };
  const ngoUser4 = { id: uid("u"), name:"New Beginnings Trust", email:"reach@newbeginnings.org", password:"ngo123", role:"ngo", city:"Kishanganj", phone:"9000000004" };

  const ngos = [
    { id: uid("ngo"), userId: ngoUser1.id, name: ngoUser1.name, type:"NGO", city:"Purnia", contact: ngoUser1.phone, verified:true,
      about:"Distributes clothing and daily essentials to low-income families across Purnia district." },
    { id: uid("ngo"), userId: ngoUser2.id, name: ngoUser2.name, type:"Orphanage", city:"Patna", contact: ngoUser2.phone, verified:true,
      about:"Cares for 40 children; accepts clothes, footwear, books and toys." },
    { id: uid("ngo"), userId: ngoUser3.id, name: ngoUser3.name, type:"Shelter", city:"Purnia", contact: ngoUser3.phone, verified:false,
      about:"Emergency night shelter for homeless individuals; needs warm clothing and blankets." },
    { id: uid("ngo"), userId: ngoUser4.id, name: ngoUser4.name, type:"Community group", city:"Kishanganj", contact: ngoUser4.phone, verified:true,
      about:"Runs a weekly community donation drive for flood-affected households." }
  ];

  return {
    users: [admin, ngoUser1, ngoUser2, ngoUser3, ngoUser4],
    ngos,
    donations: [],
    categories: ["Clothes","Footwear","Household Items","Blankets & Bedding","Books","Toys"],
    complaints: []
  };
}

function loadDB(){
  const raw = localStorage.getItem(DB_KEY);
  if(!raw){
    const fresh = seedDB();
    localStorage.setItem(DB_KEY, JSON.stringify(fresh));
    return fresh;
  }
  try{ return JSON.parse(raw); } catch(e){ const fresh = seedDB(); localStorage.setItem(DB_KEY, JSON.stringify(fresh)); return fresh; }
}
function saveDB(db){ localStorage.setItem(DB_KEY, JSON.stringify(db)); }

let DB = loadDB();

function getSession(){
  try{ return JSON.parse(sessionStorage.getItem(SESSION_KEY)); } catch(e){ return null; }
}
function setSession(userId){ sessionStorage.setItem(SESSION_KEY, JSON.stringify({ userId })); }
function clearSession(){ sessionStorage.removeItem(SESSION_KEY); }
function currentUser(){
  const s = getSession();
  if(!s) return null;
  return DB.users.find(u => u.id === s.userId) || null;
}
function currentNgo(){
  const u = currentUser();
  if(!u || u.role !== "ngo") return null;
  return DB.ngos.find(n => n.userId === u.id) || null;
}

/* ---------------- toast ---------------- */
function toast(msg){
  const host = document.getElementById("toastHost");
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  host.appendChild(el);
  setTimeout(()=> el.remove(), 3200);
}

/* ---------------- view / nav switching ---------------- */
function showView(id){
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const target = document.getElementById("view-" + id);
  if(target) target.classList.add("active");
  window.scrollTo(0,0);
}

function refreshTopbar(){
  const actions = document.getElementById("topbarActions");
  const u = currentUser();
  if(!u){
    actions.innerHTML = `
      <button class="btn btn-ghost" data-goto="auth" data-tab="login">Log in</button>
      <button class="btn btn-primary" data-goto="auth" data-tab="register">Get started</button>`;
  } else {
    actions.innerHTML = `
      <span class="link-quiet" style="text-decoration:none;">${escapeHTML(u.name)} · ${u.role}</span>
      <button class="btn btn-ghost" data-action="logout">Log out</button>`;
  }
  wireDynamicButtons(actions);
}

function escapeHTML(str){
  if(str === undefined || str === null) return "";
  return String(str).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
}

function routeToDashboard(user){
  if(!user){ showView("landing"); return; }
  if(user.role === "donor"){ showView("donor"); renderDonorAll(); }
  else if(user.role === "ngo"){ showView("ngo"); renderNgoAll(); }
  else if(user.role === "admin"){ showView("admin"); renderAdminAll(); }
}

/* ---------------- auth actions ---------------- */
function doLogin(email, password){
  const u = DB.users.find(x => x.email.toLowerCase() === email.toLowerCase() && x.password === password);
  if(!u) return { ok:false, error:"That email and password don't match any account." };
  setSession(u.id);
  return { ok:true, user:u };
}

function doRegister(data){
  const exists = DB.users.some(u => u.email.toLowerCase() === data.email.toLowerCase());
  if(exists) return { ok:false, error:"An account with this email already exists." };

  const user = {
    id: uid("u"), name: data.name, email: data.email, password: data.password,
    role: data.role, city: data.city, phone: data.phone, address: ""
  };
  DB.users.push(user);

  if(data.role === "ngo"){
    DB.ngos.push({
      id: uid("ngo"), userId: user.id, name: data.name, type: data.orgType || "NGO",
      city: data.city, contact: data.phone, verified:false, about:""
    });
  }
  saveDB(DB);
  setSession(user.id);
  return { ok:true, user };
}

function doLogout(){
  clearSession();
  showView("landing");
  refreshTopbar();
  toast("Logged out.");
}

/* ============================================================
   DONOR DASHBOARD
   ============================================================ */
function renderDonorAll(){
  const u = currentUser();
  if(!u) return;
  document.getElementById("donorNameLabel").textContent = u.name;
  document.getElementById("donorWelcomeName").textContent = ", " + u.name.split(" ")[0];

  renderDonorOverview(u);
  renderCategorySelect();
  renderUnassignedItems(u);
  renderNgoBrowse(u);
  renderDonorDonations(u);
  fillDonorProfileForm(u);
}

function myDonations(userId){
  return DB.donations.filter(d => d.donorId === userId).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function renderDonorOverview(u){
  const list = myDonations(u.id);
  const total = list.length;
  const completed = list.filter(d => d.status === "completed").length;
  const pending = list.filter(d => d.status === "pending" || d.status === "scheduled").length;
  const withNgo = new Set(list.filter(d=>d.ngoId).map(d=>d.ngoId)).size;

  document.getElementById("donorStats").innerHTML = statCard(total,"Total items listed") +
    statCard(pending,"Awaiting collection") + statCard(completed,"Completed donations") + statCard(withNgo,"NGOs supported");

  const rows = list.slice(0,5);
  const headers = ["Item","NGO","Status","Date"];
  let html = tableHead(headers);
  if (rows.length) {
    html += rows.map(d => `<tr>
        <td>${escapeHTML(d.description)}</td>
        <td>${d.ngoName ? escapeHTML(d.ngoName) : "<em>Not scheduled</em>"}</td>
        <td>${statusPill(d.status)}</td>
        <td>${fmtDate(d.createdAt)}</td>
      </tr>`).join("");
  } else {
    html += emptyRow(4,"No activity yet — list your first item to get started.");
  }
  html += "</tbody></table>";
  document.getElementById("donorRecentTable").innerHTML = html;
}

function statCard(num,label){
  return `<div class="stat-card"><div class="stat-num">${num}</div><div class="stat-label">${label}</div></div>`;
}
function tableHead(cols){
  return `<thead><tr>${cols.map(c=>`<th>${c}</th>`).join("")}</tr></thead><tbody>`;
}
function emptyRow(colspan,msg){
  return `<tr class="empty-row"><td colspan="${colspan}">${msg}</td></tr>`;
}

function statusPill(status){
  const labels = { unassigned:"Not scheduled", pending:"Pending", scheduled:"Scheduled", collected:"Collected", completed:"Completed", rejected:"Declined" };
  return `<span class="status-pill status-${status}">${labels[status] || status}</span>`;
}

function renderCategorySelect(){
  const sel = document.getElementById("itemCategory");
  sel.innerHTML = DB.categories.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("");
}

function renderUnassignedItems(u){
  const items = myDonations(u.id).filter(d => !d.ngoId);
  const headers = ["Category","Description","Qty","Listed on",""];
  let html = tableHead(headers);
  if (items.length) {
    html += items.map(d => `<tr>
        <td>${escapeHTML(d.category)}</td>
        <td>${escapeHTML(d.description)}</td>
        <td>${d.quantity}</td>
        <td>${fmtDate(d.createdAt)}</td>
        <td><button class="btn btn-small btn-outline" data-schedule-item="${d.id}">Schedule pickup</button></td>
      </tr>`).join("");
  } else {
    html += emptyRow(5,"No unassigned items — add one above, or all your items already have a pickup scheduled.");
  }
  html += "</tbody></table>";
  document.getElementById("unassignedItemsTable").innerHTML = html;

  document.querySelectorAll("[data-schedule-item]").forEach(btn => {
    btn.addEventListener("click", () => {
      switchDonorTab("find");
      toast("Choose an NGO below to schedule pickup for this item.");
      pendingScheduleItemId = btn.getAttribute("data-schedule-item");
    });
  });
}

let pendingScheduleItemId = null;

function renderNgoBrowse(u){
  const grid = document.getElementById("ngoBrowseGrid");
  const verified = DB.ngos.filter(n => n.verified);
  grid.innerHTML = verified.length ? verified.map(n => `
    <div class="ngo-card">
      <h3>${escapeHTML(n.name)}</h3>
      <p class="ngo-meta">${escapeHTML(n.type)} · ${escapeHTML(n.city)}</p>
      <p>${n.about ? escapeHTML(n.about) : "Accepts clothes and household items."}</p>
      <button class="btn btn-primary btn-small" data-pick-ngo="${n.id}">Schedule pickup</button>
    </div>
  `).join("") : `<p>No verified NGOs yet — check back soon.</p>`;

  grid.querySelectorAll("[data-pick-ngo]").forEach(btn => {
    btn.addEventListener("click", () => openScheduleFlow(btn.getAttribute("data-pick-ngo"), u));
  });
}

function openScheduleFlow(ngoId, u){
  const unassigned = myDonations(u.id).filter(d => !d.ngoId);
  let itemId = pendingScheduleItemId;

  if(!unassigned.length){
    toast("List an item first, then come back to schedule its pickup.");
    switchDonorTab("list");
    return;
  }
  if(!itemId || !unassigned.some(d => d.id === itemId)){
    itemId = unassigned[0].id;
  }
  const address = prompt("Pickup address for this collection:", u.address || "");
  if(address === null) return;
  const time = prompt("Preferred pickup date & time (e.g. 20 Jul, 4:00 PM):", "");
  if(time === null) return;

  const donation = DB.donations.find(d => d.id === itemId);
  const ngo = DB.ngos.find(n => n.id === ngoId);
  donation.ngoId = ngo.id;
  donation.ngoName = ngo.name;
  donation.pickupAddress = address || "Not specified";
  donation.scheduledTime = time || "Not specified";
  donation.status = "pending";
  donation.history.push({ status:"pending", note:"Pickup requested by donor", timestamp: nowISO() });
  saveDB(DB);
  pendingScheduleItemId = null;
  toast(`Pickup requested with ${ngo.name}.`);
  renderDonorAll();
  switchDonorTab("mine");
}

function renderDonorDonations(u){
  const list = myDonations(u.id);
  const headers = ["Item","NGO","Pickup","Status","Requested",""];
  let html = tableHead(headers);
  if (list.length) {
    html += list.map(d => `<tr>
        <td>${escapeHTML(d.description)}</td>
        <td>${d.ngoName ? escapeHTML(d.ngoName) : "—"}</td>
        <td>${d.scheduledTime ? escapeHTML(d.scheduledTime) : "—"}</td>
        <td>${statusPill(d.status)}</td>
        <td>${fmtDate(d.createdAt)}</td>
        <td>${d.status !== "completed" ? `<button class="btn btn-small btn-ghost" data-complain="${d.id}">Raise issue</button>` : ""}</td>
      </tr>`).join("");
  } else {
    html += emptyRow(6,"No donations yet.");
  }
  html += "</tbody></table>";
  document.getElementById("donorDonationsTable").innerHTML = html;

  document.querySelectorAll("[data-complain]").forEach(btn => {
    btn.addEventListener("click", () => {
      const msg = prompt("Briefly describe the issue with this donation:");
      if(!msg) return;
      DB.complaints.push({ id: uid("c"), donationId: btn.getAttribute("data-complain"), raisedBy: u.name, message: msg, status:"open", createdAt: nowISO() });
      saveDB(DB);
      toast("Complaint submitted to admin.");
    });
  });
}

function fillDonorProfileForm(u){
  document.getElementById("pfName").value = u.name || "";
  document.getElementById("pfPhone").value = u.phone || "";
  document.getElementById("pfEmail").value = u.email || "";
  document.getElementById("pfCity").value = u.city || "";
  document.getElementById("pfAddress").value = u.address || "";
}

function switchDonorTab(tab){
  document.querySelectorAll("[data-donortab]").forEach(b => b.classList.toggle("active", b.getAttribute("data-donortab") === tab));
  document.querySelectorAll("[data-donorpanel]").forEach(p => p.classList.toggle("active", p.getAttribute("data-donorpanel") === tab));
}

/* ============================================================
   NGO DASHBOARD
   ============================================================ */
function renderNgoAll(){
  const ngo = currentNgo();
  const u = currentUser();
  if(!ngo || !u) return;
  document.getElementById("ngoNameLabel").textContent = ngo.name;
  const badge = document.getElementById("ngoVerifyBadge");
  badge.textContent = ngo.verified ? "Verified" : "Pending verification";
  badge.className = "verify-badge " + (ngo.verified ? "verified" : "pending");

  renderNgoStats(ngo);
  renderNgoRequests(ngo);
  renderNgoCollections(ngo);
  fillNgoProfileForm(ngo);
}

function ngoDonations(ngoId){
  return DB.donations.filter(d => d.ngoId === ngoId).sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function renderNgoStats(ngo){
  const list = ngoDonations(ngo.id);
  const pending = list.filter(d => d.status === "pending").length;
  const scheduled = list.filter(d => d.status === "scheduled").length;
  const collected = list.filter(d => d.status === "collected").length;
  const completed = list.filter(d => d.status === "completed").length;
  document.getElementById("ngoStats").innerHTML = statCard(pending,"New requests") + statCard(scheduled,"Scheduled") +
    statCard(collected,"Awaiting distribution") + statCard(completed,"Completed");
}

function renderNgoRequests(ngo){
  const list = ngoDonations(ngo.id).filter(d => d.status === "pending");
  const headers = ["Item","Donor","Pickup address","Preferred time",""];
  let html = tableHead(headers);
  if (list.length) {
    html += list.map(d => `<tr>
        <td>${escapeHTML(d.description)} <br><span class="ngo-meta">${escapeHTML(d.category)} · qty ${d.quantity}</span></td>
        <td>${escapeHTML(donorNameById(d.donorId))}</td>
        <td>${escapeHTML(d.pickupAddress)}</td>
        <td>${escapeHTML(d.scheduledTime)}</td>
        <td class="row-actions">
          <button class="btn btn-small btn-primary" data-accept="${d.id}">Accept &amp; schedule</button>
          <button class="btn btn-small btn-ghost" data-decline="${d.id}">Decline</button>
        </td>
      </tr>`).join("");
  } else {
    html += emptyRow(5,"No new requests right now.");
  }
  html += "</tbody></table>";
  document.getElementById("ngoRequestsTable").innerHTML = html;

  document.querySelectorAll("[data-accept]").forEach(btn => btn.addEventListener("click", () => updateDonationStatus(btn.getAttribute("data-accept"), "scheduled", "Accepted by NGO, pickup scheduled")));
  document.querySelectorAll("[data-decline]").forEach(btn => btn.addEventListener("click", () => updateDonationStatus(btn.getAttribute("data-decline"), "rejected", "Declined by NGO")));
}

function donorNameById(id){
  const u = DB.users.find(x => x.id === id);
  return u ? u.name : "Unknown donor";
}

function renderNgoCollections(ngo){
  const list = ngoDonations(ngo.id).filter(d => ["scheduled","collected","completed"].includes(d.status));
  const headers = ["Item","Donor","Status","Updated",""];
  let html = tableHead(headers);
  if (list.length) {
    html += list.map(d => `<tr>
        <td>${escapeHTML(d.description)}</td>
        <td>${escapeHTML(donorNameById(d.donorId))}</td>
        <td>${statusPill(d.status)}</td>
        <td>${fmtDate(d.history[d.history.length-1].timestamp)}</td>
        <td class="row-actions">
          ${d.status === "scheduled" ? `<button class="btn btn-small btn-primary" data-collect="${d.id}">Mark collected</button>` : ""}
          ${d.status === "collected" ? `<button class="btn btn-small btn-primary" data-complete="${d.id}">Mark distributed</button>` : ""}
        </td>
      </tr>`).join("");
  } else {
    html += emptyRow(5,"Nothing scheduled yet.");
  }
  html += "</tbody></table>";
  document.getElementById("ngoCollectionsTable").innerHTML = html;

  document.querySelectorAll("[data-collect]").forEach(btn => btn.addEventListener("click", () => updateDonationStatus(btn.getAttribute("data-collect"), "collected", "Item collected from donor")));
  document.querySelectorAll("[data-complete]").forEach(btn => btn.addEventListener("click", () => updateDonationStatus(btn.getAttribute("data-complete"), "completed", "Item distributed to beneficiary")));
}

function updateDonationStatus(id, status, note){
  const d = DB.donations.find(x => x.id === id);
  if(!d) return;
  d.status = status;
  d.history.push({ status, note, timestamp: nowISO() });
  saveDB(DB);
  toast("Status updated to \"" + status + "\".");
  renderNgoAll();
}

function fillNgoProfileForm(ngo){
  document.getElementById("npName").value = ngo.name || "";
  document.getElementById("npType").value = ngo.type || "NGO";
  document.getElementById("npPhone").value = ngo.contact || "";
  document.getElementById("npCity").value = ngo.city || "";
  document.getElementById("npAbout").value = ngo.about || "";
}

function switchNgoTab(tab){
  document.querySelectorAll("[data-ngotab]").forEach(b => b.classList.toggle("active", b.getAttribute("data-ngotab") === tab));
  document.querySelectorAll("[data-ngopanel]").forEach(p => p.classList.toggle("active", p.getAttribute("data-ngopanel") === tab));
}

/* ============================================================
   ADMIN DASHBOARD
   ============================================================ */
function renderAdminAll(){
  renderAdminStats();
  renderAdminNgoTable();
  renderAdminDonationsTable();
  renderCategoryChips();
  renderAdminComplaints();
}

function renderAdminStats(){
  const donorCount = DB.users.filter(u => u.role === "donor").length;
  const ngoCount = DB.ngos.length;
  const verifiedNgoCount = DB.ngos.filter(n => n.verified).length;
  const totalDonations = DB.donations.length;
  const completed = DB.donations.filter(d => d.status === "completed").length;
  const repeatDonors = (() => {
    const counts = {};
    DB.donations.forEach(d => counts[d.donorId] = (counts[d.donorId]||0)+1);
    return Object.values(counts).filter(c => c > 1).length;
  })();

  document.getElementById("adminStats").innerHTML =
    statCard(donorCount,"Registered donors") +
    statCard(`${verifiedNgoCount}/${ngoCount}`,"Verified NGOs") +
    statCard(totalDonations,"Total donations") +
    statCard(completed,"Completed") +
    statCard(repeatDonors,"Repeat donors") +
    statCard(DB.complaints.filter(c=>c.status==="open").length,"Open complaints");
}

function renderAdminNgoTable(){
  const headers = ["Organisation","Type","City","Status",""];
  let html = tableHead(headers);
  if (DB.ngos.length) {
    html += DB.ngos.map(n => `<tr>
        <td>${escapeHTML(n.name)}</td>
        <td>${escapeHTML(n.type)}</td>
        <td>${escapeHTML(n.city)}</td>
        <td><span class="verify-badge ${n.verified?"verified":"pending"}" style="margin:0;">${n.verified?"Verified":"Pending"}</span></td>
        <td>${n.verified
            ? `<button class="btn btn-small btn-ghost" data-unverify="${n.id}">Revoke</button>`
            : `<button class="btn btn-small btn-primary" data-verify="${n.id}">Verify</button>`}</td>
      </tr>`).join("");
  } else {
    html += emptyRow(5,"No NGOs registered yet.");
  }
  html += "</tbody></table>";
  document.getElementById("adminNgoTable").innerHTML = html;

  document.querySelectorAll("[data-verify]").forEach(btn => btn.addEventListener("click", () => setNgoVerified(btn.getAttribute("data-verify"), true)));
  document.querySelectorAll("[data-unverify]").forEach(btn => btn.addEventListener("click", () => setNgoVerified(btn.getAttribute("data-unverify"), false)));
}

function setNgoVerified(id, val){
  const n = DB.ngos.find(x => x.id === id);
  if(!n) return;
  n.verified = val;
  saveDB(DB);
  toast(val ? `${n.name} verified.` : `${n.name} verification revoked.`);
  renderAdminAll();
}

function renderAdminDonationsTable(){
  const list = [...DB.donations].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  const headers = ["Donor","Item","NGO","Status","Requested"];
  let html = tableHead(headers);
  if (list.length) {
    html += list.map(d => `<tr>
        <td>${escapeHTML(donorNameById(d.donorId))}</td>
        <td>${escapeHTML(d.description)}</td>
        <td>${d.ngoName ? escapeHTML(d.ngoName) : "—"}</td>
        <td>${statusPill(d.status)}</td>
        <td>${fmtDate(d.createdAt)}</td>
      </tr>`).join("");
  } else {
    html += emptyRow(5,"No donations logged yet.");
  }
  html += "</tbody></table>";
  document.getElementById("adminDonationsTable").innerHTML = html;
}

function renderCategoryChips(){
  const wrap = document.getElementById("categoryChips");
  wrap.innerHTML = DB.categories.map(c => `<span class="cat-chip">${escapeHTML(c)} <button data-remove-cat="${escapeHTML(c)}" title="Remove">&times;</button></span>`).join("");
  wrap.querySelectorAll("[data-remove-cat]").forEach(btn => btn.addEventListener("click", () => {
    DB.categories = DB.categories.filter(c => c !== btn.getAttribute("data-remove-cat"));
    saveDB(DB);
    renderCategoryChips();
    toast("Category removed.");
  }));
}

function renderAdminComplaints(){
  const list = [...DB.complaints].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));
  const headers = ["Raised by","Message","Status","Date",""];
  let html = tableHead(headers);
  if (list.length) {
    html += list.map(c => `<tr>
        <td>${escapeHTML(c.raisedBy)}</td>
        <td>${escapeHTML(c.message)}</td>
        <td><span class="status-pill status-${c.status}">${c.status === "open" ? "Open" : "Resolved"}</span></td>
        <td>${fmtDate(c.createdAt)}</td>
        <td>${c.status === "open" ? `<button class="btn btn-small btn-primary" data-resolve="${c.id}">Mark resolved</button>` : ""}</td>
      </tr>`).join("");
  } else {
    html += emptyRow(5,"No complaints filed.");
  }
  html += "</tbody></table>";
  document.getElementById("adminComplaintsTable").innerHTML = html;

  document.querySelectorAll("[data-resolve]").forEach(btn => btn.addEventListener("click", () => {
    const c = DB.complaints.find(x => x.id === btn.getAttribute("data-resolve"));
    c.status = "resolved";
    saveDB(DB);
    renderAdminComplaints();
    renderAdminStats();
    toast("Complaint marked resolved.");
  }));
}

function switchAdminTab(tab){
  document.querySelectorAll("[data-admintab]").forEach(b => b.classList.toggle("active", b.getAttribute("data-admintab") === tab));
  document.querySelectorAll("[data-adminpanel]").forEach(p => p.classList.toggle("active", p.getAttribute("data-adminpanel") === tab));
}

/* ============================================================
   EVENT WIRING
   ============================================================ */
function wireDynamicButtons(scope){
  scope.querySelectorAll("[data-goto]").forEach(btn => {
    btn.addEventListener("click", () => {
      const dest = btn.getAttribute("data-goto");
      if(dest === "auth"){
        showView("auth");
        const tab = btn.getAttribute("data-tab") || "login";
        setAuthTab(tab);
        const role = btn.getAttribute("data-role");
        if(role === "ngo" && tab === "register") setRegisterRole("ngo");
        if(role === "donor" && tab === "register") setRegisterRole("donor");
      } else {
        showView(dest);
        const anchor = btn.getAttribute("data-anchor");
        if(anchor){ setTimeout(()=> document.getElementById(anchor)?.scrollIntoView({behavior:"smooth"}), 60); }
      }
    });
  });
  scope.querySelectorAll("[data-action='logout']").forEach(btn => btn.addEventListener("click", doLogout));
}

function setAuthTab(tab){
  document.querySelectorAll("[data-authtab]").forEach(b => b.classList.toggle("active", b.getAttribute("data-authtab") === tab));
  document.querySelectorAll("[data-authpanel]").forEach(p => p.classList.toggle("active", p.getAttribute("data-authpanel") === tab));
  document.getElementById("loginError").textContent = "";
  document.getElementById("registerError").textContent = "";
}

function setRegisterRole(role){
  document.querySelectorAll("[data-regrole]").forEach(b => b.classList.toggle("active", b.getAttribute("data-regrole") === role));
  document.getElementById("regOrgTypeWrap").style.display = role === "ngo" ? "flex" : "none";
  document.getElementById("regNameLabel").textContent = role === "ngo" ? "Organisation name" : "Full name";
  document.getElementById("ngoNotice").style.display = role === "ngo" ? "block" : "none";
}

document.addEventListener("DOMContentLoaded", () => {
  wireDynamicButtons(document);
  refreshTopbar();

  // resume session
  const u = currentUser();
  if(u){ routeToDashboard(u); }

  /* ---- auth tabs ---- */
  document.querySelectorAll("[data-authtab]").forEach(b => b.addEventListener("click", () => setAuthTab(b.getAttribute("data-authtab"))));
  document.querySelectorAll("[data-regrole]").forEach(b => b.addEventListener("click", () => setRegisterRole(b.getAttribute("data-regrole"))));

  /* ---- login ---- */
  document.getElementById("loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const res = doLogin(email, password);
    if(!res.ok){ document.getElementById("loginError").textContent = res.error; return; }
    refreshTopbar();
    routeToDashboard(res.user);
    toast(`Welcome back, ${res.user.name.split(" ")[0]}.`);
    e.target.reset();
  });

  /* ---- register ---- */
  document.getElementById("registerForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const role = document.querySelector("[data-regrole].active").getAttribute("data-regrole");
    const data = {
      role,
      name: document.getElementById("regName").value.trim(),
      orgType: document.getElementById("regOrgType").value,
      email: document.getElementById("regEmail").value.trim(),
      phone: document.getElementById("regPhone").value.trim(),
      city: document.getElementById("regCity").value.trim(),
      password: document.getElementById("regPassword").value
    };
    const res = doRegister(data);
    if(!res.ok){ document.getElementById("registerError").textContent = res.error; return; }
    refreshTopbar();
    routeToDashboard(res.user);
    toast(role === "ngo" ? "Organisation registered — pending admin verification." : "Account created — welcome!");
    e.target.reset();
    setRegisterRole("donor");
  });

  /* ---- donor tabs ---- */
  document.querySelectorAll("[data-donortab]").forEach(b => b.addEventListener("click", () => switchDonorTab(b.getAttribute("data-donortab"))));

  /* ---- list item form ---- */
  document.getElementById("listItemForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const u = currentUser();
    if(!u) return;
    const category = document.getElementById("itemCategory").value;
    const quantity = parseInt(document.getElementById("itemQuantity").value, 10) || 1;
    const description = document.getElementById("itemDescription").value.trim();
    if(!description) return;

    DB.donations.push({
      id: uid("d"), donorId: u.id, category, quantity, description,
      ngoId:null, ngoName:null, pickupAddress:null, scheduledTime:null,
      status:"unassigned", createdAt: nowISO(),
      history:[{ status:"unassigned", note:"Item listed by donor", timestamp: nowISO() }]
    });
    saveDB(DB);
    toast("Item added. Now find an NGO to schedule pickup.");
    e.target.reset();
    document.getElementById("itemQuantity").value = 1;
    renderDonorAll();
  });

  /* ---- donor profile form ---- */
  document.getElementById("donorProfileForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const u = currentUser();
    if(!u) return;
    u.name = document.getElementById("pfName").value.trim() || u.name;
    u.phone = document.getElementById("pfPhone").value.trim();
    u.city = document.getElementById("pfCity").value.trim();
    u.address = document.getElementById("pfAddress").value.trim();
    saveDB(DB);
    document.getElementById("donorNameLabel").textContent = u.name;
    refreshTopbar();
    toast("Profile saved.");
  });

  /* ---- ngo tabs ---- */
  document.querySelectorAll("[data-ngotab]").forEach(b => b.addEventListener("click", () => switchNgoTab(b.getAttribute("data-ngotab"))));

  /* ---- ngo profile form ---- */
  document.getElementById("ngoProfileForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const ngo = currentNgo();
    if(!ngo) return;
    ngo.name = document.getElementById("npName").value.trim() || ngo.name;
    ngo.type = document.getElementById("npType").value;
    ngo.contact = document.getElementById("npPhone").value.trim();
    ngo.city = document.getElementById("npCity").value.trim();
    ngo.about = document.getElementById("npAbout").value.trim();
    saveDB(DB);
    document.getElementById("ngoNameLabel").textContent = ngo.name;
    refreshTopbar();
    toast("Organisation profile saved.");
  });

  /* ---- admin tabs ---- */
  document.querySelectorAll("[data-admintab]").forEach(b => b.addEventListener("click", () => switchAdminTab(b.getAttribute("data-admintab"))));

  /* ---- add category ---- */
  document.getElementById("addCategoryForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("newCategoryInput");
    const val = input.value.trim();
    if(!val) return;
    if(!DB.categories.includes(val)) DB.categories.push(val);
    saveDB(DB);
    input.value = "";
    renderCategoryChips();
    toast("Category added.");
  });
});