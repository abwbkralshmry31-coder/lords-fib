/**
 * طبقة البيانات والمصادقة الموحدة لبوابة Lords FIB
 * تعمل تلقائياً مع خادم Node.js (server.js) أو محلياً عبر localStorage عند الفتح المباشر من سطح المكتب.
 */
(function (global) {
  const DB_KEYS = {
    APPLICATIONS: "lords_fib_db_applications_v1",
    STAFF: "lords_fib_db_staff_v1",
    SETTINGS: "lords_fib_db_settings_v1",
    SESSION: "lords_fib_db_session_v1",
  };

  const DEFAULT_DIRECTOR_CODE = "LORDS-DIRECTOR-2026";

  const RANK_LABELS = {
    director: "مدير المكتب (صلاحيات كاملة)",
    officer: "مسؤول القبول (مراجعة وقبول/رفض)",
    viewer: "مراجع (مشاهدة المسودات فقط)",
  };

  let detectedBackendAvailable = null;

  function canUseServerApi() {
    return window.location.protocol === "http:" || window.location.protocol === "https:";
  }

  async function apiRequest(path, options = {}) {
    const res = await fetch(path, {
      credentials: "same-origin",
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await res.json() : {};
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function isServerBackendActive() {
    if (!canUseServerApi()) return false;
    if (detectedBackendAvailable !== null) return detectedBackendAvailable;
    try {
      await apiRequest("/api/public-meta", { method: "GET" });
      detectedBackendAvailable = true;
    } catch (_) {
      detectedBackendAvailable = false;
    }
    return detectedBackendAvailable;
  }

  // --- Local Storage Helpers ---
  function readLocal(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeLocal(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // تجاهل
    }
  }

  function ensureLocalSeeds() {
    const staff = readLocal(DB_KEYS.STAFF, null);
    if (!Array.isArray(staff) || staff.length === 0) {
      writeLocal(DB_KEYS.STAFF, [
        {
          id: "staff-director-1",
          name: "مدير مكتب FIB",
          discord: "Director",
          rank: "director",
          accessCode: DEFAULT_DIRECTOR_CODE,
          active: true,
          createdAt: new Date().toISOString(),
        },
      ]);
    }

    const settings = readLocal(DB_KEYS.SETTINGS, null);
    if (!settings) {
      writeLocal(DB_KEYS.SETTINGS, {
        recruitmentStatus: "OPEN",
        intakeNumber: "#01",
      });
    }

    const apps = readLocal(DB_KEYS.APPLICATIONS, null);
    if (!Array.isArray(apps)) {
      writeLocal(DB_KEYS.APPLICATIONS, []);
    }
  }

  function generateCaseId() {
    const year = new Date().getFullYear();
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `FIB-${year}-${randomPart}`;
  }

  function generateStaffCode(rank) {
    const prefix = rank === "director" ? "DIR" : rank === "officer" ? "OFF" : "REV";
    const rnd = Math.floor(1000 + Math.random() * 9000);
    return `FIB-${prefix}-${rnd}`;
  }

  // --- Public API ---
  async function getPublicMeta() {
    if (await isServerBackendActive()) {
      const meta = await apiRequest("/api/public-meta", { method: "GET" });
      return { ...meta, mode: "server" };
    }
    ensureLocalSeeds();
    const settings = readLocal(DB_KEYS.SETTINGS, { recruitmentStatus: "OPEN", intakeNumber: "#01" });
    const apps = readLocal(DB_KEYS.APPLICATIONS, []);
    const cfg = global.LORDS_FIB_CONFIG || {};
    return {
      mode: "local",
      recruitmentStatus: settings.recruitmentStatus,
      intakeNumber: settings.intakeNumber,
      applicantsCount: apps.length,
      webhookConfigured: Boolean(cfg.directWebhookUrl),
    };
  }

  async function submitApplication(application) {
    const caseId = generateCaseId();
    const payload = global.LordsFibDiscord.buildDiscordPayload(application, caseId);

    if (await isServerBackendActive()) {
      const result = await apiRequest("/api/apply", {
        method: "POST",
        body: JSON.stringify({ ...application, caseId }),
      });
      return {
        mode: result.discordSent ? "server" : "server-saved",
        caseId: result.caseId || caseId,
        discordSent: Boolean(result.discordSent),
        payload,
      };
    }

    // Local storage + optional direct Webhook
    ensureLocalSeeds();
    const apps = readLocal(DB_KEYS.APPLICATIONS, []);
    const record = {
      caseId,
      applicantName: application.applicantName,
      characterName: application.characterName,
      age: Number(application.age),
      discordUsername: application.discordUsername,
      reasons: application.reasons,
      bureauKnowledge: application.bureauKnowledge,
      pressureHandling: application.pressureHandling,
      status: "لم يراجع",
      reviewerNote: "",
      reviewedBy: "",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    apps.unshift(record);
    writeLocal(DB_KEYS.APPLICATIONS, apps);

    const cfg = global.LORDS_FIB_CONFIG || {};
    let discordSent = false;
    if (cfg.directWebhookUrl && cfg.directWebhookUrl.startsWith("https://discord.com/api/webhooks/")) {
      await fetch(cfg.directWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      discordSent = true;
    }

    return {
      mode: discordSent ? "webhook" : "preview",
      caseId,
      discordSent,
      payload,
    };
  }

  async function lookupStatus(query) {
    const clean = String(query || "").trim();
    if (!clean) throw new Error("أدخل رقم الطلب أو يوزر الديسكورد.");

    if (await isServerBackendActive()) {
      return apiRequest(`/api/status?q=${encodeURIComponent(clean)}`, { method: "GET" });
    }

    ensureLocalSeeds();
    const apps = readLocal(DB_KEYS.APPLICATIONS, []);
    const lower = clean.toLowerCase();
    const matches = apps.filter(
      (a) =>
        a.caseId.toLowerCase() === lower ||
        a.discordUsername.toLowerCase() === lower
    );

    return {
      results: matches.map((a) => ({
        caseId: a.caseId,
        characterName: a.characterName,
        discordUsername: a.discordUsername,
        status: a.status,
        reviewerNote: a.reviewerNote,
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
      })),
    };
  }

  // --- Auth & Admin API ---
  async function login(accessCode) {
    const code = String(accessCode || "").trim();
    if (!code) throw new Error("يرجى إدخال رمز الدخول.");

    if (await isServerBackendActive()) {
      return apiRequest("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ accessCode: code }),
      });
    }

    ensureLocalSeeds();
    const staff = readLocal(DB_KEYS.STAFF, []);
    const member = staff.find((s) => s.accessCode === code);
    if (!member) {
      throw new Error("رمز الدخول غير صحيح.");
    }
    if (!member.active) {
      throw new Error("تم تعليق صلاحية هذا الحساب من قبل مدير المكتب.");
    }

    const session = {
      id: member.id,
      name: member.name,
      discord: member.discord,
      rank: member.rank,
      rankLabel: RANK_LABELS[member.rank] || member.rank,
      mode: "local",
    };
    writeLocal(DB_KEYS.SESSION, session);
    return { user: session };
  }

  async function logout() {
    if (await isServerBackendActive()) {
      await apiRequest("/api/auth/logout", { method: "POST" });
      return;
    }
    try {
      localStorage.removeItem(DB_KEYS.SESSION);
    } catch (_) {
      // تجاهل
    }
  }

  async function getSession() {
    if (await isServerBackendActive()) {
      try {
        const res = await apiRequest("/api/auth/me", { method: "GET" });
        return { mode: "server", user: res.user };
      } catch (_) {
        return { mode: "server", user: null };
      }
    }
    ensureLocalSeeds();
    return {
      mode: "local",
      user: readLocal(DB_KEYS.SESSION, null),
    };
  }

  async function getApplications() {
    if (await isServerBackendActive()) {
      return apiRequest("/api/admin/applications", { method: "GET" });
    }
    ensureLocalSeeds();
    return { applications: readLocal(DB_KEYS.APPLICATIONS, []) };
  }

  async function updateApplication(caseId, status, reviewerNote) {
    if (await isServerBackendActive()) {
      return apiRequest(`/api/admin/applications/${encodeURIComponent(caseId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status, reviewerNote }),
      });
    }
    const session = readLocal(DB_KEYS.SESSION, null);
    if (!session || session.rank === "viewer") {
      throw new Error("رتبتك تسمح بالمشاهدة فقط ولا تملك صلاحية تعديل القرار.");
    }

    const apps = readLocal(DB_KEYS.APPLICATIONS, []);
    const idx = apps.findIndex((a) => a.caseId === caseId);
    if (idx === -1) throw new Error("الطلب غير موجود.");

    apps[idx].status = status;
    apps[idx].reviewerNote = String(reviewerNote || "").trim();
    apps[idx].reviewedBy = `${session.name} (${session.discord})`;
    apps[idx].updatedAt = new Date().toISOString();
    writeLocal(DB_KEYS.APPLICATIONS, apps);
    return { application: apps[idx] };
  }

  async function getStaffList() {
    if (await isServerBackendActive()) {
      return apiRequest("/api/admin/staff", { method: "GET" });
    }
    ensureLocalSeeds();
    return { staff: readLocal(DB_KEYS.STAFF, []) };
  }

  async function createStaff({ name, discord, rank, accessCode }) {
    if (await isServerBackendActive()) {
      return apiRequest("/api/admin/staff", {
        method: "POST",
        body: JSON.stringify({ name, discord, rank, accessCode }),
      });
    }
    ensureLocalSeeds();
    const staff = readLocal(DB_KEYS.STAFF, []);
    const finalCode = String(accessCode || "").trim() || generateStaffCode(rank);
    if (staff.some((s) => s.accessCode === finalCode)) {
      throw new Error("رمز الدخول مستخدم لشخص آخر بالفعل.");
    }
    const newMember = {
      id: `staff-${Date.now()}`,
      name: String(name).trim(),
      discord: String(discord).trim(),
      rank,
      accessCode: finalCode,
      active: true,
      createdAt: new Date().toISOString(),
    };
    staff.push(newMember);
    writeLocal(DB_KEYS.STAFF, staff);
    return { member: newMember };
  }

  async function toggleStaff(id) {
    if (await isServerBackendActive()) {
      return apiRequest(`/api/admin/staff/${encodeURIComponent(id)}/toggle`, { method: "PATCH" });
    }
    const staff = readLocal(DB_KEYS.STAFF, []);
    const target = staff.find((s) => s.id === id);
    if (!target) throw new Error("العضو غير موجود.");
    target.active = !target.active;
    writeLocal(DB_KEYS.STAFF, staff);
    return { member: target };
  }

  async function deleteStaff(id) {
    if (await isServerBackendActive()) {
      return apiRequest(`/api/admin/staff/${encodeURIComponent(id)}`, { method: "DELETE" });
    }
    let staff = readLocal(DB_KEYS.STAFF, []);
    const target = staff.find((s) => s.id === id);
    if (target && target.accessCode === DEFAULT_DIRECTOR_CODE) {
      throw new Error("لا يمكن حذف حساب المدير الأساسي.");
    }
    staff = staff.filter((s) => s.id !== id);
    writeLocal(DB_KEYS.STAFF, staff);
    return { ok: true };
  }

  async function updateSettings(settings) {
    if (await isServerBackendActive()) {
      return apiRequest("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify(settings),
      });
    }
    const current = readLocal(DB_KEYS.SETTINGS, { recruitmentStatus: "OPEN", intakeNumber: "#01" });
    const next = {
      recruitmentStatus: settings.recruitmentStatus === "CLOSED" ? "CLOSED" : "OPEN",
      intakeNumber: String(settings.intakeNumber || current.intakeNumber || "#01").trim(),
    };
    writeLocal(DB_KEYS.SETTINGS, next);
    return { settings: next };
  }

  global.LordsFibStorage = {
    RANK_LABELS,
    DEFAULT_DIRECTOR_CODE,
    getPublicMeta,
    submitApplication,
    lookupStatus,
    login,
    logout,
    getSession,
    getApplications,
    updateApplication,
    getStaffList,
    createStaff,
    toggleStaff,
    deleteStaff,
    updateSettings,
  };
})(window);
