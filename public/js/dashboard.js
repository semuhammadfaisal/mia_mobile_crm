(function () {
  'use strict';
  const root = document.getElementById('dashboardRoot');
  if (!root || !window.Chart) return;
  const cfg = { range: { range: root.dataset.range, from: root.dataset.from, to: root.dataset.to }, canCost: root.dataset.canCost === 'true' };
  const qs = new URLSearchParams(cfg.range).toString();
  const palette = ['#2855d9','#16a34a','#f59e0b','#ef4444','#7c3aed','#0891b2','#475569','#f97316','#0f766e','#db2777'];
  const currencyTick = (value) => `PKR ${Number(value).toLocaleString('en-PK', { maximumFractionDigits: 0 })}`;

  Chart.defaults.font.family = 'Inter, system-ui, sans-serif';
  Chart.defaults.font.size = 10;
  Chart.defaults.color = '#667085';
  Chart.defaults.borderColor = '#eef0f3';

  async function get(type) {
    try { const response = await fetch(`/dashboard/charts/${type}?${qs}`, { headers: { Accept: 'application/json' } }); if (!response.ok) return []; const json = await response.json(); return json.data || []; }
    catch (_) { return []; }
  }

  function make(id, config) {
    const element = document.getElementById(id); if (!element) return null;
    const defaults = {
      responsive: true, maintainAspectRatio: false, animation: { duration: 350 }, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: true, position: 'top', align: 'end', labels: { usePointStyle: true, pointStyle: 'circle', boxWidth: 7, boxHeight: 7, padding: 16, color: '#667085' } }, tooltip: { padding: 10, cornerRadius: 8, backgroundColor: '#101828', titleColor: '#fff', bodyColor: '#eaecf0', displayColors: true } },
      scales: { x: { grid: { display: false }, border: { display: false }, ticks: { color: '#98a2b3', maxRotation: 0, autoSkip: true, maxTicksLimit: 8 } }, y: { grid: { color: '#f0f2f5' }, border: { display: false }, beginAtZero: true, ticks: { color: '#98a2b3', maxTicksLimit: 6 } } }
    };
    const options = Object.assign({}, defaults, config.options || {});
    options.plugins = Object.assign({}, defaults.plugins, config.options?.plugins || {});
    options.scales = config.options?.scales === undefined ? defaults.scales : Object.assign({}, defaults.scales, config.options.scales);
    return new Chart(element, { ...config, options });
  }

  get('sales').then(rows => make('chartSales', { type: 'line', data: { labels: rows.map(r=>r.date), datasets: [{ label:'Sales', data:rows.map(r=>r.sales/100), borderColor:palette[0], backgroundColor:'rgba(40,85,217,.10)', pointBackgroundColor:'#fff', pointBorderColor:palette[0], pointRadius:2.5, pointHoverRadius:5, borderWidth:2, fill:true, tension:.35 }, ...(cfg.canCost?[{ label:'Gross profit', data:rows.map(r=>r.grossProfit/100), borderColor:palette[1], pointRadius:0, borderWidth:2, tension:.35 }]:[])] }, options:{ scales:{ x:{grid:{display:false},border:{display:false}}, y:{grid:{color:'#f0f2f5'},border:{display:false},beginAtZero:true,ticks:{callback:currencyTick}} } } }));
  get('payment-methods').then(rows => make('chartPayMethods', { type:'doughnut', data:{ labels:rows.map(r=>r.method), datasets:[{ data:rows.map(r=>r.total/100), backgroundColor:palette, borderColor:'#fff', borderWidth:3, hoverOffset:5 }] }, options:{ cutout:'72%', plugins:{ legend:{ position:'bottom', align:'center', labels:{ usePointStyle:true, pointStyle:'circle', boxWidth:7, padding:14 } } }, scales:{} } }));
  get('sales-vs-collections').then(rows => make('chartSvc', { type:'line', data:{ labels:rows.map(r=>r.date), datasets:[{label:'Sales',data:rows.map(r=>r.sales/100),borderColor:palette[0],backgroundColor:'rgba(40,85,217,.06)',pointRadius:0,borderWidth:2,fill:true,tension:.35},{label:'Collections',data:rows.map(r=>r.collections/100),borderColor:palette[2],pointRadius:0,borderWidth:2,tension:.35}] }, options:{scales:{x:{grid:{display:false},border:{display:false}},y:{grid:{color:'#f0f2f5'},border:{display:false},beginAtZero:true,ticks:{callback:currencyTick}}}} }));
  get('sales-by-category').then(rows => make('chartCategory', { type:'bar', data:{labels:rows.map(r=>r.category),datasets:[{label:'Revenue',data:rows.map(r=>r.total/100),backgroundColor:'rgba(40,85,217,.82)',borderRadius:5,borderSkipped:false,barThickness:14}]}, options:{indexAxis:'y',plugins:{legend:{display:false}},scales:{x:{grid:{color:'#f0f2f5'},border:{display:false},ticks:{callback:currencyTick}},y:{grid:{display:false},border:{display:false}}}} }));
  get('top-products').then(rows => make('chartTop', { type:'bar', data:{labels:rows.map(r=>r.name),datasets:[{label:'Revenue',data:rows.map(r=>r.revenue/100),backgroundColor:'rgba(124,58,237,.78)',borderRadius:5,borderSkipped:false,barThickness:14}]}, options:{indexAxis:'y',plugins:{legend:{display:false}},scales:{x:{grid:{color:'#f0f2f5'},border:{display:false},ticks:{callback:currencyTick}},y:{grid:{display:false},border:{display:false}}}} }));
  get('receivables-aging').then(data => { const labels=['Current','1–30','31–60','61–90','90+','No due date']; const values=[data.current,data.d1_30,data.d31_60,data.d61_90,data.over90,data.noDueDate].map(v=>Number(v||0)/100); make('chartAging',{type:'bar',data:{labels,datasets:[{label:'Outstanding',data:values,backgroundColor:['#22c55e','#84cc16','#f59e0b','#f97316','#ef4444','#94a3b8'],borderRadius:5,borderSkipped:false}]},options:{plugins:{legend:{display:false}},scales:{x:{grid:{display:false},border:{display:false}},y:{grid:{color:'#f0f2f5'},border:{display:false},beginAtZero:true,ticks:{callback:currencyTick}}}}}); });
  if (cfg.canCost) get('gross-profit').then(rows => make('chartGross',{type:'line',data:{labels:rows.map(r=>r.date),datasets:[{label:'Gross profit',data:rows.map(r=>r.grossProfit/100),borderColor:palette[1],backgroundColor:'rgba(22,163,74,.09)',fill:true,pointRadius:0,borderWidth:2,tension:.35}]},options:{plugins:{legend:{display:false}},scales:{x:{grid:{display:false},border:{display:false}},y:{grid:{color:'#f0f2f5'},border:{display:false},beginAtZero:true,ticks:{callback:currencyTick}}}}}));
  get('expenses').then(rows => make('chartExpenses',{type:'bar',data:{labels:rows.map(r=>r.date),datasets:[{label:'Expenses',data:rows.map(r=>r.expenses/100),backgroundColor:'rgba(239,68,68,.78)',borderRadius:5,borderSkipped:false}]},options:{plugins:{legend:{display:false}},scales:{x:{grid:{display:false},border:{display:false}},y:{grid:{color:'#f0f2f5'},border:{display:false},beginAtZero:true,ticks:{callback:currencyTick}}}}}));
  get('stock-distribution').then(rows => make('chartStock',{type:'bar',data:{labels:rows.map(r=>r.category),datasets:[{label:cfg.canCost?'Valuation':'Quantity',data:rows.map(r=>cfg.canCost?(r.value||0)/100:(r.qty||0)),backgroundColor:'rgba(8,145,178,.78)',borderRadius:5,borderSkipped:false}]},options:{plugins:{legend:{display:false}},scales:{x:{grid:{display:false},border:{display:false}},y:{grid:{color:'#f0f2f5'},border:{display:false},beginAtZero:true,ticks:{callback:value=>cfg.canCost?currencyTick(value):value}}}}}));

  const range = document.getElementById('dashboardRange');
  const syncDates = () => document.querySelectorAll('.dashboard-custom-date').forEach(el => el.classList.toggle('dashboard-date-muted', range?.value !== 'custom'));
  range?.addEventListener('change', syncDates); syncDates();
})();
