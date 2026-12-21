// ============================================================
// NO.2 MEDIA TEAM — CLOUDFLARE WORKER
// Public site + Media Book + Hidden Discord-Protected /admin
// ============================================================

const LOGO_URL = "https://i.ibb.co/GfMrmWGY/Media-Team-Logo.png";

const DEFAULT_GUILD_ID = "1429761088601194518";
const ALLOWED_ROLES = [
  "1568032035644112930",
  "1568032078342389891",
  "1568031964844261438",
];

const DEFAULT_SUPABASE_URL = "https://boweiskkzqenllfjegby.supabase.co";
const DEFAULT_SUPABASE_KEY = "sb_publishable_Gu6f9RfESd4mr7AjcU3ZyA_xnJsgIQo";
const DEFAULT_IMGBB_KEY = "7f7b8cdbbdec50da36620b16c4addeba";

// ---------- Helpers ----------

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

function getCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const found = raw
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(name + "="));
  return found ? found.slice(name.length + 1) : null;
}

async function discordMemberFromToken(accessToken, guildId) {
  if (!accessToken) return { error: "no_token" };
  const res = await fetch(
    `https://discord.com/api/v10/users/@me/guilds/${guildId}/member`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!res.ok) {
    return {
      error: res.status === 404 ? "not_in_server" : "discord_error",
      status: res.status,
    };
  }
  const member = await res.json();
  return { member };
}

async function getAuthState(request, env) {
  const token = getCookie(request, "no2_session");
  if (!token) return { authenticated: false, isAdmin: false };

  const guildId = env.GUILD_ID || DEFAULT_GUILD_ID;
  const result = await discordMemberFromToken(token, guildId);
  if (result.error) {
    return {
      authenticated: true,
      inServer: false,
      isAdmin: false,
      error: result.error,
    };
  }

  const roles = result.member.roles || [];
  const matchedRole = roles.find((r) => ALLOWED_ROLES.includes(r)) || null;
  const u = result.member.user || {};

  return {
    authenticated: true,
    inServer: true,
    isAdmin: !!matchedRole,
    matchedRole,
    roles,
    user: {
      id: u.id,
      username: u.username || "Member",
      globalName: u.global_name || u.username || "Member",
      avatar: u.avatar || null,
    },
  };
}

async function requireAdmin(request, env) {
  const auth = await getAuthState(request, env);
  if (!auth.authenticated || !auth.isAdmin) {
    return { ok: false, auth };
  }
  return { ok: true, auth };
}

// ---------- Supabase REST ----------

function sbConfig(env) {
  const url = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;
  return { url, key };
}

async function sbFetch(env, path, options = {}) {
  const { url, key } = sbConfig(env);
  const headers = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    ...(options.headers || {}),
  };
  const res = await fetch(`${url}/rest/v1/${path}`, { ...options, headers });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    return { ok: false, status: res.status, data };
  }
  return { ok: true, status: res.status, data };
}

// ---------- Shared Public Styles ----------

