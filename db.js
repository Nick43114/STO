// ============================================================
//  Зв'язок із базою (Supabase) без бібліотек — через REST.
//  Якщо в config.js порожні supabase.url / anonKey — сайт працює
//  у демо-режимі (записи лише в браузері клієнта).
// ============================================================
(function () {
  "use strict";
  const C = window.STUDIO_CONFIG, S = C.supabase || {};
  const enabled = !!(S.url && S.anonKey);
  const base = enabled ? S.url.replace(/\/+$/, "") : "";
  const CACHE = "sto_remote_config";

  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const ssGet = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };
  const ssSet = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  let token = null; // токен власника
  async function api(path, opt = {}) {
    const headers = { apikey: S.anonKey, Authorization: "Bearer " + (opt.auth ? token || S.anonKey : S.anonKey), "Content-Type": "application/json" };
    if (opt.prefer) headers.Prefer = opt.prefer;
    const ctrl = new AbortController(), timer = setTimeout(() => ctrl.abort(), opt.timeout || 12000);
    try {
      const r = await fetch(base + path, { method: opt.method || "GET", headers, signal: ctrl.signal, body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined });
      const text = await r.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
      if (!r.ok) { const err = new Error((data && (data.message || data.msg || data.error_description)) || ("HTTP " + r.status)); err.status = r.status; throw err; }
      return data;
    } finally { clearTimeout(timer); }
  }

  // ---- Налаштування сайту, змінені власником (поверх config.js) ----
  function applyOverride(o) {
    if (!o || typeof o !== "object") return;
    if (o.contacts) Object.assign(C.contacts, o.contacts);
    if (Array.isArray(o.services) && o.services.length) C.services = o.services;
    if (o.schedule) C.schedule = o.schedule;
    ["slogan", "name"].forEach(k => { if (o[k]) C[k] = o[k]; });
  }
  async function loadConfig() {
    applyOverride(lsGet(CACHE, null)); // миттєво з кешу
    try {
      const rows = await api("/rest/v1/site_config?id=eq.1&select=data", { timeout: 4000 });
      const data = rows && rows[0] && rows[0].data;
      if (data) { lsSet(CACHE, data); if (Object.keys(data).length) { applyOverride(data); } }
    } catch (e) { /* без мережі лишається кеш */ }
  }

  // ---- Доступність для клієнтів ----
  const cache = { busy: [], closed: [] };
  async function refresh() {
    if (!enabled) return;
    const pad = n => String(n).padStart(2, "0"), key = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
    const from = new Date(), to = new Date(); to.setDate(to.getDate() + (C.bookingDaysAhead || 21) + 2);
    const [busy, closed] = await Promise.all([
      api("/rest/v1/rpc/busy_slots", { method: "POST", body: { from_day: key(from), to_day: key(to) } }),
      api("/rest/v1/closed_days?select=day")
    ]);
    cache.busy = (busy || []).map(b => ({ date: b.day, start: b.start_min, end: b.end_min }));
    cache.closed = (closed || []).map(c => c.day);
  }
  async function createBooking(b) {
    try {
      const id = await api("/rest/v1/rpc/create_booking", { method: "POST", body: {
        p_service_id: b.serviceId, p_service_name: b.serviceName, p_day: b.date, p_start: b.start, p_dur: b.end - b.start, p_name: b.name, p_phone: b.phone } });
      return { ok: true, id };
    } catch (e) {
      if (/slot_busy/.test(e.message)) return { ok: false, busy: true };
      return { ok: false, error: e.message };
    }
  }

  // ---- Кабінет власника ----
  const owner = {
    get logged() { return !!token; },
    restore() { const s = ssGet("sto_owner"); if (s && s.expires > Date.now()) { token = s.token; return true; } return false; },
    async login(email, password) {
      const r = await api("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } });
      token = r.access_token;
      ssSet("sto_owner", { token, expires: Date.now() + (r.expires_in || 3600) * 1000 - 60000 });
    },
    logout() { token = null; ssSet("sto_owner", null); },
    bookings() { return api("/rest/v1/bookings?select=*&order=day.asc,start_min.asc", { auth: true }); },
    setStatus(id, status) { return api("/rest/v1/bookings?id=eq." + encodeURIComponent(id), { method: "PATCH", auth: true, body: { status } }); },
    remove(id) { return api("/rest/v1/bookings?id=eq." + encodeURIComponent(id), { method: "DELETE", auth: true }); },
    closedDays() { return api("/rest/v1/closed_days?select=day&order=day.asc", { auth: true }); },
    closeDay(day) { return api("/rest/v1/closed_days", { method: "POST", auth: true, prefer: "resolution=ignore-duplicates", body: { day } }); },
    openDay(day) { return api("/rest/v1/closed_days?day=eq." + encodeURIComponent(day), { method: "DELETE", auth: true }); },
    async saveConfig(patch) {
      const rows = await api("/rest/v1/site_config?id=eq.1&select=data", { auth: true });
      const data = Object.assign({}, (rows && rows[0] && rows[0].data) || {}, patch);
      await api("/rest/v1/site_config?id=eq.1", { method: "PATCH", auth: true, body: { data, updated_at: new Date().toISOString() } });
      lsSet(CACHE, data);
    },
    async upload(blob, name) {
      const r = await fetch(base + "/storage/v1/object/photos/" + encodeURIComponent(name), {
        method: "POST", headers: { apikey: S.anonKey, Authorization: "Bearer " + token, "Content-Type": blob.type || "image/jpeg", "x-upsert": "true" }, body: blob });
      if (!r.ok) throw new Error("Не вдалося завантажити фото (" + r.status + ")");
      return base + "/storage/v1/object/public/photos/" + encodeURIComponent(name);
    }
  };

  window.StoDB = { enabled, cache, refresh, createBooking, owner };

  // ---- Запуск сайту: спочатку налаштування власника, потім app.js ----
  function start() { const s = document.createElement("script"); s.src = "app.js"; document.body.appendChild(s); }
  if (enabled) loadConfig().then(start, start); else start();
})();
