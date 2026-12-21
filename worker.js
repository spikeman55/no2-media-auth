// ============================================================
// NO.2 GROUP MEDIA TEAM — CLOUDFLARE WORKER
// Public Site + Handbook + Media Book + Submissions + Hidden Officer Studio
// Live Discord role checks (no bot) + Supabase
// ============================================================

const LOGO_URL = "https://i.ibb.co/GfMrmWGY/Media-Team-Logo.png";

const DEFAULT_GUILD_ID = "1429761088601194518";
const DISCORD_INVITE = "https://discord.gg/Q9BptUSkMv";
const DISCORD_CHANNEL_BASE = "https://discord.com/channels/1429761088601194518/";

const CHANNELS = {
  joinTeam: "1566899696125874286",
  transfer: "1569281003178958878",
  orbat: "1569026363279675432",
  loa: "1539917004595793980",
  editorQuota: "1569004144352825534",
  photographer1: "1539558114167226420",
  photographer2: "1539611452271493180",
  photographer3: "1539613594247897098",
  officerEvent: "1516201908430311734",
  approvals1: "1569030565775282257",
  approvals2: "1569030527359516705",
  approvals3: "1569030591603806381",
};

// Quota deadline: <t:1794432600:t>
const QUOTA_DEADLINE_UNIX = 1794432600;

// ---- Discord Role IDs ----
const ROLE_IDS = {
  MEDIA_SUPERVISOR: "1547662200104292402",
  MEDIA_DIRECTOR: "1547662200104292402",
  ASST_MEDIA_DIRECTOR: "1462449464374460650",
  MEDIA_OFFICER: "1512548265617391666",
  DEPUTY_MEDIA_OFFICER: "1539548965064802366",
  DIRECTORSHIP: "1429762866302681098",

  SENIOR_PERSONNEL: "",
  EDITOR: "",
  PHOTOGRAPHER: "",
};

const OFFICER_ROLE_IDS = [
  ROLE_IDS.MEDIA_SUPERVISOR,
  ROLE_IDS.MEDIA_DIRECTOR,
  ROLE_IDS.ASST_MEDIA_DIRECTOR,
  ROLE_IDS.MEDIA_OFFICER,
  ROLE_IDS.DEPUTY_MEDIA_OFFICER,
  ROLE_IDS.DIRECTORSHIP,
].filter(Boolean);

const TEAM_MEMBER_ROLE_IDS = [
  ROLE_IDS.SENIOR_PERSONNEL,
  ROLE_IDS.EDITOR,
  ROLE_IDS.PHOTOGRAPHER,
].filter(Boolean);

const WINGS = ["ELW", "JHC", "AMW"];

const CHAIN_OF_COMMAND = [
  { title: "Air Officer Commanding", name: "callum_lewis1" },
  { title: "Group Officer Commanding", name: "Notadxxm" },
  { title: "Deputy Officer Commanding", name: "bbawesome" },
  { title: "Group Warrant Officer", name: "VACANT" },
  { title: "Media Supervisor", name: "<@1039263129298808902>" },
  { title: "Media Director", name: "<@860103242410229790>" },
  { title: "Assistant Media Director", name: "<@1283088273908043858>" },
  { title: "Media Officer", name: "Your wing's Media Officer" },
  { title: "Deputy Media Officer", name: "Always go to this guy first" },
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
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...headers,
    },
  });
}

function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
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
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cf: { cacheTtl: 0, cacheEverything: false },
    }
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

function roleLabel(roleId) {
  for (const [k, v] of Object.entries(ROLE_IDS)) {
    if (v && v === roleId) return k.replace(/_/g, " ");
  }
  return "Team Role";
}

async function getAuthState(request, env) {
  const token = getCookie(request, "no2_session");
  if (!token) return { authenticated: false, isOfficer: false, isTeam: false };

  const guildId = env.GUILD_ID || DEFAULT_GUILD_ID;
  const result = await discordMemberFromToken(token, guildId);

  if (result.error) {
    return {
      authenticated: true,
      inServer: false,
      isOfficer: false,
      isTeam: false,
      error: result.error,
      checkedAt: new Date().toISOString(),
    };
  }

  const roles = result.member.roles || [];
  const matchedOfficerRoles = roles.filter((r) => OFFICER_ROLE_IDS.includes(r));
  const matchedTeamRoles = roles.filter((r) => TEAM_MEMBER_ROLE_IDS.includes(r));
  const isOfficer = matchedOfficerRoles.length > 0;
  const isTeam = isOfficer || matchedTeamRoles.length > 0;

  const primaryOfficer =
    matchedOfficerRoles.find((r) => r === ROLE_IDS.MEDIA_SUPERVISOR || r === ROLE_IDS.MEDIA_DIRECTOR) ||
    matchedOfficerRoles.find((r) => r === ROLE_IDS.DIRECTORSHIP) ||
    matchedOfficerRoles.find((r) => r === ROLE_IDS.ASST_MEDIA_DIRECTOR) ||
    matchedOfficerRoles.find((r) => r === ROLE_IDS.MEDIA_OFFICER) ||
    matchedOfficerRoles.find((r) => r === ROLE_IDS.DEPUTY_MEDIA_OFFICER) ||
    matchedOfficerRoles[0] ||
    null;

  const u = result.member.user || {};

  return {
    authenticated: true,
    inServer: true,
    isOfficer,
    isTeam,
    matchedOfficerRoles,
    matchedTeamRoles,
    primaryOfficerRole: primaryOfficer,
    primaryOfficerLabel: primaryOfficer ? roleLabel(primaryOfficer) : null,
    roles,
    user: {
      id: u.id,
      username: u.username || "Member",
      globalName: u.global_name || u.username || "Member",
      avatar: u.avatar || null,
    },
    checkedAt: new Date().toISOString(),
  };
}

async function requireOfficer(request, env) {
  const auth = await getAuthState(request, env);
  if (!auth.authenticated || !auth.isOfficer) return { ok: false, auth };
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
  if (!res.ok) return { ok: false, status: res.status, data };
  return { ok: true, status: res.status, data };
}

