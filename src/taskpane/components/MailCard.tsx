import React from "react";
import type { ClassifiedMail, MailPriority, MailCategory } from "@/types/mail";

const PRIORITY_CONFIG: Record<MailPriority, { label: string; color: string; bg: string; icon: string }> = {
  critical: { label: "紧急", color: "#d13438", bg: "#fde7e9", icon: "🔴" },
  important: { label: "重要", color: "#ca5010", bg: "#fef0e4", icon: "🟠" },
  normal: { label: "一般", color: "#038387", bg: "#e0f2f1", icon: "🟢" },
  low: { label: "低", color: "#605e5c", bg: "#f3f2f1", icon: "⚪" },
};

const CATEGORY_LABELS: Record<MailCategory, string> = {
  academic: "学业",
  career: "求职",
  finance: "金融",
  personal: "个人",
  notification: "通知",
  social: "社交",
  promotion: "推广",
  other: "其他",
};

export default function MailCard({ mail }: { mail: ClassifiedMail }) {
  const pri = PRIORITY_CONFIG[mail.priority];
  const date = new Date(mail.receivedDateTime);
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  const dateStr = isToday
    ? date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });

  return (
    <a
      href={mail.webLink || "#"}
      target="_blank"
      rel="noopener noreferrer"
      className={`mail-card ${mail.isUnread ? "unread" : ""}`}
    >
      <div className="mail-card-priority" style={{ background: pri.bg }}>
        <span className="priority-icon">{pri.icon}</span>
      </div>

      <div className="mail-card-body">
        <div className="mail-card-top">
          <span className="mail-sender">{mail.sender.name}</span>
          <span className="mail-date">{dateStr}</span>
        </div>
        <div className="mail-subject">{mail.subject}</div>
        <div className="mail-preview">{mail.preview.slice(0, 80)}</div>
        <div className="mail-tags">
          <span className="tag" style={{ color: pri.color, background: pri.bg }}>
            {pri.label}
          </span>
          <span className="tag tag-category">{CATEGORY_LABELS[mail.category]}</span>
          {mail.hasAttachments && <span className="tag">📎</span>}
        </div>
      </div>
    </a>
  );
}
