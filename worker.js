const LOGO_URL = "https://i.ibb.co/GfMrmWGY/Media-Team-Logo.png";

// Only these 3 Discord role IDs can access the dashboard / edit Media Book
const ALLOWED_ROLES = [
  "1568032035644112930",
  "1568032078342389891",
  "1568031964844261438",
];

function generateState() {
  return crypto.randomUUID();
}

async function fetchMemberRoleIds(accessToken, guildId) {
  const response = await fetch(
    `https://discord.com/api/v10/users/@me/guilds/${guildId}/member`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!response.ok) {
    if (response.status === 404) {
      return { error: "You are not a member of the No.2 Media server." };
    }
    return { error: `Discord API error: ${response.status}` };
  }

  const memberData = await response.json();
  return { roleIds: memberData.roles || [], user: memberData.user };
}

function getAuthHeader() {
  return `
    <div id="auth-nav"></div>
  `;
}

function baseStyles() {
  return `
  <style>
    :root {
      --brand: #7bb2d6;
      --brand-dark: #558fb5;
      --brand-soft: #eef6fb;
      --surface: #ffffff;
      --bg: #f8fafc;
      --border: #e2e8f0;
      --text: #1e293b;
      --muted: #64748b;
      --danger: #991b1b;
      --danger-soft: #fef2f2;
      --danger-border: #fecaca;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap {
      max-width: 1050px;
      margin: 0 auto;
      padding: 0 1.25rem;
    }
    .site-header {
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      padding: 0.9rem 0;
      margin-bottom: 2.5rem;
    }
    .header-inner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .brand img {
      height: 46px;
      display: block;
    }
    nav {
      display: flex;
      gap: 1rem;
      align-items: center;
      flex-wrap: wrap;
    }
    nav a {
      color: var(--text);
      text-decoration: none;
      font-weight: 600;
      font-size: 0.95rem;
      padding: 0.45rem 0.8rem;
      border-radius: 6px;
    }
    nav a:hover, nav a.active {
      background: var(--brand-soft);
      color: var(--brand-dark);
    }
    .btn {
      display: inline-block;
      padding: 0.7rem 1.3rem;
      border-radius: 6px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-weight: 600;
      font-size: 0.95rem;
      text-decoration: none;
      cursor: pointer;
      text-align: center;
    }
    .btn:hover { background: #f1f5f9; }
    .btn-p {
      background: var(--brand);
      border-color: var(--brand);
      color: #0f172a;
    }
    .btn-p:hover {
      background: var(--brand-dark);
      border-color: var(--brand-dark);
      color: #fff;
    }
    .btn-danger {
      background: var(--danger-soft);
      border: 1px solid var(--danger-border);
      color: var(--danger);
      padding: 0.45rem 0.85rem;
      border-radius: 6px;
      font-weight: 600;
      cursor: pointer;
      font-size: 0.85rem;
    }
    .admin-login {
      max-width: 440px;
      margin: 4rem auto;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 2.5rem 2rem;
      text-align: center;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.04);
    }
    .contact-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.75rem;
    }
    .admin-tabs {
      display: flex;
      gap: 0.75rem;
      margin-bottom: 2rem;
      border-bottom: 1px solid var(--border);
      padding-bottom: 0.75rem;
      overflow-x: auto;
    }
    .admin-tab {
      background: none;
      border: none;
      font-size: 1rem;
      font-weight: 600;
      color: var(--muted);
      cursor: pointer;
      padding: 0.5rem 1rem;
      white-space: nowrap;
      border-radius: 6px;
    }
    .admin-tab.active {
      color: var(--brand-dark);
      background: var(--brand-soft);
      border-bottom: 3px solid var(--brand);
    }
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 1rem;
      margin-bottom: 2rem;
    }
    .stat-box {
      background: var(--brand-soft);
      border: 1px solid var(--border);
      padding: 1.35rem;
      border-radius: 8px;
      text-align: center;
    }
    .stat-number {
      font-family: Georgia, serif;
      font-size: 2.2rem;
      color: var(--brand-dark);
      line-height: 1.1;
      margin-bottom: 0.4rem;
      word-break: break-word;
    }
    .stat-label {
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      font-weight: bold;
      color: var(--text);
    }
    .admin-form-group { margin-bottom: 1rem; }
    .admin-form-group label {
      display: block;
      font-size: 0.85rem;
      font-weight: 700;
      margin-bottom: 0.35rem;
    }
    .admin-form-group input[type="text"],
    .admin-form-group select,
    .admin-form-group textarea {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--border);
      border-radius: 8px;
      font-family: inherit;
      font-size: 0.95rem;
      background: #fff;
      color: var(--text);
    }
    .role-pill {
      display: inline-block;
      background: var(--brand-soft);
      border: 1px solid var(--brand);
      color: var(--text);
      font-size: 0.75rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 12px;
      margin-left: 0.35rem;
    }
    .role-id {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.82rem;
      color: var(--muted);
      background: #f1f5f9;
      padding: 2px 6px;
      border-radius: 4px;
    }
    .muted { color: var(--muted); }
    .avatar {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 2px solid var(--brand);
      object-fit: cover;
      vertical-align: middle;
    }
    .user-header {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      margin-bottom: 1.75rem;
    }
    .book-tabs {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-bottom: 1.5rem;
    }
    .book-tab {
      padding: 0.5rem 1rem;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--surface);
      font-weight: 600;
      cursor: pointer;
      color: var(--text);
    }
    .book-tab.active {
      background: var(--brand);
      border-color: var(--brand);
      color: #0f172a;
    }
    .book-viewer {
      background: var(--brand-soft);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.5rem;
      text-align: center;
      min-height: 360px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 1rem;
    }
    .book-page-title {
      font-family: Georgia, serif;
      font-size: 2rem;
      color: var(--brand-dark);
      margin: 1rem 0 0.5rem;
    }
    .book-page-subtitle {
      font-size: 0.9rem;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--muted);
    }
    .book-page-img {
      max-width: 100%;
      max-height: 340px;
      border-radius: 8px;
      border: 1px solid var(--border);
      object-fit: contain;
      margin: 0 auto;
      display: block;
    }
    .book-controls {
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 1rem;
      margin-top: 1rem;
    }
    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      padding: 0.8rem 0;
      border-bottom: 1px solid var(--border);
    }
    .row:last-child { border-bottom: none; }
    @media (max-width: 640px) {
      .header-inner { flex-direction: column; align-items: flex-start; }
      .row { flex-direction: column; align-items: flex-start; }
    }
  </style>`;
}

