/* Особистий кабінет: вхід, реєстрація, мої дані (профіль), історія замовлень */
(() => {
  const { $, $$, esc, money } = U;
  let mode = 'in', tab = 'orders', message = '', after = null;
  const L = (u, e) => Shop.L(u, e);

  const dot = () => { $('#accountDot').hidden = !Api.user; };
  const NAME = `pattern="${U.NAME_RE}" maxlength="40" required`;

  function bindPhone(input) {
    input.addEventListener('focus', () => { if (!input.value) input.value = '+380'; });
    input.addEventListener('input', () => { input.value = U.phoneMask(input.value); });
    input.addEventListener('blur', () => { if (!U.phoneDigits(input.value)) input.value = ''; });
  }
  const bindNames = root => $$('[data-name]', root).forEach(i => i.addEventListener('blur', () => { i.value = U.properName(i.value); }));
  const personFields = (p = {}) => `
    <div class="row2"><label>${L('Прізвище', 'Last name')}<input name="last" data-name ${NAME} autocomplete="family-name" value="${esc(p.last || '')}"></label>
    <label>${L('Ім’я', 'First name')}<input name="first" data-name ${NAME} autocomplete="given-name" value="${esc(p.first || '')}"></label></div>
    <label>${L('По батькові', 'Middle name')}<input name="middle" data-name ${NAME} autocomplete="additional-name" value="${esc(p.middle || '')}"></label>
    <label>${L('Телефон', 'Phone')}<input name="phone" type="tel" required inputmode="tel" autocomplete="tel" placeholder="+380 67 123 45 67" value="${p.phone ? esc(U.phoneMask(p.phone)) : ''}"></label>`;
  const readPerson = f => ({ last: U.properName(f.elements.last.value), first: U.properName(f.elements.first.value), middle: U.properName(f.elements.middle.value), phone: U.phoneValue(f.elements.phone.value) });

  async function render() {
    const root = $('#accountBody');
    if (!Api.enabled) {
      root.innerHTML = `<h2>${L('Особистий кабінет', 'Account')}</h2><p class="note">${L('База даних ще не підключена. Заповніть supabase-config.js та виконайте supabase-setup.sql.', 'The database is not connected yet. Fill in supabase-config.js and run supabase-setup.sql.')}</p>`;
      return;
    }
    if (!Api.user) return renderAuth(root);

    root.innerHTML = `<h2>${L('Мій кабінет', 'My account')}</h2><p class="account-email">${esc(Api.user.email)}</p>
      <div class="account-tabs"><button class="btn ${tab === 'orders' ? 'btn-dark' : 'btn-ghost'}" data-tab="orders">${L('Мої замовлення', 'My orders')}</button><button class="btn ${tab === 'data' ? 'btn-dark' : 'btn-ghost'}" data-tab="data">${L('Мої дані', 'My details')}</button></div>
      <div id="tabBody"></div><button class="btn btn-ghost full" id="logout" style="margin-top:18px">${L('Вийти', 'Sign out')}</button>`;
    tab === 'orders' ? renderOrders() : renderData();
  }

  function renderAuth(root) {
    const up = mode === 'up';
    root.innerHTML = `<h2>${up ? L('Реєстрація', 'Create account') : L('Вхід', 'Sign in')}</h2>
      <div class="account-tabs"><button class="btn ${up ? 'btn-ghost' : 'btn-dark'}" data-mode="in">${L('Увійти', 'Sign in')}</button><button class="btn ${up ? 'btn-dark' : 'btn-ghost'}" data-mode="up">${L('Реєстрація', 'Register')}</button></div>
      <form id="authForm" class="account-form">
        ${up ? personFields() : ''}
        <label>E-mail<input name="email" type="email" required autocomplete="email"></label>
        <label>${L('Пароль', 'Password')}<input name="password" type="password" minlength="6" required autocomplete="${up ? 'new-password' : 'current-password'}"></label>
        <button class="btn btn-dark full">${up ? L('Створити акаунт', 'Create account') : L('Увійти', 'Sign in')}</button>
        <p class="note" id="authNote" role="status">${esc(message)}</p></form>`;
    const f = $('#authForm'); bindNames(f); if (up) bindPhone(f.elements.phone);
  }

  async function renderOrders() {
    const box = $('#tabBody'); box.innerHTML = `<p class="note">${L('Завантажуємо…', 'Loading…')}</p>`;
    try {
      const orders = await Api.myOrders(), lang = Shop.S.lang;
      box.innerHTML = orders.length ? orders.map(o => `<article class="my-order"><div><b>#${esc(o.order_number)}</b><span>${new Date(o.created_at).toLocaleDateString(lang === 'uk' ? 'uk-UA' : 'en-GB')}</span></div>
        <p class="note">${L('Статус', 'Status')}: <strong>${esc(o.status)}</strong></p>
        <ul>${(o.items || []).map(i => `<li>${esc(i.name)} × ${Number(i.qty) || 1}</li>`).join('')}</ul><b>${L('Разом', 'Total')}: ${money(Number(o.total) || 0, lang)}</b></article>`).join('')
        : `<p class="note">${L('Замовлень поки немає.', 'No orders yet.')}</p>`;
    } catch { box.innerHTML = `<p class="note err">${L('Не вдалося завантажити замовлення.', 'Could not load your orders.')}</p>`; }
  }

  async function renderData() {
    const box = $('#tabBody'), p = await Api.getProfile().catch(() => ({}));
    const place = [p.region && p.region + (L(' обл.', ' region')), p.city?.label, p.wh?.label || p.address].filter(Boolean).join(', ');
    box.innerHTML = `<form id="profileForm" class="account-form">${personFields(p)}
      <button class="btn btn-dark full">${L('Зберегти', 'Save')}</button><p class="note" id="profileNote" role="status"></p></form>
      ${place ? `<p class="note">${L('Збережена доставка', 'Saved delivery')}: ${esc(place)} · <a href="#" id="clearPlace" style="text-decoration:underline">${L('очистити', 'clear')}</a></p>` : `<p class="note">${L('Адресу доставки запам’ятаємо після першого замовлення.', 'We will remember your delivery details after your first order.')}</p>`}`;
    const f = $('#profileForm'); bindNames(f); bindPhone(f.elements.phone);
  }

  function open(msg = '', then = null) { message = msg; after = then; render(); Shop.openPanel('accountModal'); }

  document.addEventListener('click', async e => {
    let el;
    if ((el = e.target.closest('[data-mode]'))) { mode = el.dataset.mode; message = ''; render(); }
    else if ((el = e.target.closest('[data-tab]'))) { tab = el.dataset.tab; render(); }
    else if (e.target.closest('#logout')) { await Api.signOut(); tab = 'orders'; render(); }
    else if (e.target.closest('#clearPlace')) {
      e.preventDefault(); const p = await Api.getProfile();
      await Api.saveProfile({ last: p.last, first: p.first, middle: p.middle, phone: p.phone }); renderData();
    }
  });

  document.addEventListener('submit', async e => {
    const f = e.target;
    if (f.id === 'authForm') {
      e.preventDefault();
      const note = $('#authNote'), btn = $('button.btn', f); btn.disabled = true; note.className = 'note'; note.textContent = '';
      try {
        if (mode === 'up') {
          if (!U.phoneValid(f.elements.phone.value)) throw new Error(L('Вкажіть телефон у форматі +380 67 123 45 67.', 'Enter the phone as +380 67 123 45 67.'));
          const r = await Api.signUp(f.elements.email.value.trim(), f.elements.password.value, readPerson(f));
          if (!r.session) { note.textContent = L('Перевірте пошту та підтвердіть реєстрацію, потім увійдіть.', 'Check your email to confirm your registration, then sign in.'); note.className = 'note ok'; btn.disabled = false; return; }
        } else await Api.signIn(f.elements.email.value.trim(), f.elements.password.value);
      } catch (ex) { note.textContent = ex.message || 'Error'; note.className = 'note err'; btn.disabled = false; }
    } else if (f.id === 'profileForm') {
      e.preventDefault();
      const note = $('#profileNote');
      if (!U.phoneValid(f.elements.phone.value)) { note.textContent = L('Вкажіть телефон у форматі +380 67 123 45 67.', 'Enter the phone as +380 67 123 45 67.'); note.className = 'note err'; return; }
      try { const old = await Api.getProfile(); await Api.saveProfile({ ...old, ...readPerson(f) }); note.textContent = L('Збережено', 'Saved'); note.className = 'note ok'; }
      catch (ex) { note.textContent = ex.message; note.className = 'note err'; }
    }
  });

  $('#accountBtn').onclick = () => open();
  Api.onAuth(user => {
    dot();
    if (user && after) { const go = after; after = null; Shop.closeAll(); go(); }
    else if ($('#accountModal').classList.contains('open')) render();
  });
  window.Account = { open, refresh() { dot(); if ($('#accountModal').classList.contains('open')) render(); } };
})();
