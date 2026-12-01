const loginView = document.getElementById('login-view');
const appView = document.getElementById('app-view');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const loggedUserEl = document.getElementById('logged-user');
const btnLogout = document.getElementById('btn-logout');

const loadingOverlay = document.getElementById('loading-overlay');
const loadingTextEl = document.getElementById('loading-text');

const kpisSection = document.getElementById('kpis-section');
const filtersSection = document.getElementById('filters-section');
const createSection = document.getElementById('os-create-section');
const btnWhatsapp = document.getElementById('btn-whatsapp');
const btnCsv = document.getElementById('btn-csv');
const thAction = document.getElementById('th-action');

const form = document.getElementById('os-form');
const tableBody = document.getElementById('os-table-body');
const cardsContainer = document.getElementById('os-cards-container');
const searchInput = document.getElementById('search-input');
const filterStatus = document.getElementById('filter-status');

const STATUS_OPTIONS = ['Entregue', 'Em Execução', 'Aguardando', 'Concluída', 'Pendente'];

const STATUS_COLORS = {
  'Entregue': 'bg-slate-800 text-slate-200 border-slate-600',
  'Em Execução': 'bg-blue-950 text-blue-300 border-blue-700',
  'Aguardando': 'bg-purple-950 text-purple-300 border-purple-700',
  'Concluída': 'bg-emerald-950 text-emerald-300 border-emerald-700',
  'Pendente': 'bg-amber-950 text-amber-300 border-amber-700'
};

const DEFAULT_STATUS_COLOR = 'bg-slate-800 text-slate-200 border-slate-600';

const REMINDER_HOUR = 15;
const REMINDER_MINUTE = 0;

let quickPeriodFilter = 'ALL'; // 'ALL' | 'TODAY' | 'YESTERDAY' | 'OPEN'
let loadingCount = 0;

function showLoading(message = 'Carregando sistema...') {
  loadingCount += 1;
  if (loadingTextEl && message) {
    loadingTextEl.textContent = message;
  }
  if (loadingOverlay) {
    loadingOverlay.classList.remove('hidden');
  }
}

function hideLoading(force = false) {
  loadingCount = force ? 0 : Math.max(0, loadingCount - 1);
  if (loadingCount === 0 && loadingOverlay) {
    loadingOverlay.classList.add('hidden');
  }
}

function showToast(message, type = 'info') {
  let toast = document.getElementById('app-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'app-toast';
    document.body.appendChild(toast);
  }

  const styles = {
    success: 'border-emerald-700 bg-emerald-950/95 text-emerald-100',
    error: 'border-red-800 bg-red-950/95 text-red-200',
    info: 'border-amber-600/70 bg-slate-900/95 text-slate-100'
  };

  toast.className = `fixed top-4 right-4 z-50 max-w-sm w-[calc(100%-2rem)] rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl transition ${styles[type] || styles.info}`;
  toast.textContent = message;
  toast.classList.remove('hidden');

  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3000);
}

// Exibe a tela de carregamento já no início da aplicação
showLoading('Iniciando BENETECH...');

document.getElementById('current-date').textContent = new Date().toLocaleDateString('pt-BR', {
  weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
});

