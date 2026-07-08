// ---------- Storage ----------
const STORAGE_KEY = 'getkflow-data-v1';

const DEFAULT_DATA = {
  config: {
    incomeType: 'daily', // 'daily' | 'weekly' | 'monthly'
    dailyRates: [40, 90, 90, 90, 90, 90, 90], // Dom, Seg, Ter, Qua, Qui, Sex, Sáb
    weeklyAmount: 580,
    monthlyAmount: 2400,
    userName: '',
    cdiAnnual: 14.75,
  },
  transactions: [],
  subscriptions: [],
  installments: [],
  investments: [],
};

function migrateConfig(config) {
  if (!config) return { ...DEFAULT_DATA.config };
  if (config.incomeType) return { ...DEFAULT_DATA.config, ...config };
  if ('morningRate' in config || 'nightRate' in config) {
    const m = Number(config.morningRate) || 0, n = Number(config.nightRate) || 0;
    const weekday = m + n;
    return {
      ...DEFAULT_DATA.config,
      incomeType: 'daily',
      dailyRates: [n, weekday, weekday, weekday, weekday, weekday, weekday],
      weeklyAmount: n + 6 * weekday,
      monthlyAmount: Math.round((n + 6 * weekday) * (30 / 7)),
    };
  }
  return { ...DEFAULT_DATA.config, ...config };
}

function parseNumber(v) {
  if (typeof v === 'number') return isNaN(v) ? 0 : v;
  if (v === null || v === undefined || v === '') return 0;
  const cleaned = String(v).trim().replace(/\s/g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return isNaN(n) ? 0 : n;
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_DATA, ...parsed, config: migrateConfig(parsed.config) };
    }
  } catch (e) { /* ignore corrupt data */ }
  return JSON.parse(JSON.stringify(DEFAULT_DATA));
}

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.data));
    state.saveError = false;
  } catch (e) {
    state.saveError = true;
  }
}

// ---------- Global state ----------
const now = new Date();
const state = {
  data: loadData(),
  activeTab: 'dashboard',
  selYear: now.getFullYear(),
  selMonth: now.getMonth(),
  modal: null,
  modalType: 'gasto', // for transaction modal
  saveError: false,
};

