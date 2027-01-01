// ============================================================
// NO.2 GROUP MEDIA TEAM — CLOUDFLARE WORKER
// Auth-Gated Portal: Login Gate + Submit Page + Officer Studio
// ============================================================

const LOGO_URL = "https://i.ibb.co/GfMrmWGY/Media-Team-Logo.png";
const DEFAULT_GUILD_ID = "1429761088601194518";

const ROLE_IDS = {
  MEDIA_SUPERVISOR: "1547662200104292402",
  MEDIA_DIRECTOR: "1547662200104292402",
  ASST_MEDIA_DIRECTOR: "1462449464374460650",
  MEDIA_OFFICER: "1512548265617391666",
  DEPUTY_MEDIA_OFFICER: "1539548965064802366",
  DIRECTORSHIP: "1429762866302681098",
};

const OFFICER_ROLE_IDS = Array.from(new Set([
  ROLE_IDS.MEDIA_SUPERVISOR,
  ROLE_IDS.MEDIA_DIRECTOR,
  ROLE_IDS.ASST_MEDIA_DIRECTOR,
  ROLE_IDS.MEDIA_OFFICER,
  ROLE_IDS.DEPUTY_MEDIA_OFFICER,
  ROLE_IDS.DIRECTORSHIP,
].filter(Boolean)));

const ALL_WINGS_ROLES = [
  ROLE_IDS.MEDIA_SUPERVISOR,
  ROLE_IDS.MEDIA_DIRECTOR,
  ROLE_IDS.ASST_MEDIA_DIRECTOR,
  ROLE_IDS.DIRECTORSHIP,
];

const WINGS = ["ELW", "JHC", "AMW"];

const DEFAULT_SUPABASE_URL = "https://boweiskkzqenllfjegby.supabase.co";
const DEFAULT_SUPABASE_KEY = "sb_publishable_Gu6f9RfESd4mr7AjcU3ZyA_xnJsgIQo";
const DEFAULT_IMGBB_KEY = "7f7b8cdbbdec50da36620b16c4addeba";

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
  const found = raw.split(";").map(c => c.trim()).find(c => c.startsWith(name + "="));
  return found ? found.slice(name.length + 1).trim() : null;
}

function roleLabel(roleId) {
  for (const [k, v] of Object.entries(ROLE_IDS)) {
    if (v && v === roleId) return k.replace(/_/g, " ");
  }
  return "Team Role";
}

function splitList(value) {
  return String(value || "").split(",").map(s => s.trim().toUpperCase()).filter(Boolean);
}

function resolveGuildId(env) {
  const raw = String(env.GUILD_ID || "").trim();
  if (/^\d{17,20}$/.test(raw)) return raw;
  return DEFAULT_GUILD_ID;
}

