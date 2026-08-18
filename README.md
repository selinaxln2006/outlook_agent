# 🧭 邮件审查 Agent — Outlook 侧边栏

> 重要邮件一目了然，不重要邮件自动清理。

## 功能

| 功能 | 说明 |
|------|------|
| **核心摘要** | 紧急/重要邮件在侧边栏集中展示，展开查看摘要 |
| **智能分类** | 自动将邮件分为 8 类（学业/求职/金融/个人/通知/社交/推广/其他） |
| **优先级标记** | 4 级优先级：🔴 紧急 → 🟠 重要 → 🟢 一般 → ⚪ 低 |
| **自动清理** | 定时归档/删除低优先级邮件（可配置保留天数） |
| **自定义规则** | 白名单发件人、重要关键词、屏蔽列表 |
| **Outlook 侧边栏** | 作为 Outlook Add-in 在侧边栏打开，可固定 |

---

## 架构

```
┌─────────────────────────────────┐
│     Outlook (桌面版 / 网页版)      │
│  ┌───────────────────────────┐  │
│  │   侧边栏 Task Pane (React)  │  │
│  │  • 核心摘要视图              │  │
│  │  • 全部邮件列表              │  │
│  │  • 设置面板                 │  │
│  └──────────┬────────────────┘  │
│             │ MSAL OAuth         │
│             ▼                    │
│  ┌───────────────────────────┐  │
│  │  Microsoft Graph API       │  │
│  │  • 读取邮件                 │  │
│  │  • 归档/删除邮件             │  │
│  └───────────────────────────┘  │
└─────────────────────────────────┘

┌─────────────────────────────────┐
│    定时清理脚本 (auto-cleanup)     │
│  • Client Credentials 认证       │
│  • 拉取 → 分类 → 归档/删除        │
│  • 由 Windows 任务计划程序触发     │
└─────────────────────────────────┘
```

---

## 快速开始

### 第 1 步：安装依赖

```bash
cd outlook-mail-agent
npm install
```

### 第 2 步：注册 Azure AD 应用

1. 打开 [Azure 门户](https://portal.azure.com) → Azure Active Directory → App registrations → New registration
2. 名称填 `MailAgent`，账户类型选「任何 Azure AD 目录中的账户和个人 Microsoft 账户」
3. 重定向 URI 选 `Single-page application (SPA)`，填 `https://localhost:3000/src/taskpane/index.html`
4. 注册后，记下 **Application (client) ID**
5. 进入 API permissions → Add permission → Microsoft Graph → Delegated permissions → 添加 `Mail.Read`、`Mail.ReadWrite`
6. （可选）如果要运行定时清理脚本：
   - 进入 Certificates & secrets → New client secret → 记下 **Client Secret**
   - 添加 Application permission：`Mail.ReadWrite`
   - 点击 Grant admin consent

### 第 3 步：配置环境变量

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入你的 Azure AD 应用 ID：

```
VITE_AZURE_CLIENT_ID=你的_client_id
AZURE_CLIENT_ID=你的_client_id
AZURE_TENANT_ID=你的_tenant_id
AZURE_CLIENT_SECRET=你的_client_secret
```

### 第 4 步：生成本地 HTTPS 证书

Outlook Add-in 需要 HTTPS。运行：

```bash
npx office-addin-dev-certs install
```

这会在系统中安装开发用证书，Vite 会自动使用。

### 第 5 步：启动开发服务器

```bash
npm run dev
```

服务器在 `https://localhost:3000` 运行。

### 第 6 步：在 Outlook 中侧载 Add-in

#### Outlook 网页版
1. 打开 [Outlook Web](https://outlook.office.com)
2. 设置 → 邮件 → 自定义操作 → 加载项 → 我的加载项
3. 点击「添加自定义加载项」→「添加文件」→ 选择 `manifest.xml`
4. 安装后，打开任意邮件，在功能区点击「打开邮件审查」

#### Outlook 桌面版
1. 打开 Outlook → 文件 → 选项 → 信任中心 → 信任中心设置
2. 受保护的视图 → 取消勾选所有选项（开发期间）
3. 关闭设置 → 点击功能区「获取加载项」→ 我的加载项
4. 滚动到底部 → 「添加自定义加载项」→ 上传 `manifest.xml`

---

## 定时清理配置

### Windows 任务计划程序

1. 打开「任务计划程序」（Win+R → `taskschd.msc`）
2. 创建基本任务
3. 触发器选择「每天」/「每周」/ 登录时
4. 操作选择「启动程序」：
   - 程序：`node.exe` 的完整路径
   - 参数：`scripts/auto-cleanup.mjs`
   - 起始位置：项目目录
5. 在环境变量中设置 `AZURE_CLIENT_ID`、`AZURE_TENANT_ID`、`AZURE_CLIENT_SECRET`

或者直接运行测试：
```bash
npm run cleanup
```

---

## 邮件分类规则

| 类别 | 特征 | 默认优先级 |
|------|------|-----------|
| 学业 (academic) | NUS 邮箱 / course, exam, grade 关键词 | important |
| 求职 (career) | interview, offer, position 关键词 | important |
| 金融 (finance) | statement, payment, transfer 关键词 | important |
| 个人 (personal) | 有正文内容的非通知邮件 | normal |
| 通知 (notification) | no-reply, noreply, automated | low |
| 社交 (social) | Facebook, LinkedIn, GitHub 等域名 | low |
| 推广 (promotion) | unsubscribe, sale, discount, newsletter | low |
| 其他 (other) | 不匹配以上类别 | normal |

### 优先级提升规则
- 白名单发件人 + 紧急关键词 → **critical**
- 命中 2+ 重要关键词 → **critical**
- 命中 1 个重要关键词 → **important**
- 未读 + 学业/求职/金融/个人 → **important**

---

## 项目结构

```
outlook-mail-agent/
├── manifest.xml                  # Outlook Add-in 清单
├── package.json
├── vite.config.ts
├── .env.example                  # 环境变量模板
├── scripts/
│   └── auto-cleanup.mjs          # 定时清理脚本
├── src/
│   ├── vite-env.d.ts
│   ├── types/
│   │   └── mail.ts               # 类型定义
│   ├── services/
│   │   ├── graph.ts              # Microsoft Graph API 集成
│   │   └── classifier.ts         # 邮件分类引擎
│   └── taskpane/
│       ├── index.html            # Task Pane 入口
│       ├── main.tsx              # React 入口
│       ├── App.tsx               # 主组件
│       ├── components/
│       │   ├── MailCard.tsx      # 邮件卡片
│       │   ├── SummaryView.tsx   # 核心摘要视图
│       │   └── SettingsPanel.tsx # 设置面板
│       └── styles/
│           └── main.css          # 全局样式
└── assets/                       # 图标资源
```

---

## 后续增强方向

- [ ] 接入 LLM (GPT-4/Claude) 生成邮件智能摘要和行动项
- [ ] 支持邮件快速回复模板
- [ ] 添加邮件统计仪表板（每日/每周收件分布）
- [ ] 支持多账户切换
- [ ] PWA 离线模式
