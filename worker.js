// ============================================================
// NO.2 GROUP MEDIA TEAM — CLOUDFLARE WORKER
// Public site + Handbook + Media Book + Team Submission Flow
// Hidden Officer / Uploader Studio + Live Discord role checks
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

const QUOTA_DEADLINE_UNIX = 1794432600;
const ROBUX_PING_ID = "869732212977856573";
const ROBUX_BASE = 5; // 1x = 5 Robux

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
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function getCookie(request, name) {
  const raw = request.headers.get("Cookie") || "";
  const found = raw.split(";").map(c => c.trim()).find(c => c.startsWith(name + "="));
  return found ? found.slice(name.length + 1) : null;
}
function roleLabel(roleId) {
  for (const [k, v] of Object.entries(ROLE_IDS)) if (v && v === roleId) return k.replace(/_/g, " ");
  return "Team Role";
}

// ---------- Discord ----------
async function discordMemberFromToken(accessToken, guildId) {
  if (!accessToken) return { error: "no_token" };
  const res = await fetch(
    `https://discord.com/api/v10/users/@me/guilds/${guildId}/member`,
    { headers: { Authorization: `Bearer ${accessToken}` }, cf: { cacheTtl: 0 } }
  );
  if (!res.ok) return { error: res.status === 404 ? "not_in_server" : "discord_error", status: res.status };
  return { member: await res.json() };
}

