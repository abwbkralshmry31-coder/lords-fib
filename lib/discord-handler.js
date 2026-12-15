/**
 * منطق التحقق وبناء رسائل الديسكورد المشترك بين الخادم ودوال الاستضافة السحابية
 */

function sanitizeText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

function generateCaseId() {
  const year = new Date().getFullYear();
  const randomPart = Math.floor(100000 + Math.random() * 900000);
  return `FIB-${year}-${randomPart}`;
}

function validateApplication(rawBody) {
  if (!rawBody || typeof rawBody !== "object") {
    return { valid: false, error: "صيغة البيانات المرسلة غير صالحة." };
  }

  const applicantName = sanitizeText(rawBody.applicantName, 60);
  const characterName = sanitizeText(rawBody.characterName, 50);
  const discordUsername = sanitizeText(rawBody.discordUsername, 40);
  const reasons = sanitizeText(rawBody.reasons, 600);
  const bureauKnowledge = sanitizeText(rawBody.bureauKnowledge, 600);
  const pressureHandling = sanitizeText(rawBody.pressureHandling, 700);
  const age = Number(rawBody.age);
  const acceptRules = Boolean(rawBody.acceptRules);

  if (applicantName.length < 2) {
    return { valid: false, error: "يرجى إدخال اسمك بشكل صحيح." };
  }
  if (!/^[A-Za-z]+(?:[\s'-][A-Za-z]+)+$/.test(characterName)) {
    return { valid: false, error: "اسم الشخصية يجب أن يكون بالإنجليزية (الاسم الأول واسم العائلة)." };
  }
  if (!Number.isInteger(age) || age < 14 || age > 70) {
    return { valid: false, error: "العمر يجب أن يكون رقماً بين 14 و 70." };
  }
  if (discordUsername.length < 2 || /\s/.test(discordUsername)) {
    return { valid: false, error: "حساب الديسكورد غير صالح." };
  }
  if (reasons.length < 20 || bureauKnowledge.length < 20 || pressureHandling.length < 20) {
    return { valid: false, error: "يرجى كتابة إجابات واضحة ومفصلة في جميع الأسئلة." };
  }
  if (!acceptRules) {
    return { valid: false, error: "يجب الموافقة على شروط السيرفر وقطاع FIB." };
  }

  const caseId =
    typeof rawBody.caseId === "string" && /^FIB-\d{4}-\d{6}$/.test(rawBody.caseId)
      ? rawBody.caseId
      : generateCaseId();

  return {
    valid: true,
    caseId,
    data: {
      applicantName,
      characterName,
      age,
      discordUsername,
      reasons,
      bureauKnowledge,
      pressureHandling,
    },
  };
}

function buildDiscordPayload(data, caseId) {
  return {
    username: "Lords • FIB الاستخبارات",
    content: "📥 **طلب تجنيد جديد — قطاع FIB الاستخبارات (سيرفر Lords)**",
    embeds: [
      {
        title: `ملف متقدم جديد | ${data.characterName}`,
        color: 0x38bdf8,
        fields: [
          { name: "🆔 رقم الطلب", value: `\`${caseId}\``, inline: true },
          { name: "🏛️ السيرفر / القطاع", value: "Lords — FIB الاستخبارات", inline: true },
          { name: "💬 حساب الديسكورد", value: `\`${data.discordUsername}\``, inline: true },
          { name: "👤 اسم المتقدم", value: data.applicantName, inline: true },
          { name: "🪪 اسم الشخصية بالإنجليزي", value: `\`${data.characterName}\``, inline: true },
          { name: "🎂 العمر", value: `${data.age} سنة`, inline: true },
          { name: "📌 1. أسباب الانضمام للمكتب", value: data.reasons, inline: false },
          { name: "🕵️ 2. المعرفة بمكتب FIB", value: data.bureauKnowledge, inline: false },
          { name: "⚡ 3. التصرف تحت الضغط", value: data.pressureHandling, inline: false },
        ],
        footer: {
          text: "Lords RP • بوابة تقديم FIB الاستخبارات",
        },
        timestamp: new Date().toISOString(),
      },
    ],
  };
}

async function postToDiscordWebhook(webhookUrl, payload) {
  if (!webhookUrl || !webhookUrl.startsWith("https://discord.com/api/webhooks/")) {
    return { sent: false, reason: "missing_webhook" };
  }
  const response = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return { sent: response.ok, status: response.status };
}

async function sendDecisionToDiscord(webhookUrl, application) {
  if (!webhookUrl || !webhookUrl.startsWith("https://discord.com/api/webhooks/")) {
    return;
  }
  const colorMap = {
    "مقبول": 0x22c55e,
    "مرفوض": 0xef4444,
    "قيد المراجعة": 0x38bdf8,
    "لم يراجع": 0x94a3b8,
  };
  await postToDiscordWebhook(webhookUrl, {
    username: "Lords • FIB الاستخبارات",
    embeds: [
      {
        title: `تحديث حالة طلب | ${application.caseId}`,
        color: colorMap[application.status] || 0xe2b94b,
        fields: [
          { name: "🪪 الشخصية", value: application.characterName, inline: true },
          { name: "💬 الديسكورد", value: `\`${application.discordUsername}\``, inline: true },
          { name: "📌 القرار", value: `**${application.status}**`, inline: true },
          { name: "📝 ملاحظة القيادة", value: application.reviewerNote || "لا توجد ملاحظات.", inline: false },
          { name: "👮‍♂️ تمت المراجعة بواسطة", value: application.reviewedBy || "القيادة", inline: false },
        ],
        timestamp: new Date().toISOString(),
      },
    ],
  });
}

async function handleApplicationSubmission(rawBody, webhookUrl) {
  const validation = validateApplication(rawBody);
  if (!validation.valid) {
    return {
      status: 400,
      body: { error: validation.error },
    };
  }

  const payload = buildDiscordPayload(validation.data, validation.caseId);
  let discordSent = false;

  if (webhookUrl && webhookUrl.startsWith("https://discord.com/api/webhooks/")) {
    const discordResult = await postToDiscordWebhook(webhookUrl, payload);
    discordSent = discordResult.sent;
  }

  return {
    status: 200,
    body: {
      ok: true,
      caseId: validation.caseId,
      discordSent,
      record: {
        caseId: validation.caseId,
        ...validation.data,
        status: "لم يراجع",
        reviewerNote: "",
        reviewedBy: "",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    },
  };
}

module.exports = {
  validateApplication,
  buildDiscordPayload,
  postToDiscordWebhook,
  sendDecisionToDiscord,
  handleApplicationSubmission,
};
