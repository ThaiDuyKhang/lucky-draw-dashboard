// Cloudflare Worker: phục vụ web tĩnh (thư mục html/), API, đăng nhập và tài khoản.
//
// Vòng quay chính (giữ như cũ):  /  /dashboard  /bang-danh-sach/  /party/  /login
//   - Mật khẩu: biến bí mật ADMIN_PASSWORD (chưa đặt thì dùng 12345678).
// Vòng quay riêng:                /v/<mã>/ ... (cùng các trang như trên, dữ liệu tách riêng)
//   - Tạo tại /tao-vong-quay/ (đặt mật khẩu riêng) hoặc trong /tai-khoan/.
// Tài khoản:                       /tai-khoan/  (email + mật khẩu; Google nếu đặt GOOGLE_CLIENT_ID/SECRET)
//
// Biến môi trường tuỳ chọn:
//   SESSION_SECRET                 khoá ký phiên (không đặt thì tự sinh và lưu trong Durable Object)
//   GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET   bật "Đăng nhập bằng Google"
//   MAIL_SCRIPT_URL / MAIL_SCRIPT_SECRET      Apps Script gửi email quên mật khẩu
//                                              (không đặt thì dùng Apps Script của vòng quay chính)
import { LuckyDrawStore } from "./store.js";
import { DirectoryStore } from "./directory.js";
import { b64url, fromB64url, signToken, readToken, randomToken } from "./auth.js";
import { callAppsScript } from "./email.js";

export { LuckyDrawStore, DirectoryStore };

const SESSION_COOKIE = "ld_session"; // vòng quay chính
const ACCOUNT_COOKIE = "ld_account";
const ADMIN_PAGES = new Set(["/", "/index.html", "/dashboard", "/dashboard.html"]);
const WS_PAGES = new Set(["/", "/index.html", "/dashboard", "/bang-danh-sach/", "/party/", "/login"]);
const GLOBAL_PAGES = ["/tai-khoan", "/tao-vong-quay"];
const encoder = new TextEncoder();
const DEFAULT_PASSWORD = "12345678";
const WS_RE = /^\/v\/([a-z0-9]{8})(\/.*)?$/;

function adminPassword(env) {
  return env.ADMIN_PASSWORD || DEFAULT_PASSWORD;
}

function mainStore(env) {
  return env.STORE.get(env.STORE.idFromName("main"));
}

function wsStore(env, id) {
  return env.STORE.get(env.STORE.idFromName("ws:" + id));
}

function directory(env) {
  return env.DIRECTORY.get(env.DIRECTORY.idFromName("directory"));
}

let cachedSecret = null;
async function serverSecret(env) {
  if (env.SESSION_SECRET) return env.SESSION_SECRET;
  if (!cachedSecret) cachedSecret = await directory(env).serverSecret();
  return cachedSecret;
}