function headerHtml(active) {
  return `
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/"><img src="${LOGO_URL}" alt="No.2 Media Team Logo"></a>
      <nav id="main-nav">
        <a href="/" class="${active === "home" ? "active" : ""}">Home</a>
        <a href="/media-book" class="${active === "book" ? "active" : ""}">Media Book</a>
        <a href="/dashboard" class="${active === "dashboard" ? "active" : ""}">Staff Dashboard</a>
        <span id="nav-auth-slot"></span>
      </nav>
    </div>
  </header>`;
}

const NAV_AUTH_SCRIPT = `
<script>
  async function loadNavAuth() {
    const slot = document.getElementById('nav-auth-slot');
    if (!slot) return;
    try {
      const res = await fetch('/api/me');
      const data = await res.json();
      if (data.authenticated) {
        slot.innerHTML = '<a href="/logout" style="color:#991b1b;">Log Out</a>';
      } else {
        slot.innerHTML = '<a href="/api/auth/login" style="background:#7bb2d6;color:#0f172a;font-weight:700;">Login with Discord</a>';
      }
    } catch (e) {
      slot.innerHTML = '<a href="/api/auth/login">Login with Discord</a>';
    }
  }
  loadNavAuth();
</script>`;

function homeHtml() {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>No.2 Media Team Portal</title>
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  ${baseStyles()}
</head>
<body>
  ${headerHtml("home")}
  <main class="wrap" style="padding-bottom: 4rem;">
    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-number">No.2</div>
        <div class="stat-label">Media Team</div>
      </div>
      <div class="stat-box">
        <div class="stat-number">Book</div>
        <div class="stat-label">Public Archive</div>
      </div>
      <div class="stat-box">
        <div class="stat-number">Discord</div>
        <div class="stat-label">Team Access</div>
      </div>
    </div>

    <div class="contact-card" style="text-align:center; padding: 2.5rem 1.75rem;">
      <img src="${LOGO_URL}" alt="No.2 Media Team" style="height:78px; margin-bottom:1rem;">
      <h1 style="margin:0 0 0.5rem; font-size:2rem;">No.2 Media Team</h1>
      <p class="muted" style="max-width:540px; margin:0 auto 1.75rem;">
        Browse the public No.2 Media Book or sign in with Discord to access the staff dashboard.
      </p>
      <div style="display:flex; justify-content:center; gap:1rem; flex-wrap:wrap;">
        <a href="/media-book" class="btn btn-p">Open Media Book</a>
        <a href="/dashboard" class="btn">Staff Dashboard</a>
      </div>
    </div>
  </main>
  ${NAV_AUTH_SCRIPT}
</body>
</html>`;
}

function mediaBookHtml() {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Media Book - No.2 Media Team</title>
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  ${baseStyles()}
</head>
<body>
  ${headerHtml("book")}
  <main class="wrap" style="padding-bottom: 4rem;">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1.5rem;">
      <div>
        <h1 style="margin:0; font-size:1.9rem;">Media Book</h1>
        <p class="muted" style="margin:0.25rem 0 0;">Published books and team archive pages</p>
      </div>
      <div id="book-admin-badge"></div>
    </div>

    <div class="contact-card">
      <div id="book-tabs" class="book-tabs"></div>

      <div id="book-viewer" class="book-viewer">
        <p class="muted">Loading books...</p>
      </div>

      <div class="book-controls">
        <button id="prev-btn" class="btn" onclick="prevPage()">Previous</button>
        <span id="page-counter" class="role-id" style="font-size:0.9rem; padding:6px 12px;">0 / 0</span>
        <button id="next-btn" class="btn btn-p" onclick="nextPage()">Next</button>
      </div>
    </div>

    <!-- Admin controls (only visible for allowed Discord roles) -->
    <div id="book-admin-panel" style="display:none; margin-top:2rem;">
      <div class="contact-card">
        <h2 style="margin-top:0; font-size:1.25rem;">Manage Media Book</h2>
        <div class="admin-tabs">
          <button class="admin-tab active" id="tab-btn-addpage" onclick="switchAdminTab('addpage')">Add Page</button>
          <button class="admin-tab" id="tab-btn-books" onclick="switchAdminTab('books')">Books</button>
        </div>

        <div id="admin-addpage">
          <div class="admin-form-group">
            <label>Select Book</label>
            <select id="page-book-select"></select>
          </div>
          <div style="display:flex; gap:1rem; flex-wrap:wrap;">
            <div class="admin-form-group" style="flex:1; min-width:180px;">
              <label>Page Type</label>
              <select id="page-type" onchange="togglePageType()">
                <option value="IMAGE">Image Page</option>
                <option value="TITLE">Title Page</option>
              </select>
            </div>
            <div class="admin-form-group" style="flex:1; min-width:180px;">
              <label>Page Title (optional)</label>
              <input type="text" id="page-title" placeholder="e.g. Behind the Scenes">
            </div>
          </div>

          <div id="image-fields">
            <div class="admin-form-group">
              <label>Image URL or Upload</label>
              <input type="text" id="page-img-url" placeholder="https://i.ibb.co/...">
            </div>
            <div class="admin-form-group">
              <input type="file" id="page-img-file" accept="image/*" onchange="uploadPageImage(this)">
              <span id="upload-status" class="muted" style="font-size:0.85rem;"></span>
            </div>
          </div>

          <div id="title-fields" style="display:none;">
            <div class="admin-form-group">
              <label>Subtitle</label>
              <input type="text" id="page-subtitle" placeholder="e.g. NO.2 MEDIA TEAM">
            </div>
          </div>

          <button class="btn btn-p" onclick="addPage()">Add Page to Book</button>
        </div>

        <div id="admin-books" style="display:none;">
          <div class="admin-form-group">
            <label>Create New Book</label>
            <div style="display:flex; gap:0.75rem; flex-wrap:wrap;">
              <input type="text" id="new-book-name" placeholder="e.g. Volume 1" style="flex:1;">
              <button class="btn btn-p" onclick="createBook()">Create Book</button>
            </div>
          </div>
          <div id="admin-book-list" style="margin-top:1.5rem;"></div>
        </div>
      </div>
    </div>
  </main>

  <script>
    const SUPABASE_URL = "https://boweiskkzqenllfjegby.supabase.co";
    const SUPABASE_KEY = "sb_publishable_Gu6f9RfESd4mr7AjcU3ZyA_xnJsgIQo";
    const IMGBB_KEY = "7f7b8cdbbdec50da36620b16c4addeba";

    let books = [];
    let activeBookIndex = 0;
    let currentPage = 0;
    let isAuthorized = false;

    function loadLocalBooks() {
      try {
        return JSON.parse(localStorage.getItem('no2_media_books') || '[]');
      } catch { return []; }
    }

    function saveLocalBooks(list) {
      localStorage.setItem('no2_media_books', JSON.stringify(list));
    }

    async function supabaseGetBooks() {
      try {
        const res = await fetch(SUPABASE_URL + '/rest/v1/books?select=*&order=created_at.asc', {
          headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY }
        });
        if (!res.ok) return null;
        return await res.json();
      } catch { return null; }
    }

    async function supabaseSaveBooks(list) {
      try {
        await fetch(SUPABASE_URL + '/rest/v1/books', {
          method: 'POST',
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: 'Bearer ' + SUPABASE_KEY,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates'
          },
          body: JSON.stringify(list)
        });
      } catch {}
    }

    async function init() {
      const meRes = await fetch('/api/me').then(r => r.json()).catch(() => ({}));
      isAuthorized = !!meRes.authorized;

      if (isAuthorized) {
        document.getElementById('book-admin-badge').innerHTML = '<span class="role-pill">Staff Edit Mode</span>';
        document.getElementById('book-admin-panel').style.display = 'block';
      }

      const remote = await supabaseGetBooks();
      if (remote && remote.length > 0) {
        books = remote;
      } else {
        books = loadLocalBooks();
      }

      if (books.length === 0 && isAuthorized) {
        books = [{
          id: 'default-book',
          name: 'Volume 1',
          published: true,
          pages: [
            { type: 'TITLE', title: 'NO.2 MEDIA', subtitle: 'MEDIA TEAM ARCHIVE' }
          ]
        }];
        saveLocalBooks(books);
      }

      renderBookTabs();
      renderBook();
      populateBookSelect();
      renderAdminBooks();
    }

    function getVisibleBooks() {
      if (isAuthorized) return books;
      return books.filter(b => b.published !== false);
    }

    function renderBookTabs() {
      const container = document.getElementById('book-tabs');
      const visible = getVisibleBooks();
      if (visible.length === 0) {
        container.innerHTML = '<span class="muted">No published books yet.</span>';
        return;
      }
      if (activeBookIndex >= visible.length) activeBookIndex = 0;
      container.innerHTML = visible.map((b, i) =>
        '<button class="book-tab ' + (i === activeBookIndex ? 'active' : '') + '" onclick="selectBook(' + i + ')">' + b.name + '</button>'
      ).join('');
    }

    function selectBook(i) {
      activeBookIndex = i;
      currentPage = 0;
      renderBookTabs();
      renderBook();
    }

    function renderBook() {
      const visible = getVisibleBooks();
      const viewer = document.getElementById('book-viewer');
      const counter = document.getElementById('page-counter');
      const prev = document.getElementById('prev-btn');
      const next = document.getElementById('next-btn');

      if (visible.length === 0) {
        viewer.innerHTML = '<p class="muted">No books published yet.</p>';
        counter.textContent = '0 / 0';
        prev.disabled = true; next.disabled = true;
        return;
      }

      const book = visible[activeBookIndex];
      const pages = book.pages || [];
      if (pages.length === 0) {
        viewer.innerHTML = '<p class="muted">This book has no pages yet.</p>';
        counter.textContent = '0 / 0';
        prev.disabled = true; next.disabled = true;
        return;
      }

      if (currentPage < 0) currentPage = 0;
      if (currentPage >= pages.length) currentPage = pages.length - 1;

      const page = pages[currentPage];
      if (page.type === 'TITLE') {
        viewer.innerHTML =
          '<div style="padding: 2.5rem 1rem;">' +
            '<div class="book-page-title">' + (page.title || 'UNTITLED') + '</div>' +
            (page.subtitle ? '<div class="book-page-subtitle">' + page.subtitle + '</div>' : '') +
          '</div>';
      } else {
        const src = (page.srcs && page.srcs[0]) || page.src || '';
        viewer.innerHTML =
          (page.title ? '<div style="font-weight:700; margin-bottom:0.5rem;">' + page.title + '</div>' : '') +
          (src ? '<img class="book-page-img" src="' + src + '" alt="Media Book Page">' : '<p class="muted">No image</p>');
      }

      counter.textContent = (currentPage + 1) + ' / ' + pages.length;
      prev.disabled = currentPage === 0;
      next.disabled = currentPage === pages.length - 1;
    }

    function prevPage() {
      if (currentPage > 0) { currentPage--; renderBook(); }
    }
    function nextPage() {
      const visible = getVisibleBooks();
      if (visible.length === 0) return;
      const pages = visible[activeBookIndex].pages || [];
      if (currentPage < pages.length - 1) { currentPage++; renderBook(); }
    }

    function populateBookSelect() {
      const sel = document.getElementById('page-book-select');
      if (!sel) return;
      sel.innerHTML = books.map(b => '<option value="' + b.id + '">' + b.name + '</option>').join('');
    }

    function switchAdminTab(tab) {
      document.getElementById('admin-addpage').style.display = tab === 'addpage' ? 'block' : 'none';
      document.getElementById('admin-books').style.display = tab === 'books' ? 'block' : 'none';
      document.getElementById('tab-btn-addpage').classList.toggle('active', tab === 'addpage');
      document.getElementById('tab-btn-books').classList.toggle('active', tab === 'books');
    }

    function togglePageType() {
      const type = document.getElementById('page-type').value;
      document.getElementById('image-fields').style.display = type === 'IMAGE' ? 'block' : 'none';
      document.getElementById('title-fields').style.display = type === 'TITLE' ? 'block' : 'none';
    }

    async function uploadPageImage(input) {
      if (!input.files || !input.files[0]) return;
      const status = document.getElementById('upload-status');
      status.textContent = 'Uploading...';
      const fd = new FormData();
      fd.append('image', input.files[0]);
      try {
        const res = await fetch('https://api.imgbb.com/1/upload?key=' + IMGBB_KEY, { method: 'POST', body: fd });
        const data = await res.json();
        if (data.success) {
          document.getElementById('page-img-url').value = data.data.url;
          status.textContent = 'Uploaded!';
        } else {
          status.textContent = 'Upload failed';
        }
      } catch {
        status.textContent = 'Upload error';
      }
    }

    async function addPage() {
      const bookId = document.getElementById('page-book-select').value;
      const book = books.find(b => String(b.id) === String(bookId));
      if (!book) return alert('Select a book first.');

      const type = document.getElementById('page-type').value;
      const title = document.getElementById('page-title').value.trim();
      const newPage = { type, title };

      if (type === 'IMAGE') {
        const url = document.getElementById('page-img-url').value.trim();
        if (!url) return alert('Enter or upload an image first.');
        newPage.srcs = [url];
      } else {
        newPage.subtitle = document.getElementById('page-subtitle').value.trim();
      }

      book.pages = book.pages || [];
      book.pages.push(newPage);
      saveLocalBooks(books);
      await supabaseSaveBooks(books);
      document.getElementById('page-title').value = '';
      document.getElementById('page-img-url').value = '';
      document.getElementById('page-subtitle').value = '';
      renderBook();
      renderAdminBooks();
    }

    function createBook() {
      const name = document.getElementById('new-book-name').value.trim();
      if (!name) return;
      books.push({ id: 'book-' + Date.now(), name, published: true, pages: [] });
      document.getElementById('new-book-name').value = '';
      saveLocalBooks(books);
      supabaseSaveBooks(books);
      renderBookTabs();
      populateBookSelect();
      renderAdminBooks();
    }

    function toggleBookPublished(id) {
      const b = books.find(x => String(x.id) === String(id));
      if (!b) return;
      b.published = !b.published;
      saveLocalBooks(books);
      supabaseSaveBooks(books);
      renderBookTabs();
      renderBook();
      renderAdminBooks();
    }

    function deleteBookById(id) {
      if (!confirm('Delete this book?')) return;
      books = books.filter(x => String(x.id) !== String(id));
      saveLocalBooks(books);
      supabaseSaveBooks(books);
      renderBookTabs();
      renderBook();
      populateBookSelect();
      renderAdminBooks();
    }

    function renderAdminBooks() {
      const box = document.getElementById('admin-book-list');
      if (!box) return;
      if (books.length === 0) {
        box.innerHTML = '<p class="muted">No books yet.</p>';
        return;
      }
      box.innerHTML = books.map(b =>
        '<div class="row">' +
          '<div><strong>' + b.name + '</strong> ' +
            '<span class="role-pill">' + (b.published !== false ? 'Published' : 'Draft') + '</span>' +
            '<div class="muted" style="font-size:0.85rem;">' + ((b.pages || []).length) + ' pages</div>' +
          '</div>' +
          '<div style="display:flex; gap:0.5rem;">' +
            '<button class="btn" style="padding:0.4rem 0.8rem; font-size:0.85rem;" onclick="toggleBookPublished(\\'' + b.id + '\\')">' +
              (b.published !== false ? 'Unpublish' : 'Publish') +
            '</button>' +
            '<button class="btn-danger" onclick="deleteBookById(\\'' + b.id + '\\')">Delete</button>' +
          '</div>' +
        '</div>'
      ).join('');
    }

    document.addEventListener('keydown', function(e) {
      if (e.key === 'ArrowRight') nextPage();
      if (e.key === 'ArrowLeft') prevPage();
    });

    init();
  </script>
  ${NAV_AUTH_SCRIPT}
</body>
</html>`;
}

