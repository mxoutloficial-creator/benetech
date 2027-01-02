/* ==========================================================================
   BLOCO 1 — ESTADO GLOBAL, REFERÊNCIAS DOM E NOTIFICAÇÕES VISUAIS
   ========================================================================== */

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

const STATUS_OPTIONS = ['Entregue', 'Aguardando', 'Pendente', 'Concluída'];

const STATUS_COLORS = {
  'Entregue': 'bg-slate-800 text-slate-200 border-slate-600',
  'Aguardando': 'bg-purple-950 text-purple-300 border-purple-700',
  'Pendente': 'bg-amber-950 text-amber-300 border-amber-700',
  'Concluída': 'bg-emerald-950 text-emerald-300 border-emerald-700'
};

const DEFAULT_STATUS_COLOR = 'bg-slate-800 text-slate-200 border-slate-600';

const REMINDER_HOUR = 15;
const REMINDER_MINUTE = 0;

let quickPeriodFilter = 'ALL'; // 'ALL' | 'TODAY' | 'YESTERDAY' | 'OPEN'
let loadingCount = 0;
let dashboardVisible = true;
let latestOrdersCache = [];
let statusChartInstance = null;
let teamChartInstance = null;
let lastChartsSignature = '';
let isSyncingSchedule = false;
let isRendering = false;
let pendingRender = false;
let realtimeChannel = null;