// ---------- Helpers ----------
const MONTH_NAMES = ['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];

function formatCurrency(v) {
  const n = Number(v) || 0;
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
function formatDate(dateStr) {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}
function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function daysInMonth(year, month) { return new Date(year, month + 1, 0).getDate(); }
function calculateMonthlySalary(year, month, config) {
  if (config.incomeType === 'monthly') return Number(config.monthlyAmount) || 0;
  if (config.incomeType === 'weekly') return (Number(config.weeklyAmount) || 0) * (daysInMonth(year, month) / 7);
  const rates = config.dailyRates || DEFAULT_DATA.config.dailyRates;
  const days = daysInMonth(year, month);
  let total = 0;
  for (let d = 1; d <= days; d++) {
    const dow = new Date(year, month, d).getDay();
    total += Number(rates[dow]) || 0;
  }
  return total;
}
function effectiveAnnualRate(inv, cdiAnnual) {
  if (inv.rateMode === 'cdi') return (Number(inv.rateValue) / 100) * Number(cdiAnnual);
  if (inv.rateMode === 'fixed') return Number(inv.rateValue);
  return null;
}
function projectValue(principal, annualRatePct, days) {
  if (!annualRatePct || annualRatePct <= 0 || days <= 0) return principal;
  const dailyRate = Math.pow(1 + annualRatePct / 100, 1 / 365) - 1;
  return principal * Math.pow(1 + dailyRate, days);
}
function monthsBetween(y1, m1, y2, m2) { return (y2 - y1) * 12 + (m2 - m1); }
function esc(s) {
  if (s === undefined || s === null) return '';
  return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

const TYPE_META = {
  gasto:        { label: 'Gasto',          color: '#f87171', bg: '#3f0d0d', border: '#7f1d1d', sign: '-', icon: 'arrowDown' },
  investimento: { label: 'Investimento',   color: '#60a5fa', bg: '#0b1f4d', border: '#1e3a8a', sign: '-', icon: 'trendUp' },
  entrada:      { label: 'Entrada extra',  color: '#34d399', bg: '#06281c', border: '#065f46', sign: '+', icon: 'arrowUp' },
  perda:        { label: 'Perda',          color: '#fb923c', bg: '#3a1a05', border: '#7c2d12', sign: '-', icon: 'trendDown' },
};
const INVESTMENT_TYPES = ['Renda Fixa', 'Ações', 'Fundos Imobiliários', 'Criptomoeda', 'Tesouro Direto', 'Outro'];

// ---------- Icons (inline SVG, lucide-style strokes) ----------
function icon(name, size = 18) {
  const s = `width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;
  const paths = {
    grid: `<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>`,
    exchange: `<path d="M7 3v14"/><path d="M3 13l4 4 4-4"/><path d="M17 21V7"/><path d="M21 11l-4-4-4 4"/>`,
    repeat: `<path d="M17 2l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>`,
    card: `<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/>`,
    trendUp: `<path d="M3 17l6-6 4 4 8-8"/><path d="M14 6h7v7"/>`,
    trendDown: `<path d="M3 7l6 6 4-4 8 8"/><path d="M14 18h7v-7"/>`,
    plus: `<path d="M12 5v14"/><path d="M5 12h14"/>`,
    trash: `<path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13"/><path d="M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3"/>`,
    x: `<path d="M18 6L6 18"/><path d="M6 6l12 12"/>`,
    chevronLeft: `<path d="M15 18l-6-6 6-6"/>`,
    chevronRight: `<path d="M9 18l6-6-6-6"/>`,
    settings: `<path d="M4 6h10"/><path d="M4 12h16"/><path d="M4 18h10"/><circle cx="17" cy="6" r="2.2"/><circle cx="8" cy="18" r="2.2"/>`,
    arrowUp: `<circle cx="12" cy="12" r="9"/><path d="M12 16V8"/><path d="M8.5 11.5L12 8l3.5 3.5"/>`,
    arrowDown: `<circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M15.5 12.5L12 16l-3.5-3.5"/>`,
    wallet: `<path d="M3 7a2 2 0 0 1 2-2h13a1 1 0 0 1 1 1v3"/><path d="M3 7v10a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-4"/><circle cx="17" cy="13" r="1.6" fill="currentColor" stroke="none"/>`,
    check: `<path d="M20 6L9 17l-5-5"/>`,
    alert: `<circle cx="12" cy="12" r="9"/><path d="M12 8v5"/><circle cx="12" cy="16" r="0.8" fill="currentColor" stroke="none"/>`,
  };
  return `<svg ${s}>${paths[name] || ''}</svg>`;
}

// ---------- Derived data ----------
function getMonthTransactions() {
  return state.data.transactions
    .filter(t => { const [y, m] = t.date.split('-').map(Number); return y === state.selYear && m - 1 === state.selMonth; })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}
function getSums(txs) {
  const s = { gasto: 0, investimento: 0, entrada: 0, perda: 0 };
  txs.forEach(t => { s[t.type] = (s[t.type] || 0) + Number(t.amount); });
  return s;
}
function getActiveSubsTotal() {
  return state.data.subscriptions.filter(s => s.active).reduce((a, s) => a + Number(s.amount), 0);
}
function getMonthInstallmentsTotal() {
  return state.data.installments.reduce((acc, inst) => {
    const [sy, sm] = inst.startDate.split('-').map(Number);
    const diff = monthsBetween(sy, sm - 1, state.selYear, state.selMonth);
    return (diff >= 0 && diff < inst.totalInstallments) ? acc + inst.installmentAmount : acc;
  }, 0);
}
function getInvestmentTotals() {
  const invested = state.data.investments.reduce((a, i) => a + Number(i.investedAmount), 0);
  const current = state.data.investments.reduce((a, i) => a + Number(i.currentAmount), 0);
  return { invested, current, diff: current - invested, pct: invested > 0 ? ((current - invested) / invested) * 100 : 0 };
}

// ---------- Render root ----------
const TABS = [
  { id: 'dashboard', label: 'Início', icon: 'grid' },
  { id: 'transactions', label: 'Movimentações', icon: 'exchange' },
  { id: 'subscriptions', label: 'Assinaturas', icon: 'repeat' },
  { id: 'creditcard', label: 'Cartão', icon: 'card' },
  { id: 'investments', label: 'Investimentos', icon: 'trendUp' },
];

function render() {
  const app = document.getElementById('app');
  const showMonthNav = !['subscriptions', 'creditcard', 'investments'].includes(state.activeTab);

  app.innerHTML = `
    <div class="header">
      <div class="container header-top">
        <div class="brand">
          <div class="brand-icon">${icon('wallet', 17)}</div>
          <div>
            <div class="brand-title">GetkFlow</div>
            <div class="brand-sub">${state.data.config.userName ? `Controle financeiro de ${esc(state.data.config.userName)}` : 'Controle financeiro pessoal'}</div>
          </div>
        </div>
        <button class="icon-btn" data-action="open-settings">${icon('settings', 20)}</button>
      </div>
      <div class="container desktop-tabs">
        ${TABS.map(t => `<button class="${state.activeTab === t.id ? 'active' : ''}" data-action="set-tab" data-tab="${t.id}">${icon(t.icon, 15)} ${t.label}</button>`).join('')}
      </div>
    </div>

    ${state.saveError ? `<div class="container"><div class="save-error">${icon('alert', 16)} Não foi possível salvar agora. Verifique o espaço de armazenamento do navegador.</div></div>` : ''}

    <div class="container">
      ${showMonthNav ? `
        <div class="month-nav">
          <button data-action="change-month" data-delta="-1">${icon('chevronLeft', 17)}</button>
          <div class="month-label">${MONTH_NAMES[state.selMonth]} ${state.selYear}</div>
          <button data-action="change-month" data-delta="1">${icon('chevronRight', 17)}</button>
        </div>
      ` : ''}
      <div id="tab-content">${renderTabContent()}</div>
    </div>

    <div class="bottom-nav">
      ${TABS.map(t => `<button class="${state.activeTab === t.id ? 'active' : ''}" data-action="set-tab" data-tab="${t.id}">${icon(t.icon, 19)}${t.label}</button>`).join('')}
    </div>

    <div id="modal-root"></div>
  `;
  renderModal();
}

function renderTabContent() {
  switch (state.activeTab) {
    case 'dashboard': return renderDashboard();
    case 'transactions': return renderTransactions();
    case 'subscriptions': return renderSubscriptions();
    case 'creditcard': return renderCreditCard();
    case 'investments': return renderInvestments();
    default: return '';
  }
}

// ---------- Dashboard ----------
function renderDashboard() {
  const txs = getMonthTransactions();
  const sums = getSums(txs);
  const salary = calculateMonthlySalary(state.selYear, state.selMonth, state.data.config);
  const subsTotal = getActiveSubsTotal();
  const instTotal = getMonthInstallmentsTotal();
  const remaining = salary + sums.entrada - sums.gasto - sums.investimento - sums.perda - subsTotal - instTotal;
  const committed = sums.gasto + sums.investimento + sums.perda + subsTotal + instTotal;
  const spentPct = salary > 0 ? Math.min(100, (committed / salary) * 100) : 0;
  const isNeg = remaining < 0;
  const barColor = spentPct > 90 ? '#ef4444' : spentPct > 60 ? '#fb923c' : '#3b82f6';

  return `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span class="card-label">Saldo restante do mês</span>
        <span style="font-size:11px;color:var(--text-faint)">Previsto: ${formatCurrency(salary)}</span>
      </div>
      <div class="hero-value" style="color:${isNeg ? '#f87171' : '#34d399'}">${formatCurrency(remaining)}</div>
      <div class="gauge-track"><div class="gauge-fill" style="width:${spentPct}%;background:${barColor}"></div></div>
      <div class="card-sub">${spentPct.toFixed(0)}% do salário do mês já comprometido</div>
    </div>

    <div class="stat-grid four">
      <div class="card" style="margin-bottom:0"><div class="card-label">Gastos</div><div class="card-value" style="color:#f87171">${formatCurrency(sums.gasto)}</div></div>
      <div class="card" style="margin-bottom:0"><div class="card-label">Investido</div><div class="card-value" style="color:#60a5fa">${formatCurrency(sums.investimento)}</div></div>
      <div class="card" style="margin-bottom:0"><div class="card-label">Entradas extra</div><div class="card-value" style="color:#34d399">${formatCurrency(sums.entrada)}</div></div>
      <div class="card" style="margin-bottom:0"><div class="card-label">Perdas</div><div class="card-value" style="color:#fb923c">${formatCurrency(sums.perda)}</div></div>
    </div>

    <div class="card">
      <div style="font-size:14px;font-weight:600;margin-bottom:10px;">Como chegamos nesse valor</div>
      <div class="breakdown-row positive"><span>Salário previsto do mês</span><span>${formatCurrency(salary)}</span></div>
      <div class="breakdown-row positive"><span>Entradas extra</span><span>${formatCurrency(sums.entrada)}</span></div>
      <div class="breakdown-row"><span>Gastos</span><span>- ${formatCurrency(sums.gasto)}</span></div>
      <div class="breakdown-row"><span>Investimentos</span><span>- ${formatCurrency(sums.investimento)}</span></div>
      <div class="breakdown-row"><span>Perdas</span><span>- ${formatCurrency(sums.perda)}</span></div>
      <div class="breakdown-row"><span>Assinaturas ativas</span><span>- ${formatCurrency(subsTotal)}</span></div>
      <div class="breakdown-row"><span>Parcelas de cartão do mês</span><span>- ${formatCurrency(instTotal)}</span></div>
      <div class="breakdown-total"><span>Saldo restante</span><span style="color:${isNeg ? '#f87171' : '#34d399'}">${formatCurrency(remaining)}</span></div>
    </div>

    <div class="section-head">
      <span class="section-title">Últimas movimentações</span>
      <button class="btn-primary" data-action="open-tx-modal">${icon('plus', 14)} Nova</button>
    </div>
    ${txs.length === 0 ? `<div class="empty">Nenhuma movimentação neste mês ainda.</div>` : txs.slice(0, 5).map(txRow).join('')}
  `;
}

function txRow(t) {
  const m = TYPE_META[t.type];
  return `
    <div class="tx-row">
      <div class="tx-left">
        <div class="tx-icon" style="background:${m.bg};border:1px solid ${m.border};color:${m.color}">${icon(m.icon, 15)}</div>
        <div class="tx-text">
          <div class="tx-desc">${esc(t.description) || m.label}</div>
          <div class="tx-meta">${t.category ? esc(t.category) + ' • ' : ''}${formatDate(t.date)}</div>
        </div>
      </div>
      <div class="tx-right">
        <span class="tx-amount" style="color:${m.color}">${m.sign} ${formatCurrency(t.amount)}</span>
        <button class="del-btn" data-action="delete-tx" data-id="${t.id}">${icon('trash', 14)}</button>
      </div>
    </div>
  `;
}

// ---------- Transactions ----------
function renderTransactions() {
  const txs = getMonthTransactions();
  return `
    <div class="section-head">
      <span class="section-title">Movimentações do mês</span>
      <button class="btn-primary" data-action="open-tx-modal">${icon('plus', 14)} Adicionar</button>
    </div>
    ${txs.length === 0 ? `<div class="empty">Nenhuma movimentação neste mês. Toque em Adicionar para registrar um gasto, investimento, entrada ou perda.</div>` : txs.map(txRow).join('')}
  `;
}

// ---------- Subscriptions ----------
function renderSubscriptions() {
  const subs = state.data.subscriptions;
  const total = getActiveSubsTotal();
  return `
    <div class="card">
      <div class="card-label">Total mensal (assinaturas ativas)</div>
      <div class="card-value" style="color:#60a5fa;font-size:24px">${formatCurrency(total)}</div>
    </div>
    <div class="section-head">
      <span class="section-title">Suas assinaturas</span>
      <button class="btn-primary" data-action="open-sub-modal">${icon('plus', 14)} Adicionar</button>
    </div>
    ${subs.length === 0 ? `<div class="empty">Nenhuma assinatura cadastrada. Adicione Netflix, Spotify, academia, etc.</div>` : subs.map(s => `
      <div class="list-row">
        <div class="tx-text">
          <div class="tx-desc">${esc(s.name)}</div>
          <div class="tx-meta">Cobrança dia ${s.day}</div>
        </div>
        <div class="tx-right">
          <span class="tx-amount" style="color:${s.active ? '#60a5fa' : '#4b5563'};${s.active ? '' : 'text-decoration:line-through'}">${formatCurrency(s.amount)}</span>
          <button class="badge" data-action="toggle-sub" data-id="${s.id}" style="${s.active ? 'color:#34d399;background:#06281c;border-color:#065f46' : 'color:#6b7280;background:#1f2937;border-color:#374151'}">${s.active ? 'Ativa' : 'Inativa'}</button>
          <button class="del-btn" data-action="delete-sub" data-id="${s.id}">${icon('trash', 14)}</button>
        </div>
      </div>
    `).join('')}
  `;
}

// ---------- Credit card ----------
function renderCreditCard() {
  const today = new Date();
  const enriched = state.data.installments.map(inst => {
    const [sy, sm] = inst.startDate.split('-').map(Number);
    const elapsed = Math.max(0, monthsBetween(sy, sm - 1, today.getFullYear(), today.getMonth()));
    const paid = Math.min(inst.totalInstallments, elapsed);
    const remaining = Math.max(0, inst.totalInstallments - paid);
    return { ...inst, paid, remaining, remainingValue: remaining * inst.installmentAmount, done: remaining === 0 };
  });
  const pendingTotal = enriched.reduce((a, i) => a + i.remainingValue, 0);

  return `
    <div class="card">
      <div class="card-label">Total pendente no cartão</div>
      <div class="card-value" style="color:#f87171;font-size:24px">${formatCurrency(pendingTotal)}</div>
    </div>
    <div class="section-head">
      <span class="section-title">Compras parceladas</span>
      <button class="btn-primary" data-action="open-inst-modal">${icon('plus', 14)} Adicionar</button>
    </div>
    ${enriched.length === 0 ? `<div class="empty">Nenhuma parcela cadastrada.</div>` : enriched.map(i => `
      <div class="card" style="margin-bottom:8px;padding:14px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div class="tx-text">
            <div class="tx-desc">${esc(i.name)}</div>
            <div class="tx-meta">${i.done ? 'Quitada' : `Parcela ${i.paid + 1}/${i.totalInstallments} • ${formatCurrency(i.installmentAmount)}/mês`}</div>
          </div>
          <div class="tx-right">
            <span class="tx-amount" style="color:#f87171">${formatCurrency(i.remainingValue)}</span>
            <button class="del-btn" data-action="delete-inst" data-id="${i.id}">${icon('trash', 14)}</button>
          </div>
        </div>
        <div class="progress-thin"><div style="width:${(i.paid / i.totalInstallments) * 100}%"></div></div>
      </div>
    `).join('')}
  `;
}

// ---------- Investments ----------
function renderInvestments() {
  const invs = state.data.investments;
  const t = getInvestmentTotals();
  const cdiAnnual = state.data.config.cdiAnnual || 14.75;
  const PERIODS = [
    { label: '10 dias', days: 10 },
    { label: '20 dias', days: 20 },
    { label: '30 dias', days: 30 },
    { label: '6 meses', days: 182 },
    { label: '1 ano', days: 365 },
  ];
  return `
    <div class="stat-grid three">
      <div class="card" style="margin-bottom:0"><div class="card-label">Investido</div><div class="card-value">${formatCurrency(t.invested)}</div></div>
      <div class="card" style="margin-bottom:0"><div class="card-label">Valor atual</div><div class="card-value" style="color:#60a5fa">${formatCurrency(t.current)}</div></div>
      <div class="card" style="margin-bottom:0">
        <div class="card-label">Rentabilidade</div>
        <div class="card-value" style="color:${t.diff >= 0 ? '#34d399' : '#f87171'}">${t.diff >= 0 ? '+' : ''}${formatCurrency(t.diff)}</div>
        <div class="card-sub">${t.pct >= 0 ? '+' : ''}${t.pct.toFixed(1)}%</div>
      </div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11px;color:var(--text-faint)">Taxa CDI usada nos cálculos</span>
        <span style="font-size:14px;font-weight:600;color:#60a5fa">${Number(cdiAnnual).toFixed(2)}% a.a.</span>
      </div>
      <div style="font-size:11px;color:#4b5563;margin-top:4px;">Ajuste em Configurações se o CDI mudar.</div>
    </div>
    <div class="section-head">
      <span class="section-title">Sua carteira</span>
      <button class="btn-primary" data-action="open-inv-modal">${icon('plus', 14)} Adicionar</button>
    </div>
    ${invs.length === 0 ? `<div class="empty">Nenhum investimento cadastrado ainda.</div>` : invs.map(inv => {
      const diff = inv.currentAmount - inv.investedAmount;
      const pct = inv.investedAmount > 0 ? (diff / inv.investedAmount) * 100 : 0;
      const annualRate = effectiveAnnualRate(inv, cdiAnnual);
      return `
        <div class="card" style="margin-bottom:8px;padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;">
            <div class="tx-text">
              <div class="tx-desc">${esc(inv.name)}</div>
              <div class="tx-meta">${esc(inv.type)} • desde ${formatDate(inv.date)}</div>
            </div>
            <button class="del-btn" data-action="delete-inv" data-id="${inv.id}">${icon('trash', 14)}</button>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:10px;font-size:12px;">
            <span style="color:var(--text-faint)">Investido: ${formatCurrency(inv.investedAmount)}</span>
            <span style="color:${diff >= 0 ? '#34d399' : '#f87171'};font-weight:600;">${diff >= 0 ? '+' : ''}${formatCurrency(diff)} (${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%)</span>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
            <span style="font-size:12px;color:var(--text-faint)">Valor atual:</span>
            <span class="tx-amount" style="color:#60a5fa;cursor:pointer;" data-action="edit-inv-value" data-id="${inv.id}">${formatCurrency(inv.currentAmount)} ✎</span>
          </div>
          ${annualRate !== null ? `
            <div style="margin-top:10px;padding-top:10px;border-top:1px solid var(--card-border);">
              <div style="display:flex;justify-content:space-between;margin-bottom:8px;">
                <span style="font-size:11px;color:var(--text-faint)">
                  Rendendo ${inv.rateMode === 'cdi' ? `${Number(inv.rateValue)}% do CDI` : `${Number(inv.rateValue)}% a.a. fixo`} ≈ <span style="color:#d1d5db;font-weight:600;">${annualRate.toFixed(2)}% a.a.</span>
                </span>
                <span style="font-size:11px;color:#4b5563;">${inv.liquidity === 'diaria' ? 'Liquidez diária' : inv.liquidity === 'vencimento' ? 'No vencimento' : ''}</span>
              </div>
              <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;">
                ${PERIODS.map(p => `
                  <div style="background:var(--input);border-radius:8px;padding:6px 3px;text-align:center;">
                    <div style="font-size:9px;color:var(--text-faint);margin-bottom:2px;">${p.label}</div>
                    <div style="font-size:10px;font-weight:600;color:#34d399;line-height:1.2;">${formatCurrency(projectValue(inv.currentAmount, annualRate, p.days))}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}
        </div>
      `;
    }).join('')}
  `;
}

// ---------- Modals ----------
function modalShell(title, bodyHtml) {
  return `
    <div class="modal-overlay" data-action="close-modal-overlay">
      <div class="modal-box">
        <div class="modal-head">
          <h3>${title}</h3>
          <button class="icon-btn" data-action="close-modal">${icon('x', 18)}</button>
        </div>
        <div class="modal-body">${bodyHtml}</div>
      </div>
    </div>
  `;
}

function mountModal(html) {
  const root = document.getElementById('modal-root');
  root.innerHTML = html;
  const box = root.querySelector('.modal-box');
  if (box) box.addEventListener('click', e => e.stopPropagation());
  return root;
}

function renderModal() {
  const root = document.getElementById('modal-root');
  if (!state.modal) { root.innerHTML = ''; return; }

  let body = '';
  if (state.modal === 'transaction') {
    body = `
      <form id="tx-form">
        <div class="field"><label>Tipo</label>
          <div class="type-grid">
            ${Object.entries(TYPE_META).map(([key, m]) => `
              <button type="button" class="type-btn ${state.modalType === key ? 'selected' : ''}" data-action="set-modal-type" data-type="${key}"
                style="${state.modalType === key ? `background:${m.bg};border-color:${m.border};color:${m.color}` : ''}">${m.label}</button>
            `).join('')}
          </div>
        </div>
        <div class="field"><label>Descrição</label><input id="tx-desc" placeholder="Ex: Mercado, iFood, Corretora..."></div>
        <div class="field"><label>Categoria (opcional)</label><input id="tx-cat" placeholder="Ex: Alimentação, Transporte..."></div>
        <div class="field"><label>Valor (R$)</label><input id="tx-amount" type="text" inputmode="decimal" placeholder="0,00"></div>
        <div class="field"><label>Data</label><input id="tx-date" type="date" value="${todayISO()}"></div>
        <div id="tx-error" class="form-error" style="display:none"></div>
        <button type="submit" class="btn-primary full">Salvar movimentação</button>
      </form>
    `;
    mountModal(modalShell('Nova movimentação', body));
    document.getElementById('tx-form').addEventListener('submit', e => {
      e.preventDefault();
      const amount = parseNumber(document.getElementById('tx-amount').value);
      const errEl = document.getElementById('tx-error');
      if (amount <= 0) { errEl.textContent = 'Informe um valor válido, maior que zero.'; errEl.style.display = 'block'; return; }
      state.data.transactions.push({
        id: Date.now().toString(), type: state.modalType,
        description: document.getElementById('tx-desc').value,
        category: document.getElementById('tx-cat').value,
        amount, date: document.getElementById('tx-date').value || todayISO(),
      });
      saveData(); state.modal = null; render();
    });
    return;
  }

  if (state.modal === 'subscription') {
    body = `
      <form id="sub-form">
        <div class="field"><label>Nome</label><input id="sub-name" placeholder="Ex: Netflix"></div>
        <div class="field"><label>Valor mensal (R$)</label><input id="sub-amount" type="text" inputmode="decimal" placeholder="0,00"></div>
        <div class="field"><label>Dia da cobrança</label><input id="sub-day" type="text" inputmode="numeric" value="1"></div>
        <div id="sub-error" class="form-error" style="display:none"></div>
        <button type="submit" class="btn-primary full">Salvar assinatura</button>
      </form>
    `;
    mountModal(modalShell('Nova assinatura', body));
    document.getElementById('sub-form').addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('sub-name').value.trim();
      const amount = parseNumber(document.getElementById('sub-amount').value);
      const errEl = document.getElementById('sub-error');
      if (!name) { errEl.textContent = 'Informe o nome da assinatura.'; errEl.style.display = 'block'; return; }
      if (amount <= 0) { errEl.textContent = 'Informe um valor válido, maior que zero.'; errEl.style.display = 'block'; return; }
      const day = Math.min(31, Math.max(1, Number(document.getElementById('sub-day').value) || 1));
      state.data.subscriptions.push({ id: Date.now().toString(), name, amount, day, active: true });
      saveData(); state.modal = null; render();
    });
    return;
  }

  if (state.modal === 'installment') {
    body = `
      <form id="inst-form">
        <div class="field"><label>Nome da compra</label><input id="inst-name" placeholder="Ex: Celular novo"></div>
        <div class="field"><label>Valor total (R$)</label><input id="inst-total" type="text" inputmode="decimal" placeholder="0,00"></div>
        <div class="field"><label>Número de parcelas</label><input id="inst-n" type="text" inputmode="numeric" value="1"></div>
        <div class="field"><label>Data da 1ª parcela</label><input id="inst-date" type="date" value="${todayISO()}"></div>
        <div id="inst-error" class="form-error" style="display:none"></div>
        <button type="submit" class="btn-primary full">Salvar compra</button>
      </form>
    `;
    mountModal(modalShell('Nova compra parcelada', body));
    document.getElementById('inst-form').addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('inst-name').value.trim();
      const total = parseNumber(document.getElementById('inst-total').value);
      const n = Math.max(1, Number(document.getElementById('inst-n').value) || 1);
      const errEl = document.getElementById('inst-error');
      if (!name) { errEl.textContent = 'Informe o nome da compra.'; errEl.style.display = 'block'; return; }
      if (total <= 0) { errEl.textContent = 'Informe um valor total válido, maior que zero.'; errEl.style.display = 'block'; return; }
      state.data.installments.push({ id: Date.now().toString(), name, totalAmount: total, totalInstallments: n, installmentAmount: total / n, startDate: document.getElementById('inst-date').value || todayISO() });
      saveData(); state.modal = null; render();
    });
    return;
  }

  if (state.modal === 'investment') {
    body = `
      <form id="inv-form">
        <div class="field"><label>Nome</label><input id="inv-name" placeholder="Ex: Caixinha Inter, Tesouro Selic..."></div>
        <div class="field"><label>Tipo</label>
          <select id="inv-type">${INVESTMENT_TYPES.map(t => `<option value="${t}">${t}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Valor investido / saldo atual (R$)</label><input id="inv-invested" type="text" inputmode="decimal" placeholder="0,00"></div>
        <div class="field"><label>Valor atual, se diferente (R$, opcional)</label><input id="inv-current" type="text" inputmode="decimal" placeholder="Deixe em branco se igual ao investido"></div>
        <div class="field"><label>Data</label><input id="inv-date" type="date" value="${todayISO()}"></div>
        <div class="field"><label>Como esse investimento rende?</label>
          <div class="type-grid" style="grid-template-columns:repeat(3,1fr)">
            <button type="button" class="type-btn rate-mode-btn selected" data-mode="cdi" style="background:#0b1f4d;border-color:#1e3a8a;color:#60a5fa">% do CDI</button>
            <button type="button" class="type-btn rate-mode-btn" data-mode="fixed">Taxa fixa a.a.</button>
            <button type="button" class="type-btn rate-mode-btn" data-mode="none">Não rende</button>
          </div>
        </div>
        <div class="field" id="inv-rate-field"><label id="inv-rate-label">Percentual do CDI (%)</label><input id="inv-rate" type="text" inputmode="decimal" value="100"></div>
        <div class="field" id="inv-liquidity-field"><label>Liquidez</label>
          <select id="inv-liquidity">
            <option value="diaria">Diária (resgate a qualquer momento)</option>
            <option value="vencimento">No vencimento</option>
            <option value="outra">Outra</option>
          </select>
        </div>
        <div id="inv-error" class="form-error" style="display:none"></div>
        <button type="submit" class="btn-primary full">Salvar investimento</button>
      </form>
    `;
    mountModal(modalShell('Novo investimento', body));
    let currentRateMode = 'cdi';
    document.querySelectorAll('.rate-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        currentRateMode = btn.dataset.mode;
        document.querySelectorAll('.rate-mode-btn').forEach(b => { b.classList.remove('selected'); b.style.background = ''; b.style.borderColor = ''; b.style.color = ''; });
        btn.classList.add('selected'); btn.style.background = '#0b1f4d'; btn.style.borderColor = '#1e3a8a'; btn.style.color = '#60a5fa';
        const rateField = document.getElementById('inv-rate-field');
        const liqField = document.getElementById('inv-liquidity-field');
        const rateLabel = document.getElementById('inv-rate-label');
        if (currentRateMode === 'none') { rateField.style.display = 'none'; liqField.style.display = 'none'; }
        else {
          rateField.style.display = ''; liqField.style.display = '';
          rateLabel.textContent = currentRateMode === 'cdi' ? 'Percentual do CDI (%)' : 'Taxa fixa ao ano (%)';
        }
      });
    });
    document.getElementById('inv-form').addEventListener('submit', e => {
      e.preventDefault();
      const name = document.getElementById('inv-name').value.trim();
      const invested = parseNumber(document.getElementById('inv-invested').value);
      const errEl = document.getElementById('inv-error');
      if (!name) { errEl.textContent = 'Informe o nome do investimento.'; errEl.style.display = 'block'; return; }
      if (invested <= 0) { errEl.textContent = 'Informe um valor investido válido, maior que zero.'; errEl.style.display = 'block'; return; }
      const currentRaw = document.getElementById('inv-current').value;
      state.data.investments.push({
        id: Date.now().toString(), name, type: document.getElementById('inv-type').value,
        investedAmount: invested, currentAmount: currentRaw ? parseNumber(currentRaw) : invested,
        date: document.getElementById('inv-date').value || todayISO(),
        rateMode: currentRateMode,
        rateValue: currentRateMode === 'none' ? 0 : parseNumber(document.getElementById('inv-rate').value),
        liquidity: document.getElementById('inv-liquidity') ? document.getElementById('inv-liquidity').value : 'diaria',
      });
      saveData(); state.modal = null; render();
    });
    return;
  }

  if (state.modal === 'settings') {
    const cfg = state.data.config;
    const WEEKDAY_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    body = `
      <form id="settings-form">
        <div class="field"><label>Seu nome (opcional)</label><input id="cfg-username" value="${esc(cfg.userName || '')}" placeholder="Como podemos te chamar?"></div>
        <div class="field"><label>Como você recebe?</label>
          <div class="type-grid" style="grid-template-columns:repeat(3,1fr)">
            <button type="button" class="type-btn income-type-btn" data-type="monthly">Mensal</button>
            <button type="button" class="type-btn income-type-btn" data-type="weekly">Semanal</button>
            <button type="button" class="type-btn income-type-btn" data-type="daily">Diário</button>
          </div>
        </div>
        <div class="field" id="cfg-monthly-field"><label>Salário mensal (R$)</label><input id="cfg-monthly" type="text" inputmode="decimal" value="${cfg.monthlyAmount ?? ''}"></div>
        <div class="field" id="cfg-weekly-field"><label>Valor recebido por semana (R$)</label><input id="cfg-weekly" type="text" inputmode="decimal" value="${cfg.weeklyAmount ?? ''}"></div>
        <div class="field" id="cfg-daily-field">
          <label>Valor recebido em cada dia da semana (R$)</label>
          <div class="daily-grid">
            ${WEEKDAY_SHORT.map((label, idx) => `
              <div>
                <div class="daily-grid-label">${label}</div>
                <input class="daily-rate-input" data-idx="${idx}" type="text" inputmode="decimal" value="${(cfg.dailyRates || [0,0,0,0,0,0,0])[idx]}">
              </div>
            `).join('')}
          </div>
          <p class="hint">Coloque 0 nos dias em que você não recebe nada.</p>
        </div>
        <div class="preview-box" id="cfg-preview"></div>
        <div class="field"><label>Taxa CDI atual (% ao ano)</label><input id="cfg-cdi" type="text" inputmode="decimal" value="${cfg.cdiAnnual ?? 14.75}"></div>
        <p class="hint">Usada para calcular o rendimento de investimentos atrelados ao CDI (CDB, caixinhas, etc). Ajuste de vez em quando, pois essa taxa muda.</p>
        <div id="settings-error" class="form-error" style="display:none"></div>
        <button type="submit" class="btn-primary full">Salvar configuração</button>
      </form>
    `;
    mountModal(modalShell('Configurações', body));

    let incomeType = cfg.incomeType || 'daily';
    function applyIncomeTypeUI() {
      document.querySelectorAll('.income-type-btn').forEach(b => {
        const active = b.dataset.type === incomeType;
        b.classList.toggle('selected', active);
        b.style.background = active ? '#0b1f4d' : '';
        b.style.borderColor = active ? '#1e3a8a' : '';
        b.style.color = active ? '#60a5fa' : '';
      });
      document.getElementById('cfg-monthly-field').style.display = incomeType === 'monthly' ? '' : 'none';
      document.getElementById('cfg-weekly-field').style.display = incomeType === 'weekly' ? '' : 'none';
      document.getElementById('cfg-daily-field').style.display = incomeType === 'daily' ? '' : 'none';
      updatePreview();
    }
    function updatePreview() {
      let salary;
      if (incomeType === 'monthly') salary = parseNumber(document.getElementById('cfg-monthly').value);
      else if (incomeType === 'weekly') salary = parseNumber(document.getElementById('cfg-weekly').value) * (30 / 7);
      else {
        const vals = Array.from(document.querySelectorAll('.daily-rate-input')).map(i => parseNumber(i.value));
        salary = vals.reduce((a, v) => a + v, 0) * (30 / 7);
      }
      document.getElementById('cfg-preview').innerHTML = `Salário previsto do mês (aprox.): <strong style="color:#fff">${formatCurrency(salary)}</strong>`;
    }
    document.querySelectorAll('.income-type-btn').forEach(btn => {
      btn.addEventListener('click', () => { incomeType = btn.dataset.type; applyIncomeTypeUI(); });
    });
    ['cfg-monthly', 'cfg-weekly'].forEach(id => document.getElementById(id).addEventListener('input', updatePreview));
    document.querySelectorAll('.daily-rate-input').forEach(inp => inp.addEventListener('input', updatePreview));
    applyIncomeTypeUI();

    document.getElementById('settings-form').addEventListener('submit', e => {
      e.preventDefault();
      const errEl = document.getElementById('settings-error');
      const monthlyAmount = parseNumber(document.getElementById('cfg-monthly').value);
      const weeklyAmount = parseNumber(document.getElementById('cfg-weekly').value);
      if (incomeType === 'monthly' && monthlyAmount <= 0) { errEl.textContent = 'Informe o salário mensal.'; errEl.style.display = 'block'; return; }
      if (incomeType === 'weekly' && weeklyAmount <= 0) { errEl.textContent = 'Informe o valor recebido por semana.'; errEl.style.display = 'block'; return; }
      const dailyRates = Array.from(document.querySelectorAll('.daily-rate-input')).map(i => parseNumber(i.value));
      state.data.config = {
        userName: document.getElementById('cfg-username').value.trim(),
        incomeType, dailyRates, weeklyAmount, monthlyAmount,
        cdiAnnual: parseNumber(document.getElementById('cfg-cdi').value) || 14.75,
      };
      saveData(); state.modal = null; render();
    });
    return;
  }
}

// ---------- Event delegation ----------
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;

  if (action === 'set-tab') { state.activeTab = el.dataset.tab; render(); }
  else if (action === 'change-month') {
    let m = state.selMonth + Number(el.dataset.delta), y = state.selYear;
    if (m < 0) { m = 11; y -= 1; } if (m > 11) { m = 0; y += 1; }
    state.selMonth = m; state.selYear = y; render();
  }
  else if (action === 'open-settings') { state.modal = 'settings'; render(); }
  else if (action === 'open-tx-modal') { state.modal = 'transaction'; state.modalType = 'gasto'; render(); }
  else if (action === 'open-sub-modal') { state.modal = 'subscription'; render(); }
  else if (action === 'open-inst-modal') { state.modal = 'installment'; render(); }
  else if (action === 'open-inv-modal') { state.modal = 'investment'; render(); }
  else if (action === 'close-modal' || action === 'close-modal-overlay') { state.modal = null; render(); }
  else if (action === 'set-modal-type') { state.modalType = el.dataset.type; renderModal(); }
  else if (action === 'delete-tx') { state.data.transactions = state.data.transactions.filter(t => t.id !== el.dataset.id); saveData(); render(); }
  else if (action === 'toggle-sub') { const s = state.data.subscriptions.find(s => s.id === el.dataset.id); if (s) s.active = !s.active; saveData(); render(); }
  else if (action === 'delete-sub') { state.data.subscriptions = state.data.subscriptions.filter(s => s.id !== el.dataset.id); saveData(); render(); }
  else if (action === 'delete-inst') { state.data.installments = state.data.installments.filter(i => i.id !== el.dataset.id); saveData(); render(); }
  else if (action === 'delete-inv') { state.data.investments = state.data.investments.filter(i => i.id !== el.dataset.id); saveData(); render(); }
  else if (action === 'edit-inv-value') {
    const inv = state.data.investments.find(i => i.id === el.dataset.id);
    if (!inv) return;
    const val = prompt(`Novo valor atual para "${inv.name}" (R$):`, inv.currentAmount);
    if (val !== null) { const n = parseNumber(val); if (n >= 0) { inv.currentAmount = n; saveData(); render(); } }
  }
});

// ---------- Boot ----------
render();

// Register service worker for offline support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js').catch(() => {});
  });
}