function dashboardHtml(user, roleIds, guildId, authorized, matchedRole) {
  const username = user?.username || "Member";
  const safeUsername = username.replace(/[<>&"]/g, "");

  const avatarHtml = user?.avatar
    ? `<img class="avatar" src="https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128" alt="Avatar">`
    : `<img class="avatar" src="https://cdn.discordapp.com/embed/avatars/0.png" alt="Avatar">`;

  const roleListHtml =
    roleIds.length > 0
      ? roleIds.map((id) => {
          const isAllowed = ALLOWED_ROLES.includes(id);
          return `
            <div class="row">
              <div>
                <strong>${isAllowed ? "Authorized Role" : "Server Role"}</strong>
                <span class="role-pill">${isAllowed ? "Admin Access" : "Member"}</span>
              </div>
              <span class="role-id">${id}</span>
            </div>`;
        }).join("")
      : `<p class="muted">No roles found in this server.</p>`;

  const accessBanner = authorized
    ? `<div class="stat-box" style="margin-bottom:1.5rem; text-align:left; background:#eef6fb; border-color:#7bb2d6;">
         <strong>Admin Access Granted</strong>
         <div class="muted">Matched allowed role ID: <span class="role-id">${matchedRole}</span></div>
       </div>`
    : `<div class="stat-box" style="margin-bottom:1.5rem; text-align:left; background:#fef2f2; border-color:#fecaca; color:#991b1b;">
         <strong>Viewer Access Only</strong>
         <div>Your Discord roles do not include one of the 3 allowed Admin role IDs.</div>
         <div class="muted" style="margin-top:0.35rem;">Allowed IDs: ${ALLOWED_ROLES.join(", ")}</div>
       </div>`;

  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Staff Dashboard - No.2 Media Team</title>
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  ${baseStyles()}
</head>
<body>
  ${headerHtml("dashboard")}
  <main class="wrap" style="padding-bottom: 4rem;">
    <div class="user-header">
      ${avatarHtml}
      <div>
        <h1 style="margin:0; font-size:1.8rem;">Welcome, ${safeUsername}</h1>
        <p class="muted" style="margin:0;">No.2 Media Discord Server (${guildId})</p>
      </div>
    </div>

    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-number">${roleIds.length}</div>
        <div class="stat-label">Server Roles</div>
      </div>
      <div class="stat-box">
        <div class="stat-number" style="font-size:1.25rem; padding-top:0.5rem;">${authorized ? "Admin" : "Viewer"}</div>
        <div class="stat-label">Dashboard Access</div>
      </div>
      <div class="stat-box">
        <div class="stat-number" style="font-size:1.1rem; padding-top:0.75rem;">${guildId}</div>
        <div class="stat-label">Server ID</div>
      </div>
    </div>

    ${accessBanner}

    <div class="contact-card" style="margin-bottom:1.5rem;">
      <h3 style="margin-top:0; margin-bottom:1rem;">Your Discord Roles</h3>
      ${roleListHtml}
    </div>

    ${
      authorized
        ? `<div class="contact-card">
             <h3 style="margin-top:0;">Quick Actions</h3>
             <p class="muted" style="margin-top:0;">You have permission to edit the Media Book.</p>
             <a href="/media-book" class="btn btn-p">Open Media Book Editor</a>
           </div>`
        : `<div class="contact-card">
             <p class="muted" style="margin:0;">Need access? Ask a team owner to give you one of the 3 admin role IDs.</p>
           </div>`
    }
  </main>
  ${NAV_AUTH_SCRIPT}
</body>
</html>`;
}

export default {
  async fetch(request, env, ctx) {
    const CLIENT_ID = env.DISCORD_CLIENT_ID;
    const CLIENT_SECRET = env.DISCORD_CLIENT_SECRET;
    const REDIRECT_URI = env.DISCORD_REDIRECT_URI;
    const GUILD_ID = env.GUILD_ID || "1429761088601194518";

    const url = new URL(request.url);

    // --- API: Current logged in user + role check ---
    if (url.pathname === "/api/me") {
      const cookieHeader = request.headers.get("Cookie") || "";
      const tokenCookie = cookieHeader
        .split(";")
        .map((c) => c.trim())
        .find((c) => c.startsWith("access_token="));

      if (!tokenCookie) {
        return new Response(JSON.stringify({ authenticated: false, authorized: false }), {
          headers: { "Content-Type": "application/json" },
        });
      }

      const accessToken = tokenCookie.split("=")[1];
      const result = await fetchMemberRoleIds(accessToken, GUILD_ID);

      if (result.error) {
        return new Response(
          JSON.stringify({
            authenticated: true,
            authorized: false,
            error: result.error,
          }),
          { headers: { "Content-Type": "application/json" } }
        );
      }

      const roles = result.roleIds || [];
      const matchedRole = roles.find((r) => ALLOWED_ROLES.includes(r)) || null;

      return new Response(
        JSON.stringify({
          authenticated: true,
          authorized: !!matchedRole,
          matchedRole,
          roles,
          user: result.user,
        }),
        { headers: { "Content-Type": "application/json" } }
      );
    }

    // --- Login redirect ---
    if (url.pathname === "/api/auth/login" || url.pathname === "/login") {
      const state = generateState();
      const authUrl = new URL("https://discord.com/api/oauth2/authorize");
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "identify guilds.members.read");
      authUrl.searchParams.set("state", state);
      return Response.redirect(authUrl.toString(), 302);
    }

    // --- OAuth callback ---
    if (url.pathname === "/api/auth/callback") {
      const code = url.searchParams.get("code");
      if (!code) return new Response("Missing authorization code.", { status: 400 });

      const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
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

      if (!tokenResponse.ok) {
        return new Response("Failed to get access token.", { status: 500 });
      }

      const tokenData = await tokenResponse.json();
      const response = new Response(null, {
        status: 302,
        headers: { Location: "/dashboard" },
      });
      response.headers.set(
        "Set-Cookie",
        `access_token=${tokenData.access_token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
      );
      return response;
    }

    // --- Logout ---
    if (url.pathname === "/logout") {
      const response = new Response(null, {
        status: 302,
        headers: { Location: "/" },
      });
      response.headers.set(
        "Set-Cookie",
        "access_token=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"
      );
      return response;
    }

    // --- Public Home ---
    if (url.pathname === "/") {
      return new Response(homeHtml(), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    // --- Media Book page ---
    if (url.pathname === "/media-book" || url.pathname === "/book") {
      return new Response(mediaBookHtml(), {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    // --- Staff Dashboard ---
    if (url.pathname === "/dashboard") {
      const cookieHeader = request.headers.get("Cookie") || "";
      const tokenCookie = cookieHeader
        .split(";")
        .map((c) => c.trim())
        .find((c) => c.startsWith("access_token="));

      if (!tokenCookie) {
        return Response.redirect("/api/auth/login", 302);
      }

      const accessToken = tokenCookie.split("=")[1];
      const result = await fetchMemberRoleIds(accessToken, GUILD_ID);

      if (result.error) {
        return new Response(
          `<!doctype html>
          <html lang="en-GB">
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <title>Access Denied - No.2 Media Team</title>
            <link rel="icon" href="${LOGO_URL}" type="image/png">
            ${baseStyles()}
          </head>
          <body>
            ${headerHtml("dashboard")}
            <main class="wrap">
              <div class="admin-login">
                <h2>Access Denied</h2>
                <p class="muted">${result.error}</p>
                <a href="/" class="btn btn-p" style="width:100%; display:block;">Back to Home</a>
              </div>
            </main>
          </body>
          </html>`,
          { headers: { "Content-Type": "text/html; charset=utf-8" }, status: 403 }
        );
      }

      const roles = result.roleIds || [];
      const matchedRole = roles.find((r) => ALLOWED_ROLES.includes(r)) || null;
      const authorized = !!matchedRole;

      return new Response(
        dashboardHtml(result.user, roles, GUILD_ID, authorized, matchedRole),
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    return new Response("Not found", { status: 404 });
  },
};