function escapeAttr(str) {
  return String(str || '').replace(/"/g, '&quot;');
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function getOrderDateValue(os) {
  return os.createdAt || os.created_at || os.updatedAt || os.updated_at || null;
}

function getDateKey(dateStr) {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) return 'sem-data';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getTodayKey() {
  return getDateKey(new Date().toISOString());
}

function getYesterdayKey() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return getDateKey(yesterday.toISOString());
}

function formatDayLabel(dateKey) {
  if (!dateKey || dateKey === 'sem-data') return 'Sem data';

  const todayKey = getTodayKey();
  const yesterdayKey = getYesterdayKey();

  const [y, m, d] = dateKey.split('-');
  const formatted = `${d}/${m}/${y}`;

  if (dateKey === todayKey) return `Hoje • ${formatted}`;
  if (dateKey === yesterdayKey) return `Ontem • ${formatted}`;
  return formatted;
}

function sortOrdersNewestFirst(orders) {
  return [...orders].sort((a, b) => {
    const timeA = new Date(getOrderDateValue(a) || 0).getTime();
    const timeB = new Date(getOrderDateValue(b) || 0).getTime();
    return timeB - timeA;
  });
}

function groupOrdersByDay(orders) {
  const sorted = sortOrdersNewestFirst(orders);
  const groups = [];
  const map = new Map();

  sorted.forEach(os => {
    const key = getDateKey(getOrderDateValue(os));
    if (!map.has(key)) {
      const group = { key, label: formatDayLabel(key), items: [] };
      map.set(key, group);
      groups.push(group);
    }
    map.get(key).items.push(os);
  });

  return groups;
}

function isInExecutionStatus(status) {
  return normalizeText(status) === 'em execucao';
}

function isDeliveredOrDoneStatus(status) {
  const norm = normalizeText(status);
  return norm === 'concluida' || norm === 'entregue';
}

function isCompletedStatus(status) {
  return normalizeText(status) === 'concluida';
}

function getStatusColorClass(status) {
  if (STATUS_COLORS[status]) return STATUS_COLORS[status];

  const norm = normalizeText(status);
  if (norm === 'em execucao') return STATUS_COLORS['Em Execução'];
  if (norm === 'concluida') return STATUS_COLORS['Concluída'];
  if (norm === 'aguardando') return STATUS_COLORS['Aguardando'];
  if (norm === 'pendente') return STATUS_COLORS['Pendente'];
  if (norm === 'entregue') return STATUS_COLORS['Entregue'];

  return DEFAULT_STATUS_COLOR;
}

function getOperationalAllowedStatuses(currentStatus) {
  if (isInExecutionStatus(currentStatus)) {
    return [currentStatus, 'Concluída', 'Entregue'];
  }
  return [currentStatus];
}

function ensureQuickFilterBar() {
  if (!filtersSection || document.getElementById('quick-period-bar')) return;

  const bar = document.createElement('div');
  bar.id = 'quick-period-bar';
  bar.className = 'flex flex-wrap items-center gap-2 pt-1';

  const options = [
    { key: 'ALL', label: 'Todas' },
    { key: 'TODAY', label: 'Hoje' },
    { key: 'YESTERDAY', label: 'Ontem' },
    { key: 'OPEN', label: 'Em aberto' }
  ];

  bar.innerHTML = options.map(opt => `
    <button type="button" data-period="${opt.key}" onclick="setQuickPeriodFilter('${opt.key}')"
      class="quick-period-btn px-3 py-1 rounded-lg text-xs font-medium border transition cursor-pointer">
      ${opt.label}
    </button>
  `).join('');

  filtersSection.insertAdjacentElement('afterend', bar);
  updateQuickFilterButtons();
}

function updateQuickFilterButtons() {
  document.querySelectorAll('.quick-period-btn').forEach(btn => {
    const active = btn.dataset.period === quickPeriodFilter;
    btn.className = active
      ? 'quick-period-btn px-3 py-1 rounded-lg text-xs font-bold border border-amber-400 bg-amber-500 text-slate-950 transition cursor-pointer'
      : 'quick-period-btn px-3 py-1 rounded-lg text-xs font-medium border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 transition cursor-pointer';
  });
}

window.setQuickPeriodFilter = async (periodKey) => {
  quickPeriodFilter = periodKey;
  updateQuickFilterButtons();
  await render({ force: true });
};

function getTodayReminderKey() {
  return `os_15h_sent_${getTodayKey()}`;
}

function showInAppNotice(title, body, isCongrats = false) {
  let banner = document.getElementById('reminder-banner');
  if (!banner) {
    banner = document.createElement('div');
    banner.id = 'reminder-banner';
    document.body.appendChild(banner);
  }

  banner.className = isCongrats
    ? 'fixed bottom-4 right-4 z-40 max-w-sm w-[calc(100%-2rem)] rounded-xl border border-emerald-700 bg-emerald-950/95 text-emerald-100 p-4 shadow-2xl space-y-1'
    : 'fixed bottom-4 right-4 z-40 max-w-sm w-[calc(100%-2rem)] rounded-xl border border-amber-700 bg-slate-900/95 text-slate-100 p-4 shadow-2xl space-y-1';

  banner.innerHTML = `
    <div class="flex items-start justify-between gap-2">
      <strong class="text-xs font-bold uppercase tracking-wider ${isCongrats ? 'text-emerald-300' : 'text-amber-400'}">${title}</strong>
      <button type="button" onclick="this.closest('#reminder-banner').remove()" class="text-xs opacity-70 hover:opacity-100 cursor-pointer">✕</button>
    </div>
    <p class="text-xs leading-relaxed">${body}</p>
  `;
}

async function sendSystemNotification(title, body, isCongrats = false) {
  showInAppNotice(title, body, isCongrats);

  if (!('Notification' in window)) return;

  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }

  if (Notification.permission === 'granted') {
    new Notification(title, {
      body,
      tag: `os-15h-${title}`
    });
  }
}

