// Kho dùng chung cho cả trang (1 Durable Object tên "directory"):
// - khoá bí mật ký phiên đăng nhập (tự sinh nếu chưa đặt SESSION_SECRET)
// - tài khoản người dùng (email + mật khẩu hoặc Google) và danh sách vòng quay của họ
// - danh sách vòng quay riêng (/v/<mã>)
// - mã lưu Party lên mây
// - giới hạn số lần thử (chống dò mật khẩu / spam tạo vòng quay)
import { DurableObject } from "cloudflare:workers";
import { hashPassword, verifyPassword, randomToken, EMAIL_RE } from "./auth.js";

const ALPHA = "abcdefghijkmnpqrstuvwxyz23456789";
const CODE_ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PARTY_MAX_BYTES = 48 * 1024;
const PARTY_TTL = 365 * 86400000;
const RESET_TTL = 60 * 60000;

function rand(len, alphabet = ALPHA) {
  return Array.from(crypto.getRandomValues(new Uint8Array(len)), (b) => alphabet[b % alphabet.length]).join("");
}

function clean(v, max = 80) {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function publicUser(u) {
  return u ? { id: u.id, email: u.email, name: u.name, hasPassword: !!u.pass, google: !!u.googleSub, workspaces: u.workspaces || [] } : null;
}

export class DirectoryStore extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.limits = new Map();
  }

  // ---------- Khoá bí mật ----------
  async serverSecret() {
    let s = await this.ctx.storage.get("secret");
    if (!s) {
      s = randomToken(32);
      await this.ctx.storage.put("secret", s);
    }
    return s;
  }

  // ---------- Giới hạn số lần (theo khoá, trong bộ nhớ) ----------
  hit(key, max, windowMs) {
    const now = Date.now();
    const rec = this.limits.get(key);
    if (!rec || now > rec.resetAt) {
      this.limits.set(key, { count: 1, resetAt: now + windowMs });
      return true;
    }
    rec.count++;
    return rec.count <= max;
  }

  allowed(key, max) {
    const rec = this.limits.get(key);
    return !rec || Date.now() > rec.resetAt || rec.count < max;
  }

  // ---------- Vòng quay riêng ----------
  async registerWorkspace({ ip, name, ownerId }) {
    if (!this.hit("ws:" + ip, 20, 3600000)) return { ok: false, error: "Bạn tạo quá nhiều vòng quay. Thử lại sau 1 giờ." };
    let id;
    do id = rand(8);
    while (await this.ctx.storage.get("ws:" + id));
    await this.ctx.storage.put("ws:" + id, { id, name: clean(name) || "Vòng quay may mắn", ownerId: ownerId || null, createdAt: Date.now() });
    if (ownerId) await this.addWorkspaceToUser(ownerId, id);
    return { ok: true, id };
  }

  async getWorkspace(id) {
    return (await this.ctx.storage.get("ws:" + id)) || null;
  }

  async renameWorkspace(id, name) {
    const ws = await this.getWorkspace(id);
    if (!ws) return;
    ws.name = clean(name) || ws.name;
    await this.ctx.storage.put("ws:" + id, ws);
  }

  async addWorkspaceToUser(userId, wsId) {
    const email = await this.ctx.storage.get("uid:" + userId);
    const user = email && (await this.ctx.storage.get("u:" + email));
    if (!user) return { ok: false, error: "Không tìm thấy tài khoản" };
    user.workspaces = Array.from(new Set([...(user.workspaces || []), wsId]));
    await this.ctx.storage.put("u:" + email, user);
    const ws = await this.getWorkspace(wsId);
    if (ws && !ws.ownerId) {
      ws.ownerId = userId;
      await this.ctx.storage.put("ws:" + wsId, ws);
    }
    return { ok: true };
  }

  async removeWorkspaceFromUser(userId, wsId) {
    const email = await this.ctx.storage.get("uid:" + userId);
    const user = email && (await this.ctx.storage.get("u:" + email));
    if (!user) return { ok: false, error: "Không tìm thấy tài khoản" };
    user.workspaces = (user.workspaces || []).filter((x) => x !== wsId);
    await this.ctx.storage.put("u:" + email, user);
    const ws = await this.getWorkspace(wsId);
    if (ws && ws.ownerId === userId) {
      ws.ownerId = null;
      await this.ctx.storage.put("ws:" + wsId, ws);
    }
    return { ok: true };
  }

  async listWorkspaces(ids) {
    const map = await this.ctx.storage.get(ids.map((id) => "ws:" + id));
    return ids.map((id) => map.get("ws:" + id)).filter(Boolean);
  }

  // ---------- Tài khoản ----------
  async userById(id) {
    const email = await this.ctx.storage.get("uid:" + id);
    return email ? (await this.ctx.storage.get("u:" + email)) || null : null;
  }

  async getUser(id) {
    const user = await this.userById(id);
    if (!user) return null;
    return { ...publicUser(user), workspaceList: await this.listWorkspaces(user.workspaces || []), stamp: user.stamp };
  }

  async userStamp(id) {
    const user = await this.userById(id);
    return user ? user.stamp : null;
  }

  async register({ ip, email, password, name }) {
    if (!this.hit("reg:" + ip, 10, 3600000)) return { ok: false, error: "Đăng ký quá nhiều lần. Thử lại sau." };
    email = clean(email, 254).toLowerCase();
    if (!EMAIL_RE.test(email)) return { ok: false, error: "Email không hợp lệ" };
    if (String(password || "").length < 8) return { ok: false, error: "Mật khẩu tối thiểu 8 ký tự" };
    if (await this.ctx.storage.get("u:" + email)) return { ok: false, error: "Email này đã có tài khoản. Hãy đăng nhập." };
    const user = {
      id: rand(12),
      email,
      name: clean(name) || email.split("@")[0],
      pass: await hashPassword(password),
      stamp: rand(6),
      workspaces: [],
      createdAt: Date.now(),
    };
    await this.ctx.storage.put({ ["u:" + email]: user, ["uid:" + user.id]: email });
    return { ok: true, user: publicUser(user), stamp: user.stamp };
  }

  async login({ ip, email, password }) {
    email = clean(email, 254).toLowerCase();
    const key = "login:" + ip;
    if (!this.allowed(key, 10)) return { ok: false, error: "Sai quá nhiều lần. Thử lại sau 10 phút." };
    const user = await this.ctx.storage.get("u:" + email);
    if (!user || !user.pass || !(await verifyPassword(password, user.pass))) {
      this.hit(key, 10, 600000);
      return { ok: false, error: user && !user.pass ? "Tài khoản này đăng nhập bằng Google" : "Sai email hoặc mật khẩu" };
    }
    return { ok: true, user: publicUser(user), stamp: user.stamp };
  }

  async googleLogin({ email, sub, name }) {
    email = clean(email, 254).toLowerCase();
    let user = await this.ctx.storage.get("u:" + email);
    if (!user) {
      user = { id: rand(12), email, name: clean(name) || email.split("@")[0], pass: null, stamp: rand(6), workspaces: [], createdAt: Date.now() };
      await this.ctx.storage.put("uid:" + user.id, email);
    }
    user.googleSub = sub;
    await this.ctx.storage.put("u:" + email, user);
    return { ok: true, user: publicUser(user), stamp: user.stamp };
  }

  async changePassword({ userId, current, next }) {
    const user = await this.userById(userId);
    if (!user) return { ok: false, error: "Không tìm thấy tài khoản" };
    if (user.pass && !(await verifyPassword(current, user.pass))) return { ok: false, error: "Mật khẩu hiện tại không đúng" };
    if (String(next || "").length < 8) return { ok: false, error: "Mật khẩu mới tối thiểu 8 ký tự" };
    user.pass = await hashPassword(next);
    user.stamp = rand(6); // các phiên cũ hết hiệu lực
    await this.ctx.storage.put("u:" + user.email, user);
    return { ok: true, stamp: user.stamp };
  }

  async updateProfile({ userId, name }) {
    const user = await this.userById(userId);
    if (!user) return { ok: false, error: "Không tìm thấy tài khoản" };
    user.name = clean(name) || user.name;
    await this.ctx.storage.put("u:" + user.email, user);
    return { ok: true };
  }

  // Quên mật khẩu: trả token để Worker gửi email (không tiết lộ email có tồn tại hay không)
  async createReset({ ip, email }) {
    if (!this.hit("reset:" + ip, 5, 3600000)) return { ok: false, error: "Yêu cầu quá nhiều lần. Thử lại sau 1 giờ." };
    email = clean(email, 254).toLowerCase();
    const user = await this.ctx.storage.get("u:" + email);
    if (!user) return { ok: true, token: null };
    const token = randomToken(24);
    await this.ctx.storage.put("rt:" + token, { userId: user.id, exp: Date.now() + RESET_TTL });
    return { ok: true, token, name: user.name, email };
  }

  async resetPassword({ token, password }) {
    const rec = await this.ctx.storage.get("rt:" + token);
    if (!rec || rec.exp < Date.now()) return { ok: false, error: "Liên kết đặt lại mật khẩu đã hết hạn hoặc không hợp lệ" };
    if (String(password || "").length < 8) return { ok: false, error: "Mật khẩu tối thiểu 8 ký tự" };
    const user = await this.userById(rec.userId);
    if (!user) return { ok: false, error: "Không tìm thấy tài khoản" };
    user.pass = await hashPassword(password);
    user.stamp = rand(6);
    await this.ctx.storage.put("u:" + user.email, user);
    await this.ctx.storage.delete("rt:" + token);
    return { ok: true, user: publicUser(user), stamp: user.stamp };
  }

  // ---------- Party: lưu lên mây bằng mã ----------
  async partySave({ ip, code, token, data }) {
    const text = JSON.stringify(data || {});
    if (text.length > PARTY_MAX_BYTES) return { ok: false, error: "Dữ liệu quá lớn" };
    if (code) {
      const rec = await this.ctx.storage.get("pc:" + code);
      if (rec && rec.token === token) {
        rec.data = data;
        rec.updatedAt = Date.now();
        await this.ctx.storage.put("pc:" + code, rec);
        return { ok: true, code, token };
      }
    }
    if (!this.hit("pc:" + ip, 30, 3600000)) return { ok: false, error: "Lưu quá nhiều lần. Thử lại sau." };
    let c;
    do c = rand(6, CODE_ALPHA);
    while (await this.ctx.storage.get("pc:" + c));
    const t = randomToken(16);
    await this.ctx.storage.put("pc:" + c, { data, token: t, createdAt: Date.now(), updatedAt: Date.now() });
    return { ok: true, code: c, token: t };
  }

  async partyLoad({ ip, code }) {
    if (!this.hit("pcl:" + ip, 60, 600000)) return { ok: false, error: "Thử quá nhiều lần. Đợi vài phút." };
    const rec = await this.ctx.storage.get("pc:" + String(code || "").toUpperCase());
    if (!rec || Date.now() - rec.updatedAt > PARTY_TTL) return { ok: false, error: "Không tìm thấy mã này" };
    return { ok: true, data: rec.data };
  }
}
