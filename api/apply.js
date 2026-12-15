const { handleApplicationSubmission } = require("../lib/discord-handler");

/**
 * Vercel Serverless Function: POST /api/apply
 */
module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ error: "Method Not Allowed" });
    return;
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
    const result = await handleApplicationSubmission(body, process.env.DISCORD_WEBHOOK_URL);
    res.status(result.status).json(result.body);
  } catch (err) {
    res.status(500).json({ error: "حدث خطأ غير متوقع في الخادم." });
  }
};
