/**
 * منطق نموذج التقديم التفاعلي لبوابة Lords FIB
 */
(function () {
  const DRAFT_KEY = "lords_fib_application_draft_v1";
  const LAST_SUBMIT_KEY = "lords_fib_last_submit_ts";

  const cfg = window.LORDS_FIB_CONFIG;
  const form = document.getElementById("fibApplicationForm");
  const alertBox = document.getElementById("formAlert");
  const progressFill = document.getElementById("progressFill");
  const prevBtn = document.getElementById("prevBtn");
  const nextBtn = document.getElementById("nextBtn");
  const submitBtn = document.getElementById("submitBtn");
  const clearDraftBtn = document.getElementById("clearDraftBtn");
  const reviewSummary = document.getElementById("reviewSummary");

  const successView = document.getElementById("successView");
  const successMessage = document.getElementById("successMessage");
  const caseIdDisplay = document.getElementById("caseIdDisplay");
  const copyCaseBtn = document.getElementById("copyCaseBtn");
  const demoPreviewBox = document.getElementById("demoPreviewBox");
  const demoEmbedPreview = document.getElementById("demoEmbedPreview");
  const newApplicationBtn = document.getElementById("newApplicationBtn");

  const stepTabs = Array.from(document.querySelectorAll(".step-tab"));
  const stepPanels = Array.from(document.querySelectorAll(".form-step"));

  const fieldNames = [
    "applicantName",
    "characterName",
    "age",
    "discordUsername",
    "reasons",
    "bureauKnowledge",
    "pressureHandling",
  ];

  let currentStep = 1;
  let maxUnlockedStep = 1;

  function showAlert(message, type) {
    alertBox.textContent = message;
    alertBox.className = `form-alert ${type === "warning" ? "is-warning" : "is-error"}`;
    alertBox.classList.remove("hidden");
  }

  function hideAlert() {
    alertBox.classList.add("hidden");
    alertBox.textContent = "";
  }

  function getFormData() {
    const data = {};
    fieldNames.forEach((name) => {
      const el = form.elements[name];
      data[name] = el ? el.value.trim() : "";
    });
    data.acceptRules = Boolean(form.elements.acceptRules && form.elements.acceptRules.checked);
    return data;
  }

  function setFieldError(name, message) {
    const errEl = document.getElementById(`err-${name}`);
    const inputEl = form.elements[name];
    const groupEl = inputEl ? inputEl.closest(".field-group") : null;

    if (errEl) {
      errEl.textContent = message || "";
    }
    if (groupEl) {
      groupEl.classList.toggle("has-error", Boolean(message));
    }
  }

  function clearAllErrors() {
    fieldNames.forEach((name) => setFieldError(name, ""));
    setFieldError("acceptRules", "");
    hideAlert();
  }

  function validateField(name, data) {
    const val = data[name];
    const minLen = cfg.validation.minAnswerLength;

    switch (name) {
      case "applicantName":
        if (!val || val.length < 2) {
          return "يرجى كتابة اسمك (حرفين على الأقل).";
        }
        return "";

      case "characterName":
        if (!val) {
          return "يرجى كتابة اسم الشخصية بالإنجليزي.";
        }
        if (!/^[A-Za-z]+(?:[\s'-][A-Za-z]+)+$/.test(val)) {
          return "اكتب الاسم الأول واسم العائلة بالإنجليزي فقط (مثال: Alex Mercer).";
        }
        return "";

      case "age": {
        const ageNum = Number(val);
        if (!val || !Number.isInteger(ageNum)) {
          return "يرجى كتابة العمر بالأرقام.";
        }
        if (ageNum < cfg.validation.minAge || ageNum > cfg.validation.maxAge) {
          return `يجب أن يكون العمر بين ${cfg.validation.minAge} و ${cfg.validation.maxAge} سنة.`;
        }
        return "";
      }

      case "discordUsername":
        if (!val || val.length < 2 || /\s/.test(val)) {
          return "يرجى كتابة يوزر الديسكورد بشكل صحيح بدون مسافات.";
        }
        return "";

      case "reasons":
        if (!val || val.length < minLen) {
          return `يرجى كتابة أسبابك بشكل أوضح (${minLen} حرفاً على الأقل).`;
        }
        return "";

      case "bureauKnowledge":
        if (!val || val.length < minLen) {
          return `يرجى توضيح معرفتك بمكتب FIB (${minLen} حرفاً على الأقل).`;
        }
        return "";

      case "pressureHandling":
        if (!val || val.length < minLen) {
          return `يرجى شرح طريقة تصرفك تحت الضغط (${minLen} حرفاً على الأقل).`;
        }
        return "";

      default:
        return "";
    }
  }

  function validateStep(step) {
    const data = getFormData();
    const stepFieldsMap = {
      1: ["applicantName", "characterName", "age", "discordUsername"],
      2: ["reasons", "bureauKnowledge"],
      3: ["pressureHandling"],
    };

    const fieldsToCheck = stepFieldsMap[step] || [];
    let firstInvalidField = null;
    let isValid = true;

    fieldsToCheck.forEach((name) => {
      const errorMsg = validateField(name, data);
      setFieldError(name, errorMsg);
      if (errorMsg) {
        isValid = false;
        if (!firstInvalidField) {
          firstInvalidField = form.elements[name];
        }
      }
    });

    if (step === 3) {
      if (!data.acceptRules) {
        setFieldError("acceptRules", "يجب الموافقة على شروط السيرفر وقطاع FIB قبل الإرسال.");
        isValid = false;
      } else {
        setFieldError("acceptRules", "");
      }
    }

    if (!isValid) {
      showAlert("يرجى التأكد من إكمال جميع الحقول المطلوبة بشكل صحيح قبل المتابعة.", "error");
      if (firstInvalidField && typeof firstInvalidField.focus === "function") {
        firstInvalidField.focus();
      }
    } else {
      hideAlert();
    }

    return isValid;
  }

  function renderReviewSummary() {
    const data = getFormData();
    const items = [
      { label: "اسمك", value: data.applicantName || "—" },
      { label: "اسم الشخصية بالإنجليزي", value: data.characterName || "—" },
      { label: "العمر", value: data.age ? `${data.age} سنة` : "—" },
      { label: "حساب الديسكورد", value: data.discordUsername || "—" },
      { label: "أسبابك للانضمام", value: data.reasons || "—", full: true },
      { label: "معرفتك بالمكتب (FIB)", value: data.bureauKnowledge || "—", full: true },
      { label: "كيف تتصرف تحت الضغط", value: data.pressureHandling || "—", full: true },
    ];

    reviewSummary.innerHTML = "";
    items.forEach((item) => {
      const card = document.createElement("div");
      card.className = item.full ? "review-item is-full" : "review-item";

      const labelEl = document.createElement("span");
      labelEl.textContent = item.label;

      const valueEl = document.createElement("strong");
      valueEl.textContent = item.value;

      card.appendChild(labelEl);
      card.appendChild(valueEl);
      reviewSummary.appendChild(card);
    });
  }

  function goToStep(step) {
    currentStep = step;
    if (step > maxUnlockedStep) {
      maxUnlockedStep = step;
    }

    stepPanels.forEach((panel) => {
      const panelStep = Number(panel.dataset.stepPanel);
      panel.classList.toggle("is-active", panelStep === currentStep);
    });

    stepTabs.forEach((tab) => {
      const tabStep = Number(tab.dataset.step);
      tab.classList.toggle("is-active", tabStep === currentStep);
      tab.classList.toggle("is-completed", tabStep < currentStep);
      tab.setAttribute("aria-selected", tabStep === currentStep ? "true" : "false");
    });

    progressFill.style.width = `${(currentStep / 3) * 100}%`;

    prevBtn.classList.toggle("hidden", currentStep === 1);
    nextBtn.classList.toggle("hidden", currentStep === 3);
    submitBtn.classList.toggle("hidden", currentStep !== 3);

    if (currentStep === 3) {
      renderReviewSummary();
    }
  }

  function updateCharCounters() {
    document.querySelectorAll("[data-counter-for]").forEach((counter) => {
      const targetId = counter.getAttribute("data-counter-for");
      const input = document.getElementById(targetId);
      if (input) {
        const max = input.getAttribute("maxlength") || 600;
        counter.textContent = `${input.value.length} / ${max}`;
      }
    });
  }

  function saveDraft() {
    const data = getFormData();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
    } catch (_) {
      // تجاهل أخطاء التخزين في التصفح الخاص
    }
  }

  function restoreDraft() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      fieldNames.forEach((name) => {
        if (saved[name] && form.elements[name]) {
          form.elements[name].value = saved[name];
        }
      });
      updateCharCounters();
    } catch (_) {
      // تجاهل في حال تلف البيانات المخزنة
    }
  }

  function clearDraft() {
    form.reset();
    clearAllErrors();
    updateCharCounters();
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch (_) {
      // تجاهل
    }
    maxUnlockedStep = 1;
    goToStep(1);
  }

  function setSubmittingState(isLoading) {
    submitBtn.disabled = isLoading;
    prevBtn.disabled = isLoading;
    const label = submitBtn.querySelector(".btn-label");
    const spinner = submitBtn.querySelector(".btn-spinner");
    if (label) {
      label.textContent = isLoading ? "جاري إرسال الطلب..." : "إرسال الطلب إلى الديسكورد";
    }
    if (spinner) {
      spinner.classList.toggle("hidden", !isLoading);
    }
  }

  function checkCooldown() {
    try {
      const lastTs = Number(localStorage.getItem(LAST_SUBMIT_KEY) || 0);
      if (!lastTs) return 0;
      const elapsedSec = Math.floor((Date.now() - lastTs) / 1000);
      const remaining = cfg.validation.cooldownSeconds - elapsedSec;
      return remaining > 0 ? remaining : 0;
    } catch (_) {
      return 0;
    }
  }

  // Event Listeners
  nextBtn.addEventListener("click", () => {
    if (validateStep(currentStep)) {
      goToStep(Math.min(3, currentStep + 1));
      window.scrollTo({ top: form.offsetTop - 90, behavior: "smooth" });
    }
  });

  prevBtn.addEventListener("click", () => {
    hideAlert();
    goToStep(Math.max(1, currentStep - 1));
  });

  stepTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      const targetStep = Number(tab.dataset.step);
      if (targetStep === currentStep) return;

      if (targetStep < currentStep || targetStep <= maxUnlockedStep) {
        hideAlert();
        goToStep(targetStep);
        return;
      }

      if (validateStep(currentStep) && targetStep === currentStep + 1) {
        goToStep(targetStep);
      }
    });
  });

  form.addEventListener("input", (e) => {
    const target = e.target;
    if (target && target.name) {
      setFieldError(target.name, "");
      if (currentStep === 3) {
        renderReviewSummary();
      }
    }
    updateCharCounters();
    saveDraft();
  });

  clearDraftBtn.addEventListener("click", () => {
    clearDraft();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!validateStep(1)) {
      goToStep(1);
      return;
    }
    if (!validateStep(2)) {
      goToStep(2);
      return;
    }
    if (!validateStep(3)) {
      return;
    }

    const cooldownLeft = checkCooldown();
    if (cooldownLeft > 0) {
      showAlert(
        `تم إرسال طلب قبل قليل. يرجى الانتظار ${cooldownLeft} ثانية قبل إرسال طلب آخر.`,
        "warning"
      );
      return;
    }

    const application = getFormData();
    setSubmittingState(true);
    hideAlert();

    try {
      const result = await window.LordsFibStorage.submitApplication(application);

      try {
        localStorage.setItem(LAST_SUBMIT_KEY, String(Date.now()));
        localStorage.removeItem(DRAFT_KEY);
      } catch (_) {
        // تجاهل
      }

      if (window.LordsFibPortal && typeof window.LordsFibPortal.refreshPublicMeta === "function") {
        window.LordsFibPortal.refreshPublicMeta();
      }

      form.classList.add("hidden");
      document.querySelector(".wizard-progress").classList.add("hidden");
      successView.classList.remove("hidden");
      caseIdDisplay.textContent = result.caseId;

      if (result.mode === "preview" || result.mode === "server-saved") {
        successMessage.innerHTML =
          'تم حفظ طلبك بنجاح في نظام <strong>FIB</strong>! <strong>ملاحظة:</strong> رابط الديسكورد <code>DISCORD_WEBHOOK_URL</code> غير مضبوط بعد، لذا لم تُرسل نسخة للديسكورد وتظهر المعاينة أدناه.';
        demoPreviewBox.classList.remove("hidden");
        demoEmbedPreview.textContent = JSON.stringify(result.payload, null, 2);
      } else {
        successMessage.innerHTML =
          'تم حفظ طلبك وإرساله بنجاح إلى قيادة <strong>FIB الاستخبارات</strong> في ديسكورد سيرفر <strong>Lords</strong>.';
        demoPreviewBox.classList.add("hidden");
      }
    } catch (err) {
      showAlert(
        err.message || "تعذر إرسال الطلب إلى الديسكورد حالياً. حاول مرة أخرى بعد قليل.",
        "error"
      );
    } finally {
      setSubmittingState(false);
    }
  });

  copyCaseBtn.addEventListener("click", async () => {
    const code = caseIdDisplay.textContent;
    try {
      await navigator.clipboard.writeText(code);
      copyCaseBtn.textContent = "تم النسخ!";
      setTimeout(() => {
        copyCaseBtn.textContent = "نسخ الرقم";
      }, 2000);
    } catch (_) {
      copyCaseBtn.textContent = code;
    }
  });

  newApplicationBtn.addEventListener("click", () => {
    successView.classList.add("hidden");
    demoPreviewBox.classList.add("hidden");
    form.classList.remove("hidden");
    document.querySelector(".wizard-progress").classList.remove("hidden");
    clearDraft();
  });

  // Initialize
  restoreDraft();
  updateCharCounters();
  goToStep(1);
})();
