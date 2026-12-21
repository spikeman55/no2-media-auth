function generateState() {
  return crypto.randomUUID();
}

async function fetchRoles(accessToken, guildId) {
  const response = await fetch(
    `https://discord.com/api/v10/users/@me/guilds/${guildId}/member`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!response.ok) {
    if (response.status === 404) {
      return { error: "You are not a member of this server." };
    }
    return { error: `Discord API error: ${response.status}` };
  }

  const memberData = await response.json();
  return { roles: memberData.roles || [], user: memberData.user };
}

export default {
  async fetch(request, env, ctx) {
    // env is only available inside this function
    const CLIENT_ID = env.DISCORD_CLIENT_ID;
    const CLIENT_SECRET = env.DISCORD_CLIENT_SECRET;
    const REDIRECT_URI = env.DISCORD_REDIRECT_URI;
    const GUILD_ID = env.GUILD_ID;

    const url = new URL(request.url);

    // --- Home page ---
    if (url.pathname === "/") {
      const state = generateState();
      const authUrl = new URL("https://discord.com/api/oauth2/authorize");
      authUrl.searchParams.set("client_id", CLIENT_ID);
      authUrl.searchParams.set("redirect_uri", REDIRECT_URI);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "identify guilds.members.read");
      authUrl.searchParams.set("state", state);

      return new Response(
        `<!DOCTYPE html>
        <html>
          <head><title>No.2 Media Auth</title></head>
          <body style="font-family: sans-serif; text-align: center; padding: 2rem;">
            <h1>No.2 Media Team Portal</h1>
            <p>Log in with Discord to see your roles.</p>
            <a href="${authUrl.toString()}" style="padding: 0.75rem 1.5rem; background: #5865F2; color: white; text-decoration: none; border-radius: 5px;">
              Login with Discord
            </a>
          </body>
        </html>`,
        { headers: { "Content-Type": "text/html" } }
      );
    }

    // --- OAuth callback ---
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
      const result = await fetchRoles(accessToken, GUILD_ID);

      if (result.error) {
        return new Response(
          `<h1>Access Denied</h1><p>${result.error}</p><p><a href="/">Go back</a></p>`,
          { headers: { "Content-Type": "text/html" }, status: 403 }
        );
      }

      const roles = result.roles;
      const roleList =
        roles.length > 0
          ? roles.map((id) => `<li>Role ID: <code>${id}</code></li>`).join("")
          : "<li>You have no roles in this server.</li>";

      return new Response(
        `<!DOCTYPE html>
        <html>
          <head><title>Your Roles</title></head>
          <body style="font-family: sans-serif; padding: 2rem;">
            <h1>Welcome, ${result.user?.username || "User"}!</h1>
            <p>Your roles in the No.2 Media server:</p>
            <ul>${roleList}</ul>
            <p><a href="/">Home</a></p>
          </body>
        </html>`,
        { headers: { "Content-Type": "text/html" } }
      );
    }

    return new Response("Not found", { status: 404 });
  },
};
