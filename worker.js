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

const LOGO_URL = "https://i.ibb.co/GfMrmWGY/Media-Team-Logo.png";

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
    }
    .brand img {
      height: 46px;
      display: block;
    }
    nav {
      display: flex;
      gap: 1.25rem;
      align-items: center;
    }
    nav a {
      color: var(--text);
      text-decoration: none;
      font-weight: 600;
      font-size: 0.95rem;
    }
    nav a:hover { color: var(--brand-dark); }
    .btn {
      display: inline-block;
      padding: 0.75rem 1.4rem;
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
      color: #ffffff;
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
    .admin-login h2 {
      margin-top: 0;
      margin-bottom: 0.5rem;
      font-size: 1.6rem;
    }
    .admin-login p.muted { margin-bottom: 1.75rem; }
    .contact-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.75rem;
      text-align: left;
    }
    .admin-tabs {
      display: flex;
      gap: 1rem;
      margin-bottom: 2rem;
      border-bottom: 1px solid var(--border);
      padding-bottom: 1rem;
      overflow-x: auto;
    }
    .admin-tab {
      background: none;
      border: none;
      font-size: 1.05rem;
      font-weight: 600;
      color: var(--muted);
      cursor: pointer;
      padding: 0.5rem 1rem;
      white-space: nowrap;
    }
    .admin-tab.active {
      color: var(--brand-dark);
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
    .role-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      padding: 0.9rem 0;
      border-bottom: 1px solid var(--border);
    }
    .role-row:last-child { border-bottom: none; }
    .role-pill {
      display: inline-block;
      background: var(--brand-soft);
      border: 1px solid var(--brand);
      color: var(--text);
      font-size: 0.75rem;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 12px;
      margin-left: 0.5rem;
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
      margin-right: 0.75rem;
    }
    .user-header {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 1.5rem;
    }
    @media (max-width: 640px) {
      .header-inner { flex-direction: column; align-items: flex-start; }
      .role-row { flex-direction: column; align-items: flex-start; }
    }
  </style>`;
}

export default {
  async fetch(request, env, ctx) {
    const CLIENT_ID = env.DISCORD_CLIENT_ID;
    const CLIENT_SECRET = env.DISCORD_CLIENT_SECRET;
    const REDIRECT_URI = env.DISCORD_REDIRECT_URI;
    const GUILD_ID = env.GUILD_ID;

    // Optional manual role map if you ever want to add ROLE_NAMES in Cloudflare
    let roleMap = {};
    if (env.ROLE_NAMES) {
      try {
        roleMap = JSON.parse(env.ROLE_NAMES);
      } catch {
        roleMap = {};
      }
    }

    const url = new URL(request.url);

    // --- Home / Login Page ---
    if (url.pathname === "/") {
      const state = generateState();
      const authUrl = new URL("https://discord.com/api/oauth2/authorize");
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "identify guilds.members.read");
      authUrl.searchParams.set("state", state);

      return new Response(
        `<!doctype html>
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
          <header class="site-header">
            <div class="wrap header-inner">
              <a class="brand" href="/"><img src="${LOGO_URL}" alt="No.2 Media Team Logo"></a>
              <nav><a href="/">Home</a></nav>
            </div>
          </header>

          <main class="wrap">
            <div class="admin-login">
              <img src="${LOGO_URL}" alt="No.2 Media Team" style="height:72px; margin-bottom:1rem;">
              <h2>No.2 Media Team Portal</h2>
              <p class="muted">Log in with Discord to verify your membership and view your roles in the server.</p>
              <a href="${authUrl.toString()}" class="btn btn-p" style="width:100%; display:block;">
                Login with Discord
              </a>
            </div>
          </main>
        </body>
        </html>`,
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    // --- OAuth Callback ---
    if (url.pathname === "/api/auth/callback") {
      const code = url.searchParams.get("code");
      if (!code) {
        return new Response("Missing authorization code.", { status: 400 });
      }

      const tokenResponse = await fetch("https://discord.com/api/oauth2/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          grant_type: "authorization_code",
          code: code,
          redirect_uri: REDIRECT_URI,
        }),
      });

      if (!tokenResponse.ok) {
        return new Response("Failed to get access token.", { status: 500 });
      }

      const tokenData = await tokenResponse.json();
      const accessToken = tokenData.access_token;

      const response = new Response(null, {
        status: 302,
        headers: { Location: "/dashboard" },
      });
      response.headers.set(
        "Set-Cookie",
        `access_token=${accessToken}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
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

    // --- Dashboard ---
    if (url.pathname === "/dashboard") {
      const cookieHeader = request.headers.get("Cookie") || "";
      const tokenCookie = cookieHeader
        .split(";")
        .find((c) => c.trim().startsWith("access_token="));

      if (!tokenCookie) {
        return Response.redirect("/", 302);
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
            <header class="site-header">
              <div class="wrap header-inner">
                <a class="brand" href="/"><img src="${LOGO_URL}" alt="Logo"></a>
                <nav><a href="/">Home</a><a href="/logout">Log Out</a></nav>
              </div>
            </header>
            <main class="wrap">
              <div class="admin-login">
                <h2>Access Denied</h2>
                <p class="muted">${result.error}</p>
                <a href="/" class="btn btn-p" style="width:100%; display:block;">Go Back</a>
              </div>
            </main>
          </body>
          </html>`,
          { headers: { "Content-Type": "text/html; charset=utf-8" }, status: 403 }
        );
      }

      const user = result.user || {};
      const roles = result.roleIds || [];

      const avatarHtml = user.avatar
        ? `<img class="avatar" src="https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=128" alt="Avatar">`
        : `<img class="avatar" src="https://cdn.discordapp.com/embed/avatars/0.png" alt="Avatar">`;

      const roleListHtml =
        roles.length > 0
          ? roles
              .map((id, index) => {
                const mappedName = roleMap[id];
                const label = mappedName
                  ? `<strong>${mappedName}</strong>`
                  : `<strong>Role ${index + 1}</strong>`;
                return `
                  <div class="role-row">
                    <div>
                      ${label}
                      <span class="role-pill">Verified</span><br>
                      <span class="role-id">ID: ${id}</span>
                    </div>
                    <span class="role-id">${id}</span>
                  </div>`;
              })
              .join("")
          : `<p class="muted">You have no roles assigned in this server.</p>`;

      return new Response(
        `<!doctype html>
        <html lang="en-GB">
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1">
          <title>Dashboard - No.2 Media Team</title>
          <meta name="robots" content="noindex, nofollow">
          <link rel="icon" href="${LOGO_URL}" type="image/png">
          ${baseStyles()}
        </head>
        <body>
          <header class="site-header">
            <div class="wrap header-inner">
              <a class="brand" href="/"><img src="${LOGO_URL}" alt="No.2 Media Team Logo"></a>
              <nav>
                <a href="/">Home</a>
                <a href="/logout">Log Out</a>
              </nav>
            </div>
          </header>

          <main class="wrap" style="padding-bottom: 4rem;">
            <div class="user-header">
              ${avatarHtml}
              <div>
                <h1 style="margin:0; font-size:1.8rem;">Welcome, ${user.username || "Member"}!</h1>
                <p class="muted" style="margin:0;">Verified member of the No.2 Media Discord server</p>
              </div>
            </div>

            <div class="stats-grid">
              <div class="stat-box">
                <div class="stat-number">${roles.length}</div>
                <div class="stat-label">Server Roles</div>
              </div>
              <div class="stat-box">
                <div class="stat-number" style="font-size:1.25rem; padding-top:0.5rem;">Active</div>
                <div class="stat-label">Membership Status</div>
              </div>
              <div class="stat-box">
                <div class="stat-number" style="font-size:1.1rem; padding-top:0.75rem;">${GUILD_ID}</div>
                <div class="stat-label">No.2 Media Server ID</div>
              </div>
            </div>

            <div class="contact-card">
              <h3 style="margin-top:0; margin-bottom:1rem; font-size:1.25rem;">Your Discord Roles</h3>
              ${roleListHtml}
            </div>
          </main>
        </body>
        </html>`,
        { headers: { "Content-Type": "text/html; charset=utf-8" } }
      );
    }

    return new Response("Not found", { status: 404 });
  },
};
