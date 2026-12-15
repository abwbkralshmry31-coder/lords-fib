/**
 * لوحة القيادة ومراجعة الطلبات وإدارة الرتب والصلاحيات — Lords FIB
 */
(function () {
  const storage = window.LordsFibStorage;

  const storageModeBadge = document.getElementById("storageModeBadge");
  const logoutBtn = document.getElementById("logoutBtn");
  const loginSection = document.getElementById("loginSection");
  const dashboardSection = document.getElementById("dashboardSection");
  const loginForm = document.getElementById("loginForm");
  const accessCodeInput = document.getElementById("accessCodeInput");
  const loginError = document.getElementById("loginError");

  const welcomeStaffTitle = document.getElementById("welcomeStaffTitle");
  const welcomeStaffRole = document.getElementById("welcomeStaffRole");
  const dashStats = document.getElementById("dashStats");
  const tabAppsCount = document.getElementById("tabAppsCount");
  const staffTabBtn = document.getElementById("staffTabBtn");
  const settingsTabBtn = document.getElementById("settingsTabBtn");

  const appsSearch = document.getElementById("appsSearch");
  const appsStatusFilter = document.getElementById("appsStatusFilter");
  const applicationsList = document.getElementById("applicationsList");

  const createStaffForm = document.getElementById("createStaffForm");
  const staffFormAlert = document.getElementById("staffFormAlert");
  const staffListEl = document.getElementById("staffList");

  const settingsForm = document.getElementById("settingsForm");
  const settingStatus = document.getElementById("settingStatus");
  const settingIntake = document.getElementById("settingIntake");
  const webhookStatusInfo = document.getElementById("webhookStatusInfo");

  const dossierModal = document.getElementById("dossierModal");
  const closeDossierModal = document.getElementById("closeDossierModal");
  const modalCaseId = document.getElementById("modalCaseId");
  const modalApplicantTitle = document.getElementById("modalApplicantTitle");
  const modalDossierBody = document.getElementById("modalDossierBody");
  const modalReviewControls = document.getElementById("modalReviewControls");
  const reviewStatusSelect = document.getElementById("reviewStatusSelect");
  const reviewNoteInput = document.getElementById("reviewNoteInput");
  const saveReviewBtn = document.getElementById("saveReviewBtn");

  let currentUser = null;
  let cachedApplications = [];
  let activeCaseId = null;

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text || "");
    return div.innerHTML;
  }

  function showToast(msg) {
    const toast = document.getElementById("copyToast");
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.remove("hidden");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.add("hidden"), 2200);
  }

  function formatDate(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("ar-SA", {
        dateStyle: "medium",
        timeStyle: "short",
      });
    } catch (_) {
      return iso;
    }
  }

  function statusBadgeClass(status) {
    if (status === "مقبول") return "badge-approved";
    if (status === "مرفوض") return "badge-rejected";
    if (status === "قيد المراجعة") return "badge-review";
    return "badge-pending";
  }

  async function init() {
    const sessionInfo = await storage.getSession();
    if (storageModeBadge) {
      if (sessionInfo.mode === "server") {
        storageModeBadge.textContent = "متصل بالخادم المركزي";
        storageModeBadge.className = "mode-badge is-server";
      } else {
        storageModeBadge.textContent = "وضع المعاينة المحلي";
        storageModeBadge.className = "mode-badge is-local";
      }
    }

    if (sessionInfo.user) {
      await enterDashboard(sessionInfo.user);
    } else {
      loginSection.classList.remove("hidden");
      dashboardSection.classList.add("hidden");
      logoutBtn.classList.add("hidden");
    }
  }

  async function enterDashboard(user) {
    currentUser = user;
    loginSection.classList.add("hidden");
    dashboardSection.classList.remove("hidden");
    logoutBtn.classList.remove("hidden");

    welcomeStaffTitle.textContent = `أهلاً ${user.name}`;
    welcomeStaffRole.textContent = `الرتبة الحالية: ${storage.RANK_LABELS[user.rank] || user.rank} • ديسكورد: ${user.discord}`;

    const isDirector = user.rank === "director";
    staffTabBtn.classList.toggle("hidden", !isDirector);
    settingsTabBtn.classList.toggle("hidden", !isDirector);

    await loadApplications();
    if (isDirector) {
      await loadStaff();
      await loadSettings();
    }
  }

  async function loadApplications() {
    const res = await storage.getApplications();
    cachedApplications = res.applications || [];
    renderApplications();
    renderDashStats();
  }

  function renderDashStats() {
    const total = cachedApplications.length;
    const unreviewed = cachedApplications.filter((a) => a.status === "لم يراجع").length;
    const approved = cachedApplications.filter((a) => a.status === "مقبول").length;
    const reviewing = cachedApplications.filter((a) => a.status === "قيد المراجعة").length;

    tabAppsCount.textContent = String(total);
    dashStats.innerHTML = `
      <div class="stat-box"><small>TOTAL</small><strong>${total}</strong></div>
      <div class="stat-box"><small>UNREVIEWED</small><strong>${unreviewed}</strong></div>
      <div class="stat-box"><small>REVIEWING</small><strong>${reviewing}</strong></div>
      <div class="stat-box"><small>APPROVED</small><strong>${approved}</strong></div>
    `;
  }

  function renderApplications() {
    const q = (appsSearch.value || "").trim().toLowerCase();
    const filterStatus = appsStatusFilter.value;

    const filtered = cachedApplications.filter((a) => {
      const matchesStatus = filterStatus === "ALL" || a.status === filterStatus;
      const matchesSearch =
        !q ||
        [a.caseId, a.applicantName, a.characterName, a.discordUsername]
          .join(" ")
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesSearch;
    });

    if (filtered.length === 0) {
      applicationsList.innerHTML = `
        <div class="empty-state-card">
          <h3>لا توجد طلبات مطابقة حالياً</h3>
          <p>أي متقدم يرسل استمارته من الصفحة الرئيسية سيظهر ملفه هنا فوراً للمراجعة.</p>
        </div>
      `;
      return;
    }

    applicationsList.innerHTML = filtered
      .map(
        (app) => `
        <article class="app-card">
          <div class="app-card-top">
            <span class="file-tag">${escapeHtml(app.caseId)}</span>
            <span class="status-badge ${statusBadgeClass(app.status)}">${escapeHtml(app.status)}</span>
          </div>
          <h3>${escapeHtml(app.characterName)}</h3>
          <p class="app-sub">المتقدم: <strong>${escapeHtml(app.applicantName)}</strong> • العمر: ${escapeHtml(app.age)} سنة</p>
          <p class="app-discord">Discord: <code>${escapeHtml(app.discordUsername)}</code></p>
          <p class="app-snippet">${escapeHtml(app.reasons.slice(0, 110))}${app.reasons.length > 110 ? "..." : ""}</p>
          <div class="app-card-foot">
            <small>${formatDate(app.createdAt)}</small>
            <button type="button" class="btn btn-sky btn-sm" data-open-case="${escapeHtml(app.caseId)}">فتح الملف</button>
          </div>
        </article>
      `
      )
      .join("");
  }

  function openDossier(caseId) {
    const app = cachedApplications.find((a) => a.caseId === caseId);
    if (!app) return;
    activeCaseId = caseId;

    modalCaseId.textContent = app.caseId;
    modalApplicantTitle.textContent = `${app.characterName} (${app.applicantName})`;
    modalDossierBody.innerHTML = `
      <div class="dossier-meta-grid">
        <div class="review-item"><span>اسم المتقدم</span><strong>${escapeHtml(app.applicantName)}</strong></div>
        <div class="review-item"><span>اسم الشخصية بالإنجليزي</span><strong>${escapeHtml(app.characterName)}</strong></div>
        <div class="review-item"><span>العمر</span><strong>${escapeHtml(app.age)} سنة</strong></div>
        <div class="review-item"><span>حساب الديسكورد</span><strong>${escapeHtml(app.discordUsername)}</strong></div>
      </div>
      <div class="review-item is-full"><span>1. أسبابك للانضمام</span><strong>${escapeHtml(app.reasons)}</strong></div>
      <div class="review-item is-full"><span>2. معرفتك بمكتب FIB</span><strong>${escapeHtml(app.bureauKnowledge)}</strong></div>
      <div class="review-item is-full"><span>3. التصرف تحت الضغط</span><strong>${escapeHtml(app.pressureHandling)}</strong></div>
      <div class="dossier-audit">
        <span>تاريخ التقديم: ${formatDate(app.createdAt)}</span>
        ${app.reviewedBy ? `<span>آخر مراجعة بواسطة: ${escapeHtml(app.reviewedBy)}</span>` : ""}
      </div>
    `;

    const canReview = currentUser && (currentUser.rank === "director" || currentUser.rank === "officer");
    modalReviewControls.classList.toggle("hidden", !canReview);
    reviewStatusSelect.value = app.status;
    reviewNoteInput.value = app.reviewerNote || "";

    dossierModal.classList.remove("hidden");
  }

  async function loadStaff() {
    const res = await storage.getStaffList();
    const list = res.staff || [];

    staffListEl.innerHTML = list
      .map((m) => {
        const isDefaultDirector = m.accessCode === storage.DEFAULT_DIRECTOR_CODE;
        return `
          <div class="staff-row">
            <div class="staff-info">
              <div class="staff-title-row">
                <strong>${escapeHtml(m.name)}</strong>
                <span class="status-badge ${m.active ? "badge-approved" : "badge-rejected"}">
                  ${m.active ? "مفعل" : "موقوف"}
                </span>
              </div>
              <small>الديسكورد: <code>${escapeHtml(m.discord)}</code> • الرتبة: ${escapeHtml(storage.RANK_LABELS[m.rank] || m.rank)}</small>
              <div class="staff-code-line">
                <span>رمز الدخول:</span>
                <code>${escapeHtml(m.accessCode)}</code>
                <button type="button" class="btn btn-outline btn-xs" data-copy-code="${escapeHtml(m.accessCode)}">نسخ الرمز</button>
              </div>
            </div>
            <div class="staff-actions">
              ${
                isDefaultDirector
                  ? '<span class="muted-tag">الحساب الأساسي</span>'
                  : `
                    <button type="button" class="btn btn-secondary btn-sm" data-toggle-staff="${escapeHtml(m.id)}">
                      ${m.active ? "إيقاف" : "تفعيل"}
                    </button>
                    <button type="button" class="btn btn-danger btn-sm" data-delete-staff="${escapeHtml(m.id)}">حذف</button>
                  `
              }
            </div>
          </div>
        `;
      })
      .join("");
  }

  async function loadSettings() {
    const meta = await storage.getPublicMeta();
    settingStatus.value = meta.recruitmentStatus || "OPEN";
    settingIntake.value = meta.intakeNumber || "#01";
    webhookStatusInfo.textContent = meta.webhookConfigured
      ? "رابط Discord Webhook مربوط ويعمل لإرسال الطلبات والتحديثات."
      : "لم يتم ضبط DISCORD_WEBHOOK_URL بعد. الطلبات ما زالت تُحفظ هنا في اللوحة ويمكنك ربط الـ Webhook من ملف .env أو config.js.";
  }

  // Event Listeners
  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.add("hidden");
    try {
      const res = await storage.login(accessCodeInput.value);
      accessCodeInput.value = "";
      await enterDashboard(res.user);
    } catch (err) {
      loginError.textContent = err.message || "تعذر تسجيل الدخول.";
      loginError.classList.remove("hidden");
    }
  });

  logoutBtn.addEventListener("click", async () => {
    await storage.logout();
    currentUser = null;
    dashboardSection.classList.add("hidden");
    loginSection.classList.remove("hidden");
    logoutBtn.classList.add("hidden");
  });

  document.querySelectorAll(".dash-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      const target = tab.dataset.tab;
      document.querySelectorAll(".dash-tab").forEach((t) => t.classList.toggle("is-active", t === tab));
      document.querySelectorAll(".dash-panel").forEach((p) => {
        const active = p.id === `tab-${target}`;
        p.classList.toggle("is-active", active);
        p.classList.toggle("hidden", !active);
      });
    });
  });

  appsSearch.addEventListener("input", renderApplications);
  appsStatusFilter.addEventListener("change", renderApplications);

  applicationsList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-open-case]");
    if (btn) openDossier(btn.dataset.openCase);
  });

  closeDossierModal.addEventListener("click", () => dossierModal.classList.add("hidden"));
  dossierModal.addEventListener("click", (e) => {
    if (e.target === dossierModal) dossierModal.classList.add("hidden");
  });

  saveReviewBtn.addEventListener("click", async () => {
    if (!activeCaseId) return;
    saveReviewBtn.disabled = true;
    try {
      await storage.updateApplication(activeCaseId, reviewStatusSelect.value, reviewNoteInput.value);
      dossierModal.classList.add("hidden");
      await loadApplications();
      showToast("تم حفظ قرار المراجعة بنجاح");
    } catch (err) {
      showToast(err.message || "تعذر حفظ القرار");
    } finally {
      saveReviewBtn.disabled = false;
    }
  });

  createStaffForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    staffFormAlert.classList.add("hidden");
    try {
      const res = await storage.createStaff({
        name: document.getElementById("staffName").value,
        discord: document.getElementById("staffDiscord").value,
        rank: document.getElementById("staffRank").value,
        accessCode: document.getElementById("staffAccessCode").value,
      });
      createStaffForm.reset();
      await loadStaff();
      showToast(`تم إنشاء الصلاحية! الرمز: ${res.member.accessCode}`);
    } catch (err) {
      staffFormAlert.textContent = err.message || "تعذر إضافة الشخص.";
      staffFormAlert.className = "form-alert is-error";
      staffFormAlert.classList.remove("hidden");
    }
  });

  staffListEl.addEventListener("click", async (e) => {
    const copyBtn = e.target.closest("[data-copy-code]");
    if (copyBtn) {
      try {
        await navigator.clipboard.writeText(copyBtn.dataset.copyCode);
        showToast("تم نسخ رمز الدخول — أرسله للمسؤول في الديسكورد");
      } catch (_) {
        showToast(copyBtn.dataset.copyCode);
      }
      return;
    }

    const toggleBtn = e.target.closest("[data-toggle-staff]");
    if (toggleBtn) {
      await storage.toggleStaff(toggleBtn.dataset.toggleStaff);
      await loadStaff();
      showToast("تم تحديث حالة الصلاحية");
      return;
    }

    const delBtn = e.target.closest("[data-delete-staff]");
    if (delBtn) {
      await storage.deleteStaff(delBtn.dataset.deleteStaff);
      await loadStaff();
      showToast("تم حذف الحساب");
    }
  });

  settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    await storage.updateSettings({
      recruitmentStatus: settingStatus.value,
      intakeNumber: settingIntake.value,
    });
    showToast("تم حفظ إعدادات البوابة بنجاح");
  });

  init();
})();
