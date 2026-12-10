// ============================================================
// src/views/adminAuth.ts
// Admin Portal Login + Mandatory TOTP 2FA screen
// ============================================================

export function getAdminLoginHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AfricaCrypto Custody Vault — Admin Login &amp; 2FA</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: #090d16;
      color: #f3f4f6;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 1.5rem;
      background-image:
        radial-gradient(circle at 20% 20%, rgba(6, 182, 212, 0.1) 0%, transparent 45%),
        radial-gradient(circle at 80% 80%, rgba(16, 185, 129, 0.08) 0%, transparent 45%);
    }
    .card {
      width: 100%;
      max-width: 420px;
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 14px;
      padding: 2rem;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    .header {
      text-align: center;
      margin-bottom: 1.6rem;
    }
    .badge {
      display: inline-block;
      background: rgba(6, 182, 212, 0.12);
      color: #06b6d4;
      border: 1px solid rgba(6, 182, 212, 0.3);
      padding: 0.25rem 0.7rem;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 0.75rem;
    }
    h1 {
      font-size: 1.35rem;
      font-weight: 700;
      margin-bottom: 0.35rem;
    }
    p.sub {
      color: #9ca3af;
      font-size: 0.85rem;
    }
    .field {
      margin-bottom: 1rem;
    }
    label {
      display: block;
      font-size: 0.8rem;
      font-weight: 600;
      color: #d1d5db;
      margin-bottom: 0.4rem;
    }
    input {
      width: 100%;
      padding: 0.7rem 0.9rem;
      background: #0a0f1d;
      border: 1px solid #374151;
      border-radius: 8px;
      color: #f9fafb;
      font-size: 0.95rem;
      outline: none;
    }
    input:focus {
      border-color: #06b6d4;
      box-shadow: 0 0 0 2px rgba(6, 182, 212, 0.2);
    }
    input.totp {
      letter-spacing: 0.35em;
      font-family: monospace;
      font-size: 1.15rem;
      text-align: center;
    }
    .pw-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }
    .pw-wrap input {
      padding-right: 4.2rem;
    }
    .pw-toggle {
      position: absolute;
      right: 0.55rem;
      background: #1f2937;
      color: #d1d5db;
      border: 1px solid #374151;
      border-radius: 6px;
      padding: 0.3rem 0.55rem;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
    }
    .pw-toggle:hover {
      border-color: #06b6d4;
      color: #ffffff;
    }
    button[type="submit"] {
      width: 100%;
      padding: 0.8rem;
      margin-top: 0.5rem;
      background: linear-gradient(135deg, #06b6d4, #0891b2);
      color: #ffffff;
      border: none;
      border-radius: 8px;
      font-weight: 700;
      font-size: 0.95rem;
      cursor: pointer;
    }
    button[type="submit"]:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .error {
      display: none;
      background: rgba(239, 68, 68, 0.12);
      border: 1px solid rgba(239, 68, 68, 0.35);
      color: #fca5a5;
      padding: 0.65rem 0.85rem;
      border-radius: 8px;
      font-size: 0.83rem;
      margin-bottom: 1rem;
    }
    .note {
      margin-top: 1.1rem;
      font-size: 0.76rem;
      color: #6b7280;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div class="badge">Mandatory 2FA Protected</div>
      <h1>AfricaCrypto Custody Admin</h1>
      <p class="sub">Sign in with your admin credentials and 6-digit authenticator code</p>
    </div>

    <div id="errBox" class="error"></div>

    <form id="loginForm">
      <div class="field">
        <label for="username">Admin Username</label>
        <input id="username" name="username" type="text" autocomplete="username" required />
      </div>
      <div class="field">
        <label for="password">Password</label>
        <div class="pw-wrap">
          <input id="password" name="password" type="password" autocomplete="current-password" required />
          <button id="togglePwBtn" class="pw-toggle" type="button" aria-label="Show password">Show</button>
        </div>
      </div>
      <div class="field">
        <label for="totpCode">2FA Authenticator Code (6 digits)</label>
        <input id="totpCode" name="totpCode" class="totp" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="000000" autocomplete="one-time-code" required />
      </div>
      <button id="submitBtn" type="submit">Verify &amp; Enter Admin Portal</button>
    </form>

    <div class="note">Compulsory TOTP 2FA is enforced on every admin session.</div>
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
      submitBtn.textContent = 'Verifying...';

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
        submitBtn.textContent = 'Verify & Enter Admin Portal';
      }
    });
  </script>
</body>
</html>`;
}
