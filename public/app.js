const CATEGORIES = {
  expense: [
    'Продукты и кафе',
    'Жильё и ЖКУ',
    'Транспорт',
    'Покупки',
    'Развлечения',
    'Здоровье',
    'Образование',
    'Прочие расходы'
  ],
  income: [
    'Зарплата',
    'Фриланс',
    'Бонусы и премии',
    'Инвестиции и кэшбэк',
    'Подарки',
    'Прочие доходы'
  ]
};

const CHART_PALETTE = [
  '#00DF82',
  '#2CC295',
  '#FF7A7A',
  '#2FA98C',
  '#AACBC4',
  '#F4B860',
  '#17876D',
  '#707D7D'
];

const state = {
  type: 'all',
  period: 'all',
  from: '',
  to: '',
  search: '',
  transactions: [],
  summary: null
};

const elements = {
  themeToggle: document.getElementById('theme-toggle'),
  themeIcon: document.getElementById('theme-icon'),
  themeLabel: document.getElementById('theme-label'),
  openCreateBtn: document.getElementById('open-create-modal'),

  kpiBalance: document.getElementById('kpi-balance-value'),
  kpiIncome: document.getElementById('kpi-income-value'),
  kpiExpense: document.getElementById('kpi-expense-value'),
  savingsBadge: document.getElementById('savings-rate-badge'),
  periodHint: document.getElementById('kpi-period-hint'),

  periodButtons: document.querySelectorAll('.seg-btn[data-period]'),
  filterFrom: document.getElementById('filter-from'),
  filterTo: document.getElementById('filter-to'),
  resetFiltersBtn: document.getElementById('reset-filters'),

  typeTabs: document.querySelectorAll('.type-tab[data-type]'),
  searchInput: document.getElementById('search-input'),
  txCount: document.getElementById('transactions-count'),
  txTbody: document.getElementById('transactions-tbody'),
  emptyState: document.getElementById('empty-state'),

  donutSegments: document.getElementById('donut-segments'),
  donutCenterLabel: document.getElementById('donut-center-label'),
  donutCenterValue: document.getElementById('donut-center-value'),
  categoryLegend: document.getElementById('category-legend'),

  ratioIncomeLabel: document.getElementById('ratio-income-label'),
  ratioExpenseLabel: document.getElementById('ratio-expense-label'),
  ratioIncomeBar: document.getElementById('ratio-income-bar'),
  ratioExpenseBar: document.getElementById('ratio-expense-bar'),
  monthlyBars: document.getElementById('monthly-bars'),

  modal: document.getElementById('transaction-modal'),
  modalTitle: document.getElementById('modal-title'),
  form: document.getElementById('transaction-form'),
  txId: document.getElementById('tx-id'),
  typeRadios: document.querySelectorAll('input[name="type"]'),
  txAmount: document.getElementById('tx-amount'),
  txDate: document.getElementById('tx-date'),
  txCategory: document.getElementById('tx-category'),
  txDescription: document.getElementById('tx-description'),
  formError: document.getElementById('form-error'),
  closeModalBtn: document.getElementById('close-modal-btn'),
  cancelModalBtn: document.getElementById('cancel-modal-btn'),

  toast: document.getElementById('toast')
};

function formatCurrency(value) {
  return `${Number(value).toLocaleString('ru-RU', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })} ₽`;
}