function publicStyles() {
  return `
  <style>
    :root {
      --brand: #7bb2d6;
      --brand-dark: #4e89b0;
      --brand-deep: #28546f;
      --brand-soft: #eef6fb;
      --surface: #ffffff;
      --bg: #f5f8fc;
      --text: #152331;
      --muted: #5d7082;
      --border: #d9e6f2;
      --danger: #b42318;
      --danger-soft: #fef3f2;
      --shadow: 0 10px 30px rgba(21, 35, 49, 0.06);
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
    }
    a { color: inherit; }
    .wrap { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 1.25rem; }

    /* Header */
    .site-header {
      position: sticky; top: 0; z-index: 50;
      background: rgba(255,255,255,0.94);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .header-inner {
      display: flex; align-items: center; justify-content: space-between;
      gap: 1rem; padding: 0.85rem 0;
    }
    .brand {
      display: flex; align-items: center; gap: 0.75rem;
      text-decoration: none;
    }
    .brand img { height: 42px; width: auto; display: block; }
    .brand-text { display: flex; flex-direction: column; line-height: 1.15; }
    .brand-title { font-weight: 800; font-size: 1rem; letter-spacing: 0.04em; text-transform: uppercase; }
    .brand-sub { font-size: 0.7rem; font-weight: 700; color: var(--brand-dark); letter-spacing: 0.12em; text-transform: uppercase; }
    .nav { display: flex; align-items: center; gap: 0.5rem; }
    .nav a {
      text-decoration: none; font-weight: 600; font-size: 0.95rem;
      padding: 0.5rem 0.95rem; border-radius: 8px; color: var(--muted);
      transition: 0.15s ease;
    }
    .nav a:hover { color: var(--text); background: var(--brand-soft); }
    .nav a.active { color: var(--brand-deep); background: var(--brand-soft); font-weight: 700; }

    /* Buttons */
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem;
      padding: 0.72rem 1.35rem; border-radius: 9px;
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      font-weight: 700; font-size: 0.92rem; text-decoration: none; cursor: pointer;
      transition: 0.15s ease;
    }
    .btn:hover { background: #f1f6fb; }
    .btn-primary {
      background: var(--brand); border-color: var(--brand); color: #0c2233;
    }
    .btn-primary:hover { background: var(--brand-dark); border-color: var(--brand-dark); color: #fff; }
    .btn-danger {
      background: var(--danger-soft); border-color: #fecdca; color: var(--danger);
    }
    .btn-danger:hover { background: #fee4e2; }
    .btn:disabled { opacity: 0.4; cursor: not-allowed; }

    /* Home Hero */
    .hero {
      background: linear-gradient(160deg, #ffffff 0%, var(--brand-soft) 100%);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 3.5rem 2rem;
      text-align: center;
      box-shadow: var(--shadow);
      margin: 2.25rem 0;
    }
    .hero img { height: 86px; margin-bottom: 1.25rem; }
    .hero h1 {
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(2rem, 4vw, 3rem);
      margin: 0 0 0.75rem;
      color: var(--text);
    }
    .hero p {
      max-width: 580px; margin: 0 auto 1.75rem; color: var(--muted); font-size: 1.05rem;
    }
    .hero-actions { display: flex; justify-content: center; gap: 0.85rem; flex-wrap: wrap; }

    .feature-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 1.25rem; margin-bottom: 3rem;
    }
    .feature-card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 14px; padding: 1.5rem; text-align: left;
    }
    .feature-card h3 { margin: 0 0 0.4rem; font-size: 1.05rem; }
    .feature-card p { margin: 0; color: var(--muted); font-size: 0.92rem; }

    /* Footer */
    .site-footer {
      margin-top: auto;
      border-top: 1px solid var(--border);
      background: var(--surface);
      padding: 1.4rem 0;
      color: var(--muted);
      font-size: 0.85rem;
    }
    .footer-inner {
      display: flex; justify-content: space-between; align-items: center;
      gap: 1rem; flex-wrap: wrap;
    }

    /* ============ 3D MEDIA BOOK ============ */
    .book-toolbar {
      display: flex; justify-content: space-between; align-items: center;
      flex-wrap: wrap; gap: 1rem; margin: 1.75rem 0 1.25rem;
    }
    .book-tabs { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .book-tab {
      padding: 0.5rem 1rem; border-radius: 9px; border: 1px solid var(--border);
      background: var(--surface); font-weight: 700; font-size: 0.88rem;
      cursor: pointer; color: var(--muted);
    }
    .book-tab.active {
      background: var(--brand); border-color: var(--brand); color: #0c2233;
    }

    .book-stage {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 2rem 1.25rem;
      box-shadow: var(--shadow);
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .book-perspective {
      perspective: 2400px;
      width: 100%;
      display: flex;
      justify-content: center;
    }
    .book {
      position: relative;
      width: 100%;
      aspect-ratio: 3 / 4;
      max-width: 410px;
      max-height: 60vh;
      transform-style: preserve-3d;
    }
    @media (min-width: 768px) {
      .book { aspect-ratio: 4 / 3; max-width: 840px; max-height: 68vh; }
    }
    .book-spine {
      position: absolute; left: 0; top: 0; bottom: 0; width: 16px;
      background: linear-gradient(90deg, #1a3b52, #28546f, #1a3b52);
      border-radius: 5px 0 0 5px;
      box-shadow: inset -2px 0 5px rgba(0,0,0,0.35);
      z-index: 30;
    }
    .book-pages-edge {
      position: absolute; right: -3px; top: 3px; bottom: 3px; width: 5px;
      background: repeating-linear-gradient(to bottom, #d7e3ee 0px, #d7e3ee 2px, #b9cad9 3px, #d7e3ee 4px);
      border-radius: 0 4px 4px 0;
      z-index: 1;
    }
    .book-under, .book-leaf {
      position: absolute; top: 0; left: 16px; right: 0; bottom: 0;
      border-radius: 0 10px 10px 0;
      overflow: hidden;
      background: #ffffff;
    }
    .book-under { z-index: 5; box-shadow: inset 4px 0 12px rgba(21,35,49,0.08); }
    .book-leaf {
      z-index: 15;
      transform-origin: left center;
      transform-style: preserve-3d;
      transform: rotateY(0deg);
      transition: transform 0.75s cubic-bezier(0.645, 0.045, 0.355, 1);
      box-shadow: inset 4px 0 12px rgba(21,35,49,0.08), 4px 4px 16px rgba(21,35,49,0.12);
    }
    .book-leaf.flipped { transform: rotateY(-180deg); }
    .book-leaf.no-transition { transition: none !important; }

    .leaf-face {
      position: absolute; inset: 0;
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
      overflow: hidden;
      background: #ffffff;
    }
    .leaf-back {
      transform: rotateY(180deg);
      background: linear-gradient(90deg, #f0f5fa, #ffffff);
      border-radius: 10px 0 0 10px;
      box-shadow: inset -4px 0 12px rgba(21,35,49,0.06);
      display: flex; align-items: center; justify-content: center;
    }
    .leaf-back::after {
      content: 'NO.2 MEDIA';
      font-size: 0.75rem; font-weight: 800; letter-spacing: 0.25em;
      color: rgba(78, 137, 176, 0.25);
    }

    .page-inner {
      width: 100%; height: 100%;
      display: flex; flex-direction: column;
      padding: 1.25rem;
      position: relative;
      background: #ffffff;
    }
    @media (min-width: 768px) { .page-inner { padding: 2rem; } }

    .page-title-sheet {
      flex: 1;
      display: flex; flex-direction: column;
      align-items: center; justify-content: center;
      text-align: center;
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.5rem;
      position: relative;
      overflow: hidden;
    }
    .page-title-sheet.theme-default { background: linear-gradient(145deg, #eef6fb, #ffffff); }
    .page-title-sheet.theme-blue { background: linear-gradient(145deg, #7bb2d6, #4e89b0); color: #ffffff; }
    .page-title-sheet.theme-dark { background: linear-gradient(145deg, #1c3549, #0f2231); color: #ffffff; }
    .page-title-sheet h1 {
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(1.8rem, 4vw, 3.2rem);
      margin: 0 0 0.75rem;
      line-height: 1.1;
    }
    .page-title-sheet p {
      margin: 0;
      font-size: 0.85rem;
      font-weight: 700;
      letter-spacing: 0.22em;
      text-transform: uppercase;
      opacity: 0.8;
    }
    .page-title-sheet img {
      position: absolute; bottom: 14px; right: 16px;
      height: 34px; opacity: 0.22;
    }

    .page-image-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-height: 0;
      position: relative;
    }
    .page-image-badge {
      position: absolute; top: 0; left: 0; z-index: 2;
      background: var(--brand); color: #0c2233;
      font-size: 0.76rem; font-weight: 800; text-transform: uppercase;
      padding: 0.25rem 0.65rem; border-radius: 6px;
    }
    .page-images {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-height: 0;
      padding-top: 1.75rem;
    }
    .page-image-box {
      flex: 1; min-height: 0;
      display: flex; align-items: center; justify-content: center;
      background: #f8fafc;
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      cursor: zoom-in;
    }
    .page-image-box img {
      max-width: 100%; max-height: 100%;
      object-fit: contain;
      display: block;
    }

    .book-controls {
      display: flex; align-items: center; justify-content: center;
      gap: 1rem; margin-top: 1.5rem;
    }
    .book-counter {
      font-weight: 800; font-size: 0.85rem;
      background: var(--brand-soft); color: var(--brand-deep);
      border: 1px solid var(--border);
      padding: 0.45rem 0.9rem; border-radius: 8px;
    }

    /* Lightbox */
    .lightbox {
      position: fixed; inset: 0; z-index: 1000;
      background: rgba(10, 18, 28, 0.92);
      display: none; align-items: center; justify-content: center;
      padding: 1.5rem; cursor: zoom-out;
    }
    .lightbox.open { display: flex; }
    .lightbox img {
      max-width: 100%; max-height: 90vh;
      border-radius: 10px; box-shadow: 0 20px 60px rgba(0,0,0,0.5);
    }

    .empty-state {
      text-align: center; padding: 3rem 1.5rem; color: var(--muted);
      background: var(--surface); border: 1px dashed var(--border);
      border-radius: 14px; width: 100%; max-width: 520px; margin: 1rem auto;
    }
  </style>`;
}