function showLoading(message = 'Bem vindo Ariany') {
  loadingCount += 1;
  if (loadingTextEl) {
    loadingTextEl.textContent = message || 'Bem vindo Ariany';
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

function getPendingOfflineCount() {
  if (typeof StorageService !== 'undefined' && typeof StorageService.getPendingQueueCount === 'function') {
    return StorageService.getPendingQueueCount();
  }
  try {
    const raw = localStorage.getItem('benetech_os_queue_v1');
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function ensureNetworkStatusBadge() {
  if (!loggedUserEl || document.getElementById('network-status-badge')) return;

  const badge = document.createElement('span');
  badge.id = 'network-status-badge';
  loggedUserEl.insertAdjacentElement('beforebegin', badge);
}

window.updateNetworkStatusBadge = function updateNetworkStatusBadge() {
  ensureNetworkStatusBadge();
  const badge = document.getElementById('network-status-badge');
  if (!badge) return;

  const isOnline = navigator.onLine;
  const pendingCount = getPendingOfflineCount();

  if (isOnline && pendingCount === 0) {
    badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-950/80 text-emerald-300 border border-emerald-700/70';
    badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>Online';
    return;
  }

  if (isOnline && pendingCount > 0) {
    badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-950/80 text-amber-300 border border-amber-700/70';
    badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse"></span>Sincronizando (${pendingCount})`;
    return;
  }

  const pendingLabel = pendingCount > 0
    ? `Offline • ${pendingCount} ${pendingCount === 1 ? 'pendente' : 'pendentes'}`
    : 'Offline';

  badge.className = 'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-amber-950/90 text-amber-300 border border-amber-600/80';
  badge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>${pendingLabel}`;
};

window.addEventListener('online', () => {
  window.updateNetworkStatusBadge();
});

window.addEventListener('offline', () => {
  window.updateNetworkStatusBadge();
  showToast('Sem internet: alterações serão salvas na fila offline.', 'info');
});

// Exibe a tela de carregamento logo no início e preenche a data atual
showLoading('Bem vindo Ariany');

document.getElementById('current-date').textContent = new Date().toLocaleDateString('pt-BR', {
  weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
});


/* ==========================================================================
   BLOCO 2 — NORMALIZAÇÃO, DATAS, AGRUPAMENTO E REGRAS DE STATUS
   ========================================================================== */

function escapeAttr(str) {
  return String(str || '').replace(/"/g, '&quot;');
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeTeamName(value) {
  const clean = String(value || '').replace(/\s+/g, ' ').trim();
  return clean || 'Sem responsável';
}

function isWeekday() {
  const day = new Date().getDay(); // 0 = Domingo ... 6 = Sábado
  return day >= 1 && day <= 5;
}

function getCurrentHour() {
  return new Date().getHours();
}

function isConcluidaUnlocked() {
  if (!isWeekday()) return true;
  return getCurrentHour() >= 14;
}

function getDefaultNewOrderStatus() {
  if (!isWeekday()) return 'Entregue';
  return getCurrentHour() >= 9 ? 'Aguardando' : 'Entregue';
}

function getEffectiveStatus(status) {
  const norm = normalizeText(status);
  if (norm === 'em execucao') {
    return 'Aguardando';
  }
  return status;
}

function renderStatusSelectOptions(currentStatus) {
  const unlocked = isConcluidaUnlocked();
  return STATUS_OPTIONS.map(st => {
    const isSelected = normalizeText(currentStatus) === normalizeText(st);
    const isLockedConcluida = normalizeText(st) === 'concluida' && !unlocked && !isSelected;
    const label = isLockedConcluida ? `${st} (14h)` : st;
    return `<option value="${st}" ${isSelected ? 'selected' : ''} ${isLockedConcluida ? 'disabled' : ''}>${label}</option>`;
  }).join('');
}

async function applyTimeBasedStatusRules(orders) {
  return orders;
}

function getExecutionNote(os) {
  return os.executionNote ?? os.execution_note ?? '';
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

function isDeliveredOrDoneStatus(status) {
  const norm = normalizeText(getEffectiveStatus(status));
  return norm === 'concluida' || norm === 'entregue';
}

function isCompletedStatus(status) {
  return normalizeText(getEffectiveStatus(status)) === 'concluida';
}

function getStatusColorClass(status) {
  const effective = getEffectiveStatus(status);
  if (STATUS_COLORS[effective]) return STATUS_COLORS[effective];

  const norm = normalizeText(effective);
  if (norm === 'concluida') return STATUS_COLORS['Concluída'];
  if (norm === 'aguardando') return STATUS_COLORS['Aguardando'];
  if (norm === 'pendente') return STATUS_COLORS['Pendente'];
  if (norm === 'entregue') return STATUS_COLORS['Entregue'];

  return DEFAULT_STATUS_COLOR;
}


/* ==========================================================================
   BLOCO 3 — DASHBOARD E GRÁFICOS (CHART.JS)
   ========================================================================== */

function ensureDashboardUI() {
  if (!kpisSection) return;

  if (!document.getElementById('btn-toggle-dashboard') && btnWhatsapp && btnWhatsapp.parentElement) {
    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'btn-toggle-dashboard';
    toggleBtn.type = 'button';
    toggleBtn.textContent = 'Dashboard';
    toggleBtn.className = 'px-3 py-1.5 text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 rounded-lg transition cursor-pointer';
    toggleBtn.addEventListener('click', () => {
      dashboardVisible = !dashboardVisible;
      const section = document.getElementById('dashboard-section');
      if (section) {
        section.classList.toggle('hidden', !dashboardVisible);
      }
      toggleBtn.classList.toggle('ring-1', dashboardVisible);
      toggleBtn.classList.toggle('ring-amber-400', dashboardVisible);
      if (dashboardVisible) {
        lastChartsSignature = '';
        renderDashboardCharts(latestOrdersCache);
      }
    });
    btnWhatsapp.insertAdjacentElement('beforebegin', toggleBtn);
  }

  if (!document.getElementById('dashboard-section')) {
    const section = document.createElement('section');
    section.id = 'dashboard-section';
    section.className = 'grid grid-cols-1 lg:grid-cols-2 gap-4';
    section.innerHTML = `
      <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3 min-w-0">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-300">Distribuição por Status</h2>
          <span id="dash-completion-rate" class="text-xs font-semibold text-emerald-400">0% concluídas</span>
        </div>
        <div class="relative h-60 w-full">
          <canvas id="chart-status"></canvas>
        </div>
      </div>

      <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3 min-w-0">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h2 class="text-xs font-bold uppercase tracking-wider text-slate-300">OS por Responsável / Equipe</h2>
          <span class="text-xs text-slate-400">Em aberto vs. Entregues/Concluídas</span>
        </div>
        <div class="relative h-64 w-full">
          <canvas id="chart-team"></canvas>
        </div>
      </div>
    `;
    kpisSection.insertAdjacentElement('afterend', section);
  }

  const section = document.getElementById('dashboard-section');
  if (section) {
    section.classList.toggle('hidden', !dashboardVisible);
  }
}

function renderDashboardCharts(orders) {
  ensureDashboardUI();

  const completionEl = document.getElementById('dash-completion-rate');
  if (completionEl) {
    const total = orders.length;
    const done = orders.filter(o => isDeliveredOrDoneStatus(o.status)).length;
    const rate = total > 0 ? Math.round((done / total) * 100) : 0;
    completionEl.textContent = `${rate}% entregues/concluídas`;
  }

  if (typeof Chart === 'undefined' || !dashboardVisible) return;

  const statusCanvas = document.getElementById('chart-status');
  const teamCanvas = document.getElementById('chart-team');
  if (!statusCanvas || !teamCanvas) return;

  const statusCounts = STATUS_OPTIONS.map(st =>
    orders.filter(o => normalizeText(getEffectiveStatus(o.status)) === normalizeText(st)).length
  );

  const teamMap = orders.reduce((acc, os) => {
    const displayTeam = normalizeTeamName(os.team);
    const key = normalizeText(displayTeam);
    if (!acc[key]) acc[key] = { label: displayTeam, open: 0, done: 0 };
    if (isDeliveredOrDoneStatus(os.status)) {
      acc[key].done += 1;
    } else {
      acc[key].open += 1;
    }
    return acc;
  }, {});

  const teamEntries = Object.values(teamMap);
  const teamLabels = teamEntries.map(t => t.label);
  const teamOpenData = teamEntries.map(t => t.open);
  const teamDoneData = teamEntries.map(t => t.done);

  const signature = JSON.stringify({
    statusCounts,
    teamLabels,
    teamOpenData,
    teamDoneData,
    narrow: window.innerWidth < 640
  });

  if (signature === lastChartsSignature && statusChartInstance && teamChartInstance) {
    return;
  }
  lastChartsSignature = signature;

  const isNarrow = window.innerWidth < 640;

  if (statusChartInstance) {
    statusChartInstance.destroy();
    statusChartInstance = null;
  }
  if (teamChartInstance) {
    teamChartInstance.destroy();
    teamChartInstance = null;
  }

  statusChartInstance = new Chart(statusCanvas, {
    type: 'doughnut',
    data: {
      labels: STATUS_OPTIONS,
      datasets: [{
        data: statusCounts,
        backgroundColor: ['#475569', '#9333ea', '#d97706', '#059669'],
        borderColor: '#0f172a',
        borderWidth: 2
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: isNarrow ? 'bottom' : 'right',
          labels: {
            color: '#cbd5e1',
            font: { size: isNarrow ? 10 : 11 },
            boxWidth: 12,
            padding: 10
          }
        }
      }
    }
  });

  const centerBarsPlugin = {
    id: 'centerBarsPlugin',
    afterDatasetsDraw(chart) {
      const { ctx, scales } = chart;
      const xScale = scales.x;
      const yScale = scales.y;
      if (!xScale || !yScale) return;

      const count = Math.max(1, teamLabels.length);
      const barWidth = isNarrow ? Math.min(24, Math.max(14, Math.floor(140 / count))) : 32;
      const gap = isNarrow ? 4 : 8;
      const radius = 6;

      function drawRoundedBar(x, y, width, height, color) {
        if (height <= 0) return;
        const r = Math.min(radius, height / 2, width / 2);
        ctx.save();
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y + height);
        ctx.lineTo(x, y + r);
        ctx.quadraticCurveTo(x, y, x + r, y);
        ctx.lineTo(x + width - r, y);
        ctx.quadraticCurveTo(x + width, y, x + width, y + r);
        ctx.lineTo(x + width, y + height);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      const baseY = yScale.getPixelForValue(0);

      teamLabels.forEach((_, idx) => {
        const centerX = xScale.getPixelForValue(idx);
        const openVal = teamOpenData[idx] || 0;
        const doneVal = teamDoneData[idx] || 0;

        const hasOpen = openVal > 0;
        const hasDone = doneVal > 0;

        if (hasOpen && hasDone) {
          const openY = yScale.getPixelForValue(openVal);
          const doneY = yScale.getPixelForValue(doneVal);
          drawRoundedBar(centerX - barWidth - gap / 2, openY, barWidth, baseY - openY, '#f59e0b');
          drawRoundedBar(centerX + gap / 2, doneY, barWidth, baseY - doneY, '#10b981');
        } else if (hasOpen) {
          const openY = yScale.getPixelForValue(openVal);
          drawRoundedBar(centerX - barWidth / 2, openY, barWidth, baseY - openY, '#f59e0b');
        } else if (hasDone) {
          const doneY = yScale.getPixelForValue(doneVal);
          drawRoundedBar(centerX - barWidth / 2, doneY, barWidth, baseY - doneY, '#10b981');
        }
      });
    }
  };

  teamChartInstance = new Chart(teamCanvas, {
    type: 'bar',
    data: {
      labels: teamLabels,
      datasets: [
        {
          label: 'Em aberto',
          data: teamOpenData.map(() => 0),
          backgroundColor: '#f59e0b',
          borderWidth: 0
        },
        {
          label: 'Entregues/Concluídas',
          data: teamDoneData.map(() => 0),
          backgroundColor: '#10b981',
          borderWidth: 0
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: {
          offset: true,
          ticks: {
            color: '#cbd5e1',
            font: { size: isNarrow ? 10 : 11 },
            maxRotation: isNarrow ? 25 : 15,
            minRotation: 0,
            autoSkip: false,
            padding: 4
          },
          grid: { color: '#1e293b' }
        },
        y: {
          beginAtZero: true,
          suggestedMax: Math.max(1, ...teamOpenData, ...teamDoneData),
          ticks: { color: '#cbd5e1', stepSize: 1, font: { size: isNarrow ? 10 : 11 } },
          grid: { color: '#1e293b' }
        }
      },
      plugins: {
        legend: {
          align: 'center',
          labels: {
            color: '#cbd5e1',
            font: { size: isNarrow ? 10 : 11 },
            boxWidth: 12,
            padding: 10
          }
        },
        tooltip: {
          callbacks: {
            label(ctx) {
              const idx = ctx.dataIndex;
              const val = ctx.datasetIndex === 0 ? (teamOpenData[idx] || 0) : (teamDoneData[idx] || 0);
              return `${ctx.dataset.label}: ${val}`;
            }
          }
        }
      }
    },
    plugins: [centerBarsPlugin]
  });
}

window.addEventListener('resize', () => {
  if (dashboardVisible && latestOrdersCache.length > 0) {
    renderDashboardCharts(latestOrdersCache);
  }
});


/* ==========================================================================
   BLOCO 4 — FILTROS RÁPIDOS E AVISOS AGENDADOS DAS 15H
   ========================================================================== */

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
  const user = await AuthService.getUser();
  if (!user || !(await AuthService.isAdmin())) return;

  const reminderKey = getTodayReminderKey();
  if (localStorage.getItem(reminderKey) === 'true') return;

  const rawOrders = await StorageService.getAll();
  const allOrders = await applyTimeBasedStatusRules(rawOrders);

  const byPerson = allOrders.reduce((acc, os) => {
    const person = normalizeTeamName(os.team);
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
      `Ainda não entregaram/concluíram: ${pendingPeople.join(' | ')}.`,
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
  setInterval(async () => {
    if (isSyncingSchedule) return;
    isSyncingSchedule = true;
    try {
      const now = new Date();
      if (isWeekday() && ((now.getHours() === 9 && now.getMinutes() === 0) || (now.getHours() === 14 && now.getMinutes() === 0))) {
        await render({ force: true });
      }
      if (now.getHours() === REMINDER_HOUR && now.getMinutes() === REMINDER_MINUTE) {
        await runFifteenHourNotices();
      }
    } finally {
      isSyncingSchedule = false;
    }
  }, 30000);
}


/* ==========================================================================
   BLOCO 5 — AUTENTICAÇÃO, RENDERIZAÇÃO E AÇÕES DE OS
   ========================================================================== */

async function syncAuthView() {
  const user = await AuthService.getUser();

  if (user && (await AuthService.isAdmin())) {
    loginView.classList.add('hidden');
    appView.classList.remove('hidden');

    loggedUserEl.textContent = `Gestão: ${user.name}`;
    ensureDashboardUI();
    ensureQuickFilterBar();
    window.updateNetworkStatusBadge();

    if (kpisSection) kpisSection.classList.remove('hidden');
    if (filtersSection) filtersSection.classList.remove('hidden');
    if (createSection) createSection.classList.remove('hidden');
    if (btnWhatsapp) btnWhatsapp.classList.remove('hidden');
    if (btnCsv) btnCsv.classList.remove('hidden');
    if (btnXlsx) btnXlsx.classList.remove('hidden');
    if (thAction) thAction.classList.remove('hidden');

    await renderNow();
    subscribeRealtimeUpdates();
  } else {
    if (user) {
      await AuthService.logout();
    }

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

  const result = await AuthService.login(userInput, passInput, '');

  if (result && result.ok && (await AuthService.isAdmin())) {
    loginForm.reset();
    loginError.classList.add('hidden');
    await syncAuthView();
  } else {
    if (result && result.ok) {
      await AuthService.logout();
    }
    loginError.textContent = result?.error || 'Acesso restrito à gestão.';
    loginError.classList.remove('hidden');
  }
});

btnLogout.addEventListener('click', async () => {
  await AuthService.logout();
  await syncAuthView();
});

async function renderNow() {
  const user = await AuthService.getUser();
  if (!user || !(await AuthService.isAdmin())) return;

  window.updateNetworkStatusBadge();

  const rawOrders = sortOrdersNewestFirst(await StorageService.getAll());
  const allOrders = await applyTimeBasedStatusRules(rawOrders);
  latestOrdersCache = allOrders;

  const uniqueTeams = [...new Set(allOrders.map(o => normalizeTeamName(o.team)).filter(Boolean))];
  const teamsListEl = document.getElementById('teams-list');
  if (teamsListEl) {
    teamsListEl.innerHTML = uniqueTeams.map(t => `<option value="${escapeAttr(t)}">`).join('');
  }

  const term = normalizeText(searchInput.value);
  const statusFilter = filterStatus.value;
  const todayKey = getTodayKey();
  const yesterdayKey = getYesterdayKey();

  document.getElementById('kpi-total').textContent = allOrders.length;
  document.getElementById('kpi-running').textContent = allOrders.filter(o => normalizeText(getEffectiveStatus(o.status)) === 'aguardando').length;
  document.getElementById('kpi-done').textContent = allOrders.filter(o => isCompletedStatus(o.status)).length;
  document.getElementById('kpi-pending').textContent = allOrders.filter(o => normalizeText(getEffectiveStatus(o.status)) === 'pendente').length;

  renderDashboardCharts(allOrders);

  const filtered = allOrders.filter(os => {
    const note = getExecutionNote(os);
    const effectiveStatus = getEffectiveStatus(os.status);
    const matchTerm = normalizeText(os.number).includes(term) ||
                      normalizeText(os.team).includes(term) ||
                      normalizeText(os.desc).includes(term) ||
                      normalizeText(note).includes(term);
    const matchStatus = statusFilter === 'ALL' || normalizeText(effectiveStatus) === normalizeText(statusFilter);

    const osDayKey = getDateKey(getOrderDateValue(os));
    let matchQuick = true;
    if (quickPeriodFilter === 'TODAY') matchQuick = osDayKey === todayKey;
    if (quickPeriodFilter === 'YESTERDAY') matchQuick = osDayKey === yesterdayKey;
    if (quickPeriodFilter === 'OPEN') matchQuick = !isDeliveredOrDoneStatus(effectiveStatus);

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
      const effectiveStatus = getEffectiveStatus(os.status);
      const statusColorClass = getStatusColorClass(effectiveStatus);
      const note = getExecutionNote(os);
      return `
        <tr class="hover:bg-slate-800/40 transition">
          <td class="p-3 font-bold text-amber-400">${os.number}</td>
          <td class="p-3 font-medium">${normalizeTeamName(os.team)}</td>
          <td class="p-3 text-xs text-slate-400">${os.priority}</td>
          <td class="p-3 text-slate-300">
            <div>${os.desc || '-'}</div>
            ${note ? `<div class="text-xs text-amber-300/90 mt-1">Obs: ${note}</div>` : ''}
          </td>
          <td class="p-3">
            <select onchange="handleStatusChange('${os.id}', this.value)"
              class="text-xs font-medium px-2.5 py-1 rounded-lg border ${statusColorClass} focus:outline-none">
              ${renderStatusSelectOptions(effectiveStatus)}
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
      const effectiveStatus = getEffectiveStatus(os.status);
      const statusColorClass = getStatusColorClass(effectiveStatus);
      const note = getExecutionNote(os);
      return `
        <div class="bg-slate-900 border border-slate-800 p-4 rounded-xl space-y-3">
          <div class="flex justify-between items-start">
            <div>
              <span class="text-sm font-bold text-amber-400">${os.number}</span>
              <span class="text-xs text-slate-400 ml-2">• ${os.priority}</span>
              <h3 class="font-semibold text-base mt-0.5">${normalizeTeamName(os.team)}</h3>
            </div>
            <button type="button" onclick="handleDelete('${os.id}')" class="text-xs text-slate-500 hover:text-red-400 cursor-pointer">Excluir</button>
          </div>
          ${os.desc ? `<p class="text-xs text-slate-300">${os.desc}</p>` : ''}
          ${note ? `<p class="text-xs text-amber-300/90">Obs: ${note}</p>` : ''}
          <div class="flex items-center justify-end pt-2 border-t border-slate-800">
            <select onchange="handleStatusChange('${os.id}', this.value)"
              class="text-base sm:text-xs font-medium px-2.5 py-1.5 rounded-lg border ${statusColorClass}">
              ${renderStatusSelectOptions(effectiveStatus)}
            </select>
          </div>
        </div>
      `;
    }).join('');

    return `<div class="space-y-3">${dayHeader}${dayCards}</div>`;
  }).join('');
}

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
  if (!(await AuthService.isAdmin())) return;

  const numberInput = document.getElementById('os-number');
  const teamInput = document.getElementById('os-team');
  const priorityInput = document.getElementById('os-priority');
  const descInput = document.getElementById('os-desc');
  const initialStatus = getDefaultNewOrderStatus();

  try {
    await StorageService.add({
      id: crypto.randomUUID(),
      number: numberInput.value.trim(),
      team: normalizeTeamName(teamInput.value),
      priority: priorityInput.value,
      desc: descInput.value.trim(),
      status: initialStatus,
      executionNote: '',
      createdAt: new Date().toISOString()
    });

    numberInput.value = '';
    descInput.value = '';
    numberInput.focus();
    await render({ force: true });
    showToast(`OS registrada como "${initialStatus}".`, 'success');
  } catch (err) {
    console.error(err);
    showToast('Erro ao salvar OS no banco de dados.', 'error');
  } finally {
    window.updateNetworkStatusBadge();
  }
});