function formatDateRu(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${day}.${month}.${year}`;
}

function getTodayIso() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    elements.toast.classList.remove('show');
  }, 2800);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('greenledger-theme', theme);
  const isLight = theme === 'light';
  elements.themeToggle.setAttribute('aria-pressed', String(isLight));
  elements.themeIcon.textContent = isLight ? '☾' : '☀';
  elements.themeLabel.textContent = isLight ? 'Тёмная тема' : 'Светлая тема';
}

function initTheme() {
  const saved = localStorage.getItem('greenledger-theme') || 'dark';
  applyTheme(saved);
}

function applyPeriodPreset(preset) {
  state.period = preset;
  const today = new Date();
  const toIso = getTodayIso();

  if (preset === 'all') {
    state.from = '';
    state.to = '';
  } else if (preset === 'month') {
    const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
    const offset = firstDay.getTimezoneOffset() * 60000;
    state.from = new Date(firstDay.getTime() - offset).toISOString().slice(0, 10);
    state.to = toIso;
  } else if (preset === 'week') {
    const weekAgo = new Date(today);
    weekAgo.setDate(today.getDate() - 6);
    const offset = weekAgo.getTimezoneOffset() * 60000;
    state.from = new Date(weekAgo.getTime() - offset).toISOString().slice(0, 10);
    state.to = toIso;
  }

  elements.filterFrom.value = state.from;
  elements.filterTo.value = state.to;

  elements.periodButtons.forEach((btn) => {
    const active = btn.dataset.period === preset;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });
}

async function fetchDashboardData() {
  const txParams = new URLSearchParams();
  if (state.type !== 'all') txParams.set('type', state.type);
  if (state.from) txParams.set('from', state.from);
  if (state.to) txParams.set('to', state.to);
  if (state.search) txParams.set('search', state.search);

  const summaryParams = new URLSearchParams();
  if (state.from) summaryParams.set('from', state.from);
  if (state.to) summaryParams.set('to', state.to);

  try {
    const [txRes, sumRes] = await Promise.all([
      fetch(`/api/transactions?${txParams.toString()}`),
      fetch(`/api/transactions/summary?${summaryParams.toString()}`)
    ]);

    if (!txRes.ok || !sumRes.ok) {
      throw new Error('Ошибка ответа сервера');
    }

    state.transactions = await txRes.json();
    state.summary = await sumRes.json();

    renderKpis();
    renderDonutChart();
    renderBarCharts();
    renderTransactionsTable();
  } catch (err) {
    showToast('Не удалось загрузить данные с сервера');
  }
}

function renderKpis() {
  const { totalIncome, totalExpense, balance } = state.summary;

  elements.kpiBalance.textContent = formatCurrency(balance);
  elements.kpiBalance.classList.toggle('expense-text', balance < 0);
  elements.kpiIncome.textContent = `+${formatCurrency(totalIncome)}`;
  elements.kpiExpense.textContent = `−${formatCurrency(totalExpense)}`;

  const savingsRate = totalIncome > 0
    ? Math.max(0, Math.round(((totalIncome - totalExpense) / totalIncome) * 100))
    : 0;
  elements.savingsBadge.textContent = `Норма сбережений: ${savingsRate}%`;

  if (state.from && state.to) {
    elements.periodHint.textContent = `Период: ${formatDateRu(state.from)} — ${formatDateRu(state.to)}`;
  } else if (state.from) {
    elements.periodHint.textContent = `С ${formatDateRu(state.from)}`;
  } else if (state.to) {
    elements.periodHint.textContent = `По ${formatDateRu(state.to)}`;
  } else {
    elements.periodHint.textContent = 'За всё время наблюдений';
  }
}

function renderDonutChart() {
  const categories = state.summary.expenseByCategory || [];
  const totalExpense = state.summary.totalExpense || 0;

  elements.donutSegments.innerHTML = '';
  elements.categoryLegend.innerHTML = '';
  elements.donutCenterLabel.textContent = 'Всего трат';
  elements.donutCenterValue.textContent = formatCurrency(totalExpense);

  if (categories.length === 0 || totalExpense <= 0) {
    elements.categoryLegend.innerHTML =
      '<li class="legend-item"><span>Нет расходов за выбранный период</span></li>';
    return;
  }

  const radius = 74;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  categories.forEach((item, index) => {
    const color = CHART_PALETTE[index % CHART_PALETTE.length];
    const share = item.total / totalExpense;
    const pct = Math.round(share * 100);
    const dashLength = share * circumference;

    const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    circle.setAttribute('cx', '100');
    circle.setAttribute('cy', '100');
    circle.setAttribute('r', String(radius));
    circle.setAttribute('fill', 'transparent');
    circle.setAttribute('stroke', color);
    circle.setAttribute('stroke-width', '22');
    circle.setAttribute('stroke-dasharray', `${dashLength} ${circumference}`);
    circle.setAttribute('stroke-dashoffset', String(-cumulativeOffset));
    circle.setAttribute('transform', 'rotate(-90 100 100)');
    circle.classList.add('donut-segment');

    const li = document.createElement('li');
    li.className = 'legend-item';
    li.innerHTML = `
      <span class="legend-left">
        <span class="legend-swatch" style="background-color: ${color}"></span>
        <span class="legend-name">${escapeHtml(item.category)}</span>
      </span>
      <span class="legend-right">
        <strong>${formatCurrency(item.total)}</strong>
        <span class="legend-pct">${pct}%</span>
      </span>
    `;

    const highlight = () => {
      circle.classList.add('is-active');
      li.classList.add('is-active');
      elements.donutCenterLabel.textContent = item.category;
      elements.donutCenterValue.textContent = `${formatCurrency(item.total)} (${pct}%)`;
    };

    const resetHighlight = () => {
      circle.classList.remove('is-active');
      li.classList.remove('is-active');
      elements.donutCenterLabel.textContent = 'Всего трат';
      elements.donutCenterValue.textContent = formatCurrency(totalExpense);
    };

    circle.addEventListener('mouseenter', highlight);
    circle.addEventListener('mouseleave', resetHighlight);
    li.addEventListener('mouseenter', highlight);
    li.addEventListener('mouseleave', resetHighlight);

    elements.donutSegments.appendChild(circle);
    elements.categoryLegend.appendChild(li);

    cumulativeOffset += dashLength;
  });
}

function renderBarCharts() {
  const { totalIncome, totalExpense, monthlyStats } = state.summary;
  const flowSum = totalIncome + totalExpense;

  const incomePct = flowSum > 0 ? Math.round((totalIncome / flowSum) * 100) : 50;
  const expensePct = flowSum > 0 ? 100 - incomePct : 50;

  elements.ratioIncomeLabel.textContent = `Доходы: ${incomePct}%`;
  elements.ratioExpenseLabel.textContent = `Расходы: ${expensePct}%`;
  elements.ratioIncomeBar.style.width = `${incomePct}%`;
  elements.ratioExpenseBar.style.width = `${expensePct}%`;

  elements.monthlyBars.innerHTML = '';

  if (!monthlyStats || monthlyStats.length === 0) {
    elements.monthlyBars.innerHTML = '<span class="card-subtitle">Недостаточно данных по месяцам</span>';
    return;
  }

  const maxMonthlyValue = Math.max(
    ...monthlyStats.flatMap((m) => [m.income, m.expense]),
    1
  );

  const monthNames = {
    '01': 'Янв', '02': 'Фев', '03': 'Мар', '04': 'Апр',
    '05': 'Май', '06': 'Июн', '07': 'Июл', '08': 'Авг',
    '09': 'Сен', '10': 'Окт', '11': 'Ноя', '12': 'Дек'
  };

  monthlyStats.forEach((m) => {
    const [, mm] = m.month.split('-');
    const incomeHeight = Math.max(4, Math.round((m.income / maxMonthlyValue) * 96));
    const expenseHeight = Math.max(4, Math.round((m.expense / maxMonthlyValue) * 96));

    const col = document.createElement('div');
    col.className = 'month-col';
    col.innerHTML = `
      <div class="month-pair">
        <div class="m-bar m-bar--income" style="height: ${incomeHeight}px" title="Доход: ${formatCurrency(m.income)}"></div>
        <div class="m-bar m-bar--expense" style="height: ${expenseHeight}px" title="Расход: ${formatCurrency(m.expense)}"></div>
      </div>
      <span class="month-label">${monthNames[mm] || m.month}</span>
    `;
    elements.monthlyBars.appendChild(col);
  });
}

function renderTransactionsTable() {
  const list = state.transactions;
  elements.txCount.textContent = `Найдено записей: ${list.length}`;
  elements.txTbody.innerHTML = '';

  if (list.length === 0) {
    elements.emptyState.classList.remove('hidden');
    return;
  }

  elements.emptyState.classList.add('hidden');

  list.forEach((tx) => {
    const isIncome = tx.type === 'income';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${formatDateRu(tx.date)}</td>
      <td>
        <span class="cat-pill ${isIncome ? 'cat-pill--income' : 'cat-pill--expense'}">
          ${isIncome ? '↑' : '↓'} ${escapeHtml(tx.category)}
        </span>
      </td>
      <td class="tx-desc">${escapeHtml(tx.description || '—')}</td>
      <td class="num-col ${isIncome ? 'income-text' : 'expense-text'}">
        ${isIncome ? '+' : '−'}${formatCurrency(tx.amount)}
      </td>
      <td class="actions-col">
        <div class="row-actions">
          <button type="button" class="icon-btn" data-action="edit" data-id="${tx.id}" aria-label="Редактировать запись">✎</button>
          <button type="button" class="icon-btn icon-btn--danger" data-action="delete" data-id="${tx.id}" aria-label="Удалить запись">🗑</button>
        </div>
      </td>
    `;
    elements.txTbody.appendChild(tr);
  });
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function populateCategorySelect(type, selectedCategory = '') {
  const options = CATEGORIES[type] || CATEGORIES.expense;
  elements.txCategory.innerHTML = options
    .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
    .join('');

  if (selectedCategory && options.includes(selectedCategory)) {
    elements.txCategory.value = selectedCategory;
  }
}

