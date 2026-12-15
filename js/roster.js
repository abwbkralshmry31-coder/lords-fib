/**
 * صفحة جدول قطاع FIB الرسمي — سيرفر Lords
 */
(function () {
  const data = window.LORDS_FIB_DATA;
  const rows = (data && data.roster) || [];

  const statsEl = document.getElementById("rosterStats");
  const searchInput = document.getElementById("rosterSearch");
  const tableWrap = document.getElementById("rosterTableWrap");
  const tableBody = document.getElementById("rosterTableBody");
  const cardsWrap = document.getElementById("rosterCardsWrap");
  const viewTableBtn = document.getElementById("viewTableBtn");
  const viewCardsBtn = document.getElementById("viewCardsBtn");
  const clockEl = document.getElementById("rosterClock");

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = String(text || "");
    return div.innerHTML;
  }

  function updateClock() {
    if (!clockEl) return;
    const now = new Date();
    clockEl.textContent = now.toLocaleTimeString("en-US", { hour12: false });
  }

  function renderStats() {
    if (!statsEl) return;
    const uniqueRanks = new Set(rows.map((r) => r.rankCode)).size;
    const uniqueSections = new Set(rows.map((r) => r.section)).size;

    statsEl.innerHTML = `
      <div class="stat-box"><small>AGENTS</small><strong>${rows.length}</strong></div>
      <div class="stat-box"><small>RANKS</small><strong>${uniqueRanks}</strong></div>
      <div class="stat-box"><small>SECTIONS</small><strong>${uniqueSections}</strong></div>
    `;
  }

  function filterRows() {
    const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.bn, r.name, r.icName, r.rankCode, r.rankName, r.section, r.wings, r.certificate]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }

  function render() {
    const list = filterRows();

    if (tableBody) {
      if (list.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="7" class="empty-cell">لا توجد نتائج مطابقة للبحث.</td></tr>';
      } else {
        tableBody.innerHTML = list
          .map(
            (r) => `
            <tr>
              <td><code class="bn-code">${escapeHtml(r.bn)}</code></td>
              <td><span class="rank-pill">${escapeHtml(r.rankCode)}</span> ${escapeHtml(r.rankName)}</td>
              <td><strong>${escapeHtml(r.icName)}</strong> <small class="muted-tag">(${escapeHtml(r.name)})</small></td>
              <td>${escapeHtml(r.section)}</td>
              <td>${escapeHtml(r.certificate)}</td>
              <td>${escapeHtml(r.wings)}</td>
              <td><span class="status-badge badge-approved">${escapeHtml(r.status)}</span></td>
            </tr>
          `
          )
          .join("");
      }
    }

    if (cardsWrap) {
      if (list.length === 0) {
        cardsWrap.innerHTML = '<div class="lookup-empty">لا توجد نتائج مطابقة للبحث.</div>';
      } else {
        cardsWrap.innerHTML = list
          .map(
            (r) => `
            <article class="dossier-card">
              <div class="dossier-top">
                <span class="file-tag">${escapeHtml(r.bn)}</span>
                <span class="rank-pill">${escapeHtml(r.rankCode)}</span>
              </div>
              <div class="dossier-role-pill">${escapeHtml(r.rankName)}</div>
              <h3 class="dossier-name">${escapeHtml(r.icName)}</h3>
              <p class="dossier-ic">القسم: ${escapeHtml(r.section)}</p>
              <p class="dossier-bio">الشهادات: ${escapeHtml(r.certificate)} • الأجنحة: ${escapeHtml(r.wings)}</p>
            </article>
          `
          )
          .join("");
      }
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", render);
  }

  if (viewTableBtn && viewCardsBtn && tableWrap && cardsWrap) {
    viewTableBtn.addEventListener("click", () => {
      tableWrap.classList.remove("hidden");
      cardsWrap.classList.add("hidden");
      viewTableBtn.className = "btn btn-sky btn-sm";
      viewCardsBtn.className = "btn btn-outline btn-sm";
    });
    viewCardsBtn.addEventListener("click", () => {
      tableWrap.classList.add("hidden");
      cardsWrap.classList.remove("hidden");
      viewCardsBtn.className = "btn btn-sky btn-sm";
      viewTableBtn.className = "btn btn-outline btn-sm";
    });
  }

  renderStats();
  render();
  updateClock();
  setInterval(updateClock, 1000);
})();
