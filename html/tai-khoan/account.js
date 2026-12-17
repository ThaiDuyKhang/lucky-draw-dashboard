// Trang /tai-khoan/: đăng nhập, đăng ký, quên mật khẩu, danh sách vòng quay của tài khoản
(function () {
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let next = params.get("next") || "";
  if (!/^\/(?!\/)/.test(next)) next = "";
  let user = null;

  function setMsg(id, text, ok = false) {
    const el = $(id);
    el.textContent = text || "";
    el.classList.toggle("ok", ok);
    el.classList.toggle("err", !ok);
  }

  // ---------- Chưa đăng nhập ----------
  const forms = ["login-form", "register-form", "forgot-form", "reset-form"];
  function showForm(id) {
    forms.forEach((f) => $(f).classList.toggle("d-none", f !== id));
    const auth = id === "login-form" || id === "register-form";
    $("auth-seg").classList.toggle("d-none", !auth);
    $("google-btn").classList.toggle("d-none", !auth || !window.__google);
    $("google-divider").classList.toggle("d-none", !auth || !window.__google);
    document.querySelectorAll("#auth-seg button").forEach((b) => b.classList.toggle("active", b.dataset.mode + "-form" === id));
    $("guest-title").textContent = { "forgot-form": "Quên mật khẩu", "reset-form": "Đặt lại mật khẩu" }[id] || "Tài khoản";
  }

  $("auth-seg").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) showForm(b.dataset.mode + "-form");
  });
  $("to-forgot").onclick = () => {
    $("f-email").value = $("l-email").value;
    showForm("forgot-form");
  };
  document.querySelector("[data-back]").onclick = () => showForm("login-form");

  function afterLogin() {
    if (next) return location.replace(next);
    load();
  }

  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("login-msg", "");
    Acc.busy($("login-btn"), true);
    try {
      await Acc.call("POST", "/api/account/login", { email: $("l-email").value, password: $("l-pass").value, remember: $("l-remember").checked });
      afterLogin();
    } catch (err) {
      setMsg("login-msg", err.message);
    } finally {
      Acc.busy($("login-btn"), false);
    }
  });

  $("register-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("register-msg", "");
    if ($("r-pass").value.length < 8) return setMsg("register-msg", "Mật khẩu tối thiểu 8 ký tự");
    Acc.busy($("register-btn"), true);
    try {
      await Acc.call("POST", "/api/account/register", { name: $("r-name").value, email: $("r-email").value, password: $("r-pass").value });
      Acc.toast("Đã tạo tài khoản");
      afterLogin();
    } catch (err) {
      setMsg("register-msg", err.message);
    } finally {
      Acc.busy($("register-btn"), false);
    }
  });

  $("forgot-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("forgot-msg", "");
    Acc.busy($("forgot-btn"), true);
    try {
      const r = await Acc.call("POST", "/api/account/forgot", { email: $("f-email").value });
      setMsg("forgot-msg", r.message, true);
    } catch (err) {
      setMsg("forgot-msg", err.message);
    } finally {
      Acc.busy($("forgot-btn"), false);
    }
  });

  $("reset-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("reset-msg", "");
    Acc.busy($("reset-btn"), true);
    try {
      await Acc.call("POST", "/api/account/reset", { token: params.get("dat-lai"), password: $("rs-pass").value });
      history.replaceState(null, "", "/tai-khoan/");
      Acc.toast("Đã đặt mật khẩu mới");
      load();
    } catch (err) {
      setMsg("reset-msg", err.message);
    } finally {
      Acc.busy($("reset-btn"), false);
    }
  });

  // ---------- Đã đăng nhập ----------
  function wheelCard(w, local) {
    const path = `/v/${w.id}/`;
    return `<div class="wheel-card" data-id="${w.id}">
      <div class="wheel-card-head">
        <div class="wheel-card-icon"><i class="li icon-target"></i></div>
        <div style="min-width:0;flex:1">
          <div class="wheel-card-name">${Acc.esc(w.name)}</div>
          <div class="wheel-card-link">${location.host}${path}</div>
        </div>
      </div>
      <div class="wheel-card-actions">
        ${local
          ? `<button type="button" class="btn btn-sm btn-return" data-act="claim"><i class="li icon-plus"></i> Thêm</button>
             <a class="btn btn-sm btn-outline-dark" href="${path}dashboard">Dashboard</a>`
          : `<a class="btn btn-sm btn-return" href="${path}dashboard"><i class="li icon-layout-dashboard"></i> Dashboard</a>
             <a class="btn btn-sm btn-outline-dark" href="${path}" target="_blank"><i class="li icon-target"></i> Vòng quay</a>
             <div class="dropdown">
               <button class="btn btn-icon btn-sm btn-link dropdown-toggle" data-bs-toggle="dropdown" aria-label="Thêm thao tác"><i class="li icon-ellipsis-vertical"></i></button>
               <ul class="dropdown-menu dropdown-menu-end">
                 <li><button class="dropdown-item" data-act="copy"><i class="li icon-copy"></i> Sao chép link</button></li>
                 <li><a class="dropdown-item" href="${path}bang-danh-sach/" target="_blank"><i class="li icon-list-ordered"></i> Bảng danh sách</a></li>
                 <li><a class="dropdown-item" href="${path}party/" target="_blank"><i class="li icon-party-popper"></i> Vòng quay Party</a></li>
                 <li><hr class="dropdown-divider"></li>
                 <li><button class="dropdown-item text-danger" data-act="remove"><i class="li icon-unlink"></i> Bỏ khỏi tài khoản</button></li>
               </ul>
             </div>`}
      </div>
    </div>`;
  }

  function renderMember() {
    $("m-name").textContent = user.name;
    $("m-email").textContent = user.email + (user.google ? " · Google" : "");
    const list = user.workspaceList || [];
    $("wheel-list").innerHTML = list.length
      ? list.map((w) => wheelCard(w)).join("")
      : `<div class="empty-state" style="grid-column:1/-1"><i class="li icon-target"></i>Chưa có vòng quay nào. Nhập tên sự kiện ở trên rồi bấm "Tạo vòng quay".</div>`;
    const own = new Set(list.map((w) => w.id));
    const locals = Acc.localWheels().filter((w) => !own.has(w.id));
    $("local-card").classList.toggle("d-none", !locals.length);
    $("local-list").innerHTML = locals.map((w) => wheelCard(w, true)).join("");
    $("pw-title").textContent = user.hasPassword ? "Đổi mật khẩu tài khoản" : "Đặt mật khẩu (để đăng nhập bằng email)";
    $("pw-current-wrap").classList.toggle("d-none", !user.hasPassword);
    if (window.gsap) gsap.from("#wheel-list .wheel-card", { y: 12, autoAlpha: 0, duration: 0.35, stagger: 0.04, ease: "power2.out", clearProps: "all" });
  }

  $("show-add").onclick = () => {
    $("add-form").classList.toggle("d-none");
    if (!$("add-form").classList.contains("d-none")) $("a-link").focus();
  };

  $("create-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("c-name").value.trim();
    if (!name) return $("c-name").focus();
    Acc.busy($("create-btn"), true);
    try {
      const r = await Acc.call("POST", "/api/workspaces", { name });
      Acc.rememberWheel(r.id, name);
      $("c-name").value = "";
      Acc.toast("Đã tạo vòng quay " + name);
      await load();
    } catch (err) {
      Acc.toast(err.message, "err");
    } finally {
      Acc.busy($("create-btn"), false);
    }
  });

  $("add-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("add-msg", "");
    Acc.busy($("add-btn"), true);
    try {
      await Acc.call("POST", "/api/account/add-wheel", { id: $("a-link").value.trim(), password: $("a-pass").value });
      $("add-form").reset();
      $("add-form").classList.add("d-none");
      Acc.toast("Đã thêm vòng quay vào tài khoản");
      await load();
    } catch (err) {
      setMsg("add-msg", err.message);
    } finally {
      Acc.busy($("add-btn"), false);
    }
  });

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const id = b.closest("[data-id]").dataset.id;
    if (b.dataset.act === "copy") Acc.copy(location.origin + "/v/" + id + "/");
    if (b.dataset.act === "claim") {
      $("add-form").classList.remove("d-none");
      $("a-link").value = location.origin + "/v/" + id + "/";
      $("a-pass").focus();
      $("add-form").scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (b.dataset.act === "remove") {
      if (!confirm("Bỏ vòng quay này khỏi tài khoản? Dữ liệu vòng quay vẫn giữ nguyên, vào lại bằng link + mật khẩu.")) return;
      try {
        await Acc.call("POST", "/api/account/remove-wheel", { id });
        Acc.toast("Đã bỏ khỏi tài khoản");
        await load();
      } catch (err) {
        Acc.toast(err.message, "err");
      }
    }
  });

  $("pw-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    setMsg("pw-msg", "");
    Acc.busy($("pw-btn"), true);
    try {
      await Acc.call("POST", "/api/account/password", { current: $("pw-current").value, next: $("pw-next").value });
      $("pw-form").reset();
      Acc.toast("Đã lưu mật khẩu");
      await load();
    } catch (err) {
      setMsg("pw-msg", err.message);
    } finally {
      Acc.busy($("pw-btn"), false);
    }
  });

  $("logout").onclick = async () => {
    await Acc.call("POST", "/api/account/logout").catch(() => {});
    location.replace("/tai-khoan/");
  };

  // ---------- Khởi động ----------
  async function load() {
    let r = { user: null, google: false };
    try {
      r = await Acc.call("GET", "/api/account/me");
    } catch (e) {}
    user = r.user;
    window.__google = r.google;
    $("google-btn").href = "/api/account/google" + (next ? "?next=" + encodeURIComponent(next) : "");
    $("guest").classList.toggle("d-none", !!user);
    $("member").classList.toggle("d-none", !user);
    $("logout").classList.toggle("d-none", !user);
    $("bar-create").classList.toggle("d-none", !!user);
    if (user) renderMember();
    else showForm(params.get("dat-lai") ? "reset-form" : "login-form");
  }

  if (params.get("loi")) setTimeout(() => Acc.toast(params.get("loi"), "err"), 300);
  load();
})();
