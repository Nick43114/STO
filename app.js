(function () {
  "use strict";
  const C = window.STUDIO_CONFIG;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const money = n => new Intl.NumberFormat("uk-UA").format(n) + " " + C.currency;
  const duration = m => { const h = Math.floor(m / 60), r = m % 60; return (h ? h + " год" : "") + (h && r ? " " : "") + (r ? r + " хв" : ""); };
  const DAYS = ["Нд", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const pad = n => String(n).padStart(2, "0");
  const hm = m => pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const dateKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parseKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const longDate = k => parseKey(k).toLocaleDateString("uk-UA", { weekday: "long", day: "numeric", month: "long" });
  const serviceById = id => C.services.find(s => s.id === id);

  // ---------- Іконки (лінійні, без емодзі) ----------
  const P = {
    home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    tool: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.1L3 17.7 6.3 21l6.3-6.3a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    cam: '<rect x="2" y="2" width="20" height="20" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="M9 12l2 2 4-4"/>',
    battery: '<rect x="2" y="7" width="18" height="10" rx="2"/><path d="M22 11v2M7 12h4M9 10v4"/>',
    bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z"/>',
    alert: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M16 7l3 3M19 4l2 2"/>',
    zap: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>'
  };
  const ic = (n, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;

  // ---------- Сховище записів ----------
  const store = {
    get(k, def) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const getBookings = () => store.get("sto_bookings", []);
  const getClosedDays = () => store.get("sto_closed_days", []);

  // ---------- Розрахунок вільного часу ----------
  function workHours(key) {
    if (getClosedDays().includes(key)) return null;
    const s = C.schedule[parseKey(key).getDay()];
    return s ? { open: toMin(s.open), close: toMin(s.close) } : null;
  }
  function freeBox(key, start, dur, bookings) {
    const buf = C.bufferMinutes, end = start + dur;
    for (let b = 0; b < C.boxes; b++) {
      const clash = bookings.some(x => x.date === key && x.box === b && start < x.end + buf && x.start < end + buf);
      if (!clash) return b;
    }
    return -1;
  }
  function slotsFor(key, service) {
    const wh = workHours(key);
    if (!wh) return [];
    const bookings = getBookings(), out = [];
    const now = new Date(), isToday = dateKey(now) === key, nowMin = now.getHours() * 60 + now.getMinutes();
    for (let t = wh.open; t + service.durationMin <= wh.close; t += C.slotStepMinutes) {
      const past = isToday && t < nowMin + C.minLeadMinutes;
      out.push({ start: t, free: !past && freeBox(key, t, service.durationMin, bookings) >= 0 });
    }
    return out;
  }
  function bookableDays() {
    const out = [], today = new Date();
    for (let i = 0; i <= C.bookingDaysAhead; i++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
      out.push({ key: dateKey(d), d, open: !!workHours(dateKey(d)) });
    }
    return out;
  }

  function scheduleText(sep) {
    const order = [1, 2, 3, 4, 5, 6, 0], parts = [];
    let i = 0;
    while (i < order.length) {
      const d = order[i], s = C.schedule[d]; let j = i;
      const key = s ? s.open + "–" + s.close : "вихідний";
      while (j + 1 < order.length) {
        const n = C.schedule[order[j + 1]];
        if ((n ? n.open + "–" + n.close : "вихідний") === key) j++; else break;
      }
      parts.push((i === j ? DAYS[d] : DAYS[d] + "–" + DAYS[order[j]]) + ": " + key);
      i = j + 1;
    }
    return parts.join(sep || "<br>");
  }

  // ---------- Каркас: шапка, меню, підвал ----------
  const NAV = [["/", "Головна", "home"], ["/services", "Послуги", "tool"], ["/book", "Запис", "cal"], ["/faq", "Питання", "help"], ["/contacts", "Контакти", "pin"]];
  document.title = C.name + " — автоелектрика та сервіс";
  $("#brand-name").textContent = C.name;
  $("#brand-logo").src = C.logo;
  $("#hphone").textContent = C.contacts.phoneText;
  $("#hphone").href = "tel:" + C.contacts.phone;
  $("#nav").innerHTML = NAV.map(n => `<a href="#${n[0]}" data-route="${n[0]}">${n[1]}</a>`).join("");
  $("#menu").innerHTML = `<nav class="menu__nav" aria-label="Розділи">${NAV.map(n => `<a href="#${n[0]}" data-route="${n[0]}">${ic(n[2], 1.6)}<span>${n[1]}</span></a>`).join("")}</nav>
    <div class="menu__foot"><a class="btn btn--block" href="tel:${esc(C.contacts.phone)}">${esc(C.contacts.phoneText)}</a>
      <p>${esc(C.contacts.address)}</p></div>`;
  // бургер-меню (телефон)
  const burger = $("#burger"), menu = $("#menu");
  // Плаваюча кнопка меню (внизу): шапка не липне зверху, бо в браузері Telegram її перекриває адресний рядок
  const fab = document.createElement("button");
  fab.className = "fab"; fab.type = "button"; fab.setAttribute("aria-label", "Меню"); fab.innerHTML = "<span></span><span></span><span></span>";
  document.body.appendChild(fab);
  fab.addEventListener("click", () => setMenu(menu.hidden));
  function setMenu(open) {
    menu.hidden = !open; burger.classList.toggle("open", open); fab.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", open); document.body.classList.toggle("noscroll", open);
    if (open) $("header").classList.remove("hide");
  }
  burger.addEventListener("click", () => setMenu(menu.hidden));
  menu.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") setMenu(false); });
  window.addEventListener("resize", () => { if (window.innerWidth >= 960) setMenu(false); });
  // шапка ховається, коли гортаєш вниз, і з'являється, коли вгору
  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    const y = window.scrollY, dy = y - lastY;
    if (Math.abs(dy) < 8) return;
    if (!menu.hidden) { lastY = y; return; }
    $("header").classList.toggle("hide", dy > 0 && y > 140);
    lastY = y;
  }, { passive: true });
  $("#footer").innerHTML = `<div class="wrap">
    <div><h4>${esc(C.name)}</h4><p style="margin:0">${esc(C.slogan)}</p></div>
    <div><h4>Розділи</h4><ul>${NAV.map(n => `<li><a href="#${n[0]}">${n[1]}</a></li>`).join("")}</ul></div>
    <div><h4>Контакти</h4><ul><li><a href="tel:${esc(C.contacts.phone)}">${esc(C.contacts.phoneText)}</a></li><li>${esc(C.contacts.address)}</li><li>${scheduleText(" · ")}</li></ul></div>
    <div class="copy" style="grid-column:1/-1">© ${new Date().getFullYear()} ${esc(C.name)}</div></div>`;

  // ---------- Картки ----------
  function serviceCard(s) {
    const link = `#/book?service=${encodeURIComponent(s.id)}`;
    if (!s.img) {   // послуга без фото — компактна картка без зображення
      return `<article class="card card--plain">
        <div class="card__body"><span class="plain__ic">${ic(s.ico || "tool", 1.6)}</span><h3>${esc(s.name)}</h3><p>${esc(s.desc || "")}</p>
          <div class="card__meta"><span class="price-tag">від ${money(s.price)}</span><span class="dur">${duration(s.durationMin)}</span></div>
          <a class="btn btn--sm" href="${link}" style="align-self:flex-start;margin-top:4px">Записатися</a></div></article>`;
    }
    return `<article class="card">
      <a class="card__img" href="${link}"><img src="${esc(s.img)}" alt="${esc(s.name)}"><span class="badge">від ${money(s.price)}</span></a>
      <div class="card__body"><h3>${esc(s.name)}</h3><p>${esc(s.desc || "")}</p>
        <div class="card__meta"><span class="dur">${duration(s.durationMin)}</span>
          <a class="btn btn--sm" href="${link}">Записатися</a></div></div></article>`;
  }

  // ---------- Контакти ----------
  function contactsView() {
    const c = C.contacts, rows = [];
    const row = (icon, label, val, href, ext) => `<${href ? "a" : "div"} class="crow" ${href ? `href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ""}` : ""}>${ic(icon)}<div><b>${label}</b><span>${val}</span></div></${href ? "a" : "div"}>`;
    rows.push(row("phone", "Телефон", esc(c.phoneText), "tel:" + c.phone));
    if (c.phone2) rows.push(row("phone", "Другий телефон", esc(c.phone2Text || c.phone2), "tel:" + c.phone2));
    rows.push(row("pin", "Адреса", esc(c.address), c.mapUrl, true));
    if (c.email) rows.push(row("mail", "Email", esc(c.email), "mailto:" + c.email));
    if (c.telegram) rows.push(row("chat", "Telegram", esc(c.telegram.replace(/^https?:\/\//, "")), c.telegram, true));
    if (c.viber) rows.push(row("chat", "Viber", esc(c.phoneText), c.viber));
    if (c.instagram) rows.push(row("cam", "Instagram", esc(c.instagram.replace(/^https?:\/\//, "")), c.instagram, true));
    return `<div class="wrap"><div class="page-title"><h1>Контакти</h1></div>
      <div class="contacts"><div class="contacts__list">${rows.join("")}</div>
        <aside class="cside"><h3>Графік роботи</h3><p>${scheduleText()}</p>
          <a class="btn btn--block" href="#/book">Записатися онлайн</a></aside></div></div>`;
  }

  // ---------- Питання ----------
  const faqState = { i: 0 };
  function faqView() {
    const item = C.faq[faqState.i];
    return `<div class="wrap"><div class="page-title"><h1>Питання</h1><p class="muted">Оберіть питання — відповідь з'явиться поруч.</p></div>
      <div class="faq"><div class="faq__list">${C.faq.map((f, i) => `<button type="button" class="faq-btn${i === faqState.i ? " active" : ""}" data-faq="${i}">${esc(f.q)}</button>`).join("")}</div>
        <div><div class="faq__ans"><h3>${esc(item.q)}</h3><p>${esc(item.a)}</p></div>
          <div class="callbox"><p>${esc(C.faqFallback)}</p><a class="btn btn--block" href="tel:${esc(C.contacts.phone)}">${esc(C.contacts.phoneText)}</a></div></div></div></div>`;
  }

  // ---------- Запис ----------
  let B = null;
  function resetBooking(serviceId) {
    B = { changing: false, serviceId: serviceId && serviceById(serviceId) ? serviceId : "", date: "", time: null, name: "", phone: "", error: "", done: null };
  }
  function stepTitle(n, t) { return `<div class="step"><span class="step__n">${n}</span><h2>${t}</h2></div>`; }
  function pickCard(s, selected) {
    return `<button type="button" class="pick${selected ? " pick--on" : ""}" data-service="${esc(s.id)}">
      ${s.img ? `<img class="pick__img" src="${esc(s.img)}" alt="">` : `<span class="pick__img pick__ph">${ic(s.ico || "tool", 1.6)}</span>`}
      <span class="pick__body"><b>${esc(s.name)}</b><small>${duration(s.durationMin)} · від ${money(s.price)}</small></span>
      ${selected ? '<span class="pick__change">Змінити</span>' : ""}</button>`;
  }
  function bookView() {
    if (B.done) return `<div class="wrap book">${bookDone(B.done)}</div>`;
    const svc = serviceById(B.serviceId);
    let html = `<div class="page-title"><h1>Запис</h1><p class="muted">Оберіть послугу, дату й вільну годину.</p></div>` + stepTitle(1, "Послуга");
    html += svc && !B.changing
      ? `<div class="pick-list pick-list--sel">${pickCard(svc, true)}</div>`
      : `<div class="pick-list">${C.services.map(x => pickCard(x, x.id === B.serviceId)).join("")}</div>`;
    if (svc) {
      html += stepTitle(2, "Дата") + `<div class="days" id="b-days">${bookableDays().map(x =>
        `<button type="button" class="day${x.key === B.date ? " active" : ""}" data-date="${x.key}"${x.open ? "" : " disabled"}>
          <small>${DAYS[x.d.getDay()]}</small><b>${x.d.getDate()}</b><small>${x.d.toLocaleDateString("uk-UA", { month: "short" }).replace(".", "")}</small></button>`).join("")}</div>`;
    }
    if (svc && B.date) {
      const slots = slotsFor(B.date, svc);
      html += stepTitle(3, "Година");
      if (!slots.some(s => s.free)) html += `<div class="empty">На цей день вільного часу немає. Оберіть іншу дату.</div>`;
      else html += `<div class="times">${slots.map(s => `<button type="button" class="time${s.start === B.time ? " active" : ""}" data-time="${s.start}"${s.free ? "" : " disabled"}>${hm(s.start)}</button>`).join("")}</div>`;
    }
    if (svc && B.date && B.time !== null) {
      html += stepTitle(4, "Ваші дані") + `
        <div class="field"><label for="b-name">Ім'я</label><input class="input" id="b-name" autocomplete="name" value="${esc(B.name)}" placeholder="Ваше ім'я"></div>
        <div class="field"><label for="b-phone">Телефон</label><input class="input" id="b-phone" type="tel" inputmode="tel" autocomplete="tel" value="${esc(B.phone)}" placeholder="+38 0XX XXX XX XX"></div>
        ${B.error ? `<div class="error">${esc(B.error)}</div>` : ""}
        <div class="summary"><b>Ваш запис</b><dl>
          <dt>Послуга</dt><dd>${esc(svc.name)}</dd><dt>Дата</dt><dd>${esc(longDate(B.date))}</dd>
          <dt>Час</dt><dd>${hm(B.time)}–${hm(B.time + svc.durationMin)}</dd><dt>Вартість</dt><dd>від ${money(svc.price)}</dd></dl></div>
        <button class="btn btn--block" id="b-submit" type="button" style="margin-top:16px">Підтвердити запис</button>`;
    }
    return `<div class="wrap book">${html}</div>`;
  }
  function bookDone(b) {
    return `<div class="done"><div class="ok">✓</div><h2>Запис підтверджено</h2><p>Чекаємо вас у «${esc(C.name)}».</p></div>
      <div class="summary"><dl>
        <dt>Послуга</dt><dd>${esc(b.serviceName)}</dd><dt>Дата</dt><dd>${esc(longDate(b.date))}</dd>
        <dt>Час</dt><dd>${hm(b.start)}–${hm(b.end)}</dd><dt>Ім'я</dt><dd>${esc(b.name)}</dd>
        <dt>Телефон</dt><dd>${esc(b.phone)}</dd><dt>Адреса</dt><dd>${esc(C.contacts.address)}</dd></dl></div>
      <p class="muted" style="margin-top:14px">Щоб змінити або скасувати запис, зателефонуйте: <a href="tel:${esc(C.contacts.phone)}" style="border-bottom:2px solid var(--y)">${esc(C.contacts.phoneText)}</a></p>
      <a class="btn btn--block" href="#/book" style="margin-top:6px">Зробити ще один запис</a>`;
  }
  function submitBooking() {
    const svc = serviceById(B.serviceId);
    const name = B.name.trim(), digits = B.phone.replace(/\D/g, "");
    if (name.length < 2) { B.error = "Вкажіть ім'я."; return rerender(); }
    if (digits.length < 10 || digits.length > 12) { B.error = "Вкажіть коректний номер телефону."; return rerender(); }
    const bookings = getBookings();
    const box = freeBox(B.date, B.time, svc.durationMin, bookings);
    if (box < 0 || !workHours(B.date)) { B.time = null; B.error = "На жаль, цю годину вже зайняли. Оберіть іншу."; return rerender(); }
    const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), serviceId: svc.id, serviceName: svc.name,
      date: B.date, start: B.time, end: B.time + svc.durationMin, box, name, phone: B.phone.trim(), createdAt: new Date().toISOString(), status: "new" };
    bookings.push(rec);
    store.set("sto_bookings", bookings);
    B.done = rec;
    rerender();
  }

  // ---------- Сторінки ----------
  const views = {
    "/": () => `
      <section class="hero"><img class="hero__art" src="${esc(C.photos.hero || "")}" alt="">
        <div class="hero__in">
          <span class="eyebrow">Автоелектрика · діагностика · сервіс</span>
          <h1>${esc(C.name)}</h1><p class="hero__lead">${esc(C.slogan)}</p>
          <div class="hero__cta"><a class="btn" href="#/book">Записатися онлайн</a>
            <a class="btn btn--ghost" href="tel:${esc(C.contacts.phone)}">${esc(C.contacts.phoneText)}</a></div></div></section>
      <div class="wrap"><div class="strip">
        <div class="strip__i">${ic("clock")}<div><b>Графік</b><span>${scheduleText()}</span></div></div>
        <div class="strip__i">${ic("pin")}<div><b>Адреса</b><span>${esc(C.contacts.address)}</span></div></div>
        <a class="strip__i" href="tel:${esc(C.contacts.phone)}">${ic("phone")}<div><b>Телефон</b><span>${esc(C.contacts.phoneText)}</span></div></a></div></div>
      <section class="wrap block"><div class="block__head"><h2>Напрямки</h2></div>
        <div class="tiles">${C.categories.map(k => `<a class="tile" href="#/book?service=${encodeURIComponent(k.service)}"><img src="${esc(k.img)}" alt=""><span class="tile__cap"><span class="tile__ic">${ic(k.icon, 1.7)}</span><b>${esc(k.t)}</b><i aria-hidden="true">→</i></span></a>`).join("")}</div></section>
      <section class="wrap block"><div class="block__head"><h2>Послуги</h2><a href="#/services">Усі послуги</a></div>
        <div class="cards">${C.services.slice(0, 6).map(serviceCard).join("")}</div></section>
      <section class="wrap block"><div class="block__head"><h2>Марки авто</h2></div>
        <div class="brands">${(C.brands || []).map(b => { const o = typeof b === "string" ? { name: b } : b; return `<div class="brand">${o.img ? `<img src="${esc(o.img)}" alt="${esc(o.name)}" data-n="${esc(o.name)}">` : `<span class="brand__w">${esc(o.name)}</span>`}<span>${esc(o.name)}</span></div>`; }).join("")}</div>
        <p class="brands__more">${esc(C.brandsMore || "")}</p></section>
      <section class="wrap block"><div class="block__head"><h2>Коли час до електрика</h2></div>
        <div class="sym">${C.symptoms.map(x => `<div class="sym__i"><span class="sym__ic">${ic(x.icon, 1.7)}</span><div><b>${esc(x.t)}</b><span>${esc(x.d)}</span></div></div>`).join("")}</div>
        <p class="sym__cta"><a class="btn" href="#/book">Записатися на діагностику</a></p></section>
      <section class="tl-sec"><div class="wrap tl">
        <div class="tl__intro"><h2>Як ми працюємо</h2>
          <p class="muted">Від заявки до видачі авто: кожен етап прозорий, ціну називаємо до початку робіт.</p>
          <div class="stat"><b data-count="${C.services.length}">0</b><span>послуг<br>автоелектрики й сервісу</span></div>
          <div class="stat"><b data-count="${C.boxes}">0</b><span>${C.boxes < 5 ? "бокси" : "боксів"}<br>для вашого авто</span></div>
          <div class="stat"><b data-count="${C.bookingDaysAhead}">0</b><span>днів<br>запис наперед</span></div></div>
        <ol class="tl__list">${C.steps.map((st, i) => `<li class="tl__i"><span class="tl__n">0${i + 1}</span>
          <div class="tl__card"><div><h3>${esc(st.t)}</h3><p>${esc(st.d)}</p></div>${st.btn ? `<a class="btn btn--sm" href="${esc(st.btn.href)}">${esc(st.btn.label)}</a>` : ""}</div></li>`).join("")}</ol></div></section>
      <section class="wrap block"><div class="block__head"><h2>Наші майстри</h2></div>
        <div class="team">${C.team.map(m => `<article class="member"><img src="${esc(m.img)}" alt="${esc(m.role)}"><div><b>${esc(m.role)}</b><span>${esc(m.text)}</span></div></article>`).join("")}</div></section>
      <section class="feat"><div class="wrap"><div class="block__head"><h2>Чому ми</h2></div>
        <div class="adv">${C.advantages.map((a, i) => `<div class="adv__i">${ic(["clock", "shield", "chat", "zap"][i % 4], 1.5)}<div><b>${esc(a.title)}</b><span>${esc(a.text)}</span></div></div>`).join("")}</div></div></section>
      <section class="cta"><div class="wrap"><div><h2>Потрібна допомога з авто?</h2><p>Запишіться на зручну годину або зателефонуйте.</p></div>
        <a class="btn btn--dark" href="#/book">Записатися</a></div></section>`,
    "/services": () => `<div class="wrap"><div class="page-title"><h1>Послуги</h1><p class="muted">Ціни орієнтовні — точну вартість узгоджуємо до початку робіт.</p></div>
      <div class="cards">${C.services.map(serviceCard).join("")}</div>
      <table class="price"><thead><tr><th>Послуга</th><th class="hide-m">Тривалість</th><th>Ціна</th><th></th></tr></thead><tbody>
      ${C.services.map(s => `<tr><td>${esc(s.name)}</td><td class="hide-m">${duration(s.durationMin)}</td><td>від ${money(s.price)}</td><td><a href="#/book?service=${encodeURIComponent(s.id)}">Записатися</a></td></tr>`).join("")}</tbody></table></div>`,
    "/book": bookView,
    "/faq": faqView,
    "/contacts": contactsView
  };
  let currentPath = "/";
  function rerender() {
    const days = $("#b-days"), left = days ? days.scrollLeft : 0, top = window.scrollY;
    $("#view").innerHTML = (views[currentPath] || views["/"])();
    const d2 = $("#b-days"); if (d2) d2.scrollLeft = left;
    window.scrollTo(0, top);
  }
  function route() {
    const raw = location.hash.replace(/^#/, "") || "/";
    const [path, query] = raw.split("?");
    currentPath = views[path] ? path : "/";
    if (currentPath === "/book") resetBooking(new URLSearchParams(query || "").get("service"));
    if (currentPath === "/faq") faqState.i = 0;
    $("#view").innerHTML = views[currentPath]();
    document.querySelectorAll("[data-route]").forEach(a => a.classList.toggle("active", a.dataset.route === currentPath));
    window.scrollTo(0, 0);
    $("header").classList.remove("hide");
    if (currentPath !== "/book") motion();
  }
  // ---------- Рух: поява при прокручуванні й лічильники ----------
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let io = null;
  const REVEAL = ".block__head,.strip__i,.tile,.card,.sym__i,.work,.member,.adv__i,.tl__intro>*,.tl__i,.cta .wrap,.page-title,.faq>*,.contacts>*,.price";
  function countUp(el) {
    const end = +el.dataset.count, t0 = performance.now(), dur = 1300;
    if (reduceMotion) { el.textContent = end; return; }
    const tick = t => { const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  }
  function motion() {
    if (io) io.disconnect();
    const counters = document.querySelectorAll("[data-count]");
    if (reduceMotion || !("IntersectionObserver" in window)) { counters.forEach(countUp); return; }
    io = new IntersectionObserver(entries => entries.forEach(en => {
      if (!en.isIntersecting) return;
      const el = en.target; io.unobserve(el);
      if (el.dataset.count !== undefined) { countUp(el); return; }
      el.classList.add("in");
      setTimeout(() => el.classList.remove("rv", "in"), 1100);   // далі працюють звичайні стилі (hover тощо)
    }), { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
    document.querySelectorAll(REVEAL).forEach(el => {
      if (el.classList.contains("tile") && window.innerWidth < 640) return;   // на телефоні плитки — горизонтальна стрічка
      const sib = [...el.parentElement.children].filter(x => x.matches(REVEAL));
      el.style.setProperty("--d", Math.min(sib.indexOf(el), 6));
      el.classList.add("rv"); io.observe(el);
    });
    counters.forEach(el => io.observe(el));
  }
  window.addEventListener("hashchange", route);
  document.addEventListener("click", e => {
    const a = e.target.closest("a[href^='#/']");
    if (a && a.getAttribute("href") === (location.hash || "#/")) { e.preventDefault(); route(); }
  });

  const view = $("#view");
  view.addEventListener("click", e => {
    const t = e.target.closest("[data-faq],[data-service],[data-date],[data-time],#b-submit");
    if (!t) return;
    if (t.dataset.faq !== undefined) { faqState.i = +t.dataset.faq; return rerender(); }
    if (t.dataset.service) {
      if (t.dataset.service === B.serviceId && !B.changing) B.changing = true;
      else { B.serviceId = t.dataset.service; B.time = null; B.error = ""; B.changing = false; }
      rerender();
      const days = $("#b-days");
      if (days && !B.changing) days.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (t.dataset.date) { B.date = t.dataset.date; B.time = null; B.error = ""; return rerender(); }
    if (t.dataset.time) { B.time = +t.dataset.time; B.error = ""; return rerender(); }
    if (t.id === "b-submit") submitBooking();
  });
  view.addEventListener("input", e => {
    if (e.target.id === "b-name") B.name = e.target.value;
    if (e.target.id === "b-phone") B.phone = e.target.value;
  });
  route();

  // Якщо файлу емблеми немає — показуємо назву марки замість порожнього місця
  document.addEventListener("error", e => {
    const t = e.target;
    if (t && t.tagName === "IMG" && t.closest(".brand")) { const w = document.createElement("span"); w.className = "brand__w"; w.textContent = t.dataset.n || ""; t.replaceWith(w); }
  }, true);
  // Круглі кнопки в шапці (телефон) і плаваючі кнопки
  $("#hicons").innerHTML = `<a class="ibtn ibtn--dark" href="${esc(C.contacts.telegram)}" aria-label="Telegram">${ic("chat", 1.8)}</a><a class="ibtn" href="#/contacts" aria-label="Адреса">${ic("pin", 1.8)}</a><a class="ibtn" href="tel:${esc(C.contacts.phone)}" aria-label="Подзвонити">${ic("phone", 1.8)}</a>`;
  const toTop = document.createElement("button");
  toTop.className = "totop"; toTop.type = "button"; toTop.hidden = true; toTop.setAttribute("aria-label", "Нагору"); toTop.innerHTML = "<i></i>";
  toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
  document.body.appendChild(toTop);
  window.addEventListener("scroll", () => { toTop.hidden = window.scrollY < 500; }, { passive: true });

  // ---------- Підказка «Додайте на головний екран» (лише на телефонах) ----------
  // Показується при кожному заході, поки застосунок НЕ доданий на головний екран.
  const FLAG = "sto_installed";
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches ||
    window.navigator.standalone === true;
  const safeGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isMobile = isIOS || /android|mobile/i.test(navigator.userAgent);

  const banner = $("#install-banner");
  let deferredPrompt = null;
  if (isStandalone()) safeSet(FLAG, "1");

  $("#install-icon").src = C.logo;
  $("#install-name").textContent = C.name;
  $("#install-text").textContent = C.install.text;
  $("#install-btn").textContent = C.install.button;

  const alreadyAdded = () => isStandalone() || safeGet(FLAG) === "1";
  function showBanner() {
    if (!isMobile || alreadyAdded()) { banner.hidden = true; return; }
    const steps = $("#install-steps"), hint = $("#install-hint"), btn = $("#install-btn");
    if (deferredPrompt) { steps.hidden = true; hint.hidden = true; btn.hidden = false; }
    else if (isIOS) { steps.hidden = true; hint.hidden = true; btn.hidden = false; btn.textContent = "Як додати"; }
    else {
      steps.hidden = true; btn.hidden = true; hint.hidden = false;
      hint.textContent = "Відкрийте меню браузера (⋮) і оберіть «Додати на головний екран» або «Встановити застосунок».";
    }
    banner.hidden = false;
  }
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; showBanner(); });
  window.addEventListener("appinstalled", () => { safeSet(FLAG, "1"); banner.hidden = true; deferredPrompt = null; });
  $("#install-btn").addEventListener("click", async () => {
    if (!deferredPrompt) { const st = $("#install-steps"); st.hidden = !st.hidden; $("#install-btn").textContent = st.hidden ? "Як додати" : "Зрозуміло"; return; }
    deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    deferredPrompt = null;
    if (choice.outcome === "accepted") { safeSet(FLAG, "1"); banner.hidden = true; } else showBanner();
  });
  $("#install-close").addEventListener("click", () => { banner.hidden = true; });
  if (navigator.getInstalledRelatedApps) {
    navigator.getInstalledRelatedApps().then(apps => {
      if (apps && apps.length) { safeSet(FLAG, "1"); banner.hidden = true; }
    }).catch(() => {});
  }
  if (isIOS) showBanner();
  else setTimeout(() => { if (banner.hidden && !alreadyAdded()) showBanner(); }, 2000);
  const mq = window.matchMedia("(display-mode: standalone)");
  const onMode = e => { if (e.matches) { safeSet(FLAG, "1"); banner.hidden = true; } };
  if (mq.addEventListener) mq.addEventListener("change", onMode);

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {}));
  }
})();
