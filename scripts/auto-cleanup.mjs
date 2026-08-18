/**
 * 自动清理脚本 — 定时归档/删除不重要邮件
 *
 * 用法:
 *   node scripts/auto-cleanup.mjs
 *
 * 环境变量:
 *   AZURE_CLIENT_ID     — Azure AD 应用 ID
 *   AZURE_TENANT_ID     — Azure AD 租户 ID
 *   AZURE_CLIENT_SECRET — Azure AD 应用密钥 (client credentials flow)
 *
 * 可用 Windows 任务计划程序或 cron 定时运行此脚本
 */

// ─── 配置 ───
const GRAPH_API_BASE = "https://graph.microsoft.com/v1.0";
const SCOPES = ["https://graph.microsoft.com/.default"];

// 清理规则
const CLEANUP_CONFIG = {
  retentionDays: 7,         // 低优先级邮件保留天数
  mode: "archive",          // archive | delete
  batchSize: 50,            // 每次处理最多邮件数
  top: 100,                 // 每次拉取邮件数量
};

// 重要发件人白名单（域名匹配）
const IMPORTANT_SENDERS = [
  "u.nus.edu",
  "nus.edu.sg",
  "e1484071@u.nus.edu",
];

// 营销/通知特征
const PROMO_PATTERNS = [
  /unsubscribe/i, /newsletter/i, /deal|sale|discount|promo/i,
  /limited time|act now|don't miss/i, /free shipping|coupon/i,
];

const SOCIAL_DOMAINS = [
  "facebook.com", "instagram.com", "twitter.com", "x.com",
  "linkedin.com", "youtube.com", "tiktok.com", "discord.com",
  "github.com", "reddit.com",
];

const NOTIFICATION_PATTERNS = [
  /no-?reply/i, /noreply/i, /notification/i, /automated/i, /do not reply/i,
];

// ─── 认证 ───
async function getAccessToken() {
  const clientId = process.env.AZURE_CLIENT_ID;
  const tenantId = process.env.AZURE_TENANT_ID;
  const clientSecret = process.env.AZURE_CLIENT_SECRET;

  if (!clientId || !tenantId || !clientSecret) {
    console.error("❌ 缺少环境变量：AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_CLIENT_SECRET");
    console.error("   请在 .env 文件中配置，或通过环境变量传入");
    process.exit(1);
  }

  const tokenUrl = `https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: SCOPES.join(" "),
    grant_type: "client_credentials",
  });

  const resp = await fetch(tokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`获取 token 失败: ${err}`);
  }

  const data = await resp.json();
  return data.access_token;
}

// ─── Graph API 调用 ───
async function graphGet(token, endpoint) {
  const resp = await fetch(`${GRAPH_API_BASE}${endpoint}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!resp.ok) throw new Error(`Graph API 错误: ${resp.status} ${await resp.text()}`);
  return resp.json();
}

async function graphPost(token, endpoint, body) {
  const resp = await fetch(`${GRAPH_API_BASE}${endpoint}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`Graph API 错误: ${resp.status} ${await resp.text()}`);
  return resp.ok;
}

async function graphDelete(token, endpoint) {
  const resp = await fetch(`${GRAPH_API_BASE}${endpoint}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  return resp.ok;
}

// ─── 分类逻辑 ───
function isLowPriority(mail) {
  const sender = (mail.from?.emailAddress?.address || "").toLowerCase();
  const subject = (mail.subject || "").toLowerCase();
  const preview = (mail.bodyPreview || "").toLowerCase();
  const text = `${subject} ${preview}`;

  // 白名单发件人 → 不清理
  if (IMPORTANT_SENDERS.some((s) => sender.includes(s))) return false;

  // 营销推广
  if (PROMO_PATTERNS.some((p) => p.test(text))) return true;

  // 社交网络
  if (SOCIAL_DOMAINS.some((d) => sender.includes(d))) return true;

  // 自动通知
  if (NOTIFICATION_PATTERNS.some((p) => p.test(sender) || p.test(text))) return true;

  return false;
}

function isOldEnough(mail, retentionDays) {
  const age = Date.now() - new Date(mail.receivedDateTime).getTime();
  return age / (1000 * 60 * 60 * 24) > retentionDays;
}

// ─── 主流程 ───
async function main() {
  console.log("🧭 邮件审查 Agent — 自动清理脚本");
  console.log(`   时间: ${new Date().toLocaleString("zh-CN")}`);
  console.log(`   模式: ${CLEANUP_CONFIG.mode}`);
  console.log(`   保留天数: ${CLEANUP_CONFIG.retentionDays} 天\n`);

  // 1. 获取 token
  console.log("⏳ 获取 access token...");
  const token = await getAccessToken();
  console.log("✅ 认证成功\n");

  // 2. 获取最近邮件
  console.log(`⏳ 获取最近 ${CLEANUP_CONFIG.top} 封邮件...`);
  const mailsData = await graphGet(
    token,
    `/me/messages?$top=${CLEANUP_CONFIG.top}&$orderby=receivedDateTime desc&$select=id,subject,bodyPreview,receivedDateTime,from`
  );
  const mails = mailsData.value || [];
  console.log(`✅ 获取到 ${mails.length} 封邮件\n`);

  // 3. 筛选需要清理的邮件
  const toClean = mails.filter(
    (m) => isLowPriority(m) && isOldEnough(m, CLEANUP_CONFIG.retentionDays)
  );

  console.log(`📊 分析结果:`);
  console.log(`   总邮件: ${mails.length}`);
  console.log(`   需清理: ${toClean.length}`);
  console.log(`   保留: ${mails.length - toClean.length}\n`);

  if (toClean.length === 0) {
    console.log("✨ 没有需要清理的邮件");
    return;
  }

  // 4. 执行清理
  const batch = toClean.slice(0, CLEANUP_CONFIG.batchSize);
  console.log(`🧹 开始${CLEANUP_CONFIG.mode === "archive" ? "归档" : "删除"} ${batch.length} 封邮件...`);

  let success = 0;
  let failed = 0;

  for (const mail of batch) {
    try {
      if (CLEANUP_CONFIG.mode === "archive") {
        await graphPost(token, `/me/messages/${mail.id}/move`, { destinationId: "archive" });
      } else {
        await graphDelete(token, `/me/messages/${mail.id}`);
      }
      success++;
      console.log(`  ✅ [${success}] ${mail.subject?.slice(0, 40) || "(无主题)"}`);
    } catch (e) {
      failed++;
      console.error(`  ❌ 失败: ${mail.subject?.slice(0, 40)} — ${e.message}`);
    }
  }

  console.log(`\n📋 清理完成: 成功 ${success} 封, 失败 ${failed} 封`);
  console.log(`   时间: ${new Date().toLocaleString("zh-CN")}`);
}

main().catch((e) => {
  console.error("💥 脚本异常:", e.message);
  process.exit(1);
});