async function runFifteenHourNotices() {
  const user = AuthService.getUser();
  if (!user) return;

  const reminderKey = getTodayReminderKey();
  if (localStorage.getItem(reminderKey) === 'true') return;

  const allOrders = await StorageService.getAll();
  const isAdmin = AuthService.isAdmin();

  if (!isAdmin) {
    const myOrders = getOrdersByRole(allOrders);
    if (myOrders.length === 0) return;

    const pendingMine = myOrders.filter(os => !isDeliveredOrDoneStatus(os.status));
    const doneMine = myOrders.filter(os => isDeliveredOrDoneStatus(os.status));

    localStorage.setItem(reminderKey, 'true');

    if (pendingMine.length > 0) {
      const osList = pendingMine.map(o => `OS ${o.number}`).join(', ');
      await sendSystemNotification(
        'Aviso das 15h • Entrega de OS',
        `${user.name}, você ainda tem pendência na(s) ${osList}. Faça a entrega/atualização!`,
        false
      );
    } else if (doneMine.length > 0) {
      await sendSystemNotification(
        'Parabéns • OS Entregues!',
        `Parabéns, ${user.name}! Todas as suas OS foram entregues/concluídas.`,
        true
      );
    }
    return;
  }

  const byPerson = allOrders.reduce((acc, os) => {
    const person = (os.team || 'Sem responsável').trim();
    if (!acc[person]) acc[person] = { pending: [], done: [] };
    if (isDeliveredOrDoneStatus(os.status)) {
      acc[person].done.push(os);
    } else {
      acc[person].pending.push(os);
    }
    return acc;
  }, {});

  const pendingPeople = [];
  const congratsPeople = [];

  Object.entries(byPerson).forEach(([person, group]) => {
    if (group.pending.length > 0) {
      pendingPeople.push(`${person} (${group.pending.map(o => o.number).join(', ')})`);
    } else if (group.done.length > 0) {
      congratsPeople.push(person);
    }
  });

  localStorage.setItem(reminderKey, 'true');

  if (pendingPeople.length > 0) {
    await sendSystemNotification(
      'Aviso das 15h • Pendentes de Entrega',
      `Ainda não entregaram: ${pendingPeople.join(' | ')}.`,
      false
    );
  }

  if (congratsPeople.length > 0) {
    await sendSystemNotification(
      'Parabéns • Entregas Concluídas',
      `Parabéns para: ${congratsPeople.join(', ')}!`,
      true
    );
  }
}

function startFifteenHourScheduler() {
  setInterval(() => {
    const now = new Date();
    if (now.getHours() === REMINDER_HOUR && now.getMinutes() === REMINDER_MINUTE) {
      runFifteenHourNotices();
    }
  }, 30000);
}

