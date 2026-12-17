// Tiện ích dùng chung cho trang Tài khoản và Tạo vòng quay
window.Acc = (function () {
  async function call(method, path, body) {
    const opts = { method, credentials: "same-origin", headers: {} };
    if (method !== "GET") {
      opts.headers["X-LD-Admin"] = "1";
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body || {});
    }
    let res;
    try {
      res = await fetch(path, opts);
    } catch (e) {
      throw new Error("Mất kết nối tới máy chủ. Kiểm tra Internet rồi thử lại.");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.ok === false) throw new Error(data.error || "Lỗi máy chủ (HTTP " + res.status + ")");
    return data;
  }

  function toast(message, type = "ok") {
    let stack = document.querySelector(".toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    const el = document.createElement("div");
    el.className = "snack" + (type === "err" ? " err" : "");
    el.setAttribute("role", "status");
    el.innerHTML = `<i class="li icon-${type === "err" ? "circle-alert" : "circle-check"}"></i><span></span>`;
    el.querySelector("span").textContent = message;
    stack.appendChild(el);
    if (window.gsap) {
      gsap.timeline({ onComplete: () => el.remove() })
        .from(el, { y: 24, autoAlpha: 0, duration: 0.3, ease: "power3.out" })
        .to(el, { y: 16, autoAlpha: 0, duration: 0.25, ease: "power2.in" }, type === "err" ? "+=5" : "+=2.6");
    } else setTimeout(() => el.remove(), 3500);
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const t = document.createElement("textarea");
      t.value = text;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    toast("Đã sao chép link");
  }

  // Vòng quay đã tạo trên máy này (để tìm lại link khi chưa có tài khoản)
  const LOCAL_KEY = "ld_my_wheels";
  function localWheels() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY)) || [];
    } catch (e) {
      return [];
    }
  }
  function rememberWheel(id, name) {
    const list = localWheels().filter((w) => w.id !== id);
    list.unshift({ id, name, createdAt: Date.now() });
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 30)));
    } catch (e) {}
  }
  function forgetWheel(id) {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(localWheels().filter((w) => w.id !== id)));
    } catch (e) {}
  }

  function esc(t) {
    return String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  function busy(btn, on) {
    if (!btn) return;
    btn.disabled = on;
    btn.classList.toggle("opacity-75", on);
  }

  return { call, toast, copy, localWheels, rememberWheel, forgetWheel, esc, busy };
})();