function openCreateModal() {
  elements.modalTitle.textContent = 'Новая транзакция';
  elements.txId.value = '';
  elements.formError.textContent = '';

  document.querySelector('input[name="type"][value="expense"]').checked = true;
  populateCategorySelect('expense');
  elements.txAmount.value = '';
  elements.txDate.value = getTodayIso();
  elements.txDescription.value = '';

  elements.modal.showModal();
  elements.txAmount.focus();
}

function openEditModal(tx) {
  elements.modalTitle.textContent = `Редактирование записи #${tx.id}`;
  elements.txId.value = String(tx.id);
  elements.formError.textContent = '';

  const radio = document.querySelector(`input[name="type"][value="${tx.type}"]`);
  if (radio) radio.checked = true;

  populateCategorySelect(tx.type, tx.category);
  elements.txAmount.value = String(tx.amount);
  elements.txDate.value = tx.date;
  elements.txDescription.value = tx.description || '';

  elements.modal.showModal();
  elements.txAmount.focus();
}

async function handleFormSubmit(event) {
  event.preventDefault();
  elements.formError.textContent = '';

  const type = document.querySelector('input[name="type"]:checked')?.value;
  const amount = Number(elements.txAmount.value);
  const date = elements.txDate.value;
  const category = elements.txCategory.value;
  const description = elements.txDescription.value.trim();

  if (!Number.isFinite(amount) || amount <= 0) {
    elements.formError.textContent = 'Введите корректную сумму строго больше 0.';
    elements.txAmount.focus();
    return;
  }

  if (!date) {
    elements.formError.textContent = 'Укажите дату операции.';
    elements.txDate.focus();
    return;
  }

  const id = elements.txId.value;
  const isEdit = Boolean(id);
  const url = isEdit ? `/api/transactions/${id}` : '/api/transactions';
  const method = isEdit ? 'PUT' : 'POST';

  try {
    const response = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, amount, category, date, description })
    });

    const data = await response.json();
    if (!response.ok) {
      elements.formError.textContent = data.error || 'Ошибка сохранения.';
      return;
    }

    elements.modal.close();
    showToast(isEdit ? 'Запись обновлена' : 'Транзакция добавлена');
    await fetchDashboardData();
  } catch (err) {
    elements.formError.textContent = 'Ошибка соединения с сервером.';
  }
}

