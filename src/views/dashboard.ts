// ============================================================
// src/views/dashboard.ts
// Institutional AfricaCrypto Custody Vault Admin Website
// ============================================================

export function getDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AfricaCrypto Custody Vault — Admin Console</title>
  <link rel="icon" type="image/png" href="/assets/africa-crypto-logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #060a13;
      --sidebar: #090f1d;
      --card: #0e1627;
      --card-2: #121c31;
      --border: rgba(148, 163, 184, 0.13);
      --border-strong: rgba(148, 163, 184, 0.24);
      --text: #f8fafc;
      --muted: #94a3b8;
      --dim: #64748b;
      --teal: #00a884;
      --teal-soft: rgba(0, 168, 132, 0.14);
      --green: #10b981;
      --gold: #facc15;
      --gold-soft: rgba(250, 204, 21, 0.13);
      --red: #ef4444;
      --red-soft: rgba(239, 68, 68, 0.14);
      --blue: #38bdf8;
      --blue-soft: rgba(56, 189, 248, 0.13);
      --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      --font-mono: 'JetBrains Mono', monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      min-height: 100vh;
      display: flex;
      background-image:
        radial-gradient(circle at 12% 8%, rgba(0, 168, 132, 0.08) 0%, transparent 36%),
        radial-gradient(circle at 92% 92%, rgba(250, 204, 21, 0.05) 0%, transparent 36%);
    }
    .tricolor-top {
      position: fixed;
      top: 0; left: 0; right: 0;
      height: 3px;
      background: linear-gradient(90deg, #009a7b 0%, #00a651 45%, #fdd10a 72%, #e31e24 100%);
      z-index: 60;
    }

    /* Sidebar */
    .sidebar {
      width: 264px;
      flex-shrink: 0;
      background: var(--sidebar);
      border-right: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      padding: 1.35rem 1rem 1.15rem;
      position: sticky;
      top: 0;
      height: 100vh;
      z-index: 40;
    }
    .brand-box {
      display: flex;
      align-items: center;
      gap: 0.78rem;
      padding: 0.55rem 0.6rem 1.25rem;
      border-bottom: 1px solid var(--border);
      margin-bottom: 1rem;
    }
    .brand-emblem {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: #ffffff;
      padding: 5px;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(255,255,255,0.2);
      flex-shrink: 0;
    }
    .brand-emblem img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .brand-title {
      font-size: 0.96rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      line-height: 1.2;
    }
    .brand-sub {
      font-size: 0.71rem;
      color: var(--teal);
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      margin-top: 2px;
    }

    .nav-label {
      font-size: 0.68rem;
      font-weight: 700;
      color: var(--dim);
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 0.4rem 0.75rem;
      margin-top: 0.25rem;
    }
    .nav-btn {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 0.72rem;
      padding: 0.7rem 0.85rem;
      margin-bottom: 0.25rem;
      border: 1px solid transparent;
      border-radius: 10px;
      background: transparent;
      color: var(--muted);
      font-family: var(--font-sans);
      font-size: 0.87rem;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
      transition: all 0.15s ease;
    }
    .nav-btn:hover {
      background: rgba(255, 255, 255, 0.04);
      color: var(--text);
    }
    .nav-btn.active {
      background: linear-gradient(135deg, rgba(0, 168, 132, 0.18), rgba(0, 168, 132, 0.06));
      color: #ffffff;
      border-color: rgba(0, 168, 132, 0.36);
      box-shadow: 0 4px 14px rgba(0, 168, 132, 0.12);
    }
    .nav-btn svg {
      width: 17px;
      height: 17px;
      flex-shrink: 0;
      opacity: 0.9;
    }

    .sidebar-foot {
      margin-top: auto;
      padding-top: 1rem;
      border-top: 1px solid var(--border);
      display: flex;
      flex-direction: column;
      gap: 0.65rem;
    }
    .wordmark-card {
      background: #ffffff;
      border-radius: 10px;
      padding: 0.5rem 0.75rem;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .wordmark-card img {
      width: 100%;
      max-height: 36px;
      object-fit: contain;
      display: block;
    }
    .logout-btn {
      width: 100%;
      padding: 0.62rem 0.85rem;
      border-radius: 9px;
      background: rgba(239, 68, 68, 0.1);
      border: 1px solid rgba(239, 68, 68, 0.28);
      color: #fca5a5;
      font-family: var(--font-sans);
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .logout-btn:hover {
      background: rgba(239, 68, 68, 0.2);
      color: #ffffff;
    }

    /* Main Layout */
    .main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      background: rgba(6, 10, 19, 0.86);
      backdrop-filter: blur(12px);
      border-bottom: 1px solid var(--border);
      padding: 0.95rem 1.8rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .topbar-left {
      display: flex;
      align-items: center;
      gap: 0.85rem;
    }
    .mobile-menu-btn {
      display: none;
      background: var(--card);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 0.45rem 0.65rem;
      border-radius: 8px;
      cursor: pointer;
      font-weight: 700;
    }
    .page-title {
      font-size: 1.18rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }
    .page-sub {
      font-size: 0.78rem;
      color: var(--muted);
      margin-top: 1px;
    }
    .topbar-right {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      flex-wrap: wrap;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.36rem 0.78rem;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 700;
      border: 1px solid transparent;
    }
    .pill-ok { background: var(--teal-soft); color: #34d399; border-color: rgba(0, 168, 132, 0.32); }
    .pill-warn { background: var(--gold-soft); color: #fde047; border-color: rgba(250, 204, 21, 0.34); }
    .pill-danger { background: var(--red-soft); color: #fca5a5; border-color: rgba(239, 68, 68, 0.36); }
    .pill-info { background: var(--blue-soft); color: #7dd3fc; border-color: rgba(56, 189, 248, 0.3); }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      box-shadow: 0 0 8px currentColor;
    }

    .content {
      padding: 1.6rem 1.8rem 2.5rem;
      max-width: 1380px;
      width: 100%;
      margin: 0 auto;
    }
    .tab-view { display: none; }
    .tab-view.active { display: block; animation: fadeIn 0.18s ease; }
    @keyframes fadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: translateY(0); } }

    /* Hero Banner (Overview) */
    .hero-banner {
      background: linear-gradient(135deg, rgba(0, 168, 132, 0.14) 0%, rgba(14, 22, 39, 0.96) 55%, rgba(250, 204, 21, 0.08) 100%);
      border: 1px solid rgba(0, 168, 132, 0.25);
      border-radius: 16px;
      padding: 1.25rem 1.45rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.25rem;
      flex-wrap: wrap;
      margin-bottom: 1.35rem;
    }
    .hero-left {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    .hero-logo-wrap {
      background: #ffffff;
      border-radius: 12px;
      padding: 0.45rem 0.9rem;
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35);
      flex-shrink: 0;
    }
    .hero-logo-wrap img {
      height: 36px;
      width: auto;
      display: block;
      object-fit: contain;
    }
    .hero-title { font-size: 1.05rem; font-weight: 800; }
    .hero-desc { font-size: 0.82rem; color: var(--muted); margin-top: 2px; }

    /* Grid & Cards */
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
      margin-bottom: 1.35rem;
    }
    .kpi-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 1.15rem 1.25rem;
      position: relative;
      overflow: hidden;
    }
    .kpi-label {
      font-size: 0.74rem;
      font-weight: 700;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin-bottom: 0.45rem;
    }
    .kpi-val {
      font-size: 1.72rem;
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.1;
    }
    .kpi-sub {
      font-size: 0.76rem;
      color: var(--dim);
      margin-top: 0.45rem;
    }

    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 15px;
      padding: 1.35rem 1.4rem;
      margin-bottom: 1.35rem;
    }
    .card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .card-title {
      font-size: 1rem;
      font-weight: 800;
      letter-spacing: -0.01em;
      display: flex;
      align-items: center;
      gap: 0.55rem;
    }
    .card-sub {
      font-size: 0.8rem;
      color: var(--muted);
      margin-top: 2px;
    }
    .split-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
      gap: 1.25rem;
    }

    /* Buttons & Inputs */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.45rem;
      padding: 0.6rem 1rem;
      border-radius: 9px;
      border: 1px solid transparent;
      font-family: var(--font-sans);
      font-size: 0.82rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary {
      background: linear-gradient(135deg, #00a884, #008a6b);
      color: #ffffff;
      box-shadow: 0 6px 16px rgba(0, 168, 132, 0.24);
    }
    .btn-primary:hover:not(:disabled) { transform: translateY(-1px); }
    .btn-secondary {
      background: var(--card-2);
      color: var(--text);
      border-color: var(--border-strong);
    }
    .btn-secondary:hover:not(:disabled) { border-color: var(--teal); }
    .btn-danger {
      background: #dc2626;
      color: #ffffff;
    }
    .btn-danger:hover:not(:disabled) { background: #b91c1c; }
    .btn-sm { padding: 0.32rem 0.65rem; font-size: 0.74rem; border-radius: 7px; }

    .input, select {
      width: 100%;
      padding: 0.64rem 0.85rem;
      background: #070b15;
      border: 1px solid var(--border-strong);
      border-radius: 9px;
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 0.86rem;
      outline: none;
    }
    .input:focus, select:focus {
      border-color: var(--teal);
      box-shadow: 0 0 0 2px rgba(0, 168, 132, 0.2);
    }
    .form-row {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      align-items: flex-end;
    }
    .form-group { flex: 1; min-width: 170px; }
    .form-label {
      display: block;
      font-size: 0.75rem;
      font-weight: 700;
      color: var(--muted);
      margin-bottom: 0.35rem;
    }

    /* Tables */
    .table-wrap {
      overflow-x: auto;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: #090e1a;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.82rem;
      text-align: left;
    }
    th {
      padding: 0.75rem 0.95rem;
      background: #0d1526;
      color: var(--muted);
      font-size: 0.71rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border-bottom: 1px solid var(--border);
      white-space: nowrap;
    }
    td {
      padding: 0.75rem 0.95rem;
      border-bottom: 1px solid rgba(148, 163, 184, 0.08);
      vertical-align: middle;
    }
    tr:last-child td { border-bottom: none; }
    tr:hover td { background: rgba(255, 255, 255, 0.02); }
    .mono { font-family: var(--font-mono); font-size: 0.78rem; }
    .addr-cell {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      font-family: var(--font-mono);
      font-size: 0.76rem;
      color: #e2e8f0;
    }
    .chip-wrap { display: flex; flex-wrap: wrap; gap: 0.3rem; }
    .chip {
      background: rgba(148, 163, 184, 0.11);
      color: #cbd5e1;
      border: 1px solid rgba(148, 163, 184, 0.16);
      padding: 0.14rem 0.46rem;
      border-radius: 6px;
      font-size: 0.69rem;
      font-weight: 700;
      font-family: var(--font-mono);
    }

    pre.console {
      background: #050811;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 0.9rem 1rem;
      font-family: var(--font-mono);
      font-size: 0.76rem;
      color: #a7f3d0;
      overflow-x: auto;
      max-height: 290px;
      line-height: 1.5;
      margin-top: 0.8rem;
    }

    /* Sub-tabs */
    .subtabs {
      display: inline-flex;
      background: #090f1d;
      padding: 0.28rem;
      border-radius: 10px;
      border: 1px solid var(--border);
      gap: 0.25rem;
      margin-bottom: 1rem;
    }
    .subtab {
      background: transparent;
      border: none;
      color: var(--muted);
      padding: 0.45rem 0.9rem;
      border-radius: 8px;
      font-family: var(--font-sans);
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
    }
    .subtab.active {
      background: var(--teal-soft);
      color: #34d399;
    }

    /* Toast */
    .toast-box {
      position: fixed;
      right: 1.35rem;
      bottom: 1.35rem;
      z-index: 90;
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
    }
    .toast {
      background: #0f172a;
      border: 1px solid rgba(0, 168, 132, 0.45);
      color: #f8fafc;
      padding: 0.72rem 1rem;
      border-radius: 10px;
      font-size: 0.82rem;
      font-weight: 600;
      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.45);
    }
    .toast.err { border-color: rgba(239, 68, 68, 0.5); color: #fecaca; }

    @media (max-width: 960px) {
      .sidebar {
        position: fixed;
        left: -280px;
        transition: left 0.2s ease;
      }
      .sidebar.open { left: 0; }
      .mobile-menu-btn { display: inline-flex; }
      .content { padding: 1.1rem; }
      .topbar { padding: 0.85rem 1.1rem; }
      .split-grid { grid-template-columns: 1fr; }
    }
  </style>
</head>
<body>
  <div class="tricolor-top"></div>

  <aside id="sidebar" class="sidebar">
    <div class="brand-box">
      <div class="brand-emblem">
        <img src="/assets/africa-crypto-logo.png" alt="AfricaCrypto Icon" />
      </div>
      <div>
        <div class="brand-title">AfricaCrypto</div>
        <div class="brand-sub">Custody Vault</div>
      </div>
    </div>

    <div class="nav-label">Operations</div>
    <button class="nav-btn active" data-tab="overview">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>
      Overview &amp; Reserves
    </button>
    <button class="nav-btn" data-tab="vaults">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
      Vaults &amp; Users
    </button>
    <button class="nav-btn" data-tab="transactions">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>
      Transactions Ledger
    </button>

    <div class="nav-label">Governance</div>
    <button class="nav-btn" data-tab="webhooks">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/></svg>
      Webhooks &amp; Callbacks
    </button>
    <button class="nav-btn" data-tab="treasury">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
      Treasury &amp; Controls
    </button>
    <button class="nav-btn" data-tab="assets">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9 12h6"/><path d="M12 9v6"/></svg>
      Assets &amp; Sandbox
    </button>

    <div class="sidebar-foot">
      <div class="wordmark-card">
        <img src="/assets/africa-crypto-wordmark.jpg" alt="AfricaCrypto Wordmark" />
      </div>
      <button id="logoutBtn" type="button" class="logout-btn">Sign Out (End 2FA Session)</button>
    </div>
  </aside>

  <main class="main">
    <header class="topbar">
      <div class="topbar-left">
        <button id="mobileMenuBtn" class="mobile-menu-btn" type="button">Menu</button>
        <div>
          <div id="topbarTitle" class="page-title">Custody Overview &amp; Omnibus Reserves</div>
          <div class="page-sub">MPC/BIP44 Multi-Chain Infrastructure • Phase 1 Live (10 Networks / 22 Assets)</div>
        </div>
      </div>
      <div class="topbar-right">
        <span id="globalSecurityBadge" class="pill pill-ok"><span class="dot"></span> Vault Operational</span>
        <span class="pill pill-info">2FA Session Active</span>
        <button id="globalRefreshBtn" type="button" class="btn btn-secondary btn-sm">Refresh Data</button>
      </div>
    </header>

    <div class="content">
      <!-- ==================== TAB 1: OVERVIEW ==================== -->
      <section id="tab-overview" class="tab-view active">
        <div class="hero-banner">
          <div class="hero-left">
            <div class="hero-logo-wrap">
              <img src="/assets/africa-crypto-wordmark.jpg" alt="AfricaCrypto" />
            </div>
            <div>
              <div class="hero-title">Institutional Self-Custody Vault Command Center</div>
              <div class="hero-desc">Real-time omnibus treasury, gas station monitors, user HD wallets, and automated Fireblocks-compatible webhooks.</div>
            </div>
          </div>
          <div style="display:flex; gap:0.55rem; flex-wrap:wrap;">
            <button id="refreshChainBtn" type="button" class="btn btn-primary btn-sm">Query Live On-Chain Balances</button>
            <button type="button" class="btn btn-secondary btn-sm" onclick="switchTab('treasury')">Emergency Controls</button>
          </div>
        </div>

        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-label">Registered Vault Users</div>
            <div id="kpiUsers" class="kpi-val">—</div>
            <div id="kpiWalletsSub" class="kpi-sub">Loading derived wallets...</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Deposits &amp; Auto-Sweeps</div>
            <div id="kpiDeposits" class="kpi-val">—</div>
            <div id="kpiSweepsSub" class="kpi-sub">Loading sweep activity...</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Omnibus Withdrawals</div>
            <div id="kpiWithdrawals" class="kpi-val">—</div>
            <div id="kpiWithdrawalsSub" class="kpi-sub">Loading payout status...</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Network Coverage</div>
            <div id="kpiCoverage" class="kpi-val">22 / 10</div>
            <div class="kpi-sub">22 Active Currencies across 10 Chains</div>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Omnibus Vault &amp; Gas Station Matrix (10 Mainnets)</div>
              <div class="card-sub">Central cold/warm liquidity reserves (OMNIBUS_SYSTEM) &amp; sweep gas tanks</div>
            </div>
            <span id="onchainUpdatedBadge" class="pill pill-info">Click "Query Live On-Chain Balances" to fetch RPC balances</span>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Network</th>
                  <th>Omnibus Reserve Address</th>
                  <th>Omnibus On-Chain</th>
                  <th>Gas Station Address</th>
                  <th>Gas Balance</th>
                  <th>Confs</th>
                  <th>Supported Assets</th>
                </tr>
              </thead>
              <tbody id="networkMatrixBody">
                <tr><td colspan="7" style="color:var(--muted); text-align:center;">Loading network matrix...</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="split-grid">
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Outgoing Withdrawal Gatekeeper</div>
                <div class="card-sub">Instant kill-switch stored in RDS <code>cv_config</code></div>
              </div>
              <span id="pauseStatePill" class="pill pill-ok">Checking...</span>
            </div>
            <p id="pauseAuditText" style="font-size:0.81rem; color:var(--muted); margin-bottom:0.9rem;">Loading current policy state...</p>
            <div style="display:flex; gap:0.6rem; flex-wrap:wrap;">
              <button id="quickPauseBtn" type="button" class="btn btn-danger btn-sm">Emergency Pause Withdrawals</button>
              <button id="quickResumeBtn" type="button" class="btn btn-primary btn-sm">Resume Normal Operations</button>
            </div>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Exchange Policy Snapshot</div>
                <div class="card-sub">Verified settings coordinating with AfricaCrypto .NET backend</div>
              </div>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:0.7rem; font-size:0.82rem;">
              <div style="background:#090e1a; padding:0.75rem; border-radius:10px; border:1px solid var(--border);">
                <div style="color:var(--dim); font-size:0.72rem;">Auto-Sweep Threshold</div>
                <div id="cfgSweepThreshold" style="font-weight:800; font-size:1.05rem; margin-top:3px;">$50 USD</div>
              </div>
              <div style="background:#090e1a; padding:0.75rem; border-radius:10px; border:1px solid var(--border);">
                <div style="color:var(--dim); font-size:0.72rem;">Vault Withdrawal Fees</div>
                <div id="cfgFeeMode" style="font-weight:800; font-size:1.05rem; margin-top:3px; color:#34d399;">0 (Handled by .NET)</div>
              </div>
              <div style="background:#090e1a; padding:0.75rem; border-radius:10px; border:1px solid var(--border);">
                <div style="color:var(--dim); font-size:0.72rem;">Reconciliation Schedule</div>
                <div id="cfgReconCron" class="mono" style="font-weight:700; margin-top:4px;">0 */6 * * *</div>
              </div>
              <div style="background:#090e1a; padding:0.75rem; border-radius:10px; border:1px solid var(--border);">
                <div style="color:var(--dim); font-size:0.72rem;">Large Tx Alert</div>
                <div id="cfgAlertUsd" style="font-weight:800; font-size:1.05rem; margin-top:3px;">$10,000 USD</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- ==================== TAB 2: VAULTS & USERS ==================== -->
      <section id="tab-vaults" class="tab-view">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Registered Custody Users &amp; HD Wallets</div>
              <div class="card-sub">Search real users created via <code>POST /api/v1/wallets</code> or inspect any user ID</div>
            </div>
            <div class="form-row" style="max-width:440px; width:100%;">
              <div class="form-group" style="min-width:200px;">
                <input id="userSearchInput" class="input" type="text" placeholder="Search externalUserId (e.g. OMNIBUS_SYSTEM, user-africa-888)" />
              </div>
              <button id="userSearchBtn" type="button" class="btn btn-primary">Search</button>
            </div>
          </div>

          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>External User ID</th>
                  <th>Derivation Index</th>
                  <th>Active Chain Wallets</th>
                  <th>Created At</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody id="usersTableBody">
                <tr><td colspan="5" style="color:var(--muted); text-align:center;">Loading users...</td></tr>
              </tbody>
            </table>
          </div>
        </div>

        <div id="userDetailCard" class="card" style="display:none;">
          <div class="card-head">
            <div>
              <div id="userDetailTitle" class="card-title">User Vault Inspector</div>
              <div class="card-sub">Derived multi-chain deposit addresses &amp; manual sweep trigger</div>
            </div>
            <button id="closeUserDetailBtn" type="button" class="btn btn-secondary btn-sm">Close Inspector</button>
          </div>
          <div class="table-wrap" style="margin-bottom:1rem;">
            <table>
              <thead>
                <tr>
                  <th>Network</th>
                  <th>Deposit Address</th>
                  <th>BIP44 Path</th>
                  <th>Manual Sweep</th>
                </tr>
              </thead>
              <tbody id="userWalletsDetailBody"></tbody>
            </table>
          </div>
          <div class="card-title" style="font-size:0.9rem;">Ledger Balances &amp; Recent User Withdrawals</div>
          <pre id="userBalancesPre" class="console"></pre>
        </div>
      </section>

      <!-- ==================== TAB 3: TRANSACTIONS ==================== -->
      <section id="tab-transactions" class="tab-view">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Live Custody Transaction Ledger</div>
              <div class="card-sub">On-chain deposits, omnibus payouts, and auto-sweeps recorded in RDS</div>
            </div>
            <button id="refreshTxBtn" type="button" class="btn btn-secondary btn-sm">Refresh Ledger</button>
          </div>

          <div class="subtabs">
            <button class="subtab active" data-tx-pane="deposits">Deposits (<span id="txDepCount">0</span>)</button>
            <button class="subtab" data-tx-pane="withdrawals">Withdrawals (<span id="txWdCount">0</span>)</button>
            <button class="subtab" data-tx-pane="sweeps">Omnibus Sweeps (<span id="txSwCount">0</span>)</button>
          </div>

          <div id="txPaneDeposits" class="table-wrap">
            <table>
              <thead>
                <tr><th>User</th><th>Network / Asset</th><th>Amount</th><th>Confs</th><th>Status</th><th>Tx Hash</th><th>Detected</th></tr>
              </thead>
              <tbody id="txDepositsBody"></tbody>
            </table>
          </div>

          <div id="txPaneWithdrawals" class="table-wrap" style="display:none;">
            <table>
              <thead>
                <tr><th>User</th><th>Network / Asset</th><th>Gross / Net</th><th>Destination</th><th>Status</th><th>Tx Hash</th><th>Created</th></tr>
              </thead>
              <tbody id="txWithdrawalsBody"></tbody>
            </table>
          </div>

          <div id="txPaneSweeps" class="table-wrap" style="display:none;">
            <table>
              <thead>
                <tr><th>Network / Asset</th><th>Amount</th><th>From Address</th><th>To Omnibus</th><th>Status</th><th>Tx Hash</th><th>Created</th></tr>
              </thead>
              <tbody id="txSweepsBody"></tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ==================== TAB 4: WEBHOOKS ==================== -->
      <section id="tab-webhooks" class="tab-view">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Configured Outbound Webhook Endpoint</div>
              <div class="card-sub">Signed transaction status callbacks sent to AfricaCrypto exchange</div>
            </div>
            <div style="display:flex; gap:0.55rem; flex-wrap:wrap;">
              <button id="refreshWebhooksBtn" type="button" class="btn btn-secondary btn-sm">Refresh</button>
              <button id="sendTestWebhookBtn" type="button" class="btn btn-primary btn-sm">Send Live Test Ping</button>
            </div>
          </div>

          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:0.85rem; margin-bottom:1rem;">
            <div style="background:#090e1a; border:1px solid var(--border); border-radius:10px; padding:0.85rem;">
              <div style="font-size:0.72rem; color:var(--dim); font-weight:700; text-transform:uppercase;">Target Webhook URL</div>
              <div id="whTargetUrl" class="mono" style="margin-top:4px; word-break:break-all; color:#38bdf8;">Loading...</div>
            </div>
            <div style="background:#090e1a; border:1px solid var(--border); border-radius:10px; padding:0.85rem;">
              <div style="font-size:0.72rem; color:var(--dim); font-weight:700; text-transform:uppercase;">Signature &amp; Format Mode</div>
              <div id="whModeInfo" style="margin-top:4px; font-weight:700;">—</div>
            </div>
            <div style="background:#090e1a; border:1px solid var(--border); border-radius:10px; padding:0.85rem;">
              <div style="font-size:0.72rem; color:var(--dim); font-weight:700; text-transform:uppercase;">JWS Key &amp; Retries</div>
              <div id="whKeyInfo" class="mono" style="margin-top:4px;">—</div>
            </div>
          </div>

          <pre id="whPingResultPre" class="console" style="display:none; margin-bottom:1rem;"></pre>

          <div class="card-head" style="margin-top:0.5rem;">
            <div>
              <div class="card-title" style="font-size:0.95rem;">Outbound Webhook Delivery Log</div>
              <div class="card-sub">Live HTTP callback status codes &amp; notification payloads (since last server start)</div>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead>
                <tr><th>Event Type</th><th>Event ID</th><th>HTTP Status</th><th>Attempts</th><th>Delivered At</th><th>Payload Preview</th></tr>
              </thead>
              <tbody id="whDeliveriesBody">
                <tr><td colspan="6" style="color:var(--muted); text-align:center;">Click Webhooks tab or Refresh to load delivery history...</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ==================== TAB 5: TREASURY & CONTROLS ==================== -->
      <section id="tab-treasury" class="tab-view">
        <div class="split-grid">
          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Emergency Circuit Breaker</div>
                <div class="card-sub">Halt or resume ALL user and omnibus withdrawals immediately</div>
              </div>
              <span id="treasuryPausePill" class="pill pill-ok">Checking...</span>
            </div>
            <div class="form-group" style="margin-bottom:0.85rem;">
              <label class="form-label" for="pauseReasonInput">Audit Reason (stored in RDS)</label>
              <input id="pauseReasonInput" class="input" type="text" placeholder="e.g. Scheduled maintenance or security check" />
            </div>
            <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
              <button id="pauseBtn" type="button" class="btn btn-danger">Pause All Outgoing Transfers</button>
              <button id="resumeBtn" type="button" class="btn btn-primary">Resume Outgoing Transfers</button>
            </div>
            <div id="pauseStatus" class="mono" style="margin-top:0.8rem; color:var(--muted);"></div>
          </div>

          <div class="card">
            <div class="card-head">
              <div>
                <div class="card-title">Omnibus Reserve Payout</div>
                <div class="card-sub">Broadcast an institutional withdrawal directly from Omnibus Vault</div>
              </div>
            </div>
            <div class="form-row" style="margin-bottom:0.75rem;">
              <div class="form-group">
                <label class="form-label" for="omniAssetSelect">Asset</label>
                <select id="omniAssetSelect"></select>
              </div>
              <div class="form-group">
                <label class="form-label" for="omniNetworkInput">Matched Network</label>
                <input id="omniNetworkInput" class="input" type="text" readonly />
              </div>
            </div>
            <div class="form-row" style="margin-bottom:0.85rem;">
              <div class="form-group" style="flex:2;">
                <label class="form-label" for="omniDestInput">Destination Address</label>
                <input id="omniDestInput" class="input mono" type="text" placeholder="Destination wallet address" />
              </div>
              <div class="form-group">
                <label class="form-label" for="omniAmountInput">Amount</label>
                <input id="omniAmountInput" class="input" type="text" placeholder="0.00" />
              </div>
            </div>
            <button id="omniWithdrawBtn" type="button" class="btn btn-primary">Send From Omnibus Vault</button>
            <pre id="omniResultPre" class="console" style="display:none;"></pre>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">10-Network Ledger vs On-Chain Reconciliation</div>
              <div class="card-sub">Verifies internal user ledger liability against real Omnibus on-chain balances</div>
            </div>
            <button id="runReconciliationBtn" type="button" class="btn btn-primary btn-sm">Run Live Reconciliation Now</button>
          </div>
          <div id="reconciliationTableWrap" class="table-wrap" style="display:none;">
            <table>
              <thead>
                <tr><th>Network</th><th>Asset</th><th>Internal Ledger</th><th>On-Chain Omnibus</th><th>Discrepancy</th><th>Status</th></tr>
              </thead>
              <tbody id="reconciliationBody"></tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Configured Withdrawal Fees (RDS <code>cv_config</code>)</div>
              <div class="card-sub">Set to 0 when AfricaCrypto .NET backend handles user withdrawal fees</div>
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Config Key</th><th>Value</th><th>Description</th></tr></thead>
              <tbody id="feesConfigBody"></tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- ==================== TAB 5: ASSETS & SANDBOX ==================== -->
      <section id="tab-assets" class="tab-view">
        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Phase 1 Active Currencies (22 Assets / 10 Chains)</div>
              <div class="card-sub">Verified mainnet token contracts, decimal precision, and Fireblocks-compatible asset IDs</div>
            </div>
            <span class="pill pill-ok">Phase 1 Live</span>
          </div>
          <div class="table-wrap" style="margin-bottom:1rem;">
            <table>
              <thead><tr><th>Asset ID</th><th>Network</th><th>Type</th><th>Decimals</th><th>Mainnet Contract Address</th></tr></thead>
              <tbody id="assetsCatalogBody"></tbody>
            </table>
          </div>
          <div style="background:#090e1a; border:1px solid var(--border); border-radius:10px; padding:0.9rem 1rem; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:0.75rem;">
            <div>
              <div style="font-size:0.84rem; font-weight:700;">Phase 2 Roadmap Chains (Deferred)</div>
              <div style="font-size:0.78rem; color:var(--muted);">ATOM (Cosmos), DASH, HBAR (Hedera), NEO, SUI, XLM (Stellar)</div>
            </div>
            <span class="pill pill-warn">Scheduled for Phase 2</span>
          </div>
        </div>

        <div class="card">
          <div class="card-head">
            <div>
              <div class="card-title">Developer Diagnostics &amp; API Sandbox</div>
              <div class="card-sub">Safe internal probes (use dedicated test user IDs—avoid mutating production ledger)</div>
            </div>
            <button id="pingHealthBtn" type="button" class="btn btn-secondary btn-sm">Probe /health</button>
          </div>

          <div class="form-row" style="margin-bottom:1rem;">
            <div class="form-group">
              <label class="form-label" for="sbUserId">Test External User ID</label>
              <input id="sbUserId" class="input" type="text" value="manager-review-001" />
            </div>
            <button id="sbDeriveBtn" type="button" class="btn btn-primary">Derive / Fetch 10 Addresses</button>
            <button id="sbBalanceBtn" type="button" class="btn btn-secondary">Check Ledger Balance</button>
            <button id="sbEventsBtn" type="button" class="btn btn-secondary">Recent Webhook Events</button>
          </div>
          <pre id="sandboxOutputPre" class="console">// Ready — run a sandbox probe above to inspect live JSON response...</pre>
        </div>
      </section>
    </div>
  </main>

  <div id="toastBox" class="toast-box"></div>

  <script>
    var cachedOverview = null;
    var cachedCatalog = [];

    function esc(val) {
      return String(val == null ? '' : val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function shortHash(h) {
      if (!h) return '—';
      var s = String(h);
      if (s.length <= 18) return s;
      return s.slice(0, 10) + '...' + s.slice(-8);
    }

    function fmtDate(d) {
      if (!d) return '—';
      try { return new Date(d).toISOString().replace('T', ' ').slice(0, 19) + 'Z'; } catch (e) { return String(d); }
    }

    function toast(msg, isErr) {
      var box = document.getElementById('toastBox');
      var el = document.createElement('div');
      el.className = 'toast' + (isErr ? ' err' : '');
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(function() { if (el.parentNode) el.parentNode.removeChild(el); }, 3400);
    }

    function copyText(text) {
      if (!text) return;
      navigator.clipboard.writeText(text).then(function() {
        toast('Copied: ' + shortHash(text));
      }).catch(function() {
        toast('Copy failed', true);
      });
    }

    function explorerUrl(network, txHash) {
      if (!txHash || String(txHash).indexOf('0xdep_') === 0) return null;
      var map = {
        ETH: 'https://etherscan.io/tx/',
        BSC: 'https://bscscan.com/tx/',
        POLYGON: 'https://polygonscan.com/tx/',
        AVAX: 'https://snowtrace.io/tx/',
        BTC: 'https://mempool.space/tx/',
        LTC: 'https://blockchair.com/litecoin/transaction/',
        DOGE: 'https://blockchair.com/dogecoin/transaction/',
        TRX: 'https://tronscan.org/#/transaction/',
        SOL: 'https://solscan.io/tx/',
        XRP: 'https://xrpscan.com/tx/'
      };
      return map[network] ? map[network] + encodeURIComponent(txHash) : null;
    }

    function statusBadgeHtml(status) {
      var st = String(status || '').toUpperCase();
      var cls = 'pill-info';
      if (st === 'COMPLETED' || st === 'OK' || st === 'ACTIVE') cls = 'pill-ok';
      else if (st === 'FAILED' || st === 'MISMATCH' || st === 'CANCELLED') cls = 'pill-danger';
      else if (st === 'CONFIRMING' || st === 'BROADCASTING' || st === 'UNCONFIRMED') cls = 'pill-warn';
      return '<span class="pill ' + cls + '">' + esc(st) + '</span>';
    }

    function switchTab(tabName) {
      var titles = {
        overview: 'Custody Overview & Omnibus Reserves',
        vaults: 'Vault Users & HD Deposit Wallets',
        transactions: 'Live Custody Transaction Ledger',
        webhooks: 'Outbound Webhooks & Notification Activity',
        treasury: 'Treasury, Omnibus Payout & Circuit Breaker',
        assets: 'Phase 1 Asset Directory & Developer Sandbox'
      };
      document.getElementById('topbarTitle').textContent = titles[tabName] || 'Custody Admin';
      var btns = document.querySelectorAll('.nav-btn');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-tab') === tabName);
      }
      var panes = document.querySelectorAll('.tab-view');
      for (var j = 0; j < panes.length; j++) {
        panes[j].classList.toggle('active', panes[j].id === 'tab-' + tabName);
      }
      document.getElementById('sidebar').classList.remove('open');
      if (tabName === 'vaults') loadUsers();
      if (tabName === 'transactions') loadTransactions();
      if (tabName === 'webhooks') loadWebhooks();
    }

    async function apiJson(url, opts) {
      var res = await fetch(url, opts);
      if (res.status === 401) {
        window.location.href = '/';
        throw new Error('Session expired');
      }
      var data = await res.json();
      if (!res.ok || data.success === false) {
        throw new Error(data.error || ('Request failed (' + res.status + ')'));
      }
      return data;
    }

    function renderOverview(data, catalog) {
      cachedOverview = data;
      cachedCatalog = catalog || [];
      var s = data.stats;
      var sec = data.security;

      document.getElementById('kpiUsers').textContent = String(s.totalUsers);
      document.getElementById('kpiWalletsSub').textContent = s.totalWallets + ' active chain wallets derived';
      document.getElementById('kpiDeposits').textContent = String(s.completedDeposits) + ' / ' + String(s.totalDeposits);
      document.getElementById('kpiSweepsSub').textContent = s.totalSweeps + ' sweeps to Omnibus • ' + s.activeApiKeys + ' API keys';
      document.getElementById('kpiWithdrawals').textContent = String(s.completedWithdrawals) + ' / ' + String(s.totalWithdrawals);
      document.getElementById('kpiWithdrawalsSub').textContent = s.failedWithdrawals + ' failed withdrawals';
      document.getElementById('kpiCoverage').textContent = s.supportedAssets + ' / ' + s.supportedNetworks;

      var paused = Boolean(sec.emergencyPause);
      var gBadge = document.getElementById('globalSecurityBadge');
      var pPill = document.getElementById('pauseStatePill');
      var tPill = document.getElementById('treasuryPausePill');
      if (paused) {
        gBadge.className = 'pill pill-danger';
        gBadge.innerHTML = '<span class="dot"></span> EMERGENCY PAUSED';
        pPill.className = 'pill pill-danger'; pPill.textContent = 'PAUSED (503)';
        tPill.className = 'pill pill-danger'; tPill.textContent = 'PAUSED (503)';
      } else {
        gBadge.className = 'pill pill-ok';
        gBadge.innerHTML = '<span class="dot"></span> Vault Operational';
        pPill.className = 'pill pill-ok'; pPill.textContent = 'ACTIVE (NORMAL)';
        tPill.className = 'pill pill-ok'; tPill.textContent = 'ACTIVE (NORMAL)';
      }

      document.getElementById('pauseAuditText').textContent =
        'Last note: ' + (sec.pauseReason || 'Operational') +
        (sec.pauseUpdatedBy ? (' • Updated by ' + sec.pauseUpdatedBy) : '') +
        (sec.pauseUpdatedAt ? (' at ' + fmtDate(sec.pauseUpdatedAt)) : '');

      document.getElementById('cfgSweepThreshold').textContent = '$' + sec.sweepThresholdUsd + ' USD';
      document.getElementById('cfgReconCron').textContent = sec.reconciliationCron;
      document.getElementById('cfgAlertUsd').textContent = '$' + Number(sec.withdrawalAlertUsd).toLocaleString() + ' USD';

      renderNetworkMatrix(data.networks, null);
      renderFeesTable(data.withdrawalFees || []);
      renderAssetsCatalog(cachedCatalog);
      populateOmnibusSelect(cachedCatalog);
    }

    function renderNetworkMatrix(networks, onchainList) {
      var onchainByNet = {};
      if (onchainList) {
        for (var i = 0; i < onchainList.length; i++) {
          onchainByNet[onchainList[i].network] = onchainList[i];
        }
      }

      var rows = [];
      for (var j = 0; j < networks.length; j++) {
        var n = networks[j];
        var live = onchainByNet[n.network];
        var omniBalHtml = '<span style="color:var(--dim);">Not queried</span>';
        var gasBalHtml = '<span style="color:var(--dim);">Min ' + esc(n.gasThreshold) + ' ' + esc(n.nativeAsset) + '</span>';

        if (live) {
          omniBalHtml = live.omnibusBalance !== null
            ? '<strong class="mono">' + esc(live.omnibusBalance) + ' ' + esc(n.nativeAsset) + '</strong>'
            : '<span style="color:#fca5a5; font-size:0.74rem;">' + esc(live.error || 'RPC error') + '</span>';

          if (live.gasStationBalance !== null) {
            var gBadge = live.gasHealthy
              ? '<span class="pill pill-ok" style="padding:0.15rem 0.5rem;">OK</span>'
              : '<span class="pill pill-warn" style="padding:0.15rem 0.5rem;">LOW GAS</span>';
            gasBalHtml = '<div style="display:flex; align-items:center; gap:0.45rem;"><span class="mono">' +
              esc(live.gasStationBalance) + '</span> ' + gBadge + '</div>';
          } else {
            gasBalHtml = '<span style="color:#fca5a5; font-size:0.74rem;">' + esc(live.error || 'RPC error') + '</span>';
          }
        }

        var chips = [];
        for (var a = 0; a < n.assets.length; a++) {
          chips.push('<span class="chip">' + esc(n.assets[a]) + '</span>');
        }

        rows.push(
          '<tr>' +
            '<td><strong>' + esc(n.network) + '</strong> <span style="color:var(--dim); font-size:0.74rem;">(' + esc(n.nativeAsset) + ')</span></td>' +
            '<td><span class="addr-cell">' + esc(shortHash(n.omnibusAddress)) +
              ' <button class="btn btn-secondary btn-sm" data-copy="' + esc(n.omnibusAddress) + '">Copy</button></span></td>' +
            '<td>' + omniBalHtml + '</td>' +
            '<td><span class="addr-cell">' + esc(shortHash(n.gasStationAddress)) +
              ' <button class="btn btn-secondary btn-sm" data-copy="' + esc(n.gasStationAddress) + '">Copy</button></span></td>' +
            '<td>' + gasBalHtml + '</td>' +
            '<td class="mono">' + esc(n.requiredConfirmations) + '</td>' +
            '<td><div class="chip-wrap">' + chips.join('') + '</div></td>' +
          '</tr>'
        );
      }
      document.getElementById('networkMatrixBody').innerHTML = rows.join('');
    }

    function renderFeesTable(fees) {
      var tbody = document.getElementById('feesConfigBody');
      if (!fees.length) {
        tbody.innerHTML = '<tr><td colspan="3" style="color:var(--muted);">No withdrawal fee keys found</td></tr>';
        return;
      }
      var allZero = true;
      var html = fees.map(function(f) {
        if (Number(f.value) !== 0) allZero = false;
        return '<tr><td class="mono">' + esc(f.key) + '</td><td class="mono"><strong>' + esc(f.value) + '</strong></td><td style="color:var(--muted);">' + esc(f.description || '') + '</td></tr>';
      }).join('');
      tbody.innerHTML = html;
      document.getElementById('cfgFeeMode').textContent = allZero ? '0 (Handled by .NET)' : 'Custom Vault Fees';
    }

    function renderAssetsCatalog(catalog) {
      var tbody = document.getElementById('assetsCatalogBody');
      tbody.innerHTML = catalog.map(function(c) {
        return '<tr>' +
          '<td class="mono"><strong>' + esc(c.asset) + '</strong></td>' +
          '<td>' + esc(c.network) + '</td>' +
          '<td>' + (c.type === 'Native' ? '<span class="pill pill-info">Native Coin</span>' : '<span class="pill pill-ok">Token</span>') + '</td>' +
          '<td class="mono">' + esc(c.decimals) + '</td>' +
          '<td class="mono" style="color:var(--muted);">' + (c.contract ? esc(c.contract) : 'Native Chain Asset') + '</td>' +
        '</tr>';
      }).join('');
    }

    function populateOmnibusSelect(catalog) {
      var sel = document.getElementById('omniAssetSelect');
      if (sel.options.length > 0) return;
      sel.innerHTML = catalog.map(function(c) {
        return '<option value="' + esc(c.asset) + '" data-network="' + esc(c.network) + '">' + esc(c.asset) + ' (' + esc(c.network) + ')</option>';
      }).join('');
      syncOmniNetwork();
    }

    function syncOmniNetwork() {
      var sel = document.getElementById('omniAssetSelect');
      var opt = sel.options[sel.selectedIndex];
      document.getElementById('omniNetworkInput').value = opt ? opt.getAttribute('data-network') : '';
    }

    async function loadOverview() {
      try {
        var res = await apiJson('/admin-portal/overview');
        renderOverview(res.data, res.assetsCatalog);
      } catch (err) {
        toast('Failed to load overview: ' + err.message, true);
      }
    }

    async function loadOnChainBalances() {
      var btn = document.getElementById('refreshChainBtn');
      var badge = document.getElementById('onchainUpdatedBadge');
      btn.disabled = true;
      btn.textContent = 'Querying 10 Mainnets...';
      badge.textContent = 'Fetching RPC balances...';
      try {
        var res = await apiJson('/admin-portal/onchain-balances');
        if (cachedOverview) {
          renderNetworkMatrix(cachedOverview.networks, res.data);
        }
        badge.textContent = 'Synced at ' + new Date().toISOString().slice(11, 19) + 'Z';
        toast('Live on-chain Omnibus & Gas balances updated');
      } catch (err) {
        badge.textContent = 'RPC check error';
        toast('On-chain balance query failed: ' + err.message, true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Query Live On-Chain Balances';
      }
    }

    async function loadUsers() {
      var q = document.getElementById('userSearchInput').value.trim();
      var url = '/admin-portal/users' + (q ? ('?search=' + encodeURIComponent(q)) : '');
      try {
        var res = await apiJson(url);
        var users = res.data || [];
        var tbody = document.getElementById('usersTableBody');
        if (!users.length) {
          tbody.innerHTML = '<tr><td colspan="5" style="color:var(--muted); text-align:center;">No matching users found</td></tr>';
          return;
        }
        tbody.innerHTML = users.map(function(u) {
          return '<tr>' +
            '<td class="mono"><strong>' + esc(u.externalUserId) + '</strong></td>' +
            '<td class="mono">' + esc(u.derivationIndex) + '</td>' +
            '<td><span class="pill pill-info">' + esc(u.walletCount) + ' chains</span></td>' +
            '<td class="mono" style="color:var(--muted);">' + esc(fmtDate(u.createdAt)) + '</td>' +
            '<td><button class="btn btn-secondary btn-sm" data-inspect="' + esc(u.externalUserId) + '">Inspect Wallets</button></td>' +
          '</tr>';
        }).join('');
      } catch (err) {
        toast('Error loading users: ' + err.message, true);
      }
    }

    async function inspectUser(extId) {
      try {
        var res = await apiJson('/admin-portal/users/' + encodeURIComponent(extId));
        var d = res.data;
        document.getElementById('userDetailCard').style.display = 'block';
        document.getElementById('userDetailTitle').textContent = 'Vault Inspector: ' + extId;
        var tbody = document.getElementById('userWalletsDetailBody');
        tbody.innerHTML = (d.wallets || []).map(function(w) {
          return '<tr>' +
            '<td><strong>' + esc(w.network) + '</strong></td>' +
            '<td><span class="addr-cell">' + esc(w.address) + ' <button class="btn btn-secondary btn-sm" data-copy="' + esc(w.address) + '">Copy</button></span></td>' +
            '<td class="mono" style="color:var(--muted);">' + esc(w.derivationPath) + '</td>' +
            '<td><button class="btn btn-primary btn-sm" data-sweep-user="' + esc(extId) + '" data-sweep-net="' + esc(w.network) + '">Sweep to Omnibus</button></td>' +
          '</tr>';
        }).join('');
        document.getElementById('userBalancesPre').textContent = JSON.stringify({
          balances: d.balances,
          recentWithdrawals: d.withdrawals
        }, null, 2);
        document.getElementById('userDetailCard').scrollIntoView({ behavior: 'smooth' });
      } catch (err) {
        toast('Failed to inspect user: ' + err.message, true);
      }
    }

    async function triggerUserSweep(extId, network) {
      if (!confirm('Sweep user ' + extId + ' (' + network + ') balance to Omnibus Vault?')) return;
      try {
        var res = await apiJson('/admin-portal/sweep', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ externalUserId: extId, network: network })
        });
        toast('Sweep result: ' + (res.data.txHash || 'Below threshold / no sweep needed'));
      } catch (err) {
        toast('Sweep error: ' + err.message, true);
      }
    }

    async function loadTransactions() {
      try {
        var res = await apiJson('/admin-portal/transactions');
        var d = res.data;
        document.getElementById('txDepCount').textContent = String((d.deposits || []).length);
        document.getElementById('txWdCount').textContent = String((d.withdrawals || []).length);
        document.getElementById('txSwCount').textContent = String((d.sweeps || []).length);

        document.getElementById('txDepositsBody').innerHTML = (d.deposits || []).length
          ? d.deposits.map(function(x) {
              var ex = explorerUrl(x.network, x.txHash);
              var txCell = ex ? '<a href="' + ex + '" target="_blank" rel="noopener" style="color:#38bdf8;" class="mono">' + esc(shortHash(x.txHash)) + '</a>' : '<span class="mono">' + esc(shortHash(x.txHash)) + '</span>';
              return '<tr><td class="mono">' + esc(x.externalUserId || '—') + '</td><td><strong>' + esc(x.network) + '</strong> / ' + esc(x.asset) + '</td><td class="mono">' + esc(x.amount) + '</td><td class="mono">' + esc(x.confirmations) + '</td><td>' + statusBadgeHtml(x.status) + '</td><td>' + txCell + '</td><td class="mono" style="color:var(--muted);">' + esc(fmtDate(x.createdAt)) + '</td></tr>';
            }).join('')
          : '<tr><td colspan="7" style="color:var(--muted); text-align:center;">No deposit records yet</td></tr>';

        document.getElementById('txWithdrawalsBody').innerHTML = (d.withdrawals || []).length
          ? d.withdrawals.map(function(x) {
              var ex = explorerUrl(x.network, x.txHash);
              var txCell = ex ? '<a href="' + ex + '" target="_blank" rel="noopener" style="color:#38bdf8;" class="mono">' + esc(shortHash(x.txHash)) + '</a>' : '<span class="mono">' + esc(shortHash(x.txHash)) + '</span>';
              return '<tr><td class="mono">' + esc(x.externalUserId || 'OMNIBUS') + '</td><td><strong>' + esc(x.network) + '</strong> / ' + esc(x.asset) + '</td><td class="mono">' + esc(x.grossAmount) + ' / ' + esc(x.netAmount) + '</td><td class="mono">' + esc(shortHash(x.destinationAddress)) + '</td><td>' + statusBadgeHtml(x.status) + '</td><td>' + txCell + '</td><td class="mono" style="color:var(--muted);">' + esc(fmtDate(x.createdAt)) + '</td></tr>';
            }).join('')
          : '<tr><td colspan="7" style="color:var(--muted); text-align:center;">No withdrawal records yet</td></tr>';

        document.getElementById('txSweepsBody').innerHTML = (d.sweeps || []).length
          ? d.sweeps.map(function(x) {
              var ex = explorerUrl(x.network, x.txHash);
              var txCell = ex ? '<a href="' + ex + '" target="_blank" rel="noopener" style="color:#38bdf8;" class="mono">' + esc(shortHash(x.txHash)) + '</a>' : '<span class="mono">' + esc(shortHash(x.txHash)) + '</span>';
              return '<tr><td><strong>' + esc(x.network) + '</strong> / ' + esc(x.asset) + '</td><td class="mono">' + esc(x.amount) + '</td><td class="mono">' + esc(shortHash(x.fromAddress)) + '</td><td class="mono">' + esc(shortHash(x.toAddress)) + '</td><td>' + statusBadgeHtml(x.status) + '</td><td>' + txCell + '</td><td class="mono" style="color:var(--muted);">' + esc(fmtDate(x.createdAt)) + '</td></tr>';
            }).join('')
          : '<tr><td colspan="7" style="color:var(--muted); text-align:center;">No omnibus sweeps yet</td></tr>';
      } catch (err) {
        toast('Error loading transactions: ' + err.message, true);
      }
    }

    async function setEmergencyPause(paused) {
      var reasonInput = document.getElementById('pauseReasonInput');
      var reason = (reasonInput && reasonInput.value.trim()) || (paused ? 'Admin dashboard emergency pause' : 'Admin dashboard resumed normal operations');
      try {
        var res = await apiJson('/admin-portal/emergency-pause', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paused: paused, reason: reason })
        });
        document.getElementById('pauseStatus').textContent = JSON.stringify(res.data);
        toast(paused ? 'EMERGENCY PAUSE ACTIVATED' : 'Custody Vault withdrawals resumed', paused);
        loadOverview();
      } catch (err) {
        toast('Failed to update pause status: ' + err.message, true);
      }
    }

    async function runReconciliation() {
      var btn = document.getElementById('runReconciliationBtn');
      btn.disabled = true;
      btn.textContent = 'Checking 10 Networks...';
      try {
        var res = await apiJson('/demo/reconciliation');
        var list = res.data || [];
        document.getElementById('reconciliationTableWrap').style.display = 'block';
        document.getElementById('reconciliationBody').innerHTML = list.map(function(r) {
          return '<tr><td><strong>' + esc(r.network) + '</strong></td><td class="mono">' + esc(r.asset) + '</td><td class="mono">' + esc(r.internalLedgerTotal) + '</td><td class="mono">' + esc(r.onChainOmnibusBalance) + '</td><td class="mono">' + esc(r.discrepancy) + '</td><td>' + statusBadgeHtml(r.status) + '</td></tr>';
        }).join('');
        toast('Reconciliation check complete');
        loadOverview();
      } catch (err) {
        toast('Reconciliation error: ' + err.message, true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Run Live Reconciliation Now';
      }
    }

    async function submitOmnibusWithdrawal() {
      var asset = document.getElementById('omniAssetSelect').value;
      var network = document.getElementById('omniNetworkInput').value;
      var destinationAddress = document.getElementById('omniDestInput').value.trim();
      var grossAmount = document.getElementById('omniAmountInput').value.trim();
      if (!destinationAddress || !grossAmount) {
        toast('Destination address and amount are required', true);
        return;
      }
      if (!confirm('CONFIRM REAL OMNIBUS BROADCAST:\\nSend ' + grossAmount + ' ' + asset + ' (' + network + ') to:\\n' + destinationAddress + '?')) {
        return;
      }
      var btn = document.getElementById('omniWithdrawBtn');
      var pre = document.getElementById('omniResultPre');
      btn.disabled = true;
      btn.textContent = 'Broadcasting...';
      try {
        var res = await apiJson('/admin-portal/omnibus-withdrawal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ asset: asset, network: network, destinationAddress: destinationAddress, grossAmount: grossAmount })
        });
        pre.style.display = 'block';
        pre.textContent = JSON.stringify(res.data, null, 2);
        toast('Omnibus payout accepted (' + (res.data.status || '202') + ')');
        loadOverview();
      } catch (err) {
        pre.style.display = 'block';
        pre.textContent = 'ERROR: ' + err.message;
        toast('Omnibus payout rejected: ' + err.message, true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send From Omnibus Vault';
      }
    }

    // Event bindings
    var navButtons = document.querySelectorAll('.nav-btn');
    for (var i = 0; i < navButtons.length; i++) {
      navButtons[i].addEventListener('click', function() {
        switchTab(this.getAttribute('data-tab'));
      });
    }

    var txTabs = document.querySelectorAll('.subtab');
    for (var t = 0; t < txTabs.length; t++) {
      txTabs[t].addEventListener('click', function() {
        var pane = this.getAttribute('data-tx-pane');
        for (var k = 0; k < txTabs.length; k++) txTabs[k].classList.remove('active');
        this.classList.add('active');
        document.getElementById('txPaneDeposits').style.display = pane === 'deposits' ? 'block' : 'none';
        document.getElementById('txPaneWithdrawals').style.display = pane === 'withdrawals' ? 'block' : 'none';
        document.getElementById('txPaneSweeps').style.display = pane === 'sweeps' ? 'block' : 'none';
      });
    }

    document.getElementById('mobileMenuBtn').addEventListener('click', function() {
      document.getElementById('sidebar').classList.toggle('open');
    });
    document.getElementById('logoutBtn').addEventListener('click', async function() {
      await fetch('/admin/logout', { method: 'POST' });
      window.location.href = '/';
    });
    document.getElementById('globalRefreshBtn').addEventListener('click', loadOverview);
    document.getElementById('refreshChainBtn').addEventListener('click', loadOnChainBalances);
    document.getElementById('userSearchBtn').addEventListener('click', loadUsers);
    document.getElementById('closeUserDetailBtn').addEventListener('click', function() {
      document.getElementById('userDetailCard').style.display = 'none';
    });
    async function loadWebhooks() {
      try {
        var res = await apiJson('/admin-portal/webhooks');
        var d = res.data || {};
        var cfg = d.config || {};
        document.getElementById('whTargetUrl').textContent = cfg.targetUrl || 'Not configured';
        document.getElementById('whModeInfo').innerHTML =
          (cfg.mode === 'fireblocks'
            ? '<span class="pill pill-ok">Fireblocks JWS (RS256)</span>'
            : '<span class="pill pill-info">Custody HMAC</span>');
        document.getElementById('whKeyInfo').textContent =
          (cfg.keyId || 'key') + ' • ' + (cfg.jwsKeyLoaded ? 'Private Key Loaded' : 'Key Missing') + ' • Max Retries: ' + (cfg.maxRetries || 5);

        var list = d.deliveries || [];
        var tbody = document.getElementById('whDeliveriesBody');
        if (!list.length) {
          tbody.innerHTML = '<tr><td colspan="6" style="color:var(--muted); text-align:center;">No webhook callbacks recorded yet in this uptime window. Click "Send Live Test Ping" to verify.</td></tr>';
          return;
        }
        tbody.innerHTML = list.map(function(x) {
          var badge = x.ok
            ? '<span class="pill pill-ok">HTTP ' + esc(x.httpStatus || 200) + ' OK</span>'
            : '<span class="pill pill-danger">FAILED (' + esc(x.httpStatus || 'ERR') + ')</span>';
          return '<tr>' +
            '<td><strong>' + esc(x.eventType) + '</strong></td>' +
            '<td class="mono">' + esc(shortHash(x.eventId)) + '</td>' +
            '<td>' + badge + '</td>' +
            '<td class="mono">' + esc(x.attempts) + '</td>' +
            '<td class="mono" style="color:var(--muted);">' + esc(fmtDate(x.deliveredAt)) + '</td>' +
            '<td class="mono" style="color:var(--muted); max-width:340px; word-break:break-all;">' + esc(x.payloadPreview || '') + '</td>' +
          '</tr>';
        }).join('');
      } catch (err) {
        toast('Error loading webhooks: ' + err.message, true);
      }
    }

    async function sendTestWebhookPing() {
      var btn = document.getElementById('sendTestWebhookBtn');
      var pre = document.getElementById('whPingResultPre');
      btn.disabled = true;
      btn.textContent = 'Pinging Webhook...';
      try {
        var res = await apiJson('/admin-portal/webhooks/test', { method: 'POST' });
        pre.style.display = 'block';
        pre.textContent = JSON.stringify(res.data, null, 2);
        toast(res.data.ok ? ('Webhook returned HTTP ' + res.data.httpStatus) : ('Webhook returned HTTP ' + (res.data.httpStatus || 'Error')), !res.data.ok);
        loadWebhooks();
      } catch (err) {
        pre.style.display = 'block';
        pre.textContent = 'ERROR: ' + err.message;
        toast('Webhook ping failed: ' + err.message, true);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Send Live Test Ping';
      }
    }

    document.getElementById('refreshTxBtn').addEventListener('click', loadTransactions);
    document.getElementById('refreshWebhooksBtn').addEventListener('click', loadWebhooks);
    document.getElementById('sendTestWebhookBtn').addEventListener('click', sendTestWebhookPing);
    document.getElementById('quickPauseBtn').addEventListener('click', function() { setEmergencyPause(true); });
    document.getElementById('quickResumeBtn').addEventListener('click', function() { setEmergencyPause(false); });
    document.getElementById('pauseBtn').addEventListener('click', function() { setEmergencyPause(true); });
    document.getElementById('resumeBtn').addEventListener('click', function() { setEmergencyPause(false); });
    document.getElementById('runReconciliationBtn').addEventListener('click', runReconciliation);
    document.getElementById('omniAssetSelect').addEventListener('change', syncOmniNetwork);
    document.getElementById('omniWithdrawBtn').addEventListener('click', submitOmnibusWithdrawal);

    // Sandbox probes
    document.getElementById('pingHealthBtn').addEventListener('click', async function() {
      var res = await fetch('/health');
      document.getElementById('sandboxOutputPre').textContent = JSON.stringify(await res.json(), null, 2);
    });
    document.getElementById('sbDeriveBtn').addEventListener('click', async function() {
      try {
        var uid = document.getElementById('sbUserId').value.trim();
        var data = await apiJson('/demo/derive', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ externalUserId: uid }) });
        document.getElementById('sandboxOutputPre').textContent = JSON.stringify(data, null, 2);
      } catch (e) { document.getElementById('sandboxOutputPre').textContent = 'ERROR: ' + e.message; }
    });
    document.getElementById('sbBalanceBtn').addEventListener('click', async function() {
      try {
        var uid = document.getElementById('sbUserId').value.trim();
        var data = await apiJson('/demo/balance?externalUserId=' + encodeURIComponent(uid));
        document.getElementById('sandboxOutputPre').textContent = JSON.stringify(data, null, 2);
      } catch (e) { document.getElementById('sandboxOutputPre').textContent = 'ERROR: ' + e.message; }
    });
    document.getElementById('sbEventsBtn').addEventListener('click', async function() {
      try {
        var data = await apiJson('/demo/events');
        document.getElementById('sandboxOutputPre').textContent = JSON.stringify(data, null, 2);
      } catch (e) { document.getElementById('sandboxOutputPre').textContent = 'ERROR: ' + e.message; }
    });

    // Delegated click handlers for dynamic buttons
    document.addEventListener('click', function(e) {
      var btn = e.target && e.target.closest ? e.target.closest('button') : null;
      if (!btn) return;
      if (btn.hasAttribute('data-copy')) {
        copyText(btn.getAttribute('data-copy'));
      } else if (btn.hasAttribute('data-inspect')) {
        inspectUser(btn.getAttribute('data-inspect'));
      } else if (btn.hasAttribute('data-sweep-user')) {
        triggerUserSweep(btn.getAttribute('data-sweep-user'), btn.getAttribute('data-sweep-net'));
      }
    });

    // Boot
    loadOverview();
  </script>
</body>
</html>`;
}
