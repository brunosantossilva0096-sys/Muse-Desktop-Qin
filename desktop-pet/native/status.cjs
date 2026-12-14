'use strict';
const BUSY = new Set(['working','responding','composing','compacting','making_something','waiting_for_subagents']);
const KNOWN = new Set([...BUSY,'online','needs_approval','waiting_for_user','out_of_credits']);
const TERMINAL = new Set(['succeeded','failed','cancelled','canceled','skipped','timed_out','completed']);
class NativeStatus {
  constructor() { this.reset('connecting'); }
  reset(phase) {
    this.phase = phase; this.pingAt = 0; this.pollAt = 0; this.primaryId = null;
    this.agents = new Map(); this.runs = new Map(); this.presentRunIds = new Set(); this.missingRuns = false;
    this.scheduleCount = 0; this.subagents = 0; this.nextRunAt = null;
    this.runCount = 0; this.runCodesKnown = true;
  }
  heartbeat(now = Date.now()) { this.pingAt = now; this.phase = 'connected'; }
  agent(payload, meta = {}) {
    if (!payload || typeof payload.agent_id !== 'string' || !payload.agent_id || payload.agent_id.length > 512) return;
    if (this.agents.size > 1024) { this.phase = 'unknown'; return; }
    if (!this.primaryId && meta.source === 'chat.subscribe' && payload.is_thread !== true) this.primaryId = payload.agent_id;
    const old = this.agents.get(payload.agent_id);
    if (Number.isSafeInteger(meta.seq) && old?.seq != null && meta.seq <= old.seq) return;
    this.agents.set(payload.agent_id, { code: KNOWN.has(payload.activity_code) ? payload.activity_code : 'unknown', seq: meta.seq });
  }
  polls({ runs, schedules, subagents }, now = Date.now()) {
    if (!Array.isArray(runs?.runs) || !Array.isArray(schedules?.schedules) || !Number.isSafeInteger(subagents?.active_count) || subagents.active_count < 0) throw new Error('status_schema_changed');
    const incoming = new Set(); this.runCodesKnown = true;
    for (const run of runs.runs) {
      if (typeof run.run_id !== 'string' || typeof run.status !== 'string') throw new Error('status_schema_changed');
      incoming.add(run.run_id);
      this.runs.set(run.run_id, run.status);
      if (!TERMINAL.has(run.status) && !['running','pending','queued'].includes(run.status)) this.runCodesKnown = false;
    }
    // Never silently erase a previously running job just because a capped
    // recent-history page no longer includes it.
    this.missingRuns = [...this.runs].some(([id, status]) => status === 'running' && !incoming.has(id));
    this.presentRunIds = incoming;
    for (const [id, status] of this.runs) if (!incoming.has(id) && TERMINAL.has(status)) this.runs.delete(id);
    if (this.runs.size > 2000) throw new Error('status_capacity');
    this.scheduleCount = schedules.schedules.filter(s => s.enabled === true).length;
    const dates = schedules.schedules.filter(s => s.enabled === true && Number.isFinite(s.next_run_at_utc))
      .map(s => s.next_run_at_utc < 1e12 ? s.next_run_at_utc * 1000 : s.next_run_at_utc).filter(t => t >= now);
    this.nextRunAt = dates.length ? Math.min(...dates) : null;
    this.subagents = subagents.active_count; this.runCount = runs.runs.length; this.pollAt = now;
  }
  view(now = Date.now()) {
    const codes = [...this.agents.values()].map(a => a.code);
    const base = { mode: 'native', variant: 'static', scope: 'Conversa principal, subtarefas e execuções recentes; histórico parcial',
      requiresApproval: codes.includes('needs_approval'), limited: codes.includes('out_of_credits'),
      schedules: this.scheduleCount, recentRuns: this.runCount,
      nextRunInSeconds: this.nextRunAt ? Math.max(0, Math.ceil((this.nextRunAt-now)/1000)) : null };
    const state = (kind, label, detail, variant = 'static') => ({ ...base, kind, label, detail, variant });
    if (this.phase === 'authorization_required') return state('login','Nova autorização necessária','Sessão local expirada; navegador não será aberto automaticamente');
    if (this.phase === 'identity_error') return state('unknown','Identidade do servidor precisa de verificação','Chave pública ou VM mudou; conexão interrompida');
    if (this.phase === 'suspended') return state('unknown','Aguardando sincronização após retomada','Estado antigo não exibido durante suspensão');
    if (this.phase !== 'connected' || !this.pingAt || now-this.pingAt > 45000 || now < this.pingAt) {
      return state('unknown',this.phase === 'connecting' ? 'Conectando diretamente' : 'Conexão direta interrompida','Tarefas podem continuar na nuvem');
    }
    const freshPoll = this.pollAt > 0 && now >= this.pollAt && now-this.pollAt < 35000;
    const activeRuns = freshPoll ? [...this.runs].filter(([id, status]) => this.presentRunIds.has(id) && status === 'running').length : 0;
    const busy = codes.some(code => BUSY.has(code));
    if (busy || activeRuns || (freshPoll && this.subagents > 0)) {
      const detail = activeRuns ? `Conexão direta: ${activeRuns} tarefas agendadas em execução` : 'Evento direto: atividade em execução detectada';
      return state('working', codes.includes('making_something') ? 'Criando' : 'Trabalhando', detail,
        codes.includes('making_something') ? 'making_something' : 'working');
    }
    if (codes.includes('needs_approval')) return state('approval','Precisa da sua aprovação','Evento direto: resolva no Muse');
    if (codes.includes('waiting_for_user')) return state('waiting','Aguardando sua resposta','Evento direto: atividade aguarda entrada');
    if (codes.includes('out_of_credits')) return state('limited','Limite de uso atingido','Evento direto: não indica conclusão bem-sucedida');
    if (!freshPoll || !this.primaryId || this.agents.get(this.primaryId)?.code !== 'online' ||
        codes.includes('unknown') || this.missingRuns || !this.runCodesKnown) {
      return state('syncing','Sincronizando estado das tarefas','Sem dados novos, não se presume inatividade');
    }
    const queued = [...this.runs.values()].some(s => ['pending','queued'].includes(s));
    if (queued) return state('waiting','Há tarefas aguardando execução',`Conexão direta: ${this.scheduleCount} agendamentos recorrentes`);
    return state('idle','Nenhuma tarefa em execução observada',`Conexão direta: ${this.scheduleCount} agendamentos recorrentes / registros recentes`, 'default');
  }
}
module.exports = { NativeStatus };
