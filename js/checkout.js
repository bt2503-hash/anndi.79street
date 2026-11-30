/* Оформлення замовлення: ПІБ, телефон з маскою, область → місто → відділення/поштомат (Нова Пошта),
   автозаповнення з профілю акаунта. */
(() => {
  const { $, $$, esc } = U;
  const REGIONS = ['Вінницька', 'Волинська', 'Дніпропетровська', 'Донецька', 'Житомирська', 'Закарпатська', 'Запорізька', 'Івано-Франківська', 'Київська', 'Кіровоградська', 'Луганська', 'Львівська', 'Миколаївська', 'Одеська', 'Полтавська', 'Рівненська', 'Сумська', 'Тернопільська', 'Харківська', 'Херсонська', 'Хмельницька', 'Черкаська', 'Чернівецька', 'Чернігівська'];
  /* lookup — чи підтягуємо місто/відділення з Нової Пошти; wh — тип складу */
  const METHODS = [
    { id: 'np', uk: 'Нова Пошта — відділення', en: 'Nova Poshta — branch', lookup: true, wh: 'branch' },
    { id: 'post', uk: 'Нова Пошта — поштомат', en: 'Nova Poshta — parcel locker', lookup: true, wh: 'postomat' },
    { id: 'npc', uk: 'Нова Пошта — кур’єр', en: 'Nova Poshta — courier', lookup: true, addr: true },
    { id: 'up', uk: 'Укрпошта', en: 'Ukrposhta', addr: true, index: true },
    { id: 'pick', uk: 'Самовивіз (Біла Церква)', en: 'Pickup (Bila Tserkva)', none: true }
  ];
  const PAYMENT = [
    ['cod', 'Оплата при отриманні', 'Cash on delivery', 'Оплачуєте під час отримання замовлення.', 'You pay when you receive the order.'],
    ['bank', 'Переказ на рахунок', 'Bank transfer', 'Реквізити надішлемо після підтвердження.', 'We will send the details after confirmation.'],
    ['online', 'Онлайн-оплата', 'Online payment', 'Посилання на оплату надішлемо після підтвердження.', 'We will send a payment link after confirmation.']
  ];

  let st, regions = REGIONS, areaRefs = {}, npOk = false;           // st — вибір користувача
  const L = (u, e) => Shop.L(u, e);
  const method = () => METHODS.find(m => m.id === st.method);
  const lookup = () => npOk && method().lookup;
  const whLookup = () => lookup() && !st.city?.manual;         // список відділень — лише для міста зі списку
  const norm = s => String(s).toLowerCase().replace(/[ʼ’`']/g, "'");
  const ABBR = { 'місто': 'м.', 'село': 'с.', 'селище': 'сел.', 'селище міського типу': 'смт' };
  const WEIGHT = { 'місто': 0, 'селище міського типу': 1, 'селище': 2, 'село': 3 };

  /* Населені пункти області: порожній запит — увесь список, інакше спочатку збіг з початку назви, потім «містить» */
  async function cityOptions(q) {
    const n = norm(q.trim()), manual = { manual: true, label: q.trim(), hint: L('Немає в списку? Натисніть, щоб ввести вручну', 'Not in the list? Click to enter manually') };
    let all;
    try { all = await NP.settlements(areaRefs[st.region]); } catch (e) { if (n.length >= 2) return [manual]; throw e; }
    let res = all;
    if (n) {
      const starts = [], has = [];
      for (const s of all) { const nm = norm(s.name); if (nm.startsWith(n)) starts.push(s); else if (nm.includes(n)) has.push(s); }
      starts.sort((a, b) => (WEIGHT[a.type] ?? 4) - (WEIGHT[b.type] ?? 4) || a.name.localeCompare(b.name, 'uk'));
      res = [...starts, ...has];
    }
    const out = res.map(s => ({ ref: s.ref, label: `${ABBR[s.type] || ''} ${s.name}`.trim(), hint: [s.region && s.region + ' р-н', st.region + ' обл.'].filter(Boolean).join(', ') }));
    if (n.length >= 2) out.push(manual);
    return out;
  }

  /* ───────── випадаючий список із пошуком ───────── */
  function combo(input, { minChars = 0, fetch, onPick, onType, hint }) {
    const list = input.parentElement.querySelector('.combo-list');
    let items = [], active = -1, seq = 0, timer, shown = 0;
    const CHUNK = 60;                                   // довгі списки домальовуються при прокручуванні
    const rows = (from, to) => items.slice(from, to).map((it, i) => `<button type="button" data-i="${from + i}">${esc(it.label)}${it.hint ? `<small>${esc(it.hint)}</small>` : ''}</button>`).join('');
    const close = () => { list.hidden = true; active = -1; };
    const show = (arr, msg) => {
      items = arr; active = -1; shown = Math.min(CHUNK, arr.length);
      list.innerHTML = arr.length ? rows(0, shown) : `<p>${esc(msg || '')}</p>`;
      list.scrollTop = 0; list.hidden = false;
    };
    list.addEventListener('scroll', () => {
      if (shown < items.length && list.scrollTop + list.clientHeight > list.scrollHeight - 80) {
        const next = Math.min(shown + CHUNK, items.length); list.insertAdjacentHTML('beforeend', rows(shown, next)); shown = next;
      }
    });
    async function run() {
      if (input.disabled) return;
      const q = input.value.trim();
      if (q.length < minChars) { show([], hint); return; }
      const my = ++seq; show([], L('Шукаємо…', 'Searching…'));
      try { const r = await fetch(q); if (my === seq) show(r, L('Нічого не знайдено', 'Nothing found')); }
      catch { if (my === seq) show([], L('Не вдалося завантажити список. Спробуйте ще раз.', 'Could not load the list. Try again.')); }
    }
    const pick = it => { if (!it) return; input.value = it.label; close(); onPick(it); };
    input.addEventListener('input', () => { onType?.(); clearTimeout(timer); timer = setTimeout(run, 250); });
    input.addEventListener('focus', run);
    input.addEventListener('blur', () => setTimeout(close, 150));
    input.addEventListener('keydown', e => {
      const btns = $$('button', list);
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault(); if (list.hidden) return run();
        if (active === btns.length - 1 && e.key === 'ArrowDown' && shown < items.length) list.scrollTop = list.scrollHeight;
        const now = $$('button', list); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + now.length) % now.length;
        $$('button', list).forEach((b, i) => b.classList.toggle('on', i === active)); $$('button', list)[active]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter' && !list.hidden && items.length) { e.preventDefault(); pick(items[Math.max(active, 0)]); }
    });
    list.addEventListener('mousedown', e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); pick(items[+b.dataset.i]); } });
  }

  /* ───────── блок доставки ───────── */
  function deliveryHtml() {
    const m = method();
    if (m.none) return `<p class="muted w">${L('Забрати замовлення можна в майстерні — адресу надішлемо після підтвердження.', 'You can collect the order at the workshop — we will send the address after confirmation.')}</p>`;
    const opts = regions.map(r => `<option${st.region === r ? ' selected' : ''}>${esc(r)}</option>`).join('');
    const star = ' <i>*</i>';
    const cityField = lookup()
      ? `<div class="field w"><span>${L('Місто / селище', 'City / town')}${star}</span><div class="combo"><input id="cityInp" autocomplete="off" ${st.region ? '' : 'disabled'} placeholder="${st.region ? L('Натисніть, щоб обрати, або введіть перші літери', 'Click to choose or type the first letters') : L('Спочатку оберіть область', 'Choose a region first')}" value="${esc(st.city?.label || '')}"><div class="combo-list" hidden></div></div></div>`
      : `<label class="field w"><span>${L('Місто / селище', 'City / town')}${star}</span><input id="cityInp" required value="${esc(st.city?.label || '')}" autocomplete="address-level2"></label>`;
    let tail = '';
    if (m.wh && whLookup()) tail = `<div class="field w"><span>${m.wh === 'postomat' ? L('Поштомат', 'Parcel locker') : L('Відділення', 'Branch')}${star}</span><div class="combo"><input id="whInp" autocomplete="off" ${st.city?.ref ? '' : 'disabled'} placeholder="${st.city?.ref ? L('Оберіть зі списку або введіть номер', 'Pick from the list or type a number') : L('Спочатку оберіть місто', 'Choose a city first')}" value="${esc(st.wh?.label || '')}"><div class="combo-list" hidden></div></div></div>`;
    else if (m.wh) tail = `<label class="field w"><span>${m.wh === 'postomat' ? L('Номер поштомата', 'Locker number') : L('Номер відділення', 'Branch number')}${star}</span><input id="whInp" required value="${esc(st.wh?.label || '')}"></label>`;
    if (m.addr) tail += `<label class="field w"><span>${m.index ? L('Адреса або відділення та індекс', 'Address or branch and postcode') : L('Адреса кур’єрської доставки', 'Courier address')}${star}</span><input id="addrInp" required value="${esc(st.address || '')}" placeholder="${L('Вулиця, будинок, квартира', 'Street, building, apartment')}" autocomplete="street-address"></label>`;
    return `<label class="field w"><span>${L('Область', 'Region')}${star}</span><select id="regionSel" required><option value="">${L('Оберіть область', 'Choose a region')}</option>${opts}</select></label>${cityField}${tail}`;
  }

  function renderDelivery() {
    $('#deliveryBox').innerHTML = deliveryHtml();
    const m = method(); if (m.none) return;
    $('#regionSel').onchange = e => { st.region = e.target.value; st.city = null; st.wh = null; renderDelivery(); if (lookup() && st.region) { NP.settlements(areaRefs[st.region]).catch(() => { }); $('#cityInp').focus(); } };
    const city = $('#cityInp');
    if (lookup()) {
      combo(city, {
        fetch: cityOptions,
        onType: () => { st.city = null; st.wh = null; const w = $('#whInp'); if (w) { w.value = ''; w.disabled = true; w.placeholder = L('Спочатку оберіть місто', 'Choose a city first'); } },
        onPick: it => { st.city = it.manual ? { label: it.label, manual: true } : { ref: it.ref, label: it.label, v: 2 }; st.wh = null; renderDelivery(); $('#whInp')?.focus(); }
      });
      const wh = $('#whInp');
      if (wh && whLookup()) combo(wh, {
        fetch: q => NP.warehouses(st.city.ref, m.wh, q),
        onType: () => { st.wh = null; },
        onPick: it => { st.wh = { ref: it.ref, label: it.label }; }
      });
    } else city.oninput = () => { st.city = { label: city.value.trim() }; };
    const plainWh = $('#whInp'); if (plainWh && !whLookup()) plainWh.oninput = () => { st.wh = { label: plainWh.value.trim() }; };
    const a = $('#addrInp'); if (a) a.oninput = () => { st.address = a.value.trim(); };
  }

  /* ───────── сторінка замовлення ───────── */
  async function open() {
    const rows = Shop.cartRows(); if (!rows.length) return;
    if (Api.enabled && !Api.user) {
      Shop.closeAll();
      return Account.open(L('Увійдіть або створіть акаунт — ми запам’ятаємо ваші дані для наступних замовлень.', 'Sign in or create an account — we will remember your details for next time.'), open);
    }
    const profile = Api.user ? await Api.getProfile().catch(() => ({})) : {};
    if (NP.enabled) { try { const a = await NP.areas(); regions = a.map(x => x.name); areaRefs = Object.fromEntries(a.map(x => [x.name, x.ref])); npOk = true; } catch { regions = REGIONS; npOk = false; } }
    st = {
      method: METHODS.some(m => m.id === profile.method) ? profile.method : 'np',
      region: profile.region || '', city: profile.city || null, wh: profile.wh || null, address: profile.address || ''
    };
    if (npOk && st.city?.ref && st.city.v !== 2) { st.city = null; st.wh = null; }          // старий формат довідника — вибрати заново
    if (!npOk && st.city?.ref) { st.city = { label: st.city.label }; st.wh = st.wh ? { label: st.wh.label } : null; }
    if (npOk && st.region && areaRefs[st.region]) NP.settlements(areaRefs[st.region]).catch(() => { });   // підвантажити список заздалегідь

    const { $m } = Shop, sum = Shop.cartSum(), f = (id, label, attrs) => `<label class="field"><span>${label} <i>*</i></span><input id="${id}" name="${id}" required ${attrs}></label>`;
    Shop.closeAll();
    $('#checkoutPage').innerHTML = `<div class="co-wrap">
      <button type="button" class="co-back" data-cohide>← ${L('Назад до магазину', 'Back to shop')}</button>
      <form id="coForm" class="co-grid" novalidate>
        <div class="co-left">
          <h2>${L('Контактні дані', 'Contact details')}</h2>
          <div class="co-fields">
            ${f('last', L('Прізвище', 'Last name'), `autocomplete="family-name" maxlength="40" pattern="${U.NAME_RE}" value="${esc(profile.last || '')}"`)}
            ${f('first', L('Ім’я', 'First name'), `autocomplete="given-name" maxlength="40" pattern="${U.NAME_RE}" value="${esc(profile.first || '')}"`)}
            <label class="field w"><span>${L('По батькові', 'Middle name')} <i>*</i></span><input id="middle" name="middle" required autocomplete="additional-name" maxlength="40" pattern="${U.NAME_RE}" value="${esc(profile.middle || '')}"></label>
            <label class="field"><span>${L('Телефон', 'Phone')} <i>*</i></span><input id="phone" name="phone" type="tel" required inputmode="tel" autocomplete="tel" placeholder="+380 67 123 45 67" value="${profile.phone ? esc(U.phoneMask(profile.phone)) : ''}"></label>
            <label class="field"><span>E-mail</span><input type="email" value="${esc(Api.user?.email || '')}" readonly></label>
          </div>
          <h2>${L('Доставка', 'Delivery')}</h2>
          <div class="methods">${METHODS.map(m => `<label><input type="radio" name="dm" value="${m.id}"${m.id === st.method ? ' checked' : ''}>${m[Shop.S.lang]}</label>`).join('')}</div>
          <div class="co-fields" id="deliveryBox"></div>
          <h2>${L('Коментар', 'Notes')}</h2>
          <label class="field"><textarea name="comment" rows="3" maxlength="1000" placeholder="${L('Побажання щодо вишивки чи доставки', 'Embroidery or delivery requests')}"></textarea></label>
        </div>
        <div class="co-right">
          <h2>${L('Ваше замовлення', 'Your order')}</h2>
          ${rows.map(r => `<div class="co-row"><span>${esc(Shop.name(r.p))} × ${r.qty}</span><b>${$m(r.p.price * r.qty)}</b></div>`).join('')}
          <div class="co-row co-total"><span>${L('Разом', 'Total')}</span><b>${$m(sum)}</b></div>
          <p class="co-hint">${sum >= FREE_SHIPPING ? L('Доставка безкоштовна', 'Free shipping') : L('Доставка — за тарифами перевізника', 'Shipping at the carrier’s rates')}</p>
          <fieldset class="co-opts"><legend>${L('Оплата', 'Payment')}</legend>${PAYMENT.map((d, i) => `<label><input type="radio" name="pay" value="${d[0]}"${i ? '' : ' checked'}> ${d[Shop.S.lang === 'uk' ? 1 : 2]}</label>`).join('')}<p class="co-hint" id="payHint">${PAYMENT[0][Shop.S.lang === 'uk' ? 3 : 4]}</p></fieldset>
          <label class="co-consent"><input type="checkbox" id="remember" checked> ${L('Запам’ятати мої дані для наступних замовлень', 'Remember my details for next time')}</label>
          <label class="co-consent"><input type="checkbox" required> ${L('Погоджуюсь на обробку даних для виконання замовлення', 'I agree to my data being processed to fulfil the order')}</label>
          <p class="note err" id="coError" role="alert"></p>
          <button class="btn btn-gold full" id="coSubmit">${L('Підтвердити замовлення', 'Place order')}</button>
        </div></form></div>`;
    renderDelivery();
    $('#checkoutPage').hidden = false; document.body.classList.add('lock'); $('#checkoutPage').scrollTop = 0;
    $$('#last,#first,#middle').forEach(i => i.addEventListener('blur', () => { i.value = U.properName(i.value); }));
    const ph = $('#phone');
    ph.addEventListener('focus', () => { if (!ph.value) ph.value = '+380'; });
    ph.addEventListener('input', () => { ph.value = U.phoneMask(ph.value); });
    ph.addEventListener('blur', () => { if (U.phoneDigits(ph.value).length === 0) ph.value = ''; });
  }

  document.addEventListener('click', e => { if (e.target.closest('[data-cohide]')) Shop.closeAll(); });
  document.addEventListener('change', e => {
    if (e.target.name === 'dm') { st.method = e.target.value; st.city = null; st.wh = null; renderDelivery(); }
    if (e.target.name === 'pay') $('#payHint').textContent = PAYMENT.find(p => p[0] === e.target.value)[Shop.S.lang === 'uk' ? 3 : 4];
  });

  /* ───────── відправлення ───────── */
  function validate(fd) {
    const nameOk = v => new RegExp(U.NAME_RE).test(v);
    if (![fd.get('last'), fd.get('first'), fd.get('middle')].every(v => nameOk(String(v).trim()))) return L('Вкажіть повністю прізвище, ім’я та по батькові (лише літери).', 'Enter your last, first and middle name (letters only).');
    if (!U.phoneValid(fd.get('phone'))) return L('Вкажіть телефон у форматі +380 67 123 45 67.', 'Enter the phone as +380 67 123 45 67.');
    const m = method(); if (m.none) return '';
    if (!st.region) return L('Оберіть область.', 'Choose a region.');
    if (!st.city?.label) return L('Вкажіть місто або селище.', 'Enter the city or town.');
    if (lookup() && !st.city.ref && !st.city.manual) return L('Оберіть місто зі списку (або натисніть «ввести вручну»).', 'Pick the city from the list (or choose “enter manually”).');
    if (m.wh && !st.wh?.label) return m.wh === 'postomat' ? L('Оберіть поштомат.', 'Pick a parcel locker.') : L('Оберіть відділення.', 'Pick a branch.');
    if (m.wh && whLookup() && !st.wh.ref) return L('Оберіть варіант зі списку.', 'Pick an option from the list.');
    if (m.addr && !st.address) return L('Вкажіть адресу.', 'Enter the address.');
    return '';
  }

  document.addEventListener('submit', async e => {
    if (e.target.id !== 'coForm') return;
    e.preventDefault();
    const fd = new FormData(e.target), err = $('#coError'), btn = $('#coSubmit'); err.textContent = '';
    if (!e.target.reportValidity()) return;
    if (!Api.enabled) { err.textContent = L('База даних не підключена — замовлення зараз неможливе.', 'The database is not connected — ordering is unavailable.'); return; }
    if (!Api.user) { Shop.closeAll(); Account.open('', open); return; }
    const msg = validate(fd); if (msg) { err.textContent = msg; err.scrollIntoView({ block: 'center' }); return; }

    const m = method(), pay = PAYMENT.find(p => p[0] === fd.get('pay'));
    const person = { last: U.properName(fd.get('last')), first: U.properName(fd.get('first')), middle: U.properName(fd.get('middle')), phone: U.phoneValue(fd.get('phone')) };
    const number = 'A' + Date.now().toString().slice(-7);
    btn.disabled = true;
    try {
      await Api.createOrder({
        number, customer: `${person.last} ${person.first} ${person.middle}`, phone: person.phone, email: Api.user.email,
        region: m.none ? '' : st.region, city: m.none ? '' : st.city.label, branch: m.wh ? st.wh.label : '', address: m.addr ? st.address : '',
        delivery: m.uk, payment: pay[1], comment: fd.get('comment') || '', items: Shop.cartRows().map(r => ({ id: r.p.id, qty: r.qty }))
      });
    } catch (ex) { err.textContent = ex.message || String(ex); btn.disabled = false; return; }

    if ($('#remember').checked) Api.saveProfile({ ...person, method: st.method, region: st.region, city: st.city, wh: st.wh, address: st.address }).catch(() => { });
    Shop.clearCart();
    $('#checkoutPage').innerHTML = `<div class="co-wrap co-done"><h2>${L('Дякуємо за замовлення!', 'Thank you for your order!')}</h2>
      <p>${L('Номер замовлення', 'Order number')}: <b>${number}</b></p><p>${L('Ми зв’яжемося з вами для підтвердження.', 'We will contact you to confirm.')}</p>
      <button type="button" class="btn btn-dark" data-cohide>${L('Повернутися до магазину', 'Back to shop')}</button></div>`;
  });

  window.Checkout = { open };
})();
