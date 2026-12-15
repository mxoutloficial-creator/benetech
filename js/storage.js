const SUPABASE_URL = 'https://yjazofujwgghgrnrpjug.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7BtC5V341AwpBzSSFz92Hg_IRZe85cN';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const TABLE_NAME = 'ordens_servico';

const CACHE_KEY = 'benetech_os_cache_v1';
const QUEUE_KEY = 'benetech_os_queue_v1';

function notifyNetworkBadge() {
  if (typeof window.updateNetworkStatusBadge === 'function') {
    window.updateNetworkStatusBadge();
  }
}

function mapRowToOrder(row) {
  return {
    id: row.id,
    number: row.number,
    team: row.team,
    priority: row.priority,
    desc: row.description || '',
    status: row.status,
    executionNote: row.execution_note || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function readCachedOrders() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Erro ao ler cache local de OS:', err);
    return [];
  }
}

function writeCachedOrders(orders) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(orders));
  } catch (err) {
    console.error('Erro ao salvar cache local de OS:', err);
  }
}

function readQueue() {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Erro ao ler fila offline:', err);
    return [];
  }
}

function writeQueue(queue) {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
    notifyNetworkBadge();
  } catch (err) {
    console.error('Erro ao salvar fila offline:', err);
  }
}

function compactQueue(queue) {
  const result = [];
  const indexById = new Map();

  for (const op of queue) {
    if (!op || !op.id) {
      result.push(op);
      continue;
    }

    const existingIdx = indexById.get(op.id);
    if (existingIdx === undefined) {
      indexById.set(op.id, result.length);
      result.push(op);
      continue;
    }

    const prev = result[existingIdx];

    if (op.type === 'REMOVE') {
      if (prev.type === 'ADD') {
        result[existingIdx] = null;
        indexById.delete(op.id);
      } else {
        result[existingIdx] = op;
      }
      continue;
    }

    if (prev.type === 'ADD' && (op.type === 'UPDATE_STATUS' || op.type === 'UPDATE_EXECUTION')) {
      result[existingIdx] = {
        ...prev,
        payload: {
          ...prev.payload,
          status: op.status ?? prev.payload.status,
          execution_note: op.executionNote !== undefined ? op.executionNote : prev.payload.execution_note,
          updated_at: op.updatedAt || new Date().toISOString()
        }
      };
      continue;
    }

    if (
      (prev.type === 'UPDATE_STATUS' || prev.type === 'UPDATE_EXECUTION') &&
      (op.type === 'UPDATE_STATUS' || op.type === 'UPDATE_EXECUTION')
    ) {
      result[existingIdx] = {
        type: 'UPDATE_EXECUTION',
        id: op.id,
        status: op.status ?? prev.status,
        executionNote: op.executionNote !== undefined ? op.executionNote : (prev.executionNote ?? ''),
        updatedAt: op.updatedAt || new Date().toISOString(),
        queuedAt: op.queuedAt || prev.queuedAt
      };
      continue;
    }

    result[existingIdx] = op;
  }

  return result.filter(Boolean);
}

function enqueueOperation(op) {
  const queue = readQueue();
  queue.push({
    ...op,
    queuedAt: new Date().toISOString()
  });
  writeQueue(compactQueue(queue));
}

function isNetworkError(err) {
  if (!navigator.onLine) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('fetch')
  );
}

async function applyOperationToSupabase(op) {
  if (op.type === 'ADD') {
    const { error } = await db.from(TABLE_NAME).insert(op.payload);
    if (error) throw error;
    return;
  }

  if (op.type === 'UPDATE_STATUS') {
    const { error } = await db
      .from(TABLE_NAME)
      .update({
        status: op.status,
        updated_at: op.updatedAt || new Date().toISOString()
      })
      .eq('id', op.id);
    if (error) throw error;
    return;
  }

  if (op.type === 'UPDATE_EXECUTION') {
    const { error } = await db
      .from(TABLE_NAME)
      .update({
        status: op.status,
        execution_note: op.executionNote,
        updated_at: op.updatedAt || new Date().toISOString()
      })
      .eq('id', op.id);
    if (error) throw error;
    return;
  }

  if (op.type === 'REMOVE') {
    const { error } = await db.from(TABLE_NAME).delete().eq('id', op.id);
    if (error) throw error;
  }
}

let isFlushingQueue = false;

async function flushOfflineQueue() {
  if (isFlushingQueue || !navigator.onLine) return;
  if (!(await AuthService.isAdmin())) return;

  const queue = compactQueue(readQueue());
  writeQueue(queue);
  if (queue.length === 0) return;

  isFlushingQueue = true;
  const remaining = [];

  try {
    notifyNetworkBadge();
    for (let i = 0; i < queue.length; i += 1) {
      const op = queue[i];
      try {
        await applyOperationToSupabase(op);
      } catch (err) {
        if (isNetworkError(err)) {
          remaining.push(op, ...queue.slice(i + 1));
          break;
        }
        console.error('Erro ao sincronizar operação offline:', op, err);
      }
    }
    writeQueue(remaining);
  } finally {
    isFlushingQueue = false;
    notifyNetworkBadge();
  }
}

