(() => {
  'use strict';
  const body = document.body;
  const toggleButton = document.getElementById('sidebarToggle');
  const isDesktop = () => window.matchMedia('(min-width: 992px)').matches;
  const syncSidebarState = () => toggleButton?.setAttribute('aria-expanded', String(isDesktop() ? !body.classList.contains('sidebar-collapsed') : body.classList.contains('sidebar-open')));
  const open = () => body.classList.add('sidebar-open');
  const close = () => body.classList.remove('sidebar-open');
  const toggleSidebar = () => {
    if (!isDesktop()) { body.classList.toggle('sidebar-open'); syncSidebarState(); return; }
    body.classList.toggle('sidebar-collapsed');
    try { localStorage.setItem('crm-sidebar-collapsed', String(body.classList.contains('sidebar-collapsed'))); } catch (_) { /* storage is optional */ }
    syncSidebarState();
  };
  try { if (isDesktop() && localStorage.getItem('crm-sidebar-collapsed') === 'true') body.classList.add('sidebar-collapsed'); } catch (_) { /* storage is optional */ }
  syncSidebarState();
  toggleButton?.addEventListener('click', toggleSidebar);
  const closeMobileSidebar = () => { close(); syncSidebarState(); };
  document.getElementById('sidebarClose')?.addEventListener('click', closeMobileSidebar);
  document.getElementById('sidebarBackdrop')?.addEventListener('click', closeMobileSidebar);
  document.querySelectorAll('.sidebar a').forEach((link) => link.addEventListener('click', () => { if (!isDesktop()) closeMobileSidebar(); }));
  document.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { const search = document.getElementById('globalSearchInput'); if (search) { event.preventDefault(); search.focus(); search.select(); } }
    if (!event.ctrlKey && !event.metaKey && event.key.toLowerCase() === 'n' && !/input|textarea|select/i.test(document.activeElement?.tagName || '')) { const newSale = document.querySelector('.quick-sale-link'); if (newSale) { event.preventDefault(); window.location.assign(newSale.href); } }
    if (event.key === 'Escape') closeMobileSidebar();
  });
  window.addEventListener('resize', () => { if (isDesktop()) close(); syncSidebarState(); });
  document.querySelectorAll('.table-responsive, .inventory-table-wrap').forEach((wrapper) => {
    wrapper.setAttribute('tabindex', '0');
    wrapper.setAttribute('role', 'region');
    if (!wrapper.hasAttribute('aria-label')) wrapper.setAttribute('aria-label', 'Scrollable data table');
    if (wrapper.closest('.permission-table')) return;
    const table = wrapper.querySelector(':scope > table');
    if (!table) return;
    const headings = [...table.querySelectorAll('thead th')].map((heading, index, all) => heading.textContent.trim() || (index === all.length - 1 ? 'Actions' : 'Details'));
    table.classList.add('mobile-stack-table');
    wrapper.classList.add('mobile-card-table');
    table.querySelectorAll('tbody tr').forEach((row) => {
      [...row.children].forEach((cell, index) => {
        if (cell.tagName !== 'TD') return;
        if (cell.colSpan > 1) cell.dataset.fullRow = 'true';
        else cell.dataset.label = headings[index] || 'Details';
      });
    });
  });
  document.querySelectorAll('.toast').forEach((element) => window.bootstrap?.Toast.getOrCreateInstance(element).show());
  document.querySelectorAll('.password-toggle').forEach((button) => button.addEventListener('click', () => {
    const input = document.getElementById(button.dataset.target); if (!input) return;
    input.type = input.type === 'password' ? 'text' : 'password';
    button.querySelector('i')?.classList.toggle('bi-eye-slash');
    const visible = input.type === 'text';
    button.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
    button.setAttribute('aria-pressed', String(visible));
  }));
  document.querySelectorAll('form[data-confirm]').forEach((form) => form.addEventListener('submit', (event) => {
    if (!window.confirm(form.dataset.confirm)) event.preventDefault();
  }));
  document.querySelectorAll('form').forEach((form) => form.addEventListener('submit', () => {
    const button = form.querySelector('button[type="submit"]'); if (!button || button.disabled) return;
    button.dataset.original = button.innerHTML; button.innerHTML = '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Working…'; button.disabled = true;
  }));
  const methods = document.getElementById('paymentMethods');
  document.getElementById('addPaymentMethod')?.addEventListener('click', () => {
    methods.insertAdjacentHTML('beforeend', '<div class="input-group mb-2"><input class="form-control" name="paymentMethods" required placeholder="Payment method"><button class="btn btn-outline-danger remove-row" type="button" aria-label="Remove"><i class="bi bi-trash"></i></button></div>');
  });
  methods?.addEventListener('click', (event) => { const button = event.target.closest('.remove-row'); if (button && methods.children.length > 1) button.parentElement.remove(); });

  const currencySelect = document.querySelector('.transaction-currency');
  const exchangeRateInput = document.querySelector('.exchange-rate-input');
  const transactionCurrency = () => currencySelect?.value === 'MYR' ? 'MYR' : 'PKR';
  const exchangeRate = () => Math.max(0, Number(exchangeRateInput?.value || 0));
  const formatCurrency = (amount, currency = transactionCurrency()) => `${currency} ${Number(amount || 0).toFixed(2)}`;
  const transactionToPkr = (amount) => transactionCurrency() === 'MYR' ? Number(amount || 0) * exchangeRate() : Number(amount || 0);
  const pkrToTransaction = (amount) => transactionCurrency() === 'MYR' && exchangeRate() ? Number(amount || 0) / exchangeRate() : Number(amount || 0);
  const refreshCurrencyLabels = () => document.querySelectorAll('.currency-code-label').forEach((label) => { label.textContent = transactionCurrency(); });
  const refreshExchangeRate = async (force = false) => {
    if (!exchangeRateInput) return;
    const button = document.querySelector('.refresh-exchange-rate');
    const status = document.querySelector('.exchange-rate-status');
    if (button) button.disabled = true;
    if (status) status.textContent = 'Getting the latest MYR to PKR rate…';
    try {
      const response = await fetch(`/exchange-rates/latest${force ? '?force=true' : ''}`, { headers: { Accept: 'application/json' } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Rate unavailable');
      exchangeRateInput.value = Number(data.rate).toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
      if (status) status.innerHTML = `1 MYR = ${Number(data.rate).toFixed(4)} PKR${data.stale ? ' (last saved rate)' : ''} · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates by Exchange Rate API</a>`;
      calculatePurchase(); calcPos();
    } catch (error) {
      if (status) status.textContent = error.message || 'Could not update the exchange rate. Enter it manually.';
    } finally { if (button) button.disabled = false; }
  };
  document.querySelector('.refresh-exchange-rate')?.addEventListener('click', () => refreshExchangeRate(true));
  currencySelect?.addEventListener('change', () => { refreshCurrencyLabels(); calculatePurchase(); calcPos(); });
  exchangeRateInput?.addEventListener('input', () => { calculatePurchase(); calcPos(); });

  const purchaseLines = document.getElementById('purchaseLines');
  const calculatePurchase = () => {
    let subtotal = 0;
    purchaseLines?.querySelectorAll('.purchase-line').forEach((line) => {
      const quantity = Number(line.querySelector('.line-qty')?.value || 0);
      const cost = Number(line.querySelector('.line-cost')?.value || 0);
      const total = quantity * cost; subtotal += total;
      const output = line.querySelector('.line-total'); if (output) output.value = total.toFixed(2);
      const option = line.querySelector('.product-select')?.selectedOptions[0];
      line.querySelector('.identifier-wrap')?.classList.toggle('d-none', option?.dataset.serialized !== 'true');
    });
    const discount = Number(document.querySelector('[name="discount"]')?.value || 0);
    const additional = Number(document.querySelector('[name="additionalCost"]')?.value || 0);
    const paid = Number(document.querySelector('[name="paid"]')?.value || 0);
    const total = Math.max(0, subtotal - discount + additional);
    if (document.getElementById('purchaseTotal')) document.getElementById('purchaseTotal').textContent = formatCurrency(total);
    if (document.getElementById('purchaseTotalPkr')) document.getElementById('purchaseTotalPkr').textContent = formatCurrency(transactionToPkr(total), 'PKR');
    if (document.getElementById('purchaseOutstanding')) document.getElementById('purchaseOutstanding').textContent = formatCurrency(Math.max(0, total - paid));
  };
  purchaseLines?.addEventListener('input', calculatePurchase);
  purchaseLines?.addEventListener('change', (event) => {
    if (event.target.matches('.product-select')) { const line = event.target.closest('.purchase-line'); const costPkr = event.target.selectedOptions[0]?.dataset.costPkr; if (costPkr && Number(line.querySelector('.line-cost').value) === 0) line.querySelector('.line-cost').value = pkrToTransaction(costPkr).toFixed(2); }
    calculatePurchase();
  });
  purchaseLines?.addEventListener('click', (event) => { const button = event.target.closest('.remove-purchase-line'); if (button && purchaseLines.children.length > 1) { button.closest('.purchase-line').remove(); calculatePurchase(); } });
  document.getElementById('addPurchaseLine')?.addEventListener('click', () => { const line = purchaseLines.querySelector('.purchase-line').cloneNode(true); line.querySelectorAll('input,textarea').forEach((input) => { input.value = input.classList.contains('line-qty') ? '1' : input.classList.contains('line-total') ? '0.00' : input.classList.contains('line-cost') ? '0.00' : ''; }); line.querySelector('.product-select').value = ''; line.querySelector('.identifier-wrap').classList.add('d-none'); purchaseLines.appendChild(line); calculatePurchase(); });
  document.querySelectorAll('.total-input').forEach((input) => input.addEventListener('input', calculatePurchase));
  calculatePurchase();

  // POS
  const posLines = document.getElementById('posLines');
  const posConfig = JSON.parse(document.getElementById('pos-config')?.textContent || '{}');
  const fmtMoney = (n) => formatCurrency(n);
  const calcPos = () => {
    if (!posLines) return;
    let subtotal = 0; let costPkr = 0;
    posLines.querySelectorAll('.pos-line').forEach((line) => {
      const qty = Number(line.querySelector('.pos-qty')?.value || 0);
      const price = Number(line.querySelector('.pos-price')?.value || 0);
      const disc = Number(line.querySelector('.pos-line-discount')?.value || 0);
      const total = Math.max(0, qty * price - disc);
      subtotal += total;
      const out = line.querySelector('.pos-line-total'); if (out) out.value = total.toFixed(2);
      const opt = line.querySelector('.pos-product')?.selectedOptions[0];
      costPkr += qty * Number(opt?.dataset.costPkr || 0);
      const serialized = opt?.dataset.serialized === 'true';
      line.querySelector('.pos-serial-wrap')?.classList.toggle('d-none', !serialized);
      const qtyInput = line.querySelector('.pos-qty'); if (serialized) { qtyInput.value = 1; qtyInput.readOnly = true; } else { qtyInput.readOnly = false; }
    });
    const invoiceDisc = Number(document.querySelector('[name="discount"]')?.value || 0);
    const taxable = Math.max(0, subtotal - invoiceDisc);
    const tax = posConfig.taxEnabled ? taxable * (Number(posConfig.taxRate||0)/100) : 0;
    const total = taxable + tax;
    const paid = Number(document.querySelector('[name="paid"]')?.value || 0);
    const set = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = fmtMoney(val); };
    set('posSubtotal', subtotal); set('posTax', tax); set('posTotal', total); set('posOutstanding', Math.max(0, total - paid));
    const totalPkr = transactionToPkr(total);
    const totalPkrEl = document.getElementById('posTotalPkr'); if (totalPkrEl) totalPkrEl.textContent = formatCurrency(totalPkr, 'PKR');
    const profitPkr = totalPkr - costPkr;
    const profitPkrEl = document.getElementById('posProfitPkr'); if (profitPkrEl) profitPkrEl.textContent = formatCurrency(profitPkr, 'PKR');
    const profitMyrEl = document.getElementById('posProfitMyr'); if (profitMyrEl) profitMyrEl.textContent = formatCurrency(exchangeRate() ? profitPkr / exchangeRate() : 0, 'MYR');
  };
  const loadUnits = async (line) => {
    const select = line.querySelector('.pos-product');
    const unitSelect = line.querySelector('.pos-serial');
    const productId = select?.value;
    const selected = unitSelect?.dataset.selected || '';
    if (!productId || select.selectedOptions[0]?.dataset.serialized !== 'true') { if (unitSelect) unitSelect.innerHTML = '<option value="">Select in-stock unit</option>'; return; }
    try {
      const res = await fetch(`/sales/units/${productId}`);
      const data = await res.json();
      unitSelect.innerHTML = '<option value="">Select in-stock unit</option>' + (data.items||[]).map(u => `<option value="${u.id}" ${String(u.id)===String(selected)?'selected':''}>${[u.imei1,u.imei2,u.serialNumber].filter(Boolean).join(' / ') || u.id}</option>`).join('');
    } catch (_) { /* ignore */ }
  };
  posLines?.querySelectorAll('.pos-line').forEach(loadUnits);
  posLines?.addEventListener('change', async (e) => {
    if (e.target.matches('.pos-product')) {
      const line = e.target.closest('.pos-line');
      const pricePkr = e.target.selectedOptions[0]?.dataset.pricePkr;
      if (pricePkr && Number(line.querySelector('.pos-price').value) === 0) line.querySelector('.pos-price').value = pkrToTransaction(pricePkr).toFixed(2);
      line.querySelector('.pos-serial').dataset.selected = '';
      await loadUnits(line);
    }
    calcPos();
  });
  posLines?.addEventListener('input', calcPos);
  posLines?.addEventListener('click', (e) => { const btn = e.target.closest('.remove-pos-line'); if (btn && posLines.children.length > 1) { btn.closest('.pos-line').remove(); calcPos(); } });
  document.getElementById('addPosLine')?.addEventListener('click', () => {
    const line = posLines.querySelector('.pos-line').cloneNode(true);
    line.querySelectorAll('input').forEach((i) => { if (i.classList.contains('pos-qty')) i.value = 1; else if (i.classList.contains('pos-line-discount')) i.value = '0.00'; else if (i.classList.contains('pos-price')) i.value = '0.00'; else if (i.classList.contains('pos-line-total')) i.value = '0.00'; else i.value = ''; });
    const prod = line.querySelector('.pos-product'); if (prod) prod.value = '';
    const ser = line.querySelector('.pos-serial'); if (ser) { ser.innerHTML = '<option value="">Select in-stock unit</option>'; ser.dataset.selected=''; }
    line.querySelector('.pos-serial-wrap')?.classList.add('d-none');
    const qty = line.querySelector('.pos-qty'); if (qty) qty.readOnly = false;
    posLines.appendChild(line); calcPos();
  });
  document.querySelectorAll('.pos-total-input').forEach((i) => i.addEventListener('input', calcPos));
  const walkIn = document.getElementById('posWalkIn');
  const custWrap = document.getElementById('posCustomerWrap');
  const syncWalkIn = () => { if (!custWrap) return; const isWalkIn = walkIn?.value === 'true'; custWrap.style.display = isWalkIn ? 'none' : ''; if (isWalkIn) { const c=document.getElementById('posCustomer'); if(c) c.value=''; } };
  walkIn?.addEventListener('change', syncWalkIn); syncWalkIn(); refreshCurrencyLabels(); calcPos();
  if (exchangeRateInput && !exchangeRate()) refreshExchangeRate(false);

  // Inventory workspace
  document.querySelectorAll('[data-copy]').forEach((button) => button.addEventListener('click', async () => {
    const value = button.dataset.copy;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      const icon = button.querySelector('i');
      if (icon) { icon.className = 'bi bi-check2 text-success'; window.setTimeout(() => { icon.className = 'bi bi-copy'; }, 1200); }
    } catch (_) { /* clipboard access can be unavailable */ }
  }));
  const adjustmentPage = document.querySelector('.adjustment-page');
  const adjustProduct = document.getElementById('adjustProduct');
  const adjustType = document.getElementById('adjustmentType');
  const adjustQuantity = document.getElementById('adjustQuantity');
  const updateAdjustmentPreview = () => {
    if (!adjustmentPage) return;
    const option = adjustProduct?.selectedOptions[0];
    const stock = Number(option?.dataset.stock || 0);
    const quantity = Math.max(0, Number(adjustQuantity?.value || 0));
    const type = adjustType?.value || 'opening';
    const direction = ['decrease', 'damaged'].includes(type) ? 'remove' : 'add';
    const selected = Boolean(adjustProduct?.value);
    adjustmentPage.dataset.serialized = String(option?.dataset.serialized === 'true');
    adjustmentPage.dataset.direction = direction;
    const current = document.getElementById('adjustCurrentStock');
    const directionLabel = document.getElementById('adjustDirection');
    const projected = document.getElementById('adjustProjectedStock');
    const hint = document.getElementById('adjustProductHint');
    if (current) current.textContent = selected ? String(stock) : '—';
    if (directionLabel) directionLabel.textContent = selected ? (direction === 'add' ? 'Increase' : 'Decrease') : 'Select a product';
    if (projected) projected.textContent = selected ? String(type === 'opening' ? quantity : Math.max(0, stock + (direction === 'add' ? quantity : -quantity))) : '—';
    if (hint) hint.textContent = selected ? `${option.dataset.serialized === 'true' ? 'Serialized' : 'Quantity-tracked'} product · ${stock} currently in stock.` : 'Choose the catalog product whose balance should change.';
  };
  adjustProduct?.addEventListener('change', updateAdjustmentPreview);
  adjustType?.addEventListener('change', updateAdjustmentPreview);
  adjustQuantity?.addEventListener('input', updateAdjustmentPreview);
  updateAdjustmentPreview();

  document.querySelectorAll('.return-line-toggle').forEach((cb) => cb.addEventListener('change', () => {
    cb.closest('tr').querySelectorAll('input,select,textarea').forEach((el) => { if (el !== cb) el.disabled = !cb.checked; });
  }));
  document.getElementById('paymentCustomerSelect')?.addEventListener('change', (e) => { window.location = '/payments/new?customer=' + e.target.value; });
})();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
