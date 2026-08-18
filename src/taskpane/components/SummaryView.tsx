import React, { useState } from "react";
import type { ClassifiedMail } from "@/types/mail";
import { generateLocalSummary } from "@/services/classifier";

interface Props {
  criticalMails: ClassifiedMail[];
  importantMails: ClassifiedMail[];
  onRefresh: () => void;
}

export default function SummaryView({ criticalMails, importantMails, onRefresh }: Props) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedId(expandedId === id ? null : id);
  };

  return (
    <div className="summary-view">
      {/* 紧急邮件 */}
      {criticalMails.length > 0 && (
        <section className="summary-section section-critical">
          <div className="section-header">
            <h2>🔴 需要立即关注</h2>
            <span className="section-count">{criticalMails.length}</span>
          </div>
          {criticalMails.map((mail) => (
            <div key={mail.id} className="summary-item critical">
              <div className="summary-item-header" onClick={() => toggleExpand(mail.id)}>
                <div className="summary-item-title">
                  <span className="summary-unread-dot" />
                  {mail.subject}
                </div>
                <span className="summary-sender">{mail.sender.name}</span>
              </div>
              {expandedId === mail.id && (
                <div className="summary-detail">
                  <pre className="summary-text">{generateLocalSummary(mail)}</pre>
                  {mail.webLink && (
                    <a href={mail.webLink} target="_blank" rel="noopener noreferrer" className="btn btn-link">
                      在 Outlook 中打开 →
                    </a>
                  )}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* 重要邮件 */}
      {importantMails.length > 0 && (
        <section className="summary-section section-important">
          <div className="section-header">
            <h2>🟠 重要邮件</h2>
            <span className="section-count">{importantMails.length}</span>
          </div>
          {importantMails.map((mail) => (
            <div key={mail.id} className="summary-item important">
              <div className="summary-item-header" onClick={() => toggleExpand(mail.id)}>
                <div className="summary-item-title">
                  {mail.isUnread && <span className="summary-unread-dot" />}
                  {mail.subject}
                </div>
                <span className="summary-sender">{mail.sender.name}</span>
              </div>
              {expandedId === mail.id && (
                <div className="summary-detail">
                  <pre className="summary-text">{generateLocalSummary(mail)}</pre>
                  {mail.webLink && (
                    <a href={mail.webLink} target="_blank" rel="noopener noreferrer" className="btn btn-link">
                      在 Outlook 中打开 →
                    </a>
                  )}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      {/* 空状态 */}
      {criticalMails.length === 0 && importantMails.length === 0 && (
        <div className="empty-state">
          <div className="empty-icon">✨</div>
          <p>没有需要关注的紧急邮件</p>
          <button className="btn btn-text" onClick={onRefresh}>
            刷新检查
          </button>
        </div>
      )}
    </div>
  );
}