function json(data, status = 200, headers = {}) {
  const h = new Headers({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  for (const [k, v] of Object.entries(headers)) {
    if (Array.isArray(v)) v.forEach((x) => h.append(k, x));
    else h.set(k, v);
  }
  return new Response(JSON.stringify(data), { status, headers: h });
}

function ipOf(request) {
  return request.headers.get("CF-Connecting-IP") || "local";
}

async function readJson(request) {
  try {
    return (await request.json()) || {};
  } catch (e) {
    return {};
  }
}

function getCookie(request, name) {
  const header = request.headers.get("Cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

function setCookie(name, value, maxAgeSec, secure, path = "/") {
  return `${name}=${value}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure ? "; Secure" : ""}`;
}

// ---------- Phiên vòng quay chính (giữ định dạng cũ: đổi ADMIN_PASSWORD là mọi phiên hết hạn) ----------
async function mainSessionKey(env) {
  const raw = await crypto.subtle.digest("SHA-256", encoder.encode("lucky-draw:" + adminPassword(env)));
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function createMainSession(env, maxAgeSec) {
  const exp = String(Date.now() + maxAgeSec * 1000);
  const sig = await crypto.subtle.sign("HMAC", await mainSessionKey(env), encoder.encode(exp));
  return exp + "." + b64url(sig);
}

async function mainLoggedIn(request, env) {
  const [exp, sig] = getCookie(request, SESSION_COOKIE).split(".");
  if (!exp || !sig || !(Number(exp) > Date.now())) return false;
  try {
    return await crypto.subtle.verify("HMAC", await mainSessionKey(env), fromB64url(sig), encoder.encode(exp));
  } catch (e) {
    return false;
  }
}

async function mainPasswordMatches(input, env) {
  const a = await crypto.subtle.digest("SHA-256", encoder.encode(String(input || "")));
  const b = await crypto.subtle.digest("SHA-256", encoder.encode(adminPassword(env)));
  return crypto.subtle.timingSafeEqual(a, b);
}

// ---------- Tài khoản ----------
async function getAccount(request, env) {
  const token = getCookie(request, ACCOUNT_COOKIE);
  if (!token) return null;
  const p = await readToken(await serverSecret(env), token);
  if (!p || !p.uid) return null;
  const stamp = await directory(env).userStamp(p.uid);
  return stamp && stamp === p.st ? { uid: p.uid } : null;
}

async function accountCookie(env, user, stamp, remember, secure) {
  const maxAge = remember === false ? 12 * 3600 : 30 * 86400;
  const token = await signToken(await serverSecret(env), { uid: user.id, st: stamp, exp: Date.now() + maxAge * 1000 });
  return setCookie(ACCOUNT_COOKIE, token, maxAge, secure);
}

// ---------- Ngữ cảnh: vòng quay chính hay vòng quay riêng ----------
function wsCookieName(id) {
  return "ld_v_" + id;
}

async function wsCookie(env, id, stamp, maxAge, secure) {
  const token = await signToken(await serverSecret(env), { ws: id, st: stamp, exp: Date.now() + maxAge * 1000 });
  return setCookie(wsCookieName(id), token, maxAge, secure, "/v/" + id);
}

// ctx = { id, base, stub, meta } ; vòng quay chính: id = null, base = ""
async function isAdmin(request, env, ctx) {
  if (!ctx.id) return mainLoggedIn(request, env);
  const meta = ctx.meta;
  const p = await readToken(await serverSecret(env), getCookie(request, wsCookieName(ctx.id)));
  if (p && p.ws === ctx.id && p.st === meta.stamp) return true;
  const acc = await getAccount(request, env);
  return !!(acc && meta.ownerId && acc.uid === meta.ownerId);
}

// Trả file theo dải byte (Safari / iOS cần Range để phát âm thanh)
function rangeResponse(request, file) {
  const size = file.data.byteLength;
  const headers = {
    "Content-Type": file.type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  const range = (request.headers.get("Range") || "").match(/^bytes=(\d*)-(\d*)$/);
  if (range && (range[1] || range[2])) {
    let start = range[1] ? Number(range[1]) : size - Number(range[2]);
    let end = range[1] && range[2] ? Number(range[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(size - 1, end);
    if (start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    return new Response(file.data.slice(start, end + 1), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) },
    });
  }
  return new Response(file.data, { headers: { ...headers, "Content-Length": String(size) } });
}

function needHeader(request) {
  // Chống CSRF: header tuỳ chỉnh không gửi được từ trang web khác nếu không qua CORS
  return request.method !== "GET" && request.headers.get("X-LD-Admin") !== "1";
}

// ---------- API dùng chung toàn trang (không thuộc vòng quay nào) ----------
async function handleGlobalApi(request, env, url, path) {
  const method = request.method;
  const secure = url.protocol === "https:";
  const dir = directory(env);
  const ip = ipOf(request);

  // Party: lưu / mở bằng mã
  if (path === "/api/party-cloud" && method === "POST") {
    if (needHeader(request)) return json({ ok: false, error: "Thiếu header" }, 403);
    const body = await readJson(request);
    const res = await dir.partySave({ ip, code: body.code, token: body.token, data: body.data });
    return json(res, res.ok ? 200 : 400);
  }
  const pc = path.match(/^\/api\/party-cloud\/([A-Za-z0-9]{6})$/);
  if (pc && method === "GET") {
    const res = await dir.partyLoad({ ip, code: pc[1] });
    return json(res, res.ok ? 200 : 404);
  }

  // Tạo vòng quay riêng (không cần tài khoản)
  if (path === "/api/workspaces" && method === "POST") {
    if (needHeader(request)) return json({ ok: false, error: "Thiếu header" }, 403);
    const body = await readJson(request);
    const acc = await getAccount(request, env);
    const password = String(body.password || "");
    if (!acc && password.length < 6) return json({ ok: false, error: "Mật khẩu tối thiểu 6 ký tự" }, 400);
    if (password && password.length < 6) return json({ ok: false, error: "Mật khẩu tối thiểu 6 ký tự" }, 400);
    const reg = await dir.registerWorkspace({ ip, name: body.name, ownerId: acc ? acc.uid : null });
    if (!reg.ok) return json(reg, 429);
    const stub = wsStore(env, reg.id);
    await stub.initWorkspace({ id: reg.id, name: body.name, password: password || null, ownerId: acc ? acc.uid : null });
    const meta = await stub.getMeta();
    const maxAge = 30 * 86400;
    return json({ ok: true, id: reg.id, path: `/v/${reg.id}/` }, 200, { "Set-Cookie": await wsCookie(env, reg.id, meta.stamp, maxAge, secure) });
  }

  if (!path.startsWith("/api/account/")) return null;
  const action = path.slice("/api/account/".length);
  const google = !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

  // ----- Google OAuth -----
  if (action === "google" && method === "GET") {
    if (!google) return json({ ok: false, error: "Chưa bật đăng nhập Google" }, 404);
    const state = randomToken(16);
    const next = url.searchParams.get("next") || "/tai-khoan/";
    const q = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: url.origin + "/api/account/google/callback",
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    });
    return new Response(null, {
      status: 302,
      headers: {
        Location: "https://accounts.google.com/o/oauth2/v2/auth?" + q,
        "Set-Cookie": setCookie("ld_oauth", state + "|" + encodeURIComponent(/^\/(?!\/)/.test(next) ? next : "/tai-khoan/"), 600, secure, "/api/account"),
      },
    });
  }
  if (action === "google/callback" && method === "GET") {
    const [state, nextEnc] = getCookie(request, "ld_oauth").split("|");
    const fail = (msg) => Response.redirect(`${url.origin}/tai-khoan/?loi=${encodeURIComponent(msg)}`, 302);
    if (!google || !state || state !== url.searchParams.get("state")) return fail("Phiên đăng nhập Google không hợp lệ, vui lòng thử lại");
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: url.searchParams.get("code") || "",
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: url.origin + "/api/account/google/callback",
        grant_type: "authorization_code",
      }),
    });
    const tok = await tokenRes.json().catch(() => ({}));
    if (!tok.id_token) return fail("Google không trả về thông tin đăng nhập");
    let info = {};
    try {
      info = JSON.parse(new TextDecoder().decode(fromB64url(tok.id_token.split(".")[1])));
    } catch (e) {}
    if (info.aud !== env.GOOGLE_CLIENT_ID || !info.email || !info.email_verified) return fail("Email Google chưa được xác minh");
    const res = await dir.googleLogin({ email: info.email, sub: info.sub, name: info.name });
    const next = decodeURIComponent(nextEnc || "%2Ftai-khoan%2F");
    const headers = new Headers({ Location: url.origin + next });
    headers.append("Set-Cookie", await accountCookie(env, res.user, res.stamp, true, secure));
    headers.append("Set-Cookie", setCookie("ld_oauth", "", 0, secure, "/api/account"));
    return new Response(null, { status: 302, headers });
  }

  if (action === "me" && method === "GET") {
    const acc = await getAccount(request, env);
    const user = acc ? await dir.getUser(acc.uid) : null;
    if (user) delete user.stamp;
    return json({ ok: true, user, google });
  }

  if (method !== "POST") return json({ ok: false, error: "Not found" }, 404);
  if (needHeader(request)) return json({ ok: false, error: "Thiếu header" }, 403);
  const body = await readJson(request);

  if (action === "register") {
    const res = await dir.register({ ip, email: body.email, password: body.password, name: body.name });
    if (!res.ok) return json(res, 400);
    return json({ ok: true }, 200, { "Set-Cookie": await accountCookie(env, res.user, res.stamp, true, secure) });
  }
  if (action === "login") {
    const res = await dir.login({ ip, email: body.email, password: body.password });
    if (!res.ok) {
      await new Promise((r) => setTimeout(r, 600));
      return json(res, 401);
    }
    return json({ ok: true }, 200, { "Set-Cookie": await accountCookie(env, res.user, res.stamp, body.remember !== false, secure) });
  }
  if (action === "logout") {
    return json({ ok: true }, 200, { "Set-Cookie": setCookie(ACCOUNT_COOKIE, "", 0, secure) });
  }
  if (action === "forgot") {
    const res = await dir.createReset({ ip, email: body.email });
    if (!res.ok) return json(res, 429);
    if (res.token) {
      const link = `${url.origin}/tai-khoan/?dat-lai=${res.token}`;
      const html = `<p>Xin chào ${res.name},</p><p>Bạn (hoặc ai đó) vừa yêu cầu đặt lại mật khẩu tài khoản Vòng quay may mắn.</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;background:#2b6a46;color:#fff;border-radius:100px;text-decoration:none">Đặt lại mật khẩu</a></p>
<p>Liên kết có hiệu lực trong 60 phút. Nếu không phải bạn yêu cầu, hãy bỏ qua email này.</p>`;
      const text = `Đặt lại mật khẩu: ${link}\nLiên kết có hiệu lực trong 60 phút.`;
      const mail = { to: res.email, subject: "Đặt lại mật khẩu Vòng quay may mắn", html, text };
      let sent;
      if (env.MAIL_SCRIPT_URL) {
        sent = await callAppsScript(env.MAIL_SCRIPT_URL, { action: "sendEmail", to: mail.to, subject: mail.subject, htmlBody: html, textBody: text, name: "Vòng quay may mắn", secret: env.MAIL_SCRIPT_SECRET || "" });
      } else {
        sent = await mainStore(env).sendSystemEmail(mail);
      }
      if (!sent || !sent.ok) return json({ ok: false, error: "Máy chủ chưa gửi được email. Liên hệ quản trị trang để được hỗ trợ." }, 500);
    }
    return json({ ok: true, message: "Nếu email có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu trong vài phút." });
  }
  if (action === "reset") {
    const res = await dir.resetPassword({ token: body.token, password: body.password });
    if (!res.ok) return json(res, 400);
    return json({ ok: true }, 200, { "Set-Cookie": await accountCookie(env, res.user, res.stamp, true, secure) });
  }

  // Các thao tác cần đăng nhập tài khoản
  const acc = await getAccount(request, env);
  if (!acc) return json({ ok: false, error: "Vui lòng đăng nhập tài khoản", needAccount: true }, 401);

  if (action === "password") {
    const res = await dir.changePassword({ userId: acc.uid, current: body.current, next: body.next });
    if (!res.ok) return json(res, 400);
    const user = await dir.getUser(acc.uid);
    return json({ ok: true }, 200, { "Set-Cookie": await accountCookie(env, user, res.stamp, true, secure) });
  }
  if (action === "profile") {
    return json(await dir.updateProfile({ userId: acc.uid, name: body.name }));
  }
  if (action === "add-wheel") {
    // Gắn vòng quay có sẵn vào tài khoản: cần đúng mật khẩu của vòng quay đó
    const id = String(body.id || "").match(/([a-z0-9]{8})\/?$/)?.[1] || String(body.id || "").match(/\/v\/([a-z0-9]{8})/)?.[1];
    if (!id) return json({ ok: false, error: "Link hoặc mã vòng quay không hợp lệ" }, 400);
    const stub = wsStore(env, id);
    const meta = await stub.getMeta();
    if (!meta.exists) return json({ ok: false, error: "Không tìm thấy vòng quay này" }, 404);
    if (!(await stub.loginAllowed(ip))) return json({ ok: false, error: "Sai mật khẩu quá nhiều lần. Thử lại sau 10 phút." }, 429);
    if (meta.ownerId !== acc.uid && !(await stub.checkWorkspacePassword(body.password))) {
      await stub.loginFailed(ip);
      return json({ ok: false, error: "Sai mật khẩu vòng quay" }, 401);
    }
    if (meta.ownerId && meta.ownerId !== acc.uid) return json({ ok: false, error: "Vòng quay này đã thuộc tài khoản khác" }, 400);
    await stub.setWorkspaceOwner(acc.uid);
    await dir.addWorkspaceToUser(acc.uid, id);
    return json({ ok: true, id });
  }
  if (action === "remove-wheel") {
    const id = String(body.id || "");
    if (!/^[a-z0-9]{8}$/.test(id)) return json({ ok: false, error: "Mã không hợp lệ" }, 400);
    const stub = wsStore(env, id);
    const meta = await stub.getMeta();
    if (meta.exists && meta.ownerId === acc.uid) {
      if (!meta.hasPassword) return json({ ok: false, error: "Hãy đặt mật khẩu cho vòng quay này (Dashboard > Dữ liệu) trước khi bỏ khỏi tài khoản, nếu không sẽ không vào lại được." }, 400);
      await stub.setWorkspaceOwner(null);
    }
    return json(await dir.removeWorkspaceFromUser(acc.uid, id));
  }
  return json({ ok: false, error: "Not found" }, 404);
}

