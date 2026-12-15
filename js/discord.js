/**
 * تجهيز وإرسال بيانات التقديم إلى الديسكورد
 */
(function (global) {
  function generateCaseId() {
    const now = new Date();
    const year = now.getFullYear();
    const randomPart = Math.floor(100000 + Math.random() * 900000);
    return `FIB-${year}-${randomPart}`;
  }

  function buildDiscordPayload(application, caseId) {
    const cfg = global.LORDS_FIB_CONFIG;
    return {
      username: `${cfg.serverName} • ${cfg.sectorName}`,
      content: `📥 **طلب تجنيد جديد — قطاع ${cfg.sectorName} (سيرفر ${cfg.serverName})**`,
      embeds: [
        {
          title: `ملف متقدم جديد | ${application.characterName}`,
          color: 0xe2b94b,
          fields: [
            {
              name: "🆔 رقم الطلب",
              value: `\`${caseId}\``,
              inline: true,
            },
            {
              name: "🏛️ السيرفر / القطاع",
              value: `${cfg.serverName} — ${cfg.sectorName}`,
              inline: true,
            },
            {
              name: "💬 حساب الديسكورد",
              value: `\`${application.discordUsername}\``,
              inline: true,
            },
            {
              name: "👤 اسم المتقدم",
              value: application.applicantName,
              inline: true,
            },
            {
              name: "🪪 اسم الشخصية بالإنجليزي",
              value: `\`${application.characterName}\``,
              inline: true,
            },
            {
              name: "🎂 العمر",
              value: `${application.age} سنة`,
              inline: true,
            },
            {
              name: "📌 1. أسباب الانضمام للمكتب",
              value: application.reasons,
              inline: false,
            },
            {
              name: "🕵️ 2. المعرفة بمكتب FIB",
              value: application.bureauKnowledge,
              inline: false,
            },
            {
              name: "⚡ 3. التصرف تحت الضغط",
              value: application.pressureHandling,
              inline: false,
            },
          ],
          footer: {
            text: `${cfg.serverName} RP • بوابة تقديم ${cfg.sectorName}`,
          },
          timestamp: new Date().toISOString(),
        },
      ],
    };
  }

  async function postJson(url, body) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      let errorText = `HTTP ${response.status}`;
      try {
        const data = await response.json();
        if (data && data.error) {
          errorText = data.error;
        }
      } catch (_) {
        // تجاهل خطأ تحليل JSON إذا لم يرجع الخادم JSON
      }
      const err = new Error(errorText);
      err.status = response.status;
      throw err;
    }

    const contentType = response.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      return response.json();
    }
    return { ok: true };
  }

  async function submitApplication(application) {
    const cfg = global.LORDS_FIB_CONFIG;
    const caseId = generateCaseId();
    const payload = buildDiscordPayload(application, caseId);
    const isHttpOrigin =
      window.location.protocol === "http:" || window.location.protocol === "https:";

    // 1) المحاولة أولاً عبر الخادم الخلفي الآمن (/api/apply)
    if (isHttpOrigin && cfg.apiEndpoint) {
      try {
        const result = await postJson(cfg.apiEndpoint, {
          ...application,
          caseId,
        });
        return {
          mode: "api",
          caseId: result.caseId || caseId,
          payload,
        };
      } catch (err) {
        // إذا كان الخادم الخلفي غير مضبوط (مثلاً 404 على استضافة ساكنة أو 503 بدون Webhook)
        // نتحقق إن كان هناك رابط Webhook مباشر أو وضع المعاينة
        if (err.status !== 404 && err.status !== 405 && err.status !== 503) {
          throw err;
        }
      }
    }

    // 2) خيار رابط Webhook المباشر للاستضافات الساكنة
    if (cfg.directWebhookUrl && cfg.directWebhookUrl.startsWith("https://discord.com/api/webhooks/")) {
      await postJson(cfg.directWebhookUrl, payload);
      return {
        mode: "webhook",
        caseId,
        payload,
      };
    }

    // 3) وضع المعاينة المحلية عندما لا يكون رابط الديسكورد مضافاً بعد
    if (cfg.allowLocalPreviewFallback) {
      return {
        mode: "preview",
        caseId,
        payload,
      };
    }

    throw new Error("لم يتم ربط رابط Discord Webhook بعد. راجع ملف الإعدادات أو .env.");
  }

  global.LordsFibDiscord = {
    buildDiscordPayload,
    submitApplication,
  };
})(window);
