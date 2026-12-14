'use strict';

const LABELS = Object.freeze({
  online: ['idle', 'Disponível', 'default'],
  responding: ['working', 'Respondendo', 'working'],
  composing: ['working', 'Preparando resposta', 'working'],
  working: ['working', 'Trabalhando', 'working'],
  compacting: ['working', 'Organizando contexto', 'working'],
  making_something: ['making', 'Criando', 'making_something'],
  waiting_for_subagents: ['working', 'Aguardando subagentes', 'working'],
  waiting_for_user: ['waiting', 'Aguardando sua resposta', 'static'],
  needs_approval: ['approval', 'Precisa da sua aprovação', 'static'],
  out_of_credits: ['limited', 'Limite de uso atingido', 'static'],
});

function model(kind, label, detail, extra = {}) {
  return { kind, label, detail, variant: 'static', scope: 'Muse Conversa acompanhada', ...extra };
}

function deriveState(sample, now = Date.now(), receivedAt = now) {
  if (!sample || !Number.isFinite(receivedAt) || now - receivedAt > 12000) {
    return model('unknown', 'Estado desconhecido', 'Monitoramento interrompido. Verifique no Muse.');
  }
  if (sample.suspended) return model('unknown', 'Aguardando nova sincronização', 'Computador retomado; estado anterior não é atual.');
  if (sample.error) return model('unknown', 'Falha na verificação da conexão', 'Desconexão não significa conclusão ou inatividade');
  if (!sample.sourceReady) return model('login', 'Entre no Muse primeiro', 'Use o botão abaixo para abrir a janela de login');
  if (!sample.connected) return model('disconnected', 'Conexão interrompida', 'Tarefas podem continuar na nuvem');
  if (!sample.pingOk || !Number.isFinite(sample.pingAt) || now - sample.pingAt > 45000 || sample.pingAt > now + 5000) {
    return model('unknown', 'Verificando conexão', 'Aguardando confirmação da conexão com a nuvem');
  }
  if (!sample.hasEvent && !sample.hasSnapshot) return model('syncing', 'Conectado · Aguardando estado', 'Estado atual ainda indisponível');
  const entry = typeof sample.code === 'string' && Object.hasOwn(LABELS, sample.code) ? LABELS[sample.code] : null;
  if (!entry) return model('unknown', 'Atividade desconhecida', 'Muse retornou um tipo de atividade não suportado');
  const [kind, label, variant] = entry;
  const detail = sample.hasEvent ? 'Atividade em tempo real · Somente conversa acompanhada'
    : 'Estado da página · Somente conversa acompanhada';
  return model(kind, label, detail, {
    variant,
    eventAt: Number.isFinite(sample.eventAt) ? sample.eventAt : null,
    subagents: Number.isInteger(sample.subagents) ? Math.max(0, Math.min(999, sample.subagents)) : 0,
  });
}

module.exports = { deriveState };