async function syncAuthView() {
  const user = AuthService.getUser();
  if (user) {
    loginView.classList.add('hidden');
    appView.classList.remove('hidden');

    const isAdmin = AuthService.isAdmin();
    loggedUserEl.textContent = isAdmin
      ? `Gestão: ${user.name}`
      : `Responsável: ${user.name}`;

    if (isAdmin) {
      ensureQuickFilterBar();
    }

    const quickBar = document.getElementById('quick-period-bar');

    // Apenas Aryane vê KPIs, filtros, entrega de OS, WhatsApp, CSV e coluna de ação
    if (kpisSection) kpisSection.classList.toggle('hidden', !isAdmin);
    if (filtersSection) filtersSection.classList.toggle('hidden', !isAdmin);
    if (quickBar) quickBar.classList.toggle('hidden', !isAdmin);
    if (createSection) createSection.classList.toggle('hidden', !isAdmin);
    if (btnWhatsapp) btnWhatsapp.classList.toggle('hidden', !isAdmin);
    if (btnCsv) btnCsv.classList.toggle('hidden', !isAdmin);
    if (thAction) thAction.classList.toggle('hidden', !isAdmin);

    await renderNow();
    subscribeRealtimeUpdates();
  } else {
    appView.classList.add('hidden');
    loginView.classList.remove('hidden');
    loginError.classList.add('hidden');

    const loginCard = loginView.querySelector('.login-enter');
    if (loginCard) {
      loginCard.classList.remove('login-enter');
      void loginCard.offsetWidth;
      loginCard.classList.add('login-enter');
    }

    document.getElementById('username').focus();
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const userInput = document.getElementById('username').value.trim();
  const passInput = document.getElementById('password').value;
  const respInput = document.getElementById('responsible-name')
    ? document.getElementById('responsible-name').value.trim()
    : '';

  const result = AuthService.login(userInput, passInput, respInput);

  if (result && result.ok) {
    loginForm.reset();
    loginError.classList.add('hidden');
    await syncAuthView();
  } else {
    loginError.textContent = (result && result.error) || 'Usuário ou senha incorretos.';
    loginError.classList.remove('hidden');
  }
});

btnLogout.addEventListener('click', () => {
  AuthService.logout();
  syncAuthView();
});

function getOrdersByRole(allOrders) {
  const user = AuthService.getUser();
  if (!user) return [];
  if (AuthService.isAdmin()) return allOrders;

  const target = normalizeText(user.name);
  return allOrders.filter(os => os.team && normalizeText(os.team).includes(target));
}

function renderOperationalSummary(userName, orders) {
  const total = orders.length;
  const openCount = orders.filter(os => !isDeliveredOrDoneStatus(os.status)).length;
  const doneCount = orders.filter(os => isDeliveredOrDoneStatus(os.status)).length;

  return `
    <div class="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <p class="text-xs text-slate-400">Painel do Responsável</p>
        <h2 class="text-base font-bold text-slate-100">${userName}</h2>
      </div>
      <div class="flex flex-wrap items-center gap-2 text-xs">
        <span class="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-200 border border-slate-700">
          Total: <strong>${total}</strong>
        </span>
        <span class="px-2.5 py-1 rounded-lg bg-amber-950 text-amber-300 border border-amber-700">
          Pendentes: <strong>${openCount}</strong>
        </span>
        <span class="px-2.5 py-1 rounded-lg bg-emerald-950 text-emerald-300 border border-emerald-700">
          Entregues/Concluídas: <strong>${doneCount}</strong>
        </span>
      </div>
    </div>
  `;
}

