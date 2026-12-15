/**
 * مخزن بيانات JSON محلي آمن للخادم (الطلبات، الرتب والصلاحيات، الإعدادات)
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const SECRET_PATH = path.join(DATA_DIR, "session.key");

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  ensureDataDir();
  if (fs.existsSync(SECRET_PATH)) {
    return fs.readFileSync(SECRET_PATH, "utf8").trim();
  }
  const secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(SECRET_PATH, secret, "utf8");
  return secret;
}

function getDirectorCode() {
  return (process.env.DIRECTOR_ACCESS_CODE || "LORDS-DIRECTOR-2026").trim();
}

function readDb() {
  ensureDataDir();
  const defaultDb = {
    applications: [],
    staff: [
      {
        id: "staff-director-1",
        name: "مدير مكتب FIB",
        discord: "Director",
        rank: "director",
        accessCode: getDirectorCode(),
        active: true,
        isPrimaryDirector: true,
        createdAt: new Date().toISOString(),
      },
    ],
    settings: {
      recruitmentStatus: "OPEN",
      intakeNumber: "#01",
    },
  };

  if (!fs.existsSync(DB_PATH)) {
    fs.writeFileSync(DB_PATH, JSON.stringify(defaultDb, null, 2), "utf8");
    return defaultDb;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
    const db = {
      applications: Array.isArray(parsed.applications) ? parsed.applications : [],
      staff: Array.isArray(parsed.staff) && parsed.staff.length > 0 ? parsed.staff : defaultDb.staff,
      settings: parsed.settings || defaultDb.settings,
    };

    // مزامنة رمز المدير الأساسي إذا تم تغييره في .env
    const primary = db.staff.find((s) => s.isPrimaryDirector);
    if (primary) {
      primary.accessCode = getDirectorCode();
    }
    return db;
  } catch (_) {
    return defaultDb;
  }
}

function writeDb(db) {
  ensureDataDir();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), "utf8");
}

function signSession(payloadObj) {
  const secret = getSessionSecret();
  const payload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;

  const secret = getSessionSecret();
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!parsed || (parsed.exp && Date.now() > parsed.exp)) {
      return null;
    }
    return parsed;
  } catch (_) {
    return null;
  }
}

function generateStaffCode(rank) {
  const prefix = rank === "director" ? "DIR" : rank === "officer" ? "OFF" : "REV";
  const rnd = crypto.randomInt(1000, 9999);
  return `FIB-${prefix}-${rnd}`;
}

module.exports = {
  readDb,
  writeDb,
  signSession,
  verifySession,
  generateStaffCode,
};
