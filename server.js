require("dotenv").config();
const express = require("express");
const session = require("express-session");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");

const app = express();
console.log("=== DIAGNOSTIK RAILWAY ===");
console.log("__dirname:", __dirname);
console.log("DATA_DIR:", process.env.DATA_DIR);
console.log("Public folder:", path.join(__dirname, "public"));
console.log(
  "Index HTML exists:",
  fs.existsSync(path.join(__dirname, "public", "index.html"))
);
console.log("==========================");
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
const PORT = process.env.PORT || 3000;
if (process.env.NODE_ENV === "production") {
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) throw new Error("SESSION_SECRET wajib diisi minimal 32 karakter pada production.");
  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12) throw new Error("ADMIN_PASSWORD wajib diisi minimal 12 karakter pada production.");
}
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, "robotik.sqlite"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

// Session store berbasis better-sqlite3 agar sesi persisten tanpa driver sqlite3 tambahan.
db.exec(`CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expires INTEGER NOT NULL)`);
class BetterSqliteSessionStore extends session.Store {
  constructor(database) { super(); this.db = database; }
  get(sid, callback) {
    try {
      const row = this.db.prepare("SELECT sess, expires FROM sessions WHERE sid=?").get(sid);
      if (!row) return callback(null, null);
      if (row.expires <= Date.now()) { this.destroy(sid, () => {}); return callback(null, null); }
      callback(null, JSON.parse(row.sess));
    } catch (err) { callback(err); }
  }
  set(sid, sess, callback = () => {}) {
    try {
      const expires = sess.cookie?.expires ? new Date(sess.cookie.expires).getTime() : Date.now() + 24 * 60 * 60 * 1000;
      this.db.prepare("INSERT INTO sessions(sid,sess,expires) VALUES(?,?,?) ON CONFLICT(sid) DO UPDATE SET sess=excluded.sess, expires=excluded.expires")
        .run(sid, JSON.stringify(sess), expires);
      callback(null);
    } catch (err) { callback(err); }
  }
  destroy(sid, callback = () => {}) {
    try { this.db.prepare("DELETE FROM sessions WHERE sid=?").run(sid); callback(null); }
    catch (err) { callback(err); }
  }
  touch(sid, sess, callback = () => {}) { this.set(sid, sess, callback); }
}

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 username TEXT NOT NULL UNIQUE,
 name TEXT NOT NULL,
 class_name TEXT NOT NULL,
 password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'student',
 device_id TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (
 key TEXT PRIMARY KEY,
 value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS admin_audit (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 setting_key TEXT NOT NULL,
 old_value TEXT,
 new_value TEXT NOT NULL,
 changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
 changed_by_name TEXT NOT NULL,
 created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attendance (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id INTEGER NOT NULL REFERENCES users(id),
 session_date TEXT NOT NULL,
 response TEXT NOT NULL,
 latitude REAL,
 longitude REAL,
 accuracy REAL,
 created_at TEXT NOT NULL,
 UNIQUE(user_id, session_date)
);
`);
// Geofence tetap di sisi server agar koordinat/radius tidak bisa diubah dari browser.
const GEOFENCE = Object.freeze({ latitude: -7.660881720029, longitude: 109.100072068787, radiusMeters: 100, maxAccuracyMeters: 50 });
// Migrasi aman untuk database yang dibuat oleh versi sebelumnya.
const attendanceColumns = db.prepare("PRAGMA table_info(attendance)").all().map(c => c.name);
for (const [name, type] of [["latitude", "REAL"], ["longitude", "REAL"], ["accuracy", "REAL"]]) {
  if (!attendanceColumns.includes(name)) db.exec(`ALTER TABLE attendance ADD COLUMN ${name} ${type}`);
}
const defaults = {
  activity_title: "Rutinan Ekstrakurikuler Robotik",
  material: "Materi kegiatan akan diumumkan oleh admin.",
  attendance_start: "12:00",
  attendance_end: "23:00",
  attendance_enabled: "1",
  attendance_days: "Sat"
};
for (const [key, value] of Object.entries(defaults)) {
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES(?,?)").run(key, value);
}

// Buat akun cadangan hanya ketika database benar-benar belum memiliki admin.
// Akun utama yang sudah disiapkan melalui scripts/setup-owner.js tidak akan ditimpa.
const adminCount = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin'").get().n;
if (adminCount === 0) {
  const adminUser = process.env.ADMIN_USERNAME || "admin";
  const adminPass = process.env.ADMIN_PASSWORD || "GantiPasswordAdmin123!";
  const hash = bcrypt.hashSync(adminPass, 12);
  db.prepare("INSERT INTO users(username,name,class_name,password_hash,role) VALUES(?,?,?,?, 'admin')")
    .run(adminUser, "Administrator", "Pengelola", hash);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(session({
  store: new BetterSqliteSessionStore(db),
  secret: process.env.SESSION_SECRET || "local-development-only-change-before-deploy-123456",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });
const getSetting = (key) => db.prepare("SELECT value FROM settings WHERE key=?").get(key)?.value ?? "";
const setSetting = (key, value) => db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(key, String(value));
const jakartaParts = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", weekday: "short"
  }).formatToParts(new Date());
  return Object.fromEntries(parts.map(p => [p.type, p.value]));
};
const currentSessionDate = () => {
  const p = jakartaParts();
  return `${p.year}-${p.month}-${p.day}`;
};
const attendanceWindow = () => {
  const p = jakartaParts();
  const minutes = Number(p.hour) * 60 + Number(p.minute);
  const [sh, sm] = getSetting("attendance_start").split(":").map(Number);
  const [eh, em] = getSetting("attendance_end").split(":").map(Number);
  const activeDays = getSetting("attendance_days").split(",").filter(Boolean);
  return getSetting("attendance_enabled") === "1" && activeDays.includes(p.weekday) &&
    minutes >= sh * 60 + sm && minutes <= eh * 60 + em;
};
const publicUser = (u) => ({ id: u.id, username: u.username, name: u.name, className: u.class_name, role: u.role });

function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Silakan login terlebih dahulu." });
  const user = db.prepare("SELECT * FROM users WHERE id=?").get(req.session.userId);
  if (!user) { req.session.destroy(() => {}); return res.status(401).json({ error: "Sesi tidak valid." }); }
  req.user = user; next();
}
function requireAdmin(req, res, next) {
  if (req.user.role !== "admin") return res.status(403).json({ error: "Akses khusus admin." });
  next();
}
function deviceCheck(req, res, next) {
  if (req.user.role === "student" && req.user.device_id && req.user.device_id !== req.session.deviceId) {
    req.session.destroy(() => {});
    return res.status(403).json({ error: "Akun ini sudah terikat ke perangkat lain. Hubungi admin untuk reset perangkat." });
  }
  next();
}
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

app.post("/api/login", loginLimiter, (req, res) => {
  const { username, password, deviceId, rememberMe } = req.body || {};
  if (!username || !password || typeof deviceId !== "string" || deviceId.length < 12 || deviceId.length > 100)
    return res.status(400).json({ error: "Lengkapi username, password, dan identitas perangkat." });
  const user = db.prepare("SELECT * FROM users WHERE username=?").get(String(username).trim());
  if (!user || !bcrypt.compareSync(String(password), user.password_hash))
    return res.status(401).json({ error: "Username atau password salah." });
  if (user.role === "student" && user.device_id && user.device_id !== deviceId)
    return res.status(403).json({ error: "Akun ini sudah digunakan pada perangkat lain. Hubungi admin." });
  if (user.role === "student" && !user.device_id)
    db.prepare("UPDATE users SET device_id=? WHERE id=?").run(deviceId, user.id);
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: "Gagal membuat sesi login." });
    req.session.userId = user.id;
    req.session.deviceId = deviceId;
    // Ingat Saya menyimpan cookie selama 7 hari; tanpa centang, cookie berakhir saat browser ditutup.
    req.session.cookie.maxAge = rememberMe === true ? 7 * 24 * 60 * 60 * 1000 : null;
    res.json({ user: publicUser(user) });
  });
});
app.post("/api/logout", requireAuth, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/me", requireAuth, deviceCheck, (req, res) => res.json({ user: publicUser(req.user) }));

app.get("/api/dashboard", requireAuth, deviceCheck, (req, res) => {
  const date = currentSessionDate();
  const attendance = db.prepare("SELECT id, response, created_at FROM attendance WHERE user_id=? AND session_date=?").get(req.user.id, date);
  res.json({
    user: publicUser(req.user),
    activityTitle: getSetting("activity_title"),
    material: getSetting("material"),
    attendanceDate: date,
    attendanceOpen: attendanceWindow(),
    attendanceStart: getSetting("attendance_start"),
    attendanceEnd: getSetting("attendance_end"),
    attendanceDays: getSetting("attendance_days").split(",").filter(Boolean),
    attended: Boolean(attendance),
    attendance,
    geofence: { radiusMeters: GEOFENCE.radiusMeters, maxAccuracyMeters: GEOFENCE.maxAccuracyMeters, place: "MAN 1 Cilacap" }
  });
});

app.post("/api/attendance", requireAuth, deviceCheck, (req, res) => {
  if (req.user.role !== "student") return res.status(403).json({ error: "Admin tidak mengisi absensi siswa." });
  if (!attendanceWindow()) {
    const labels = {Mon:"Senin",Tue:"Selasa",Wed:"Rabu",Thu:"Kamis",Fri:"Jumat",Sat:"Sabtu",Sun:"Minggu"};
    const days = getSetting("attendance_days").split(",").filter(Boolean).map(d => labels[d]).join(", ") || "belum ditentukan";
    return res.status(403).json({ error: `Absensi belum dibuka. Hari aktif: ${days}, pukul ${getSetting("attendance_start")}–${getSetting("attendance_end")} WIB.` });
  }
  const response = String(req.body?.response || "").trim();
  if (response.length < 12) return res.status(400).json({ error: "Tanggapan minimal satu kalimat (12 karakter)." });
  if (response.length > 500) return res.status(400).json({ error: "Tanggapan maksimal 500 karakter." });
  const { latitude, longitude, accuracy } = req.body || {};
  if (![latitude, longitude, accuracy].every(v => typeof v === "number" && Number.isFinite(v)))
    return res.status(400).json({ error: "Lokasi GPS wajib diverifikasi sebelum absensi." });
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180 || accuracy < 0)
    return res.status(400).json({ error: "Data koordinat GPS tidak valid." });
  if (accuracy > GEOFENCE.maxAccuracyMeters)
    return res.status(403).json({ error: `Akurasi GPS masih ${Math.round(accuracy)} meter. Maksimal ${GEOFENCE.maxAccuracyMeters} meter. Coba lagi di area terbuka.` });
  const toRad = d => d * Math.PI / 180;
  const earthRadius = 6371000;
  const dLat = toRad(latitude - GEOFENCE.latitude);
  const dLon = toRad(longitude - GEOFENCE.longitude);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(GEOFENCE.latitude))*Math.cos(toRad(latitude))*Math.sin(dLon/2)**2;
  const distance = 2 * earthRadius * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  if (distance > GEOFENCE.radiusMeters)
    return res.status(403).json({ error: `Kamu berada sekitar ${Math.round(distance)} meter dari titik MAN 1 Cilacap. Absensi hanya dapat dilakukan dalam radius ${GEOFENCE.radiusMeters} meter.` });
  try {
    const sessionDate = currentSessionDate();
    const createdAt = new Date().toISOString();
    db.prepare("INSERT INTO attendance(user_id,session_date,response,latitude,longitude,accuracy,created_at) VALUES(?,?,?,?,?,?,?)")
      .run(req.user.id, sessionDate, response, latitude, longitude, accuracy, createdAt);
    const sheetConfig = process.env.SHEETS_WEBHOOK_URL && process.env.SHEETS_WEBHOOK_TOKEN;
    if (sheetConfig) {
      const student = db.prepare("SELECT name FROM users WHERE id=?").get(req.user.id);
      fetch(process.env.SHEETS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: process.env.SHEETS_WEBHOOK_TOKEN,
          date: sessionDate,
          name: student.name,
          time: new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date(createdAt)),
          status: "Hadir"
        }),
        signal: AbortSignal.timeout(10000)
      }).then(async response => {
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.ok) console.error("Google Sheets menolak data absensi:", response.status, result?.error || "Respons tidak valid.");
      }).catch(error => console.error("Pengiriman absensi ke Google Sheets gagal:", error.message));
    }
    res.json({ ok: true, message: "Sudah Absen!" });
  } catch (e) {
    if (String(e.code).includes("SQLITE_CONSTRAINT")) return res.status(409).json({ error: "Kamu sudah mengisi absensi untuk kegiatan ini." });
    console.error(e); res.status(500).json({ error: "Absensi gagal disimpan." });
  }
});

app.get("/api/admin/overview", requireAuth, requireAdmin, (req, res) => {
  const date = currentSessionDate();
  const students = db.prepare("SELECT id,username,name,class_name,device_id FROM users WHERE role='student' ORDER BY name").all();
  const rows = db.prepare(`SELECT a.id,a.session_date,a.response,a.created_at,u.name,u.username,u.class_name
    FROM attendance a JOIN users u ON u.id=a.user_id ORDER BY a.created_at DESC LIMIT 250`).all();
  const todayCount = db.prepare("SELECT COUNT(*) AS n FROM attendance WHERE session_date=?").get(date).n;
  const admins = db.prepare("SELECT id,username,name,created_at FROM users WHERE role='admin' ORDER BY name").all();
  const materialHistory = db.prepare(`SELECT setting_key,old_value,new_value,changed_by_name,created_at
    FROM admin_audit WHERE setting_key IN ('material','activity_title') ORDER BY id DESC LIMIT 30`).all();
  const latestMaterialChange = db.prepare(`SELECT changed_by_name,created_at FROM admin_audit
    WHERE setting_key='material' ORDER BY id DESC LIMIT 1`).get() || null;
  res.json({ students: students.map(s => ({...s, deviceBound: Boolean(s.device_id)})), admins, materialHistory, latestMaterialChange, records: rows, todayCount, settings: {
    activity_title: getSetting("activity_title"), material: getSetting("material"),
    attendance_start: getSetting("attendance_start"), attendance_end: getSetting("attendance_end"),
    attendance_enabled: getSetting("attendance_enabled"), attendance_days: getSetting("attendance_days")
  }});
});
app.post("/api/admin/admins", requireAuth, requireAdmin, (req, res) => {
  const { username, name, password } = req.body || {};
  if (![username,name,password].every(v => typeof v === "string" && v.trim()))
    return res.status(400).json({ error: "Nama, username, dan password wajib diisi." });
  if (password.length < 12) return res.status(400).json({ error: "Password admin minimal 12 karakter." });
  try {
    const hash = bcrypt.hashSync(password, 12);
    db.prepare("INSERT INTO users(username,name,class_name,password_hash,role) VALUES(?,?, 'Administrator', ?, 'admin')")
      .run(username.trim(), name.trim(), hash);
    res.json({ ok: true, message: "Akun admin berhasil dibuat." });
  } catch { res.status(409).json({ error: "Username sudah digunakan." }); }
});
app.delete("/api/admin/admins/:id", requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id === req.user.id) return res.status(400).json({ error: "Akun sendiri tidak dapat dihapus dari sesi ini." });
  const count = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role='admin'").get().n;
  if (count <= 1) return res.status(400).json({ error: "Minimal harus ada satu akun admin." });
  const result = db.prepare("DELETE FROM users WHERE id=? AND role='admin'").run(id);
  if (!result.changes) return res.status(404).json({ error: "Admin tidak ditemukan." });
  res.json({ ok: true, message: "Akun admin berhasil dihapus." });
});
app.post("/api/admin/password", requireAuth, requireAdmin, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== "string" || typeof newPassword !== "string")
    return res.status(400).json({ error: "Lengkapi password saat ini dan password baru." });
  if (!bcrypt.compareSync(currentPassword, req.user.password_hash))
    return res.status(401).json({ error: "Password administrator saat ini tidak sesuai." });
  if (newPassword.length < 12)
    return res.status(400).json({ error: "Password administrator baru minimal 12 karakter." });
  const hash = bcrypt.hashSync(newPassword, 12);
  db.prepare("UPDATE users SET password_hash=? WHERE id=? AND role='admin'").run(hash, req.user.id);
  res.json({ ok: true, message: "Password administrator berhasil diperbarui." });
});

app.post("/api/admin/students", requireAuth, requireAdmin, (req, res) => {
  const { username, name, className, password } = req.body || {};
  if (![username,name,className,password].every(v => typeof v === "string" && v.trim()) || !/^\d{6}$/.test(password))
    return res.status(400).json({ error: "Isi semua kolom. PIN siswa harus tepat 6 angka (0–9)." });
  try {
    const hash = bcrypt.hashSync(password, 12);
    db.prepare("INSERT INTO users(username,name,class_name,password_hash,role) VALUES(?,?,?,?, 'student')")
      .run(username.trim(), name.trim(), className.trim(), hash);
    res.json({ ok: true });
  } catch { res.status(409).json({ error: "Username sudah digunakan." }); }
});
app.post("/api/admin/students/:id/reset-device", requireAuth, requireAdmin, (req, res) => {
  const result = db.prepare("UPDATE users SET device_id=NULL WHERE id=? AND role='student'").run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: "Siswa tidak ditemukan." });
  res.json({ ok: true, message: "Ikatan perangkat berhasil direset." });
});
app.delete("/api/admin/students/:id", requireAuth, requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  db.prepare("DELETE FROM attendance WHERE user_id=?").run(id);
  const result = db.prepare("DELETE FROM users WHERE id=? AND role='student'").run(id);
  if (!result.changes) return res.status(404).json({ error: "Siswa tidak ditemukan." });
  res.json({ ok: true });
});
app.put("/api/admin/settings", requireAuth, requireAdmin, (req, res) => {
  const { activity_title, material, attendance_start, attendance_end, attendance_enabled, attendance_days } = req.body || {};
  const validTime = v => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
  const validDays = Array.isArray(attendance_days) && attendance_days.length > 0 && attendance_days.every(d => ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].includes(d));
  if (!activity_title?.trim() || !material?.trim() || !validTime(attendance_start) || !validTime(attendance_end) || !validDays)
    return res.status(400).json({ error: "Periksa judul, materi, jam, dan pilih minimal satu hari absensi." });
  const dayOrder = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const nextSettings = { activity_title: activity_title.trim(), material: material.trim(), attendance_start, attendance_end, attendance_enabled: attendance_enabled ? "1":"0", attendance_days: dayOrder.filter(d => attendance_days.includes(d)).join(",") };
  const audit = db.prepare("INSERT INTO admin_audit(setting_key,old_value,new_value,changed_by,changed_by_name,created_at) VALUES(?,?,?,?,?,?)");
  const now = new Date().toISOString();
  const save = db.transaction(() => {
    for (const [key, value] of Object.entries(nextSettings)) {
      const oldValue = getSetting(key);
      if (String(oldValue) !== String(value)) {
        setSetting(key, value);
        audit.run(key, oldValue, String(value), req.user.id, req.user.name, now);
      }
    }
  });
  save();
  res.json({ ok: true });
});

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req,res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.listen(PORT, () => console.log(`Absensi Robotik berjalan di http://localhost:${PORT}`));
