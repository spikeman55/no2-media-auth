import APP_HTML from "./app.html";

const ALLOWED_ROLES = [
  "1568032035644112930",
  "1568032078342389891",
  "1568031964844261438",
];

function generateState() {
  return crypto.randomUUID();
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...extraHeaders },
  });
}

async function getDiscordMember(accessToken, guildId) {
  const res = await fetch(
    `https://discord.com/api/v10/users/@me/guilds/${guildId}/member`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!res.ok) {
    return { error: res.status === 404 ? "not_member" : "discord_error", status: res.status };
  }

  const member = await res.json();
  return { member };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const CLIENT_ID = env.DISCORD_CLIENT_ID;
    const CLIENT_SECRET = env.DISCORD_CLIENT_SECRET;
    const REDIRECT_URI = env.DISCORD_REDIRECT_URI;
    const GUILD_ID = env.GUILD_ID || "1429761088601194518";

    // --- Login ---
    if (url.pathname === "/api/auth/login") {
      const authUrl = new URL("https://discord.com/api/oauth2/authorize");
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "identify guilds.members.read");
      authUrl.searchParams.set("state", generateState());
      return Response.redirect(authUrl.toString(), 302);
    }

    // --- Callback ---
    if (url.pathname === "/api/auth/callback") {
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

      if (!tokenRes.ok) return new Response("Token exchange failed", { status: 500 });

      const tokenData = await tokenRes.json();
      const response = new Response(null, {
        status: 302,
        headers: { Location: "/?admin=1" },
      });
      response.headers.set(
        "Set-Cookie",
        `access_token=${tokenData.access_token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=604800`
      );
      return response;
    }

    // --- Logout ---
    if (url.pathname === "/api/auth/logout") {
      return json({ ok: true }, 200, {
        "Set-Cookie": "access_token=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0",
      });
    }

    // --- Current user / role check ---
    if (url.pathname === "/api/me") {
      const cookie = request.headers.get("Cookie") || "";
      const match = cookie.split(";").map(c => c.trim()).find(c => c.startsWith("access_token="));
      if (!match) return json({ authenticated: false });

      const accessToken = match.split("=")[1];
      const result = await getDiscordMember(accessToken, GUILD_ID);

      if (result.error) {
        return json({
          authenticated: true,
          member: false,
          authorized: false,
          error: result.error,
        });
      }

      const member = result.member;
      const roles = member.roles || [];
      const matchedRole = roles.find(r => ALLOWED_ROLES.includes(r)) || null;

      return json({
        authenticated: true,
        member: true,
        authorized: !!matchedRole,
        matchedRole,
        roles,
        user: {
          id: member.user?.id,
          username: member.user?.username || "Member",
          global_name: member.user?.global_name || member.user?.username || "Member",
          avatar: member.user?.avatar || null,
        },
      });
    }

    // --- Serve frontend ---
    if (request.method === "GET") {
      return new Response(APP_HTML, {
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }

    return new Response("Not found", { status: 404 });
  },
};
