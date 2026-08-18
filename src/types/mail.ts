/** 邮件分类等级 */
export type MailPriority = "critical" | "important" | "normal" | "low";

/** 邮件分类标签 */
export type MailCategory =
  | "academic"      // 学业相关
  | "career"        // 求职/实习
  | "finance"       // 金融/银行
  | "personal"      // 个人通信
  | "notification"  // 通知/订阅
  | "social"        // 社交网络
  | "promotion"     // 营销推广
  | "other";

/** 分类后的邮件对象 */
export interface ClassifiedMail {
  id: string;
  subject: string;
  sender: {
    name: string;
    address: string;
  };
  receivedDateTime: string;
  preview: string;
  hasAttachments: boolean;
  isUnread: boolean;
  bodyPreview: string;
  priority: MailPriority;
  category: MailCategory;
  summary?: string;       // AI 生成的摘要（仅 critical/important）
  actionItems?: string[]; // 需要关注的行动项
  webLink?: string;
}

/** 清理配置 */
export interface CleanupConfig {
  enabled: boolean;
  /** 低优先级邮件保留天数 */
  retentionDays: number;
  /** 自动归档还是删除 */
  mode: "archive" | "delete";
  /** 每次清理最大数量 */
  batchSize: number;
  /** 要清理的类别 */
  categoriesToClean: MailCategory[];
}

/** 默认清理配置 */
export const DEFAULT_CLEANUP_CONFIG: CleanupConfig = {
  enabled: true,
  retentionDays: 7,
  mode: "archive",
  batchSize: 50,
  categoriesToClean: ["promotion", "social", "notification"],
};

/** 用户偏好配置 */
export interface UserPreferences {
  /** 重要发件人白名单 */
  importantSenders: string[];
  /** 关键词列表（命中则标为重要） */
  importantKeywords: string[];
  /** 屏蔽发件人列表 */
  blockedSenders: string[];
  cleanup: CleanupConfig;
}
