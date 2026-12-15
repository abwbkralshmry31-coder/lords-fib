/**
 * Cloudflare Pages Function: POST /api/apply
 */
export async function onRequestPost(context) {
  const { request, env } = context;
  const webhookUrl = env.DISCORD_WEBHOOK_URL;

  if (!webhookUrl || !webhookUrl.startsWith("https://discord.com/api/webhooks/")) {
    return jsonResponse({ error: "رابط DISCORD_WEBHOOK_URL غير مضبوط في إعدادات Cloudflare." }, 503);
  }

  let body;
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ error: "صيغة البيانات غير صالحة." }, 400);
  }

  const applicantName = String(body.applicantName || "").trim().slice(0, 60);
  const characterName = String(body.characterName || "").trim().slice(0, 50);
  const discordUsername = String(body.discordUsername || "").trim().slice(0, 40);
  const reasons = String(body.reasons || "").trim().slice(0, 600);
  const bureauKnowledge = String(body.bureauKnowledge || "").trim().slice(0, 600);
  const pressureHandling = String(body.pressureHandling || "").trim().slice(0, 700);
  const age = Number(body.age);

  if (
    applicantName.length < 2 ||
    !/^[A-Za-z]+(?:[\s'-][A-Za-z]+)+$/.test(characterName) ||
    !Number.isInteger(age) ||
    age < 14 ||
    age > 70 ||
    discordUsername.length < 2 ||
    /\s/.test(discordUsername) ||
    reasons.length < 20 ||
    bureauKnowledge.length < 20 ||
    pressureHandling.length < 20 ||
    !body.acceptRules
  ) {
    return jsonResponse({ error: "يرجى التأكد من صحة جميع الحقول المطلوبة." }, 400);
  }

  const caseId =
    typeof body.caseId === "string" && /^FIB-\d{4}-\d{6}$/.test(body.caseId)
      ? body.caseId
      : `FIB-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

  const payload = {
    username: "Lords • FIB الاستخبارات",
    content: "📥 **طلب تجنيد جديد — قطاع FIB الاستخبارات (سيرفر Lords)**",
    embeds: [
      {
        title: `ملف متقدم جديد | ${characterName}`,
        color: 0xe2b94b,
        fields: [
          { name: "🆔 رقم الطلب", value: `\`${caseId}\``, inline: true },
          { name: "🏛️ السيرفر / القطاع", value: "Lords — FIB الاستخبارات", inline: true },
          { name: "💬 حساب الديسكورد", value: `\`${discordUsername}\``, inline: true },
          { name: "👤 اسم المتقدم", value: applicantName, inline: true },
          { name: "🪪 اسم الشخصية بالإنجليزي", value: `\`${characterName}\``, inline: true },
          { name: "🎂 العمر", value: `${age} سنة`, inline: true },
          { name: "📌 1. أسباب الانضمام للمكتب", value: reasons, inline: false },
          { name: "🕵️ 2. المعرفة بمكتب FIB", value: bureauKnowledge, inline: false },
          { name: "⚡ 3. التصرف تحت الضغط", value: pressureHandling, inline: false },
        ],
        footer: { text: "Lords RP • بوابة تقديم FIB الاستخبارات" },
        timestamp: new Date().toISOString(),
      },
    ],
  };

  const discordResponse = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!discordResponse.ok) {
    return jsonResponse(
      { error: `فشل الإرسال إلى ديسكورد (${discordResponse.status}).` },
      502
    );
  }

  return jsonResponse({ ok: true, caseId }, 200);
}

function jsonResponse(data, status) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
