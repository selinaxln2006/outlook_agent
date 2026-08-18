/**
 * 邮件分类引擎 — 规则 + 关键词匹配
 * 后续可接入 LLM 做更智能的分类和摘要生成
 */
import type {
  ClassifiedMail,
  MailPriority,
  MailCategory,
  UserPreferences,
} from "@/types/mail";
import type { normalizeMail } from "./graph";

type NormalizedMail = ReturnType<typeof normalizeMail>;

// ─── 默认偏好 ───
export const DEFAULT_PREFERENCES: UserPreferences = {
  importantSenders: [
    "u.nus.edu",           // NUS 邮件
    "nus.edu.sg",
    "outlook.com",         // 个人重要联系
    "e1484071@u.nus.edu",  // 自己
  ],
  importantKeywords: [
    // 学业
    "exam", "deadline", "assignment", "submission", "grade",
    "course", "register", "enroll", "withdraw", "academic",
    // 求职
    "interview", "offer", "application", "recruit", "resume",
    "position", "opportunity", "internship",
    // 金融
    "portfolio", "transaction", "statement", "payment", "invoice",
    "transfer", "alert", "verification", "security",
    // 紧急
    "urgent", "important", "action required", "immediate",
    "deadline", "reminder", "confirm",
  ],
  blockedSenders: [],
  cleanup: {
    enabled: true,
    retentionDays: 7,
    mode: "archive" as const,
    batchSize: 50,
    categoriesToClean: ["promotion", "social", "notification"],
  },
};

// ─── 营销/通知特征 ───
const PROMOTION_PATTERNS = [
  /unsubscribe/i,
  /opt.?out/i,
  /mailing list/i,
  /newsletter/i,
  /deal|sale|discount|offer|promo/i,
  /limited time|act now|don't miss/i,
  /free shipping|coupon|voucher/i,
];

const SOCIAL_DOMAINS = [
  "facebook.com", "instagram.com", "twitter.com", "x.com",
  "linkedin.com", "youtube.com", "tiktok.com", "discord.com",
  "github.com", "reddit.com",
];

const NOTIFICATION_PATTERNS = [
  /no-?reply/i,
  /noreply/i,
  /notification/i,
  /automated/i,
  /do not reply/i,
  /system message/i,
];

// ─── 分类逻辑 ───

function detectCategory(mail: NormalizedMail): MailCategory {
  const senderAddr = mail.sender.address.toLowerCase();
  const senderName = mail.sender.name.toLowerCase();
  const subject = mail.subject.toLowerCase();
  const preview = mail.preview.toLowerCase();
  const text = `${subject} ${preview}`;

  // 社交网络
  if (SOCIAL_DOMAINS.some((d) => senderAddr.includes(d) || senderName.includes(d))) {
    return "social";
  }

  // 营销推广
  if (PROMOTION_PATTERNS.some((p) => p.test(text) || p.test(senderName))) {
    return "promotion";
  }

  // 通知
  if (NOTIFICATION_PATTERNS.some((p) => p.test(senderAddr) || p.test(text))) {
    return "notification";
  }

  // 学业
  if (
    senderAddr.includes("nus.edu") ||
    senderAddr.includes("u.nus.edu") ||
    /\b(course|exam|grade|assignment|lecture|tutorial|module|semester)\b/i.test(text)
  ) {
    return "academic";
  }

  // 求职
  if (/\b(interview|offer|position|career|recruit|job|intern)\b/i.test(text)) {
    return "career";
  }

  // 金融
  if (/\b(statement|payment|transfer|transaction|balance|invoice|bank)\b/i.test(text)) {
    return "finance";
  }

  // 个人通信（有回复内容，非自动通知）
  if (mail.preview.length > 20 && !NOTIFICATION_PATTERNS.some((p) => p.test(senderAddr))) {
    return "personal";
  }

  return "other";
}

function detectPriority(
  mail: NormalizedMail,
  category: MailCategory,
  prefs: UserPreferences
): MailPriority {
  const senderAddr = mail.sender.address.toLowerCase();
  const text = `${mail.subject} ${mail.preview}`.toLowerCase();

  // 屏蔽列表
  if (prefs.blockedSenders.some((s) => senderAddr.includes(s.toLowerCase()))) {
    return "low";
  }

  // 白名单发件人 → critical
  if (prefs.importantSenders.some((s) => senderAddr.includes(s.toLowerCase()))) {
    // 进一步检查是否含紧急关键词
    if (/\b(urgent|deadline|exam|interview|offer|action required)\b/i.test(text)) {
      return "critical";
    }
    return "important";
  }

  // 关键词匹配
  const keywordHits = prefs.importantKeywords.filter((kw) =>
    text.includes(kw.toLowerCase())
  );

  if (keywordHits.length >= 2) return "critical";
  if (keywordHits.length === 1) return "important";

  // 未读 + 个人/学业/求职/金融 → important
  if (mail.isUnread && ["academic", "career", "finance", "personal"].includes(category)) {
    return "important";
  }

  // 营销/社交/通知 → low
  if (["promotion", "social"].includes(category)) {
    return "low";
  }

  if (category === "notification") return "low";

  return "normal";
}

/** 对单封邮件进行分类 */
export function classifyMail(
  mail: NormalizedMail,
  prefs: UserPreferences = DEFAULT_PREFERENCES
): ClassifiedMail {
  const category = detectCategory(mail);
  const priority = detectPriority(mail, category, prefs);

  return {
    ...mail,
    priority,
    category,
    // 摘要和行动项后续由 LLM 生成
    summary: undefined,
    actionItems: undefined,
  };
}

/** 批量分类邮件 */
export function classifyMails(
  mails: NormalizedMail[],
  prefs: UserPreferences = DEFAULT_PREFERENCES
): ClassifiedMail[] {
  return mails.map((m) => classifyMail(m, prefs));
}

/** 生成本地摘要（不依赖 LLM 的简易版本） */
export function generateLocalSummary(mail: ClassifiedMail): string {
  const parts: string[] = [];

  parts.push(`📌 ${mail.subject}`);
  parts.push(`👤 ${mail.sender.name} <${mail.sender.address}>`);

  const date = new Date(mail.receivedDateTime);
  parts.push(`🕐 ${date.toLocaleString("zh-CN")}`);

  if (mail.hasAttachments) parts.push("📎 含附件");

  // 提取预览的前 200 字符作为摘要
  const preview = mail.bodyPreview.slice(0, 200);
  if (preview) parts.push(`\n${preview}${mail.bodyPreview.length > 200 ? "..." : ""}`);

  return parts.join("\n");
}

/** 判断邮件是否应该被清理 */
export function shouldCleanMail(
  mail: ClassifiedMail,
  retentionDays: number
): boolean {
  if (mail.priority === "critical" || mail.priority === "important") return false;

  const age = Date.now() - new Date(mail.receivedDateTime).getTime();
  const ageDays = age / (1000 * 60 * 60 * 24);

  return ageDays > retentionDays;
}