function renderOperationalCard(os) {
  const allowedStatuses = getOperationalAllowedStatuses(os.status);
  const canChangeStatus = isInExecutionStatus(os.status);
  const statusColorClass = getStatusColorClass(os.status);

  return `
    <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3">
      <div class="flex justify-between items-start">
        <div>
          <span class="text-sm font-bold text-amber-400">OS ${os.number}</span>
          <span class="text-xs text-slate-400 ml-2">• ${os.priority}</span>
          <h3 class="font-semibold text-base mt-0.5">${os.team}</h3>
        </div>
      </div>

      ${os.desc ? `<p class="text-xs text-slate-300">Descrição: ${os.desc}</p>` : ''}

      <div class="space-y-2 pt-2 border-t border-slate-800">
        <label for="status-${os.id}" class="block text-xs text-slate-400">Status da OS</label>
        <select id="status-${os.id}" ${canChangeStatus ? '' : 'disabled'}
          class="w-full text-xs font-medium px-3 py-2 rounded-lg border ${statusColorClass} focus:outline-none ${canChangeStatus ? '' : 'opacity-70 cursor-not-allowed'}">
          ${allowedStatuses.map(st => `<option value="${st}" ${os.status === st ? 'selected' : ''}>${st}</option>`).join('')}
        </select>

        <label for="note-${os.id}" class="block text-xs text-slate-400 pt-1">Informações da Atividade</label>
        <input type="text" id="note-${os.id}" value="${escapeAttr(os.executionNote || '')}"
          placeholder="Ex: em andamento, aguardando material, concluído..."
          class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-amber-400" />

        <button type="button" onclick="handleExecutionSave('${os.id}')"
          class="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2 rounded-lg text-xs transition cursor-pointer">
          Salvar Informações
        </button>
      </div>
    </div>
  `;
}

