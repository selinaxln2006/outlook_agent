/**
 * Microsoft Graph API 服务 — 读取/删除/归档邮件
 * 使用 MSAL 进行 OAuth 认证
 */
import { PublicClientApplication, type AccountInfo } from "@azure/msal-browser";
import { Client } from "@microsoft/microsoft-graph-client";
import type { ClassifiedMail } from "@/types/mail";

// ─── Azure AD 应用配置 ───
// 这些值需要替换为你在 Azure 门户注册应用后获得的实际值
const MSAL_CONFIG = {
  auth: {
    clientId: import.meta.env.VITE_AZURE_CLIENT_ID || "YOUR_CLIENT_ID",
    authority: "https://login.microsoftonline.com/common",
    redirectUri: window.location.origin + "/src/taskpane/index.html",
  },
};

const SCOPES = ["Mail.Read", "Mail.ReadWrite", "Mail.Send"];

// ─── MSAL 实例 ───
let msalInstance: PublicClientApplication | null = null;
let graphClient: Client | null = null;

async function getMsalInstance(): Promise<PublicClientApplication> {
  if (!msalInstance) {
    msalInstance = new PublicClientApplication(MSAL_CONFIG);
    await msalInstance.initialize();
  }
  return msalInstance;
}

/** 登录并获取 access token */
export async function signIn(): Promise<AccountInfo> {
  const instance = await getMsalInstance();

  // 尝试静默登录
  try {
    const accounts = instance.getAllAccounts();
    if (accounts.length > 0) {
      instance.setActiveAccount(accounts[0]);
      const result = await instance.acquireTokenSilent({ scopes: SCOPES });
      initGraphClient(result.accessToken);
      return accounts[0];
    }
  } catch {
    // 静默失败，走交互式登录
  }

  // 交互式登录
  const result = await instance.loginPopup({ scopes: SCOPES });
  initGraphClient(result.accessToken);
  return result.account;
}

/** 登出 */
export async function signOut(): Promise<void> {
  const instance = await getMsalInstance();
  const accounts = instance.getAllAccounts();
  if (accounts.length > 0) {
    await instance.logoutPopup({ account: accounts[0] });
  }
  graphClient = null;
}

/** 初始化 Graph Client */
function initGraphClient(accessToken: string) {
  graphClient = Client.init({
    authProvider: (done) => done(null, accessToken),
  });
}

/** 确保已登录 */
function ensureClient(): Client {
  if (!graphClient) throw new Error("未登录，请先调用 signIn()");
  return graphClient;
}

// ─── 邮件 API ───

interface RawMail {
  id: string;
  subject: string;
  bodyPreview: string;
  receivedDateTime: string;
  hasAttachments: boolean;
  isRead: boolean;
  webLink: string;
  from?: { emailAddress?: { name?: string; address?: string } };
  body?: { content: string; contentType: string };
}

/** 获取最近的邮件 */
export async function getRecentMails(top: number = 50): Promise<RawMail[]> {
  const client = ensureClient();
  const response = await client
    .api("/me/messages")
    .select(
      "id,subject,bodyPreview,receivedDateTime,hasAttachments,isRead,webLink,from,body"
    )
    .top(top)
    .orderby("receivedDateTime desc")
    .get();

  return response.value || [];
}

/** 删除邮件 */
export async function deleteMail(mailId: string): Promise<void> {
  const client = ensureClient();
  await client.api(`/me/messages/${mailId}`).delete();
}

/** 归档邮件（移动到 Archive 文件夹） */
export async function archiveMail(mailId: string): Promise<void> {
  const client = ensureClient();
  await client.api(`/me/messages/${mailId}/move`).post({
    destinationId: "archive",
  });
}

/** 批量归档/删除邮件 */
export async function batchCleanMails(
  mailIds: string[],
  mode: "archive" | "delete"
): Promise<{ success: number; failed: number }> {
  let success = 0;
  let failed = 0;

  for (const id of mailIds) {
    try {
      if (mode === "archive") {
        await archiveMail(id);
      } else {
        await deleteMail(id);
      }
      success++;
    } catch {
      failed++;
    }
  }

  return { success, failed };
}

/** 将原始邮件转换为标准格式 */
export function normalizeMail(raw: RawMail): Omit<ClassifiedMail, "priority" | "category" | "summary" | "actionItems"> {
  return {
    id: raw.id,
    subject: raw.subject || "(无主题)",
    sender: {
      name: raw.from?.emailAddress?.name || "未知",
      address: raw.from?.emailAddress?.address || "",
    },
    receivedDateTime: raw.receivedDateTime,
    preview: raw.bodyPreview || "",
    hasAttachments: raw.hasAttachments || false,
    isUnread: !raw.isRead,
    bodyPreview: raw.bodyPreview || "",
    webLink: raw.webLink,
  };
}