// ---------- Styles ----------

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
      --ok: #166534;
      --ok-soft: #dcfce7;
      --warn: #92400e;
      --warn-soft: #fef3c7;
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

    .site-header {
      position: sticky; top: 0; z-index: 50;
      background: rgba(255,255,255,0.94);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid var(--border);
    }
    .header-inner {
      display: flex; align-items: center; justify-content: space-between;
      gap: 1rem; padding: 0.85rem 0; flex-wrap: wrap;
    }
    .brand { display: flex; align-items: center; gap: 0.75rem; text-decoration: none; }
    .brand img { height: 42px; width: auto; display: block; }
    .brand-text { display: flex; flex-direction: column; line-height: 1.15; }
    .brand-title { font-weight: 800; font-size: 1rem; letter-spacing: 0.04em; text-transform: uppercase; }
    .brand-sub { font-size: 0.7rem; font-weight: 700; color: var(--brand-dark); letter-spacing: 0.12em; text-transform: uppercase; }
    .nav { display: flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
    .nav a {
      text-decoration: none; font-weight: 600; font-size: 0.92rem;
      padding: 0.45rem 0.8rem; border-radius: 8px; color: var(--muted);
      transition: 0.15s ease;
    }
    .nav a:hover { color: var(--text); background: var(--brand-soft); }
    .nav a.active { color: var(--brand-deep); background: var(--brand-soft); font-weight: 700; }

    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem;
      padding: 0.7rem 1.3rem; border-radius: 9px;
      border: 1px solid var(--border); background: var(--surface); color: var(--text);
      font-weight: 700; font-size: 0.9rem; text-decoration: none; cursor: pointer;
      transition: 0.15s ease;
    }
    .btn:hover { background: #f1f6fb; }
    .btn-primary { background: var(--brand); border-color: var(--brand); color: #0c2233; }
    .btn-primary:hover { background: var(--brand-dark); border-color: var(--brand-dark); color: #fff; }
    .btn-ok { background: var(--ok-soft); border-color: #bbf7d0; color: var(--ok); }
    .btn-danger { background: var(--danger-soft); border-color: #fecdca; color: var(--danger); }
    .btn-sm { padding: 0.4rem 0.75rem; font-size: 0.78rem; }
    .btn:disabled { opacity: 0.4; cursor: not-allowed; }

    .hero {
      background: linear-gradient(160deg, #ffffff 0%, var(--brand-soft) 100%);
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 3rem 2rem;
      text-align: center;
      box-shadow: var(--shadow);
      margin: 2rem 0;
    }
    .hero img { height: 82px; margin-bottom: 1rem; }
    .hero h1 {
      font-family: Georgia, 'Times New Roman', serif;
      font-size: clamp(2rem, 4vw, 2.9rem);
      margin: 0 0 0.65rem;
    }
    .hero p { max-width: 680px; margin: 0 auto 1.5rem; color: var(--muted); font-size: 1.02rem; }
    .hero-actions { display: flex; justify-content: center; gap: 0.8rem; flex-wrap: wrap; }

    .section-title { margin: 2rem 0 1rem; font-size: 1.3rem; }
    .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.2rem; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.2rem; }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-radius: 14px; padding: 1.5rem; box-shadow: var(--shadow);
    }
    .card h3 { margin: 0 0 0.45rem; font-size: 1.05rem; }
    .card p, .card li { color: var(--muted); font-size: 0.92rem; }
    .wing-badge {
      display: inline-block; padding: 0.2rem 0.65rem; border-radius: 999px;
      font-size: 0.74rem; font-weight: 800; letter-spacing: 0.05em;
      background: var(--brand-soft); color: var(--brand-deep); border: 1px solid var(--border);
    }
    .badge { display: inline-block; padding: 0.18rem 0.55rem; border-radius: 999px; font-size: 0.72rem; font-weight: 800; text-transform: uppercase; }
    .badge-live { background: var(--ok-soft); color: var(--ok); }
    .badge-draft { background: #f1f5f9; color: #475569; }
    .badge-warn { background: var(--warn-soft); color: var(--warn); }
    .badge-danger { background: var(--danger-soft); color: var(--danger); }

    .site-footer {
      margin-top: auto; border-top: 1px solid var(--border);
      background: var(--surface); padding: 1.35rem 0;
      color: var(--muted); font-size: 0.85rem;
    }
    .footer-inner { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }

    label { display: block; font-size: 0.82rem; font-weight: 700; margin-bottom: 0.35rem; }
    input[type="text"], input[type="url"], input[type="number"], input[type="date"], select, textarea {
      width: 100%; padding: 0.68rem 0.85rem;
      border: 1px solid var(--border); border-radius: 8px;
      font-family: inherit; font-size: 0.92rem; background: #fff; color: var(--text);
    }
    .field { margin-bottom: 1rem; }
    .checkbox-row { display: flex; align-items: flex-start; gap: 0.55rem; margin-bottom: 0.55rem; font-size: 0.9rem; }
    .checkbox-row input { margin-top: 0.2rem; }
    .toast {
      position: fixed; top: 1rem; right: 1rem; z-index: 3000;
      padding: 0.75rem 1.1rem; border-radius: 10px; font-weight: 700;
      font-size: 0.88rem; box-shadow: 0 10px 25px rgba(0,0,0,0.15);
      display: none; max-width: 360px;
    }
    .toast.show { display: block; }
    .toast.ok { background: var(--ok); color: #fff; }
    .toast.err { background: var(--danger); color: #fff; }
    .info-box {
      background: var(--brand-soft); border: 1px solid var(--border);
      border-left: 4px solid var(--brand); border-radius: 10px;
      padding: 1rem 1.15rem; font-size: 0.92rem;
    }
    .warn-box {
      background: var(--warn-soft); border: 1px solid #fde68a;
      border-left: 4px solid #d97706; border-radius: 10px;
      padding: 1rem 1.15rem; font-size: 0.92rem;
    }
    .danger-box {
      background: var(--danger-soft); border: 1px solid #fecdca;
      border-left: 4px solid var(--danger); border-radius: 10px;
      padding: 1rem 1.15rem; font-size: 0.92rem;
    }
    table.simple {
      width: 100%; border-collapse: collapse; font-size: 0.9rem;
    }
    table.simple th, table.simple td {
      border-bottom: 1px solid var(--border); padding: 0.65rem 0.5rem; text-align: left;
      vertical-align: top;
    }
    table.simple th { color: var(--brand-deep); font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em; }
  </style>`;
}

function publicHeader(active) {
  return `
  <header class="site-header">
    <div class="wrap header-inner">
      <a class="brand" href="/">
        <img src="${LOGO_URL}" alt="No.2 Media Logo">
        <div class="brand-text">
          <span class="brand-title">No.2 Group Media</span>
          <span class="brand-sub">Media Team Portal</span>
        </div>
      </a>
      <nav class="nav">
        <a href="/" class="${active === "home" ? "active" : ""}">Home</a>
        <a href="/handbook" class="${active === "handbook" ? "active" : ""}">Handbook</a>
        <a href="/media-book" class="${active === "book" ? "active" : ""}">Media Book</a>
        <a href="/submit" class="${active === "submit" ? "active" : ""}">Submit Work</a>
      </nav>
    </div>
  </header>`;
}

function publicFooter() {
  return `
  <footer class="site-footer">
    <div class="wrap footer-inner">
      <span>&copy; ${new Date().getFullYear()} No.2 Group Media Team</span>
      <span>Official Media Team Archive, Handbook &amp; Submissions</span>
    </div>
  </footer>
  <script>
    document.addEventListener('keydown', function(e) {
      if (e.shiftKey && (e.key === 'A' || e.key === 'a')) {
        if (!/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) {
          window.location.href = '/admin';
        }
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
  <title>No.2 Group Media Team</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  ${publicHeader("home")}
  <main class="wrap" style="padding-bottom: 3rem;">
    <section class="hero">
      <img src="${LOGO_URL}" alt="No.2 Media Team Logo">
      <h1>No.2 Group Media Team</h1>
      <p>Photographers and Editors supporting ELW, JHC and AMW. Our purpose is to raise awareness of the No.2 Group Division, advertise its squadrons, and encourage individuals to join the group and their respective squadron.</p>
      <div class="hero-actions">
        <a href="/handbook" class="btn btn-primary">Read the Handbook</a>
        <a href="/media-book" class="btn">Open Media Book</a>
        <a href="/submit" class="btn">Submit Work</a>
        <a href="${DISCORD_INVITE}" target="_blank" rel="noopener" class="btn">Join Discord</a>
      </div>
    </section>

    <h2 class="section-title">Our Wings</h2>
    <div class="grid-3">
      <div class="card">
        <span class="wing-badge">ELW</span>
        <h3 style="margin-top:0.7rem;">East Lowlands Wing</h3>
        <p>Photographers and editors supporting ELW propaganda, events and activity.</p>
      </div>
      <div class="card">
        <span class="wing-badge">JHC</span>
        <h3 style="margin-top:0.7rem;">Junior High Command</h3>
        <p>Media coverage, icons and edits for JHC operations and growth.</p>
      </div>
      <div class="card">
        <span class="wing-badge">AMW</span>
        <h3 style="margin-top:0.7rem;">Air Mobility Wing</h3>
        <p>Photography and edited media supporting AMW events and propaganda.</p>
      </div>
    </div>

    <h2 class="section-title">At a Glance</h2>
    <div class="grid-2">
      <div class="card">
        <h3>Weekly Quotas</h3>
        <p><strong>Editors:</strong> 1 accepted edited photo per week.<br><strong>Photographers:</strong> 5 submitted photos per week.<br><strong>Officers:</strong> 1 media-related event per week.</p>
        <p style="margin-top:0.5rem;">Quota ends every Sunday GMT/BST.</p>
      </div>
      <div class="card">
        <h3>Robux Rewards</h3>
        <p>Editors get <strong>5–10 Robux per edited photo</strong>. If the photo was taken by a current Media Team Photographer, they also get <strong>5–10 Robux</strong>. More photos = higher chance.</p>
      </div>
      <div class="card">
        <h3>Dual Role / Dual Wing</h3>
        <p>You can be an Editor and Photographer at the same time (higher quota needed), and you can belong to two wings if you are in both in No.2.</p>
      </div>
      <div class="card">
        <h3>Join the Team</h3>
        <p>Head to <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.joinTeam}" target="_blank" rel="noopener" style="color:var(--brand-dark); font-weight:700;">#join-the-team</a> to apply for JHC, AMW or ELW media team. Directorship reviews applications.</p>
      </div>
    </div>
  </main>
  ${publicFooter()}
</body>
</html>`;
}

function handbookPage() {
  const cocRows = CHAIN_OF_COMMAND.map((r) =>
    `<tr><td><strong>${esc(r.title)}</strong></td><td>${r.name}</td></tr>`
  ).join("");

  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Handbook — No.2 Group Media Team</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  ${publicHeader("handbook")}
  <main class="wrap" style="padding-bottom: 3rem;">
    <div style="margin:1.75rem 0 1.25rem;">
      <h1 style="margin:0; font-size:1.85rem;">Media Team Handbook</h1>
      <p style="margin:0.25rem 0 0; color:var(--muted); font-size:0.95rem;">Rules, quotas, requirements, LOA, transfers, strikes and Chain of Command.</p>
    </div>

    <div class="info-box" style="margin-bottom:1.25rem;">
      <strong>Quota deadline:</strong> <span id="quotaDeadline"></span> &bull; <span id="quotaCountdown"></span>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2 style="margin:0 0 0.6rem; font-size:1.15rem;">Purpose &amp; Core Rules</h2>
        <p>The No.2 Media Group raises awareness of the No.2 Group Division and advertises the squadrons within it to attract individuals and encourage them to join the group and their respective Squadron.</p>
        <ul style="margin:0.75rem 0 0; padding-left:1.2rem;">
          <li>Follow rules</li>
          <li>Use common sense</li>
          <li>Remain professional</li>
          <li>Follow the quota submission requirements</li>
          <li>Do your quota</li>
        </ul>
      </div>

      <div class="card">
        <h2 style="margin:0 0 0.6rem; font-size:1.15rem;">Where to Send Media / Propaganda</h2>
        <p>Main propaganda is posted in the <strong>#propaganda</strong> channel in the main RAF server. Other media such as videos can be sent to No.2 Group Command for the No.2 TikTok channel, depending on the media produced.</p>
        <p style="margin-top:0.5rem;">Wing photo channels: <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.photographer1}" target="_blank" rel="noopener">Channel 1</a>, <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.photographer2}" target="_blank" rel="noopener">Channel 2</a>, <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.photographer3}" target="_blank" rel="noopener">Channel 3</a> (two will show No Access if they belong to other wings).</p>
        <p style="margin-top:0.5rem;">Editor quota channel: <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.editorQuota}" target="_blank" rel="noopener">Editor Quota Submissions</a>.</p>
      </div>
    </div>

    <div class="card" style="margin-top:1.25rem;">
      <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">Chain of Command</h2>
      <p style="margin:0 0 0.75rem; color:var(--muted); font-size:0.92rem;">Follow the Chain of Command so higher-ups can focus on more important duties. Start at the Deputy Media Officer role:</p>
      <table class="simple">
        <thead><tr><th>Role</th><th>Person</th></tr></thead>
        <tbody>${cocRows}</tbody>
      </table>
    </div>

    <div class="grid-2" style="margin-top:1.25rem;">
      <div class="card">
        <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">Quotas</h2>
        <table class="simple">
          <thead><tr><th>Role</th><th>Weekly Quota</th></tr></thead>
          <tbody>
            <tr><td><strong>Editor</strong></td><td>1 submitted and ACCEPTED edited photo per week in <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.editorQuota}" target="_blank" rel="noopener">this channel</a>.</td></tr>
            <tr><td><strong>Photographer</strong></td><td>5 submitted photos per week in your wing's submission channel.</td></tr>
            <tr><td><strong>Officers</strong></td><td>1 media-related event per week submitted to <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.officerEvent}" target="_blank" rel="noopener">this channel</a>.</td></tr>
          </tbody>
        </table>
        <p style="margin:0.75rem 0 0; font-size:0.9rem;">Quota ends every Sunday GMT/BST.</p>
      </div>

      <div class="card">
        <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">Robux Rewards</h2>
        <p>Editors receive <strong>5–10 Robux per edited photo</strong>. If the photo was taken by a Photographer currently in the Media Team, they also receive <strong>5–10 Robux</strong>. The more photos you take, the higher chance for some 💸.</p>
      </div>
    </div>

    <h2 class="section-title">Submission Requirements</h2>
    <div class="grid-2">
      <div class="card">
        <h3>Editor Requirements</h3>
        <ul style="margin:0; padding-left:1.2rem;">
          <li>No spelling or grammar mistakes</li>
          <li>No unrelated media (use common sense)</li>
          <li>Must contain No.2 branding (e.g. Squadron logo)</li>
          <li>No AI-generated content unless approved by <code>&lt;@&amp;1429762866302681098&gt;</code></li>
        </ul>
        <p style="margin-top:0.75rem;">Submissions may be denied by an officer depending on their judgement.</p>
      </div>
      <div class="card">
        <h3>Photographer Requirements</h3>
        <ul style="margin:0; padding-left:1.2rem;">
          <li>ROBLOX graphics set to 8 or above, or high quality</li>
          <li>No visible unwanted UI, cursors, etc.</li>
          <li>Minimum batch of 2–3 photos so editors have a choice</li>
        </ul>
        <p style="margin-top:0.75rem;">Submissions may be denied by an officer depending on their judgement.</p>
      </div>
    </div>

    <h2 class="section-title">Strikes &amp; Inactivity</h2>
    <div class="warn-box">
      <p style="margin:0;"><strong>We don't like inactivity.</strong> Strikes can be viewed in the <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.orbat}" target="_blank" rel="noopener">ORBAT</a>.</p>
      <p style="margin:0.5rem 0 0;"><strong>Strike 1</strong> — First strike of two.<br><strong>Strike 2</strong> — Removal.</p>
    </div>

    <h2 class="section-title">LOA (Leave of Absence)</h2>
    <div class="grid-2">
      <div class="card">
        <h3>How to Request</h3>
        <p>Submit an LOA request in <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.loa}" target="_blank" rel="noopener">this channel</a> following the channel format. Taking a break for stress or personal priorities is always encouraged.</p>
        <p style="margin-top:0.5rem;">You may still need to complete quota depending on when you start and return.</p>
      </div>
      <div class="card">
        <h3>Quota Exemption Rules</h3>
        <table class="simple">
          <thead><tr><th>Event</th><th>Days</th><th>Quota</th></tr></thead>
          <tbody>
            <tr><td><strong>Starting LOA</strong></td><td>Late Sun (&gt;21:30), Mon, Tue, Wed</td><td><span class="badge badge-live">Exempt</span></td></tr>
            <tr><td><strong>Starting LOA</strong></td><td>Thu, Fri, Sat, Sun</td><td><span class="badge badge-danger">Must do quota</span></td></tr>
            <tr><td><strong>Returning from LOA</strong></td><td>Late Sun (&gt;21:30), Mon, Tue, Wed</td><td><span class="badge badge-danger">Must do quota</span></td></tr>
            <tr><td><strong>Returning from LOA</strong></td><td>Thu, Fri, Sat, Sun</td><td><span class="badge badge-live">Exempt</span></td></tr>
          </tbody>
        </table>
      </div>
    </div>

    <h2 class="section-title">Wing Transfers</h2>
    <div class="card">
      <p style="margin-top:0;">If you change wings in No.2 and want to transfer your Media Team wing:</p>
      <ol style="margin:0.5rem 0 0; padding-left:1.2rem;">
        <li>Run <code>/update</code> with RoWifi.</li>
        <li>Post a request in <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.transfer}" target="_blank" rel="noopener">this transfer channel</a> following the format.</li>
        <li>If sent Thursday, Friday, Saturday, or Sunday before quota ends, you still must complete quota for your <strong>original wing</strong>. The transfer officially takes effect the next week.</li>
      </ol>
    </div>

    <h2 class="section-title">Good to Know</h2>
    <div class="grid-2">
      <div class="card">
        <h3>Editor + Photographer</h3>
        <p>Allowed — you just need the skills and must do more quota.</p>
      </div>
      <div class="card">
        <h3>Two Wings</h3>
        <p>Allowed if you are in both wings in No.2 (e.g. ELW + JHC, ELW + AMW, or DFRS scenarios). You can also stick to one wing.</p>
      </div>
    </div>
  </main>
  ${publicFooter()}
  <script>
    (function() {
      const unix = ${QUOTA_DEADLINE_UNIX};
      const d = new Date(unix * 1000);
      const el = document.getElementById('quotaDeadline');
      if (el) el.textContent = d.toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }) + ' (GMT/BST)';
      function tick() {
        const c = document.getElementById('quotaCountdown');
        if (!c) return;
        const diff = (unix * 1000) - Date.now();
        if (diff <= 0) { c.textContent = 'Quota deadline has passed.'; return; }
        const days = Math.floor(diff / 86400000);
        const hrs = Math.floor((diff % 86400000) / 3600000);
        const mins = Math.floor((diff % 3600000) / 60000);
        c.textContent = days + 'd ' + hrs + 'h ' + mins + 'm remaining';
      }
      tick();
      setInterval(tick, 30000);
    })();
  </script>
</body>
</html>`;
}

function mediaBookPage() {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Media Book — No.2 Group Media Team</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
  <style>
    .book-toolbar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin: 1.75rem 0 1.25rem; }
    .book-tabs { display: flex; gap: 0.5rem; flex-wrap: wrap; }
    .book-tab { padding: 0.5rem 1rem; border-radius: 9px; border: 1px solid var(--border); background: var(--surface); font-weight: 700; font-size: 0.88rem; cursor: pointer; color: var(--muted); }
    .book-tab.active { background: var(--brand); border-color: var(--brand); color: #0c2233; }
    .book-stage { background: var(--surface); border: 1px solid var(--border); border-radius: 18px; padding: 2rem 1.25rem; box-shadow: var(--shadow); display: flex; flex-direction: column; align-items: center; }
    .book-perspective { perspective: 2400px; width: 100%; display: flex; justify-content: center; }
    .book { position: relative; width: 100%; aspect-ratio: 3 / 4; max-width: 410px; max-height: 60vh; transform-style: preserve-3d; }
    @media (min-width: 768px) { .book { aspect-ratio: 4 / 3; max-width: 840px; max-height: 68vh; } }
    .book-spine { position: absolute; left: 0; top: 0; bottom: 0; width: 16px; background: linear-gradient(90deg, #1a3b52, #28546f, #1a3b52); border-radius: 5px 0 0 5px; box-shadow: inset -2px 0 5px rgba(0,0,0,0.35); z-index: 30; }
    .book-pages-edge { position: absolute; right: -3px; top: 3px; bottom: 3px; width: 5px; background: repeating-linear-gradient(to bottom, #d7e3ee 0px, #d7e3ee 2px, #b9cad9 3px, #d7e3ee 4px); border-radius: 0 4px 4px 0; z-index: 1; }
    .book-under, .book-leaf { position: absolute; top: 0; left: 16px; right: 0; bottom: 0; border-radius: 0 10px 10px 0; overflow: hidden; background: #ffffff; }
    .book-under { z-index: 5; box-shadow: inset 4px 0 12px rgba(21,35,49,0.08); }
    .book-leaf { z-index: 15; transform-origin: left center; transform-style: preserve-3d; transform: rotateY(0deg); transition: transform 0.75s cubic-bezier(0.645, 0.045, 0.355, 1); box-shadow: inset 4px 0 12px rgba(21,35,49,0.08), 4px 4px 16px rgba(21,35,49,0.12); }
    .book-leaf.flipped { transform: rotateY(-180deg); }
    .book-leaf.no-transition { transition: none !important; }
    .leaf-face { position: absolute; inset: 0; backface-visibility: hidden; -webkit-backface-visibility: hidden; overflow: hidden; background: #ffffff; }
    .leaf-back { transform: rotateY(180deg); background: linear-gradient(90deg, #f0f5fa, #ffffff); border-radius: 10px 0 0 10px; box-shadow: inset -4px 0 12px rgba(21,35,49,0.06); display: flex; align-items: center; justify-content: center; }
    .leaf-back::after { content: 'NO.2 GROUP MEDIA'; font-size: 0.72rem; font-weight: 800; letter-spacing: 0.22em; color: rgba(78, 137, 176, 0.25); }
    .page-inner { width: 100%; height: 100%; display: flex; flex-direction: column; padding: 1.25rem; position: relative; background: #ffffff; }
    @media (min-width: 768px) { .page-inner { padding: 2rem; } }
    .page-title-sheet { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; border: 1px solid var(--border); border-radius: 10px; padding: 1.5rem; position: relative; overflow: hidden; }
    .page-title-sheet.theme-default { background: linear-gradient(145deg, #eef6fb, #ffffff); }
    .page-title-sheet.theme-blue { background: linear-gradient(145deg, #7bb2d6, #4e89b0); color: #ffffff; }
    .page-title-sheet.theme-dark { background: linear-gradient(145deg, #1c3549, #0f2231); color: #ffffff; }
    .page-title-sheet h1 { font-family: Georgia, 'Times New Roman', serif; font-size: clamp(1.8rem, 4vw, 3.2rem); margin: 0 0 0.75rem; line-height: 1.1; }
    .page-title-sheet p { margin: 0; font-size: 0.85rem; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; opacity: 0.8; }
    .page-title-sheet img { position: absolute; bottom: 14px; right: 16px; height: 34px; opacity: 0.22; }
    .page-image-wrap { flex: 1; display: flex; flex-direction: column; gap: 0.75rem; min-height: 0; position: relative; }
    .page-image-badge { position: absolute; top: 0; left: 0; z-index: 2; background: var(--brand); color: #0c2233; font-size: 0.76rem; font-weight: 800; text-transform: uppercase; padding: 0.25rem 0.65rem; border-radius: 6px; }
    .page-images { flex: 1; display: flex; flex-direction: column; gap: 0.75rem; min-height: 0; padding-top: 1.75rem; }
    .page-image-box { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; background: #f8fafc; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; cursor: zoom-in; }
    .page-image-box img { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
    .book-controls { display: flex; align-items: center; justify-content: center; gap: 1rem; margin-top: 1.5rem; }
    .book-counter { font-weight: 800; font-size: 0.85rem; background: var(--brand-soft); color: var(--brand-deep); border: 1px solid var(--border); padding: 0.45rem 0.9rem; border-radius: 8px; }
    .lightbox { position: fixed; inset: 0; z-index: 1000; background: rgba(10, 18, 28, 0.92); display: none; align-items: center; justify-content: center; padding: 1.5rem; cursor: zoom-out; }
    .lightbox.open { display: flex; }
    .lightbox img { max-width: 100%; max-height: 90vh; border-radius: 10px; box-shadow: 0 20px 60px rgba(0,0,0,0.5); }
    .empty-state { text-align: center; padding: 3rem 1.5rem; color: var(--muted); background: var(--surface); border: 1px dashed var(--border); border-radius: 14px; width: 100%; max-width: 520px; margin: 1rem auto; }
  </style>
</head>
<body>
  ${publicHeader("book")}
  <main class="wrap" style="padding-bottom: 3rem;">
    <div class="book-toolbar">
      <div>
        <h1 style="margin:0; font-size:1.75rem;">Media Book</h1>
        <p style="margin:0.2rem 0 0; color:var(--muted); font-size:0.92rem;">Official No.2 Group Media Team Archive</p>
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
      return String(str == null ? '' : str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    async function loadBooks() {
      try {
        const res = await fetch('/api/books');
        const data = await res.json();
        books = Array.isArray(data) ? data : [];
      } catch (e) { books = []; }
      activeBook = 0; pageIndex = 0;
      renderTabs(); renderBookStatic();
    }

    function renderTabs() {
      const el = document.getElementById('bookTabs');
      if (!books.length) { el.innerHTML = ''; return; }
      el.innerHTML = books.map(function(b, i) {
        return '<button class="book-tab ' + (i === activeBook ? 'active' : '') + '" onclick="selectBook(' + i + ')">' + esc(b.name) + '</button>';
      }).join('');
    }

    function selectBook(i) {
      if (isFlipping) return;
      activeBook = i; pageIndex = 0;
      renderTabs(); renderBookStatic();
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
      const srcs = (Array.isArray(page.srcs) && page.srcs.length) ? page.srcs : (page.src ? [page.src] : []);
      return '<div class="page-inner"><div class="page-image-wrap">' +
        (page.title ? '<div class="page-image-badge">' + esc(page.title) + '</div>' : '') +
        '<div class="page-images">' + srcs.map(function(src) {
          return '<div class="page-image-box" onclick="openLightbox(\\'' + esc(src) + '\\')"><img src="' + esc(src) + '" alt="Media"></div>';
        }).join('') + '</div></div></div>';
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
        area.innerHTML = '<div class="empty-state">No volumes published yet. Check back soon.</div>';
        controls.style.display = 'none'; return;
      }
      const pages = getPages();
      if (!pages.length) {
        area.innerHTML = '<div class="empty-state">This volume is currently being prepared.</div>';
        controls.style.display = 'none'; return;
      }
      if (pageIndex >= pages.length) pageIndex = pages.length - 1;
      if (pageIndex < 0) pageIndex = 0;
      preloadPages(pages);
      area.innerHTML = '<div class="book-perspective"><div class="book" id="bookEl" ontouchstart="onTouchStart(event)" ontouchend="onTouchEnd(event)">' +
        '<div class="book-spine"></div><div class="book-pages-edge"></div>' +
        '<div class="book-under" id="bookUnder"></div>' +
        '<div class="book-leaf" id="bookLeaf">' +
          '<div class="leaf-face" id="leafFront">' + pageMarkup(pages[pageIndex]) + '</div>' +
          '<div class="leaf-face leaf-back"></div>' +
        '</div></div></div>';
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
      const leaf = document.getElementById('bookLeaf'), under = document.getElementById('bookUnder'), front = document.getElementById('leafFront');
      if (!leaf || !under || !front) return;
      isFlipping = true; updateControls();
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
        isFlipping = false; updateControls();
      };
      leaf.addEventListener('transitionend', finish);
      setTimeout(function() { if (isFlipping) finish(); }, 850);
    }

    function flipPrev() {
      const pages = getPages();
      if (isFlipping || pageIndex <= 0) return;
      const leaf = document.getElementById('bookLeaf'), under = document.getElementById('bookUnder'), front = document.getElementById('leafFront');
      if (!leaf || !under || !front) return;
      isFlipping = true; updateControls();
      under.innerHTML = pageMarkup(pages[pageIndex]);
      front.innerHTML = pageMarkup(pages[pageIndex - 1]);
      leaf.classList.add('no-transition');
      leaf.classList.add('flipped');
      void leaf.offsetWidth;
      leaf.classList.remove('no-transition');
      requestAnimationFrame(function() { leaf.classList.remove('flipped'); });
      const finish = function() {
        leaf.removeEventListener('transitionend', finish);
        pageIndex -= 1;
        front.innerHTML = pageMarkup(pages[pageIndex]);
        under.innerHTML = '';
        isFlipping = false; updateControls();
      };
      leaf.addEventListener('transitionend', finish);
      setTimeout(function() { if (isFlipping) finish(); }, 850);
    }

    let touchX = null;
    function onTouchStart(e) { touchX = e.touches[0].clientX; }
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
    function openLightbox(src) { document.getElementById('lightboxImg').src = src; document.getElementById('lightbox').classList.add('open'); }
    function closeLightbox() { document.getElementById('lightbox').classList.remove('open'); }
    loadBooks();
  </script>
</body>
</html>`;
}

function submitPage() {
  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Submit Work — No.2 Group Media Team</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  ${publicHeader("submit")}
  <main class="wrap" style="padding-bottom: 3rem; max-width: 820px;">
    <div style="margin: 1.75rem 0 1.25rem;">
      <h1 style="margin:0; font-size:1.75rem;">Submit Media Work</h1>
      <p style="margin:0.25rem 0 0; color:var(--muted); font-size:0.94rem;">
        Normal personnel, photographers and editors can submit photos or edited photos for Media Team review.
      </p>
    </div>

    <div class="card">
      <div id="loginHint" style="margin-bottom:1rem;" class="info-box">Checking Discord login...</div>

      <div class="grid-2">
        <div class="field">
          <label>Your Discord Username / Tag</label>
          <input type="text" id="submitterName" placeholder="e.g. Spike">
        </div>
        <div class="field">
          <label>Your Discord ID (optional if logged in)</label>
          <input type="text" id="submitterDiscordId" placeholder="e.g. 1234567890">
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label>Wing</label>
          <select id="wing">
            <option value="ELW">ELW — East Lowlands Wing</option>
            <option value="JHC">JHC — Junior High Command</option>
            <option value="AMW">AMW — Air Mobility Wing</option>
          </select>
        </div>
        <div class="field">
          <label>Submission Type</label>
          <select id="submitType">
            <option value="PHOTOGRAPH">Photograph</option>
            <option value="EDIT">Edited Photo</option>
            <option value="OTHER">Other Media (video etc.)</option>
          </select>
        </div>
      </div>

      <div class="grid-2">
        <div class="field">
          <label>Role</label>
          <select id="submitterRole">
            <option value="PERSONNEL">Normal Personnel</option>
            <option value="PHOTOGRAPHER">Photographer</option>
            <option value="EDITOR">Editor</option>
            <option value="BOTH">Editor + Photographer</option>
            <option value="SENIOR">Senior Personnel</option>
          </select>
        </div>
        <div class="field">
          <label>Photo Credit (optional)</label>
          <input type="text" id="creditName" placeholder="Photographer name if known">
        </div>
      </div>

      <div class="field">
        <label>Media File (image)</label>
        <input type="file" id="mediaFile" accept="image/*">
        <p style="margin:0.35rem 0 0; font-size:0.8rem; color:var(--muted);">Or paste an image URL below instead.</p>
      </div>

      <div class="field">
        <label>Or Image URL</label>
        <input type="url" id="mediaUrl" placeholder="https://i.ibb.co/...">
      </div>

      <div class="field">
        <label>Notes / Description</label>
        <textarea id="notes" rows="4" placeholder="What is this? Which event/operation? Anything the officers should know."></textarea>
      </div>

      <div class="card" style="background:var(--brand-soft); box-shadow:none; margin-bottom:1rem;">
        <h3 style="margin-top:0;">Confirm Requirements</h3>
        <div class="checkbox-row">
          <input type="checkbox" id="reqNoMistakes">
          <label for="reqNoMistakes" style="font-weight:600; margin:0;">Editor submissions: no spelling or grammar mistakes, No.2 branding included, no unapproved AI.</label>
        </div>
        <div class="checkbox-row">
          <input type="checkbox" id="reqPhotoQuality">
          <label for="reqPhotoQuality" style="font-weight:600; margin:0;">Photographer submissions: ROBLOX graphics 8+ / high quality, no unwanted UI or cursors, batch of 2–3 photos where possible.</label>
        </div>
        <div class="checkbox-row" style="margin-bottom:0;">
          <input type="checkbox" id="reqUnderstand">
          <label for="reqUnderstand" style="font-weight:600; margin:0;">I understand officers may deny a submission based on their judgement.</label>
        </div>
      </div>

      <button class="btn btn-primary" id="submitBtn" onclick="submitWork()">Submit for Review</button>
    </div>
  </main>
  <div class="toast" id="toast"></div>
  ${publicFooter()}
  <script>
    async function initSubmitter() {
      const hint = document.getElementById('loginHint');
      try {
        const res = await fetch('/api/me');
        const me = await res.json();
        if (me.authenticated && me.user) {
          document.getElementById('submitterName').value = me.user.globalName || me.user.username || '';
          document.getElementById('submitterDiscordId').value = me.user.id || '';
          hint.innerHTML = 'Signed in as <strong>' + (me.user.globalName || me.user.username) + '</strong>' + (me.isOfficer ? ' (Media Officer)' : me.isTeam ? ' (Media Team)' : ' (Server Member)');
        } else {
          hint.innerHTML = 'You are not logged in. You can still submit below, or <a href="/api/auth/login" style="font-weight:700;color:var(--brand-dark);">login with Discord</a>.';
        }
      } catch (e) {
        hint.textContent = 'You can submit without logging in.';
      }
    }

    function toast(msg, ok) {
      const t = document.getElementById('toast');
      t.textContent = msg; t.className = 'toast show ' + (ok ? 'ok' : 'err');
      setTimeout(function() { t.className = 'toast'; }, 3500);
    }

    async function submitWork() {
      const name = document.getElementById('submitterName').value.trim();
      if (!name) return toast('Enter your Discord username', false);

      if (!document.getElementById('reqUnderstand').checked) {
        return toast('Please confirm the submission requirements.', false);
      }

      const fileInput = document.getElementById('mediaFile');
      const urlInput = document.getElementById('mediaUrl').value.trim();
      if ((!fileInput.files || !fileInput.files.length) && !urlInput) {
        return toast('Upload an image or paste an image URL', false);
      }

      const btn = document.getElementById('submitBtn');
      btn.disabled = true; btn.textContent = 'Submitting...';

      try {
        const fd = new FormData();
        fd.append('submitterName', name);
        fd.append('submitterDiscordId', document.getElementById('submitterDiscordId').value.trim());
        fd.append('wing', document.getElementById('wing').value);
        fd.append('submitType', document.getElementById('submitType').value);
        fd.append('submitterRole', document.getElementById('submitterRole').value);
        fd.append('creditName', document.getElementById('creditName').value.trim());
        fd.append('notes', document.getElementById('notes').value.trim());
        if (urlInput) fd.append('mediaUrl', urlInput);
        if (fileInput.files && fileInput.files[0]) fd.append('image', fileInput.files[0]);

        const res = await fetch('/api/submit', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok || data.error) {
          toast(data.error || 'Submission failed', false);
        } else {
          toast('Submitted for review!', true);
          document.getElementById('mediaUrl').value = '';
          document.getElementById('notes').value = '';
          document.getElementById('mediaFile').value = '';
          document.getElementById('reqNoMistakes').checked = false;
          document.getElementById('reqPhotoQuality').checked = false;
          document.getElementById('reqUnderstand').checked = false;
        }
      } catch (e) {
        toast('Submission error', false);
      } finally {
        btn.disabled = false; btn.textContent = 'Submit for Review';
      }
    }

    initSubmitter();
  </script>
</body>
</html>`;
}

// ---------- Officer Studio ----------

function adminPage(auth) {
  if (!auth.authenticated) {
    return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Media Team Portal</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  ${publicHeader("home")}
  <main class="wrap" style="flex:1; display:flex; align-items:center; justify-content:center; padding:3rem 1rem;">
    <div style="max-width:420px; width:100%; background:#fff; border:1px solid var(--border); border-radius:16px; padding:2.5rem 2rem; text-align:center; box-shadow:var(--shadow);">
      <img src="${LOGO_URL}" alt="Logo" style="height:72px; margin-bottom:1rem;">
      <h1 style="margin:0 0 0.4rem; font-size:1.5rem;">Media Team Portal</h1>
      <p style="margin:0 0 1.75rem; color:var(--muted); font-size:0.94rem;">Sign in with Discord to manage submissions, personnel, Media Book and team operations.</p>
      <a href="/api/auth/login" class="btn btn-primary" style="width:100%;">Login with Discord</a>
    </div>
  </main>
</body>
</html>`;
  }

  if (!auth.isOfficer) {
    return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Access Restricted — No.2 Group Media</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
</head>
<body>
  ${publicHeader("home")}
  <main class="wrap" style="flex:1; display:flex; align-items:center; justify-content:center; padding:3rem 1rem;">
    <div style="max-width:460px; width:100%; background:#fff; border:1px solid var(--border); border-radius:16px; padding:2.25rem 2rem; text-align:center; box-shadow:var(--shadow);">
      <img src="${LOGO_URL}" alt="Logo" style="height:64px; margin-bottom:1rem;">
      <h1 style="margin:0 0 0.5rem; font-size:1.45rem; color:var(--danger);">Access Restricted</h1>
      <p style="margin:0 0 1.25rem; color:var(--muted); font-size:0.94rem;">
        ${auth.inServer
          ? "Your Discord account does not have an Officer / Director role. Only Media Supervisor, Media Director, Assistant Media Director, Media Officer, Deputy Media Officer and Directorship can access the Studio."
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
  <title>Media Studio — No.2 Group Media</title>
  <link rel="icon" href="${LOGO_URL}" type="image/png">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">
  ${publicStyles()}
  <style>
    .studio-top { background: #fff; border-bottom: 1px solid var(--border); padding: 0.9rem 0; position: sticky; top: 0; z-index: 50; }
    .studio-top-inner { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .user-chip { display: flex; align-items: center; gap: 0.65rem; background: var(--brand-soft); border: 1px solid var(--border); padding: 0.35rem 0.8rem 0.35rem 0.4rem; border-radius: 999px; }
    .user-chip img { width: 32px; height: 32px; border-radius: 50%; border: 2px solid var(--brand); object-fit: cover; }
    .user-chip span { font-weight: 700; font-size: 0.88rem; }
    .tabs { display: flex; gap: 0.4rem; margin: 1.5rem 0; border-bottom: 1px solid var(--border); padding-bottom: 0.75rem; flex-wrap: wrap; }
    .tab-btn { background: transparent; border: none; padding: 0.55rem 0.95rem; font-weight: 700; font-size: 0.9rem; color: var(--muted); border-radius: 8px; cursor: pointer; }
    .tab-btn.active { background: var(--brand-soft); color: var(--brand-deep); border-bottom: 2px solid var(--brand); }
    .panel { display: none; }
    .panel.active { display: block; }
    .row-item { display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; padding: 0.85rem 0; border-bottom: 1px solid var(--border); flex-wrap: wrap; }
    .row-item:last-child { border-bottom: none; }
    .thumb { width: 84px; height: 58px; border-radius: 6px; object-fit: cover; border: 1px solid var(--border); background: var(--brand-soft); display: flex; align-items: center; justify-content: center; font-size: 0.65rem; font-weight: 800; color: var(--brand-deep); flex-shrink: 0; }
    .revoked-overlay { position: fixed; inset: 0; z-index: 9999; background: rgba(21,35,49,0.92); display: none; align-items: center; justify-content: center; padding: 2rem; }
    .revoked-overlay.show { display: flex; }
  </style>
</head>
<body>
  <div class="revoked-overlay" id="revokedOverlay">
    <div style="max-width:440px; background:#fff; border-radius:16px; padding:2rem; text-align:center; box-shadow:var(--shadow);">
      <h2 style="margin:0 0 0.5rem; color:var(--danger);">Admin Access Revoked</h2>
      <p style="margin:0 0 1.25rem; color:var(--muted);">Your Discord roles no longer include an Officer / Director role. You have been locked out of the Studio.</p>
      <a href="/" class="btn btn-primary">Back to Public Site</a>
    </div>
  </div>

  <div class="studio-top">
    <div class="wrap studio-top-inner">
      <a class="brand" href="/">
        <img src="${LOGO_URL}" alt="Logo">
        <div class="brand-text">
          <span class="brand-title">No.2 Group Media</span>
          <span class="brand-sub">Officer Studio</span>
        </div>
      </a>
      <div style="display:flex; align-items:center; gap:0.55rem; flex-wrap:wrap;">
        <div class="user-chip">
          <img src="${avatarUrl}" alt="Avatar">
          <span>${esc(displayName)}</span>
        </div>
        <button class="btn btn-sm" onclick="forceRoleCheck()" title="Re-check live Discord roles">Refresh Roles</button>
        <a href="/media-book" target="_blank" class="btn btn-sm">View Site</a>
        <a href="/api/auth/logout" class="btn btn-danger btn-sm">Log Out</a>
      </div>
    </div>
  </div>

  <main class="wrap" style="padding-bottom:4rem;">
    <h1 style="margin:1.5rem 0 0.2rem; font-size:1.7rem;">Officer Studio</h1>
    <p style="margin:0; color:var(--muted); font-size:0.9rem;">
      Live Discord role: <strong id="liveRoleLabel">${esc(auth.primaryOfficerLabel || "Officer")}</strong>
      &bull; Checked <span id="lastChecked">${new Date(auth.checkedAt).toLocaleTimeString()}</span>
    </p>

    <div class="tabs">
      <button class="tab-btn active" id="tabBtnSubmissions" onclick="switchTab('submissions')">Submissions</button>
      <button class="tab-btn" id="tabBtnPersonnel" onclick="switchTab('personnel')">Personnel (Strikes / LOA / Transfers)</button>
      <button class="tab-btn" id="tabBtnBooks" onclick="switchTab('books')">Media Book</button>
      <button class="tab-btn" id="tabBtnPages" onclick="switchTab('pages')">Book Pages</button>
      <button class="tab-btn" id="tabBtnOfficer" onclick="switchTab('officer')">Officer Guide</button>
      <button class="tab-btn" id="tabBtnSetup" onclick="switchTab('setup')">DB Setup</button>
    </div>

    <!-- SUBMISSIONS -->
    <div id="panelSubmissions" class="panel active">
      <div class="card" style="margin-bottom:1.25rem;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
          <div>
            <h2 style="margin:0; font-size:1.15rem;">Personnel Submissions</h2>
            <p style="margin:0.2rem 0 0; color:var(--muted); font-size:0.9rem;">Approve or deny photos and edits. Approved edits can add points / Robux.</p>
          </div>
          <button class="btn btn-sm" onclick="loadSubmissions()">Refresh</button>
        </div>
      </div>
      <div class="card">
        <div id="submissionsList"><p style="color:var(--muted);">Loading submissions...</p></div>
      </div>
    </div>

    <!-- PERSONNEL -->
    <div id="panelPersonnel" class="panel">
      <div class="card" style="margin-bottom:1.25rem;">
        <h2 style="margin:0 0 1rem; font-size:1.15rem;">Add / Update Team Member</h2>
        <div class="grid-3">
          <div class="field">
            <label>Name</label>
            <input type="text" id="pName" placeholder="Discord username">
          </div>
          <div class="field">
            <label>Discord ID (optional)</label>
            <input type="text" id="pDiscordId" placeholder="1234567890">
          </div>
          <div class="field">
            <label>Wing(s)</label>
            <select id="pWings">
              <option value="ELW">ELW</option>
              <option value="JHC">JHC</option>
              <option value="AMW">AMW</option>
              <option value="ELW,JHC">ELW + JHC</option>
              <option value="ELW,AMW">ELW + AMW</option>
              <option value="JHC,AMW">JHC + AMW</option>
              <option value="ELW,JHC,AMW">All Wings</option>
            </select>
          </div>
        </div>
        <div class="grid-3">
          <div class="field">
            <label>Role(s)</label>
            <select id="pRoles">
              <option value="PHOTOGRAPHER">Photographer</option>
              <option value="EDITOR">Editor</option>
              <option value="PHOTOGRAPHER,EDITOR">Photographer + Editor</option>
              <option value="SENIOR">Senior Personnel</option>
            </select>
          </div>
          <div class="field">
            <label>Initial Strikes</label>
            <select id="pStrikes">
              <option value="0">0 — Good standing</option>
              <option value="1">1 — Strike 1</option>
              <option value="2">2 — Strike 2 / Removal</option>
            </select>
          </div>
          <div class="field" style="display:flex; align-items:flex-end;">
            <button class="btn btn-primary" style="width:100%;" onclick="addPersonnel()">Save Member</button>
          </div>
        </div>
      </div>

      <div class="card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem; margin-bottom:0.75rem;">
          <h2 style="margin:0; font-size:1.15rem;">Personnel Roster</h2>
          <button class="btn btn-sm" onclick="loadPersonnel()">Refresh</button>
        </div>
        <div id="personnelList"><p style="color:var(--muted);">Loading personnel...</p></div>
      </div>
    </div>

    <!-- BOOKS -->
    <div id="panelBooks" class="panel">
      <div class="card" style="margin-bottom:1.25rem;">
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

    <!-- PAGES -->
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
            <label>Main Title</label>
            <input type="text" id="pageTitle" placeholder="e.g. Behind the Scenes">
          </div>
          <div id="titleOnlyFields" style="display:none;">
            <div class="field">
              <label>Subtitle</label>
              <input type="text" id="pageSubtitle" placeholder="e.g. NO.2 GROUP MEDIA">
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
          <div id="pagesList"><p style="color:var(--muted);">Select a volume.</p></div>
        </div>
      </div>
    </div>

    <!-- OFFICER GUIDE -->
    <div id="panelOfficer" class="panel">
      <div class="grid-2">
        <div class="card">
          <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">Media Officer / Deputy Duties</h2>
          <ul style="margin:0; padding-left:1.2rem; color:var(--muted); font-size:0.92rem; line-height:1.7;">
            <li>Oversee your Media Team wing and carry out general admin work.</li>
            <li>Host <strong>one media-related event per week</strong> and submit it to <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.officerEvent}" target="_blank" rel="noopener">the officer event channel</a>.</li>
            <li>Keep your wing active and growing (positive only).</li>
            <li>Approve/deny edited photos in your wing approval channels, adding a point to the editor's sheet when approved.</li>
            <li>Follow the sticky instructions in each channel.</li>
            <li>Log photos sent in your wing's photo entry channels and keep logging up to date.</li>
            <li>Scout potential photographers and direct them to <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.joinTeam}" target="_blank" rel="noopener">#join-the-team</a>.</li>
            <li>Directorship only reviews applications.</li>
          </ul>
        </div>
        <div class="card">
          <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">What If / Cover Rules</h2>
          <ul style="margin:0; padding-left:1.2rem; color:var(--muted); font-size:0.92rem; line-height:1.7;">
            <li><strong>Officer on LOA:</strong> Deputy Media Officer takes over. Directorship may cover duties depending on the Officer's choice.</li>
            <li><strong>No ORBAT access:</strong> DM the Directorship / Assistant Media Director role with your email.</li>
            <li><strong>Editor + Photographer:</strong> Allowed — give both roles and inform them of the higher quota.</li>
            <li><strong>Quotas:</strong> ~5 photos/week for photographers, ~1 edited photo/week for editors, 1 event/week for officers.</li>
            <li><strong>Robux:</strong> 5–10 Robux per approved edited photo to editor; 5–10 Robux to the photographer if taken by a current Media Team photographer.</li>
          </ul>
        </div>
      </div>
      <div class="card" style="margin-top:1.25rem;">
        <h2 style="margin:0 0 0.75rem; font-size:1.15rem;">Wings</h2>
        <div class="grid-3">
          <div><span class="wing-badge">ELW</span><p style="margin:0.5rem 0 0; color:var(--muted); font-size:0.9rem;">East Lowlands Wing</p></div>
          <div><span class="wing-badge">JHC</span><p style="margin:0.5rem 0 0; color:var(--muted); font-size:0.9rem;">Junior High Command</p></div>
          <div><span class="wing-badge">AMW</span><p style="margin:0.5rem 0 0; color:var(--muted); font-size:0.9rem;">Air Mobility Wing</p></div>
        </div>
      </div>
      <div class="card" style="margin-top:1.25rem;">
        <h2 style="margin:0 0 0.5rem; font-size:1.15rem;">Live Discord Roles Detected</h2>
        <p style="margin:0 0 0.75rem; color:var(--muted); font-size:0.9rem;">Fetched live from Discord on every check — if any are removed, Studio locks immediately.</p>
        <div id="liveRolesBox"></div>
      </div>
    </div>

    <!-- SETUP -->
    <div id="panelSetup" class="panel">
      <div class="card">
        <h2 style="margin:0 0 0.5rem; font-size:1.15rem;">Supabase Database Setup</h2>
        <p style="margin:0 0 1rem; color:var(--muted); font-size:0.92rem;">Run the SQL from the setup guide once in Supabase → SQL Editor to create <code>books</code>, <code>submissions</code>, and <code>personnel</code>.</p>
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
    let allSubmissions = [];
    let allPersonnel = [];
    let editPageIndex = null;
    let latestAuth = ${JSON.stringify({
      isOfficer: auth.isOfficer,
      roles: auth.roles,
      primaryOfficerLabel: auth.primaryOfficerLabel,
    })};

    function esc(s) {
      return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    }

    function showToast(msg, ok) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.className = 'toast show ' + (ok ? 'ok' : 'err');
      setTimeout(function() { t.className = 'toast'; }, 3200);
    }

    async function forceRoleCheck(silent) {
      try {
        const res = await fetch('/api/me?live=1', { cache: 'no-store' });
        const me = await res.json();
        latestAuth = me;
        if (!me.authenticated || !me.isOfficer) {
          document.getElementById('revokedOverlay').classList.add('show');
          return false;
        }
        document.getElementById('liveRoleLabel').textContent = me.primaryOfficerLabel || 'Officer';
        document.getElementById('lastChecked').textContent = new Date(me.checkedAt).toLocaleTimeString();
        renderLiveRoles(me);
        return true;
      } catch (e) {
        if (!silent) showToast('Could not refresh roles', false);
        return false;
      }
    }

    function renderLiveRoles(me) {
      const box = document.getElementById('liveRolesBox');
      if (!box) return;
      const roles = me.roles || [];
      const officerRoles = (me.matchedOfficerRoles || []);
      box.innerHTML =
        '<div style="margin-bottom:0.5rem;"><strong>Matched Officer Roles:</strong> ' +
        (officerRoles.length ? officerRoles.map(function(r) { return '<span class="badge badge-live" style="margin-right:4px;">' + esc(r) + '</span>'; }).join('') : '<span class="badge badge-danger">None</span>') +
        '</div>' +
        '<div><strong>All Server Roles:</strong> ' +
        (roles.length ? roles.map(function(r) { return '<span class="badge badge-draft" style="margin:2px;">' + esc(r) + '</span>'; }).join('') : '<span class="muted">None</span>') +
        '</div>';
    }

    setInterval(function() { forceRoleCheck(true); }, 10000);
    window.addEventListener('focus', function() { forceRoleCheck(true); });
    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'visible') forceRoleCheck(true);
    });

    function switchTab(name) {
      ['submissions', 'personnel', 'books', 'pages', 'officer', 'setup'].forEach(function(t) {
        document.getElementById('panel' + t[0].toUpperCase() + t.slice(1)).classList.toggle('active', t === name);
        document.getElementById('tabBtn' + t[0].toUpperCase() + t.slice(1)).classList.toggle('active', t === name);
      });
      if (name === 'submissions') loadSubmissions();
      if (name === 'personnel') loadPersonnel();
      if (name === 'pages') renderPageBookSelect();
      if (name === 'officer') renderLiveRoles(latestAuth);
    }

    // ---- SUBMISSIONS ----
    async function loadSubmissions() {
      const list = document.getElementById('submissionsList');
      list.innerHTML = '<p style="color:var(--muted);">Loading submissions...</p>';
      try {
        const res = await fetch('/api/admin/submissions');
        const data = await res.json();
        if (!res.ok || data.error) {
          list.innerHTML = '<p style="color:var(--danger);">' + esc(data.error || 'Failed to load') + '</p>';
          return;
        }
        allSubmissions = Array.isArray(data) ? data : [];
        if (!allSubmissions.length) {
          list.innerHTML = '<p style="color:var(--muted);">No submissions yet.</p>';
          return;
        }
        list.innerHTML = allSubmissions.map(function(s) {
          const badge = s.status === 'APPROVED' ? 'badge-live' : s.status === 'DENIED' ? 'badge-danger' : 'badge-warn';
          const img = s.media_url ? '<img class="thumb" src="' + esc(s.media_url) + '" alt="" onclick="window.open(this.src)">' : '<div class="thumb">NO IMG</div>';
          return '<div class="row-item">' +
            '<div style="display:flex; gap:0.75rem; align-items:center; min-width:0; flex:1;">' + img +
              '<div style="min-width:0;">' +
                '<div><strong>' + esc(s.submitter_name) + '</strong> ' +
                  '<span class="wing-badge">' + esc(s.wing) + '</span> ' +
                  '<span class="badge ' + badge + '">' + esc(s.status) + '</span>' +
                '</div>' +
                '<div style="font-size:0.82rem; color:var(--muted);">' +
                  esc(s.submit_type) + (s.submitter_role ? ' &bull; ' + esc(s.submitter_role) : '') +
                  (s.credit_name ? ' &bull; Credit: ' + esc(s.credit_name) : '') +
                '</div>' +
                (s.notes ? '<div style="font-size:0.82rem; margin-top:2px;">' + esc(s.notes) + '</div>' : '') +
              '</div>' +
            '</div>' +
            '<div style="display:flex; gap:0.4rem; flex-wrap:wrap; align-items:center;">' +
              (s.status === 'PENDING'
                ? '<input type="number" id="pts_' + s.id + '" value="5" min="0" max="50" style="width:64px; padding:0.35rem;" title="Points/Robux">' +
                  '<button class="btn btn-ok btn-sm" onclick="reviewSubmission(\\'' + s.id + '\\', \\'APPROVED\\')">Approve</button>' +
                  '<button class="btn btn-danger btn-sm" onclick="reviewSubmission(\\'' + s.id + '\\', \\'DENIED\\')">Deny</button>'
                : '<span style="font-size:0.8rem; color:var(--muted);">Points: ' + (s.points_awarded || 0) + '</span>') +
            '</div>' +
          '</div>';
        }).join('');
      } catch (e) {
        list.innerHTML = '<p style="color:var(--danger);">Error loading submissions.</p>';
      }
    }

    async function reviewSubmission(id, status) {
      if (!(await forceRoleCheck(true))) return;
      const ptsEl = document.getElementById('pts_' + id);
      const points = ptsEl ? parseInt(ptsEl.value || '0', 10) : 0;
      const res = await fetch('/api/admin/submissions/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: status, pointsAwarded: isNaN(points) ? 0 : points })
      });
      const data = await res.json();
      if (!res.ok || data.error) return showToast(data.error || 'Review failed', false);
      showToast('Submission ' + status.toLowerCase(), true);
      loadSubmissions();
    }

    // ---- PERSONNEL (STRIKES / LOA / TRANSFERS) ----
    async function loadPersonnel() {
      const box = document.getElementById('personnelList');
      box.innerHTML = '<p style="color:var(--muted);">Loading personnel...</p>';
      try {
        const res = await fetch('/api/admin/personnel', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || data.error) {
          box.innerHTML = '<p style="color:var(--danger);">' + esc(data.error || 'Failed to load personnel. Run DB Setup SQL.') + '</p>';
          return;
        }
        allPersonnel = Array.isArray(data) ? data : [];
        if (!allPersonnel.length) {
          box.innerHTML = '<p style="color:var(--muted);">No personnel added yet.</p>';
          return;
        }
        box.innerHTML = allPersonnel.map(function(p) {
          const strikeBadge = p.strikes >= 2 ? 'badge-danger' : p.strikes === 1 ? 'badge-warn' : 'badge-live';
          const strikeLabel = p.strikes >= 2 ? 'Strike 2 — REMOVAL' : p.strikes === 1 ? 'Strike 1' : 'Good Standing';
          const wings = String(p.wings || '').split(',').filter(Boolean).map(function(w) { return '<span class="wing-badge" style="margin-right:3px;">' + esc(w) + '</span>'; }).join('');
          const roles = String(p.roles || '').split(',').filter(Boolean).map(function(r) { return '<span class="badge badge-draft" style="margin-right:3px;">' + esc(r) + '</span>'; }).join('');
          return '<div class="row-item" style="align-items:flex-start;">' +
            '<div style="flex:1; min-width:220px;">' +
              '<div><strong>' + esc(p.name) + '</strong> ' +
                (p.discord_id ? '<span style="font-size:0.78rem; color:var(--muted);">(' + esc(p.discord_id) + ')</span>' : '') +
              '</div>' +
              '<div style="margin:0.3rem 0;">' + wings + roles + ' <span class="badge ' + strikeBadge + '">' + strikeLabel + '</span>' +
                (p.loa_active ? ' <span class="badge badge-warn">LOA ' + (p.loa_exempt ? 'Exempt' : 'Must do quota') + '</span>' : '') +
                (p.transfer_status && p.transfer_status !== 'NONE' ? ' <span class="badge badge-warn">Transfer ' + esc(p.transfer_status) + ': ' + esc(p.transfer_from || '?') + ' → ' + esc(p.transfer_to || '?') + '</span>' : '') +
              '</div>' +
              '<div style="display:flex; gap:0.35rem; flex-wrap:wrap; margin-top:0.4rem;">' +
                '<button class="btn btn-danger btn-sm" onclick="bumpStrike(\\'' + p.id + '\\')">+1 Strike</button>' +
                '<button class="btn btn-sm" onclick="resetStrikes(\\'' + p.id + '\\')">Clear Strikes</button>' +
                '<button class="btn btn-sm" onclick="promptLOA(\\'' + p.id + '\\')">' + (p.loa_active ? 'End LOA' : 'Log LOA') + '</button>' +
                '<button class="btn btn-sm" onclick="promptTransfer(\\'' + p.id + '\\')">Transfer</button>' +
                '<button class="btn btn-danger btn-sm" onclick="deletePersonnel(\\'' + p.id + '\\')">Remove</button>' +
              '</div>' +
            '</div>' +
          '</div>';
        }).join('');
      } catch (e) {
        box.innerHTML = '<p style="color:var(--danger);">Error loading personnel.</p>';
      }
    }

    async function addPersonnel() {
      if (!(await forceRoleCheck(true))) return;
      const name = document.getElementById('pName').value.trim();
      if (!name) return showToast('Enter a name', false);
      const res = await fetch('/api/admin/personnel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name,
          discord_id: document.getElementById('pDiscordId').value.trim(),
          wings: document.getElementById('pWings').value,
          roles: document.getElementById('pRoles').value,
          strikes: parseInt(document.getElementById('pStrikes').value || '0', 10),
        })
      });
      const data = await res.json();
      if (!res.ok || data.error) return showToast(data.error || 'Save failed', false);
      document.getElementById('pName').value = '';
      document.getElementById('pDiscordId').value = '';
      showToast('Member saved', true);
      loadPersonnel();
    }

    async function bumpStrike(id) {
      if (!(await forceRoleCheck(true))) return;
      const p = allPersonnel.find(function(x) { return String(x.id) === String(id); });
      if (!p) return;
      const next = Math.min(2, (p.strikes || 0) + 1);
      if (!confirm('Give ' + p.name + ' Strike ' + next + '?' + (next === 2 ? ' THIS FLAGS THEM FOR REMOVAL.' : ''))) return;
      const res = await fetch('/api/admin/personnel/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strikes: next })
      });
      if (!res.ok) return showToast('Update failed', false);
      showToast('Strike updated', true);
      loadPersonnel();
    }

    async function resetStrikes(id) {
      if (!(await forceRoleCheck(true))) return;
      const res = await fetch('/api/admin/personnel/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strikes: 0 })
      });
      if (!res.ok) return showToast('Update failed', false);
      showToast('Strikes cleared', true);
      loadPersonnel();
    }

    async function promptLOA(id) {
      if (!(await forceRoleCheck(true))) return;
      const p = allPersonnel.find(function(x) { return String(x.id) === String(id); });
      if (!p) return;
      if (p.loa_active) {
        const res = await fetch('/api/admin/personnel/' + encodeURIComponent(id), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ loa_active: false })
        });
        if (!res.ok) return showToast('Update failed', false);
        showToast('LOA ended', true);
        loadPersonnel();
        return;
      }
      const startDay = prompt('LOA Start Day (e.g. Mon, Tue, Wed, LateSun, Thu, Fri, Sat, Sun):', 'Mon');
      if (!startDay) return;
      const returnDay = prompt('LOA Return Day (e.g. Mon, Tue, Wed, LateSun, Thu, Fri, Sat, Sun):', 'Mon');
      if (!returnDay) return;
      const exemptStart = /late\s*sun|mon|tue|wed/i.test(startDay);
      const exemptReturn = /thu|fri|sat|sun/i.test(returnDay) && !/late\s*sun/i.test(returnDay);
      const exempt = exemptStart && exemptReturn;
      const res = await fetch('/api/admin/personnel/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          loa_active: true,
          loa_start: startDay,
          loa_return: returnDay,
          loa_exempt: exempt
        })
      });
      if (!res.ok) return showToast('Update failed', false);
      showToast(exempt ? 'LOA logged — quota EXEMPT' : 'LOA logged — still must do quota', true);
      loadPersonnel();
    }

    async function promptTransfer(id) {
      if (!(await forceRoleCheck(true))) return;
      const p = allPersonnel.find(function(x) { return String(x.id) === String(id); });
      if (!p) return;
      const fromWing = prompt('Transfer FROM wing (ELW/JHC/AMW):', 'ELW');
      if (!fromWing) return;
      const toWing = prompt('Transfer TO wing (ELW/JHC/AMW):', 'JHC');
      if (!toWing) return;
      const rowifi = confirm('Has the member run /update with RoWifi? (OK = Yes, Cancel = No)');
      const res = await fetch('/api/admin/personnel/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transfer_from: fromWing.toUpperCase(),
          transfer_to: toWing.toUpperCase(),
          transfer_rowifi_done: rowifi,
          transfer_status: 'PENDING'
        })
      });
      if (!res.ok) return showToast('Update failed', false);
      showToast('Transfer logged', true);
      loadPersonnel();
    }

    async function deletePersonnel(id) {
      if (!(await forceRoleCheck(true))) return;
      if (!confirm('Remove this member from the tracker?')) return;
      const res = await fetch('/api/admin/personnel/' + encodeURIComponent(id), { method: 'DELETE' });
      if (!res.ok) return showToast('Delete failed', false);
      showToast('Member removed', true);
      loadPersonnel();
    }

    // ---- BOOKS ----
    async function loadBooks() {
      try {
        const res = await fetch('/api/admin/books', { cache: 'no-store' });
        const data = await res.json();
        if (!res.ok || data.error) {
          showToast(data.error || 'Failed to load books', false);
          allBooks = [];
        } else {
          allBooks = Array.isArray(data) ? data : [];
        }
      } catch (e) { allBooks = []; }
      renderBooks();
      renderPageBookSelect();
    }

    function renderBooks() {
      const el = document.getElementById('booksList');
      if (!allBooks.length) { el.innerHTML = '<p style="color:var(--muted);">No volumes created yet.</p>'; return; }
      el.innerHTML = allBooks.map(function(b) {
        const count = (b.pages || []).length;
        return '<div class="row-item">' +
          '<div><strong>' + esc(b.name) + '</strong> ' +
            '<span class="badge ' + (b.published ? 'badge-live' : 'badge-draft') + '">' + (b.published ? 'Published' : 'Draft') + '</span>' +
            '<div style="font-size:0.82rem; color:var(--muted);">' + count + ' page' + (count === 1 ? '' : 's') + '</div>' +
          '</div>' +
          '<div style="display:flex; gap:0.45rem; flex-wrap:wrap;">' +
            '<button class="btn btn-sm" onclick="togglePublish(\\'' + b.id + '\\')">' + (b.published ? 'Unpublish' : 'Publish') + '</button>' +
            '<button class="btn btn-sm" onclick="openPagesForBook(\\'' + b.id + '\\')">Edit Pages</button>' +
            '<button class="btn btn-danger btn-sm" onclick="deleteBook(\\'' + b.id + '\\')">Delete</button>' +
          '</div>' +
        '</div>';
      }).join('');
    }

    async function createBook() {
      if (!(await forceRoleCheck(true))) return;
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
      if (!(await forceRoleCheck(true))) return;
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
      if (!(await forceRoleCheck(true))) return;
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
      if (current && allBooks.some(function(b) { return String(b.id) === String(current); })) sel.value = current;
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
          '<div style="display:flex; align-items:center; gap:0.75rem; min-width:0;">' + thumb +
            '<div style="min-width:0;"><strong>' + esc(p.title || 'Page ' + (idx + 1)) + '</strong>' +
              '<div style="font-size:0.78rem; color:var(--muted);">' + (isTitle ? 'Title Page' : 'Image Page') + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex; gap:0.4rem; flex-shrink:0;">' +
            '<button class="btn btn-sm" onclick="editPage(\\'' + book.id + '\\', ' + idx + ')">Edit</button>' +
            '<button class="btn btn-danger btn-sm" onclick="deletePage(\\'' + book.id + '\\', ' + idx + ')">Delete</button>' +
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
      if (!(await forceRoleCheck(true))) return;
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
      if (!(await forceRoleCheck(true))) return;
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
      if (editPageIndex !== null) updatedPages[editPageIndex] = pageObj;
      else updatedPages.push(pageObj);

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
      if (!(await forceRoleCheck(true))) return;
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
      el.textContent = 'Testing...'; el.style.color = 'var(--muted)';
      try {
        const res = await fetch('/api/admin/books', { cache: 'no-store' });
        const data = await res.json();
        if (res.ok && Array.isArray(data)) {
          el.textContent = 'Connected (' + data.length + ' volumes)'; el.style.color = 'var(--ok)';
        } else {
          el.textContent = 'Error: ' + (data.error || res.status); el.style.color = 'var(--danger)';
        }
      } catch (e) { el.textContent = 'Connection failed'; el.style.color = 'var(--danger)'; }
    }

    loadBooks();
    loadSubmissions();
    loadPersonnel();
    renderLiveRoles(latestAuth);
  </script>
</body>
</html>`;
}

// ---------- Router ----------

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    const CLIENT_ID = env.DISCORD_CLIENT_ID;
    const CLIENT_SECRET = env.DISCORD_CLIENT_SECRET;
    const REDIRECT_URI = env.DISCORD_REDIRECT_URI;

    // --- Auth ---
    if (path === "/api/auth/login") {
      const authUrl = new URL("https://discord.com/api/oauth2/authorize");
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "identify guilds.members.read");
      authUrl.searchParams.set("state", crypto.randomUUID());
      return Response.redirect(authUrl.toString(), 302);
    }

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
      const res = new Response(null, { status: 302, headers: { Location: "/admin" } });
      res.headers.set("Set-Cookie", `no2_session=${tokenData.access_token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`);
      return res;
    }

    if (path === "/api/auth/logout" || path === "/logout") {
      const res = new Response(null, { status: 302, headers: { Location: "/" } });
      res.headers.set("Set-Cookie", "no2_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
      return res;
    }

    if (path === "/api/me") {
      const auth = await getAuthState(request, env);
      return json(auth);
    }

    // --- Public: Books ---
    if (path === "/api/books" && method === "GET") {
      const result = await sbFetch(env, "books?select=*&published=eq.true&order=created_at.asc");
      if (!result.ok) return json({ error: "Could not load books" }, 500);
      const books = (Array.isArray(result.data) ? result.data : []).map((b) => ({
        id: b.id, name: b.name, published: true,
        pages: Array.isArray(b.pages) ? b.pages : [],
      }));
      return json(books);
    }

    // --- Public: Submit Work ---
    if (path === "/api/submit" && method === "POST") {
      try {
        const form = await request.formData();
        const submitterName = String(form.get("submitterName") || "").trim();
        const wing = String(form.get("wing") || "ELW").trim();
        const submitType = String(form.get("submitType") || "PHOTOGRAPH").trim();
        if (!submitterName) return json({ error: "Name required" }, 400);
        if (!WINGS.includes(wing)) return json({ error: "Invalid wing" }, 400);

        let mediaUrl = String(form.get("mediaUrl") || "").trim();
        const file = form.get("image");
        if (!mediaUrl && file && typeof file !== "string") {
          const fd = new FormData();
          fd.append("image", file);
          const key = env.IMGBB_API_KEY || DEFAULT_IMGBB_KEY;
          const up = await fetch(`https://api.imgbb.com/1/upload?key=${key}`, { method: "POST", body: fd });
          const data = await up.json();
          if (!data.success) return json({ error: "Image upload failed" }, 500);
          mediaUrl = data.data.url;
        }
        if (!mediaUrl) return json({ error: "Provide an image or URL" }, 400);

        const auth = await getAuthState(request, env);
        const submitterDiscordId =
          auth.authenticated && auth.user?.id
            ? auth.user.id
            : String(form.get("submitterDiscordId") || "").trim();

        const result = await sbFetch(env, "submissions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({
            submitter_name: submitterName,
            submitter_discord_id: submitterDiscordId,
            wing,
            submit_type: submitType,
            submitter_role: String(form.get("submitterRole") || "PERSONNEL"),
            credit_name: String(form.get("creditName") || ""),
            media_url: mediaUrl,
            notes: String(form.get("notes") || ""),
            status: "PENDING",
            points_awarded: 0,
          }),
        });

        if (!result.ok) {
          return json({ error: "Database error — run Database Setup SQL once." }, 500);
        }
        return json({ ok: true }, 201);
      } catch (e) {
        return json({ error: "Submission error" }, 500);
      }
    }

    // --- Admin: Submissions ---
    if (path === "/api/admin/submissions" && method === "GET") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const result = await sbFetch(env, "submissions?select=*&order=created_at.desc");
      if (!result.ok) return json({ error: "Could not load submissions. Run Database Setup SQL." }, 500);
      return json(Array.isArray(result.data) ? result.data : []);
    }

    if (path.startsWith("/api/admin/submissions/") && method === "PUT") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const id = decodeURIComponent(path.slice("/api/admin/submissions/".length));
      const body = await request.json().catch(() => ({}));
      const status = body.status === "APPROVED" ? "APPROVED" : "DENIED";
      const points = Math.max(0, Math.min(50, parseInt(body.pointsAwarded || 0, 10) || 0));
      const result = await sbFetch(env, `submissions?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({
          status,
          points_awarded: status === "APPROVED" ? points : 0,
          reviewed_by: check.auth.user?.username || "Officer",
          reviewed_at: new Date().toISOString(),
        }),
      });
      if (!result.ok) return json({ error: "Failed to update submission" }, 500);
      return json({ ok: true });
    }

    // --- Admin: Personnel ---
    if (path === "/api/admin/personnel" && method === "GET") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const result = await sbFetch(env, "personnel?select=*&order(name.asc)");
      if (!result.ok) return json({ error: "Could not load personnel. Run Database Setup SQL." }, 500);
      return json(Array.isArray(result.data) ? result.data : []);
    }

    if (path === "/api/admin/personnel" && method === "POST") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      if (!name) return json({ error: "Name required" }, 400);
      const result = await sbFetch(env, "personnel", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({
          name,
          discord_id: String(body.discord_id || ""),
          wings: String(body.wings || "ELW"),
          roles: String(body.roles || "PHOTOGRAPHER"),
          strikes: Math.max(0, Math.min(2, parseInt(body.strikes || 0, 10) || 0)),
          loa_active: false,
          loa_exempt: false,
          transfer_status: "NONE",
          updated_at: new Date().toISOString(),
        }),
      });
      if (!result.ok) return json({ error: "Database insert failed" }, 500);
      return json(Array.isArray(result.data) ? result.data[0] : result.data, 201);
    }

    if (path.startsWith("/api/admin/personnel/") && method === "PUT") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const id = decodeURIComponent(path.slice("/api/admin/personnel/".length));
      const body = await request.json().catch(() => ({}));
      const patch = { updated_at: new Date().toISOString() };
      if (typeof body.name === "string") patch.name = body.name.trim();
      if (typeof body.wings === "string") patch.wings = body.wings;
      if (typeof body.roles === "string") patch.roles = body.roles;
      if (typeof body.strikes === "number") patch.strikes = Math.max(0, Math.min(2, body.strikes));
      if (typeof body.loa_active === "boolean") patch.loa_active = body.loa_active;
      if (typeof body.loa_start === "string") patch.loa_start = body.loa_start;
      if (typeof body.loa_return === "string") patch.loa_return = body.loa_return;
      if (typeof body.loa_exempt === "boolean") patch.loa_exempt = body.loa_exempt;
      if (typeof body.transfer_from === "string") patch.transfer_from = body.transfer_from;
      if (typeof body.transfer_to === "string") patch.transfer_to = body.transfer_to;
      if (typeof body.transfer_rowifi_done === "boolean") patch.transfer_rowifi_done = body.transfer_rowifi_done;
      if (typeof body.transfer_status === "string") patch.transfer_status = body.transfer_status;

      const result = await sbFetch(env, `personnel?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(patch),
      });
      if (!result.ok) return json({ error: "Database update failed" }, 500);
      return json(Array.isArray(result.data) ? result.data[0] : result.data);
    }

    if (path.startsWith("/api/admin/personnel/") && method === "DELETE") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const id = decodeURIComponent(path.slice("/api/admin/personnel/".length));
      const result = await sbFetch(env, `personnel?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!result.ok) return json({ error: "Database delete failed" }, 500);
      return json({ ok: true });
    }

    // --- Admin: Books ---
    if (path === "/api/admin/books" && method === "GET") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const result = await sbFetch(env, "books?select=*&order=created_at.asc");
      if (!result.ok) return json({ error: "Supabase error (" + result.status + "). Run Database Setup SQL." }, 500);
      return json(Array.isArray(result.data) ? result.data : []);
    }

    if (path === "/api/admin/books" && method === "POST") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      if (!name) return json({ error: "Volume name is required" }, 400);
      const result = await sbFetch(env, "books", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ name, published: Boolean(body.published), pages: Array.isArray(body.pages) ? body.pages : [] }),
      });
      if (!result.ok) return json({ error: "Database insert failed. Check Database Setup." }, 500);
      return json(Array.isArray(result.data) ? result.data[0] : result.data, 201);
    }

    if (path.startsWith("/api/admin/books/") && method === "PUT") {
      const check = await requireOfficer(request, env);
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
        headers: { "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify(patch),
      });
      if (!result.ok) return json({ error: "Database update failed" }, 500);
      return json(Array.isArray(result.data) ? result.data[0] : result.data);
    }

    if (path.startsWith("/api/admin/books/") && method === "DELETE") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const id = decodeURIComponent(path.slice("/api/admin/books/".length));
      const result = await sbFetch(env, `books?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      if (!result.ok) return json({ error: "Database delete failed" }, 500);
      return json({ ok: true });
    }

    // --- Admin: Upload ---
    if (path === "/api/admin/upload" && method === "POST") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      try {
        const incoming = await request.formData();
        const file = incoming.get("image");
        if (!file) return json({ error: "No file uploaded" }, 400);
        const fd = new FormData();
        fd.append("image", file);
        const key = env.IMGBB_API_KEY || DEFAULT_IMGBB_KEY;
        const up = await fetch(`https://api.imgbb.com/1/upload?key=${key}`, { method: "POST", body: fd });
        const data = await up.json();
        if (!data.success) return json({ error: "ImgBB upload failed" }, 500);
        return json({ url: data.data.url });
      } catch (e) {
        return json({ error: "Upload error" }, 500);
      }
    }

    // --- Pages ---
    if (path === "/") return html(homePage());
    if (path === "/handbook" || path === "/info" || path === "/rules") return html(handbookPage());
    if (path === "/media-book" || path === "/book") return html(mediaBookPage());
    if (path === "/submit") return html(submitPage());
    if (path === "/admin" || path === "/studio") {
      const auth = await getAuthState(request, env);
      return html(adminPage(auth));
    }

    return new Response("Not Found", { status: 404 });
  },
};
