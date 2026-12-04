const $ = (s) => document.querySelector(s);
const views = ["loginView","studentView"];
let currentUser = null, dashboardData = null, adminData = null;
const deviceId = (() => {
  let id = localStorage.getItem("robotik_device_id");
  if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : "dev-" + Math.random().toString(36).slice(2) + Date.now()); localStorage.setItem("robotik_device_id", id); }
  return id;
})();
async function api(url, options={}) {
  const res = await fetch(url, { credentials:"same-origin", headers:{"Content-Type":"application/json", ...(options.headers||{})}, ...options });
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
  return data;
}
function showModal(title, message) { $("#modalTitle").textContent=title; $("#modalText").textContent=message; $("#modal").classList.remove("hidden"); }
function showToast() { const t=$("#toast"); t.classList.add("show"); setTimeout(()=>t.classList.remove("show"),2800); }
function showLogin() { $("#loginView").classList.remove("hidden"); $("#studentView").classList.add("hidden"); }
function showStudent() { $("#loginView").classList.add("hidden"); $("#studentView").classList.remove("hidden"); }
function showPage(page) {
  ["homePage","attendancePage","adminPage"].forEach(id=>$("#"+id).classList.add("hidden"));
  $("#"+page+"Page").classList.remove("hidden");
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.page===page));
}
const DAY_NAMES = {Mon:"Senin",Tue:"Selasa",Wed:"Rabu",Thu:"Kamis",Fri:"Jumat",Sat:"Sabtu",Sun:"Minggu"};
function dayNames(days) { return (days||[]).map(d=>DAY_NAMES[d]||d).join(", ") || "belum ditentukan"; }
function dateText(date) { return new Intl.DateTimeFormat("id-ID",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}).format(new Date(date+"T12:00:00+07:00")); }
async function loadDashboard() {
  dashboardData = await api("/api/dashboard");
  currentUser = dashboardData.user;
  $("#studentName").textContent=currentUser.name;
  $("#studentClass").textContent=currentUser.className;
  $("#activityTitle").textContent=dashboardData.activityTitle;
  $("#materialText").textContent=dashboardData.material;
  $("#todayLabel").textContent=dateText(dashboardData.attendanceDate);
  $("#statusText").textContent=dashboardData.attended?"Sudah hadir":"Belum absen";
  $("#statusIcon").textContent=dashboardData.attended?"✓":"◷";
  $("#statusCaption").textContent=dashboardData.attended?"Terima kasih sudah mengikuti kegiatan.":dashboardData.attendanceOpen?"Absensi sedang dibuka. Yuk isi tanggapanmu!":`Jadwal absensi ${dayNames(dashboardData.attendanceDays)}, ${dashboardData.attendanceStart}–${dashboardData.attendanceEnd} WIB.`;
  $("#navDot").style.display=dashboardData.attendanceOpen&&!dashboardData.attended?"block":"none";
  $("#attendanceStatus").textContent=dashboardData.attended?"Kamu sudah absen!":dashboardData.attendanceOpen?"Absensi sedang dibuka":"Absensi belum tersedia";
  $("#attendanceHint").textContent=dashboardData.attended?"Absensi untuk jadwal ini sudah tercatat.":dashboardData.attendanceOpen?"Isi tanggapanmu lalu kirim untuk menyelesaikan absensi.":`Absensi tersedia pada ${dayNames(dashboardData.attendanceDays)} pukul ${dashboardData.attendanceStart}–${dashboardData.attendanceEnd} WIB.`;
  $("#responseInput").disabled=dashboardData.attended||!dashboardData.attendanceOpen;
  $("#submitAttendance").disabled=dashboardData.attended||!dashboardData.attendanceOpen;
  $("#submitAttendance").style.opacity=$("#submitAttendance").disabled?".5":"1";
  if(dashboardData.attended) $("#responseInput").value=dashboardData.attendance.response;
  $("#locationStatus").textContent = dashboardData.attended ? "Lokasi sudah diverifikasi saat absensi tercatat." : `Aktifkan GPS. Maksimal akurasi ${dashboardData.geofence.maxAccuracyMeters} meter; radius ${dashboardData.geofence.radiusMeters} meter.`;
  showStudent(); showPage("home");
  if(currentUser.role==="admin") { await loadAdmin(); showPage("admin"); document.querySelectorAll(".nav-item").forEach(b=>b.style.display="none"); }
}
async function loadAdmin() {
  adminData=await api("/api/admin/overview");
  const students=adminData.students;
  $("#totalStudents").textContent=students.length;
  $("#todayCount").textContent=adminData.todayCount;
  $("#boundCount").textContent=students.filter(s=>s.deviceBound).length;
  const f=$("#settingsForm");
  for(const k of ["activity_title","material","attendance_start","attendance_end"]) f.elements[k].value=adminData.settings[k];
  f.elements.attendance_enabled.checked=adminData.settings.attendance_enabled==="1";
  const activeDays=(adminData.settings.attendance_days||"Sat").split(",");
  f.querySelectorAll('input[name="attendance_day"]').forEach(input=>input.checked=activeDays.includes(input.value));
  $("#studentsTable").innerHTML=students.map(s=>`<tr><td><b>${escapeHtml(s.name)}</b><br><small>@${escapeHtml(s.username)}</small></td><td>${escapeHtml(s.class_name)}</td><td class="${s.deviceBound?'device-on':'device-off'}">${s.deviceBound?'Terikat':'Belum terikat'}</td><td>${s.deviceBound?`<button data-reset="${s.id}">Reset perangkat</button>`:"—"} <button data-delete="${s.id}">Hapus</button></td></tr>`).join("")||'<tr><td colspan="4">Belum ada siswa.</td></tr>';
  $("#recordsTable").innerHTML=adminData.records.map(r=>`<tr><td>${escapeHtml(r.session_date)}</td><td>${escapeHtml(r.name)}</td><td>${escapeHtml(r.class_name)}</td><td>${escapeHtml(r.response)}</td></tr>`).join("")||'<tr><td colspan="4">Belum ada catatan absensi.</td></tr>';
  const latest=adminData.latestMaterialChange;
  $("#materialUpdated").textContent=latest ? `Terakhir diubah oleh admin ${latest.changed_by_name} pada ${formatJakarta(latest.created_at)}.` : "Belum ada perubahan materi yang tercatat.";
  $("#adminsTable").innerHTML=(adminData.admins||[]).map(a=>`<tr><td><b>${escapeHtml(a.name)}</b>${a.id===currentUser.id?'<br><small>Akun Anda</small>':''}</td><td>${escapeHtml(a.username)}</td><td>${a.id===currentUser.id?'—':`<button data-delete-admin="${a.id}">Hapus admin</button>`}</td></tr>`).join("")||'<tr><td colspan="3">Belum ada admin.</td></tr>';
  $("#materialHistoryTable").innerHTML=(adminData.materialHistory||[]).map(h=>`<tr><td>${formatJakarta(h.created_at)}</td><td>${escapeHtml(h.changed_by_name)}</td><td>${h.setting_key==='material'?'Materi':'Judul kegiatan'}</td><td><small>Sebelumnya:</small> ${escapeHtml(h.old_value||'—')}<br><small>Menjadi:</small> ${escapeHtml(h.new_value)}</td></tr>`).join("")||'<tr><td colspan="4">Belum ada riwayat perubahan.</td></tr>';
}
function formatJakarta(value){return new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23",timeZone:"Asia/Jakarta"}).format(new Date(value))+" WIB";}
function escapeHtml(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
$("#loginForm").addEventListener("submit",async e=>{
  e.preventDefault(); $("#loginError").textContent="";
  const form=e.currentTarget;
  const fd=new FormData(form);
  try { await api("/api/login",{method:"POST",body:JSON.stringify({username:fd.get("username"),password:fd.get("password"),deviceId,rememberMe:fd.get("rememberMe")==="on"})}); form.reset(); await loadDashboard(); }
  catch(err){$("#loginError").textContent=err.message;}
});
$("#logoutBtn").addEventListener("click",async()=>{try{await api("/api/logout",{method:"POST"});}catch{} currentUser=null;showLogin();});
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>showPage(b.dataset.page)));
$("#goAttendance").addEventListener("click",()=>showPage("attendance"));
$("#backHome").addEventListener("click",()=>showPage("home"));
$("#responseInput").addEventListener("input",()=>$("#charCount").textContent=$("#responseInput").value.length+"/500");
$("#attendanceForm").addEventListener("submit",async e=>{
  e.preventDefault(); $("#attendanceError").textContent="";
  const submit = $("#submitAttendance");
  if (!navigator.geolocation) { $("#attendanceError").textContent="Browser ini tidak mendukung GPS. Gunakan Chrome atau Safari terbaru."; return; }
  submit.disabled = true; submit.textContent = "Memeriksa GPS…";
  $("#locationStatus").textContent = "Meminta izin lokasi perangkat. Pastikan GPS aktif.";
  navigator.geolocation.getCurrentPosition(async position => {
    const { latitude, longitude, accuracy } = position.coords;
    $("#locationStatus").textContent = `GPS ditemukan · akurasi ±${Math.round(accuracy)} meter. Memvalidasi lokasi…`;
    try {
      await api("/api/attendance",{method:"POST",body:JSON.stringify({response:$("#responseInput").value,latitude,longitude,accuracy})});
      showToast(); await loadDashboard(); showPage("home");
    } catch(err) { $("#attendanceError").textContent=err.message; $("#locationStatus").textContent="Lokasi belum memenuhi syarat absensi."; }
    finally { submit.disabled = dashboardData?.attended || !dashboardData?.attendanceOpen; submit.innerHTML = "Verifikasi lokasi &amp; kirim <span>↗</span>"; }
  }, error => {
    const messages = {1:"Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini.",2:"Lokasi belum dapat ditemukan. Periksa GPS dan coba lagi.",3:"Pencarian lokasi terlalu lama. Silakan coba kembali."};
    $("#attendanceError").textContent = messages[error.code] || "Gagal membaca lokasi perangkat.";
    $("#locationStatus").textContent = "GPS belum berhasil diverifikasi.";
    submit.disabled = false; submit.innerHTML = "Verifikasi lokasi &amp; kirim <span>↗</span>";
  }, { enableHighAccuracy:true, timeout:20000, maximumAge:0 });
});
$("#modalClose").addEventListener("click",()=>$("#modal").classList.add("hidden"));
$("#settingsForm").addEventListener("submit",async e=>{
  e.preventDefault(); const f=e.currentTarget;
  const payload=Object.fromEntries(new FormData(f).entries()); payload.attendance_enabled=f.elements.attendance_enabled.checked; payload.attendance_days=[...f.querySelectorAll('input[name="attendance_day"]:checked')].map(input=>input.value);
  try{await api("/api/admin/settings",{method:"PUT",body:JSON.stringify(payload)});showModal("Pengaturan tersimpan","Informasi kegiatan, hari, dan jam absensi berhasil diperbarui.");await loadAdmin();}
  catch(err){showModal("Belum berhasil",err.message);}
});
$("#adminPasswordForm").addEventListener("submit",async e=>{
  e.preventDefault(); const form=e.currentTarget; const p=Object.fromEntries(new FormData(form).entries());
  const msg=$("#adminPasswordMessage"); msg.textContent="";
  try { await api("/api/admin/password",{method:"POST",body:JSON.stringify(p)}); form.reset(); msg.textContent="Password administrator berhasil diperbarui."; }
  catch(err) { msg.textContent=err.message; }
});
$("#studentForm").addEventListener("submit",async e=>{
  e.preventDefault();const form=e.currentTarget;const p=Object.fromEntries(new FormData(form).entries());
  try{await api("/api/admin/students",{method:"POST",body:JSON.stringify(p)});form.reset();await loadAdmin();showModal("Akun dibuat","Akun siswa berhasil ditambahkan.");}
  catch(err){showModal("Gagal membuat akun",err.message);}
});
$("#adminCreateForm").addEventListener("submit",async e=>{
  e.preventDefault(); const form=e.currentTarget; const payload=Object.fromEntries(new FormData(form).entries());
  try{await api("/api/admin/admins",{method:"POST",body:JSON.stringify(payload)});form.reset();await loadAdmin();showModal("Admin dibuat","Akun administrator baru berhasil dibuat dan memiliki hak akses yang sama.");}
  catch(err){showModal("Gagal membuat admin",err.message);}
});
$("#adminsTable").addEventListener("click",async e=>{
  const id=e.target.dataset.deleteAdmin;
  if(id && confirm("Hapus akun administrator ini? Akun tersebut tidak dapat login lagi.")){
    try{await api(`/api/admin/admins/${id}`,{method:"DELETE"});await loadAdmin();showModal("Admin dihapus","Akun administrator berhasil dihapus.");}
    catch(err){showModal("Gagal menghapus admin",err.message);}
  }
});
document.addEventListener("click",e=>{
  const button=e.target.closest(".password-toggle");
  if(!button)return;
  const input=button.parentElement.querySelector("input");
  const visible=input.type==="password";
  input.type=visible?"text":"password";
  button.setAttribute("aria-pressed",String(visible));
  button.setAttribute("aria-label",visible?"Sembunyikan password":"Tampilkan password");
  button.textContent=visible?"⊘":"◉";
});
$("#studentsTable").addEventListener("click",async e=>{
  const reset=e.target.dataset.reset, del=e.target.dataset.delete;
  if(reset && confirm("Reset ikatan perangkat siswa ini? Perangkat lama tidak akan bisa login lagi.")){
    try{await api(`/api/admin/students/${reset}/reset-device`,{method:"POST"});await loadAdmin();}catch(err){showModal("Gagal",err.message);}
  }
  if(del && confirm("Hapus akun siswa dan seluruh riwayat absensinya?")){
    try{await api(`/api/admin/students/${del}`,{method:"DELETE"});await loadAdmin();}catch(err){showModal("Gagal",err.message);}
  }
});
(async()=>{try{await loadDashboard();}catch{showLogin();}})();

if ("serviceWorker" in navigator) { window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {})); }