async function renderNow() {
  const user = AuthService.getUser();
  if (!user) return;

  const isAdmin = AuthService.isAdmin();
  const allOrders = sortOrdersNewestFirst(await StorageService.getAll());
  const roleOrders = getOrdersByRole(allOrders);

  const uniqueTeams = [...new Set(allOrders.map(o => o.team))];
  document.getElementById('teams-list').innerHTML = uniqueTeams.map(t => `<option value="${escapeAttr(t)}">`).join('');

  // Visão exclusiva do Operacional: sem KPIs e sem filtros; apenas OS do responsável agrupadas por dia
  if (!isAdmin) {
    const summaryHtml = renderOperationalSummary(user.name, roleOrders);

    if (roleOrders.length === 0) {
      const emptyHtml = `
        <div class="space-y-3">
          ${summaryHtml}
          <div class="bg-slate-900 border border-slate-800 p-6 rounded-xl text-center text-sm text-slate-400">
            Nenhuma OS vinculada a <strong class="text-amber-400">${user.name}</strong> no momento.
          </div>
        </div>
      `;
      tableBody.innerHTML = `<tr><td colspan="5" class="p-4 text-center text-slate-400">Nenhuma OS vinculada a <strong>${user.name}</strong>.</td></tr>`;
      cardsContainer.innerHTML = emptyHtml;
      return;
    }

    const groupedRoleOrders = groupOrdersByDay(roleOrders);

    const opCardsHtml = `
      ${summaryHtml}
      ${groupedRoleOrders.map(group => `
        <div class="space-y-3">
          <div class="flex items-center justify-between px-1 pt-1">
            <span class="text-xs font-bold uppercase tracking-wider text-amber-400">${group.label}</span>
            <span class="text-xs text-slate-400">${group.items.length} OS</span>
          </div>
          <div class="space-y-3">
            ${group.items.map(os => renderOperationalCard(os)).join('')}
          </div>
        </div>
      `).join('')}
    `;

    cardsContainer.innerHTML = opCardsHtml;
    tableBody.innerHTML = `
      <tr>
        <td colspan="5" class="p-4">
          <div class="space-y-5">${opCardsHtml}</div>
        </td>
      </tr>
    `;
    return;
  }

  // Visão da Aryane (Admin): KPIs + filtros + tabela/cards agrupados por dia (hoje acima, ontem abaixo)
  const term = normalizeText(searchInput.value);
  const statusFilter = filterStatus.value;
  const todayKey = getTodayKey();
  const yesterdayKey = getYesterdayKey();

  document.getElementById('kpi-total').textContent = allOrders.length;
  document.getElementById('kpi-running').textContent = allOrders.filter(o => isInExecutionStatus(o.status)).length;
  document.getElementById('kpi-done').textContent = allOrders.filter(o => isCompletedStatus(o.status)).length;
  document.getElementById('kpi-pending').textContent = allOrders.filter(o => ['pendente', 'aguardando'].includes(normalizeText(o.status))).length;

  const filtered = allOrders.filter(os => {
    const matchTerm = normalizeText(os.number).includes(term) ||
                      normalizeText(os.team).includes(term) ||
                      normalizeText(os.desc).includes(term) ||
                      normalizeText(os.executionNote).includes(term);
    const matchStatus = statusFilter === 'ALL' || normalizeText(os.status) === normalizeText(statusFilter);

    const osDayKey = getDateKey(getOrderDateValue(os));
    let matchQuick = true;
    if (quickPeriodFilter === 'TODAY') matchQuick = osDayKey === todayKey;
    if (quickPeriodFilter === 'YESTERDAY') matchQuick = osDayKey === yesterdayKey;
    if (quickPeriodFilter === 'OPEN') matchQuick = !isDeliveredOrDoneStatus(os.status);

    return matchTerm && matchStatus && matchQuick;
  });

  const groupedFiltered = groupOrdersByDay(filtered);

  tableBody.innerHTML = groupedFiltered.map(group => {
    const dayHeaderRow = `
      <tr class="bg-slate-950/90 border-y border-slate-800">
        <td colspan="6" class="px-3 py-2 text-xs font-bold uppercase tracking-wider text-amber-400">
          ${group.label} (${group.items.length})
        </td>
      </tr>
    `;

    const rows = group.items.map(os => {
      const statusColorClass = getStatusColorClass(os.status);
      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="p-3 font-bold text-amber-400">${os.number}</td>
          <td class="p-3 font-medium">${os.team}</td>
          <td class="p-3 text-xs text-slate-400">${os.priority}</td>
          <td class="p-3 text-slate-300">
            <div>${os.desc || '-'}</div>
            ${os.executionNote ? `<div class="text-xs text-amber-300/90 mt-1">Info: ${os.executionNote}</div>` : ''}
          </td>
          <td class="p-3">
            <select onchange="handleStatusChange('${os.id}', this.value)"
              class="text-xs font-medium px-2.5 py-1 rounded-lg border ${statusColorClass} focus:outline-none">
              ${STATUS_OPTIONS.map(st => `<option value="${st}" ${os.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </td>
          <td class="p-3 text-right">
            <button type="button" onclick="handleDelete('${os.id}')" class="text-xs text-slate-500 hover:text-red-400 cursor-pointer">Excluir</button>
          </td>
        </tr>
      `;
    }).join('');

    return dayHeaderRow + rows;
  }).join('');

  cardsContainer.innerHTML = groupedFiltered.map(group => {
    const dayHeader = `
      <div class="flex items-center justify-between px-1 pt-2">
        <span class="text-xs font-bold uppercase tracking-wider text-amber-400">${group.label}</span>
        <span class="text-xs text-slate-400">${group.items.length} OS</span>
      </div>
    `;

    const dayCards = group.items.map(os => {
      const statusColorClass = getStatusColorClass(os.status);
      return `
        <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3">
          <div class="flex justify-between items-start">
            <div>
              <span class="text-sm font-bold text-amber-400">${os.number}</span>
              <span class="text-xs text-slate-400 ml-2">• ${os.priority}</span>
              <h3 class="font-semibold text-base mt-0.5">${os.team}</h3>
            </div>
            <button type="button" onclick="handleDelete('${os.id}')" class="text-xs text-slate-500 hover:text-red-400 cursor-pointer">Excluir</button>
          </div>
          ${os.desc ? `<p class="text-xs text-slate-300">${os.desc}</p>` : ''}
          ${os.executionNote ? `<p class="text-xs text-amber-300/90">Info do responsável: ${os.executionNote}</p>` : ''}
          <div class="flex items-center justify-end pt-2 border-t border-slate-800">
            <select onchange="handleStatusChange('${os.id}', this.value)"
              class="text-xs font-medium px-2.5 py-1.5 rounded-lg border ${statusColorClass}">
              ${STATUS_OPTIONS.map(st => `<option value="${st}" ${os.status === st ? 'selected' : ''}>${st}</option>`).join('')}
            </select>
          </div>
        </div>
      `;
    }).join('');

    return `<div class="space-y-3">${dayHeader}${dayCards}</div>`;
  }).join('');
}

let isRendering = false;
let pendingRender = false;

async function render({ force = false } = {}) {
  if (isRendering) {
    pendingRender = true;
    return;
  }

  const activeTag = document.activeElement ? document.activeElement.tagName : '';
  if (!force && (activeTag === 'INPUT' || activeTag === 'TEXTAREA')) {
    pendingRender = true;
    return;
  }

  isRendering = true;
  try {
    await renderNow();
  } finally {
    isRendering = false;
    if (pendingRender) {
      pendingRender = false;
      setTimeout(() => render(), 200);
    }
  }
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!AuthService.isAdmin()) return;

  const numberInput = document.getElementById('os-number');
  const teamInput = document.getElementById('os-team');
  const priorityInput = document.getElementById('os-priority');
  const descInput = document.getElementById('os-desc');

  try {
    await StorageService.add({
      id: crypto.randomUUID(),
      number: numberInput.value.trim(),
      team: teamInput.value.trim(),
      priority: priorityInput.value,
      desc: descInput.value.trim(),
      status: 'Entregue',
      executionNote: '',
      createdAt: new Date().toISOString()
    });

    numberInput.value = '';
    descInput.value = '';
    numberInput.focus();
    await render({ force: true });
    showToast('OS entregue e registrada com sucesso.', 'success');
  } catch (err) {
    console.error(err);
    showToast('Erro ao salvar OS no banco de dados.', 'error');
  }
});

