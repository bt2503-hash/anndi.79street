/* Нова Пошта: області, міста, відділення й поштомати.
   Працює, якщо в np-config.js вказано ключ API; інакше форма переходить на ручне введення. */
(() => {
  const key = (window.ANN_NP_API_KEY || '').trim();
  const cache = new Map(), settle = new Map();

  async function call(model, method, props = {}) {
    const id = model + method + JSON.stringify(props);
    if (cache.has(id)) return cache.get(id);
    const p = fetch('https://api.novaposhta.ua/v2.0/json/', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ apiKey: key, modelName: model, calledMethod: method, methodProperties: props })
    }).then(r => r.json()).then(j => { if (!j.success) throw new Error(j.errors?.[0] || 'Nova Poshta error'); return j.data; });
    p.catch(() => cache.delete(id));
    cache.set(id, p);
    return p;
  }

  window.NP = {
    enabled: !!key,

    /** Області: [{ref, name}] */
    async areas() {
      const rows = await call('Address', 'getAreas');
      return rows.map(a => ({ ref: a.Ref, name: a.Description })).sort((a, b) => a.name.localeCompare(b.name, 'uk'));
    },

    /** Усі населені пункти області, де є відділення НП: [{ref, name, type, region}] (відсортовані за назвою) */
    settlements(areaRef) {
      if (settle.has(areaRef)) return settle.get(areaRef);
      const p = (async () => {
        const out = [], seen = new Set();
        for (let page = 1; page <= 60; page++) {
          const rows = await call('AddressGeneral', 'getSettlements', { AreaRef: areaRef, Warehouse: '1', Page: String(page), Limit: '500' });
          if (!rows.length || seen.has(rows[0].Ref)) break;
          rows.forEach(r => { seen.add(r.Ref); out.push({ ref: r.Ref, name: r.Description, type: r.SettlementTypeDescription || '', region: r.RegionsDescription || '' }); });
          if (rows.length < 500) break;
        }
        return out.sort((x, y) => x.name.localeCompare(y.name, 'uk'));
      })();
      p.catch(() => settle.delete(areaRef));
      settle.set(areaRef, p);
      return p;
    },

    /** Відділення (kind='branch') або поштомати (kind='postomat') у населеному пункті: [{ref, label}] */
    async warehouses(settlementRef, kind, q = '') {
      const rows = await call('Address', 'getWarehouses', { SettlementRef: settlementRef, FindByString: q, Limit: '300', Page: '1', Language: 'UA' });
      const isPost = w => w.CategoryOfWarehouse === 'Postomat' || /поштомат|postomat/i.test(w.Description || '');
      return rows.filter(w => (kind === 'postomat') === isPost(w)).map(w => ({ ref: w.Ref, label: w.Description }));
    }
  };
})();
