const SUPABASE_URL = 'https://yjazofujwgghgrnrpjug.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_7BtC5V341AwpBzSSFz92Hg_IRZe85cN';

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const TABLE_NAME = 'ordens_servico';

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

const StorageService = {
  async getAll() {
    if (!(await AuthService.isAdmin())) return [];

    const { data, error } = await db
      .from(TABLE_NAME)
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao buscar OS no Supabase:', error);
      return [];
    }

    return (data || []).map(mapRowToOrder);
  },

  async add(order) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const payload = {
      id: order.id,
      number: order.number,
      team: order.team,
      priority: order.priority,
      description: order.desc || '',
      status: order.status || 'Entregue',
      execution_note: order.executionNote || '',
      updated_at: new Date().toISOString()
    };

    const { error } = await db.from(TABLE_NAME).insert(payload);
    if (error) {
      console.error('Erro ao cadastrar OS no Supabase:', error);
      throw error;
    }

    return this.getAll();
  },

  async updateStatus(id, newStatus) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const { error } = await db
      .from(TABLE_NAME)
      .update({
        status: newStatus,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) {
      console.error('Erro ao atualizar status no Supabase:', error);
      throw error;
    }

    return this.getAll();
  },

  async updateExecution(id, { status, executionNote }) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const allOrders = await this.getAll();
    const currentOs = allOrders.find(os => os.id === id);
    if (!currentOs) return allOrders;

    const nextStatus = status ?? currentOs.status;
    const nextNote = executionNote !== undefined
      ? executionNote
      : (currentOs.executionNote || '');

    const { error } = await db
      .from(TABLE_NAME)
      .update({
        status: nextStatus,
        execution_note: nextNote,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) {
      console.error('Erro ao salvar observação/status no Supabase:', error);
      throw error;
    }

    return this.getAll();
  },

  async remove(id) {
    if (!(await AuthService.isAdmin())) return this.getAll();

    const { error } = await db.from(TABLE_NAME).delete().eq('id', id);
    if (error) {
      console.error('Erro ao excluir OS no Supabase:', error);
      throw error;
    }

    return this.getAll();
  }
};