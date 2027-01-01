const LOGO_URL = "https://i.ibb.co/GfMrmWGY/Media-Team-Logo.png";
const GUILD_ID = "1429761088601194518";

const ROLE_IDS = {
  SUPERVISOR: "1547662200104292402",
  ASST_DIRECTOR: "1462449464374460650",
  OFFICER: "1512548265617391666",
  DEPUTY: "1539548965064802366",
  DIRECTORSHIP: "1429762866302681098",
};

const OFFICER_ROLES = [
  ROLE_IDS.SUPERVISOR,
  ROLE_IDS.ASST_DIRECTOR,
  ROLE_IDS.OFFICER,
  ROLE_IDS.DEPUTY,
  ROLE_IDS.DIRECTORSHIP,
];

const ALL_WINGS_ROLES = [
  ROLE_IDS.SUPERVISOR,
  ROLE_IDS.ASST_DIRECTOR,
  ROLE_IDS.DIRECTORSHIP,
];

const WINGS = ["ELW", "JHC", "AMW"];

const DEFAULT_SB_URL = "https://boweiskkzqenllfjegby.supabase.co";
const DEFAULT_SB_KEY = "sb_publishable_Gu6f9RfESd4mr7AjcU3ZyA_xnJsgIQo";
const DEFAULT_IMGBB_KEY = "7f7b8cdbbdec50da36620b16c4addeba";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const html = (body, status = 200) =>
  new Response(body, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });

const esc = (s) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const cookie = (req, name) => {
  const raw = req.headers.get("Cookie") || "";
  const part = raw.split(";").map((c) => c.trim()).find((c) => c.startsWith(name + "="));
  return part ? part.slice(name.length + 1) : null;
};

const list = (v) =>
  String(v || "")
    .split(",")
    .map((x) => x.trim().toUpperCase())
    .filter(Boolean);

