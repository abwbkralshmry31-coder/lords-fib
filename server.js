/**
 * خادم Node.js متكامل لبوابة Lords FIB الاستخبارات (بدون مكتبات خارجية)
 * يدعم: حفظ الطلبات، الربط مع ديسكورد، متابعة الحالة، ونظام الرتب والصلاحيات.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const {
  handleApplicationSubmission,
  sendDecisionToDiscord,
} = require("./lib/discord-handler");
const {
  readDb,
  writeDb,
  signSession,
  verifySession,
  generateStaffCode,
} = require("./lib/db");

const ROOT_DIR = __dirname;
const PORT = Number(process.env.PORT || 3000);
const COOKIE_NAME = "lords_fib_session";
const RATE_WINDOW_MS = 60 * 1000;
const recentSubmitsByIp = new Map();

const RANK_LABELS = {
  director: "مدير المكتب (صلاحيات كاملة)",
  officer: "مسؤول القبول (مراجعة وقبول/رفض)",
  viewer: "مراجع (مشاهدة المسودات فقط)",
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
};

function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && !(key in process.env)) {
      process.env[key] = value;
    }
  }
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const map = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx === -1) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    map[k] = decodeURIComponent(v);
  });
  return map;
}

function getAuthenticatedStaff(req) {
  const cookies = parseCookies(req);
  const session = verifySession(cookies[COOKIE_NAME]);
  if (!session || !session.id) return null;

  const db = readDb();
  const member = db.staff.find((s) => s.id === session.id && s.active);
  if (!member) return null;

  return {
    id: member.id,
    name: member.name,
    discord: member.discord,
    rank: member.rank,
    rankLabel: RANK_LABELS[member.rank] || member.rank,
  };
}

function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = "";
    let size = 0;

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("حجم الطلب كبير جداً."));
        req.destroy();
        return;
      }
      raw += chunk;
    });

    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (_) {
        reject(new Error("بيانات JSON غير صالحة."));
      }
    });

    req.on("error", reject);
  });
}

function isRateLimited(ip) {
  const now = Date.now();
  const lastTs = recentSubmitsByIp.get(ip) || 0;
  if (now - lastTs < RATE_WINDOW_MS) {
    return true;
  }
  recentSubmitsByIp.set(ip, now);
  return false;
}

function serveStaticFile(reqPath, res) {
  const safePath = reqPath === "/" ? "/index.html" : reqPath;
  const resolved = path.resolve(ROOT_DIR, `.${safePath}`);

  const blockedPrefixes = ["/lib", "/data", "/api", "/functions", "/.env", "/server.js", "/package.json"];
  if (
    !resolved.startsWith(ROOT_DIR) ||
    blockedPrefixes.some((prefix) => safePath.startsWith(prefix))
  ) {
    res.writeHead(404);
    res.end("Not Found");
    return;
  }

  fs.readFile(resolved, (err, content) => {
    if (err) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    });
    res.end(content);
  });
}

loadDotEnv();

const server = http.createServer(async (req, res) => {
  const parsedUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const urlPath = parsedUrl.pathname;

  try {
    // --- Public Meta ---
    if (urlPath === "/api/public-meta" && req.method === "GET") {
      const db = readDb();
      const webhookUrl = process.env.DISCORD_WEBHOOK_URL || "";
      sendJson(res, 200, {
        recruitmentStatus: db.settings.recruitmentStatus || "OPEN",
        intakeNumber: db.settings.intakeNumber || "#01",
        applicantsCount: db.applications.length,
        webhookConfigured: webhookUrl.startsWith("https://discord.com/api/webhooks/"),
      });
      return;
    }

    // --- Submit Application ---
    if (urlPath === "/api/apply" && req.method === "POST") {
      const db = readDb();
      if (db.settings.recruitmentStatus === "CLOSED") {
        sendJson(res, 403, { error: "التقديم مغلق حالياً من قبل رئاسة المكتب." });
        return;
      }

      const clientIp = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "unknown");
      if (isRateLimited(clientIp)) {
        sendJson(res, 429, { error: "يرجى الانتظار دقيقة قبل إرسال طلب جديد." });
        return;
      }

      const body = await readJsonBody(req);
      const result = await handleApplicationSubmission(body, process.env.DISCORD_WEBHOOK_URL);
      if (result.status !== 200) {
        sendJson(res, result.status, result.body);
        return;
      }

      db.applications.unshift(result.body.record);
      writeDb(db);

      sendJson(res, 200, {
        ok: true,
        caseId: result.body.caseId,
        discordSent: result.body.discordSent,
      });
      return;
    }

    // --- Public Status Lookup ---
    if (urlPath === "/api/status" && req.method === "GET") {
      const q = (parsedUrl.searchParams.get("q") || "").trim().toLowerCase();
      if (!q) {
        sendJson(res, 400, { error: "أدخل رقم الطلب أو حساب الديسكورد." });
        return;
      }
      const db = readDb();
      const results = db.applications
        .filter(
          (a) =>
            a.caseId.toLowerCase() === q ||
            a.discordUsername.toLowerCase() === q
        )
        .map((a) => ({
          caseId: a.caseId,
          characterName: a.characterName,
          discordUsername: a.discordUsername,
          status: a.status,
          reviewerNote: a.reviewerNote,
          createdAt: a.createdAt,
          updatedAt: a.updatedAt,
        }));

      sendJson(res, 200, { results });
      return;
    }

    // --- Auth ---
    if (urlPath === "/api/auth/login" && req.method === "POST") {
      const body = await readJsonBody(req);
      const code = String(body.accessCode || "").trim();
      const db = readDb();
      const member = db.staff.find((s) => s.accessCode === code);

      if (!member) {
        sendJson(res, 401, { error: "رمز الدخول غير صحيح." });
        return;
      }
      if (!member.active) {
        sendJson(res, 403, { error: "تم إيقاف صلاحية هذا الحساب من قبل مدير المكتب." });
        return;
      }

      const token = signSession({
        id: member.id,
        rank: member.rank,
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      });

      sendJson(
        res,
        200,
        {
          user: {
            id: member.id,
            name: member.name,
            discord: member.discord,
            rank: member.rank,
            rankLabel: RANK_LABELS[member.rank] || member.rank,
          },
        },
        {
          "Set-Cookie": `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=604800`,
        }
      );
      return;
    }

    if (urlPath === "/api/auth/logout" && req.method === "POST") {
      sendJson(
        res,
        200,
        { ok: true },
        {
          "Set-Cookie": `${COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`,
        }
      );
      return;
    }

    if (urlPath === "/api/auth/me" && req.method === "GET") {
      const user = getAuthenticatedStaff(req);
      if (!user) {
        sendJson(res, 401, { error: "غير مسجل الدخول." });
        return;
      }
      sendJson(res, 200, { user });
      return;
    }

    // --- Admin / Ranked Staff Routes ---
    if (urlPath === "/api/admin/applications" && req.method === "GET") {
      const user = getAuthenticatedStaff(req);
      if (!user) {
        sendJson(res, 401, { error: "يرجى تسجيل الدخول أولاً." });
        return;
      }
      const db = readDb();
      sendJson(res, 200, { applications: db.applications });
      return;
    }

    if (urlPath.startsWith("/api/admin/applications/") && req.method === "PATCH") {
      const user = getAuthenticatedStaff(req);
      if (!user) {
        sendJson(res, 401, { error: "يرجى تسجيل الدخول أولاً." });
        return;
      }
      if (user.rank === "viewer") {
        sendJson(res, 403, { error: "رتبتك تسمح بالمشاهدة فقط ولا تملك صلاحية تغيير الحالة." });
        return;
      }

      const caseId = decodeURIComponent(urlPath.replace("/api/admin/applications/", ""));
      const body = await readJsonBody(req);
      const allowedStatuses = ["لم يراجع", "قيد المراجعة", "مقبول", "مرفوض"];
      if (!allowedStatuses.includes(body.status)) {
        sendJson(res, 400, { error: "حالة الطلب غير صالحة." });
        return;
      }

      const db = readDb();
      const target = db.applications.find((a) => a.caseId === caseId);
      if (!target) {
        sendJson(res, 404, { error: "الطلب غير موجود." });
        return;
      }

      target.status = body.status;
      target.reviewerNote = String(body.reviewerNote || "").trim().slice(0, 400);
      target.reviewedBy = `${user.name} (${user.discord})`;
      target.updatedAt = new Date().toISOString();
      writeDb(db);

      await sendDecisionToDiscord(process.env.DISCORD_WEBHOOK_URL, target);
      sendJson(res, 200, { application: target });
      return;
    }

    // --- Director Only: Staff & Ranks ---
    if (urlPath === "/api/admin/staff" && req.method === "GET") {
      const user = getAuthenticatedStaff(req);
      if (!user || user.rank !== "director") {
        sendJson(res, 403, { error: "هذا القسم مخصص لمدير المكتب فقط." });
        return;
      }
      const db = readDb();
      sendJson(res, 200, { staff: db.staff });
      return;
    }

    if (urlPath === "/api/admin/staff" && req.method === "POST") {
      const user = getAuthenticatedStaff(req);
      if (!user || user.rank !== "director") {
        sendJson(res, 403, { error: "هذا القسم مخصص لمدير المكتب فقط." });
        return;
      }

      const body = await readJsonBody(req);
      const name = String(body.name || "").trim().slice(0, 60);
      const discord = String(body.discord || "").trim().slice(0, 40);
      const rank = ["director", "officer", "viewer"].includes(body.rank) ? body.rank : "viewer";
      const accessCode = String(body.accessCode || "").trim().slice(0, 40) || generateStaffCode(rank);

      if (name.length < 2 || discord.length < 2) {
        sendJson(res, 400, { error: "يرجى إدخال الاسم وحساب الديسكورد." });
        return;
      }

      const db = readDb();
      if (db.staff.some((s) => s.accessCode === accessCode)) {
        sendJson(res, 409, { error: "رمز الدخول مستخدم لشخص آخر بالفعل." });
        return;
      }

      const member = {
        id: `staff-${Date.now()}`,
        name,
        discord,
        rank,
        accessCode,
        active: true,
        isPrimaryDirector: false,
        createdAt: new Date().toISOString(),
      };
      db.staff.push(member);
      writeDb(db);
      sendJson(res, 201, { member });
      return;
    }

    if (urlPath.startsWith("/api/admin/staff/") && urlPath.endsWith("/toggle") && req.method === "PATCH") {
      const user = getAuthenticatedStaff(req);
      if (!user || user.rank !== "director") {
        sendJson(res, 403, { error: "هذا القسم مخصص لمدير المكتب فقط." });
        return;
      }
      const id = decodeURIComponent(urlPath.replace("/api/admin/staff/", "").replace("/toggle", ""));
      const db = readDb();
      const target = db.staff.find((s) => s.id === id);
      if (!target || target.isPrimaryDirector) {
        sendJson(res, 400, { error: "لا يمكن تعديل هذا الحساب." });
        return;
      }
      target.active = !target.active;
      writeDb(db);
      sendJson(res, 200, { member: target });
      return;
    }

    if (urlPath.startsWith("/api/admin/staff/") && req.method === "DELETE") {
      const user = getAuthenticatedStaff(req);
      if (!user || user.rank !== "director") {
        sendJson(res, 403, { error: "هذا القسم مخصص لمدير المكتب فقط." });
        return;
      }
      const id = decodeURIComponent(urlPath.replace("/api/admin/staff/", ""));
      const db = readDb();
      const target = db.staff.find((s) => s.id === id);
      if (!target || target.isPrimaryDirector) {
        sendJson(res, 400, { error: "لا يمكن حذف حساب المدير الأساسي." });
        return;
      }
      db.staff = db.staff.filter((s) => s.id !== id);
      writeDb(db);
      sendJson(res, 200, { ok: true });
      return;
    }

    // --- Director Only: Portal Settings ---
    if (urlPath === "/api/admin/settings" && req.method === "PATCH") {
      const user = getAuthenticatedStaff(req);
      if (!user || user.rank !== "director") {
        sendJson(res, 403, { error: "هذا القسم مخصص لمدير المكتب فقط." });
        return;
      }
      const body = await readJsonBody(req);
      const db = readDb();
      db.settings.recruitmentStatus = body.recruitmentStatus === "CLOSED" ? "CLOSED" : "OPEN";
      if (body.intakeNumber) {
        db.settings.intakeNumber = String(body.intakeNumber).trim().slice(0, 12);
      }
      writeDb(db);
      sendJson(res, 200, { settings: db.settings });
      return;
    }

    // --- Static Files ---
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      res.end("Method Not Allowed");
      return;
    }

    serveStaticFile(urlPath, res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || "حدث خطأ غير متوقع في الخادم." });
  }
});

if (!process.env.VERCEL) {
  server.listen(PORT, () => {
    console.log(`Lords FIB Official Portal running at http://localhost:${PORT}`);
  });
}

module.exports = server;
