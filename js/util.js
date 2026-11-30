/* Спільні дрібниці: екранування, гроші, переклад, стиснення фото */
window.U = {
  $: (s, r = document) => r.querySelector(s),
  $$: (s, r = document) => [...r.querySelectorAll(s)],
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  br: s => U.esc(s).replace(/\n/g, '<br>'),
  money: (n, lang = 'uk') => new Intl.NumberFormat(lang === 'uk' ? 'uk-UA' : 'en-US').format(n) + (lang === 'uk' ? ' грн' : ' UAH'),
  /* Стискає фото до max px і повертає Blob (jpeg) */
  shrink(file, max = 1400, quality = .82) {
    return new Promise((resolve, reject) => {
      const img = new Image(), src = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(src);
        c.toBlob(b => b ? resolve(b) : reject(new Error('encode')), 'image/jpeg', quality);
      };
      img.onerror = () => reject(new Error('read'));
      img.src = src;
    });
  },
  /* Телефон: маска «+380 67 123 45 67». phoneDigits повертає 9 цифр після +380. */
  phoneDigits(raw) {
    let d = String(raw || '').replace(/\D/g, '');
    if (d.startsWith('380')) d = d.slice(3); else if (d.startsWith('80')) d = d.slice(2); else if (d.startsWith('0')) d = d.slice(1);
    return d.replace(/^0+/, '').slice(0, 9);
  },
  phoneMask(raw) {
    const d = U.phoneDigits(raw), g = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
    return '+380' + (g.length ? ' ' + g.join(' ') : '');
  },
  phoneValue: raw => '+380' + U.phoneDigits(raw),
  phoneValid: raw => U.phoneDigits(raw).length === 9,
  /* «іванов-петренко» → «Іванов-Петренко» */
  properName: s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase().replace(/(^|[\s\-'’ʼ])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()),
  NAME_RE: "^[A-Za-zА-Яа-яІіЇїЄєҐґ'’ʼ\\- ]{2,40}$",
  store: {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
  }
};