function publicHeader(active) {
  return `
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">
        <img src="${LOGO_URL}" alt="No.2 Media Logo">
        <div class="brand-text">
          <span class="brand-title">No.2 Media</span>
          <span class="brand-sub">Media Team</span>
        </div>
      </a>
      <nav class="nav">
        <a href="/" class="${active === "home" ? "active" : ""}">Home</a>
        <a href="/media-book" class="${active === "book" ? "active" : ""}">Media Book</a>
      </nav>
    </div>
  </header>`;
}

function publicFooter() {
  return `
  <footer class="site-footer">
    <div class="wrap footer-inner">
      <span>&copy; ${new Date().getFullYear()} No.2 Media Team. All rights reserved.</span>
      <span>Official Media Archive</span>
    </div>
  </footer>
  <script>
    // Hidden admin shortcut for team members: Shift + A
    document.addEventListener('keydown', function(e) {
      if (e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        window.location.href = '/admin';
      }
    });
  </script>`;
}

// ---------- Pages ----------

function homePage() {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>No.2 Media Team</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  ${publicHeader("home")}
  <main class="wrap">
    <section class="hero">
      <img src="${LOGO_URL}" alt="No.2 Media Team Logo">
      <h1>No.2 Media Team</h1>
      <p>Welcome to the official home of the No.2 Media Team. Explore our published volumes and behind-the-scenes archive in the interactive Media Book.</p>
      <div class="hero-actions">
        <a href="/media-book" class="btn btn-primary">Open Media Book</a>
      </div>
    </section>

    <section class="feature-grid">
      <div class="feature-card">
        <h3>Interactive Archive</h3>
        <p>Flip through our curated volumes page by page on desktop or mobile.</p>
      </div>
      <div class="feature-card">
        <h3>Official Team Work</h3>
        <p>Highlights, photography, and media projects produced by the No.2 Media Team.</p>
      </div>
      <div class="feature-card">
        <h3>Always Up to Date</h3>
        <p>New editions and pages are published regularly by the team.</p>
      </div>
    </section>
  </main>
  ${publicFooter()}
</body>
</html>`;
}

function mediaBookPage() {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Media Book — No.2 Media Team</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  ${publicHeader("book")}
  <main class="wrap" style="padding-bottom: 3rem;">
    <div class="book-toolbar">
      <div>
        <h1 style="margin:0; font-size:1.75rem;">Media Book</h1>
        <p style="margin:0.2rem 0 0; color:var(--muted); font-size:0.92rem;">Official No.2 Media Team Archive</p>
      </div>
      <div class="book-tabs" id="bookTabs"></div>
    </div>

    <div class="book-stage">
      <div id="bookArea" style="width:100%;">
        <div class="empty-state">Loading Media Book...</div>
      </div>
      <div class="book-controls" id="bookControls" style="display:none;">
        <button class="btn" id="prevBtn" onclick="flipPrev()">Previous</button>
        <span class="book-counter" id="pageCounter">1 / 1</span>
        <button class="btn btn-primary" id="nextBtn" onclick="flipNext()">Next</button>
      </div>
    </div>
  </main>

  <div class="lightbox" id="lightbox" onclick="closeLightbox()">
    <img id="lightboxImg" src="" alt="Full image">
  </div>

  ${publicFooter()}

  <script>
    let books = [];
    let activeBook = 0;
    let pageIndex = 0;
    let isFlipping = false;

    function esc(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    async function loadBooks() {
      try {
        const res = await fetch('/api/books');
        const data = await res.json();
        books = Array.isArray(data) ? data : [];
      } catch (e) {
        books = [];
      }
      activeBook = 0;
      pageIndex = 0;
      renderTabs();
      renderBookStatic();
    }

    function renderTabs() {
      const el = document.getElementById('bookTabs');
      if (!books.length) {
        el.innerHTML = '';
        return;
      }
      el.innerHTML = books.map(function(b, i) {
        return '<button class="book-tab ' + (i === activeBook ? 'active' : '') + '" onclick="selectBook(' + i + ')">' + esc(b.name) + '</button>';
      }).join('');
    }

    function selectBook(i) {
      if (isFlipping) return;
      activeBook = i;
      pageIndex = 0;
      renderTabs();
      renderBookStatic();
    }

    function getPages() {
      const b = books[activeBook];
      return b && Array.isArray(b.pages) ? b.pages : [];
    }

    function pageMarkup(page) {
      if (!page) return '';
      if (page.type === 'TITLE') {
        const theme = page.bgTheme || 'default';
        return '<div class="page-inner"><div class="page-title-sheet theme-' + esc(theme) + '">' +
          '<h1>' + esc(page.title || 'UNTITLED') + '</h1>' +
          (page.subtitle ? '<p>' + esc(page.subtitle) + '</p>' : '') +
          '<img src="${LOGO_URL}" alt="">' +
          '</div></div>';
      }
      const srcs = (Array.isArray(page.srcs) && page.srcs.length)
        ? page.srcs
        : (page.src ? [page.src] : []);
      return '<div class="page-inner"><div class="page-image-wrap">' +
        (page.title ? '<div class="page-image-badge">' + esc(page.title) + '</div>' : '') +
        '<div class="page-images">' +
        srcs.map(function(src) {
          return '<div class="page-image-box" onclick="openLightbox(\\'' + esc(src) + '\\')"><img src="' + esc(src) + '" alt="Media"></div>';
        }).join('') +
        '</div></div></div>';
    }

    function preloadPages(pages) {
      pages.forEach(function(p) {
        if (!p || p.type === 'TITLE') return;
        const srcs = Array.isArray(p.srcs) ? p.srcs : (p.src ? [p.src] : []);
        srcs.forEach(function(s) { const im = new Image(); im.src = s; });
      });
    }

    function renderBookStatic() {
      const area = document.getElementById('bookArea');
      const controls = document.getElementById('bookControls');

      if (!books.length) {
        area.innerHTML = '<div class="empty-state">No volumes have been published yet. Check back soon.</div>';
        controls.style.display = 'none';
        return;
      }

      const pages = getPages();
      if (!pages.length) {
        area.innerHTML = '<div class="empty-state">This volume is currently being prepared.</div>';
        controls.style.display = 'none';
        return;
      }

      if (pageIndex >= pages.length) pageIndex = pages.length - 1;
      if (pageIndex < 0) pageIndex = 0;

      preloadPages(pages);

      area.innerHTML =
        '<div class="book-perspective"><div class="book" id="bookEl" ontouchstart="onTouchStart(event)" ontouchend="onTouchEnd(event)">' +
          '<div class="book-spine"></div>' +
          '<div class="book-pages-edge"></div>' +
          '<div class="book-under" id="bookUnder"></div>' +
          '<div class="book-leaf" id="bookLeaf">' +
            '<div class="leaf-face" id="leafFront">' + pageMarkup(pages[pageIndex]) + '</div>' +
            '<div class="leaf-face leaf-back"></div>' +
          '</div>' +
        '</div></div>';

      controls.style.display = 'flex';
      updateControls();
    }

    function updateControls() {
      const pages = getPages();
      document.getElementById('pageCounter').textContent = (pageIndex + 1) + ' / ' + pages.length;
      document.getElementById('prevBtn').disabled = pageIndex <= 0 || isFlipping;
      document.getElementById('nextBtn').disabled = pageIndex >= pages.length - 1 || isFlipping;
    }

    function flipNext() {
      const pages = getPages();
      if (isFlipping || pageIndex >= pages.length - 1) return;

      const leaf = document.getElementById('bookLeaf');
      const under = document.getElementById('bookUnder');
      const front = document.getElementById('leafFront');
      if (!leaf || !under || !front) return;

      isFlipping = true;
      updateControls();

      under.innerHTML = pageMarkup(pages[pageIndex + 1]);
      front.innerHTML = pageMarkup(pages[pageIndex]);

      void leaf.offsetWidth;
      leaf.classList.add('flipped');

      const finish = function() {
        leaf.removeEventListener('transitionend', finish);
        pageIndex += 1;
        leaf.classList.add('no-transition');
        leaf.classList.remove('flipped');
        front.innerHTML = pageMarkup(pages[pageIndex]);
        under.innerHTML = '';
        void leaf.offsetWidth;
        leaf.classList.remove('no-transition');
        isFlipping = false;
        updateControls();
      };
      leaf.addEventListener('transitionend', finish);
      setTimeout(function() { if (isFlipping) finish(); }, 850);
    }

    function flipPrev() {
      const pages = getPages();
      if (isFlipping || pageIndex <= 0) return;

      const leaf = document.getElementById('bookLeaf');
      const under = document.getElementById('bookUnder');
      const front = document.getElementById('leafFront');
      if (!leaf || !under || !front) return;

      isFlipping = true;
      updateControls();

      under.innerHTML = pageMarkup(pages[pageIndex]);
      front.innerHTML = pageMarkup(pages[pageIndex - 1]);

      leaf.classList.add('no-transition');
      leaf.classList.add('flipped');
      void leaf.offsetWidth;
      leaf.classList.remove('no-transition');

      requestAnimationFrame(function() {
        leaf.classList.remove('flipped');
      });

      const finish = function() {
        leaf.removeEventListener('transitionend', finish);
        pageIndex -= 1;
        front.innerHTML = pageMarkup(pages[pageIndex]);
        under.innerHTML = '';
        isFlipping = false;
        updateControls();
      };
      leaf.addEventListener('transitionend', finish);
      setTimeout(function() { if (isFlipping) finish(); }, 850);
    }

    let touchX = null;
    function onTouchStart(e) {
      touchX = e.touches[0].clientX;
    }
    function onTouchEnd(e) {
      if (touchX == null) return;
      const dx = touchX - e.changedTouches[0].clientX;
      touchX = null;
      if (Math.abs(dx) < 45) return;
      if (dx > 0) flipNext(); else flipPrev();
    }

    document.addEventListener('keydown', function(e) {
      if (e.key === 'ArrowRight') flipNext();
      if (e.key === 'ArrowLeft') flipPrev();
      if (e.key === 'Escape') closeLightbox();
    });

    function openLightbox(src) {
      document.getElementById('lightboxImg').src = src;
      document.getElementById('lightbox').classList.add('open');
    }
    function closeLightbox() {
      document.getElementById('lightbox').classList.remove('open');
    }

    loadBooks();
  </script>
</body>
</html>`;
}

