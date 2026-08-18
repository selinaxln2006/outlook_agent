import React, { useState, useEffect, useCallback } from "react";
import { signIn, signOut, getRecentMails, batchCleanMails, normalizeMail } from "@/services/graph";
import { classifyMails, generateLocalSummary, shouldCleanMail, DEFAULT_PREFERENCES } from "@/services/classifier";
import type { ClassifiedMail, MailPriority, UserPreferences } from "@/types/mail";
import MailCard from "./components/MailCard";
import SummaryView from "./components/SummaryView";
import SettingsPanel from "./components/SettingsPanel";
import "./styles/main.css";

type Tab = "summary" | "all" | "settings";

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mails, setMails] = useState<ClassifiedMail[]>([]);
  const [activeTab, setActiveTab] = useState<Tab>("summary");
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [error, setError] = useState<string | null>(null);
  const [cleaningUp, setCleaningUp] = useState(false);
  const [cleanupResult, setCleanupResult] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState("");

  // 加载偏好
  useEffect(() => {
    const saved = localStorage.getItem("mail-agent-prefs");
    if (saved) {
      try {
        setPrefs({ ...DEFAULT_PREFERENCES, ...JSON.parse(saved) });
      } catch { /* ignore */ }
    }
  }, []);

  // 保存偏好
  const savePrefs = useCallback((newPrefs: UserPreferences) => {
    setPrefs(newPrefs);
    localStorage.setItem("mail-agent-prefs", JSON.stringify(newPrefs));
  }, []);

  // 登录
  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      const account = await signIn();
      setUserEmail(account.username);
      setIsLoggedIn(true);
      await loadMails();
    } catch (e: any) {
      setError(e.message || "登录失败，请检查 Azure AD 配置");
    } finally {
      setLoading(false);
    }
  };

  // 登出
  const handleSignOut = async () => {
    try {
      await signOut();
      setIsLoggedIn(false);
      setMails([]);
    } catch { /* ignore */ }
  };

  // 加载邮件
  const loadMails = async () => {
    setLoading(true);
    setError(null);
    try {
      const raw = await getRecentMails(50);
      const normalized = raw.map(normalizeMail);
      const classified = classifyMails(normalized, prefs);
      setMails(classified);
    } catch (e: any) {
      setError(e.message || "加载邮件失败");
    } finally {
      setLoading(false);
    }
  };

  // 清理不重要邮件
  const handleCleanup = async () => {
    setCleaningUp(true);
    setCleanupResult(null);
    try {
      const toClean = mails.filter((m) =>
        shouldCleanMail(m, prefs.cleanup.retentionDays)
      );

      if (toClean.length === 0) {
        setCleanupResult("没有需要清理的邮件");
        return;
      }

      const result = await batchCleanMails(
        toClean.slice(0, prefs.cleanup.batchSize).map((m) => m.id),
        prefs.cleanup.mode
      );

      setCleanupResult(
        `${prefs.cleanup.mode === "archive" ? "归档" : "删除"}完成：成功 ${result.success} 封，失败 ${result.failed} 封`
      );

      // 刷新列表
      await loadMails();
    } catch (e: any) {
      setCleanupResult(`清理失败：${e.message}`);
    } finally {
      setCleaningUp(false);
    }
  };

  // ─── 未登录界面 ───
  if (!isLoggedIn) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="login-icon">🧭</div>
          <h1>邮件审查 Agent</h1>
          <p className="login-subtitle">重要邮件一目了然，不重要邮件自动清理</p>
          <button
            className="btn btn-primary btn-large"
            onClick={handleSignIn}
            disabled={loading}
          >
            {loading ? "连接中..." : "登录 Outlook 账户"}
          </button>
          {error && <div className="error-banner">{error}</div>}
          <div className="login-hint">
            <p>首次使用需要配置 Azure AD 应用，详见项目 README</p>
          </div>
        </div>
      </div>
    );
  }

  // ─── 统计 ───
  const criticalMails = mails.filter((m) => m.priority === "critical");
  const importantMails = mails.filter((m) => m.priority === "important");
  const lowPriorityMails = mails.filter((m) => m.priority === "low");
  const cleanableCount = mails.filter((m) =>
    shouldCleanMail(m, prefs.cleanup.retentionDays)
  ).length;

  return (
    <div className="app">
      {/* 顶栏 */}
      <header className="app-header">
        <div className="header-left">
          <span className="app-title">🧭 邮件审查</span>
        </div>
        <div className="header-right">
          <button className="btn btn-icon" onClick={loadMails} title="刷新" disabled={loading}>
            {loading ? "⏳" : "🔄"}
          </button>
          <button className="btn btn-icon" onClick={handleSignOut} title="登出">
            ⏏
          </button>
        </div>
      </header>

      {/* 用户信息 */}
      <div className="user-bar">
        <span className="user-email">{userEmail}</span>
      </div>

      {/* Tab 切换 */}
      <nav className="tab-bar">
        <button
          className={`tab ${activeTab === "summary" ? "active" : ""}`}
          onClick={() => setActiveTab("summary")}
        >
          核心摘要
          {criticalMails.length > 0 && (
            <span className="badge badge-critical">{criticalMails.length}</span>
          )}
        </button>
        <button
          className={`tab ${activeTab === "all" ? "active" : ""}`}
          onClick={() => setActiveTab("all")}
        >
          全部邮件
          <span className="badge">{mails.length}</span>
        </button>
        <button
          className={`tab ${activeTab === "settings" ? "active" : ""}`}
          onClick={() => setActiveTab("settings")}
        >
          设置
        </button>
      </nav>

      {/* 内容区 */}
      <main className="app-content">
        {error && <div className="error-banner">{error}</div>}

        {activeTab === "summary" && (
          <SummaryView
            criticalMails={criticalMails}
            importantMails={importantMails}
            onRefresh={loadMails}
          />
        )}

        {activeTab === "all" && (
          <div className="mail-list">
            {mails.length === 0 && !loading && (
              <div className="empty-state">暂无邮件</div>
            )}
            {mails.map((mail) => (
              <MailCard key={mail.id} mail={mail} />
            ))}
          </div>
        )}

        {activeTab === "settings" && (
          <SettingsPanel
            prefs={prefs}
            onSave={savePrefs}
            cleanableCount={cleanableCount}
            onCleanup={handleCleanup}
            cleaningUp={cleaningUp}
            cleanupResult={cleanupResult}
          />
        )}
      </main>
    </div>
  );
}
