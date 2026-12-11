// ============================================================
// src/views/adminAuth.ts
// Branded Institutional Admin Login + Mandatory TOTP 2FA screen
// ============================================================

export function getAdminLoginHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AfricaCrypto Custody Vault — Admin Sign In</title>
  <link rel="icon" type="image/png" href="/assets/africa-crypto-logo.png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --bg: #050811;
      --panel: #0d1424;
      --panel-2: #111b2e;
      --border: rgba(148, 163, 184, 0.14);
      --text: #f8fafc;
      --muted: #94a3b8;
      --teal: #00a884;
      --teal-dark: #008266;
      --gold: #facc15;
      --red: #ef4444;
      --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      --font-mono: 'JetBrains Mono', monospace;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      min-height: 100vh;
      background-color: var(--bg);
      background-image:
        radial-gradient(circle at 15% 15%, rgba(0, 168, 132, 0.14) 0%, transparent 42%),
        radial-gradient(circle at 85% 85%, rgba(250, 204, 21, 0.07) 0%, transparent 40%),
        linear-gradient(rgba(148, 163, 184, 0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(148, 163, 184, 0.03) 1px, transparent 1px);
      background-size: 100% 100%, 100% 100%, 40px 40px, 40px 40px;
      color: var(--text);
      font-family: var(--font-sans);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
    }
    .shell {
      width: 100%;
      max-width: 460px;
    }
    .card {
      position: relative;
      overflow: hidden;
      background: linear-gradient(180deg, rgba(17, 27, 46, 0.96), rgba(11, 17, 30, 0.98));
      border: 1px solid var(--border);
      border-radius: 20px;
      padding: 2.15rem 2rem 1.85rem;
      box-shadow:
        0 28px 65px rgba(0, 0, 0, 0.58),
        0 0 0 1px rgba(0, 168, 132, 0.08);
      backdrop-filter: blur(16px);
    }
    .tricolor-bar {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 4px;
      background: linear-gradient(90deg, #009a7b 0%, #00a651 45%, #fdd10a 72%, #e31e24 100%);
    }
    .brand-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      margin-bottom: 1.65rem;
    }
    .wordmark-frame {
      background: #ffffff;
      border-radius: 14px;
      padding: 0.7rem 1.35rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 10px 25px rgba(0, 0, 0, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.15);
      margin-bottom: 1rem;
    }
    .wordmark-frame img {
      display: block;
      height: 46px;
      width: auto;
      object-fit: contain;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      background: rgba(0, 168, 132, 0.12);
      color: #34d399;
      border: 1px solid rgba(0, 168, 132, 0.32);
      padding: 0.28rem 0.78rem;
      border-radius: 999px;
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 0.65rem;
    }
    .badge-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px #10b981;
    }
    h1 {
      font-size: 1.32rem;
      font-weight: 800;
      letter-spacing: -0.02em;
      margin-bottom: 0.3rem;
    }
    p.sub {
      color: var(--muted);
      font-size: 0.84rem;
      line-height: 1.45;
    }
    .field {
      margin-bottom: 1.05rem;
    }
    label {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 0.78rem;
      font-weight: 600;
      color: #cbd5e1;
      margin-bottom: 0.42rem;
    }
    .label-hint {
      color: #64748b;
      font-weight: 500;
      font-size: 0.72rem;
    }
    input {
      width: 100%;
      padding: 0.78rem 0.95rem;
      background: rgba(5, 8, 17, 0.78);
      border: 1px solid rgba(148, 163, 184, 0.2);
      border-radius: 10px;
      color: #f8fafc;
      font-family: var(--font-sans);
      font-size: 0.94rem;
      outline: none;
      transition: border-color 0.18s ease, box-shadow 0.18s ease;
    }
    input:focus {
      border-color: var(--teal);
      box-shadow: 0 0 0 3px rgba(0, 168, 132, 0.2);
    }
    input.totp {
      letter-spacing: 0.42em;
      font-family: var(--font-mono);
      font-size: 1.2rem;
      font-weight: 600;
      text-align: center;
    }
    .pw-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }
    .pw-wrap input {
      padding-right: 4.5rem;
    }
    .pw-toggle {
      position: absolute;
      right: 0.5rem;
      background: #1e293b;
      color: #e2e8f0;
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 7px;
      padding: 0.34rem 0.62rem;
      font-size: 0.74rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    .pw-toggle:hover {
      border-color: var(--teal);
      color: #ffffff;
      background: #0f172a;
    }
    button[type="submit"] {
      width: 100%;
      padding: 0.88rem;
      margin-top: 0.45rem;
      background: linear-gradient(135deg, #00a884, #008a6b);
      color: #ffffff;
      border: none;
      border-radius: 10px;
      font-family: var(--font-sans);
      font-weight: 700;
      font-size: 0.95rem;
      cursor: pointer;
      box-shadow: 0 10px 24px rgba(0, 168, 132, 0.26);
      transition: transform 0.14s ease, box-shadow 0.14s ease, opacity 0.14s ease;
    }
    button[type="submit"]:hover:not(:disabled) {
      transform: translateY(-1px);
      box-shadow: 0 14px 28px rgba(0, 168, 132, 0.35);
    }
    button[type="submit"]:disabled {
      opacity: 0.62;
      cursor: not-allowed;
    }
    .error {
      display: none;
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.36);
      color: #fca5a5;
      padding: 0.7rem 0.9rem;
      border-radius: 10px;
      font-size: 0.82rem;
      margin-bottom: 1rem;
    }
    .footer-meta {
      margin-top: 1.25rem;
      padding-top: 1rem;
      border-top: 1px solid rgba(148, 163, 184, 0.1);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      font-size: 0.74rem;
      color: #64748b;
    }
    .mini-crest {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      color: #94a3b8;
      font-weight: 600;
    }
    .mini-crest img {
      width: 20px;
      height: 20px;
      border-radius: 5px;
      background: #fff;
      padding: 2px;
      object-fit: contain;
    }
  </style>
</head>
<body>
  <div class="shell">
    <div class="card">
      <div class="tricolor-bar"></div>
      <div class="brand-header">
        <div class="wordmark-frame">
          <img src="/assets/africa-crypto-wordmark.jpg" alt="AfricaCrypto Logo" />
        </div>
        <div class="badge"><span class="badge-dot"></span> Mandatory 2FA Protected</div>
        <h1>Custody Vault Operations</h1>
        <p class="sub">Sign in with your institutional credentials and 6-digit authenticator code</p>
      </div>

      <div id="errBox" class="error"></div>

      <form id="loginForm">
        <div class="field">
          <label for="username">Admin Username</label>
          <input id="username" name="username" type="text" placeholder="admin" autocomplete="username" required />
        </div>
        <div class="field">
          <label for="password">Password</label>
          <div class="pw-wrap">
            <input id="password" name="password" type="password" placeholder="Enter admin password" autocomplete="current-password" required />
            <button id="togglePwBtn" class="pw-toggle" type="button" aria-label="Show password">Show</button>
          </div>
        </div>
        <div class="field">
          <label for="totpCode">
            <span>2FA Authenticator Code</span>
            <span class="label-hint">Google Authenticator / Authy</span>
          </label>
          <input id="totpCode" name="totpCode" class="totp" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" autocomplete="one-time-code" required />
        </div>
        <button id="submitBtn" type="submit">Verify &amp; Enter Admin Console</button>
      </form>

      <div class="footer-meta">
        <span class="mini-crest">
          <img src="/assets/africa-crypto-logo.png" alt="AC" />
          AfricaCrypto Custody v1.0
        </span>
        <span>HMAC Signed Session • TLS</span>
      </div>
    </div>
  </div>

  <script>
    const form = document.getElementById('loginForm');
    const errBox = document.getElementById('errBox');
    const submitBtn = document.getElementById('submitBtn');
    const pwInput = document.getElementById('password');
    const togglePwBtn = document.getElementById('togglePwBtn');

    togglePwBtn.addEventListener('click', () => {
      const hidden = pwInput.type === 'password';
      pwInput.type = hidden ? 'text' : 'password';
      togglePwBtn.textContent = hidden ? 'Hide' : 'Show';
      togglePwBtn.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errBox.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = 'Verifying 2FA...';

      try {
        const res = await fetch('/admin/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: document.getElementById('username').value.trim(),
            password: document.getElementById('password').value,
            totpCode: document.getElementById('totpCode').value.trim(),
          }),
        });
        const data = await res.json();
        if (res.ok && data.success) {
          window.location.href = '/';
          return;
        }
        errBox.textContent = data.error || 'Authentication failed';
        errBox.style.display = 'block';
      } catch (err) {
        errBox.textContent = 'Connection error. Please retry.';
        errBox.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Verify & Enter Admin Console';
      }
    });
  </script>
</body>
</html>`;
}
