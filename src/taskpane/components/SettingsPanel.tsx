import React, { useState } from "react";
import type { UserPreferences, CleanupConfig } from "@/types/mail";

interface Props {
  prefs: UserPreferences;
  onSave: (prefs: UserPreferences) => void;
  cleanableCount: number;
  onCleanup: () => void;
  cleaningUp: boolean;
  cleanupResult: string | null;
}

export default function SettingsPanel({
  prefs,
  onSave,
  cleanableCount,
  onCleanup,
  cleaningUp,
  cleanupResult,
}: Props) {
  const [localPrefs, setLocalPrefs] = useState<UserPreferences>(prefs);
  const [sendersInput, setSendersInput] = useState(prefs.importantSenders.join("\n"));
  const [keywordsInput, setKeywordsInput] = useState(prefs.importantKeywords.join("\n"));

  const updateCleanup = (patch: Partial<CleanupConfig>) => {
    setLocalPrefs({
      ...localPrefs,
      cleanup: { ...localPrefs.cleanup, ...patch },
    });
  };

  const handleSave = () => {
    onSave({
      ...localPrefs,
      importantSenders: sendersInput.split("\n").map((s) => s.trim()).filter(Boolean),
      importantKeywords: keywordsInput.split("\n").map((s) => s.trim()).filter(Boolean),
    });
  };

  return (
    <div className="settings-panel">
      {/* 清理操作 */}
      <section className="settings-section">
        <h3>🧹 邮件清理</h3>
        <div className="setting-row">
          <label>
            <input
              type="checkbox"
              checked={localPrefs.cleanup.enabled}
              onChange={(e) => updateCleanup({ enabled: e.target.checked })}
            />
            启用自动清理
          </label>
        </div>

        <div className="setting-row">
          <label>低优先级邮件保留天数</label>
          <input
            type="number"
            min={1}
            max={90}
            value={localPrefs.cleanup.retentionDays}
            onChange={(e) => updateCleanup({ retentionDays: Number(e.target.value) })}
            className="input-number"
          />
        </div>

        <div className="setting-row">
          <label>清理方式</label>
          <select
            value={localPrefs.cleanup.mode}
            onChange={(e) => updateCleanup({ mode: e.target.value as "archive" | "delete" })}
          >
            <option value="archive">归档（推荐）</option>
            <option value="delete">永久删除</option>
          </select>
        </div>

        <div className="setting-row">
          <label>每次清理最大数量</label>
          <input
            type="number"
            min={1}
            max={200}
            value={localPrefs.cleanup.batchSize}
            onChange={(e) => updateCleanup({ batchSize: Number(e.target.value) })}
            className="input-number"
          />
        </div>

        <div className="cleanup-action">
          <div className="cleanup-info">
            当前有 <strong>{cleanableCount}</strong> 封邮件可清理
          </div>
          <button
            className="btn btn-primary"
            onClick={onCleanup}
            disabled={cleaningUp || cleanableCount === 0}
          >
            {cleaningUp ? "清理中..." : `立即清理`}
          </button>
          {cleanupResult && <div className="cleanup-result">{cleanupResult}</div>}
        </div>
      </section>

      {/* 重要发件人 */}
      <section className="settings-section">
        <h3>📌 重要发件人白名单</h3>
        <p className="setting-hint">每行一个邮箱地址或域名（如 nus.edu.sg）</p>
        <textarea
          className="input-textarea"
          rows={4}
          value={sendersInput}
          onChange={(e) => setSendersInput(e.target.value)}
          placeholder="nus.edu.sg&#10;e1484071@u.nus.edu"
        />
      </section>

      {/* 关键词 */}
      <section className="settings-section">
        <h3>🔑 重要关键词</h3>
        <p className="setting-hint">命中关键词的邮件会被标记为重要，每行一个</p>
        <textarea
          className="input-textarea"
          rows={6}
          value={keywordsInput}
          onChange={(e) => setKeywordsInput(e.target.value)}
          placeholder="interview&#10;deadline&#10;exam"
        />
      </section>

      <button className="btn btn-primary btn-block" onClick={handleSave}>
        保存设置
      </button>
    </div>
  );
}