// ---------- Hidden Admin Page (/admin) ----------

function adminPage(auth) {
  if (!auth.authenticated) {
    return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Team Portal — No.2 Media</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">
        <img src="${LOGO_URL}" alt="No.2 Media Logo">
        <div class="brand-text">
          <span class="brand-title">No.2 Media</span>
          <span class="brand-sub">Team Portal</span>
        </div>
      </a>
      <nav class="nav"><a href="/">Back to Site</a></nav>
    </div>
  </header>
  <main class="wrap" style="flex:1; display:flex; align-items:center; justify-content:center; padding: 3rem 1rem;">
    <div style="max-width:420px; width:100%; background:#fff; border:1px solid var(--border); border-radius:16px; padding:2.5rem 2rem; text-align:center; box-shadow:var(--shadow);">
      <img src="${LOGO_URL}" alt="Logo" style="height:72px; margin-bottom:1rem;">
      <h1 style="margin:0 0 0.4rem; font-size:1.5rem;">Team Portal</h1>
      <p style="margin:0 0 1.75rem; color:var(--muted); font-size:0.94rem;">Sign in with Discord to manage the No.2 Media Book.</p>
      <a href="/api/auth/login" class="btn btn-primary" style="width:100%;">Login with Discord</a>
    </div>
  </main>
</body>
</html>`;
  }

  if (!auth.isAdmin) {
    return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Access Restricted — No.2 Media</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">
        <img src="${LOGO_URL}" alt="No.2 Media Logo">
        <div class="brand-text">
          <span class="brand-title">No.2 Media</span>
          <span class="brand-sub">Team Portal</span>
        </div>
      </a>
      <nav class="nav">
        <a href="/">Home</a>
        <a href="/api/auth/logout">Log Out</a>
      </nav>
    </div>
  </header>
  <main class="wrap" style="flex:1; display:flex; align-items:center; justify-content:center; padding: 3rem 1rem;">
    <div style="max-width:460px; width:100%; background:#fff; border:1px solid var(--border); border-radius:16px; padding:2.25rem 2rem; text-align:center; box-shadow:var(--shadow);">
      <img src="${LOGO_URL}" alt="Logo" style="height:64px; margin-bottom:1rem;">
      <h1 style="margin:0 0 0.5rem; font-size:1.45rem; color:var(--danger);">Access Restricted</h1>
      <p style="margin:0 0 1.5rem; color:var(--muted); font-size:0.94rem;">
        ${auth.inServer
          ? "Your Discord account does not have one of the required No.2 Media Team roles."
          : "You are not a member of the No.2 Media Discord server."}
      </p>
      <div style="display:flex; gap:0.75rem; justify-content:center;">
        <a href="/" class="btn">Back to Site</a>
        <a href="/api/auth/logout" class="btn btn-danger">Log Out</a>
      </div>
    </div>
  </main>
</body>
</html>`;
  }

  const displayName = auth.user.globalName || auth.user.username;
  const avatarUrl = auth.user.avatar
    ? `https://cdn.discordapp.com/avatars/${auth.user.id}/${auth.user.avatar}.png?size=128`
    : `https://cdn.discordapp.com/embed/avatars/0.png`;

  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Studio — No.2 Media</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
  <style>
    .studio-top {
      background: #fff; border-bottom: 1px solid var(--border);
      padding: 0.9rem 0;
    }
    .studio-top-inner {
      display: flex; justify-content: space-between; align-items: center;
      gap: 1rem; flex-wrap: wrap;
    }
    .user-chip {
      display: flex; align-items: center; gap: 0.65rem;
      background: var(--brand-soft); border: 1px solid var(--border);
      padding: 0.35rem 0.8rem 0.35rem 0.4rem; border-radius: 999px;
    }
    .user-chip img {
      width: 32px; height: 32px; border-radius: 50%;
      border: 2px solid var(--brand); object-fit: cover;
    }
    .user-chip span { font-weight: 700; font-size: 0.88rem; }
    .tabs { display: flex; gap: 0.5rem; margin: 1.75rem 0; border-bottom: 1px solid var(--border); padding-bottom: 0.75rem; flex-wrap: wrap; }
    .tab-btn {
      background: transparent; border: none; padding: 0.55rem 1rem;
      font-weight: 700; font-size: 0.92rem; color: var(--muted);
      border-radius: 8px; cursor: pointer;
    }
    .tab-btn.active { background: var(--brand-soft); color: var(--brand-deep); border-bottom: 2px solid var(--brand); }
    .panel { display: none; }
    .panel.active { display: block; }
    .card {
      background: #fff; border: 1px solid var(--border);
      border-radius: 14px; padding: 1.5rem; box-shadow: var(--shadow);
      margin-bottom: 1.5rem;
    }
    .grid-2 { display: grid; grid-template-columns: 1fr 1.35fr; gap: 1.5rem; align-items: start; }
    @media (max-width: 860px) { .grid-2 { grid-template-columns: 1fr; } }
    label { display: block; font-size: 0.82rem; font-weight: 700; margin-bottom: 0.35rem; color: var(--text); }
    input[type="text"], select, textarea {
      width: 100%; padding: 0.68rem 0.85rem;
      border: 1px solid var(--border); border-radius: 8px;
      font-family: inherit; font-size: 0.92rem; background: #fff; color: var(--text);
    }
    .field { margin-bottom: 1rem; }
    .badge {
      display: inline-block; padding: 0.18rem 0.55rem; border-radius: 999px;
      font-size: 0.72rem; font-weight: 800; text-transform: uppercase;
    }
    .badge-live { background: #dcfce7; color: #166534; }
    .badge-draft { background: #f1f5f9; color: #475569; }
    .row-item {
      display: flex; justify-content: space-between; align-items: center;
      gap: 0.75rem; padding: 0.85rem 0; border-bottom: 1px solid var(--border);
    }
    .row-item:last-child { border-bottom: none; }
    .thumb {
      width: 68px; height: 48px; border-radius: 6px; object-fit: cover;
      border: 1px solid var(--border); background: var(--brand-soft);
      display: flex; align-items: center; justify-content: center;
      font-size: 0.65rem; font-weight: 800; color: var(--brand-deep); flex-shrink: 0;
    }
    .toast {
      position: fixed; top: 1rem; right: 1rem; z-index: 2000;
      padding: 0.75rem 1.1rem; border-radius: 10px; font-weight: 700;
      font-size: 0.88rem; box-shadow: 0 10px 25px rgba(0,0,0,0.15);
      display: none;
    }
    .toast.show { display: block; }
    .toast.ok { background: #166534; color: #fff; }
    .toast.err { background: #b42318; color: #fff; }
  </style>
</head>
<body>
  <div class="studio-top">
    <div class="wrap studio-top-inner">
      <a class="brand" href="/">
        <img src="${LOGO_URL}" alt="Logo">
        <div class="brand-text">
          <span class="brand-title">No.2 Media</span>
          <span class="brand-sub">Team Studio</span>
        </div>
      </a>
      <div style="display:flex; align-items:center; gap:0.75rem; flex-wrap:wrap;">
        <div class="user-chip">
          <img src="${avatarUrl}" alt="Avatar">
          <span>${displayName.replace(/</g, "&lt;")}</span>
        </div>
        <a href="/media-book" target="_blank" class="btn" style="padding:0.5rem 0.9rem; font-size:0.84rem;">View Site</a>
        <a href="/api/auth/logout" class="btn btn-danger" style="padding:0.5rem 0.9rem; font-size:0.84rem;">Log Out</a>
      </div>
    </div>
  </div>

  <main class="wrap" style="padding-bottom:4rem;">
    <h1 style="margin:1.75rem 0 0.25rem; font-size:1.75rem;">Media Book Studio</h1>
    <p style="margin:0; color:var(--muted); font-size:0.92rem;">Manage volumes, pages, and public archive content.</p>

    <div class="tabs">
      <button class="tab-btn active" id="tabBtnBooks" onclick="switchTab('books')">Volumes</button>
      <button class="tab-btn" id="tabBtnPages" onclick="switchTab('pages')">Pages</button>
      <button class="tab-btn" id="tabBtnSetup" onclick="switchTab('setup')">Database Setup</button>
    </div>

    <!-- VOLUMES TAB -->
    <div id="panelBooks" class="panel active">
      <div class="card">
        <h2 style="margin:0 0 1rem; font-size:1.15rem;">Create New Volume</h2>
        <div style="display:flex; gap:0.75rem; flex-wrap:wrap;">
          <input type="text" id="newBookName" placeholder="e.g. Vol 1, Summer 2026" style="flex:1; min-width:220px;">
          <button class="btn btn-primary" onclick="createBook()">Create Volume</button>
        </div>
      </div>
      <div class="card">
        <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">All Volumes</h2>
        <div id="booksList"><p style="color:var(--muted);">Loading...</p></div>
      </div>
    </div>

    <!-- PAGES TAB -->
    <div id="panelPages" class="panel">
      <div class="grid-2">
        <div class="card">
          <h2 id="pageFormTitle" style="margin:0 0 1rem; font-size:1.15rem;">Add Page</h2>
          <div class="field">
            <label>Volume</label>
            <select id="pageBookSelect" onchange="loadPagesForSelectedBook()"></select>
          </div>
          <div class="field">
            <label>Page Type</label>
            <select id="pageType" onchange="togglePageType()">
              <option value="IMAGE">Image Page</option>
              <option value="TITLE">Title Page</option>
            </select>
          </div>
          <div class="field">
            <label>Main Title (optional for Image, title for Title Page)</label>
            <input type="text" id="pageTitle" placeholder="e.g. Behind the Scenes">
          </div>
          <div id="titleOnlyFields" style="display:none;">
            <div class="field">
              <label>Subtitle</label>
              <input type="text" id="pageSubtitle" placeholder="e.g. NO.2 MEDIA TEAM">
            </div>
            <div class="field">
              <label>Theme</label>
              <select id="pageTheme">
                <option value="default">Soft Blue (Default)</option>
                <option value="blue">Brand Blue</option>
                <option value="dark">Deep Navy</option>
              </select>
            </div>
          </div>
          <div id="imageOnlyFields">
            <div class="field">
              <label>Image 1 (URL or Upload)</label>
              <input type="text" id="imgUrl1" placeholder="https://i.ibb.co/...">
              <input type="file" accept="image/*" style="margin-top:0.45rem;" onchange="uploadImageFile(this, 'imgUrl1')">
            </div>
            <div class="field">
              <label>Image 2 (optional)</label>
              <input type="text" id="imgUrl2" placeholder="https://i.ibb.co/...">
              <input type="file" accept="image/*" style="margin-top:0.45rem;" onchange="uploadImageFile(this, 'imgUrl2')">
            </div>
          </div>
          <div style="display:flex; gap:0.65rem; margin-top:0.5rem;">
            <button class="btn btn-primary" id="savePageBtn" onclick="savePage()">Add Page</button>
            <button class="btn" id="cancelEditBtn" style="display:none;" onclick="resetPageForm()">Cancel</button>
          </div>
        </div>

        <div class="card">
          <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">Pages in Selected Volume</h2>
          <div id="pagesList"><p style="color:var(--muted);">Select a volume to view its pages.</p></div>
        </div>
      </div>
    </div>

    <!-- SETUP TAB -->
    <div id="panelSetup" class="panel">
      <div class="card">
        <h2 style="margin:0 0 0.5rem; font-size:1.15rem;">Supabase Database Setup</h2>
        <p style="margin:0 0 1rem; color:var(--muted); font-size:0.92rem;">
          If creating books or pages shows an error, run this once in your Supabase project under <strong>SQL Editor</strong>:
        </p>
        <pre style="background:#0f2231; color:#d8ecf8; padding:1rem; border-radius:10px; overflow:auto; font-size:0.82rem;">create table if not exists books (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  published boolean default false,
  pages jsonb default '[]'::jsonb,
  created_at timestamptz default now()
);

alter table books enable row level security;

drop policy if exists "Allow worker full access" on books;
create policy "Allow worker full access" on books
  for all using (true) with check (true);</pre>
        <div style="margin-top:1rem;">
          <button class="btn btn-primary" onclick="testDb()">Test Database Connection</button>
          <span id="dbTestResult" style="margin-left:0.75rem; font-weight:700; font-size:0.88rem;"></span>
        </div>
      </div>
    </div>
  </main>

  <div class="toast" id="toast"></div>

  <script>
    let allBooks = [];
    let editPageIndex = null;

    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function showToast(msg, ok) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.className = 'toast show ' + (ok ? 'ok' : 'err');
      setTimeout(function() { t.className = 'toast'; }, 3200);
    }

    function switchTab(name) {
      ['books', 'pages', 'setup'].forEach(function(t) {
        document.getElementById('panel' + t[0].toUpperCase() + t.slice(1)).classList.toggle('active', t === name);
        document.getElementById('tabBtn' + t[0].toUpperCase() + t.slice(1)).classList.toggle('active', t === name);
      });
      if (name === 'pages') renderPageBookSelect();
    }

    async function loadBooks() {
      try {
        const res = await fetch('/api/admin/books');
        const data = await res.json();
        if (!res.ok || data.error) {
          showToast(data.error || 'Failed to load books', false);
          allBooks = [];
        } else {
          allBooks = data;
        }
      } catch (e) {
        allBooks = [];
      }
      renderBooks();
      renderPageBookSelect();
    }

    function renderBooks() {
      const el = document.getElementById('booksList');
      if (!allBooks.length) {
        el.innerHTML = '<p style="color:var(--muted);">No volumes created yet. Create one above.</p>';
        return;
      }
      el.innerHTML = allBooks.map(function(b) {
        const count = (b.pages || []).length;
        return '<div class="row-item">' +
          '<div>' +
            '<strong>' + esc(b.name) + '</strong> ' +
            '<span class="badge ' + (b.published ? 'badge-live' : 'badge-draft') + '">' + (b.published ? 'Published' : 'Draft') + '</span>' +
            '<div style="font-size:0.82rem; color:var(--muted);">' + count + ' page' + (count === 1 ? '' : 's') + '</div>' +
          '</div>' +
          '<div style="display:flex; gap:0.45rem; flex-wrap:wrap;">' +
            '<button class="btn" style="padding:0.4rem 0.75rem; font-size:0.8rem;" onclick="togglePublish(\\'' + b.id + '\\')">' + (b.published ? 'Unpublish' : 'Publish') + '</button>' +
            '<button class="btn" style="padding:0.4rem 0.75rem; font-size:0.8rem;" onclick="openPagesForBook(\\'' + b.id + '\\')">Edit Pages</button>' +
            '<button class="btn btn-danger" style="padding:0.4rem 0.75rem; font-size:0.8rem;" onclick="deleteBook(\\'' + b.id + '\\')">Delete</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    async function createBook() {
      const name = document.getElementById('newBookName').value.trim();
      if (!name) return showToast('Enter a volume name', false);
      const res = await fetch('/api/admin/books', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name, published: false, pages: [] })
      });
      const data = await res.json();
      if (!res.ok || data.error) return showToast(data.error || 'Create failed', false);
      document.getElementById('newBookName').value = '';
      showToast('Volume created', true);
      await loadBooks();
    }

    async function togglePublish(id) {
      const b = allBooks.find(function(x) { return String(x.id) === String(id); });
      if (!b) return;
      const res = await fetch('/api/admin/books/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: !b.published })
      });
      const data = await res.json();
      if (!res.ok || data.error) return showToast(data.error || 'Update failed', false);
      showToast(b.published ? 'Unpublished' : 'Published to public site', true);
      await loadBooks();
    }

    async function deleteBook(id) {
      if (!confirm('Delete this volume and all its pages?')) return;
      const res = await fetch('/api/admin/books/' + encodeURIComponent(id), { method: 'DELETE' });
      if (!res.ok) return showToast('Delete failed', false);
      showToast('Volume deleted', true);
      await loadBooks();
    }

    function renderPageBookSelect() {
      const sel = document.getElementById('pageBookSelect');
      if (!sel) return;
      if (!allBooks.length) {
        sel.innerHTML = '<option value="">No volumes yet</option>';
        document.getElementById('pagesList').innerHTML = '<p style="color:var(--muted);">Create a volume first.</p>';
        return;
      }
      const current = sel.value;
      sel.innerHTML = allBooks.map(function(b) {
        return '<option value="' + esc(b.id) + '">' + esc(b.name) + '</option>';
      }).join('');
      if (current && allBooks.some(function(b) { return String(b.id) === String(current); })) {
        sel.value = current;
      }
      loadPagesForSelectedBook();
    }

    function openPagesForBook(id) {
      switchTab('pages');
      document.getElementById('pageBookSelect').value = id;
      loadPagesForSelectedBook();
    }

    function loadPagesForSelectedBook() {
      const id = document.getElementById('pageBookSelect').value;
      const book = allBooks.find(function(b) { return String(b.id) === String(id); });
      const list = document.getElementById('pagesList');
      if (!book || !(book.pages || []).length) {
        list.innerHTML = '<p style="color:var(--muted);">No pages in this volume yet.</p>';
        return;
      }
      list.innerHTML = book.pages.map(function(p, idx) {
        const isTitle = p.type === 'TITLE';
        const thumb = isTitle
          ? '<div class="thumb">TITLE</div>'
          : '<img class="thumb" src="' + esc((p.srcs && p.srcs[0]) || p.src || '') + '" alt="">';
        return '<div class="row-item">' +
          '<div style="display:flex; align-items:center; gap:0.75rem; min-width:0;">' +
            thumb +
            '<div style="min-width:0;">' +
              '<strong style="display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + esc(p.title || 'Page ' + (idx + 1)) + '</strong>' +
              '<span style="font-size:0.78rem; color:var(--muted);">' + (isTitle ? 'Title Page' : 'Image Page') + '</span>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex; gap:0.4rem; flex-shrink:0;">' +
            '<button class="btn" style="padding:0.35rem 0.65rem; font-size:0.78rem;" onclick="editPage(\\'' + book.id + '\\', ' + idx + ')">Edit</button>' +
            '<button class="btn btn-danger" style="padding:0.35rem 0.65rem; font-size:0.78rem;" onclick="deletePage(\\'' + book.id + '\\', ' + idx + ')">Delete</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    function togglePageType() {
      const type = document.getElementById('pageType').value;
      document.getElementById('imageOnlyFields').style.display = type === 'IMAGE' ? 'block' : 'none';
      document.getElementById('titleOnlyFields').style.display = type === 'TITLE' ? 'block' : 'none';
    }

    async function uploadImageFile(input, targetId) {
      if (!input.files || !input.files[0]) return;
      showToast('Uploading image...', true);
      const fd = new FormData();
      fd.append('image', input.files[0]);
      const res = await fetch('/api/admin/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok || !data.url) return showToast(data.error || 'Upload failed', false);
      document.getElementById(targetId).value = data.url;
      showToast('Image uploaded', true);
    }

    function resetPageForm() {
      editPageIndex = null;
      document.getElementById('pageFormTitle').textContent = 'Add Page';
      document.getElementById('savePageBtn').textContent = 'Add Page';
      document.getElementById('cancelEditBtn').style.display = 'none';
      document.getElementById('pageTitle').value = '';
      document.getElementById('pageSubtitle').value = '';
      document.getElementById('imgUrl1').value = '';
      document.getElementById('imgUrl2').value = '';
      document.getElementById('pageType').value = 'IMAGE';
      togglePageType();
    }

    function editPage(bookId, index) {
      const book = allBooks.find(function(b) { return String(b.id) === String(bookId); });
      if (!book || !book.pages[index]) return;
      const p = book.pages[index];
      document.getElementById('pageBookSelect').value = bookId;
      document.getElementById('pageType').value = p.type || 'IMAGE';
      document.getElementById('pageTitle').value = p.title || '';
      document.getElementById('pageSubtitle').value = p.subtitle || '';
      document.getElementById('pageTheme').value = p.bgTheme || 'default';
      const srcs = Array.isArray(p.srcs) ? p.srcs : (p.src ? [p.src] : []);
      document.getElementById('imgUrl1').value = srcs[0] || '';
      document.getElementById('imgUrl2').value = srcs[1] || '';
      editPageIndex = index;
      document.getElementById('pageFormTitle').textContent = 'Edit Page';
      document.getElementById('savePageBtn').textContent = 'Save Changes';
      document.getElementById('cancelEditBtn').style.display = 'inline-flex';
      togglePageType();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async function savePage() {
      const bookId = document.getElementById('pageBookSelect').value;
      const book = allBooks.find(function(b) { return String(b.id) === String(bookId); });
      if (!book) return showToast('Select a volume first', false);

      const type = document.getElementById('pageType').value;
      const title = document.getElementById('pageTitle').value.trim();
      const pageObj = { type: type, title: title };

      if (type === 'IMAGE') {
        const u1 = document.getElementById('imgUrl1').value.trim();
        const u2 = document.getElementById('imgUrl2').value.trim();
        const srcs = [u1, u2].filter(Boolean);
        if (!srcs.length) return showToast('Add at least one image', false);
        pageObj.srcs = srcs;
      } else {
        pageObj.subtitle = document.getElementById('pageSubtitle').value.trim();
        pageObj.bgTheme = document.getElementById('pageTheme').value;
      }

      const updatedPages = Array.isArray(book.pages) ? book.pages.slice() : [];
      if (editPageIndex !== null) {
        updatedPages[editPageIndex] = pageObj;
      } else {
        updatedPages.push(pageObj);
      }

      const res = await fetch('/api/admin/books/' + encodeURIComponent(bookId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pages: updatedPages })
      });
      const data = await res.json();
      if (!res.ok || data.error) return showToast(data.error || 'Save failed', false);

      showToast(editPageIndex !== null ? 'Page updated' : 'Page added', true);
      resetPageForm();
      await loadBooks();
      document.getElementById('pageBookSelect').value = bookId;
      loadPagesForSelectedBook();
    }

    async function deletePage(bookId, index) {
      if (!confirm('Delete this page?')) return;
      const book = allBooks.find(function(b) { return String(b.id) === String(bookId); });
      if (!book) return;
      const updatedPages = (book.pages || []).filter(function(_, i) { return i !== index; });
      const res = await fetch('/api/admin/books/' + encodeURIComponent(bookId), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pages: updatedPages })
      });
      if (!res.ok) return showToast('Delete failed', false);
      showToast('Page deleted', true);
      await loadBooks();
      document.getElementById('pageBookSelect').value = bookId;
      loadPagesForSelectedBook();
    }

    async function testDb() {
      const el = document.getElementById('dbTestResult');
      el.textContent = 'Testing...';
      el.style.color = 'var(--muted)';
      try {
        const res = await fetch('/api/admin/books');
        const data = await res.json();
        if (res.ok && Array.isArray(data)) {
          el.textContent = 'Connected (' + data.length + ' volumes)';
          el.style.color = '#166534';
        } else {
          el.textContent = 'Error: ' + (data.error || res.status);
          el.style.color = '#b42318';
        }
      } catch (e) {
        el.textContent = 'Connection failed';
        el.style.color = '#b42318';
      }
    }

    loadBooks();
  </script>
</body>
</html>`;
}

// ---------- Worker Fetch Router ----------

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    const CLIENT_ID = env.DISCORD_CLIENT_ID;
    const CLIENT_SECRET = env.DISCORD_CLIENT_SECRET;
    const REDIRECT_URI = env.DISCORD_REDIRECT_URI;
    const GUILD_ID = env.GUILD_ID || DEFAULT_GUILD_ID;

    // --- Auth Login ---
    if (path === "/api/auth/login") {
      const authUrl = new URL("https://discord.com/api/oauth2/authorize");
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "identify guilds.members.read");
      authUrl.searchParams.set("state", crypto.randomUUID());
      return Response.redirect(authUrl.toString(), 302);
    }

    // --- Auth Callback ---
    if (path === "/api/auth/callback") {
      const code = url.searchParams.get("code");
      if (!code) return new Response("Missing code", { status: 400 });

      const tokenRes = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          grant_type: "authorization_code",
          code,
          redirect_uri: REDIRECT_URI,
        }),
      });

      if (!tokenRes.ok) return new Response("Discord token exchange failed", { status: 500 });
      const tokenData = await tokenRes.json();

      const res = new Response(null, {
        status: 302,
        headers: { Location: "/admin" },
      });
      res.headers.set(
        "Set-Cookie",
        `no2_session=${tokenData.access_token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
      );
      return res;
    }

    // --- Auth Logout ---
    if (path === "/api/auth/logout" || path === "/logout") {
      const res = new Response(null, {
        status: 302,
        headers: { Location: "/" },
      });
      res.headers.set("Set-Cookie", "no2_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
      return res;
    }

    // --- Current Auth Info ---
    if (path === "/api/me") {
      const auth = await getAuthState(request, env);
      return json(auth);
    }

    // --- Public Books API (Published only) ---
    if (path === "/api/books" && method === "GET") {
      const result = await sbFetch(env, "books?select=*&published=eq.true&order=created_at.asc");
      if (!result.ok) return json({ error: "Could not load books" }, 500);
      const books = (Array.isArray(result.data) ? result.data : []).map((b) => ({
        id: b.id,
        name: b.name,
        published: true,
        pages: Array.isArray(b.pages) ? b.pages : [],
      }));
      return json(books);
    }

    // --- Admin: List All Books ---
    if (path === "/api/admin/books" && method === "GET") {
      const check = await requireAdmin(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);

      const result = await sbFetch(env, "books?select=*&order=created_at.asc");
      if (!result.ok) {
        return json(
          {
            error:
              "Supabase error (code " +
              result.status +
              "). Open the Database Setup tab and run the SQL once.",
          },
          500
        );
      }
      return json(Array.isArray(result.data) ? result.data : []);
    }

    // --- Admin: Create Book ---
    if (path === "/api/admin/books" && method === "POST") {
      const check = await requireAdmin(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);

      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      if (!name) return json({ error: "Volume name is required" }, 400);

      const result = await sbFetch(env, "books", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify({
          name,
          published: Boolean(body.published),
          pages: Array.isArray(body.pages) ? body.pages : [],
        }),
      });

      if (!result.ok) return json({ error: "Database insert failed. Check Database Setup." }, 500);
      return json(Array.isArray(result.data) ? result.data[0] : result.data, 201);
    }

    // --- Admin: Update Book (/api/admin/books/:id) ---
    if (path.startsWith("/api/admin/books/") && method === "PUT") {
      const check = await requireAdmin(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);

      const id = decodeURIComponent(path.slice("/api/admin/books/".length));
      const body = await request.json().catch(() => ({}));
      const patch = {};
      if (typeof body.name === "string") patch.name = body.name.trim();
      if (typeof body.published === "boolean") patch.published = body.published;
      if (Array.isArray(body.pages)) patch.pages = body.pages;

      if (!Object.keys(patch).length) return json({ error: "Nothing to update" }, 400);

      const result = await sbFetch(env, `books?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        },
        body: JSON.stringify(patch),
      });

      if (!result.ok) return json({ error: "Database update failed" }, 500);
      return json(Array.isArray(result.data) ? result.data[0] : result.data);
    }

    // --- Admin: Delete Book ---
    if (path.startsWith("/api/admin/books/") && method === "DELETE") {
      const check = await requireAdmin(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);

      const id = decodeURIComponent(path.slice("/api/admin/books/".length));
      const result = await sbFetch(env, `books?id=eq.${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!result.ok) return json({ error: "Database delete failed" }, 500);
      return json({ ok: true });
    }

    // --- Admin: Image Upload Proxy (ImgBB) ---
    if (path === "/api/admin/upload" && method === "POST") {
      const check = await requireAdmin(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);

      try {
        const incoming = await request.formData();
        const file = incoming.get("image");
        if (!file) return json({ error: "No file uploaded" }, 400);

        const fd = new FormData();
        fd.append("image", file);
        const key = env.IMGBB_API_KEY || DEFAULT_IMGBB_KEY;
        const up = await fetch(`https://api.imgbb.com/1/upload?key=${key}`, {
          method: "POST",
          body: fd,
        });
        const data = await up.json();
        if (!data.success) return json({ error: "ImgBB upload failed" }, 500);
        return json({ url: data.data.url });
      } catch (e) {
        return json({ error: "Upload error" }, 500);
      }
    }

    // --- Pages ---

    if (path === "/") {
      return html(homePage());
    }

    if (path === "/media-book" || path === "/book") {
      return html(mediaBookPage());
    }

    if (path === "/admin" || path === "/studio") {
      const auth = await getAuthState(request, env);
      return html(adminPage(auth));
    }

    return new Response("Not Found", { status: 404 });
  },
};