// ---------- API của một vòng quay ----------
async function handleApi(request, env, url, ctx, path) {
  const method = request.method;
  const stub = ctx.stub;
  const secure = url.protocol === "https:";

  if (path === "/api/state" && method === "GET") {
    return json(await stub.getPublicState());
  }

  if (path === "/api/party" && method === "GET") {
    return json(await stub.getPartyConfig());
  }

  const aud = path.match(/^\/api\/audio\/([a-z0-9]{6,32})$/);
  if (aud && method === "GET") {
    const audio = await stub.getAudio(aud[1]);
    if (!audio) return new Response("Not found", { status: 404 });
    return rangeResponse(request, audio);
  }

  if (path === "/api/live") {
    return stub.fetch(request); // WebSocket: nhận thông báo "changed"
  }

  const img = path.match(/^\/api\/image\/([a-z0-9]{6,32})$/);
  if (img && method === "GET") {
    const image = await stub.getImage(img[1]);
    if (!image) return new Response("Not found", { status: 404 });
    return new Response(image.data, {
      headers: {
        "Content-Type": image.type,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
      },
    });
  }

  if (path === "/api/session" && method === "GET") {
    const acc = await getAccount(request, env);
    return json({
      loggedIn: await isAdmin(request, env, ctx),
      defaultPassword: !ctx.id && !env.ADMIN_PASSWORD,
      workspace: ctx.id ? { id: ctx.id, name: ctx.meta.name, hasPassword: ctx.meta.hasPassword, owned: !!(acc && acc.uid === ctx.meta.ownerId) } : null,
      account: !!acc,
    });
  }

  if (path === "/api/login" && method === "POST") {
    const ip = ipOf(request);
    if (!(await stub.loginAllowed(ip))) {
      return json({ ok: false, error: "Sai mật khẩu quá nhiều lần. Thử lại sau 10 phút." }, 429);
    }
    const body = await readJson(request);
    const maxAge = body.remember ? 30 * 86400 : 12 * 3600;
    if (!ctx.id) {
      if (!(await mainPasswordMatches(body.password, env))) {
        await stub.loginFailed(ip);
        await new Promise((r) => setTimeout(r, 800));
        return json({ ok: false, error: "Sai mật khẩu" }, 401);
      }
      return json({ ok: true }, 200, { "Set-Cookie": setCookie(SESSION_COOKIE, await createMainSession(env, maxAge), maxAge, secure) });
    }
    const stamp = await stub.checkWorkspacePassword(body.password);
    if (!stamp) {
      await stub.loginFailed(ip);
      await new Promise((r) => setTimeout(r, 800));
      return json({ ok: false, error: ctx.meta.hasPassword ? "Sai mật khẩu" : "Vòng quay này chỉ đăng nhập bằng tài khoản chủ sở hữu" }, 401);
    }
    return json({ ok: true }, 200, { "Set-Cookie": await wsCookie(env, ctx.id, stamp, maxAge, secure) });
  }

  if (path === "/api/logout" && method === "POST") {
    const c = ctx.id ? setCookie(wsCookieName(ctx.id), "", 0, secure, "/v/" + ctx.id) : setCookie(SESSION_COOKIE, "", 0, secure);
    return json({ ok: true }, 200, { "Set-Cookie": c });
  }

  if (path.startsWith("/api/admin/")) {
    if (!(await isAdmin(request, env, ctx))) {
      return json({ ok: false, error: "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại", needLogin: true }, 401);
    }
    if (needHeader(request)) return json({ ok: false, error: "Thiếu header X-LD-Admin" }, 403);
    const action = path.slice("/api/admin/".length);
    const meta = { origin: url.origin + ctx.base };

    if (action === "state" && method === "GET") {
      return json(await stub.getAdminState());
    }

    // ----- Thông tin vòng quay (link, mật khẩu, tài khoản) -----
    if (action === "workspace" && method === "GET") {
      const acc = await getAccount(request, env);
      return json({
        ok: true,
        main: !ctx.id,
        id: ctx.id,
        url: url.origin + ctx.base + "/",
        name: ctx.id ? ctx.meta.name : null,
        hasPassword: ctx.id ? ctx.meta.hasPassword : true,
        hasOwner: ctx.id ? !!ctx.meta.ownerId : false,
        isOwner: !!(ctx.id && acc && acc.uid === ctx.meta.ownerId),
        account: !!acc,
      });
    }
    if (action === "workspace-password" && method === "POST") {
      if (!ctx.id) return json({ ok: false, error: "Mật khẩu vòng quay chính đặt bằng biến ADMIN_PASSWORD trên Cloudflare" }, 400);
      const body = await readJson(request);
      const acc = await getAccount(request, env);
      const res = await stub.setWorkspacePassword({ current: body.current, next: body.next, byOwner: !!(acc && acc.uid === ctx.meta.ownerId) });
      if (!res.ok) return json(res, 400);
      return json({ ok: true }, 200, { "Set-Cookie": await wsCookie(env, ctx.id, res.stamp, 30 * 86400, secure) });
    }
    if (action === "workspace-claim" && method === "POST") {
      if (!ctx.id) return json({ ok: false, error: "Vòng quay chính không gắn được vào tài khoản" }, 400);
      const acc = await getAccount(request, env);
      if (!acc) return json({ ok: false, error: "Hãy đăng nhập tài khoản trước", needAccount: true }, 401);
      if (ctx.meta.ownerId && ctx.meta.ownerId !== acc.uid) return json({ ok: false, error: "Vòng quay này đã thuộc tài khoản khác" }, 400);
      await stub.setWorkspaceOwner(acc.uid);
      await directory(env).addWorkspaceToUser(acc.uid, ctx.id);
      return json({ ok: true });
    }

    // ----- Sao lưu / khôi phục -----
    if (action === "export" && method === "GET") {
      const includeData = url.searchParams.get("data") === "1";
      const backup = await stub.exportBackup({ includeData });
      const date = new Date().toISOString().slice(0, 10);
      return new Response(JSON.stringify(backup), {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="sao-luu-vong-quay-${ctx.id || "chinh"}-${date}.json"`,
          "Cache-Control": "no-store",
        },
      });
    }
    if (action === "import" && method === "POST") {
      const body = await readJson(request);
      const res = await stub.importBackup({ backup: body.backup, includeData: !!body.includeData });
      return json(res, res.ok ? 200 : 400);
    }

    if (action === "audio" && method === "POST") {
      const type = (request.headers.get("Content-Type") || "").split(";")[0].trim();
      const result = await stub.uploadAudio(await request.arrayBuffer(), type);
      return json(result, result.ok ? 200 : 400);
    }
    if (action === "image" && method === "POST") {
      const type = (request.headers.get("Content-Type") || "").split(";")[0].trim();
      const result = await stub.uploadImage(await request.arrayBuffer(), type);
      return json(result, result.ok ? 200 : 400);
    }
    if (method === "POST" && /^[a-zA-Z]+$/.test(action)) {
      const body = await readJson(request);
      const result = await stub.admin(action, body, meta);
      if (result.ok && ctx.id && (action === "saveBranding" || action === "saveSettings")) {
        const name = result.state?.branding?.siteName || result.state?.settings?.eventName;
        if (name) await directory(env).renameWorkspace(ctx.id, name);
      }
      return json(result, result.ok ? 200 : 400);
    }
  }

  return json({ ok: false, error: "Not found" }, 404);
}

// ---------- Thương hiệu: chèn tiêu đề, favicon, meta, logo vào mọi trang HTML ----------
function attr(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function applyBranding(response, branding, origin, base) {
  const siteName = branding.siteName || "Vòng Quay May Mắn";
  const img = (id) => (id ? `${origin}${base}/api/image/${id}` : "");
  const favicon = img(branding.faviconId);
  const share = img(branding.shareImageId) || img(branding.logoId);
  let pageTitle = siteName;

  let rw = new HTMLRewriter()
    .on("title", {
      element(el) {
        const page = el.getAttribute("data-page") || "";
        pageTitle = page ? `${page} - ${siteName}` : siteName;
        el.setInnerContent(pageTitle);
      },
    })
    .on('link[rel="icon"]', {
      element(el) {
        if (!favicon) return;
        el.setAttribute("href", favicon);
        el.removeAttribute("type");
      },
    })
    .on('meta[name="theme-color"]', {
      element(el) {
        el.remove(); // thay bằng màu trong cài đặt (chèn ở cuối <head>)
      },
    })
    .on("img[data-brand-logo]", {
      element(el) {
        if (!branding.logoId) return;
        el.setAttribute("src", img(branding.logoId));
        el.setAttribute("alt", siteName);
        el.removeAttribute("hidden");
      },
    })
    .on("head", {
      element(el) {
        if (base) el.prepend(`<meta name="ld-base" content="${attr(base)}">`, { html: true });
        el.onEndTag((end) => {
          const tags = [
            `<meta name="theme-color" content="${attr(branding.themeColor || "#246d4b")}">`,
            branding.description ? `<meta name="description" content="${attr(branding.description)}">` : "",
            `<meta property="og:type" content="website">`,
            `<meta property="og:site_name" content="${attr(siteName)}">`,
            `<meta property="og:title" content="${attr(pageTitle)}">`,
            branding.description ? `<meta property="og:description" content="${attr(branding.description)}">` : "",
            share ? `<meta property="og:image" content="${attr(share)}">` : "",
            `<meta name="twitter:card" content="${share ? "summary_large_image" : "summary"}">`,
            favicon ? `<link rel="apple-touch-icon" href="${attr(favicon)}">` : "",
          ];
          end.before(tags.filter(Boolean).join("\n"), { html: true });
        });
      },
    });
  // Vòng quay riêng: liên kết giữa các trang giữ trong /v/<mã>
  if (base) {
    rw = rw.on("a[href]", {
      element(el) {
        const href = el.getAttribute("href");
        const [p, rest = ""] = href.split(/(?=[?#])/);
        if (WS_PAGES.has(p)) el.setAttribute("href", base + p + rest);
      },
    });
  }
  return rw.transform(response);
}

function notFoundPage() {
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Không tìm thấy vòng quay</title><link rel="stylesheet" href="/libs/fonts/roboto/roboto.css">
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f6fbf3;font-family:Roboto,system-ui,sans-serif;color:#171d19}
.c{max-width:420px;padding:32px;text-align:center}h1{font-size:1.5rem;font-weight:500;margin:0 0 8px}p{color:#414942;line-height:1.5}
a{display:inline-flex;margin:6px;padding:10px 20px;border-radius:100px;text-decoration:none;font-weight:500}
.p{background:#2b6a46;color:#fff}.s{background:#d2e8d5;color:#0d1f13}</style></head>
<body><div class="c"><h1>Không tìm thấy vòng quay</h1><p>Link có thể đã sai hoặc vòng quay không còn. Kiểm tra lại đường link được gửi cho bạn.</p>
<a class="p" href="/tao-vong-quay/">Tạo vòng quay mới</a><a class="s" href="/tai-khoan/">Tài khoản của tôi</a></div></body></html>`;
  return new Response(html, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

async function servePage(request, env, url, ctx, path) {
  // Trang admin: chưa đăng nhập -> chuyển tới /login
  if (ADMIN_PAGES.has(path) && !(await isAdmin(request, env, ctx))) {
    const next = ctx.base + (path === "/" || path === "/index.html" ? "/dashboard" : path);
    return Response.redirect(`${url.origin}${ctx.base}/login?next=${encodeURIComponent(next)}`, 302);
  }

  // Trang HTML được chèn thương hiệu -> bỏ hỏi cache theo ETag của file gốc
  const headers = new Headers(request.headers);
  if ((request.headers.get("Accept") || "").includes("text/html")) {
    headers.delete("If-None-Match");
    headers.delete("If-Modified-Since");
  }
  const assetUrl = new URL(path + url.search, url.origin);
  const response = await env.ASSETS.fetch(new Request(assetUrl, { method: request.method, headers }));

  // Chuyển hướng của file tĩnh (vd /party -> /party/): giữ tiền tố /v/<mã>
  if (ctx.base && response.status >= 300 && response.status < 400) {
    const loc = response.headers.get("Location") || "";
    const r = new Response(null, response);
    if (loc.startsWith("/")) r.headers.set("Location", ctx.base + loc);
    else if (loc.startsWith(url.origin + "/")) r.headers.set("Location", ctx.base + loc.slice(url.origin.length));
    return r;
  }

  if ((response.headers.get("Content-Type") || "").includes("text/html") && response.status === 200) {
    let branding = {};
    try {
      branding = await ctx.stub.getBranding();
    } catch (e) {}
    const res = new Response(applyBranding(response, branding, url.origin, ctx.base).body, response);
    res.headers.set("Cache-Control", "no-cache");
    res.headers.delete("Content-Length");
    res.headers.delete("ETag");
    res.headers.delete("Last-Modified");
    return res;
  }
  return response;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(WS_RE);

    // API dùng chung (tài khoản, tạo vòng quay, mã Party) — gọi được cả trong /v/<mã>/
    const apiPath = m ? m[2] || "" : url.pathname;
    if (apiPath.startsWith("/api/")) {
      const g = await handleGlobalApi(request, env, url, apiPath);
      if (g) return g;
    }

    if (m) {
      const id = m[1];
      const path = m[2] || "";
      if (!path) return Response.redirect(`${url.origin}/v/${id}/${url.search}`, 301);
      // Trang chung không thuộc vòng quay -> về đường dẫn gốc
      if (GLOBAL_PAGES.some((g) => path.startsWith(g))) return Response.redirect(url.origin + path + url.search, 302);
      const stub = wsStore(env, id);
      const meta = await stub.getMeta();
      const isPage = !path.startsWith("/api/") && !/\.[a-z0-9]+$/i.test(path);
      if (!meta.exists) return isPage ? notFoundPage() : json({ ok: false, error: "Không tìm thấy vòng quay" }, 404);
      const ctx = { id, base: "/v/" + id, stub, meta };
      if (path.startsWith("/api/")) return handleApi(request, env, url, ctx, path);
      // File tĩnh (css, js, ảnh...) dùng chung -> phục vụ như ở gốc
      return servePage(request, env, url, ctx, path);
    }

    const ctx = { id: null, base: "", stub: mainStore(env), meta: null };
    if (url.pathname.startsWith("/api/")) return handleApi(request, env, url, ctx, url.pathname);
    return servePage(request, env, url, ctx, url.pathname);
  },
};