window.handleStatusChange = async (id, status) => {
  if (!(await AuthService.isAdmin())) return;
  if (normalizeText(status) === 'concluida' && !isConcluidaUnlocked()) {
    showToast('A opção "Concluída" só libera a partir das 14h em dias de semana.', 'info');
    await render({ force: true });
    return;
  }

  try {
    await StorageService.updateStatus(id, status);
    await render({ force: true });
    showToast(`Status atualizado para "${status}".`, 'success');
  } catch (err) {
    console.error(err);
    showToast('Erro ao atualizar status.', 'error');
  } finally {
    window.updateNetworkStatusBadge();
  }
};

window.handleDelete = async (id) => {
  if (!(await AuthService.isAdmin())) return;
  if (confirm('Remover esta OS do controle?')) {
    try {
      await StorageService.remove(id);
      await render({ force: true });
      showToast('OS removida do controle.', 'info');
    } catch (err) {
      console.error(err);
      showToast('Erro ao remover OS.', 'error');
    } finally {
      window.updateNetworkStatusBadge();
    }
  }
};


/* ==========================================================================
   BLOCO 6 — EXPORTAÇÃO (WHATSAPP / CSV / EXCEL), REALTIME E INICIALIZAÇÃO
   ========================================================================== */

const filterDateInput = document.getElementById('filter-date');
const btnXlsx = document.getElementById('btn-xlsx');