window.handleExecutionSave = async (id) => {
  const allOrders = await StorageService.getAll();
  const currentOs = allOrders.find(o => o.id === id);
  if (!currentOs) return;

  const statusEl = document.getElementById(`status-${id}`);
  const noteEl = document.getElementById(`note-${id}`);

  const requestedStatus = statusEl ? statusEl.value : currentOs.status;
  const allowedStatuses = getOperationalAllowedStatuses(currentOs.status);
  const isAllowed = allowedStatuses.some(
    st => normalizeText(st) === normalizeText(requestedStatus)
  );
  const finalStatus = isAllowed ? requestedStatus : currentOs.status;

  try {
    await StorageService.updateExecution(id, {
      status: finalStatus,
      executionNote: noteEl ? noteEl.value.trim() : ''
    });

    await render({ force: true });
    showToast('Informações salvas!', 'success');
  } catch (err) {
    console.error(err);
    showToast('Erro ao salvar informações.', 'error');
  }
};

window.handleStatusChange = async (id, status) => {
  try {
    await StorageService.updateStatus(id, status);
    await render({ force: true });
    showToast(`Status atualizado para "${status}".`, 'success');
  } catch (err) {
    console.error(err);
    showToast('Erro ao atualizar status.', 'error');
  }
};

window.handleDelete = async (id) => {
  if (!AuthService.isAdmin()) return;
  if (confirm('Remover esta OS do controle?')) {
    try {
      await StorageService.remove(id);
      await render({ force: true });
      showToast('OS removida do controle.', 'info');
    } catch (err) {
      console.error(err);
      showToast('Erro ao remover OS.', 'error');
    }
  }
};

