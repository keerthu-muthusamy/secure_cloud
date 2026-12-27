const express = require("express");
const session = require("express-session");
const mysql = require("mysql2/promise");
const multer = require("multer");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const config = require("./config");

const app = express();
const db = mysql.createPool(config.db);
const UPLOAD_DIR = path.join(__dirname, "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(express.json());
app.use(session({
    secret: crypto.randomBytes(32).toString("hex"),
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", maxAge: 2 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));

const upload = multer({
    storage: multer.diskStorage({
        destination: UPLOAD_DIR,
        // disk-la random name; original name database-la irukkum
        filename: (req, file, cb) => cb(null, crypto.randomUUID())
    }),
    limits: { fileSize: config.maxFileMB * 1024 * 1024 },
    defParamCharset: "utf8"
});

const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
const fail = (res, code, message) => res.status(code).json({ message });
const auth = (req, res, next) =>
    req.session.user ? next() : fail(res, 401, "Please login");

function startSession(req, res, user) {
    req.session.regenerate(err => {
        if (err) return fail(res, 500, "Session error");
        req.session.user = user;
        res.json({ user });
    });
}

/* ---------- Register / Login ---------- */
app.post("/api/register", wrap(async (req, res) => {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!name || name.length > 100 || !/^\S+@\S+\.\S+$/.test(email) || email.length > 150)
        return fail(res, 400, "Enter a valid name and email");
    if (password.length < 8) return fail(res, 400, "Password needs at least 8 characters");

    try {
        const hash = await bcrypt.hash(password, 10);
        await db.execute("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
            [name, email, hash]);
    } catch (e) {
        if (e.code === "ER_DUP_ENTRY") return fail(res, 409, "Email already registered");
        throw e;
    }
    res.json({ message: "Registered" });
}));

app.post("/api/login", wrap(async (req, res) => {
    const email = String(req.body.email || "").trim().toLowerCase();
    const [rows] = await db.execute("SELECT * FROM users WHERE email = ?", [email]);
    const ok = rows[0] && await bcrypt.compare(String(req.body.password || ""), rows[0].password_hash);
    if (!ok) return fail(res, 401, "Wrong email or password");
    startSession(req, res, { id: rows[0].user_id, name: rows[0].name });
}));

app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({})));
app.get("/api/me", auth, (req, res) => res.json({ user: req.session.user }));

/* ---------- My files ---------- */
app.get("/api/files", auth, wrap(async (req, res) => {
    const [rows] = await db.execute(
        `SELECT file_id AS id, file_name AS name, file_size AS size, uploaded_at AS date
         FROM files WHERE user_id = ? ORDER BY file_id DESC`, [req.session.user.id]);
    res.json(rows);
}));

app.post("/api/files", auth, upload.single("file"), wrap(async (req, res) => {
    if (!req.file) return fail(res, 400, "No file selected");
    try {
        await db.execute(
            "INSERT INTO files (user_id, file_name, file_path, file_size) VALUES (?, ?, ?, ?)",
            [req.session.user.id, req.file.originalname, req.file.filename, req.file.size]);
    } catch (e) {
        fs.rmSync(req.file.path, { force: true });
        throw e;
    }
    res.json({ message: "Uploaded" });
}));

async function ownFile(req) {
    const [rows] = await db.execute("SELECT * FROM files WHERE file_id = ? AND user_id = ?",
        [req.params.id, req.session.user.id]);
    return rows[0];
}

const sendStored = (res, file) =>
    res.download(path.join(UPLOAD_DIR, path.basename(file.file_path)), file.file_name);

app.get("/api/files/:id/download", auth, wrap(async (req, res) => {
    const file = await ownFile(req);
    if (!file) return fail(res, 404, "File not found");
    sendStored(res, file);
}));

app.delete("/api/files/:id", auth, wrap(async (req, res) => {
    const file = await ownFile(req);
    if (!file) return fail(res, 404, "File not found");
    await db.execute("DELETE FROM files WHERE file_id = ?", [file.file_id]);
    fs.rmSync(path.join(UPLOAD_DIR, path.basename(file.file_path)), { force: true });
    res.json({ message: "Deleted" });
}));

/* ---------- Sharing ---------- */
app.post("/api/files/:id/share", auth, wrap(async (req, res) => {
    const file = await ownFile(req);
    if (!file) return fail(res, 404, "File not found");
    const email = String(req.body.email || "").trim().toLowerCase();
    const permission = req.body.permission === "view" ? "view" : "download";
    const days = Number(req.body.days) || 0;
    if (!Number.isInteger(days) || days < 0 || days > 365)
        return fail(res, 400, "Days must be 0 to 365");

    const [users] = await db.execute("SELECT user_id FROM users WHERE email = ?", [email]);
    if (!users[0]) return fail(res, 404, "No user with that email. Ask them to register first");
    const to = users[0].user_id;
    if (to === req.session.user.id) return fail(res, 400, "You cannot share with yourself");

    await db.execute("DELETE FROM shared_files WHERE file_id = ? AND shared_with = ?",
        [file.file_id, to]);
    await db.execute(
        `INSERT INTO shared_files (file_id, shared_by, shared_with, permission, expires_at)
         VALUES (?, ?, ?, ?, IF(? = 0, NULL, DATE_ADD(NOW(), INTERVAL ? DAY)))`,
        [file.file_id, req.session.user.id, to, permission, days, days]);
    res.json({ message: "Shared" });
}));

app.get("/api/files/:id/shares", auth, wrap(async (req, res) => {
    const file = await ownFile(req);
    if (!file) return fail(res, 404, "File not found");
    const [rows] = await db.execute(
        `SELECT s.share_id AS id, u.email, s.permission, s.expires_at AS expires
         FROM shared_files s JOIN users u ON u.user_id = s.shared_with
         WHERE s.file_id = ?`, [file.file_id]);
    res.json(rows);
}));

app.delete("/api/shares/:id", auth, wrap(async (req, res) => {
    const [result] = await db.execute(
        "DELETE FROM shared_files WHERE share_id = ? AND shared_by = ?",
        [req.params.id, req.session.user.id]);
    if (!result.affectedRows) return fail(res, 404, "Share not found");
    res.json({ message: "Removed" });
}));

app.get("/api/shared", auth, wrap(async (req, res) => {
    const [rows] = await db.execute(
        `SELECT s.share_id AS id, f.file_name AS name, u.name AS sharedBy, s.permission,
                s.expires_at AS expires,
                (s.expires_at IS NOT NULL AND s.expires_at <= NOW()) AS expired
         FROM shared_files s
         JOIN files f ON f.file_id = s.file_id
         JOIN users u ON u.user_id = s.shared_by
         WHERE s.shared_with = ? ORDER BY s.share_id DESC`, [req.session.user.id]);
    res.json(rows);
}));

// Expire aagadha, enakku share panna file mattum
async function sharedFile(req) {
    const [rows] = await db.execute(
        `SELECT f.*, s.permission FROM shared_files s JOIN files f ON f.file_id = s.file_id
         WHERE s.share_id = ? AND s.shared_with = ?
           AND (s.expires_at IS NULL OR s.expires_at > NOW())`,
        [req.params.id, req.session.user.id]);
    return rows[0];
}

app.get("/api/shared/:id/download", auth, wrap(async (req, res) => {
    const file = await sharedFile(req);
    if (!file) return fail(res, 404, "Not found or link expired");
    if (file.permission !== "download") return fail(res, 403, "View only file");
    sendStored(res, file);
}));

// Browser-la safe-a open panna mudiyura types mattum (HTML/SVG illa)
const VIEWABLE = {
    ".pdf": "application/pdf", ".png": "image/png", ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp",
    ".txt": "text/plain; charset=utf-8"
};

app.get("/api/shared/:id/view", auth, wrap(async (req, res) => {
    const file = await sharedFile(req);
    if (!file) return fail(res, 404, "Not found or link expired");
    const type = VIEWABLE[path.extname(file.file_name).toLowerCase()];
    if (!type) return fail(res, 415, "This file type cannot be previewed");
    res.sendFile(path.join(UPLOAD_DIR, path.basename(file.file_path)), {
        headers: {
            "Content-Type": type,
            "Content-Disposition": "inline",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store"
        }
    });
}));

app.use((err, req, res, next) => {
    if (err.code === "LIMIT_FILE_SIZE")
        return fail(res, 413, `File must be under ${config.maxFileMB} MB`);
    console.error(err);
    fail(res, 500, "Server error");
});

// Pazhaya tables-la illadha columns-a thaana add pannum
async function addColumn(table, column, definition) {
    const [rows] = await db.execute(
        `SELECT 1 FROM information_schema.columns
         WHERE table_schema = ? AND table_name = ? AND column_name = ?`,
        [config.db.database, table, column]);
    if (!rows.length) await db.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

async function start() {
    await addColumn("files", "file_size", "BIGINT NOT NULL DEFAULT 0");
    await addColumn("shared_files", "permission", "VARCHAR(10) NOT NULL DEFAULT 'download'");
    await addColumn("shared_files", "expires_at", "DATETIME NULL");
    app.listen(config.port, "127.0.0.1", () =>
        console.log(`SecureCloud running: http://localhost:${config.port}`));
}

start().catch(err => {
    console.error("Start aagala:", err.message);
    console.error("config.js password-um, database.sql run panningala-nu check pannunga.");
    process.exit(1);
});
