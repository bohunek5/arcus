'use strict';
(() => {
  const SALT = 'ycarcus-preview-2026-v1::';
  const EXPECTED = 'd50021d24a9a3b6c0d83e0f00c55664e5bd9d56d1a6259d56879f116cea0fc7c';
  const STORE_KEY = 'ycarcus_gate_v1_token';

  // Skip preview gate on localhost unless ?gate=1 is explicitly passed for QA
  const qs = new URLSearchParams(location.search);
  const isLocal = (location.hostname === '127.0.0.1' || location.hostname === 'localhost') && qs.get('gate') !== '1';
  if (isLocal || sessionStorage.getItem(STORE_KEY) === EXPECTED) {
    document.documentElement.dataset.arcusAuth = '1';
    return;
  }

  // Immediately conceal page content before first paint so nothing flashes behind gate
  const lockStyle = document.createElement('style');
  lockStyle.id = 'arcus-gate-lock';
  lockStyle.textContent = `
    html:not([data-arcus-auth="1"]) body > *:not(#arcus-auth-gate) { display: none !important; }
    html:not([data-arcus-auth="1"]) body {
      margin: 0 !important;
      padding: 0 !important;
      min-height: 100dvh !important;
      background: #f2ece2 !important;
      font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif !important;
      overflow: hidden !important;
    }
    #arcus-auth-gate {
      position: fixed;
      inset: 0;
      z-index: 2147483647;
      display: grid;
      place-items: center;
      padding: 20px;
      background:
        radial-gradient(circle at 18% 12%, rgba(28, 100, 140, 0.14) 0%, transparent 45%),
        radial-gradient(circle at 85% 88%, rgba(158, 102, 26, 0.12) 0%, transparent 48%),
        linear-gradient(160deg, #faf7f2 0%, #ede6da 100%);
      color: #102d42;
      box-sizing: border-box;
    }
    .ag-card {
      width: min(460px, 100%);
      background: #ffffff;
      border: 1.5px solid #d9d0c1;
      border-radius: 18px;
      padding: 32px 30px 26px;
      box-shadow: 0 24px 56px rgba(16, 45, 66, 0.14);
      box-sizing: border-box;
    }
    .ag-head {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 18px;
    }
    .ag-logo {
      display: block;
      width: 68px;
      height: 68px;
      border-radius: 50%;
      flex-shrink: 0;
      border: 2px solid #e6dfd3;
      background: #faf7f2;
    }
    .ag-eyebrow {
      display: block;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #9e661a;
      margin-bottom: 4px;
    }
    .ag-title {
      margin: 0;
      font-family: Fraunces, Georgia, serif;
      font-size: 23px;
      font-weight: 700;
      line-height: 1.2;
      color: #102d42;
    }
    .ag-sub {
      margin: 0 0 22px;
      font-size: 16px;
      line-height: 1.55;
      color: #3d5568;
    }
    .ag-field {
      margin-bottom: 16px;
    }
    .ag-field label {
      display: block;
      margin-bottom: 6px;
      font-size: 15px;
      font-weight: 700;
      color: #102d42;
    }
    .ag-field input {
      width: 100%;
      height: 50px;
      padding: 0 15px;
      border-radius: 11px;
      border: 1.5px solid #c3b8a6;
      background: #fffdf9;
      color: #102d42;
      font: 600 17px/1 inherit;
      box-sizing: border-box;
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .ag-field input:focus {
      border-color: #1c648c;
      box-shadow: 0 0 0 3px rgba(28, 100, 140, 0.2);
      background: #ffffff;
    }
    .ag-btn {
      width: 100%;
      height: 52px;
      margin-top: 6px;
      border: 0;
      border-radius: 11px;
      background: #102d42;
      color: #ffffff;
      font: 700 17px/1 inherit;
      cursor: pointer;
      transition: background-color 0.15s ease;
    }
    .ag-btn:hover { background: #1c648c; }
    .ag-btn:focus-visible {
      outline: 3px solid #9e661a;
      outline-offset: 2px;
    }
    .ag-err {
      min-height: 22px;
      margin: 12px 0 0;
      font-size: 15px;
      font-weight: 700;
      color: #b42318;
    }
    .ag-foot {
      margin: 16px 0 0;
      padding-top: 14px;
      border-top: 1px solid #ebe4d8;
      font-size: 13.5px;
      line-height: 1.45;
      color: #5b7182;
    }
  `;
  document.head.appendChild(lockStyle);

  // Pure-JS SHA-256 fallback if SubtleCrypto is unavailable
  function sha256Fallback(ascii) {
    const rightRotate = (v, a) => (v >>> a) | (v << (32 - a));
    const maxWord = Math.pow(2, 32);
    let result = '';
    const words = [];
    const bytes = new TextEncoder().encode(ascii);
    const asciiBitLength = bytes.length * 8;
    const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const k = [
      0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
    ];
    for (let i = 0; i < bytes.length; i++) words[i >> 2] |= bytes[i] << ((3 - i) % 4) * 8;
    words[bytes.length >> 2] |= 0x80 << ((3 - bytes.length) % 4) * 8;
    words[(((bytes.length + 8) >> 6) << 4) + 15] = asciiBitLength;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16);
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const t1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i]
          + (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        const t2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((t1 + t2) | 0);
        hash[4] = (hash[4] + t1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) result += ((hash[i] + maxWord) % maxWord).toString(16).padStart(8, '0');
    return result;
  }

  async function digestHex(str) {
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    return sha256Fallback(str);
  }

  function mountGate() {
    if (document.getElementById('arcus-auth-gate')) return;
    const wrap = document.createElement('div');
    wrap.id = 'arcus-auth-gate';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Logowanie do podglądu strony Yacht Club Arcus');
    wrap.innerHTML = `
      <form class="ag-card" id="ag-form" autocomplete="off">
        <div class="ag-head">
          <img class="ag-logo" src="assets/img/arcus-logo-192.webp" alt="Emblemat Yacht Club Arcus" width="68" height="68"/>
          <div>
            <span class="ag-eyebrow">Ośrodek Żeglarski · Rajgród</span>
            <h1 class="ag-title">Yacht Club „Arcus”</h1>
          </div>
        </div>
        <p class="ag-sub">Wersja podglądowa nowej strony klubowej. Wpisz login i hasło dostępowe, aby przejść dalej.</p>
        <div class="ag-field">
          <label for="ag-user">Login</label>
          <input id="ag-user" name="username" type="text" autocomplete="username" placeholder="Wpisz login" required autofocus/>
        </div>
        <div class="ag-field">
          <label for="ag-pass">Hasło</label>
          <input id="ag-pass" name="password" type="password" autocomplete="current-password" placeholder="Wpisz hasło" required/>
        </div>
        <button type="submit" class="ag-btn">Wejdź na stronę klubu</button>
        <p class="ag-err" id="ag-err" role="alert" aria-live="polite"></p>
        <p class="ag-foot">Podgląd prywatny dla klubu · strona wyłączona z indeksowania wyszukiwarek</p>
      </form>`;
    document.body.prepend(wrap);

    const form = document.getElementById('ag-form');
    const uEl = document.getElementById('ag-user');
    const pEl = document.getElementById('ag-pass');
    const errEl = document.getElementById('ag-err');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.textContent = '';
      const u = (uEl.value || '').trim().toLowerCase();
      const p = (pEl.value || '').trim();
      const hash = await digestHex(SALT + u + '::' + p);
      if (hash === EXPECTED) {
        sessionStorage.setItem(STORE_KEY, EXPECTED);
        document.documentElement.dataset.arcusAuth = '1';
        wrap.remove();
        lockStyle.remove();
        window.dispatchEvent(new CustomEvent('arcus:gate-unlocked', { detail: { user: u } }));
      } else {
        errEl.textContent = 'Nieprawidłowy login lub hasło.';
        pEl.select();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountGate, { once: true });
  } else {
    mountGate();
  }
})();
