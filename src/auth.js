// Băm mật khẩu (PBKDF2-SHA256) và ký phiên đăng nhập (HMAC), dùng chung cho Worker và Durable Object.
const encoder = new TextEncoder();
const ITERATIONS = 100000; // tối đa Workers cho phép

export function b64url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(str) {
  const bin = atob(String(str).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

export function randomToken(bytes = 24) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function hashPassword(password, saltB64 = null) {
  const salt = saltB64 ? fromB64url(saltB64) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(String(password)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return { hash: b64url(bits), salt: b64url(salt) };
}

export async function verifyPassword(password, rec) {
  if (!rec || !rec.hash || !rec.salt) return false;
  const { hash } = await hashPassword(password, rec.salt);
  const a = encoder.encode(hash);
  const b = encoder.encode(rec.hash);
  return a.byteLength === b.byteLength && crypto.subtle.timingSafeEqual(a, b);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

// Token = base64url(payload JSON) + "." + chữ ký. payload luôn có exp (ms).
export async function signToken(secret, payload) {
  const body = b64url(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body));
  return body + "." + b64url(sig);
}

export async function readToken(secret, token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromB64url(sig), encoder.encode(body));
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body)));
    return payload && payload.exp > Date.now() ? payload : null;
  } catch (e) {
    return null;
  }
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
