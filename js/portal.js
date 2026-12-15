/**
 * عرض أقسام الموقع الرسمي لـ Lords FIB وتشغيل البريلودر والبحث عن حالة الطلب
 */
(function () {
  const data = window.LORDS_FIB_DATA;
  const storage = window.LordsFibStorage;

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text || "");
    return div.innerHTML;
  }

  function showCopyToast(msg) {
    const toast = document.getElementById("copyToast");
    if (!toast) return;
    toast.textContent = msg || "تم النسخ بنجاح";
    toast.classList.remove("hidden");
    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => toast.classList.add("hidden"), 2000);
  }

  function runPreloader() {
    const preloader = document.getElementById("preloader");
    const pctEl = document.getElementById("preloaderPct");
    const barEl = document.getElementById("preloaderBar");
    if (!preloader) return;

    let pct = 28;
    const timer = setInterval(() => {
      pct = Math.min(100, pct + Math.floor(Math.random() * 24 + 14));
      if (pctEl) pctEl.textContent = String(pct);
      if (barEl) barEl.style.width = `${pct}%`;
      if (pct >= 100) {
        clearInterval(timer);
        setTimeout(() => {
          preloader.classList.add("is-done");
          setTimeout(() => preloader.classList.add("hidden"), 320);
        }, 160);
      }
    }, 70);
  }

  function renderCommand() {
    const grid = document.getElementById("commandGrid");
    if (!grid || !data) return;

    grid.innerHTML = data.command
      .map((item) => {
        const stars = "★".repeat(item.stars) + "☆".repeat(Math.max(0, 3 - item.stars));
        return `
          <article class="dossier-card">
            <div class="dossier-top">
              <span class="file-tag">FILE NO. ${escapeHtml(item.fileNo)}</span>
              <span class="star-tier" title="Rank Tier">${stars}</span>
            </div>
            <div class="dossier-role-pill">${escapeHtml(item.roleEn)}</div>
            <h3 class="dossier-name">${escapeHtml(item.codeName)} — ${escapeHtml(item.roleAr)}</h3>
            <p class="dossier-ic">IC — ${escapeHtml(item.icName)}</p>
            <p class="dossier-bio">${escapeHtml(item.bio)}</p>
            <button type="button" class="id-chip" data-copy-id="${escapeHtml(item.discordId)}">
              <span>ID // ${escapeHtml(item.discordId)}</span>
              <small>نسخ</small>
            </button>
          </article>
        `;
      })
      .join("");
  }

  function renderDivisions() {
    const container = document.getElementById("divisionsList");
    if (!container || !data) return;

    container.innerHTML = data.divisions
      .map((div) => {
        const leadersHtml = div.leaders
          .map(
            (l) => `
            <div class="unit-leader-card">
              <span class="unit-role">${escapeHtml(l.role)}</span>
              <strong>${escapeHtml(l.name)}</strong>
              <small>${escapeHtml(l.ic)}</small>
              <button type="button" class="id-chip id-chip-sm" data-copy-id="${escapeHtml(l.discordId)}">
                <span>ID // ${escapeHtml(l.discordId)}</span>
              </button>
            </div>
          `
          )
          .join("");

        return `
          <article class="division-block">
            <div class="division-head">
              <div>
                <span class="div-badge">${escapeHtml(div.code)}</span>
                <h3>${escapeHtml(div.titleAr)} <span class="div-en">/ ${escapeHtml(div.titleEn)}</span></h3>
              </div>
              <p>${escapeHtml(div.desc)}</p>
            </div>
            <div class="division-leaders-grid">${leadersHtml}</div>
          </article>
        `;
      })
      .join("");
  }

  function renderNews() {
    const grid = document.getElementById("newsGrid");
    if (!grid || !data) return;

    grid.innerHTML = data.news
      .map(
        (n) => `
        <button type="button" class="news-card" data-news-id="${escapeHtml(n.id)}">
          <div class="news-top">
            <span class="file-tag">NEWS NO. ${escapeHtml(n.id)}</span>
            <span class="news-pill">${escapeHtml(n.tag)}</span>
          </div>
          <h3>${escapeHtml(n.title)}</h3>
          <p>${escapeHtml(n.summary)}</p>
          <div class="news-foot">
            <small>${escapeHtml(n.date)}</small>
            <span>اقرأ البيان ←</span>
          </div>
        </button>
      `
      )
      .join("");
  }

  function renderLegends() {
    const grid = document.getElementById("legendsGrid");
    if (!grid || !data) return;

    grid.innerHTML = data.legends
      .map(
        (l) => `
        <article class="legend-card accent-${escapeHtml(l.accent)}">
          <div class="legend-top">
            <span class="file-tag">FILE NO. ${escapeHtml(l.fileNo)}</span>
            <span class="eos-stamp">END OF SERVICE</span>
          </div>
          <h3>${escapeHtml(l.name)}</h3>
          <div class="legend-role">${escapeHtml(l.role)} • ${escapeHtml(l.period)}</div>
          <p class="legend-bio">${escapeHtml(l.bio)}</p>
          <blockquote class="legend-quote">“${escapeHtml(l.quote)}”</blockquote>
          <div class="barcode-bar" aria-hidden="true"></div>
        </article>
      `
      )
      .join("");
  }

  function bindNewsModal() {
    const modal = document.getElementById("newsModal");
    const closeBtn = document.getElementById("closeNewsModal");
    const grid = document.getElementById("newsGrid");
    if (!modal || !grid) return;

    grid.addEventListener("click", (e) => {
      const card = e.target.closest("[data-news-id]");
      if (!card) return;
      const newsItem = data.news.find((n) => n.id === card.dataset.newsId);
      if (!newsItem) return;

      document.getElementById("modalNewsId").textContent = `NEWS NO. ${newsItem.id}`;
      document.getElementById("modalNewsTitle").textContent = newsItem.title;
      document.getElementById("modalNewsDate").textContent = `${newsItem.tag} • ${newsItem.date}`;
      document.getElementById("modalNewsBody").textContent = newsItem.body;
      modal.classList.remove("hidden");
    });

    if (closeBtn) {
      closeBtn.addEventListener("click", () => modal.classList.add("hidden"));
    }
    modal.addEventListener("click", (e) => {
      if (e.target === modal) modal.classList.add("hidden");
    });
  }

  function bindCopyButtons() {
    document.addEventListener("click", async (e) => {
      const chip = e.target.closest("[data-copy-id]");
      if (!chip) return;
      const idVal = chip.dataset.copyId;
      try {
        await navigator.clipboard.writeText(idVal);
        showCopyToast(`تم نسخ الآيدي: ${idVal}`);
      } catch (_) {
        showCopyToast(idVal);
      }
    });
  }

  function bindMobileDrawer() {
    const btn = document.getElementById("mobileMenuBtn");
    const drawer = document.getElementById("mobileDrawer");
    if (!btn || !drawer) return;

    btn.addEventListener("click", () => {
      drawer.classList.toggle("hidden");
    });
    drawer.addEventListener("click", (e) => {
      if (e.target.tagName === "A") {
        drawer.classList.add("hidden");
      }
    });
  }

  async function refreshPublicMeta() {
    try {
      const meta = await storage.getPublicMeta();
      const isOpen = meta.recruitmentStatus !== "CLOSED";

      const heroStatus = document.getElementById("heroRecruitmentStatus");
      const heroIntake = document.getElementById("heroIntakeNo");
      const joinBadge = document.getElementById("joinStatusBadge");
      const joinIntake = document.getElementById("joinIntakeBadge");
      const joinCount = document.getElementById("joinApplicantsCount");
      const closedBox = document.getElementById("recruitmentClosedNotice");
      const wizardBox = document.getElementById("applicationWizardBox");

      if (heroStatus) {
        heroStatus.textContent = isOpen ? "OPEN — مفتوح الآن" : "CLOSED — مغلق مؤقتاً";
        heroStatus.className = isOpen ? "status-open-text" : "status-closed-text";
      }
      if (heroIntake) heroIntake.textContent = meta.intakeNumber || "#01";
      if (joinBadge) {
        joinBadge.textContent = isOpen ? "OPEN" : "CLOSED";
        joinBadge.className = isOpen ? "status-open-text" : "status-closed-text";
      }
      if (joinIntake) joinIntake.textContent = meta.intakeNumber || "#01";
      if (joinCount) joinCount.textContent = String(meta.applicantsCount ?? 0);

      if (closedBox && wizardBox) {
        closedBox.classList.toggle("hidden", isOpen);
        wizardBox.classList.toggle("hidden", !isOpen);
      }
    } catch (_) {
      // تجاهل الأخطاء غير المؤثرة
    }
  }

  function bindStatusLookup() {
    const form = document.getElementById("statusLookupForm");
    const queryInput = document.getElementById("lookupQuery");
    const resultBox = document.getElementById("statusLookupResult");
    if (!form || !queryInput || !resultBox) return;

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const q = queryInput.value.trim();
      if (!q) return;

      resultBox.classList.remove("hidden");
      resultBox.innerHTML = '<div class="lookup-loading">جاري البحث في سجلات المكتب...</div>';

      try {
        const res = await storage.lookupStatus(q);
        const list = res.results || [];
        if (list.length === 0) {
          resultBox.innerHTML =
            '<div class="lookup-empty">لم يتم العثور على طلب مطابق لرقم الطلب أو حساب الديسكورد المدخل.</div>';
          return;
        }

        resultBox.innerHTML = list
          .map((item) => {
            const statusClass =
              item.status === "مقبول"
                ? "badge-approved"
                : item.status === "مرفوض"
                ? "badge-rejected"
                : item.status === "قيد المراجعة"
                ? "badge-review"
                : "badge-pending";

            return `
              <div class="lookup-item">
                <div class="lookup-top">
                  <code>${escapeHtml(item.caseId)}</code>
                  <span class="status-badge ${statusClass}">${escapeHtml(item.status)}</span>
                </div>
                <div class="lookup-meta">
                  <span>الشخصية: <strong>${escapeHtml(item.characterName)}</strong></span>
                  <span>الديسكورد: <strong>${escapeHtml(item.discordUsername)}</strong></span>
                </div>
                ${
                  item.reviewerNote
                    ? `<p class="lookup-note"><strong>ملاحظة القيادة:</strong> ${escapeHtml(item.reviewerNote)}</p>`
                    : `<p class="lookup-note">لا توجد ملاحظات إضافية من القيادة حتى الآن.</p>`
                }
              </div>
            `;
          })
          .join("");
      } catch (err) {
        resultBox.innerHTML = `<div class="lookup-empty">${escapeHtml(err.message)}</div>`;
      }
    });
  }

  // Expose refresh helper so app.js can increment applicant count on submit
  window.LordsFibPortal = {
    refreshPublicMeta,
  };

  runPreloader();
  renderCommand();
  renderDivisions();
  renderNews();
  renderLegends();
  bindNewsModal();
  bindCopyButtons();
  bindMobileDrawer();
  bindStatusLookup();
  refreshPublicMeta();
})();