window.addEventListener('online', async () => {
  notifyNetworkBadge();
  await flushOfflineQueue();
  if (typeof subscribeRealtimeUpdates === 'function') {
    subscribeRealtimeUpdates();
  }
  if (typeof render === 'function') {
    await render({ force: true });
  }
});

window.addEventListener('offline', () => {
  notifyNetworkBadge();
});

const StorageService = {
  getPendingQueueCount() {
    return readQueue().length;
  },

  async getAll() {
    if (!(await AuthService.isAdmin())) return [];

    if (!navigator.onLine) {
      return readCachedOrders();
    }

    await flushOfflineQueue();

    const { data, error } = await db
      .from(TABLE_NAME)
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar OS no Supabase:', error);
      const cached = readCachedOrders();
      return cached.length > 0 ? cached : [];
    }

    const mapped = (data || []).map(mapRowToOrder);
    writeCachedOrders(mapped);
    return mapped;
  },

  async add(order) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const nowIso = new Date().toISOString();
    const payload = {
      id: order.id,
      number: order.number,
      team: order.team,
      priority: order.priority,
      description: order.desc || '',
      status: order.status || 'Entregue',
      execution_note: order.executionNote || '',
      updated_at: nowIso
    };

    const optimisticOrder = {
      id: order.id,
      number: order.number,
      team: order.team,
      priority: order.priority,
      desc: order.desc || '',
      status: order.status || 'Entregue',
      executionNote: order.executionNote || '',
      createdAt: order.createdAt || nowIso,
      updatedAt: nowIso
    };

    if (!navigator.onLine) {
      const nextCache = [optimisticOrder, ...readCachedOrders()];
      writeCachedOrders(nextCache);
      enqueueOperation({ type: 'ADD', id: order.id, payload });
      return nextCache;
    }

    const { error } = await db.from(TABLE_NAME).insert(payload);
    if (error) {
      if (isNetworkError(error)) {
        const nextCache = [optimisticOrder, ...readCachedOrders()];
        writeCachedOrders(nextCache);
        enqueueOperation({ type: 'ADD', id: order.id, payload });
        return nextCache;
      }
      console.error('Erro ao cadastrar OS no Supabase:', error);
      throw error;
    }

    return this.getAll();
  },

  async updateStatus(id, newStatus) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const updatedAt = new Date().toISOString();
    const cached = readCachedOrders();
    const nextCache = cached.map(os =>
      os.id === id ? { ...os, status: newStatus, updatedAt } : os
    );

    if (!navigator.onLine) {
      writeCachedOrders(nextCache);
      enqueueOperation({ type: 'UPDATE_STATUS', id, status: newStatus, updatedAt });
      return nextCache;
    }

    const { error } = await db
      .from(TABLE_NAME)
      .update({
        status: newStatus,
        updated_at: updatedAt
      })
      .eq('id', id);

    if (error) {
      if (isNetworkError(error)) {
        writeCachedOrders(nextCache);
        enqueueOperation({ type: 'UPDATE_STATUS', id, status: newStatus, updatedAt });
        return nextCache;
      }
      console.error('Erro ao atualizar status no Supabase:', error);
      throw error;
    }

    writeCachedOrders(nextCache);
    return nextCache;
  },

  async updateExecution(id, { status, executionNote }) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const allOrders = navigator.onLine ? await this.getAll() : readCachedOrders();
    const currentOs = allOrders.find(os => os.id === id);
    if (!currentOs) return allOrders;

    const nextStatus = status ?? currentOs.status;
    const nextNote = executionNote !== undefined
      ? executionNote
      : (currentOs.executionNote || '');
    const updatedAt = new Date().toISOString();

    const nextCache = readCachedOrders().map(os =>
      os.id === id
        ? { ...os, status: nextStatus, executionNote: nextNote, updatedAt }
        : os
    );

    if (!navigator.onLine) {
      writeCachedOrders(nextCache);
      enqueueOperation({
        type: 'UPDATE_EXECUTION',
        id,
        status: nextStatus,
        executionNote: nextNote,
        updatedAt
      });
      return nextCache;
    }

    const { error } = await db
      .from(TABLE_NAME)
      .update({
        status: nextStatus,
        execution_note: nextNote,
        updated_at: updatedAt
      })
      .eq('id', id);

    if (error) {
      if (isNetworkError(error)) {
        writeCachedOrders(nextCache);
        enqueueOperation({
          type: 'UPDATE_EXECUTION',
          id,
          status: nextStatus,
          executionNote: nextNote,
          updatedAt
        });
        return nextCache;
      }
      console.error('Erro ao salvar observação/status no Supabase:', error);
      throw error;
    }

    writeCachedOrders(nextCache);
    return nextCache;
  },

  async remove(id) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const nextCache = readCachedOrders().filter(os => os.id !== id);

    if (!navigator.onLine) {
      writeCachedOrders(nextCache);
      enqueueOperation({ type: 'REMOVE', id });
      return nextCache;
    }

    const { error } = await db.from(TABLE_NAME).delete().eq('id', id);
    if (error) {
      if (isNetworkError(error)) {
        writeCachedOrders(nextCache);
        enqueueOperation({ type: 'REMOVE', id });
        return nextCache;
      }
      console.error('Erro ao excluir OS no Supabase:', error);
      throw error;
    }

    writeCachedOrders(nextCache);
    return nextCache;
  }
};