const sb = async (env, path, opts = {}) => {
  try {
    const url = (env.SUPABASE_URL || DEFAULT_SB_URL).replace(/\/$/, "");
    const key = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY || DEFAULT_SB_KEY;
    const res = await fetch(`${url}/rest/v1/${path}`, {
      ...opts,
      headers: { apikey: key, Authorization: `Bearer ${key}`, ...(opts.headers || {}) },
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 500, data: null };
  }
};

const getPersonnel = async (env, discordId) => {
  if (!discordId) return null;
  const res = await sb(env, `personnel?discord_id=eq.${encodeURIComponent(discordId)}&select=*`);
  return res.ok && Array.isArray(res.data) && res.data[0] ? res.data[0] : null;
};

const discordGet = async (path, token) => {
  try {
    const res = await fetch(`https://discord.com/api/v10${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cf: { cacheTtl: 0 },
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: await res.json() };
  } catch {
    return { ok: false, status: 500 };
  }
};

const discordMember = async (guildId, userId, token) => {
  try {
    const res = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${userId}`, {
      headers: { Authorization: `Bot ${token}` },
      cf: { cacheTtl: 0 },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
};

async function authState(request, env) {
  const token = cookie(request, "no2_session");
  if (!token) return { authed: false };

  const guildId = GUILD_ID;
  const guildsRes = await discordGet("/users/@me/guilds", token);
  if (!guildsRes.ok) {
    if (guildsRes.status === 401) return { authed: false };
    return { authed: true, inGuild: false, error: `guilds:${guildsRes.status}` };
  }

  const guilds = Array.isArray(guildsRes.data) ? guildsRes.data : [];
  const inGuild = guilds.some((g) => g.id === guildId);
  if (!inGuild) {
    return { authed: true, inGuild: false, guildCount: guilds.length, guildIds: guilds.map((g) => g.id) };
  }

  let user = null;
  let roles = [];
  const meRes = await discordGet("/users/@me", token);
  if (meRes.ok && meRes.data) user = meRes.data;

  let member = null;
  const memRes = await discordGet(`/users/@me/guilds/${guildId}/member`, token);
  if (memRes.ok && memRes.data) member = memRes.data;

  if (!user && member && member.user) user = member.user;
  if (member && Array.isArray(member.roles)) roles = member.roles;

  if (!user) return { authed: false };

  if (env.DISCORD_BOT_TOKEN) {
    const botMember = await discordMember(guildId, user.id, env.DISCORD_BOT_TOKEN);
    if (botMember && Array.isArray(botMember.roles)) roles = botMember.roles;
  }

  const personnel = await getPersonnel(env, user.id);
  const officerRoles = roles.filter((r) => OFFICER_ROLES.includes(r));
  const isOfficer = officerRoles.length > 0;
  const isUploader = !!personnel?.is_uploader;

  const extraRoles = [env.SENIOR_ROLE_ID, env.EDITOR_ROLE_ID, env.PHOTOGRAPHER_ROLE_ID].filter(Boolean);
  const isTeam = isOfficer || !!personnel || roles.some((r) => extraRoles.includes(r));

  return {
    authed: true,
    inGuild: true,
    isOfficer,
    isUploader,
    isTeam,
    canAllWings: officerRoles.some((r) => ALL_WINGS_ROLES.includes(r)),
    user: {
      id: user.id,
      name: user.global_name || user.username || "Member",
      avatar: user.avatar || null,
    },
    roles,
    personnel,
  };
}

const css = `<style>
  *{box-sizing:border-box}
  body{margin:0;font:14px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f4f6f9;color:#111827}
  a{color:inherit}
  .bar{background:#fff;border-bottom:1px solid #dbe2ea;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px}
  .brand{display:flex;align-items:center;gap:8px;font-weight:700;text-decoration:none}
  .brand img{height:28px}
  .nav{display:flex;gap:12px;align-items:center;font-size:13px}
  .nav a{text-decoration:none;color:#4b5563;font-weight:600}
  .nav a.on{color:#111827}
  .wrap{max-width:860px;margin:24px auto;padding:0 16px}
  .box{background:#fff;border:1px solid #dbe2ea;border-radius:8px;padding:16px;margin-bottom:16px}
  h1{font-size:20px;margin:0 0 4px}
  h2{font-size:15px;margin:0 0 12px}
  label{display:block;font-size:12px;font-weight:700;margin-bottom:4px;color:#374151}
  input,select{padding:8px 10px;border:1px solid #cbd5e1;border-radius:6px;font:inherit;background:#fff;width:100%}
  .row{display:flex;gap:12px;flex-wrap:wrap}
  .row>div{flex:1;min-width:200px}
  .f{margin-bottom:12px}
  .btn{display:inline-flex;align-items:center;padding:8px 12px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;font-weight:600;font-size:13px;text-decoration:none;cursor:pointer;color:#111827}
  .btn:hover{background:#f1f5f9}
  .btn-p{background:#1f2937;color:#fff;border-color:#1f2937}
  .btn-p:hover{background:#111827}
  .btn-g{background:#dcfce7;color:#166534;border-color:#86efac}
  .btn-r{background:#fee2e2;color:#991b1b;border-color:#fca5a5}
  .btn-s{padding:5px 8px;font-size:12px}
  .muted{color:#6b7280;font-size:13px}
  .item{display:flex;gap:10px;align-items:flex-start;justify-content:space-between;padding:10px 0;border-top:1px solid #e5e7eb;flex-wrap:wrap}
  .item:first-child{border-top:0}
  .thumb{width:64px;height:44px;object-fit:cover;border-radius:4px;border:1px solid #dbe2ea;background:#eef2f6;flex-shrink:0}
  .tag{display:inline-block;padding:1px 6px;border-radius:4px;font-size:11px;font-weight:700;background:#e5e7eb;color:#374151;margin-left:4px}
  .warn{background:#fef3c7;color:#92400e}
  .info{background:#e0f2fe;color:#075985}
  .ok{background:#dcfce7;color:#166534}
  .bad{background:#fee2e2;color:#991b1b}
  .tabs{display:flex;gap:6px;margin-bottom:12px}
  .tabs .btn{flex:1;justify-content:center}
  .tabs .on{background:#1f2937;color:#fff;border-color:#1f2937}
  .hidden{display:none}
  .err{color:#991b1b;font-size:12px;margin-top:8px}
  code{background:#f1f5f9;padding:2px 4px;border-radius:4px;font-size:12px}
</style>`;

const shell = (title, active, content, user) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} — No.2 Media</title>
<link rel="icon" href="${LOGO_URL}">
${css}
</head>
<body>
<div class="bar">
  <a class="brand" href="/"><img src="${LOGO_URL}" alt=""> No.2 Media</a>
  ${user ? `<div class="nav">
    <a href="/submit" class="${active === "submit" ? "on" : ""}">Submit</a>
    ${(user.isOfficer || user.isUploader) ? `<a href="/admin" class="${active === "admin" ? "on" : ""}">Officer</a>` : ""}
    <a href="/api/auth/logout">Logout</a>
  </div>` : ""}
</div>
${content}
</body>
</html>`;

const loginView = (note = "") => shell("Login", "", `
<div class="wrap" style="max-width:380px;margin-top:12vh">
  <div class="box" style="text-align:center">
    <img src="${LOGO_URL}" style="height:52px;margin-bottom:8px">
    <h1>No.2 Media Team</h1>
    <p class="muted" style="margin:0 0 16px">Team members only. Log in with Discord to continue.</p>
    ${note ? `<div class="err" style="margin-bottom:12px">${esc(note)}</div>` : ""}
    <a class="btn btn-p" style="width:100%;justify-content:center" href="/api/auth/login">Login with Discord</a>
  </div>
</div>`, null);

const deniedView = (state, msg) => shell("Denied", "", `
<div class="wrap" style="max-width:420px;margin-top:12vh">
  <div class="box" style="text-align:center">
    <h1>Access Denied</h1>
    <p class="muted">${esc(msg)}</p>
    <p class="muted" style="font-size:11px">User: ${esc(state.user?.id || "?")} · Guilds found: ${esc(state.guildCount ?? "?")}</p>
    <a class="btn" href="/api/auth/reauth">Re-login</a>
    <a class="btn" href="/api/auth/logout">Logout</a>
  </div>
</div>`, null);

const submitView = (state) => shell("Submit", "submit", `
<div class="wrap">
  <div class="box" id="formBox"><h2>New Submission</h2><p class="muted">Loading...</p></div>
  <div class="box">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <h2 style="margin:0">Recent</h2>
      <button class="btn btn-s" onclick="loadSubs()">Refresh</button>
    </div>
    <div id="subs" class="muted">Loading...</div>
  </div>
</div>
<script>
let team=[], me=${JSON.stringify(state)};
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function badge(st){
  if(st==='PENDING_OFFICER') return '<span class="tag warn">Pending Officer</span>';
  if(st==='PENDING_UPLOAD') return '<span class="tag info">Approved</span>';
  if(st==='SENT') return '<span class="tag ok">Sent</span>';
  if(st==='DENIED') return '<span class="tag bad">Denied</span>';
  return '<span class="tag">'+esc(st)+'</span>';
}
async function loadSubs(){
  const el=document.getElementById('subs');
  const r=await fetch('/api/my/submissions');
  const d=await r.json();
  if(!d.length){ el.innerHTML='No submissions.'; return; }
  el.innerHTML=d.map(s=>{
    const img=s.media_url?'<img class="thumb" src="'+esc(s.media_url)+'">':'<div class="thumb"></div>';
    let rej='';
    if(s.status==='DENIED'){
      const parts=[...(s.denial_reasons||[]),s.denial_custom].filter(Boolean);
      if(parts.length) rej='<div class="err">'+esc(parts.join('; '))+'</div>';
    }
    return '<div class="item">'+img+'<div style="flex:1"><strong>'+esc(s.title)+'</strong> <span class="tag">'+esc(s.wing)+'</span> '+badge(s.status)+
      '<div class="muted">Ed: '+esc(s.editor_name||'')+' · Photo: '+esc(s.photographer_name||'N/A')+'</div>'+rej+'</div></div>';
  }).join('');
}
async function init(){
  const [tRes,sRes]=await Promise.all([fetch('/api/team'),fetch('/api/my/submissions')]);
  team=await tRes.json();
  const p=me.personnel||{};
  const id=String(me.user.id);
  const name=(me.user.name||'Member')+' (You)';
  const roles=String(p.roles||'').toUpperCase().split(',').filter(Boolean);
  const wings=String(p.wings||'').toUpperCase().split(',').filter(Boolean);
  const edList=team.filter(x=>String(x.roles||'').toUpperCase().includes('EDITOR')&&x.discord_id);
  const phList=team.filter(x=>String(x.roles||'').toUpperCase().includes('PHOTOGRAPHER')&&x.discord_id);
  const meEd=me.isOfficer||roles.includes('EDITOR')||!team.length;
  const mePh=me.isOfficer||roles.includes('PHOTOGRAPHER');
  if(meEd&&!edList.some(x=>String(x.discord_id)===id)) edList.unshift({discord_id:id,name});
  if(mePh&&!phList.some(x=>String(x.discord_id)===id)) phList.unshift({discord_id:id,name});
  const edOpts=edList.map(x=>'<option value="'+esc(x.discord_id)+'">'+esc(x.name)+'</option>').join('');
  const phOpts='<option value="">None</option>'+phList.map(x=>'<option value="'+esc(x.discord_id)+'">'+esc(x.name)+'</option>').join('');
  const wList=(me.canAllWings||!wings.length)?${JSON.stringify(WINGS)}:wings;
  const wField=wList.length>1?'<div class="f"><label>Wing</label><select id="wing">'+wList.map(w=>'<option>'+w+'</option>').join('')+'</select></div>':'<input id="wing" type="hidden" value="'+esc(wList[0])+'">';
  document.getElementById('formBox').innerHTML=
    '<h2>New Submission</h2>'+
    '<div class="f"><label>Title</label><input id="title" placeholder="Title"></div>'+
    '<div class="row"><div class="f"><label>Image File</label><input id="file" type="file" accept="image/*"></div>'+
    '<div class="f"><label>or Image URL</label><input id="url" placeholder="https://..."></div></div>'+
    '<div class="row"><div class="f"><label>Editor</label><select id="ed">'+edOpts+'</select></div>'+
    '<div class="f"><label>Photographer (optional)</label><select id="ph">'+phOpts+'</select></div></div>'+
    wField+
    '<button class="btn btn-p" id="btn" onclick="submitForm()">Submit</button>';
  if(meEd) document.getElementById('ed').value=id;
  if(roles.includes('PHOTOGRAPHER')&&!roles.includes('EDITOR')) document.getElementById('ph').value=id;
  loadSubs();
}
window.submitForm=async()=>{
  const btn=document.getElementById('btn');
  const title=document.getElementById('title').value.trim();
  const ed=document.getElementById('ed').value;
  const ph=document.getElementById('ph').value;
  const wing=document.getElementById('wing').value;
  const file=document.getElementById('file').files[0];
  const url=document.getElementById('url').value.trim();
  if(!title||!ed||(!file&&!url)) return alert('Title, Editor and Image required');
  btn.disabled=true; btn.textContent='Submitting...';
  const fd=new FormData();
  fd.append('title',title); fd.append('editorId',ed); fd.append('photographerId',ph||''); fd.append('wing',wing);
  if(url) fd.append('mediaUrl',url);
  if(file) fd.append('image',file);
  const r=await fetch('/api/submit',{method:'POST',body:fd});
  const d=await r.json();
  if(!r.ok) alert(d.error||'Failed');
  else{ document.getElementById('title').value=''; document.getElementById('url').value=''; document.getElementById('file').value=''; loadSubs(); }
  btn.disabled=false; btn.textContent='Submit';
};
init();
</script>`, state);

const adminView = (state) => shell("Officer", "admin", `
<div class="wrap">
  <div class="tabs">
    ${state.isOfficer ? '<button class="btn on" id="tSub" onclick="tab(0)">Submissions</button>' : ''}
    <button class="btn ${!state.isOfficer ? 'on' : ''}" id="tQ" onclick="tab(1)">Upload Queue</button>
    ${state.isOfficer ? '<button class="btn" id="tPer" onclick="tab(2)">Personnel</button>' : ''}
  </div>
  ${state.isOfficer ? `<div id="p0" class="box"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Submissions</h2><button class="btn btn-s" onclick="loadSubs()">Refresh</button></div><div id="subList" class="muted">Loading...</div></div>` : ''}
  <div id="p1" class="box ${state.isOfficer ? 'hidden' : ''}"><div style="display:flex;justify-content:space-between;margin-bottom:8px"><h2 style="margin:0">Upload Queue</h2><button class="btn btn-s" onclick="loadQ()">Refresh</button></div><div id="qList" class="muted">Loading...</div></div>
  ${state.isOfficer ? `<div id="p2" class="box hidden">
    <h2>Add / Edit Personnel</h2>
    <div class="row">
      <div class="f"><label>Name</label><input id="pn"></div>
      <div class="f"><label>Discord ID</label><input id="pd"></div>
      <div class="f"><label>Wings</label><select id="pw"><option>ELW</option><option>JHC</option><option>AMW</option><option>ELW,JHC</option><option>ELW,AMW</option><option>JHC,AMW</option><option>ELW,JHC,AMW</option></select></div>
    </div>
    <div class="row">
      <div class="f"><label>Roles</label><select id="pr"><option>PHOTOGRAPHER</option><option>EDITOR</option><option>PHOTOGRAPHER,EDITOR</option><option>SENIOR</option></select></div>
      <div class="f"><label>Uploader</label><select id="pu"><option value="false">No</option><option value="true">Yes</option></select></div>
      <div class="f" style="display:flex;align-items:flex-end"><button class="btn btn-p" style="width:100%" onclick="saveP()">Save</button></div>
    </div>
    <div style="display:flex;justify-content:space-between;margin:12px 0 8px"><h2 style="margin:0">Roster</h2><button class="btn btn-s" onclick="loadP()">Refresh</button></div>
    <div id="pList" class="muted">Loading...</div>
  </div>` : ''}
</div>
<script>
let isOff=${JSON.stringify(state.isOfficer)};
const esc=s=>String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function badge(st){
  if(st==='PENDING_OFFICER') return '<span class="tag warn">Pending Officer</span>';
  if(st==='PENDING_UPLOAD') return '<span class="tag info">Pending Upload</span>';
  if(st==='SENT') return '<span class="tag ok">Sent</span>';
  if(st==='DENIED') return '<span class="tag bad">Denied</span>';
  return '<span class="tag">'+esc(st)+'</span>';
}
window.tab=n=>{
  ['p0','p1','p2'].forEach((id,i)=>{ const e=document.getElementById(id); if(e) e.classList.toggle('hidden',i!==n); });
  ['tSub','tQ','tPer'].forEach((id,i)=>{ const e=document.getElementById(id); if(e) e.classList.toggle('on',i===n); });
  if(n===0) loadSubs(); if(n===1) loadQ(); if(n===2) loadP();
};
async function loadSubs(){
  const el=document.getElementById('subList'); if(!el) return;
  const d=await (await fetch('/api/admin/submissions')).json();
  if(!d.length){ el.textContent='None.'; return; }
  el.innerHTML=d.map(s=>{
    const img=s.media_url?'<img class="thumb" src="'+esc(s.media_url)+'">':'<div class="thumb"></div>';
    let rej='';
    if(s.status==='DENIED'){
      const parts=[...(s.denial_reasons||[]),s.denial_custom].filter(Boolean);
      if(parts.length) rej='<div class="err">'+esc(parts.join('; '))+'</div>';
    }
    const btns=s.status==='PENDING_OFFICER'?'<button class="btn btn-s btn-g" onclick="approve(\\''+s.id+'\\')">Approve</button> <button class="btn btn-s btn-r" onclick="deny(\\''+s.id+'\\')">Deny</button>':'';
    return '<div class="item">'+img+'<div style="flex:1"><strong>'+esc(s.title)+'</strong> <span class="tag">'+esc(s.wing)+'</span> '+badge(s.status)+
      '<div class="muted">Sub: '+esc(s.submitter_name||'')+' · Ed: '+esc(s.editor_name||'')+' · Ph: '+esc(s.photographer_name||'N/A')+'</div>'+rej+'</div><div>'+btns+'</div></div>';
  }).join('');
}
window.approve=async id=>{
  await fetch('/api/admin/submissions/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'approve'})});
  loadSubs();
};
window.deny=async id=>{
  const reasons=['Spelling/grammar mistakes','Unrelated to No.2 Group','Missing No.2 branding/logo','AI generated without approval','Low quality / unwanted UI','Batch too small (min 2-3)'];
  const selected=[];
  for(const r of reasons){ if(confirm('Deny for: '+r+'?')) selected.push(r); }
  const custom=prompt('Custom reason (optional):')||'';
  await fetch('/api/admin/submissions/'+encodeURIComponent(id),{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'deny',denialReasons:selected,denialCustom:custom})});
  loadSubs();
};
async function loadQ(){
  const el=document.getElementById('qList'); if(!el) return;
  const d=await (await fetch('/api/uploader/queue')).json();
  if(!d.length){ el.textContent='Queue empty.'; return; }
  el.innerHTML=d.map(s=>{
    const img='<img class="thumb" src="'+esc(s.media_url)+'">';
    return '<div class="item">'+img+'<div style="flex:1"><strong>'+esc(s.title)+'</strong> <span class="tag">'+esc(s.wing)+'</span>'+
      '<div class="muted">Sub: '+esc(s.submitter_name||'')+' · Ed: '+esc(s.editor_name||'')+' · Ph: '+esc(s.photographer_name||'N/A')+'</div></div>'+
      '<div><label style="display:flex;gap:6px;align-items:center;font-weight:400"><input type="checkbox" id="c'+s.id+'" style="width:auto"> Sent</label>'+
      '<button class="btn btn-s btn-p" onclick="markSent(\\''+s.id+'\\')">Confirm</button></div></div>';
  }).join('');
}
window.markSent=async id=>{
  const c=document.getElementById('c'+id);
  if(!c||!c.checked) return alert('Tick Sent first');
  await fetch('/api/uploader/submissions/'+encodeURIComponent(id)+'/sent',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmed:true})});
  loadQ();
};
async function loadP(){
  const el=document.getElementById('pList'); if(!el) return;
  const d=await (await fetch('/api/admin/personnel')).json();
  if(!d.length){ el.textContent='No personnel.'; return; }
  el.innerHTML=d.map(p=>'<div class="item"><div><strong>'+esc(p.name)+'</strong> <span class="muted">'+esc(p.discord_id||'')+'</span><div class="muted">'+esc(p.wings)+' · '+esc(p.roles)+(p.is_uploader?' · Uploader':'')+'</div></div><button class="btn btn-s btn-r" onclick="delP(\\''+p.id+'\\')">Remove</button></div>').join('');
}
window.saveP=async()=>{
  const payload={name:document.getElementById('pn').value.trim(),discord_id:document.getElementById('pd').value.trim(),wings:document.getElementById('pw').value,roles:document.getElementById('pr').value,is_uploader:document.getElementById('pu').value==='true'};
  if(!payload.name) return alert('Name required');
  const r=await fetch('/api/admin/personnel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  if(!r.ok) return alert('Save failed');
  document.getElementById('pn').value=''; document.getElementById('pd').value=''; loadP();
};
window.delP=async id=>{
  if(!confirm('Remove?')) return;
  await fetch('/api/admin/personnel/'+encodeURIComponent(id),{method:'DELETE'});
  loadP();
};
if(isOff) loadSubs(); loadQ(); if(isOff) loadP();
</script>`, state);

export default {
  async fetch(request, env) {
    try {
      const u = new URL(request.url);
      const p = u.pathname;
      const m = request.method;
      const CID = env.DISCORD_CLIENT_ID;
      const CSEC = env.DISCORD_CLIENT_SECRET;
      const RURI = env.DISCORD_REDIRECT_URI;

      if (p === "/api/auth/login" || p === "/api/auth/reauth") {
        if (!CID || !RURI) return html("Set DISCORD_CLIENT_ID and DISCORD_REDIRECT_URI", 500);
        const state = crypto.randomUUID();
        const a = new URL("https://discord.com/api/oauth2/authorize");
        a.searchParams.set("client_id", CID);
        a.searchParams.set("redirect_uri", RURI);
        a.searchParams.set("response_type", "code");
        a.searchParams.set("scope", "identify guilds guilds.members.read");
        a.searchParams.set("prompt", "consent");
        a.searchParams.set("state", state);
        const h = new Headers();
        h.set("Location", a.toString());
        h.append("Set-Cookie", `no2_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`);
        if (p === "/api/auth/reauth") h.append("Set-Cookie", "no2_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
        return new Response(null, { status: 302, headers: h });
      }

      if (p === "/api/auth/callback") {
        const code = u.searchParams.get("code");
        const state = u.searchParams.get("state");
        const saved = cookie(request, "no2_state");
        if (!code || !state || state !== saved) return html("OAuth state error. <a href='/api/auth/login'>Retry</a>", 400);
        const tr = await fetch("https://discord.com/api/oauth2/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: CID, client_secret: CSEC, grant_type: "authorization_code", code, redirect_uri: RURI }),
        });
        if (!tr.ok) return html("Token exchange failed", 500);
        const td = await tr.json();
        const h = new Headers();
        h.set("Location", "/");
        h.append("Set-Cookie", `no2_session=${td.access_token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`);
        return new Response(null, { status: 302, headers: h });
      }

      if (p === "/api/auth/logout") {
        const h = new Headers();
        h.set("Location", "/");
        h.append("Set-Cookie", "no2_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0");
        return new Response(null, { status: 302, headers: h });
      }

      if (p === "/api/me") return json(await authState(request, env));

      if (p === "/api/team") {
        const st = await authState(request, env);
        if (!st.authed) return json([], 401);
        const res = await sb(env, "personnel?select=id,name,discord_id,wings,roles,is_uploader&order(name.asc)");
        return json(res.ok && Array.isArray(res.data) ? res.data : []);
      }

      if (p === "/api/my/submissions") {
        const st = await authState(request, env);
        if (!st.authed) return json([], 401);
        const uid = st.user.id;
        const res = await sb(env, `submissions?or=(submitter_discord_id.eq.${uid},editor_id.eq.${uid})&select=*&order=created_at.desc&limit=25`);
        return json(res.ok && Array.isArray(res.data) ? res.data : []);
      }

      if (p === "/api/submit" && m === "POST") {
        const st = await authState(request, env);
        if (!st.authed || !st.isTeam) return json({ error: "Not authorized" }, 403);
        try {
          const f = await request.formData();
          const title = String(f.get("title") || "").trim();
          const editorId = String(f.get("editorId") || "").trim();
          const phId = String(f.get("photographerId") || "").trim();
          const wing = String(f.get("wing") || "").trim().toUpperCase();
          let url = String(f.get("mediaUrl") || "").trim();
          const file = f.get("image");
          if (!title || !editorId || !WINGS.includes(wing)) return json({ error: "Missing fields" }, 400);
          if (!st.isOfficer && st.personnel) {
            const ws = list(st.personnel.wings);
            if (ws.length && !ws.includes(wing)) return json({ error: "Wrong wing" }, 403);
          }
          const pRes = await sb(env, "personnel?select=*");
          const people = pRes.ok && Array.isArray(pRes.data) ? pRes.data : [];
          const ed = people.find(x => String(x.discord_id) === editorId) || (editorId === String(st.user.id) ? { discord_id: st.user.id, name: st.user.name } : null);
          if (!ed) return json({ error: "Editor not found" }, 400);
          const ph = phId ? (people.find(x => String(x.discord_id) === phId) || (phId === String(st.user.id) ? { discord_id: st.user.id, name: st.user.name } : null)) : null;
          if (!url && file && typeof file !== "string") {
            const fd = new FormData();
            fd.append("image", file, file.name || "image.png");
            const key = env.IMGBB_API_KEY || DEFAULT_IMGBB_KEY;
            const up = await fetch(`https://api.imgbb.com/1/upload?key=${key}`, { method: "POST", body: fd });
            const ud = await up.json();
            if (!ud.success) return json({ error: "Image upload failed" }, 500);
            url = ud.data.url;
          }
          if (!url) return json({ error: "Image required" }, 400);
          const ins = await sb(env, "submissions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Prefer: "return=representation" },
            body: JSON.stringify({
              title, media_url: url, wing,
              submitter_discord_id: st.user.id, submitter_name: st.user.name,
              editor_id: editorId, editor_name: ed.name,
              photographer_id: phId || null, photographer_name: ph ? ph.name : null,
              status: "PENDING_OFFICER", created_at: new Date().toISOString(),
            }),
          });
          return ins.ok ? json({ ok: true }, 201) : json({ error: "DB error" }, 500);
        } catch { return json({ error: "Submit error" }, 500); }
      }

      if (p === "/api/admin/submissions" && m === "GET") {
        const st = await authState(request, env);
        if (!st.authed || !st.isOfficer) return json([], 403);
        const res = await sb(env, "submissions?select=*&order=created_at.desc");
        let d = res.ok && Array.isArray(res.data) ? res.data : [];
        if (!st.canAllWings && st.personnel) {
          const ws = list(st.personnel.wings);
          if (ws.length) d = d.filter(x => ws.includes(String(x.wing || "").toUpperCase()));
        }
        return json(d);
      }

      if (p.startsWith("/api/admin/submissions/") && m === "PUT") {
        const st = await authState(request, env);
        if (!st.authed || !st.isOfficer) return json({ error: "Forbidden" }, 403);
        const id = decodeURIComponent(p.slice("/api/admin/submissions/".length));
        const b = await request.json().catch(() => ({}));
        const patch = { approved_by: st.user.name, approved_at: new Date().toISOString() };
        if (b.action === "approve") patch.status = "PENDING_UPLOAD";
        else if (b.action === "deny") {
          patch.status = "DENIED";
          patch.denial_reasons = Array.isArray(b.denialReasons) ? b.denialReasons : [];
          patch.denial_custom = String(b.denialCustom || "");
        } else return json({ error: "Bad action" }, 400);
        const res = await sb(env, `submissions?id=eq.${encodeURIComponent(id)}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch),
        });
        return res.ok ? json({ ok: true }) : json({ error: "DB error" }, 500);
      }

      if (p === "/api/uploader/queue" && m === "GET") {
        const st = await authState(request, env);
        if (!st.authed || (!st.isOfficer && !st.isUploader)) return json([], 403);
        const res = await sb(env, "submissions?status=eq.PENDING_UPLOAD&select=*&order=created_at.asc");
        let d = res.ok && Array.isArray(res.data) ? res.data : [];
        if (!st.isOfficer && st.personnel) {
          const ws = list(st.personnel.wings);
          if (ws.length) d = d.filter(x => ws.includes(String(x.wing || "").toUpperCase()));
        }
        return json(d);
      }

      if (p.startsWith("/api/uploader/submissions/") && p.endsWith("/sent") && m === "PUT") {
        const st = await authState(request, env);
        if (!st.authed || (!st.isOfficer && !st.isUploader)) return json({ error: "Forbidden" }, 403);
        const id = decodeURIComponent(p.slice("/api/uploader/submissions/".length, -"/sent".length));
        const b = await request.json().catch(() => ({}));
        if (!b.confirmed) return json({ error: "Confirm required" }, 400);
        const res = await sb(env, `submissions?id=eq.${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "SENT", sent_by: st.user.name, sent_at: new Date().toISOString() }),
        });
        return res.ok ? json({ ok: true }) : json({ error: "DB error" }, 500);
      }

      if (p === "/api/admin/personnel" && m === "GET") {
        const st = await authState(request, env);
        if (!st.authed || !st.isOfficer) return json([], 403);
        const res = await sb(env, "personnel?select=*&order(name.asc)");
        return json(res.ok && Array.isArray(res.data) ? res.data : []);
      }

      if (p === "/api/admin/personnel" && m === "POST") {
        const st = await authState(request, env);
        if (!st.authed || !st.isOfficer) return json({ error: "Forbidden" }, 403);
        const b = await request.json().catch(() => ({}));
        const name = String(b.name || "").trim();
        if (!name) return json({ error: "Name required" }, 400);
        const did = String(b.discord_id || "").trim() || null;
        const data = {
          name, discord_id: did,
          wings: String(b.wings || "ELW").toUpperCase(),
          roles: String(b.roles || "PHOTOGRAPHER").toUpperCase(),
          is_uploader: !!b.is_uploader,
          updated_at: new Date().toISOString(),
        };
        const ex = did ? await getPersonnel(env, did) : null;
        if (ex) {
          const res = await sb(env, `personnel?id=eq.${encodeURIComponent(ex.id)}`, {
            method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
          });
          return res.ok ? json({ ok: true }) : json({ error: "DB error" }, 500);
        }
        const res = await sb(env, "personnel", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, created_at: new Date().toISOString() }),
        });
        return res.ok ? json({ ok: true }) : json({ error: "DB error" }, 500);
      }

      if (p.startsWith("/api/admin/personnel/") && m === "DELETE") {
        const st = await authState(request, env);
        if (!st.authed || !st.isOfficer) return json({ error: "Forbidden" }, 403);
        const id = decodeURIComponent(p.slice("/api/admin/personnel/".length));
        await sb(env, `personnel?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
        return json({ ok: true });
      }

      // Pages
      const st = await authState(request, env);

      if (p === "/admin" || p === "/staff" || p === "/studio") {
        if (!st.authed) return html(loginView());
        if (!st.inGuild) return html(deniedView(st, "Not in No.2 Group Discord server."));
        if (!st.isOfficer && !st.isUploader) return html(deniedView(st, "No Officer or Uploader role."));
        return html(adminView(st));
      }

      if (p === "/" || p === "/submit") {
        if (!st.authed) return html(loginView());
        if (!st.inGuild) return html(deniedView(st, "Not in No.2 Group Discord server."));
        if (!st.isTeam) return html(deniedView(st, "Not on the Media Team roster."));
        return html(submitView(st));
      }

      return html(loginView());
    } catch (e) {
      return html(`Error: ${esc(e?.message || e)}`, 500);
    }
  },
};