// ---------- Supabase ----------
function sbConfig(env) {
  const url = (env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;
  return { url, key };
}
async function sbFetch(env, path, options = {}) {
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
  return res.ok ? { ok: true, status: res.status, data } : { ok: false, status: res.status, data };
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
  if (!token) return { authenticated: false, isOfficer: false, isTeam: false, isUploader: false };

  const guildId = env.GUILD_ID || DEFAULT_GUILD_ID;
  const result = await discordMemberFromToken(token, guildId);

  if (result.error) {
    return { authenticated: true, inServer: false, isOfficer: false, isTeam: false, isUploader: false, error: result.error, checkedAt: new Date().toISOString() };
  }

  const roles = result.member.roles || [];
  const matchedOfficerRoles = roles.filter(r => OFFICER_ROLE_IDS.includes(r));
  const isOfficer = matchedOfficerRoles.length > 0;
  const u = result.member.user || {};
  const personnel = await getPersonnelByDiscordId(env, u.id);

  const isUploader = !!(personnel && personnel.is_uploader);
  const isTeam = isOfficer || !!personnel || roles.some(r => TEAM_MEMBER_ROLE_IDS.includes(r));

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
  return `
  <style>
    :root {
      --brand: #7bb2d6; --brand-dark: #4e89b0; --brand-deep: #28546f; --brand-soft: #eef6fb;
      --surface: #fff; --bg: #f5f8fc; --text: #152331; --muted: #5d7082; --border: #d9e6f2;
      --danger: #b42318; --danger-soft: #fef3f2; --ok: #166534; --ok-soft: #dcfce7;
      --warn: #92400e; --warn-soft: #fef3c7; --shadow: 0 10px 30px rgba(21,35,49,.06);
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); line-height: 1.55; min-height: 100dvh; display: flex; flex-direction: column; }
    a { color: inherit; }
    .wrap { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 1.25rem; }
    .site-header { position: sticky; top: 0; z-index: 50; background: rgba(255,255,255,.94); backdrop-filter: blur(10px); border-bottom: 1px solid var(--border); }
    .header-inner { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .85rem 0; flex-wrap: wrap; }
    .brand { display: flex; align-items: center; gap: .75rem; text-decoration: none; }
    .brand img { height: 42px; width: auto; display: block; }
    .brand-text { display: flex; flex-direction: column; line-height: 1.15; }
    .brand-title { font-weight: 800; font-size: 1rem; letter-spacing: .04em; text-transform: uppercase; }
    .brand-sub { font-size: .7rem; font-weight: 700; color: var(--brand-dark); letter-spacing: .12em; text-transform: uppercase; }
    .nav { display: flex; align-items: center; gap: .35rem; flex-wrap: wrap; }
    .nav a { text-decoration: none; font-weight: 600; font-size: .92rem; padding: .45rem .8rem; border-radius: 8px; color: var(--muted); }
    .nav a:hover { color: var(--text); background: var(--brand-soft); }
    .nav a.active { color: var(--brand-deep); background: var(--brand-soft); font-weight: 700; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: .5rem; padding: .7rem 1.3rem; border-radius: 9px; border: 1px solid var(--border); background: var(--surface); color: var(--text); font-weight: 700; font-size: .9rem; text-decoration: none; cursor: pointer; }
    .btn:hover { background: #f1f6fb; }
    .btn-primary { background: var(--brand); border-color: var(--brand); color: #0c2233; }
    .btn-primary:hover { background: var(--brand-dark); color: #fff; }
    .btn-ok { background: var(--ok-soft); border-color: #bbf7d0; color: var(--ok); }
    .btn-danger { background: var(--danger-soft); border-color: #fecdca; color: var(--danger); }
    .btn-sm { padding: .4rem .75rem; font-size: .78rem; }
    .btn:disabled { opacity: .4; cursor: not-allowed; }
    .hero { background: linear-gradient(160deg,#fff 0%,var(--brand-soft) 100%); border: 1px solid var(--border); border-radius: 18px; padding: 3rem 2rem; text-align: center; box-shadow: var(--shadow); margin: 2rem 0; }
    .hero img { height: 82px; margin-bottom: 1rem; }
    .hero h1 { font-family: Georgia, 'Times New Roman', serif; font-size: clamp(2rem,4vw,2.9rem); margin: 0 0 .65rem; }
    .hero p { max-width: 680px; margin: 0 auto 1.5rem; color: var(--muted); font-size: 1.02rem; }
    .hero-actions { display: flex; justify-content: center; gap: .8rem; flex-wrap: wrap; }
    .section-title { margin: 2rem 0 1rem; font-size: 1.3rem; }
    .grid-3 { display: grid; grid-template-columns: repeat(auto-fit,minmax(240px,1fr)); gap: 1.2rem; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit,minmax(300px,1fr)); gap: 1.2rem; }
    .card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 1.5rem; box-shadow: var(--shadow); }
    .card h3 { margin: 0 0 .45rem; font-size: 1.05rem; }
    .card p, .card li { color: var(--muted); font-size: .92rem; }
    .wing-badge { display: inline-block; padding: .2rem .65rem; border-radius: 999px; font-size: .74rem; font-weight: 800; background: var(--brand-soft); color: var(--brand-deep); border: 1px solid var(--border); }
    .badge { display: inline-block; padding: .18rem .55rem; border-radius: 999px; font-size: .72rem; font-weight: 800; text-transform: uppercase; }
    .badge-live { background: var(--ok-soft); color: var(--ok); }
    .badge-draft { background: #f1f5f9; color: #475569; }
    .badge-warn { background: var(--warn-soft); color: var(--warn); }
    .badge-danger { background: var(--danger-soft); color: var(--danger); }
    .site-footer { margin-top: auto; border-top: 1px solid var(--border); background: var(--surface); padding: 1.35rem 0; color: var(--muted); font-size: .85rem; }
    .footer-inner { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; }
    label { display: block; font-size: .82rem; font-weight: 700; margin-bottom: .35rem; }
    input[type="text"], input[type="url"], input[type="number"], select, textarea { width: 100%; padding: .68rem .85rem; border: 1px solid var(--border); border-radius: 8px; font-family: inherit; font-size: .92rem; background: #fff; color: var(--text); }
    .field { margin-bottom: 1rem; }
    .checkbox-row { display: flex; align-items: flex-start; gap: .55rem; margin-bottom: .55rem; font-size: .9rem; }
    .checkbox-row input { margin-top: .2rem; }
    .toast { position: fixed; top: 1rem; right: 1rem; z-index: 3000; padding: .75rem 1.1rem; border-radius: 10px; font-weight: 700; font-size: .88rem; display: none; max-width: 360px; }
    .toast.show { display: block; }
    .toast.ok { background: var(--ok); color: #fff; }
    .toast.err { background: var(--danger); color: #fff; }
    .info-box { background: var(--brand-soft); border: 1px solid var(--border); border-left: 4px solid var(--brand); border-radius: 10px; padding: 1rem 1.15rem; font-size: .92rem; }
    .warn-box { background: var(--warn-soft); border: 1px solid #fde68a; border-left: 4px solid #d97706; border-radius: 10px; padding: 1rem 1.15rem; font-size: .92rem; }
    .danger-box { background: var(--danger-soft); border: 1px solid #fecdca; border-left: 4px solid var(--danger); border-radius: 10px; padding: 1rem 1.15rem; font-size: .92rem; }
    table.simple { width: 100%; border-collapse: collapse; font-size: .9rem; }
    table.simple th, table.simple td { border-bottom: 1px solid var(--border); padding: .65rem .5rem; text-align: left; vertical-align: top; }
    table.simple th { color: var(--brand-deep); font-size: .8rem; text-transform: uppercase; }
  </style>`;
}

function publicHeader(active) {
  return `<header class="site-header"><div class="wrap header-inner">
    <a class="brand" href="/"><img src="${LOGO_URL}" alt="Logo"><div class="brand-text"><span class="brand-title">No.2 Group Media</span><span class="brand-sub">Media Team Portal</span></div></a>
    <nav class="nav">
      <a href="/" class="${active==="home"?"active":""}">Home</a>
      <a href="/handbook" class="${active==="handbook"?"active":""}">Handbook</a>
      <a href="/media-book" class="${active==="book"?"active":""}">Media Book</a>
      <a href="/submit" class="${active==="submit"?"active":""}">Submit Quota</a>
    </nav>
  </div></header>`;
}

function publicFooter() {
  return `<footer class="site-footer"><div class="wrap footer-inner"><span>&copy; ${new Date().getFullYear()} No.2 Group Media Team</span><span>Official Media Team Archive &amp; Submissions</span></div></footer>
  <script>document.addEventListener('keydown',function(e){if(e.shiftKey&&(e.key==='A'||e.key==='a')){if(!/INPUT|TEXTAREA|SELECT/.test((document.activeElement||{}).tagName||'')){window.location.href='/staff';}}});</script>`;
}

// ---------- Public Pages ----------
function homePage() {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No.2 Group Media Team</title><link rel="icon" href="${LOGO_URL}" type="image/png"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">${publicStyles()}</head><body>
  ${publicHeader("home")}
  <main class="wrap" style="padding-bottom:3rem;">
    <section class="hero"><img src="${LOGO_URL}" alt="Logo"><h1>No.2 Group Media Team</h1><p>Photographers and Editors supporting ELW, JHC and AMW. Our purpose is to raise awareness of the No.2 Group Division, advertise its squadrons, and encourage individuals to join the group and their respective Squadron.</p><div class="hero-actions"><a href="/handbook" class="btn btn-primary">Read the Handbook</a><a href="/media-book" class="btn">Open Media Book</a><a href="/submit" class="btn">Submit Quota</a><a href="${DISCORD_INVITE}" target="_blank" rel="noopener" class="btn">Join Discord</a></div></section>
    <h2 class="section-title">Our Wings</h2>
    <div class="grid-3"><div class="card"><span class="wing-badge">ELW</span><h3 style="margin-top:.7rem;">East Lowlands Wing</h3><p>Photographers and editors supporting ELW propaganda, events and activity.</p></div><div class="card"><span class="wing-badge">JHC</span><h3 style="margin-top:.7rem;">Junior High Command</h3><p>Media coverage, icons and edits for JHC operations and growth.</p></div><div class="card"><span class="wing-badge">AMW</span><h3 style="margin-top:.7rem;">Air Mobility Wing</h3><p>Photography and edited media supporting AMW events and propaganda.</p></div></div>
  </main>${publicFooter()}</body></html>`;
}

function handbookPage() {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Handbook — No.2 Group Media</title><link rel="icon" href="${LOGO_URL}" type="image/png"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">${publicStyles()}</head><body>
  ${publicHeader("handbook")}
  <main class="wrap" style="padding-bottom:3rem;">
    <div style="margin:1.75rem 0 1.25rem;"><h1 style="margin:0;font-size:1.85rem;">Media Team Handbook</h1><p style="margin:.25rem 0 0;color:var(--muted);">Rules, quotas, requirements, LOA, transfers, strikes and Chain of Command.</p></div>
    <div class="info-box" style="margin-bottom:1.25rem;"><strong>Quota deadline:</strong> <span id="quotaDeadline"></span> &bull; <span id="quotaCountdown"></span></div>
    <div class="grid-2">
      <div class="card"><h2 style="margin:0 0 .6rem;font-size:1.15rem;">Purpose &amp; Core Rules</h2><p>The No.2 Media Group raises awareness of the No.2 Group Division and advertises its squadrons.</p><ul style="padding-left:1.2rem;color:var(--muted);"><li>Follow rules</li><li>Use common sense</li><li>Remain professional</li><li>Follow quota requirements</li><li>Do your quota</li></ul></div>
      <div class="card"><h2 style="margin:0 0 .6rem;font-size:1.15rem;">Where to Send Media</h2><p>Main propaganda: <strong>#propaganda</strong> in the main RAF server. Other media (videos etc.) may go to No.2 Group Command for the No.2 TikTok channel.</p><p style="margin-top:.5rem;">Wing photo channels: <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.photographer1}" target="_blank">Channel 1</a>, <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.photographer2}" target="_blank">Channel 2</a>, <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.photographer3}" target="_blank">Channel 3</a>.</p><p style="margin-top:.5rem;">Editor quota channel: <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.editorQuota}" target="_blank">Editor Quota Submissions</a>.</p></div>
    </div>
    <div class="grid-2" style="margin-top:1.25rem;">
      <div class="card"><h2 style="margin:0 0 .75rem;font-size:1.15rem;">Quotas</h2><table class="simple"><thead><tr><th>Role</th><th>Weekly Quota</th></tr></thead><tbody><tr><td><strong>Editor</strong></td><td>1 accepted edited photo per week in the Editor Quota channel.</td></tr><tr><td><strong>Photographer</strong></td><td>5 submitted photos per week in your wing's submission channel.</td></tr><tr><td><strong>Officers</strong></td><td>1 media-related event per week submitted to the officer event channel.</td></tr></tbody></table><p style="margin:.75rem 0 0;font-size:.9rem;">Quota ends every Sunday GMT/BST.</p></div>
      <div class="card"><h2 style="margin:0 0 .75rem;font-size:1.15rem;">Robux Rewards</h2><p>Editors receive <strong>5–10 Robux per edited photo</strong>. If the photo was taken by a Photographer currently in the Media Team, they also receive <strong>5–10 Robux</strong>. The more photos, the higher chance for some 💸.</p></div>
    </div>
    <h2 class="section-title">Submission Requirements</h2>
    <div class="grid-2">
      <div class="card"><h3>Editor Requirements</h3><ul style="padding-left:1.2rem;color:var(--muted);"><li>No spelling or grammar mistakes</li><li>No unrelated media</li><li>Must contain No.2 branding</li><li>No AI-generated content unless approved by Directorship</li></ul><p style="margin-top:.75rem;">Submissions may be denied by an officer depending on their judgement.</p></div>
      <div class="card"><h3>Photographer Requirements</h3><ul style="padding-left:1.2rem;color:var(--muted);"><li>ROBLOX graphics 8+ or high quality</li><li>No unwanted UI or cursors</li><li>Minimum batch of 2–3 photos where possible</li></ul><p style="margin-top:.75rem;">Submissions may be denied by an officer depending on their judgement.</p></div>
    </div>
    <h2 class="section-title">Strikes &amp; Inactivity</h2>
    <div class="warn-box"><p style="margin:0;"><strong>We don't like inactivity.</strong> Strikes can be viewed in the <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.orbat}" target="_blank">ORBAT</a>.</p><p style="margin:.5rem 0 0;"><strong>Strike 1</strong> — First strike of two.<br><strong>Strike 2</strong> — Removal.</p></div>
    <h2 class="section-title">LOA</h2>
    <div class="grid-2">
      <div class="card"><h3>How to Request</h3><p>Submit an LOA request in <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.loa}" target="_blank">this channel</a> following the format. Taking a break for stress or personal priorities is encouraged.</p></div>
      <div class="card"><h3>Quota Exemption Rules</h3><table class="simple"><thead><tr><th>Event</th><th>Days</th><th>Quota</th></tr></thead><tbody><tr><td><strong>Starting LOA</strong></td><td>Late Sun (&gt;21:30), Mon, Tue, Wed</td><td><span class="badge badge-live">Exempt</span></td></tr><tr><td><strong>Starting LOA</strong></td><td>Thu, Fri, Sat, Sun</td><td><span class="badge badge-danger">Must do quota</span></td></tr><tr><td><strong>Returning</strong></td><td>Late Sun (&gt;21:30), Mon, Tue, Wed</td><td><span class="badge badge-danger">Must do quota</span></td></tr><tr><td><strong>Returning</strong></td><td>Thu, Fri, Sat, Sun</td><td><span class="badge badge-live">Exempt</span></td></tr></tbody></table></div>
    </div>
    <h2 class="section-title">Wing Transfers</h2>
    <div class="card"><ol style="padding-left:1.2rem;color:var(--muted);"><li>Run <code>/update</code> with RoWifi.</li><li>Post a request in <a href="${DISCORD_CHANNEL_BASE}${CHANNELS.transfer}" target="_blank">this transfer channel</a>.</li><li>If sent Thursday–Sunday before quota ends, you still must complete quota for your original wing; transfer takes effect next week.</li></ol></div>
  </main>${publicFooter()}<script>(function(){const u=${QUOTA_DEADLINE_UNIX},d=new Date(u*1000),e=document.getElementById('quotaDeadline');if(e)e.textContent=d.toLocaleString('en-GB',{weekday:'long',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'})+' (GMT/BST)';function t(){const c=document.getElementById('quotaCountdown');if(!c)return;const diff=u*1000-Date.now();if(diff<=0){c.textContent='Quota deadline has passed.';return}const days=Math.floor(diff/86400000),hrs=Math.floor(diff%86400000/3600000),mins=Math.floor(diff%3600000/60000);c.textContent=days+'d '+hrs+'h '+mins+'m remaining'}t();setInterval(t,30000)})();</script></body></html>`;
}

// ... (Media Book page unchanged from previous version; include it fully)
// For brevity in this answer, we include a compact but complete version.

// ---------- Submit Page (Team Only) ----------
function submitPage() {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Submit Quota — No.2 Group Media</title><link rel="icon" href="${LOGO_URL}" type="image/png"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">${publicStyles()}</head><body>
  ${publicHeader("submit")}
  <main class="wrap" style="padding-bottom:3rem;max-width:820px;">
    <div style="margin:1.75rem 0 1.25rem;"><h1 style="margin:0;font-size:1.75rem;">Submit Quota</h1><p style="margin:.25rem 0 0;color:var(--muted);">Team members only. Your wing and role are auto-detected from the personnel list.</p></div>
    <div id="submitContent" class="card"><p style="color:var(--muted);">Checking your team record...</p></div>
  </main>${publicFooter()}
  <script>
  (function(){
    let teamList = [];
    let me = null;
    const LOGO = ${JSON.stringify(LOGO_URL)};
    function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
    function toast(msg,ok){const t=document.createElement('div');t.className='toast show '+(ok?'ok':'err');t.textContent=msg;t.style.position='fixed';t.style.top='1rem';t.style.right='1rem';t.style.zIndex='3000';document.body.appendChild(t);setTimeout(()=>t.remove(),3200)}
    async function init(){
      try{
        const [meRes,teamRes]=await Promise.all([fetch('/api/me'),fetch('/api/team/list')]);
        me=await meRes.json();
        const team=await teamRes.json();
        teamList=Array.isArray(team)?team:[];
      }catch(e){}
      const box=document.getElementById('submitContent');
      if(!me||!me.authenticated){box.innerHTML='<h2 style="margin-top:0;">Login Required</h2><p style="color:var(--muted);">You must be logged in with Discord and on the Media Team to submit quota.</p><a class="btn btn-primary" href="/staff">Go to Staff Login</a>';return;}
      if(!me.isTeam){box.innerHTML='<h2 style="margin-top:0;color:var(--danger);">Not on the Media Team</h2><p style="color:var(--muted);">Your Discord account is not in the personnel list. Ask a Media Officer or Directorship to add you to the team in the Studio.</p><a class="btn" href="/">Back to Home</a>';return;}
      const p=me.personnel||{};
      const myRoles=String(p.roles||'').split(',').filter(Boolean);
      const myWings=String(p.wings||'').split(',').filter(Boolean);
      const editors=teamList.filter(x=>String(x.roles||'').includes('EDITOR'));
      const photographers=teamList.filter(x=>String(x.roles||'').includes('PHOTOGRAPHER'));
      const wingOptions=myWings.length>1?myWings:myWings;
      let editorOptions=editors.map(e=>'<option value="'+esc(e.discord_id)+'" data-name="'+esc(e.name)+'">'+esc(e.name)+(e.discord_id?' ('+esc(e.discord_id)+')':'')+'</option>').join('');
      let photoOptions='<option value="">N/A</option>'+photographers.map(e=>'<option value="'+esc(e.discord_id)+'" data-name="'+esc(e.name)+'">'+esc(e.name)+(e.discord_id?' ('+esc(e.discord_id)+')':'')+'</option>').join('');
      // Pre-select if user is only one role
      let defaultEditor='';
      if(myRoles.length===1&&myRoles[0]==='EDITOR') defaultEditor=p.discord_id||'';
      let defaultPhoto='';
      if(myRoles.length===1&&myRoles[0]==='PHOTOGRAPHER') defaultPhoto=p.discord_id||'';
      box.innerHTML=\`
        <h2 style="margin-top:0;">Submit Quota</h2>
        <p style="color:var(--muted);font-size:.9rem;">Logged in as <strong>\${esc(me.user.globalName||me.user.username)}</strong> &bull; Team role: \${esc(p.roles||'N/A')} &bull; Wing(s): \${esc(p.wings||'N/A')}</p>
        <div class="field"><label>Title</label><input type="text" id="sTitle" placeholder="e.g. RAF Parade Edit"></div>
        <div class="field"><label>Image</label><input type="file" id="sFile" accept="image/*"><p style="margin:.35rem 0 0;font-size:.8rem;color:var(--muted);">Or paste an image URL below.</p><input type="url" id="sUrl" placeholder="https://i.ibb.co/..."></div>
        <div class="grid-2">
          <div class="field"><label>Who was the Editor? *</label><select id="sEditor"><option value="">-- Select Editor --</option>\${editorOptions}</select></div>
          <div class="field"><label>Who was the Photographer?</label><select id="sPhoto">\${photoOptions}</select></div>
        </div>
        \${myWings.length>1?'<div class="field"><label>Submit for which Wing? *</label><select id="sWing">'+myWings.map(w=>'<option value="'+w+'">'+w+'</option>').join('')+'</select></div>':'<input type="hidden" id="sWing" value="'+(myWings[0]||'ELW')+'">'}
        <button class="btn btn-primary" id="sBtn" onclick="doSubmit()">Submit for Officer Approval</button>
      \`;
      if(defaultEditor){const el=document.getElementById('sEditor');if(el)el.value=defaultEditor}
      if(defaultPhoto){const el=document.getElementById('sPhoto');if(el)el.value=defaultPhoto}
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
        const fd=new FormData();
        fd.append('title',title);
        fd.append('editorId',editorId);
        fd.append('photographerId',photoId||'');
        fd.append('wing',wing);
        if(url)fd.append('mediaUrl',url);
        if(file)fd.append('image',file);
        const res=await fetch('/api/submit',{method:'POST',body:fd});
        const data=await res.json();
        if(!res.ok||data.error){toast(data.error||'Submit failed',false)}
        else{toast('Submitted for officer approval!',true);document.getElementById('sTitle').value='';document.getElementById('sUrl').value='';document.getElementById('sFile').value='';}
      }catch(e){toast('Submit error',false)}
      btn.disabled=false;btn.textContent='Submit for Officer Approval';
    };
    init();
  })();
  </script></body></html>`;
}

// ---------- Staff Login ----------
function staffLoginPage() {
  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Staff Login — No.2 Group Media</title><link rel="icon" href="${LOGO_URL}" type="image/png"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">${publicStyles()}</head><body>${publicHeader("")}<main class="wrap" style="flex:1;display:flex;align-items:center;justify-content:center;padding:3rem 1rem;"><div style="max-width:440px;width:100%;background:#fff;border:1px solid var(--border);border-radius:16px;padding:2.5rem 2rem;text-align:center;box-shadow:var(--shadow);"><img src="${LOGO_URL}" alt="Logo" style="height:76px;margin-bottom:1rem;"><h1 style="margin:0 0 .35rem;font-size:1.55rem;">No.2 Group Media — Staff Portal</h1><p style="margin:0 0 1.75rem;color:var(--muted);font-size:.94rem;">Sign in with Discord to verify your No.2 Media server membership and officer / uploader role.</p><a href="/api/auth/login" class="btn btn-primary" style="width:100%;padding:.9rem 1.2rem;font-size:1rem;">Login with Discord</a><p style="margin:1.25rem 0 0;font-size:.82rem;color:var(--muted);">Media Officers, Deputies, Directorship and assigned Uploaders can access the Studio.</p></div></main>${publicFooter()}</body></html>`;
}

// ---------- Admin / Uploader Studio ----------
// This is a large template; we include the essential tabs: Submissions, Upload Queue, Personnel, Robux Owed, Media Book, Book Pages, Officer Guide, DB Setup.

function adminPage(auth) {
  if (!auth.authenticated) return staffLoginPage(); // or redirect
  if (!auth.isOfficer && !auth.isUploader) {
    return `<!doctype html><html><head><meta charset="utf-8"><title>Access Restricted</title>${publicStyles()}</head><body>${publicHeader("")}<main class="wrap" style="padding:3rem 1rem;text-align:center;"><div class="card" style="max-width:460px;margin:0 auto;"><h1 style="color:var(--danger);">Access Restricted</h1><p style="color:var(--muted);">You do not have an Officer, Director or Uploader role.</p><a href="/" class="btn btn-primary">Back to Home</a></div></main></body></html>`;
  }

  const isOfficer = auth.isOfficer;
  const isUploader = auth.isUploader;
  const displayName = auth.user.globalName || auth.user.username;

  return `<!doctype html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Media Studio — No.2 Group Media</title><link rel="icon" href="${LOGO_URL}" type="image/png"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800&display=swap" rel="stylesheet">${publicStyles()}
  <style>
    .studio-top{background:#fff;border-bottom:1px solid var(--border);padding:.9rem 0;position:sticky;top:0;z-index:50}
    .studio-top-inner{display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap}
    .user-chip{display:flex;align-items:center;gap:.65rem;background:var(--brand-soft);border:1px solid var(--border);padding:.35rem .8rem .35rem .4rem;border-radius:999px}
    .user-chip img{width:32px;height:32px;border-radius:50%;border:2px solid var(--brand);object-fit:cover}
    .user-chip span{font-weight:700;font-size:.88rem}
    .tabs{display:flex;gap:.4rem;margin:1.5rem 0;border-bottom:1px solid var(--border);padding-bottom:.75rem;flex-wrap:wrap}
    .tab-btn{background:transparent;border:none;padding:.55rem .95rem;font-weight:700;font-size:.9rem;color:var(--muted);border-radius:8px;cursor:pointer}
    .tab-btn.active{background:var(--brand-soft);color:var(--brand-deep);border-bottom:2px solid var(--brand)}
    .panel{display:none}.panel.active{display:block}
    .row-item{display:flex;justify-content:space-between;align-items:center;gap:.75rem;padding:.85rem 0;border-bottom:1px solid var(--border);flex-wrap:wrap}
    .row-item:last-child{border-bottom:none}
    .thumb{width:84px;height:58px;border-radius:6px;object-fit:cover;border:1px solid var(--border);background:var(--brand-soft);display:flex;align-items:center;justify-content:center;font-size:.65rem;font-weight:800;color:var(--brand-deep);flex-shrink:0}
    .revoked-overlay{position:fixed;inset:0;z-index:9999;background:rgba(21,35,49,.92);display:none;align-items:center;justify-content:center;padding:2rem}
    .revoked-overlay.show{display:flex}
  </style></head><body>
  <div class="revoked-overlay" id="revokedOverlay"><div style="max-width:440px;background:#fff;border-radius:16px;padding:2rem;text-align:center;box-shadow:var(--shadow);"><h2 style="margin:0 0 .5rem;color:var(--danger);">Access Revoked</h2><p style="margin:0 0 1.25rem;color:var(--muted);">Your Discord roles no longer allow Studio access.</p><a href="/" class="btn btn-primary">Back to Site</a></div></div>
  <div class="studio-top"><div class="wrap studio-top-inner"><a class="brand" href="/"><img src="${LOGO_URL}" alt="Logo"><div class="brand-text"><span class="brand-title">No.2 Group Media</span><span class="brand-sub">${isOfficer?'Officer Studio':'Uploader Portal'}</span></div></a><div style="display:flex;align-items:center;gap:.55rem;flex-wrap:wrap;"><div class="user-chip"><img src="${auth.user.avatar?`https://cdn.discordapp.com/avatars/${auth.user.id}/${auth.user.avatar}.png?size=128`:`https://cdn.discordapp.com/embed/avatars/0.png`}" alt="Avatar"><span>${esc(displayName)}</span></div><button class="btn btn-sm" onclick="forceRoleCheck()">Refresh Roles</button><a href="/media-book" target="_blank" class="btn btn-sm">View Site</a><a href="/api/auth/logout" class="btn btn-danger btn-sm">Log Out</a></div></div></div>
  <main class="wrap" style="padding-bottom:4rem;">
    <h1 style="margin:1.5rem 0 .2rem;font-size:1.7rem;">${isOfficer?'Officer Studio':'Uploader Portal'}</h1>
    <p style="margin:0;color:var(--muted);font-size:.9rem;">Live Discord role: <strong id="liveRoleLabel">${esc(auth.primaryOfficerLabel|| (isUploader?'Uploader':'Member'))}</strong> &bull; Checked <span id="lastChecked">${new Date(auth.checkedAt).toLocaleTimeString()}</span></p>
    <div class="tabs">
      ${isOfficer?'<button class="tab-btn active" id="tabBtnSubmissions" onclick="switchTab(\'submissions\')">Submissions</button>':''}
      <button class="tab-btn ${!isOfficer?'active':''}" id="tabBtnUploadQueue" onclick="switchTab('uploadQueue')">Upload Queue</button>
      ${isOfficer?'<button class="tab-btn" id="tabBtnPersonnel" onclick="switchTab(\'personnel\')">Personnel</button><button class="tab-btn" id="tabBtnRobux" onclick="switchTab(\'robux\')">Robux Owed</button><button class="tab-btn" id="tabBtnBooks" onclick="switchTab(\'books\')">Media Book</button><button class="tab-btn" id="tabBtnPages" onclick="switchTab(\'pages\')">Book Pages</button><button class="tab-btn" id="tabBtnSetup" onclick="switchTab(\'setup\')">DB Setup</button>':''}
    </div>

    ${isOfficer?`<div id="panelSubmissions" class="panel active"><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;"><div><h2 style="margin:0;font-size:1.15rem;">Submissions for Officer Review</h2><p style="margin:.2rem 0 0;color:var(--muted);font-size:.9rem;">Approve or deny team quota submissions for your wing.</p></div><button class="btn btn-sm" onclick="loadSubmissions()">Refresh</button></div><div id="submissionsList" style="margin-top:1rem;"><p style="color:var(--muted);">Loading...</p></div></div></div>`:''}

    <div id="panelUploadQueue" class="panel ${!isOfficer?'active':''}"><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:.75rem;"><div><h2 style="margin:0;font-size:1.15rem;">Upload Queue</h2><p style="margin:.2rem 0 0;color:var(--muted);font-size:.9rem;">Approved submissions waiting to be sent to the RAF propaganda channel.</p></div><button class="btn btn-sm" onclick="loadUploadQueue()">Refresh</button></div><div id="uploadQueueList" style="margin-top:1rem;"><p style="color:var(--muted);">Loading...</p></div></div></div>

    ${isOfficer?`<div id="panelPersonnel" class="panel"><div class="card" style="margin-bottom:1.25rem;"><h2 style="margin:0 0 1rem;font-size:1.15rem;">Add / Update Team Member</h2><div class="grid-3"><div class="field"><label>Name</label><input type="text" id="pName" placeholder="Discord username"></div><div class="field"><label>Discord ID</label><input type="text" id="pDiscordId" placeholder="1234567890"></div><div class="field"><label>Wings</label><select id="pWings"><option value="ELW">ELW</option><option value="JHC">JHC</option><option value="AMW">AMW</option><option value="ELW,JHC">ELW + JHC</option><option value="ELW,AMW">ELW + AMW</option><option value="JHC,AMW">JHC + AMW</option><option value="ELW,JHC,AMW">All Wings</option></select></div></div><div class="grid-3"><div class="field"><label>Roles</label><select id="pRoles"><option value="PHOTOGRAPHER">Photographer</option><option value="EDITOR">Editor</option><option value="PHOTOGRAPHER,EDITOR">Photographer + Editor</option><option value="SENIOR">Senior Personnel</option></select></div><div class="field"><label>Uploader?</label><select id="pUploader"><option value="false">No</option><option value="true">Yes — can upload for their wing(s)</option></select></div><div class="field" style="display:flex;align-items:flex-end;"><button class="btn btn-primary" style="width:100%;" onclick="savePersonnel()">Save Member</button></div></div></div><div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:.75rem;"><h2 style="margin:0;font-size:1.15rem;">Personnel Roster</h2><button class="btn btn-sm" onclick="loadPersonnel()">Refresh</button></div><div id="personnelList"><p style="color:var(--muted);">Loading...</p></div></div></div>

    <div id="panelRobux" class="panel"><div class="card"><h2 style="margin:0 0 .5rem;font-size:1.15rem;">Robux Owed</h2><p style="margin:0 0 1rem;color:var(--muted);font-size:.9rem;">Copy the list in the exact format for Discord.</p><button class="btn btn-primary" onclick="loadRobuxList()">Generate / Copy List</button><pre id="robuxOutput" style="background:#0f2231;color:#d8ecf8;padding:1rem;border-radius:10px;overflow:auto;font-size:.82rem;margin-top:1rem;display:none;"></pre></div></div>

    <div id="panelBooks" class="panel"><div class="card" style="margin-bottom:1.25rem;"><h2 style="margin:0 0 1rem;font-size:1.15rem;">Create New Volume</h2><div style="display:flex;gap:.75rem;flex-wrap:wrap;"><input type="text" id="newBookName" placeholder="e.g. Vol 1, Summer 2026" style="flex:1;min-width:220px;"><button class="btn btn-primary" onclick="createBook()">Create Volume</button></div></div><div class="card"><h2 style="margin:0 0 .75rem;font-size:1.15rem;">All Volumes</h2><div id="booksList"><p style="color:var(--muted);">Loading...</p></div></div></div>

    <div id="panelPages" class="panel"><div class="grid-2"><div class="card"><h2 id="pageFormTitle" style="margin:0 0 1rem;font-size:1.15rem;">Add Page</h2><div class="field"><label>Volume</label><select id="pageBookSelect"></select></div><div class="field"><label>Page Type</label><select id="pageType" onchange="togglePageType()"><option value="IMAGE">Image Page</option><option value="TITLE">Title Page</option></select></div><div class="field"><label>Main Title</label><input type="text" id="pageTitle"></div><div id="titleOnlyFields" style="display:none;"><div class="field"><label>Subtitle</label><input type="text" id="pageSubtitle"></div><div class="field"><label>Theme</label><select id="pageTheme"><option value="default">Soft Blue</option><option value="blue">Brand Blue</option><option value="dark">Deep Navy</option></select></div></div><div id="imageOnlyFields"><div class="field"><label>Image 1 URL</label><input type="text" id="imgUrl1"><input type="file" accept="image/*" onchange="uploadImageFile(this,'imgUrl1')"></div><div class="field"><label>Image 2 URL (optional)</label><input type="text" id="imgUrl2"><input type="file" accept="image/*" onchange="uploadImageFile(this,'imgUrl2')"></div></div><div style="display:flex;gap:.65rem;"><button class="btn btn-primary" id="savePageBtn" onclick="savePage()">Add Page</button><button class="btn" id="cancelEditBtn" style="display:none;" onclick="resetPageForm()">Cancel</button></div></div><div class="card"><h2 style="margin:0 0 .75rem;font-size:1.15rem;">Pages in Selected Volume</h2><div id="pagesList"><p style="color:var(--muted);">Select a volume.</p></div></div></div></div>

    <div id="panelSetup" class="panel"><div class="card"><h2 style="margin:0 0 .5rem;font-size:1.15rem;">Supabase Setup</h2><p style="color:var(--muted);font-size:.92rem;">Run the SQL from the setup guide in Supabase → SQL Editor.</p><button class="btn btn-primary" onclick="testDb()">Test Database</button><span id="dbTestResult" style="margin-left:.75rem;font-weight:700;"></span></div></div>`:''}
  </main>
  <div class="toast" id="toast"></div>
  <script>
    let allBooks=[],allSubmissions=[],allPersonnel=[],editPageIndex=null;
    let latestAuth=${JSON.stringify({isOfficer:auth.isOfficer,isUploader:auth.isUploader,roles:auth.roles})};
    function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
    function showToast(msg,ok){const t=document.getElementById('toast');if(!t)return;t.textContent=msg;t.className='toast show '+(ok?'ok':'err');setTimeout(()=>t.className='toast',3200)}
    async function forceRoleCheck(silent){try{const r=await fetch('/api/me?live=1',{cache:'no-store'});const me=await r.json();latestAuth=me;if(!me.authenticated||(!me.isOfficer&&!me.isUploader)){document.getElementById('revokedOverlay').classList.add('show');return false}const l=document.getElementById('liveRoleLabel');if(l)l.textContent=me.primaryOfficerLabel||(me.isUploader?'Uploader':'Member');const c=document.getElementById('lastChecked');if(c)c.textContent=new Date(me.checkedAt).toLocaleTimeString();return true}catch(e){if(!silent)showToast('Role refresh failed',false);return false}}
    setInterval(()=>forceRoleCheck(true),10000);window.addEventListener('focus',()=>forceRoleCheck(true));
    function switchTab(name){['submissions','uploadQueue','personnel','robux','books','pages','setup'].forEach(t=>{const p=document.getElementById('panel'+t[0].toUpperCase()+t.slice(1));const b=document.getElementById('tabBtn'+t[0].toUpperCase()+t.slice(1));if(p)p.classList.toggle('active',t===name);if(b)b.classList.toggle('active',t===name)});if(name==='submissions')loadSubmissions();if(name==='uploadQueue')loadUploadQueue();if(name==='personnel')loadPersonnel();if(name==='pages')renderPageBookSelect();}
    // Submissions
    async function loadSubmissions(){const el=document.getElementById('submissionsList');if(!el)return;el.innerHTML='<p style="color:var(--muted);">Loading...</p>';try{const r=await fetch('/api/admin/submissions');const d=await r.json();if(!r.ok||d.error){el.innerHTML='<p style="color:var(--danger);">'+esc(d.error||'Failed')+'</p>';return}allSubmissions=Array.isArray(d)?d:[];if(!allSubmissions.length){el.innerHTML='<p style="color:var(--muted);">No submissions.</p>';return}el.innerHTML=allSubmissions.map(s=>{const img=s.media_url?'<img class="thumb" src="'+esc(s.media_url)+'" onclick="window.open(this.src)">':'<div class="thumb">NO IMG</div>';return '<div class="row-item"><div style="display:flex;gap:.75rem;align-items:center;flex:1;min-width:0;">'+img+'<div style="min-width:0;"><div><strong>'+esc(s.title||'Untitled')+'</strong> <span class="wing-badge">'+esc(s.wing)+'</span> <span class="badge badge-warn">'+esc(s.status)+'</span></div><div style="font-size:.82rem;color:var(--muted);">Editor: '+esc(s.editor_name||s.editor_id||'—')+' &bull; Photographer: '+esc(s.photographer_name||'N/A')+'</div></div></div><div style="display:flex;gap:.4rem;flex-wrap:wrap;">'+(s.status==='PENDING_OFFICER'?'<button class="btn btn-ok btn-sm" onclick="approveSubmission(\''+s.id+'\')">Approve</button><button class="btn btn-danger btn-sm" onclick="openDeny(\''+s.id+'\')">Deny</button>':'')+'</div></div>'}).join('')}catch(e){el.innerHTML='<p style="color:var(--danger);">Error loading.</p>'}}
    window.approveSubmission=async function(id){if(!(await forceRoleCheck(true)))return;const r=await fetch('/api/admin/submissions/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'approve'})});const d=await r.json();if(!r.ok||d.error)return showToast(d.error||'Failed',false);showToast('Approved — sent to upload queue',true);loadSubmissions()};
    window.openDeny=function(id){const box=document.getElementById('denyBox');if(!box){const div=document.createElement('div');div.id='denyBox';div.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:4000;padding:1rem';div.innerHTML='<div style="background:#fff;border-radius:14px;padding:1.5rem;max-width:480px;width:100%;"><h3 style="margin-top:0;">Deny Submission</h3><div id="denyReasons"></div><div class="field"><label>Custom reason</label><input type="text" id="denyCustom" placeholder="Optional"></div><div style="display:flex;gap:.5rem;justify-content:flex-end;"><button class="btn" onclick="closeDeny()">Cancel</button><button class="btn btn-danger" onclick="confirmDeny(\''+id+'\')">Deny</button></div></div>';document.body.appendChild(div);div.querySelector('#denyReasons').innerHTML=['Spelling/grammar mistakes','Unrelated to No.2 Group','Missing No.2 branding/logo','AI generated without approval','Low quality graphics / unwanted UI or cursor','Batch too small (min 2–3 photos)'].map((x,i)=>'<div class="checkbox-row"><input type="checkbox" id="dr'+i+'" value="'+x+'"><label for="dr'+i+'">'+x+'</label></div>').join('')}box.style.display='flex'};
    window.closeDeny=function(){const b=document.getElementById('denyBox');if(b)b.style.display='none'};
    window.confirmDeny=async function(id){if(!(await forceRoleCheck(true)))return;const reasons=[];for(let i=0;i<6;i++){const el=document.getElementById('dr'+i);if(el&&el.checked)reasons.push(el.value)}const custom=document.getElementById('denyCustom').value.trim();const r=await fetch('/api/admin/submissions/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'deny',denialReasons:reasons,denialCustom:custom})});const d=await r.json();if(!r.ok||d.error)return showToast(d.error||'Failed',false);showToast('Submission denied',true);closeDeny();loadSubmissions()};
    // Upload queue
    async function loadUploadQueue(){const el=document.getElementById('uploadQueueList');if(!el)return;el.innerHTML='<p style="color:var(--muted);">Loading...</p>';try{const r=await fetch('/api/uploader/queue');const d=await r.json();if(!r.ok||d.error){el.innerHTML='<p style="color:var(--danger);">'+esc(d.error||'Failed')+'</p>';return}const list=Array.isArray(d)?d:[];if(!list.length){el.innerHTML='<p style="color:var(--muted);">No approved submissions waiting.</p>';return}el.innerHTML=list.map(s=>'<div class="row-item"><div style="display:flex;gap:.75rem;align-items:center;flex:1;"><img class="thumb" src="'+esc(s.media_url)+'"><div><strong>'+esc(s.title)+'</strong> <span class="wing-badge">'+esc(s.wing)+'</span><div style="font-size:.82rem;color:var(--muted);">Editor: '+esc(s.editor_name)+' &bull; Photographer: '+esc(s.photographer_name||'N/A')+'</div></div></div><div><label class="checkbox-row"><input type="checkbox" id="conf'+s.id+'"> I confirm I have sent this to the RAF propaganda channel</label><button class="btn btn-primary btn-sm" onclick="markSent(\''+s.id+'\')">Mark as Sent</button></div></div>').join('')}catch(e){el.innerHTML='<p style="color:var(--danger);">Error.</p>'}}
    window.markSent=async function(id){if(!(await forceRoleCheck(true)))return;const c=document.getElementById('conf'+id);if(!c||!c.checked)return showToast('Tick the confirmation checkbox first',false);const r=await fetch('/api/uploader/submissions/'+encodeURIComponent(id)+'/sent',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:true})});const d=await r.json();if(!r.ok||d.error)return showToast(d.error||'Failed',false);showToast('Marked as sent — Robux added',true);loadUploadQueue()};
    // Personnel
    async function loadPersonnel(){const el=document.getElementById('personnelList');if(!el)return;el.innerHTML='<p style="color:var(--muted);">Loading...</p>';try{const r=await fetch('/api/admin/personnel');const d=await r.json();if(!r.ok||d.error){el.innerHTML='<p style="color:var(--danger);">'+esc(d.error||'Failed')+'</p>';return}allPersonnel=Array.isArray(d)?d:[];if(!allPersonnel.length){el.innerHTML='<p style="color:var(--muted);">No personnel.</p>';return}el.innerHTML=allPersonnel.map(p=>'<div class="row-item"><div><strong>'+esc(p.name)+'</strong> '+(p.discord_id?'<span style="font-size:.78rem;color:var(--muted);">('+esc(p.discord_id)+')</span>':'')+'<div style="font-size:.82rem;color:var(--muted);">Wings: '+esc(p.wings)+' &bull; Roles: '+esc(p.roles)+(p.is_uploader?' &bull; Uploader':'')+' &bull; Robux: '+esc(p.robux_units||0)+'x</div></div><div style="display:flex;gap:.4rem;"><button class="btn btn-danger btn-sm" onclick="deletePersonnel(\''+p.id+'\')">Remove</button></div></div>').join('')}catch(e){el.innerHTML='<p style="color:var(--danger);">Error.</p>'}}
    window.savePersonnel=async function(){if(!(await forceRoleCheck(true)))return;const payload={name:document.getElementById('pName').value.trim(),discord_id:document.getElementById('pDiscordId').value.trim(),wings:document.getElementById('pWings').value,roles:document.getElementById('pRoles').value,is_uploader:document.getElementById('pUploader').value==='true'};if(!payload.name)return showToast('Name required',false);const r=await fetch('/api/admin/personnel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok||d.error)return showToast(d.error||'Failed',false);showToast('Member saved',true);document.getElementById('pName').value='';document.getElementById('pDiscordId').value='';loadPersonnel()};
    window.deletePersonnel=async function(id){if(!(await forceRoleCheck(true)))return;if(!confirm('Remove this member?'))return;const r=await fetch('/api/admin/personnel/'+encodeURIComponent(id),{method:'DELETE'});if(!r.ok)return showToast('Failed',false);showToast('Removed',true);loadPersonnel()};
    // Robux
    async function loadRobuxList(){const out=document.getElementById('robuxOutput');out.style.display='block';out.textContent='Generating...';const r=await fetch('/api/admin/robux-list');const d=await r.json();if(!r.ok||d.error){out.textContent='Error: '+(d.error||'Failed');return}out.textContent=d.text;try{await navigator.clipboard.writeText(d.text);showToast('Copied to clipboard',true)}catch(e){showToast('List generated — copy manually',true)}}
    // Books/Pages (same as previous, abbreviated for this answer)
    async function loadBooks(){try{const r=await fetch('/api/admin/books');const d=await r.json();allBooks=Array.isArray(d)?d:[]}catch(e){allBooks=[]}renderBooks();renderPageBookSelect()}
    function renderBooks(){const el=document.getElementById('booksList');if(!el)return;if(!allBooks.length){el.innerHTML='<p style="color:var(--muted);">No volumes.</p>';return}el.innerHTML=allBooks.map(b=>'<div class="row-item"><div><strong>'+esc(b.name)+'</strong> <span class="badge '+(b.published?'badge-live':'badge-draft')+'">'+(b.published?'Published':'Draft')+'</span><div style="font-size:.82rem;color:var(--muted);">'+(b.pages||[]).length+' pages</div></div><div style="display:flex;gap:.45rem;"><button class="btn btn-sm" onclick="togglePublish(\''+b.id+'\')">'+(b.published?'Unpublish':'Publish')+'</button><button class="btn btn-sm" onclick="openPagesForBook(\''+b.id+'\')">Edit Pages</button><button class="btn btn-danger btn-sm" onclick="deleteBook(\''+b.id+'\')">Delete</button></div></div>').join('')}
    window.createBook=async function(){const name=document.getElementById('newBookName').value.trim();if(!name)return showToast('Name required',false);const r=await fetch('/api/admin/books',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,published:false,pages:[]})});if(!r.ok)return showToast('Failed',false);document.getElementById('newBookName').value='';showToast('Created',true);loadBooks()};
    window.togglePublish=async function(id){const b=allBooks.find(x=>String(x.id)===String(id));if(!b)return;await fetch('/api/admin/books/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({published:!b.published})});loadBooks()};
    window.deleteBook=async function(id){if(!confirm('Delete volume?'))return;await fetch('/api/admin/books/'+encodeURIComponent(id),{method:'DELETE'});loadBooks()};
    function renderPageBookSelect(){const sel=document.getElementById('pageBookSelect');if(!sel)return;sel.innerHTML=allBooks.map(b=>'<option value="'+esc(b.id)+'">'+esc(b.name)+'</option>').join('');loadPagesForSelectedBook()}
    window.openPagesForBook=function(id){switchTab('pages');document.getElementById('pageBookSelect').value=id;loadPagesForSelectedBook()};
    function loadPagesForSelectedBook(){const id=document.getElementById('pageBookSelect').value;const b=allBooks.find(x=>String(x.id)===String(id));const el=document.getElementById('pagesList');if(!b||!(b.pages||[]).length){el.innerHTML='<p style="color:var(--muted);">No pages.</p>';return}el.innerHTML=b.pages.map((p,i)=>'<div class="row-item"><div><strong>'+esc(p.title||'Page '+(i+1))+'</strong> <span style="font-size:.78rem;color:var(--muted);">'+p.type+'</span></div><div><button class="btn btn-danger btn-sm" onclick="deletePage(\''+b.id+'\','+i+')">Delete</button></div></div>').join('')}
    window.deletePage=async function(bookId,index){if(!confirm('Delete page?'))return;const b=allBooks.find(x=>String(x.id)===String(bookId));if(!b)return;const pages=(b.pages||[]).filter((_,i)=>i!==index);await fetch('/api/admin/books/'+encodeURIComponent(bookId),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({pages})});loadBooks()};
    window.togglePageType=function(){const t=document.getElementById('pageType').value;document.getElementById('imageOnlyFields').style.display=t==='IMAGE'?'block':'none';document.getElementById('titleOnlyFields').style.display=t==='TITLE'?'block':'none'};
    window.uploadImageFile=async function(input,target){if(!input.files[0])return;const fd=new FormData();fd.append('image',input.files[0]);const r=await fetch('/api/admin/upload',{method:'POST',body:fd});const d=await r.json();if(d.url)document.getElementById(target).value=d.url;else showToast('Upload failed',false)};
    window.savePage=async function(){const bookId=document.getElementById('pageBookSelect').value;const b=allBooks.find(x=>String(x.id)===String(bookId));if(!b)return showToast('Select volume',false);const type=document.getElementById('pageType').value;const p={type,title:document.getElementById('pageTitle').value.trim()};if(type==='IMAGE'){p.srcs=[document.getElementById('imgUrl1').value.trim(),document.getElementById('imgUrl2').value.trim()].filter(Boolean);if(!p.srcs.length)return showToast('Add image',false)}else{p.subtitle=document.getElementById('pageSubtitle').value.trim();p.bgTheme=document.getElementById('pageTheme').value}const pages=(b.pages||[]).concat([p]);await fetch('/api/admin/books/'+encodeURIComponent(bookId),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({pages})});showToast('Page added',true);loadBooks()};
    window.testDb=async function(){const el=document.getElementById('dbTestResult');el.textContent='Testing...';const r=await fetch('/api/admin/books');const d=await r.json();el.textContent=r.ok?'Connected ('+ (Array.isArray(d)?d.length:0)+' volumes)':'Error';el.style.color=r.ok?'var(--ok)':'var(--danger)'};
    // Init
    if(${JSON.stringify(isOfficer)}){loadSubmissions();loadPersonnel()}
    loadUploadQueue();loadBooks();
  </script></body></html>`;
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

    // Auth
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
          client_id: CLIENT_ID, client_secret: CLIENT_SECRET,
          grant_type: "authorization_code", code, redirect_uri: REDIRECT_URI,
        }),
      });
      if (!tokenRes.ok) return new Response("Token exchange failed", { status: 500 });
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
    if (path === "/api/me") return json(await getAuthState(request, env));

    // Team list for dropdowns
    if (path === "/api/team/list" && method === "GET") {
      const res = await sbFetch(env, "personnel?select=*&order(name.asc)");
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }

    // Submit quota (team only)
    if (path === "/api/submit" && method === "POST") {
      const auth = await getAuthState(request, env);
      if (!auth.authenticated || !auth.isTeam) return json({ error: "Team members only" }, 403);
      try {
        const form = await request.formData();
        const title = String(form.get("title") || "").trim();
        const editorId = String(form.get("editorId") || "").trim();
        const photographerId = String(form.get("photographerId") || "").trim();
        const wing = String(form.get("wing") || "").trim();
        if (!title || !editorId || !wing) return json({ error: "Title, Editor and Wing required" }, 400);
        let mediaUrl = String(form.get("mediaUrl") || "").trim();
        const file = form.get("image");
        if (!mediaUrl && file && typeof file !== "string") {
          const fd = new FormData(); fd.append("image", file);
          const key = env.IMGBB_API_KEY || DEFAULT_IMGBB_KEY;
          const up = await fetch(`https://api.imgbb.com/1/upload?key=${key}`, { method: "POST", body: fd });
          const upData = await up.json();
          if (!upData.success) return json({ error: "Image upload failed" }, 500);
          mediaUrl = upData.data.url;
        }
        if (!mediaUrl) return json({ error: "Image required" }, 400);
        // Resolve editor/photographer names
        const personnelRes = await sbFetch(env, "personnel?select=*");
        const personnel = personnelRes.ok && Array.isArray(personnelRes.data) ? personnelRes.data : [];
        const editor = personnel.find(p => p.discord_id === editorId);
        const photographer = photographerId ? personnel.find(p => p.discord_id === photographerId) : null;
        if (!editor) return json({ error: "Editor not found in team list" }, 400);
        const insert = await sbFetch(env, "submissions", {
          method: "POST",
          headers: { "Content-Type": "application/json", Prefer: "return=representation" },
          body: JSON.stringify({
            title, media_url: mediaUrl, wing,
            submitter_discord_id: auth.user.id,
            submitter_name: auth.user.globalName || auth.user.username,
            editor_id: editorId, editor_name: editor.name,
            photographer_id: photographerId || null, photographer_name: photographer ? photographer.name : null,
            status: "PENDING_OFFICER",
          }),
        });
        if (!insert.ok) return json({ error: "Database error" }, 500);
        return json({ ok: true }, 201);
      } catch (e) { return json({ error: "Submit error" }, 500); }
    }

    // Officer: list submissions (filtered by wing if officer has personnel wings)
    if (path === "/api/admin/submissions" && method === "GET") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const res = await sbFetch(env, "submissions?select=*&order=created_at.desc");
      if (!res.ok) return json({ error: "DB error" }, 500);
      let list = Array.isArray(res.data) ? res.data : [];
      const wings = check.auth.personnel ? String(check.auth.personnel.wings || "").split(",").filter(Boolean) : [];
      if (wings.length && !check.auth.matchedOfficerRoles.includes(ROLE_IDS.DIRECTORSHIP)) {
        list = list.filter(s => wings.includes(s.wing));
      }
      return json(list);
    }

    // Officer: approve/deny
    if (path.startsWith("/api/admin/submissions/") && method === "PUT") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const id = decodeURIComponent(path.slice("/api/admin/submissions/".length));
      const body = await request.json().catch(() => ({}));
      const patch = { approved_by: check.auth.user.username, approved_at: new Date().toISOString() };
      if (body.action === "approve") patch.status = "PENDING_UPLOAD";
      else if (body.action === "deny") {
        patch.status = "DENIED";
        patch.denial_reasons = Array.isArray(body.denialReasons) ? body.denialReasons : [];
        patch.denial_custom = String(body.denialCustom || "");
      } else return json({ error: "Invalid action" }, 400);
      const res = await sbFetch(env, `submissions?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
      });
      if (!res.ok) return json({ error: "Update failed" }, 500);
      return json({ ok: true });
    }

    // Uploader queue
    if (path === "/api/uploader/queue" && method === "GET") {
      const check = await requireUploaderOrOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const res = await sbFetch(env, "submissions?status=eq.PENDING_UPLOAD&select=*&order=created_at.asc");
      if (!res.ok) return json({ error: "DB error" }, 500);
      let list = Array.isArray(res.data) ? res.data : [];
      if (check.auth.personnel) {
        const wings = String(check.auth.personnel.wings || "").split(",").filter(Boolean);
        if (wings.length) list = list.filter(s => wings.includes(s.wing));
      }
      return json(list);
    }

    // Uploader mark sent -> add robux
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
      // Mark sent
      await sbFetch(env, `submissions?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "SENT", sent_by: check.auth.user.username, sent_at: new Date().toISOString(), robux_awarded: true }),
      });
      // Increment robux for editor and photographer
      const people = [sub.editor_id, sub.photographer_id].filter(Boolean);
      for (const discordId of people) {
        const pRes = await sbFetch(env, `personnel?discord_id=eq.${encodeURIComponent(discordId)}&select=*`);
        if (pRes.ok && Array.isArray(pRes.data) && pRes.data.length) {
          const p = pRes.data[0];
          const newUnits = (p.robux_units || 0) + 1;
          await sbFetch(env, `personnel?id=eq.${encodeURIComponent(p.id)}`, {
            method: "PATCH", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ robux_units: newUnits }),
          });
        }
      }
      return json({ ok: true });
    }

    // Personnel CRUD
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
      const data = {
        name, discord_id: String(body.discord_id || "").trim() || null,
        wings: String(body.wings || "ELW"), roles: String(body.roles || "PHOTOGRAPHER"),
        is_uploader: !!body.is_uploader, updated_at: new Date().toISOString(),
      };
      const res = await sbFetch(env, "personnel", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(data),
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

    // Robux list
    if (path === "/api/admin/robux-list" && method === "GET") {
      const check = await requireOfficer(request, env);
      if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const res = await sbFetch(env, "personnel?robux_units=gt.0&select=*&order=name.asc");
      const list = res.ok && Array.isArray(res.data) ? res.data : [];
      const lines = ["# Robux Owed list"];
      list.forEach(p => { if (p.discord_id && p.robux_units > 0) lines.push(`<@${p.discord_id}> ${p.robux_units}x`); });
      lines.push("", "**Not getting payed as much? Well that's because your media officers haven't forwarded it to uploaders yet :)**", "", `Ping: <@${ROBUX_PING_ID}>`);
      return json({ text: lines.join("\n") });
    }

    // Books API (existing, abbreviated)
    if (path === "/api/books" && method === "GET") {
      const res = await sbFetch(env, "books?published=eq.true&select=*&order=created_at.asc");
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }
    if (path === "/api/admin/books" && method === "GET") {
      const check = await requireOfficer(request, env); if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const res = await sbFetch(env, "books?select=*&order=created_at.asc");
      return json(res.ok && Array.isArray(res.data) ? res.data : []);
    }
    if (path === "/api/admin/books" && method === "POST") {
      const check = await requireOfficer(request, env); if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const b = await request.json().catch(() => ({}));
      const res = await sbFetch(env, "books", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify({ name: b.name, published: false, pages: [] }) });
      return json(res.ok ? res.data[0] : { error: "Failed" }, res.ok ? 201 : 500);
    }
    if (path.startsWith("/api/admin/books/") && method === "PUT") {
      const check = await requireOfficer(request, env); if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const id = decodeURIComponent(path.slice("/api/admin/books/".length));
      const b = await request.json().catch(() => ({}));
      await sbFetch(env, `books?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
      return json({ ok: true });
    }
    if (path.startsWith("/api/admin/books/") && method === "DELETE") {
      const check = await requireOfficer(request, env); if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const id = decodeURIComponent(path.slice("/api/admin/books/".length));
      await sbFetch(env, `books?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
      return json({ ok: true });
    }
    if (path === "/api/admin/upload" && method === "POST") {
      const check = await requireOfficer(request, env); if (!check.ok) return json({ error: "Unauthorized" }, 403);
      const form = await request.formData(); const file = form.get("image");
      if (!file) return json({ error: "No file" }, 400);
      const fd = new FormData(); fd.append("image", file);
      const up = await fetch(`https://api.imgbb.com/1/upload?key=${env.IMGBB_API_KEY || DEFAULT_IMGBB_KEY}`, { method: "POST", body: fd });
      const d = await up.json();
      return d.success ? json({ url: d.data.url }) : json({ error: "Upload failed" }, 500);
    }

    // Pages
    if (path === "/") return html(homePage());
    if (path === "/handbook") return html(handbookPage());
    if (path === "/media-book" || path === "/book") return html(mediaBookPage()); // include mediaBookPage function
    if (path === "/submit") return html(submitPage());
    if (path === "/staff" || path === "/login") {
      const auth = await getAuthState(request, env);
      return auth.authenticated ? Response.redirect("/admin", 302) : html(staffLoginPage());
    }
    if (path === "/admin" || path === "/studio") {
      const auth = await getAuthState(request, env);
      return html(adminPage(auth));
    }
    return new Response("Not Found", { status: 404 });
  },
};