async function handleDeleteTransaction(id) {
  const confirmed = window.confirm('Удалить эту транзакцию?');
  if (!confirmed) return;

  try {
    const res = await fetch(`/api/transactions/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      showToast('Не удалось удалить запись');
      return;
    }
    showToast('Транзакция удалена');
    await fetchDashboardData();
  } catch (err) {
    showToast('Ошибка сети при удалении');
  }
}

function bindEvents() {
  elements.themeToggle.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  elements.openCreateBtn.addEventListener('click', openCreateModal);
  elements.closeModalBtn.addEventListener('click', () => elements.modal.close());
  elements.cancelModalBtn.addEventListener('click', () => elements.modal.close());

  elements.modal.addEventListener('click', (e) => {
    if (e.target === elements.modal) {
      elements.modal.close();
    }
  });

  elements.typeRadios.forEach((radio) => {
    radio.addEventListener('change', (e) => {
      populateCategorySelect(e.target.value);
    });
  });

  elements.form.addEventListener('submit', handleFormSubmit);

  elements.periodButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyPeriodPreset(btn.dataset.period);
      fetchDashboardData();
    });
  });

  const handleCustomDateChange = () => {
    state.from = elements.filterFrom.value;
    state.to = elements.filterTo.value;
    elements.periodButtons.forEach((btn) => {
      btn.classList.remove('active');
      btn.setAttribute('aria-selected', 'false');
    });
    fetchDashboardData();
  };

  elements.filterFrom.addEventListener('change', handleCustomDateChange);
  elements.filterTo.addEventListener('change', handleCustomDateChange);

  elements.resetFiltersBtn.addEventListener('click', () => {
    state.type = 'all';
    state.search = '';
    elements.searchInput.value = '';
    elements.typeTabs.forEach((tab) => {
      const isAll = tab.dataset.type === 'all';
      tab.classList.toggle('active', isAll);
      tab.setAttribute('aria-selected', String(isAll));
    });
    applyPeriodPreset('all');
    fetchDashboardData();
  });

  elements.typeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      state.type = tab.dataset.type;
      elements.typeTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('active', active);
        t.setAttribute('aria-selected', String(active));
      });
      fetchDashboardData();
    });
  });

  let searchTimer;
  elements.searchInput.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = e.target.value.trim();
      fetchDashboardData();
    }, 250);
  });

  elements.txTbody.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;

    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;

    if (action === 'edit') {
      const tx = state.transactions.find((item) => item.id === id);
      if (tx) openEditModal(tx);
    } else if (action === 'delete') {
      handleDeleteTransaction(id);
    }
  });
}

initTheme();
bindEvents();
fetchDashboardData();