// ---------- Discord ----------
async function discordMemberFromToken(accessToken, guildId) {
  const clean = String(accessToken || "").trim();
  if (!clean) return { error: "no_token", status: 401 };
  try {
    const url = `https://discord.com/api/v10/users/@me/guilds/${guildId}/member`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${clean}`,
        "Cache-Control": "no-cache",
      },
      cf: { cacheTtl: 0 },
    });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }

    if (!res.ok) {
      return {
        error: res.status === 404 ? "not_in_server" : res.status === 401 ? "invalid_token" : res.status === 403 ? "missing_scope" : "discord_error",
        status: res.status,
        body,
      };
    }
    return { member: body };
  } catch (e) {
    return { error: "network_error", status: 500, body: String(e) };
  }
}

// ---------- Supabase ----------
function sbConfig(env) {
  const url = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;
  return { url, key };
}

async function sbFetch(env, path, options = {}) {
  try {
    const { url, key } = sbConfig(env);
    const res = await fetch(`${url}/rest/v1/${path}`, {
      ...options,
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        ...(options.headers || {}),
      },
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return res.ok
      ? { ok: true, status: res.status, data }
      : { ok: false, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 500, data: null };
  }
}

async function getPersonnelByDiscordId(env, discordId) {
  if (!discordId) return null;
  const res = await sbFetch(env, `personnel?discord_id=eq.${encodeURIComponent(discordId)}&select=*`);
  if (res.ok && Array.isArray(res.data) && res.data.length) return res.data[0];
  return null;
}

// ---------- Auth State ----------
async function getAuthState(request, env) {
  const token = getCookie(request, "no2_session");
  if (!token) {
    return { authenticated: false, inServer: false, isOfficer: false, isTeam: false, isUploader: false };
  }

  const guildId = resolveGuildId(env);
  let result = await discordMemberFromToken(token, guildId);

  // Fallback to DEFAULT_GUILD_ID if custom env GUILD_ID failed with 404
  if (result.error && result.status === 404 && guildId !== DEFAULT_GUILD_ID) {
    guildId = DEFAULT_GUILD_ID;
    result = await discordMemberFromToken(token, guildId);
  }

  if (result.error) {
    if (result.status === 401 || result.status === 400) {
      return { authenticated: false, inServer: false, isOfficer: false, isTeam: false, isUploader: false, error: "token_expired" };
    }
    return {
      authenticated: true,
      inServer: false,
      isOfficer: false,
      isTeam: false,
      isUploader: false,
      error: result.error,
      errorStatus: result.status,
      checkedGuildId: guildId,
      checkedAt: new Date().toISOString(),
    };
  }

  const roles = result.member.roles || [];
  const matchedOfficerRoles = roles.filter(r => OFFICER_ROLE_IDS.includes(r));
  const isOfficer = matchedOfficerRoles.length > 0;
  const u = result.member.user || {};
  const personnel = await getPersonnelByDiscordId(env, u.id);

  const isUploader = !!(personnel && personnel.is_uploader);
  const teamRoleIds = [env.SENIOR_ROLE_ID, env.EDITOR_ROLE_ID, env.PHOTOGRAPHER_ROLE_ID].filter(Boolean);
  const isTeam = isOfficer || !!personnel || roles.some(r => teamRoleIds.includes(r));

  const primaryOfficer =
    matchedOfficerRoles.find(r => r === ROLE_IDS.MEDIA_SUPERVISOR || r === ROLE_IDS.MEDIA_DIRECTOR) ||
    matchedOfficerRoles.find(r => r === ROLE_IDS.DIRECTORSHIP) ||
    matchedOfficerRoles.find(r => r === ROLE_IDS.ASST_MEDIA_DIRECTOR) ||
    matchedOfficerRoles.find(r => r === ROLE_IDS.MEDIA_OFFICER) ||
    matchedOfficerRoles.find(r => r === ROLE_IDS.DEPUTY_MEDIA_OFFICER) ||
    matchedOfficerRoles[0] || null;

  return {
    authenticated: true,
    inServer: true,
    isOfficer,
    isTeam,
    isUploader,
    matchedOfficerRoles,
    canSeeAllWings: matchedOfficerRoles.some(r => ALL_WINGS_ROLES.includes(r)),
    primaryOfficerRole: primaryOfficer,
    primaryOfficerLabel: primaryOfficer ? roleLabel(primaryOfficer) : null,
    roles,
    personnel,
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
  return auth.authenticated && auth.isOfficer ? { ok: true, auth } : { ok: false, auth };
}

async function requireUploaderOrOfficer(request, env) {
  const auth = await getAuthState(request, env);
  return auth.authenticated && (auth.isUploader || auth.isOfficer) ? { ok: true, auth } : { ok: false, auth };
}

// ---------- Shared Styles ----------
function publicStyles() {
  return `<style>
    :root{--brand:#7bb2d6;--brand-dark:#4e89b0;--brand-deep:#28546f;--brand-soft:#eef6fb;--surface:#fff;--bg:#f5f8fc;--text:#152331;--muted:#5d7082;--border:#d9e6f2;--danger:#b42318;--danger-soft:#fef3f2;--ok:#166534;--ok-soft:#dcfce7;--warn:#92400e;--warn-soft:#fef3c7;--shadow:0 10px 30px rgba(21,35,49,.06)}
    *{box-sizing:border-box}html,body{margin:0;padding:0}body{font-family:'Inter',-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:var(--bg);color:var(--text);line-height:1.55;min-height:100dvh;display:flex;flex-direction:column}a{color:inherit}
    .wrap{width:100%;max-width:1120px;margin:0 auto;padding:0 1.25rem}
    .site-header{position:sticky;top:0;z-index:50;background:rgba(255,255,255,.94);backdrop-filter:blur(10px);border-bottom:1px solid var(--border)}
    .header-inner{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.85rem 0;flex-wrap:wrap}
    .brand{display:flex;align-items:center;gap:.75rem;text-decoration:none}.brand img{height:42px;width:auto;display:block}.brand-text{display:flex;flex-direction:column;line-height:1.15}.brand-title{font-weight:800;font-size:1rem;letter-spacing:.04em;text-transform:uppercase}.brand-sub{font-size:.7rem;font-weight:700;color:var(--brand-dark);letter-spacing:.12em;text-transform:uppercase}
    .nav{display:flex;align-items:center;gap:.35rem;flex-wrap:wrap}.nav a{text-decoration:none;font-weight:600;font-size:.92rem;padding:.45rem .8rem;border-radius:8px;color:var(--muted)}.nav a:hover{color:var(--text);background:var(--brand-soft)}.nav a.active{color:var(--brand-deep);background:var(--brand-soft);font-weight:700}
    .btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;padding:.7rem 1.3rem;border-radius:9px;border:1px solid var(--border);background:var(--surface);color:var(--text);font-weight:700;font-size:.9rem;text-decoration:none;cursor:pointer}.btn:hover{background:#f1f6fb}.btn-primary{background:var(--brand);border-color:var(--brand);color:#0c2233}.btn-primary:hover{background:var(--brand-dark);color:#fff}.btn-ok{background:var(--ok-soft);border-color:#bbf7d0;color:var(--ok)}.btn-danger{background:var(--danger-soft);border-color:#fecdca;color:var(--danger)}.btn-sm{padding:.4rem .75rem;font-size:.78rem}.btn:disabled{opacity:.4;cursor:not-allowed}
    .grid-3{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:1rem}.grid-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:1.2rem}
    .card{background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:1.5rem;box-shadow:var(--shadow)}
    .wing-badge{display:inline-block;padding:.2rem .65rem;border-radius:999px;font-size:.74rem;font-weight:800;background:var(--brand-soft);color:var(--brand-deep);border:1px solid var(--border)}
    .badge{display:inline-block;padding:.18rem .55rem;border-radius:999px;font-size:.72rem;font-weight:800;text-transform:uppercase}.badge-live{background:var(--ok-soft);color:var(--ok)}.badge-info{background:#e0f2fe;color:#075985}.badge-warn{background:var(--warn-soft);color:var(--warn)}.badge-danger{background:var(--danger-soft);color:var(--danger)}
    .site-footer{margin-top:auto;border-top:1px solid var(--border);background:var(--surface);padding:1.35rem 0;color:var(--muted);font-size:.85rem}.footer-inner{display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap}
    label{display:block;font-size:.82rem;font-weight:700;margin-bottom:.35rem}input[type="text"],input[type="url"],input[type="number"],select,textarea{width:100%;padding:.68rem .85rem;border:1px solid var(--border);border-radius:8px;font-family:inherit;font-size:.92rem;background:#fff;color:var(--text)}.field{margin-bottom:1rem}
    .checkbox-row{display:flex;align-items:flex-start;gap:.55rem;margin-bottom:.55rem;font-size:.9rem}.checkbox-row input{margin-top:.2rem}
    .toast{position:fixed;top:1rem;right:1rem;z-index:3000;padding:.75rem 1.1rem;border-radius:10px;font-weight:700;font-size:.88rem;display:none;max-width:360px}.toast.show{display:block}.toast.ok{background:var(--ok);color:#fff}.toast.err{background:var(--danger);color:#fff}
    .row-item{display:flex;justify-content:space-between;align-items:center;gap:.75rem;padding:.85rem 0;border-bottom:1px solid var(--border);flex-wrap:wrap}.row-item:last-child{border-bottom:none}
    .thumb{width:96px;height:64px;border-radius:8px;object-fit:cover;border:1px solid var(--border);background:var(--brand-soft);display:flex;align-items:center;justify-content:center;font-size:.65rem;font-weight:800;color:var(--brand-deep);flex-shrink:0;cursor:pointer}
    .filter-bar{display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:.85rem}
    .filter-btn{padding:.35rem .75rem;border-radius:999px;border:1px solid var(--border);background:#fff;font-size:.78rem;font-weight:700;cursor:pointer;color:var(--muted)}
    .filter-btn.active{background:var(--brand-deep);color:#fff;border-color:var(--brand-deep)}
  </style>`;
}

function pageShell(title, body, auth, active) {
  const canOfficer = auth && auth.authenticated && (auth.isOfficer || auth.isUploader);
  const nav = auth && auth.authenticated
    ? `<nav class="nav">
         <a href="/submit" class="${active === "submit" ? "active" : ""}">Submit Media</a>
         ${canOfficer ? `<a href="/admin" class="${active === "officer" ? "active" : ""}">Officer Studio</a>` : ""}
         <a href="/api/auth/logout" style="color:var(--danger);">Log Out</a>
       </nav>`
    : "";
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} — No.2 Group Media</title><link rel="icon" href="${LOGO_URL}" type="image/png"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">${publicStyles()}</head><body>
    <header class="site-header"><div class="wrap header-inner">
      <a class="brand" href="/"><img src="${LOGO_URL}" alt="Logo"><div class="brand-text"><span class="brand-title">No.2 Group Media</span><span class="brand-sub">Media Team Portal</span></div></a>
      ${nav}
    </div></header>
    ${body}
    <footer class="site-footer"><div class="wrap footer-inner"><span>&copy; ${new Date().getFullYear()} No.2 Group Media Team</span><span>Authorized Team Members Only</span></div></footer>
  </body></html>`;
}

// ---------- Logged-Out Gate Screen ----------
function loginGatePage(reason = "") {
  const body = `<main class="wrap" style="flex:1;display:flex;align-items:center;justify-content:center;padding:2.5rem 1rem;">
    <div style="max-width:520px;width:100%;background:#fff;border:1px solid var(--border);border-radius:18px;padding:2.5rem 2rem;text-align:center;box-shadow:var(--shadow);">
      <img src="${LOGO_URL}" alt="Logo" style="height:84px;margin-bottom:1rem;">
      <span class="wing-badge" style="margin-bottom:.75rem;">Restricted Team Portal</span>
      <h1 style="margin:.4rem 0 .65rem;font-size:1.65rem;">No.2 Group Media Team Portal</h1>
      <p style="margin:0 0 1.25rem;color:var(--muted);font-size:.96rem;">
        This is the <strong>No.2 Group Media Team portal</strong>. To access this, you must be an active member of the Media Team and verify your Discord account.
      </p>
      ${reason ? `<div style="background:var(--warn-soft);border:1px solid #fde68a;color:var(--warn);padding:.65rem .9rem;border-radius:10px;font-size:.85rem;margin-bottom:1.25rem;">${esc(reason)}</div>` : ""}
      <div class="grid-3" style="text-align:left;margin-bottom:1.6rem;">
        <div style="background:var(--brand-soft);padding:.85rem;border-radius:10px;">
          <strong style="font-size:.85rem;">Submit Quota</strong>
          <p style="margin:.2rem 0 0;font-size:.78rem;color:var(--muted);">Upload edited media and pick your editor, photographer and wing.</p>
        </div>
        <div style="background:var(--brand-soft);padding:.85rem;border-radius:10px;">
          <strong style="font-size:.85rem;">Officer Review</strong>
          <p style="margin:.2rem 0 0;font-size:.78rem;color:var(--muted);">Officers approve or deny submissions with reasons.</p>
        </div>
        <div style="background:var(--brand-soft);padding:.85rem;border-radius:10px;">
          <strong style="font-size:.85rem;">Uploader Queue</strong>
          <p style="margin:.2rem 0 0;font-size:.78rem;color:var(--muted);">Approved media is sent to RAF propaganda and marked sent.</p>
        </div>
      </div>
      <a href="/api/auth/login" class="btn btn-primary" style="width:100%;padding:.9rem 1.2rem;font-size:1rem;">Login with Discord</a>
      <p style="margin:1rem 0 0;font-size:.8rem;color:var(--muted);">You must be in the No.2 Group Discord server and have a Media Team role or roster entry.</p>
    </div>
  </main>`;
  return pageShell("Login Required", body, null, "");
}

function accessDeniedPage(auth, message) {
  const displayName = auth.user ? (auth.user.globalName || auth.user.username) : "Member";
  const avatarUrl = auth.user && auth.user.avatar
    ? `https://cdn.discordapp.com/avatars/${auth.user.id}/${auth.user.avatar}.png?size=128`
    : "https://cdn.discordapp.com/embed/avatars/0.png";
  const debug = auth.error ? `Discord status: ${auth.errorStatus || ""} (${auth.error}) • Checked guild: ${auth.checkedGuildId || DEFAULT_GUILD_ID}` : "";

  const body = `<main class="wrap" style="flex:1;display:flex;align-items:center;justify-content:center;padding:2.5rem 1rem;">
    <div style="max-width:520px;width:100%;background:#fff;border:1px solid var(--border);border-radius:18px;padding:2.2rem;text-align:center;box-shadow:var(--shadow);">
      <img src="${avatarUrl}" alt="Avatar" style="width:64px;height:64px;border-radius:50%;border:2px solid var(--brand);object-fit:cover;margin-bottom:.75rem;">
      <h1 style="margin:0 0 .4rem;font-size:1.45rem;color:var(--danger);">Access Restricted</h1>
      <p style="margin:0 0 1rem;color:var(--muted);font-size:.94rem;">${esc(message)}</p>
      ${auth.user ? `<p style="margin:0 0 .5rem;font-size:.82rem;color:var(--muted);">Signed in as <strong>${esc(displayName)}</strong> (${esc(auth.user.id)})</p>` : ""}
      ${debug ? `<p style="margin:0 0 1rem;font-size:.75rem;color:var(--muted);">${esc(debug)}</p>` : ""}
      <div style="background:var(--brand-soft);padding:.75rem;border-radius:10px;font-size:.82rem;color:var(--muted);margin-bottom:1.2rem;">
        If you recently changed your roles or rejoined the server, clear your session and log in again with Discord.
      </div>
      <div style="display:flex;gap:.6rem;justify-content:center;flex-wrap:wrap;">
        <a href="/api/auth/reauth" class="btn btn-primary">Re-login with Discord</a>
        <a href="/api/auth/logout" class="btn btn-danger">Log Out</a>
      </div>
    </div>
  </main>`;
  return pageShell("Access Restricted", body, auth, "");
}

// ---------- Submit Page ----------
function submitPage(auth) {
  const displayName = auth.user.globalName || auth.user.username;
  const body = `<main class="wrap" style="padding-bottom:3rem;max-width:880px;">
    <div style="margin:1.75rem 0 1.25rem;display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap;">
      <div>
        <h1 style="margin:0;font-size:1.75rem;">Submit Media</h1>
        <p style="margin:.25rem 0 0;color:var(--muted);">Logged in as <strong>${esc(displayName)}</strong>.</p>
      </div>
    </div>
    <div id="submitContent" class="card"><p style="color:var(--muted);">Loading your team record...</p></div>
    <div class="card" style="margin-top:1.25rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:.75rem;flex-wrap:wrap;margin-bottom:.75rem;">
        <h2 style="margin:0;font-size:1.15rem;">Your Recent Submissions</h2>
        <button class="btn btn-sm" onclick="loadMySubs()">Refresh</button>
      </div>
      <div class="filter-bar" id="myFilters">
        <button class="filter-btn active" data-f="ALL" onclick="setMyFilter('ALL',this)">All</button>
        <button class="filter-btn" data-f="PENDING_OFFICER" onclick="setMyFilter('PENDING_OFFICER',this)">Pending Officer</button>
        <button class="filter-btn" data-f="PENDING_UPLOAD" onclick="setMyFilter('PENDING_UPLOAD',this)">Approved</button>
        <button class="filter-btn" data-f="SENT" onclick="setMyFilter('SENT',this)">Sent</button>
        <button class="filter-btn" data-f="DENIED" onclick="setMyFilter('DENIED',this)">Denied</button>
      </div>
      <div id="mySubs"><p style="color:var(--muted);">Loading...</p></div>
    </div>
  </main>
  <script>
  (function(){
    let teamList=[],me=null,mySubsCache=[],myFilter='ALL';
    function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
    function toast(msg,ok){const t=document.createElement('div');t.className='toast show '+(ok?'ok':'err');t.textContent=msg;document.body.appendChild(t);setTimeout(()=>t.remove(),3200)}
    function statusBadge(st){
      if(st==='PENDING_OFFICER')return '<span class="badge badge-warn">Pending Officer</span>';
      if(st==='PENDING_UPLOAD')return '<span class="badge badge-info">Approved — Awaiting Upload</span>';
      if(st==='SENT')return '<span class="badge badge-live">Sent</span>';
      if(st==='DENIED')return '<span class="badge badge-danger">Denied</span>';
      return '<span class="badge">'+esc(st)+'</span>';
    }
    window.setMyFilter=function(f,btn){
      myFilter=f;
      document.querySelectorAll('#myFilters .filter-btn').forEach(b=>b.classList.toggle('active',b===btn));
      renderMySubs();
    };
    function renderMySubs(){
      const el=document.getElementById('mySubs');if(!el)return;
      const list=mySubsCache.filter(s=>myFilter==='ALL'||s.status===myFilter);
      if(!list.length){el.innerHTML='<p style="color:var(--muted);">No submissions found.</p>';return}
      el.innerHTML=list.map(s=>{
        const img=s.media_url?'<img class="thumb" src="'+esc(s.media_url)+'" onclick="window.open(this.src)">':'<div class="thumb">NO IMG</div>';
        let denial='';
        if(s.status==='DENIED'){
          const reasons=Array.isArray(s.denial_reasons)?s.denial_reasons:[];
          const parts=reasons.slice();if(s.denial_custom)parts.push(s.denial_custom);
          if(parts.length)denial='<div style="font-size:.8rem;color:var(--danger);margin-top:.25rem;">Reason: '+esc(parts.join('; '))+'</div>';
        }
        return '<div class="row-item"><div style="display:flex;gap:.75rem;align-items:center;flex:1;min-width:0;">'+img+
          '<div style="min-width:0;"><div><strong>'+esc(s.title||'Untitled')+'</strong> <span class="wing-badge">'+esc(s.wing)+'</span> '+statusBadge(s.status)+'</div>'+
          '<div style="font-size:.82rem;color:var(--muted);">Editor: '+esc(s.editor_name||s.editor_id||'—')+' &bull; Photographer: '+esc(s.photographer_name||'N/A')+' &bull; '+(s.created_at?new Date(s.created_at).toLocaleString('en-GB'):'')+'</div>'+denial+'</div></div></div>';
      }).join('');
    }
    window.loadMySubs=async function(){
      const el=document.getElementById('mySubs');if(!el)return;
      try{
        const r=await fetch('/api/my/submissions',{cache:'no-store'});
        const d=await r.json();mySubsCache=Array.isArray(d)?d:[];
        renderMySubs();
      }catch(e){el.innerHTML='<p style="color:var(--danger);">Failed to load submissions.</p>'}
    };
    function updatePreview(){
      const url=document.getElementById('sUrl').value.trim();
      const file=document.getElementById('sFile').files[0];
      const box=document.getElementById('imgPreview');
      const imgEl=document.getElementById('imgPreviewEl');
      if(file){imgEl.src=URL.createObjectURL(file);box.style.display='block'}
      else if(url){imgEl.src=url;box.style.display='block'}
      else{box.style.display='none'}
    }
    async function init(){
      try{
        const [meRes,teamRes]=await Promise.all([fetch('/api/me'),fetch('/api/team/list')]);
        me=await meRes.json();const team=await teamRes.json();teamList=Array.isArray(team)?team:[];
      }catch(e){}
      const box=document.getElementById('submitContent');
      if(!me||!me.authenticated){window.location.href='/api/auth/login';return}
      if(!me.isTeam){
        box.innerHTML='<h2 style="margin-top:0;color:var(--danger);">Not on the Media Team</h2><p style="color:var(--muted);">Your Discord account is not listed on the Media Team roster. Ask Directorship or a Media Officer to add you in the Studio.</p>';return;
      }
      const p=me.personnel||{};
      const myId=String(me.user.id);
      const myName=(me.user.globalName||me.user.username||'Member')+' (You)';
      const myRoles=String(p.roles||'').toUpperCase().split(',').map(x=>x.trim()).filter(Boolean);
      const myWings=String(p.wings||'').toUpperCase().split(',').map(x=>x.trim()).filter(Boolean);

      const editors=teamList.filter(x=>String(x.roles||'').toUpperCase().includes('EDITOR')&&x.discord_id);
      const photographers=teamList.filter(x=>String(x.roles||'').toUpperCase().includes('PHOTOGRAPHER')&&x.discord_id);

      const isMeEditor=me.isOfficer||myRoles.includes('EDITOR')||!teamList.length;
      const isMePhotographer=me.isOfficer||myRoles.includes('PHOTOGRAPHER');

      const editorList=editors.slice();
      if(isMeEditor&&!editorList.some(e=>String(e.discord_id)===myId)){
        editorList.unshift({discord_id:myId,name:myName});
      }
      const photoList=photographers.slice();
      if(isMePhotographer&&!photoList.some(e=>String(e.discord_id)===myId)){
        photoList.unshift({discord_id:myId,name:myName});
      }

      const editorOptions=editorList.map(e=>'<option value="'+esc(e.discord_id)+'">'+esc(e.name)+'</option>').join('');
      const photoOptions='<option value="">N/A</option>'+photoList.map(e=>'<option value="'+esc(e.discord_id)+'">'+esc(e.name)+'</option>').join('');

      let defaultEditor=isMeEditor?myId:(editorList[0]?editorList[0].discord_id:'');
      let defaultPhoto=(myRoles.includes('PHOTOGRAPHER')&&!myRoles.includes('EDITOR'))?myId:'';

      const canAllWings=me.isOfficer||myWings.length===0;
      const wingChoices=canAllWings?${JSON.stringify(WINGS)}:myWings;
      const wingField=wingChoices.length>1
        ?'<div class="field"><label>Submit for which Wing? *</label><select id="sWing">'+wingChoices.map(w=>'<option value="'+esc(w)+'">'+esc(w)+'</option>').join('')+'</select></div>'
        :'<input type="hidden" id="sWing" value="'+esc(wingChoices[0]||'ELW')+'">';

      box.innerHTML=
        '<h2 style="margin-top:0;">New Submission</h2>'+
        '<p style="color:var(--muted);font-size:.9rem;margin-top:0;">Team role: <strong>'+esc(p.roles||'N/A')+'</strong> &bull; Wing(s): <strong>'+esc(p.wings||'N/A')+'</strong></p>'+
        '<div class="field"><label>Title *</label><input type="text" id="sTitle" placeholder="e.g. RAF Parade Edit"></div>'+
        '<div class="grid-2">'+
          '<div class="field"><label>Upload Image *</label><input type="file" id="sFile" accept="image/*" onchange="updatePreview()"></div>'+
          '<div class="field"><label>Or Image URL</label><input type="url" id="sUrl" placeholder="https://i.ibb.co/..." oninput="updatePreview()"></div>'+
        '</div>'+
        '<div id="imgPreview" style="display:none;margin-bottom:1rem;"><label>Preview</label><img id="imgPreviewEl" src="" style="max-height:180px;border-radius:10px;border:1px solid var(--border);"></div>'+
        '<div class="grid-2">'+
          '<div class="field"><label>Who was the Editor? *</label><select id="sEditor"><option value="">-- Select Editor --</option>'+editorOptions+'</select></div>'+
          '<div class="field"><label>Who was the Photographer?</label><select id="sPhoto">'+photoOptions+'</select></div>'+
        '</div>'+
        wingField+
        '<button class="btn btn-primary" id="sBtn" onclick="doSubmit()">Submit for Officer Approval</button>';

      if(defaultEditor){const el=document.getElementById('sEditor');if(el)el.value=defaultEditor}
      if(defaultPhoto){const el=document.getElementById('sPhoto');if(el)el.value=defaultPhoto}
      window.updatePreview=updatePreview;
      loadMySubs();
    }
    window.doSubmit=async function(){
      const title=document.getElementById('sTitle').value.trim();
      const editorId=document.getElementById('sEditor').value;
      const photoId=document.getElementById('sPhoto').value;
      const wing=document.getElementById('sWing').value;
      const file=document.getElementById('sFile').files[0];
      const url=document.getElementById('sUrl').value.trim();
      if(!title)return toast('Enter a title',false);
      if(!editorId)return toast('Select the editor',false);
      if(!file&&!url)return toast('Upload an image or paste a URL',false);
      const btn=document.getElementById('sBtn');btn.disabled=true;btn.textContent='Submitting...';
      try{
        const fd=new FormData();fd.append('title',title);fd.append('editorId',editorId);fd.append('photographerId',photoId||'');fd.append('wing',wing);
        if(url)fd.append('mediaUrl',url);if(file)fd.append('image',file);
        const res=await fetch('/api/submit',{method:'POST',body:fd});
        const data=await res.json();
        if(!res.ok||data.error){toast(data.error||'Submit failed',false)}
        else{toast('Submitted for officer approval!',true);document.getElementById('sTitle').value='';document.getElementById('sUrl').value='';document.getElementById('sFile').value='';document.getElementById('imgPreview').style.display='none';loadMySubs();}
      }catch(e){toast('Submit error',false)}
      btn.disabled=false;btn.textContent='Submit for Officer Approval';
    };
    init();
  })();
  </script>`;
  return pageShell("Submit Media", body, auth, "submit");
}

// ---------- Officer / Uploader Studio ----------
function adminPage(auth) {
  if (!auth.isOfficer && !auth.isUploader) {
    const body = `<main class="wrap" style="padding:3rem 1rem;text-align:center;">
      <div class="card" style="max-width:480px;margin:0 auto;">
        <h1 style="color:var(--danger);">Access Restricted</h1>
        <p style="color:var(--muted);">You do not have an Officer, Director, or Uploader role.</p>
        <a href="/submit" class="btn btn-primary">Go to Submit Page</a>
      </div>
    </main>`;
    return pageShell("Access Restricted", body, auth, "");
  }
  const isOfficer = auth.isOfficer;
  const isUploader = auth.isUploader;
  const displayName = auth.user.globalName || auth.user.username;
  const avatarUrl = auth.user.avatar
    ? `https://cdn.discordapp.com/avatars/${auth.user.id}/${auth.user.avatar}.png?size=128`
    : "https://cdn.discordapp.com/embed/avatars/0.png";

  const body = `
  <div class="revoked-overlay" id="revokedOverlay"><div style="max-width:440px;background:#fff;border-radius:16px;padding:2rem;text-align:center;box-shadow:var(--shadow);"><h2 style="margin:0 0 .5rem;color:var(--danger);">Access Revoked</h2><p style="margin:0 0 1.25rem;color:var(--muted);">Your Discord roles no longer allow Studio access.</p><a href="/api/auth/reauth" class="btn btn-primary">Re-login</a></div></div>
  <div style="background:#fff;border-bottom:1px solid var(--border);padding:.75rem 0;">
    <div class="wrap" style="display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:.65rem;background:var(--brand-soft);border:1px solid var(--border);padding:.35rem .8rem .35rem .4rem;border-radius:999px;">
        <img src="${avatarUrl}" alt="Avatar" style="width:32px;height:32px;border-radius:50%;border:2px solid var(--brand);object-fit:cover;">
        <span style="font-weight:700;font-size:.88rem;">${esc(displayName)}</span>
      </div>
      <div style="display:flex;gap:.5rem;flex-wrap:wrap;">
        <button class="btn btn-sm" onclick="forceRoleCheck()">Refresh Roles</button>
        <a href="/submit" class="btn btn-sm">Submit Page</a>
        <a href="/api/auth/reauth" class="btn btn-sm">Re-login</a>
        <a href="/api/auth/logout" class="btn btn-danger btn-sm">Log Out</a>
      </div>
    </div>
  </div>
  <main class="wrap" style="padding-bottom:4rem;">
    <h1 style="margin:1.5rem 0 .2rem;font-size:1.7rem;">${isOfficer ? "Officer Studio" : "Uploader Portal"}</h1>
    <p style="margin:0;color:var(--muted);font-size:.9rem;">Live Discord role: <strong id="liveRoleLabel">${esc(auth.primaryOfficerLabel || (isUploader ? "Uploader" : "Member"))}</strong> &bull; Checked <span id="lastChecked">${new Date(auth.checkedAt).toLocaleTimeString()}</span></p>
    <div class="tabs" style="display:flex;gap:.4rem;margin:1.5rem 0;border-bottom:1px solid var(--border);padding-bottom:.75rem;flex-wrap:wrap;">
      ${isOfficer ? '<button class="btn btn-sm btn-primary" id="tabBtnSubmissions" onclick="switchTab(\'submissions\')">Submissions <span id="cntSubs"></span></button>' : ''}
      <button class="btn btn-sm ${!isOfficer ? "btn-primary" : ""}" id="tabBtnUploadQueue" onclick="switchTab('uploadQueue')">Upload Queue <span id="cntQueue"></span></button>
      ${isOfficer ? '<button class="btn btn-sm" id="tabBtnPersonnel" onclick="switchTab(\'personnel\')">Personnel</button>' : ''}
    </div>

    ${isOfficer ? `<div id="panelSubmissions" class="panel active"><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;"><div><h2 style="margin:0;font-size:1.15rem;">Submissions for Officer Review</h2><p style="margin:.2rem 0 0;color:var(--muted);font-size:.9rem;">Approve or deny team quota submissions.</p></div><button class="btn btn-sm" onclick="loadSubmissions()">Refresh</button></div><div class="filter-bar" id="subFilters" style="margin-top:.9rem;"><button class="filter-btn active" data-f="ALL" onclick="setSubFilter('ALL',this)">All</button><button class="filter-btn" data-f="PENDING_OFFICER" onclick="setSubFilter('PENDING_OFFICER',this)">Pending Officer</button><button class="filter-btn" data-f="PENDING_UPLOAD" onclick="setSubFilter('PENDING_UPLOAD',this)">Pending Upload</button><button class="filter-btn" data-f="SENT" onclick="setSubFilter('SENT',this)">Sent</button><button class="filter-btn" data-f="DENIED" onclick="setSubFilter('DENIED',this)">Denied</button></div><div id="submissionsList" style="margin-top:.75rem;"><p style="color:var(--muted);">Loading...</p></div></div></div>` : ""}

    <div id="panelUploadQueue" class="panel ${!isOfficer ? "active" : ""}"><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;"><div><h2 style="margin:0;font-size:1.15rem;">Upload Queue</h2><p style="margin:.2rem 0 0;color:var(--muted);font-size:.9rem;">Approved submissions waiting to be sent to the RAF propaganda channel.</p></div><button class="btn btn-sm" onclick="loadUploadQueue()">Refresh</button></div><div id="uploadQueueList" style="margin-top:1rem;"><p style="color:var(--muted);">Loading...</p></div></div></div>

    ${isOfficer ? `<div id="panelPersonnel" class="panel"><div class="card" style="margin-bottom:1.25rem;"><h2 style="margin:0 0 1rem;font-size:1.15rem;">Add / Update Team Member</h2><div class="grid-3"><div class="field"><label>Name *</label><input type="text" id="pName" placeholder="Discord username"></div><div class="field"><label>Discord ID</label><input type="text" id="pDiscordId" placeholder="1234567890"></div><div class="field"><label>Wings</label><select id="pWings"><option value="ELW">ELW</option><option value="JHC">JHC</option><option value="AMW">AMW</option><option value="ELW,JHC">ELW + JHC</option><option value="ELW,AMW">ELW + AMW</option><option value="JHC,AMW">JHC + AMW</option><option value="ELW,JHC,AMW">All Wings</option></select></div></div><div class="grid-3"><div class="field"><label>Roles</label><select id="pRoles"><option value="PHOTOGRAPHER">Photographer</option><option value="EDITOR">Editor</option><option value="PHOTOGRAPHER,EDITOR">Photographer + Editor</option><option value="SENIOR">Senior Personnel</option></select></div><div class="field"><label>Uploader?</label><select id="pUploader"><option value="false">No</option><option value="true">Yes — can upload for their wing(s)</option></select></div><div class="field" style="display:flex;align-items:flex-end;"><button class="btn btn-primary" style="width:100%;" onclick="savePersonnel()">Save Member</button></div></div></div><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem;"><h2 style="margin:0;font-size:1.15rem;">Personnel Roster</h2><button class="btn btn-sm" onclick="loadPersonnel()">Refresh</button></div><div id="personnelList"><p style="color:var(--muted);">Loading...</p></div></div></div>` : ""}
  </main>
  <div class="toast" id="toast"></div>
  <script>
    let denyTargetId=null,subsCache=[],subFilter='ALL';
    let latestAuth=${JSON.stringify({ isOfficer: auth.isOfficer, isUploader: auth.isUploader, roles: auth.roles })};
    function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
    function showToast(msg,ok){const t=document.getElementById('toast');if(!t)return;t.textContent=msg;t.className='toast show '+(ok?'ok':'err');setTimeout(()=>(t.className='toast'),3200)}
    function statusBadge(st){
      if(st==='PENDING_OFFICER')return '<span class="badge badge-warn">Pending Officer</span>';
      if(st==='PENDING_UPLOAD')return '<span class="badge badge-info">Pending Upload</span>';
      if(st==='SENT')return '<span class="badge badge-live">Sent</span>';
      if(st==='DENIED')return '<span class="badge badge-danger">Denied</span>';
      return '<span class="badge">'+esc(st)+'</span>';
    }
    async function forceRoleCheck(silent){
      try{
        const r=await fetch('/api/me?live=1',{cache:'no-store'});
        const me=await r.json();latestAuth=me;
        if(!me.authenticated||(!me.isOfficer&&!me.isUploader)){document.getElementById('revokedOverlay').classList.add('show');return false}
        const l=document.getElementById('liveRoleLabel');if(l)l.textContent=me.primaryOfficerLabel||(me.isUploader?'Uploader':'Member');
        const c=document.getElementById('lastChecked');if(c)c.textContent=new Date(me.checkedAt).toLocaleTimeString();
        return true;
      }catch(e){if(!silent)showToast('Role refresh failed',false);return false}
    }
    setInterval(()=>forceRoleCheck(true),15000);
    window.addEventListener('focus',()=>forceRoleCheck(true));
    window.switchTab=function(name){
      ['submissions','uploadQueue','personnel'].forEach(t=>{
        const p=document.getElementById('panel'+t[0].toUpperCase()+t.slice(1));
        const b=document.getElementById('tabBtn'+t[0].toUpperCase()+t.slice(1));
        if(p)p.classList.toggle('active',t===name);
        if(b){b.classList.toggle('btn-primary',t===name)}
      });
      if(name==='submissions')loadSubmissions();
      if(name==='uploadQueue')loadUploadQueue();
      if(name==='personnel')loadPersonnel();
    };
    window.setSubFilter=function(f,btn){
      subFilter=f;
      document.querySelectorAll('#subFilters .filter-btn').forEach(b=>b.classList.toggle('active',b===btn));
      renderSubmissions();
    };
    function renderSubmissions(){
      const el=document.getElementById('submissionsList');if(!el)return;
      const cnt=document.getElementById('cntSubs');if(cnt)cnt.textContent=subsCache.filter(s=>s.status==='PENDING_OFFICER').length?'('+subsCache.filter(s=>s.status==='PENDING_OFFICER').length+')':'';
      const list=subsCache.filter(s=>subFilter==='ALL'||s.status===subFilter);
      if(!list.length){el.innerHTML='<p style="color:var(--muted);">No submissions match this filter.</p>';return}
      el.innerHTML=list.map(s=>{
        const img=s.media_url?'<img class="thumb" src="'+esc(s.media_url)+'" onclick="window.open(this.src)">':'<div class="thumb">NO IMG</div>';
        let denial='';
        if(s.status==='DENIED'){
          const reasons=Array.isArray(s.denial_reasons)?s.denial_reasons:[];
          const parts=reasons.slice();if(s.denial_custom)parts.push(s.denial_custom);
          if(parts.length)denial='<div style="font-size:.8rem;color:var(--danger);">Reason: '+esc(parts.join('; '))+'</div>';
        }
        const actions=s.status==='PENDING_OFFICER'
          ?'<button class="btn btn-ok btn-sm" onclick="approveSubmission(\''+s.id+'\')">Approve</button><button class="btn btn-danger btn-sm" onclick="openDeny(\''+s.id+'\')">Deny</button>'
          :'';
        return '<div class="row-item"><div style="display:flex;gap:.75rem;align-items:center;flex:1;min-width:0;">'+img+
          '<div style="min-width:0;"><div><strong>'+esc(s.title||'Untitled')+'</strong> <span class="wing-badge">'+esc(s.wing)+'</span> '+statusBadge(s.status)+'</div>'+
          '<div style="font-size:.82rem;color:var(--muted);">Submitter: '+esc(s.submitter_name||'—')+' &bull; Editor: '+esc(s.editor_name||'—')+' &bull; Photographer: '+esc(s.photographer_name||'N/A')+' &bull; '+(s.created_at?new Date(s.created_at).toLocaleString('en-GB'):'')+'</div>'+denial+'</div></div>'+
          '<div style="display:flex;gap:.4rem;flex-wrap:wrap;">'+actions+'</div></div>';
      }).join('');
    }
    async function loadSubmissions(){
      const el=document.getElementById('submissionsList');if(!el)return;
      el.innerHTML='<p style="color:var(--muted);">Loading...</p>';
      try{
        const r=await fetch('/api/admin/submissions',{cache:'no-store'});
        const d=await r.json();
        if(!r.ok||d.error){el.innerHTML='<p style="color:var(--danger);">'+esc(d.error||'Failed')+'</p>';return}
        subsCache=Array.isArray(d)?d:[];
        renderSubmissions();
      }catch(e){el.innerHTML='<p style="color:var(--danger);">Error loading.</p>'}
    }
    window.approveSubmission=async function(id){
      if(!(await forceRoleCheck(true)))return;
      const r=await fetch('/api/admin/submissions/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'approve'})});
      const d=await r.json();
      if(!r.ok||d.error)return showToast(d.error||'Failed',false);
      showToast('Approved — sent to upload queue',true);loadSubmissions();loadUploadQueue();
    };
    window.openDeny=function(id){
      denyTargetId=id;
      let box=document.getElementById('denyBox');
      if(!box){
        const reasons=['Spelling/grammar mistakes','Unrelated to No.2 Group','Missing No.2 branding/logo','AI generated without approval','Low quality graphics / unwanted UI or cursor','Batch too small (min 2–3 photos)'];
        box=document.createElement('div');
        box.id='denyBox';
        box.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;z-index:4000;padding:1rem';
        box.innerHTML='<div style="background:#fff;border-radius:14px;padding:1.5rem;max-width:480px;width:100%;">'+
          '<h3 style="margin-top:0;">Deny Submission</h3>'+
          '<div id="denyReasons">'+reasons.map((x,i)=>'<div class="checkbox-row"><input type="checkbox" id="dr'+i+'" value="'+esc(x)+'"><label for="dr'+i+'">'+esc(x)+'</label></div>').join('')+'</div>'+
          '<div class="field"><label>Custom reason</label><input type="text" id="denyCustom" placeholder="Optional"></div>'+
          '<div style="display:flex;gap:.5rem;justify-content:flex-end;"><button class="btn" onclick="closeDeny()">Cancel</button><button class="btn btn-danger" onclick="confirmDeny()">Deny</button></div></div>';
        document.body.appendChild(box);
      }
      for(let i=0;i<6;i++){const el=document.getElementById('dr'+i);if(el)el.checked=false}
      const custom=document.getElementById('denyCustom');if(custom)custom.value='';
      box.style.display='flex';
    };
    window.closeDeny=function(){const b=document.getElementById('denyBox');if(b)b.style.display='none';denyTargetId=null};
    window.confirmDeny=async function(){
      if(!denyTargetId)return;
      if(!(await forceRoleCheck(true)))return;
      const reasons=[];
      for(let i=0;i<6;i++){const el=document.getElementById('dr'+i);if(el&&el.checked)reasons.push(el.value)}
      const custom=document.getElementById('denyCustom').value.trim();
      const r=await fetch('/api/admin/submissions/'+encodeURIComponent(denyTargetId),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'deny',denialReasons:reasons,denialCustom:custom})});
      const d=await r.json();
      if(!r.ok||d.error)return showToast(d.error||'Failed',false);
      showToast('Submission denied',true);closeDeny();loadSubmissions();
    };
    async function loadUploadQueue(){
      const el=document.getElementById('uploadQueueList');if(!el)return;
      el.innerHTML='<p style="color:var(--muted);">Loading...</p>';
      try{
        const r=await fetch('/api/uploader/queue',{cache:'no-store'});
        const d=await r.json();
        if(!r.ok||d.error){el.innerHTML='<p style="color:var(--danger);">'+esc(d.error||'Failed')+'</p>';return}
        const list=Array.isArray(d)?d:[];
        const cnt=document.getElementById('cntQueue');if(cnt)cnt.textContent=list.length?'('+list.length+')':'';
        if(!list.length){el.innerHTML='<p style="color:var(--muted);">No approved submissions waiting.</p>';return}
        el.innerHTML=list.map(s=>
          '<div class="row-item"><div style="display:flex;gap:.75rem;align-items:center;flex:1;min-width:0;">'+
          '<img class="thumb" src="'+esc(s.media_url)+'" onclick="window.open(this.src)">'+
          '<div style="min-width:0;"><div><strong>'+esc(s.title)+'</strong> <span class="wing-badge">'+esc(s.wing)+'</span></div>'+
          '<div style="font-size:.82rem;color:var(--muted);">Submitter: '+esc(s.submitter_name||'—')+' &bull; Editor: '+esc(s.editor_name||'—')+' &bull; Photographer: '+esc(s.photographer_name||'N/A')+'</div>'+
          '<div style="margin-top:.35rem;"><button class="btn btn-sm" onclick="copyUrl(\''+encodeURIComponent(s.media_url)+'\')">Copy Image URL</button></div></div></div>'+
          '<div style="display:flex;flex-direction:column;gap:.4rem;align-items:flex-end;">'+
          '<label class="checkbox-row"><input type="checkbox" id="conf'+s.id+'"> I confirm I have sent this to the RAF propaganda channel</label>'+
          '<button class="btn btn-primary btn-sm" onclick="markSent(\''+s.id+'\')">Mark as Sent</button>'+
          '</div></div>'
        ).join('');
      }catch(e){el.innerHTML='<p style="color:var(--danger);">Error loading.</p>'}
    }
    window.copyUrl=async function(enc){
      try{await navigator.clipboard.writeText(decodeURIComponent(enc));showToast('Image URL copied',true)}catch(e){showToast('Copy failed',false)}
    };
    window.markSent=async function(id){
      if(!(await forceRoleCheck(true)))return;
      const c=document.getElementById('conf'+id);
      if(!c||!c.checked)return showToast('Tick the confirmation checkbox first',false);
      const r=await fetch('/api/uploader/submissions/'+encodeURIComponent(id)+'/sent',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:true})});
      const d=await r.json();
      if(!r.ok||d.error)return showToast(d.error||'Failed',false);
      showToast('Marked as sent!',true);loadUploadQueue();
    };
    async function loadPersonnel(){
      const el=document.getElementById('personnelList');if(!el)return;
      el.innerHTML='<p style="color:var(--muted);">Loading...</p>';
      try{
        const r=await fetch('/api/admin/personnel',{cache:'no-store'});
        const d=await r.json();
        if(!r.ok||d.error){el.innerHTML='<p style="color:var(--danger);">'+esc(d.error||'Failed')+'</p>';return}
        const list=Array.isArray(d)?d:[];
        if(!list.length){el.innerHTML='<p style="color:var(--muted);">No personnel.</p>';return}
        el.innerHTML=list.map(p=>
          '<div class="row-item"><div><strong>'+esc(p.name)+'</strong> '+
          (p.discord_id?'<span style="font-size:.78rem;color:var(--muted);">('+esc(p.discord_id)+')</span>':'')+
          '<div style="font-size:.82rem;color:var(--muted);">Wings: '+esc(p.wings)+' &bull; Roles: '+esc(p.roles)+(p.is_uploader?' &bull; Uploader':'')+'</div></div>'+
          '<div style="display:flex;gap:.4rem;"><button class="btn btn-sm" onclick="editPersonnel(\''+encodeURIComponent(JSON.stringify(p))+'\')">Edit</button><button class="btn btn-danger btn-sm" onclick="deletePersonnel(\''+p.id+'\')">Remove</button></div></div>'
        ).join('');
      }catch(e){el.innerHTML='<p style="color:var(--danger);">Error loading.</p>'}
    }
    window.editPersonnel=function(enc){
      try{
        const p=JSON.parse(decodeURIComponent(enc));
        document.getElementById('pName').value=p.name||'';
        document.getElementById('pDiscordId').value=p.discord_id||'';
        document.getElementById('pWings').value=p.wings||'ELW';
        document.getElementById('pRoles').value=p.roles||'PHOTOGRAPHER';
        document.getElementById('pUploader').value=p.is_uploader?'true':'false';
        window.scrollTo({top:0,behavior:'smooth'});
      }catch(e){}
    };
    window.savePersonnel=async function(){
      if(!(await forceRoleCheck(true)))return;
      const payload={name:document.getElementById('pName').value.trim(),discord_id:document.getElementById('pDiscordId').value.trim(),wings:document.getElementById('pWings').value,roles:document.getElementById('pRoles').value,is_uploader:document.getElementById('pUploader').value==='true'};
      if(!payload.name)return showToast('Name required',false);
      const r=await fetch('/api/admin/personnel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const d=await r.json();
      if(!r.ok||d.error)return showToast(d.error||'Failed',false);
      showToast('Member saved',true);document.getElementById('pName').value='';document.getElementById('pDiscordId').value='';loadPersonnel();
    };
    window.deletePersonnel=async function(id){
      if(!(await forceRoleCheck(true)))return;
      if(!confirm('Remove this member?'))return;
      const r=await fetch('/api/admin/personnel/'+encodeURIComponent(id),{method:'DELETE'});
      if(!r.ok)return showToast('Failed',false);
      showToast('Removed',true);loadPersonnel();
    };
    if(${JSON.stringify(isOfficer)}){loadSubmissions();loadPersonnel()}
    loadUploadQueue();
  </script>`;

  return pageShell(isOfficer ? "Officer Studio" : "Uploader Portal", body, auth, "officer");
}

function friendlyErrorPage(err) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Error — No.2 Group Media</title>${publicStyles()}</head><body>
    <main class="wrap" style="flex:1;display:flex;align-items:center;justify-content:center;padding:2rem;">
      <div class="card" style="max-width:480px;text-align:center;">
        <h1 style="color:var(--danger);margin-top:0;">Something Went Wrong</h1>
        <p style="color:var(--muted);">The portal hit an unexpected error. Try refreshing or logging in again.</p>
        <pre style="text-align:left;background:#f1f5f9;padding:.75rem;border-radius:8px;font-size:.78rem;overflow:auto;">${esc(err && err.message ? err.message : String(err || "Unknown error"))}</pre>
        <div style="display:flex;gap:.6rem;justify-content:center;margin-top:1rem;">
          <a href="/" class="btn btn-primary">Home</a>
          <a href="/api/auth/reauth" class="btn">Re-login</a>
        </div>
      </div>
    </main>
  </body></html>`;
}

// ---------- Router ----------
export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      const path = url.pathname;
      const method = request.method;
      const CLIENT_ID = env.DISCORD_CLIENT_ID;
      const CLIENT_SECRET = env.DISCORD_CLIENT_SECRET;
      const REDIRECT_URI = env.DISCORD_REDIRECT_URI;

      // Force fresh login / re-auth
      if (path === "/api/auth/reauth") {
        if (!CLIENT_ID || !REDIRECT_URI) {
          return html(friendlyErrorPage("DISCORD_CLIENT_ID and DISCORD_REDIRECT_URI must be configured in Cloudflare Worker variables."), 500);
        }
        const state = crypto.randomUUID();
        const authUrl = new URL("https://discord.com/api/oauth2/authorize");
        authUrl.searchParams.set("client_id", CLIENT_ID);
        authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "identify guilds guilds.members.read");
        authUrl.searchParams.set("prompt", "consent");
        authUrl.searchParams.set("state", state);
        return new Response(null, {
          status: 302,
          headers: {
            Location: authUrl.toString(),
            "Set-Cookie": [
              `no2_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`,
              `no2_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`,
            ].join(", "),
          },
        });
      }

      // OAuth Login
      if (path === "/api/auth/login") {
        if (!CLIENT_ID || !REDIRECT_URI) {
          return html(friendlyErrorPage("DISCORD_CLIENT_ID and DISCORD_REDIRECT_URI must be configured in Cloudflare Worker variables."), 500);
        }
        const state = crypto.randomUUID();
        const authUrl = new URL("https://discord.com/api/oauth2/authorize");
        authUrl.searchParams.set("client_id", CLIENT_ID);
        authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
        authUrl.searchParams.set("response_type", "code");
        authUrl.searchParams.set("scope", "identify guilds guilds.members.read");
        authUrl.searchParams.set("prompt", "consent");
        authUrl.searchParams.set("state", state);
        return new Response(null, {
          status: 302,
          headers: {
            Location: authUrl.toString(),
            "Set-Cookie": `no2_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`,
          },
        });
      }

      // OAuth Callback
      if (path === "/api/auth/callback") {
        const code = url.searchParams.get("code");
        const state = url.searchParams.get("state");
        const savedState = getCookie(request, "no2_oauth_state");
        if (!code) return html(friendlyErrorPage("Missing OAuth code from Discord."), 400);
        if (!state || !savedState || state !== savedState) return html(friendlyErrorPage("Invalid OAuth state. Please try logging in again."), 400);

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
        if (!tokenRes.ok) return html(friendlyErrorPage("Discord token exchange failed. Check CLIENT_SECRET and REDIRECT_URI."), 500);
        const tokenData = await tokenRes.json();

        let dest = "/submit";
        const guildId = resolveGuildId(env);
        const memberRes = await discordMemberFromToken(tokenData.access_token, guildId);
        if (!memberRes.error) {
          const roles = memberRes.member.roles || [];
          const u = memberRes.member.user || {};
          const personnel = await getPersonnelByDiscordId(env, u.id);
          const isOfficer = roles.some(r => OFFICER_ROLE_IDS.includes(r));
          const isUploader = !!(personnel && personnel.is_uploader);
          if (isOfficer || isUploader) dest = "/admin";
        }

        return new Response(null, {
          status: 302,
          headers: {
            Location: dest,
            "Set-Cookie": `no2_session=${tokenData.access_token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`,
          },
        });
      }

      // Logout
      if (path === "/api/auth/logout" || path === "/logout") {
        return new Response(null, {
          status: 302,
          headers: {
            Location: "/",
            "Set-Cookie": "no2_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
          },
        });
      }

      if (path === "/api/me") {
        return json(await getAuthState(request, env));
      }

      // Secure team list endpoint
      if (path === "/api/team/list" && method === "GET") {
        const auth = await getAuthState(request, env);
        if (!auth.authenticated) return json({ error: "Unauthorized" }, 401);
        const res = await sbFetch(env, "personnel?select=id,name,discord_id,wings,roles,is_uploader&order(name.asc)");
        return json(res.ok && Array.isArray(res.data) ? res.data : []);
      }

      if (path === "/api/my/submissions" && method === "GET") {
        const auth = await getAuthState(request, env);
        if (!auth.authenticated) return json({ error: "Unauthorized" }, 401);
        const uid = auth.user.id;
        const res = await sbFetch(env, `submissions?or=(submitter_discord_id.eq.${uid},editor_id.eq.${uid})&select=*&order=created_at.desc&limit=25`);
        return json(res.ok && Array.isArray(res.data) ? res.data : []);
      }

      if (path === "/api/submit" && method === "POST") {
        const auth = await getAuthState(request, env);
        if (!auth.authenticated || !auth.isTeam) return json({ error: "Media Team members only" }, 403);
        try {
          const form = await request.formData();
          const title = String(form.get("title") || "").trim();
          const editorId = String(form.get("editorId") || "").trim();
          const photographerId = String(form.get("photographerId") || "").trim();
          const wing = String(form.get("wing") || "").trim().toUpperCase();
          let mediaUrl = String(form.get("mediaUrl") || "").trim();
          const file = form.get("image");

          if (!title || !editorId || !wing) return json({ error: "Title, Editor and Wing are required" }, 400);
          if (!WINGS.includes(wing)) return json({ error: "Invalid wing" }, 400);

          if (!auth.isOfficer && auth.personnel) {
            const myWings = splitList(auth.personnel.wings);
            if (myWings.length && !myWings.includes(wing)) return json({ error: "You cannot submit for this wing" }, 403);
          }

          const personnelRes = await sbFetch(env, "personnel?select=*");
          const personnel = personnelRes.ok && Array.isArray(personnelRes.data) ? personnelRes.data : [];

          const editor = personnel.find(p => String(p.discord_id) === editorId)
            || (editorId === String(auth.user.id) ? { discord_id: auth.user.id, name: auth.user.globalName || auth.user.username, roles: "EDITOR" } : null);

          if (!editor) return json({ error: "Editor not found in team list" }, 400);

          const photographer = photographerId
            ? (personnel.find(p => String(p.discord_id) === photographerId)
               || (photographerId === String(auth.user.id) ? { discord_id: auth.user.id, name: auth.user.globalName || auth.user.username, roles: "PHOTOGRAPHER" } : null))
            : null;
          if (photographerId && !photographer) return json({ error: "Photographer not found in team list" }, 400);

          if (!mediaUrl && file && typeof file !== "string") {
            const fd = new FormData();
            fd.append("image", file);
            const key = env.IMGBB_API_KEY || DEFAULT_IMGBB_KEY;
            const up = await fetch(`https://api.imgbb.com/1/upload?key=${key}`, { method: "POST", body: fd });
            const upData = await up.json();
            if (!upData.success) return json({ error: "Image upload failed" }, 500);
            mediaUrl = upData.data.url;
          }
          if (!mediaUrl) return json({ error: "Image is required" }, 400);

          const insert = await sbFetch(env, "submissions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Prefer: "return=representation" },
            body: JSON.stringify({
              title,
              media_url: mediaUrl,
              wing,
              submitter_discord_id: auth.user.id,
              submitter_name: auth.user.globalName || auth.user.username,
              editor_id: editorId,
              editor_name: editor.name,
              photographer_id: photographerId || null,
              photographer_name: photographer ? photographer.name : null,
              status: "PENDING_OFFICER",
              created_at: new Date().toISOString(),
            }),
          });
          if (!insert.ok) return json({ error: "Database error" }, 500);
          return json({ ok: true }, 201);
        } catch (e) {
          return json({ error: "Submit error" }, 500);
        }
      }

      if (path === "/api/admin/submissions" && method === "GET") {
        const check = await requireOfficer(request, env);
        if (!check.ok) return json({ error: "Unauthorized" }, 403);
        const res = await sbFetch(env, "submissions?select=*&order=created_at.desc");
        if (!res.ok) return json({ error: "DB error" }, 500);
        let list = Array.isArray(res.data) ? res.data : [];
        if (!check.auth.canSeeAllWings && check.auth.personnel) {
          const wings = splitList(check.auth.personnel.wings);
          if (wings.length) list = list.filter(s => wings.includes(String(s.wing || "").toUpperCase()));
        }
        return json(list);
      }

      if (path.startsWith("/api/admin/submissions/") && method === "PUT") {
        const check = await requireOfficer(request, env);
        if (!check.ok) return json({ error: "Unauthorized" }, 403);
        const id = decodeURIComponent(path.slice("/api/admin/submissions/".length));
        const body = await request.json().catch(() => ({}));

        const subRes = await sbFetch(env, `submissions?id=eq.${encodeURIComponent(id)}&select=*`);
        if (!subRes.ok || !Array.isArray(subRes.data) || !subRes.data.length) return json({ error: "Submission not found" }, 404);
        const sub = subRes.data[0];

        if (!check.auth.canSeeAllWings && check.auth.personnel) {
          const wings = splitList(check.auth.personnel.wings);
          if (wings.length && !wings.includes(String(sub.wing || "").toUpperCase())) return json({ error: "You cannot review this wing" }, 403);
        }

        const patch = { approved_by: check.auth.user.username, approved_at: new Date().toISOString() };
        if (body.action === "approve") {
          patch.status = "PENDING_UPLOAD";
        } else if (body.action === "deny") {
          patch.status = "DENIED";
          patch.denial_reasons = Array.isArray(body.denialReasons) ? body.denialReasons : [];
          patch.denial_custom = String(body.denialCustom || "");
        } else {
          return json({ error: "Invalid action" }, 400);
        }

        const res = await sbFetch(env, `submissions?id=eq.${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(patch),
        });
        if (!res.ok) return json({ error: "Update failed" }, 500);
        return json({ ok: true });
      }

      if (path === "/api/uploader/queue" && method === "GET") {
        const check = await requireUploaderOrOfficer(request, env);
        if (!check.ok) return json({ error: "Unauthorized" }, 403);
        const res = await sbFetch(env, "submissions?status=eq.PENDING_UPLOAD&select=*&order=created_at.asc");
        if (!res.ok) return json({ error: "DB error" }, 500);
        let list = Array.isArray(res.data) ? res.data : [];
        if (!check.auth.isOfficer && check.auth.personnel) {
          const wings = splitList(check.auth.personnel.wings);
          if (wings.length) list = list.filter(s => wings.includes(String(s.wing || "").toUpperCase()));
        }
        return json(list);
      }

      if (path.startsWith("/api/uploader/submissions/") && path.endsWith("/sent") && method === "PUT") {
        const check = await requireUploaderOrOfficer(request, env);
        if (!check.ok) return json({ error: "Unauthorized" }, 403);
        const id = decodeURIComponent(path.slice("/api/uploader/submissions/".length, -"/sent".length));
        const body = await request.json().catch(() => ({}));
        if (!body.confirmed) return json({ error: "Confirmation required" }, 400);

        const subRes = await sbFetch(env, `submissions?id=eq.${encodeURIComponent(id)}&select=*`);
        if (!subRes.ok || !Array.isArray(subRes.data) || !subRes.data.length) return json({ error: "Not found" }, 404);
        const sub = subRes.data[0];
        if (sub.status !== "PENDING_UPLOAD") return json({ error: "Not awaiting upload" }, 400);

        if (!check.auth.isOfficer && check.auth.personnel) {
          const wings = splitList(check.auth.personnel.wings);
          if (wings.length && !wings.includes(String(sub.wing || "").toUpperCase())) return json({ error: "You cannot upload for this wing" }, 403);
        }

        await sbFetch(env, `submissions?id=eq.${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "SENT",
            sent_by: check.auth.user.username,
            sent_at: new Date().toISOString(),
          }),
        });
        return json({ ok: true });
      }

      if (path === "/api/admin/personnel" && method === "GET") {
        const check = await requireOfficer(request, env);
        if (!check.ok) return json({ error: "Unauthorized" }, 403);
        const res = await sbFetch(env, "personnel?select=*&order(name.asc)");
        return json(res.ok && Array.isArray(res.data) ? res.data : []);
      }

      if (path === "/api/admin/personnel" && method === "POST") {
        const check = await requireOfficer(request, env);
        if (!check.ok) return json({ error: "Unauthorized" }, 403);
        const body = await request.json().catch(() => ({}));
        const name = String(body.name || "").trim();
        if (!name) return json({ error: "Name required" }, 400);

        const discordId = String(body.discord_id || "").trim() || null;
        const data = {
          name,
          discord_id: discordId,
          wings: String(body.wings || "ELW").toUpperCase(),
          roles: String(body.roles || "PHOTOGRAPHER").toUpperCase(),
          is_uploader: !!body.is_uploader,
          updated_at: new Date().toISOString(),
        };

        let existing = null;
        if (discordId) existing = await getPersonnelByDiscordId(env, discordId);

        if (existing) {
          const res = await sbFetch(env, `personnel?id=eq.${encodeURIComponent(existing.id)}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json", Prefer: "return=representation" },
            body: JSON.stringify(data),
          });
          if (!res.ok) return json({ error: "Update failed" }, 500);
          return json({ ok: true, updated: true });
        }

        const res = await sbFetch(env, "personnel", {
          method: "POST",
          headers: { "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({ ...data, created_at: new Date().toISOString() }),
        });
        if (!res.ok) return json({ error: "Save failed" }, 500);
        return json({ ok: true });
      }

      if (path.startsWith("/api/admin/personnel/") && method === "DELETE") {
        const check = await requireOfficer(request, env);
        if (!check.ok) return json({ error: "Unauthorized" }, 403);
        const id = decodeURIComponent(path.slice("/api/admin/personnel/".length));
        await sbFetch(env, `personnel?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
        return json({ ok: true });
      }

      // ---------- Pages ----------

      // Officer / Uploader Studio
      if (path === "/admin" || path === "/studio" || path === "/staff") {
        const auth = await getAuthState(request, env);
        if (!auth.authenticated) return html(loginGatePage("Please sign in with Discord to access the Officer / Uploader Studio."));
        if (!auth.inServer) return html(accessDeniedPage(auth, "Discord did not confirm your membership in the No.2 Group server. Your session may be outdated or you need to re-authorize."));
        return html(adminPage(auth));
      }

      // Main / Submit Page
      if (path === "/" || path === "/submit") {
        const auth = await getAuthState(request, env);
        if (!auth.authenticated) return html(loginGatePage());
        if (!auth.inServer) return html(accessDeniedPage(auth, "Discord did not confirm your membership in the No.2 Group server. Your session may be outdated or you need to re-authorize."));
        if (!auth.isTeam) return html(accessDeniedPage(auth, "Your Discord account is not listed on the Media Team roster. Contact Directorship or a Media Officer to be added."));
        return html(submitPage(auth));
      }

      // Any other route -> login gate
      return html(loginGatePage());
    } catch (err) {
      return html(friendlyErrorPage(err), 500);
    }
  },
};
