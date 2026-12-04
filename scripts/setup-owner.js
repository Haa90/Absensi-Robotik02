require("dotenv").config();
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const path = require("path");
const fs = require("fs");

const name = process.env.OWNER_ADMIN_NAME;
const username = process.env.OWNER_ADMIN_USERNAME;
const password = process.env.OWNER_ADMIN_PASSWORD;
if (![name, username, password].every(v => typeof v === "string" && v.trim())) {
  console.error("Isi OWNER_ADMIN_NAME, OWNER_ADMIN_USERNAME, dan OWNER_ADMIN_PASSWORD di file .env terlebih dahulu.");
  process.exit(1);
}
if (password.length < 12) {
  console.error("OWNER_ADMIN_PASSWORD harus minimal 12 karakter.");
  process.exit(1);
}
const dataDir = path.join(__dirname, "..", "data");
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "robotik.sqlite"));
try {
  const existing = db.prepare("SELECT id,role FROM users WHERE username=?").get(username.trim());
  if (existing && existing.role !== "admin") throw new Error("Username tersebut sudah dipakai akun siswa. Pilih username lain terlebih dahulu.");
  const hash = bcrypt.hashSync(password, 12);
  const setup = db.transaction(() => {
    let ownerId;
    if (existing) {
      db.prepare("UPDATE users SET name=?,class_name='Pengelola',password_hash=?,device_id=NULL WHERE id=?")
        .run(name.trim(), hash, existing.id);
      ownerId = existing.id;
    } else {
      const firstAdmin = db.prepare("SELECT id FROM users WHERE role='admin' ORDER BY id LIMIT 1").get();
      if (firstAdmin) {
        db.prepare("UPDATE users SET username=?,name=?,class_name='Pengelola',password_hash=?,device_id=NULL WHERE id=?")
          .run(username.trim(), name.trim(), hash, firstAdmin.id);
        ownerId = firstAdmin.id;
      } else {
        const result = db.prepare("INSERT INTO users(username,name,class_name,password_hash,role) VALUES(?,?,'Pengelola',?,'admin')")
          .run(username.trim(), name.trim(), hash);
        ownerId = Number(result.lastInsertRowid);
      }
    }
    // Permintaan awal: siapkan satu akun admin utama saja. Admin lain dapat dibuat dari panel setelah login.
    db.prepare("DELETE FROM users WHERE role='admin' AND id<>?").run(ownerId);
  });
  setup();
  console.log(`Akun admin utama ${username.trim()} siap digunakan.`);
  console.log("Akun admin lama lainnya telah dibersihkan. Anda dapat membuat admin tambahan dari panel.");
  console.log("Simpan password dengan aman; password tidak ditampilkan ulang oleh skrip ini.");
} catch (err) {
  console.error("Gagal menyiapkan akun admin:", err.message);
  process.exitCode = 1;
} finally {
  db.close();
}