btnWhatsapp.addEventListener('click', async () => {
  if (!AuthService.isAdmin()) return;
  const orders = await StorageService.getAll();
  const completedCount = orders.filter(o => isCompletedStatus(o.status)).length;
  const deliveredCount = orders.filter(o => isDeliveredOrDoneStatus(o.status)).length;
  const pending = orders.filter(o => !isDeliveredOrDoneStatus(o.status));

  const byPerson = orders.reduce((acc, os) => {
    const person = (os.team || 'Sem responsável').trim();
    if (!acc[person]) acc[person] = { open: [], done: [] };
    if (isDeliveredOrDoneStatus(os.status)) {
      acc[person].done.push(os);
    } else {
      acc[person].open.push(os);
    }
    return acc;
  }, {});

  const peopleWithOpen = Object.entries(byPerson).filter(([, g]) => g.open.length > 0);
  const peopleAllDone = Object.entries(byPerson)
    .filter(([, g]) => g.open.length === 0 && g.done.length > 0)
    .map(([person]) => person);

  let msg = `*RESUMO OPERACIONAL DE OS (${new Date().toLocaleDateString('pt-BR')})*\n`;
  msg += `Total: ${orders.length} | Concluídas: ${completedCount} | Entregues/Concluídas: ${deliveredCount} | Em aberto: ${pending.length}\n\n`;

  msg += `*Quem ainda não entregou / tem pendência:*\n`;
  if (peopleWithOpen.length === 0) {
    msg += `- Nenhuma OS pendente de entrega/conclusão.\n`;
  } else {
    peopleWithOpen.forEach(([person, group]) => {
      const items = group.open
        .map(o => {
          const note = o.executionNote ? ` (${o.executionNote})` : '';
          return `${o.number} [${o.status}]${note}`;
        })
        .join(', ');
      msg += `- *${person}*: ${items}\n`;
    });
  }

  if (peopleAllDone.length > 0) {
    msg += `\n*Parabéns — OS entregues/concluídas sem pendências:*\n`;
    msg += `- ${peopleAllDone.join(', ')}\n`;
  }

  if (pending.length > 0) {
    msg += `\n*Acompanhamento / Pendências:*\n`;
    pending.forEach(o => {
      const extra = o.executionNote ? ` — _${o.executionNote}_` : '';
      msg += `- *${o.number}* (${o.team}): ${o.status}${extra}\n`;
    });
  }

  try {
    await navigator.clipboard.writeText(msg);
    showToast('Resumo copiado! Agora é só colar no WhatsApp.', 'success');
  } catch (err) {
    console.error('Erro ao copiar resumo:', err);
    showToast('Não foi possível copiar automaticamente.', 'error');
  }
});

btnCsv.addEventListener('click', async () => {
  if (!AuthService.isAdmin()) return;
  const orders = await StorageService.getAll();
  const header = 'OS;Responsavel;Tipo;Descricao;Status;Info_Responsavel\n';
  const rows = orders.map(o =>
    `${o.number};${o.team};${o.priority};${o.desc || ''};${o.status};${o.executionNote || ''}`
  ).join('\n');
  const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `controle_os_${new Date().toISOString().slice(0,10)}.csv`;
  link.click();
  showToast('Planilha CSV exportada.', 'success');
});

searchInput.addEventListener('input', () => render({ force: true }));
searchInput.addEventListener('focusout', () => {
  if (pendingRender) {
    pendingRender = false;
    render();
  }
});
filterStatus.addEventListener('change', () => render({ force: true }));

let realtimeChannel = null;

function subscribeRealtimeUpdates() {
  if (realtimeChannel || typeof db === 'undefined') return;

  realtimeChannel = db
    .channel('ordens_servico-realtime')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'ordens_servico'
      },
      async () => {
        if (!AuthService.getUser()) return;
        await render();
      }
    )
    .subscribe();
}

async function initApp() {
  const minSplashTime = new Promise(resolve => setTimeout(resolve, 1200));
  try {
    await Promise.all([syncAuthView(), minSplashTime]);
    startFifteenHourScheduler();
  } finally {
    hideLoading(true);
  }
}

initApp();