const PATIO_SHEET_BY_WEEKDAY = [
  'DOMINGO',
  'SEGUNDA',
  'TERÇA',
  'QUARTA - Blendagem',
  'QUINTA - ENVIO',
  'SEXTA - Recebimento',
  'SÁBADO'
];

const PATIO_STATUS_ARGB = {
  concluida:  'FF92D050', // Verde - Executadas
  pendente:   'FFFF0000', // Vermelho - Não executadas
  aguardando: 'FFFFFF00', // Amarelo - Em andamento
  entregue:   'FF00B0F0'  // Azul - Entrega / desvio
};

const XLSX_STATUS_STYLES = {
  entregue:   { bg: 'FF1E293B', fg: 'FFE2E8F0' },
  aguardando: { bg: 'FF3B0764', fg: 'FFD8B4FE' },
  pendente:   { bg: 'FF451A03', fg: 'FFFCD34D' },
  concluida:  { bg: 'FF064E3B', fg: 'FF6EE7B7' }
};

function getPatioSheetName(targetDayKey) {
  const [y, m, d] = String(targetDayKey).split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1);
  return PATIO_SHEET_BY_WEEKDAY[dateObj.getDay()] || 'SEGUNDA';
}

function escapeCsvField(value) {
  const text = String(value ?? '').replace(/\r?\n/g, ' ');
  return `"${text.replace(/"/g, '""')}"`;
}

function escapeXmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(colIdx) {
  let n = colIdx;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function dateKeyToExcelSerial(targetDayKey) {
  const [y, m, d] = String(targetDayKey).split('-').map(Number);
  if (!y || !m || !d) return null;
  const utcDate = Date.UTC(y, m - 1, d);
  const excelEpoch = Date.UTC(1899, 11, 30);
  return Math.round((utcDate - excelEpoch) / 86400000);
}

function getLocalDateKey(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'sem-data';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getExportTargetDayKey() {
  if (filterDateInput && filterDateInput.value) {
    return filterDateInput.value;
  }
  if (quickPeriodFilter === 'YESTERDAY') {
    return getYesterdayKey();
  }
  return getLocalDateKey();
}

function buildDaySummary(orders, targetDayKey) {
  const statusFilter = filterStatus ? filterStatus.value : 'ALL';

  const dayOrders = orders.filter(o => {
    const sameDay = getDateKey(getOrderDateValue(o)) === targetDayKey;
    const matchStatus =
      !statusFilter ||
      statusFilter === 'ALL' ||
      normalizeText(getEffectiveStatus(o.status)) === normalizeText(statusFilter);
    return sameDay && matchStatus;
  });

  const completedCount = dayOrders.filter(o => isCompletedStatus(o.status)).length;
  const deliveredCount = dayOrders.filter(
    o => normalizeText(getEffectiveStatus(o.status)) === 'entregue'
  ).length;
  const openOrders = dayOrders.filter(o => !isDeliveredOrDoneStatus(o.status));

  const byPerson = dayOrders.reduce((acc, os) => {
    const person = normalizeTeamName(os.team);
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

  return {
    dayOrders,
    completedCount,
    deliveredCount,
    openOrders,
    peopleWithOpen,
    peopleAllDone
  };
}

function promptCsvDateFallback(orders, initialDateKey) {
  return new Promise((resolve) => {
    const existing = document.getElementById('csv-date-modal');
    if (existing) existing.remove();

    const availableDates = [...new Set(
      orders
        .map(o => getDateKey(getOrderDateValue(o)))
        .filter(k => k && k !== 'sem-data')
    )].sort((a, b) => b.localeCompare(a));

    const backdrop = document.createElement('div');
    backdrop.id = 'csv-date-modal';
    backdrop.className = 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4';

    const suggestionsHtml = availableDates.slice(0, 5).map(dateKey => `
      <button type="button" data-pick-date="${dateKey}"
        class="px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 cursor-pointer">
        ${formatDayLabel(dateKey)}
      </button>
    `).join('');

    backdrop.innerHTML = `
      <div class="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-5 shadow-2xl space-y-4">
        <div class="space-y-1">
          <h3 class="text-sm font-bold text-amber-400">Nenhuma OS em ${formatDayLabel(initialDateKey)}</h3>
          <p class="text-xs text-slate-300">Escolha outro dia para exportar:</p>
        </div>

        <input id="csv-fallback-date" type="date" value="${initialDateKey}"
          class="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400" />

        ${suggestionsHtml ? `
          <div class="space-y-1.5">
            <span class="block text-[11px] uppercase tracking-wider text-slate-400">Dias com OS recentes</span>
            <div class="flex flex-wrap gap-1.5">${suggestionsHtml}</div>
          </div>
        ` : ''}

        <div class="flex justify-end gap-2 pt-2">
          <button type="button" id="csv-fallback-cancel"
            class="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer">
            Cancelar
          </button>
          <button type="button" id="csv-fallback-confirm"
            class="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer">
            Exportar dia
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);

    const inputEl = backdrop.querySelector('#csv-fallback-date');

    const cleanup = (value) => {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      resolve(value);
    };

    const onKeyDown = (e) => {
      if (e.key === 'Escape') cleanup(null);
    };

    document.addEventListener('keydown', onKeyDown);
    backdrop.querySelector('#csv-fallback-cancel').addEventListener('click', () => cleanup(null));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) cleanup(null);
    });

    backdrop.querySelectorAll('[data-pick-date]').forEach(btn => {
      btn.addEventListener('click', () => cleanup(btn.dataset.pickDate));
    });

    backdrop.querySelector('#csv-fallback-confirm').addEventListener('click', () => {
      cleanup(inputEl.value || null);
    });
  });
}

function downloadOrdersCsv(dayOrders, targetDayKey) {
  const header = ['OS', 'Responsavel', 'Tipo', 'Descricao', 'Status', 'Observacao']
    .map(escapeCsvField)
    .join(';');

  const rows = dayOrders.map(o =>
    [
      o.number,
      normalizeTeamName(o.team),
      o.priority,
      o.desc || '',
      getEffectiveStatus(o.status),
      getExecutionNote(o)
    ]
      .map(escapeCsvField)
      .join(';')
  );

  const blob = new Blob(['\uFEFF' + [header, ...rows].join('\r\n')], {
    type: 'text/csv;charset=utf-8;'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `controle_os_${targetDayKey}.csv`;
  link.click();
  URL.revokeObjectURL(url);
  showToast(`Planilha CSV (${targetDayKey}) exportada.`, 'success');
}

function resolveSheetXmlPath(workbookXml, relsXml, sheetName) {
  const parser = new DOMParser();
  const wbDoc = parser.parseFromString(workbookXml, 'application/xml');
  const relsDoc = parser.parseFromString(relsXml, 'application/xml');

  const sheets = [...wbDoc.getElementsByTagName('sheet')];
  const targetSheet =
    sheets.find(s => s.getAttribute('name') === sheetName) ||
    sheets[1] ||
    sheets[0];

  if (!targetSheet) return null;

  const rId =
    targetSheet.getAttribute('r:id') ||
    targetSheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');

  const rels = [...relsDoc.getElementsByTagName('Relationship')];
  const rel = rels.find(r => r.getAttribute('Id') === rId);
  if (!rel) return null;

  const rawTarget = rel.getAttribute('Target').replace(/^\/+/, '');
  return rawTarget.startsWith('xl/') ? rawTarget : `xl/${rawTarget}`;
}

function ensureStyleForFill(stylesXml, argb) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(stylesXml, 'application/xml');
  const fillsEl = doc.getElementsByTagName('fills')[0];
  const cellXfsEl = doc.getElementsByTagName('cellXfs')[0];
  if (!fillsEl || !cellXfsEl) return { stylesXml, styleIndexMap: {} };

  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const existingFills = [...fillsEl.getElementsByTagName('fill')];
  let fillId = existingFills.findIndex(f => {
    const fg = f.getElementsByTagName('fgColor')[0];
    return fg && (fg.getAttribute('rgb') || '').toUpperCase() === argb.toUpperCase();
  });

  if (fillId === -1) {
    const fillEl = doc.createElementNS(ns, 'fill');
    const patternEl = doc.createElementNS(ns, 'patternFill');
    patternEl.setAttribute('patternType', 'solid');
    const fgEl = doc.createElementNS(ns, 'fgColor');
    fgEl.setAttribute('rgb', argb);
    const bgEl = doc.createElementNS(ns, 'bgColor');
    bgEl.setAttribute('indexed', '64');
    patternEl.appendChild(fgEl);
    patternEl.appendChild(bgEl);
    fillEl.appendChild(patternEl);
    fillsEl.appendChild(fillEl);
    fillId = existingFills.length;
    fillsEl.setAttribute('count', String(fillsEl.getElementsByTagName('fill').length));
  }

  const baseXf = cellXfsEl.getElementsByTagName('xf')[0];
  const newXf = baseXf ? baseXf.cloneNode(true) : doc.createElementNS(ns, 'xf');
  newXf.setAttribute('fillId', String(fillId));
  newXf.setAttribute('applyFill', '1');
  cellXfsEl.appendChild(newXf);
  const xfIndex = cellXfsEl.getElementsByTagName('xf').length - 1;
  cellXfsEl.setAttribute('count', String(xfIndex + 1));

  return {
    stylesXml: new XMLSerializer().serializeToString(doc),
    xfIndex
  };
}

function setXmlCellValue(doc, ns, rowEl, ref, value, { isNumber = false, isDate = false, styleIndex = null } = {}) {
  let cellEl = [...rowEl.getElementsByTagName('c')].find(c => c.getAttribute('r') === ref);
  if (!cellEl) {
    cellEl = doc.createElementNS(ns, 'c');
    cellEl.setAttribute('r', ref);
    rowEl.appendChild(cellEl);
  }

  if (styleIndex !== null && styleIndex !== undefined) {
    cellEl.setAttribute('s', String(styleIndex));
  }

  [...cellEl.childNodes].forEach(node => {
    if (node.nodeName !== 'f') cellEl.removeChild(node);
  });

  if (value === '' || value === null || value === undefined) {
    cellEl.removeAttribute('t');
    return;
  }

  if (isNumber || isDate) {
    cellEl.removeAttribute('t');
    const vEl = doc.createElementNS(ns, 'v');
    vEl.textContent = String(value);
    cellEl.appendChild(vEl);
  } else {
    cellEl.setAttribute('t', 'inlineStr');
    const isEl = doc.createElementNS(ns, 'is');
    const tEl = doc.createElementNS(ns, 't');
    tEl.textContent = String(value);
    isEl.appendChild(tEl);
    cellEl.appendChild(isEl);
  }
}

async function downloadOrdersXlsxFallback(summary, targetDayKey) {
  if (typeof ExcelJS === 'undefined') {
    showToast('Biblioteca ExcelJS não carregada.', 'error');
    return;
  }

  const {
    dayOrders,
    completedCount,
    deliveredCount,
    openOrders,
    peopleWithOpen
  } = summary;

  const wb = new ExcelJS.Workbook();
  wb.creator = 'BENETECH - Controle de OS';
  wb.created = new Date();

  const thinBorder = {
    top: { style: 'thin', color: { argb: 'FF334155' } },
    left: { style: 'thin', color: { argb: 'FF334155' } },
    bottom: { style: 'thin', color: { argb: 'FF334155' } },
    right: { style: 'thin', color: { argb: 'FF334155' } }
  };

  const wsResumo = wb.addWorksheet('Resumo Diário', { views: [{ showGridLines: true }] });
  wsResumo.mergeCells('A1:D1');
  const titleCell = wsResumo.getCell('A1');
  titleCell.value = `CONTROLE OPERACIONAL DE OS — ${formatDayLabel(targetDayKey)}`;
  titleCell.font = { bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  wsResumo.getRow(1).height = 28;

  const kpis = [
    ['Total do Dia', dayOrders.length, 'FF1E293B', 'FFF8FAFC'],
    ['Concluídas', completedCount, 'FF064E3B', 'FF6EE7B7'],
    ['Entregues', deliveredCount, 'FF1E3A8A', 'FF93C5FD'],
    ['Em Aberto', openOrders.length, 'FF451A03', 'FFFCD34D']
  ];

  kpis.forEach(([label, val, bg, fg], idx) => {
    const col = idx + 1;
    const lblCell = wsResumo.getCell(3, col);
    const valCell = wsResumo.getCell(4, col);
    lblCell.value = label;
    lblCell.font = { bold: true, size: 10, color: { argb: 'FFCBD5E1' } };
    lblCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    lblCell.alignment = { horizontal: 'center', vertical: 'middle' };
    lblCell.border = thinBorder;

    valCell.value = val;
    valCell.font = { bold: true, size: 16, color: { argb: fg } };
    valCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    valCell.alignment = { horizontal: 'center', vertical: 'middle' };
    valCell.border = thinBorder;
  });

  const pendHeader = wsResumo.getRow(7);
  pendHeader.values = ['Responsável / Equipe', 'Qtd. em Aberto', 'OS Pendentes', 'Observações'];
  pendHeader.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  pendHeader.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };

  let rowIdx = 8;
  if (peopleWithOpen.length === 0) {
    wsResumo.mergeCells(`A${rowIdx}:D${rowIdx}`);
    wsResumo.getCell(`A${rowIdx}`).value = 'Nenhuma OS pendente de entrega ou conclusão no dia.';
  } else {
    peopleWithOpen.forEach(([person, group]) => {
      const notes = group.open
        .map(o => (getExecutionNote(o) ? `${o.number}: ${getExecutionNote(o)}` : ''))
        .filter(Boolean)
        .join(' | ');
      const r = wsResumo.getRow(rowIdx);
      r.values = [person, group.open.length, group.open.map(o => o.number).join(', '), notes || '-'];
      r.eachCell(c => {
        c.border = thinBorder;
        c.alignment = { vertical: 'top', wrapText: true };
      });
      rowIdx += 1;
    });
  }
  wsResumo.columns = [{ width: 28 }, { width: 18 }, { width: 32 }, { width: 45 }];

  const wsOs = wb.addWorksheet('Ordens de Serviço', { views: [{ state: 'frozen', ySplit: 1 }] });
  wsOs.columns = [
    { header: 'OS', key: 'number', width: 14 },
    { header: 'Responsável / Equipe', key: 'team', width: 28 },
    { header: 'Tipo', key: 'priority', width: 16 },
    { header: 'Descrição', key: 'desc', width: 38 },
    { header: 'Status', key: 'status', width: 18 },
    { header: 'Observação', key: 'note', width: 36 }
  ];
  wsOs.autoFilter = 'A1:F1';

  dayOrders.forEach((o, i) => {
    const effectiveStatus = getEffectiveStatus(o.status);
    const style = XLSX_STATUS_STYLES[normalizeText(effectiveStatus)] || XLSX_STATUS_STYLES.entregue;
    const row = wsOs.addRow({
      number: o.number,
      team: normalizeTeamName(o.team),
      priority: o.priority,
      desc: o.desc || '-',
      status: effectiveStatus,
      note: getExecutionNote(o) || '-'
    });
    const zebraBg = i % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    row.eachCell((cell, colNumber) => {
      cell.border = thinBorder;
      cell.alignment = { vertical: 'middle', wrapText: true };
      if (colNumber === 5) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: style.bg } };
        cell.font = { bold: true, color: { argb: style.fg } };
        cell.alignment = { horizontal: 'center', vertical: 'middle' };
      } else {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraBg } };
        cell.font = { color: { argb: 'FF0F172A' } };
      }
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `controle_os_${targetDayKey}.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
  showToast(`Modelo indisponível: exportação genérica (${targetDayKey}) gerada.`, 'info');
}

async function downloadOrdersXlsx(summary, targetDayKey) {
  if (typeof JSZip === 'undefined') {
    await downloadOrdersXlsxFallback(summary, targetDayKey);
    return;
  }

  const sheetName = getPatioSheetName(targetDayKey);

  try {
    const response = await fetch('./assets/template-patio.xlsx');
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);

    const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
    const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
    const sheetPath = workbookXml && relsXml
      ? resolveSheetXmlPath(workbookXml, relsXml, sheetName)
      : null;

    if (!sheetPath || !zip.file(sheetPath)) {
      throw new Error(`Folha ${sheetName} não encontrada no ZIP.`);
    }

    const parser = new DOMParser();
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
    const sheetXml = await zip.file(sheetPath).async('string');
    const sheetDoc = parser.parseFromString(sheetXml, 'application/xml');

    const isWeekendSheet = sheetName === 'DOMINGO' || sheetName === 'SÁBADO';
    const colOs     = isWeekendSheet ? 1 : 2;
    const colDesc   = isWeekendSheet ? 2 : 3;
    const colTipo   = isWeekendSheet ? null : 4;
    const colEquipe = isWeekendSheet ? 3 : 5;
    const colMec    = isWeekendSheet ? 4 : 6;
    const colHr     = isWeekendSheet ? 5 : 7;

    // Registra estilos de preenchimento por status em xl/styles.xml sem alterar validações/fórmulas
    let stylesXml = await zip.file('xl/styles.xml')?.async('string');
    const statusStyleMap = {};
    if (stylesXml) {
      for (const [key, argb] of Object.entries(PATIO_STATUS_ARGB)) {
        const res = ensureStyleForFill(stylesXml, argb);
        stylesXml = res.stylesXml;
        statusStyleMap[key] = res.xfIndex;
      }
      zip.file('xl/styles.xml', stylesXml);
    }

    const rowMap = new Map();
    [...sheetDoc.getElementsByTagName('row')].forEach(r => {
      rowMap.set(Number(r.getAttribute('r')), r);
    });

    const getOrCreateRow = (rNum) => {
      if (rowMap.has(rNum)) return rowMap.get(rNum);
      const sheetData = sheetDoc.getElementsByTagName('sheetData')[0];
      const newRow = sheetDoc.createElementNS(ns, 'row');
      newRow.setAttribute('r', String(rNum));
      sheetData.appendChild(newRow);
      rowMap.set(rNum, newRow);
      return newRow;
    };

    if (sheetName === 'DOMINGO') {
      const serial = dateKeyToExcelSerial(targetDayKey);
      if (serial !== null) {
        const r6 = getOrCreateRow(6);
        setXmlCellValue(sheetDoc, ns, r6, 'A6', serial, { isDate: true });
      }
    }

    let rowIdx = 12;
    for (const os of summary.dayOrders) {
      const rEl = getOrCreateRow(rowIdx);
      const effectiveStatus = getEffectiveStatus(os.status);
      const normStatus = normalizeText(effectiveStatus);
      const note = getExecutionNote(os);
      const descText = note ? `${os.desc || ''} — Obs: ${note}`.trim() : (os.desc || '');

      const numericOs = Number(String(os.number).replace(/\D/g, ''));
      const osVal = Number.isFinite(numericOs) && numericOs > 0 ? numericOs : os.number;
      const osIsNum = typeof osVal === 'number';

      const osRef = `${colIndexToLetter(colOs)}${rowIdx}`;
      const descRef = `${colIndexToLetter(colDesc)}${rowIdx}`;
      const equipeRef = `${colIndexToLetter(colEquipe)}${rowIdx}`;
      const mecRef = `${colIndexToLetter(colMec)}${rowIdx}`;
      const hrRef = `${colIndexToLetter(colHr)}${rowIdx}`;

      setXmlCellValue(sheetDoc, ns, rEl, osRef, osVal, {
        isNumber: osIsNum,
        styleIndex: statusStyleMap[normStatus] ?? null
      });
      setXmlCellValue(sheetDoc, ns, rEl, descRef, descText);
      if (colTipo) {
        setXmlCellValue(sheetDoc, ns, rEl, `${colIndexToLetter(colTipo)}${rowIdx}`, os.priority || '');
      }
      setXmlCellValue(sheetDoc, ns, rEl, equipeRef, normalizeTeamName(os.team));

      const mecCell = [...rEl.getElementsByTagName('c')].find(c => c.getAttribute('r') === mecRef);
      if (!mecCell || !mecCell.getElementsByTagName('v')[0]) {
        setXmlCellValue(sheetDoc, ns, rEl, mecRef, 1, { isNumber: true });
      }
      const hrCell = [...rEl.getElementsByTagName('c')].find(c => c.getAttribute('r') === hrRef);
      if (!hrCell || !hrCell.getElementsByTagName('v')[0]) {
        setXmlCellValue(sheetDoc, ns, rEl, hrRef, 0, { isNumber: true });
      }

      rowIdx += 1;
    }

    zip.file(sheetPath, new XMLSerializer().serializeToString(sheetDoc));

    // Remove calcChain.xml para forçar recálculo limpo na abertura do Excel
    if (zip.file('xl/calcChain.xml')) {
      zip.remove('xl/calcChain.xml');
    }

    const outBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(outBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ATIVIDADES_${targetDayKey}_${sheetName}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Planilha do Pátio (${sheetName} • ${targetDayKey}) exportada.`, 'success');
  } catch (err) {
    console.warn('Falha na injeção ZIP do template-patio.xlsx, a usar fallback:', err);
    await downloadOrdersXlsxFallback(summary, targetDayKey);
  }
}

btnWhatsapp.addEventListener('click', async () => {
  if (!(await AuthService.isAdmin())) return;
  const rawOrders = await StorageService.getAll();
  const orders = await applyTimeBasedStatusRules(rawOrders);

  const targetDayKey = getExportTargetDayKey();
  const {
    dayOrders,
    completedCount,
    deliveredCount,
    openOrders,
    peopleWithOpen,
    peopleAllDone
  } = buildDaySummary(orders, targetDayKey);

  const labelDate = formatDayLabel(targetDayKey);
  let msg = `*RESUMO OPERACIONAL DE OS (${labelDate})*\n`;
  msg += `Total: ${dayOrders.length} | Concluídas: ${completedCount} | Entregues: ${deliveredCount} | Em aberto: ${openOrders.length}\n\n`;

  msg += `*Quem ainda não entregou / tem pendência:*\n`;
  if (peopleWithOpen.length === 0) {
    msg += `- Nenhuma OS pendente de entrega/conclusão.\n`;
  } else {
    peopleWithOpen.forEach(([person, group]) => {
      const items = group.open
        .map(o => {
          const note = getExecutionNote(o) ? ` (${getExecutionNote(o)})` : '';
          return `${o.number} [${getEffectiveStatus(o.status)}]${note}`;
        })
        .join(', ');
      msg += `- *${person}*: ${items}\n`;
    });
  }

  if (peopleAllDone.length > 0) {
    msg += `\n*Parabéns — OS entregues/concluídas sem pendências:*\n`;
    msg += `- ${peopleAllDone.join(', ')}\n`;
  }

  try {
    await navigator.clipboard.writeText(msg);
    showToast(`Resumo de ${labelDate} copiado!`, 'success');
  } catch (err) {
    console.error('Erro ao copiar resumo:', err);
    showToast('Não foi possível copiar automaticamente.', 'error');
  }
});

btnCsv.addEventListener('click', async (e) => {
  if (!(await AuthService.isAdmin())) return;
  const rawOrders = await StorageService.getAll();
  const orders = await applyTimeBasedStatusRules(rawOrders);

  let targetDayKey = getExportTargetDayKey();
  let { dayOrders } = buildDaySummary(orders, targetDayKey);

  const forceDatePicker = Boolean(e?.shiftKey);

  if (dayOrders.length === 0 || forceDatePicker) {
    const chosenDate = await promptCsvDateFallback(orders, targetDayKey);
    if (!chosenDate) return;

    targetDayKey = chosenDate;
    ({ dayOrders } = buildDaySummary(orders, targetDayKey));

    if (dayOrders.length === 0) {
      showToast(`Nenhuma OS encontrada em ${formatDayLabel(targetDayKey)}.`, 'info');
      return;
    }
  }

  downloadOrdersCsv(dayOrders, targetDayKey);
});

btnXlsx?.addEventListener('click', async (e) => {
  if (!(await AuthService.isAdmin())) return;
  const rawOrders = await StorageService.getAll();
  const orders = await applyTimeBasedStatusRules(rawOrders);

  let targetDayKey = getExportTargetDayKey();
  let summary = buildDaySummary(orders, targetDayKey);

  if (summary.dayOrders.length === 0 || Boolean(e?.shiftKey)) {
    const chosenDate = await promptCsvDateFallback(orders, targetDayKey);
    if (!chosenDate) return;

    targetDayKey = chosenDate;
    summary = buildDaySummary(orders, targetDayKey);

    if (summary.dayOrders.length === 0) {
      showToast(`Nenhuma OS encontrada em ${formatDayLabel(targetDayKey)}.`, 'info');
      return;
    }
  }

  await downloadOrdersXlsx(summary, targetDayKey);
});

if (filterDateInput) {
  filterDateInput.addEventListener('change', () => render({ force: true }));
}

searchInput.addEventListener('input', () => render({ force: true }));
searchInput.addEventListener('focusout', () => {
  if (pendingRender) {
    pendingRender = false;
    render();
  }
});
filterStatus.addEventListener('change', () => render({ force: true }));

function subscribeRealtimeUpdates() {
  if (realtimeChannel || typeof db === 'undefined' || !navigator.onLine) return;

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
        if (!(await AuthService.getUser()) || !(await AuthService.isAdmin())) return;
        await render();
      }
    )
    .subscribe();
}

async function initApp() {
  const minSplashTime = new Promise(resolve => setTimeout(resolve, 1200));
  try {
    window.updateNetworkStatusBadge();
    await Promise.all([syncAuthView(), minSplashTime]);
    startFifteenHourScheduler();
  } finally {
    hideLoading(true);
  }
}

initApp();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.error('Erro ao registrar Service Worker:', err);
    });
  });
}