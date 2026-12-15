/**
 * الإعدادات الرئيسية لبوابة تقديم قطاع FIB الاستخبارات - سيرفر Lords
 */
window.LORDS_FIB_CONFIG = {
  serverName: "Lords",
  sectorName: "FIB الاستخبارات",

  // رابط نقطة النهاية الخلفية الآمنة (يعمل تلقائياً مع server.js و Vercel و Cloudflare Pages)
  apiEndpoint: "/api/apply",

  // خيار بديل للاستضافات الساكنة فقط (مثل GitHub Pages):
  // يفضل ترك هذا الحقل فارغاً واستخدام متغير البيئة DISCORD_WEBHOOK_URL في الخادم لحماية الرابط.
  directWebhookUrl: "",

  // تفعيل معاينة الطلب محلياً عندما لا يكون الخادم أو رابط الـ Webhook مضبوطاً بعد
  allowLocalPreviewFallback: true,

  validation: {
    minAge: 14,
    maxAge: 70,
    minAnswerLength: 20,
    cooldownSeconds: 60,
  },
};
