(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const node = (tag, value, className) => {
    const element = document.createElement(tag);
    if (value != null) element.textContent = value;
    if (className) element.className = className;
    return element;
  };
  const BUSY = new Set(['working', 'responding', 'composing', 'compacting', 'making_something', 'waiting_for_subagents']);
  const statuses = { running: 'Em execução', pending: 'Pendente', queued: 'Na fila', succeeded: 'Concluído', completed: 'Concluído',
    failed: 'Falhou', timed_out: 'Tempo esgotado', cancelled: 'Cancelado', canceled: 'Cancelado', skipped: 'Ignorado',
    working: 'Trabalhando', responding: 'Respondendo', composing: 'Redigindo', compacting: 'Organizando contexto',
    making_something: 'Criando', waiting_for_subagents: 'Aguardando subtarefas', needs_approval: 'Aguardando aprovação',
    waiting_for_user: 'Aguardando resposta', out_of_credits: 'Limite insuficiente', online: 'Online' };
  let workspace = null, replies = { messages: [] }, taskFilter = 'schedules', libraryFilter = 'all';
  let taskSignature = '', librarySignature = '', prefs = null, feedbackTimer;
  let spaces = null, spaceKind = 'goals', spacesBusy = false, spacesSignature = '';
  const expandedSpaces = new Set();
  const expanded = new Set();
  function formatTime(value) {
    if (!Number.isFinite(value)) return 'Horário desconhecido';
    return new Date(value).toLocaleString('pt-BR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
  function showFeedback(message) {
    clearTimeout(feedbackTimer);
    $('#workspace-feedback').textContent = message; $('#workspace-feedback').hidden = false;
    feedbackTimer = setTimeout(() => { $('#workspace-feedback').hidden = true; }, 6000);
  }
  function selectView(view, focus = false) {
    if (!['chat', 'tasks', 'spaces', 'library', 'settings'].includes(view)) return;
    const changed = document.body.dataset.view !== view;
    document.body.dataset.view = view;
    for (const tab of all('[role=tab]')) {
      const selected = tab.dataset.view === view;
      tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    }
    for (const panel of all('[role=tabpanel]')) panel.hidden = panel.id !== `panel-${view}`;
    if (changed) document.dispatchEvent(new CustomEvent('composer:view-change', { detail: view }));
    if (view === 'tasks') renderWorkspace();
    if (view === 'library') renderLibrary();
    if (view === 'settings') renderPreferences();
    if (view === 'spaces') {
      renderSpaces();
      if (changed && !spaces?.[spaceKind]?.fresh) void refreshSpaces();
    }
  }
  for (const tab of all('[role=tab]')) {
    tab.onclick = () => selectView(tab.dataset.view);
    tab.onkeydown = event => {
      const tabs = all('[role=tab]'), at = tabs.indexOf(tab);
      const target = event.key === 'ArrowRight' ? (at + 1) % tabs.length : event.key === 'ArrowLeft'
        ? (at + tabs.length - 1) % tabs.length : event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : -1;
      if (target >= 0) { event.preventDefault(); selectView(tabs[target].dataset.view, true); }
    };
  }
  function row(item, category) {
    const key = `${category}:${item.id}`;
    const details = node('details', null, 'task-row');
    details.open = expanded.has(key);
    details.addEventListener('toggle', () => {
      if (!details.isConnected) return;
      if (details.open) expanded.add(key); else expanded.delete(key);
    });
    const head = node('summary'), label = node('div', null, 'task-label');
    label.append(node('strong', item.title));
    const status = category === 'schedule' ? item.enabled ? 'Ativo' : 'Pausado' : statuses[item.status] || 'Estado desconhecido';
    const badge = node('span', status, 'status-pill');
    badge.dataset.status = category === 'schedule' ? item.enabled ? 'enabled' : 'paused' : item.status;
    label.append(badge);
    head.append(label);
    const time = category === 'schedule'
      ? item.nextRunAt ? `Próxima ${formatTime(item.nextRunAt)}` : item.enabled ? 'Próxima execução não informada' : 'Agendamento pausado'
      : formatTime(item.scheduledAt ?? item.at);
    head.append(node('small', time));
    details.append(head);
    const content = node('div', null, 'task-detail');
    if (item.summary) content.append(node('p', item.summary));
    if (item.error) content.append(node('p', item.error, 'task-error'));
    if (category === 'schedule') {
      content.append(node('p', item.heartbeat ? 'Monitoramento' : 'Agendamento'));
      if (item.timezone) content.append(node('p', `Fuso do agendamento：${item.timezone}；Horários exibidos no fuso local。`));
    }
    if (!content.childElementCount) content.append(node('p', 'Sem detalhes adicionais'));
    const open = node('button', 'Ver no Muse', 'text-button');
    open.onclick = () => openOfficial('chat');
    content.append(open); details.append(content);
    return details;
  }
  function renderWorkspace() {
    if (!workspace) return;
    const fresh = workspace.fresh;
    $('#workspace-updated').textContent = workspace.updatedAt ? `Atualizado em ${formatTime(workspace.updatedAt)}` : 'Aguardando primeira sincronização';
    $('#workspace-warning').hidden = fresh;
    $('#workspace-warning').textContent = !workspace.online ? 'Conexão indisponível。Tarefas podem continuar na nuvem。'
      : 'Dados aguardando sincronização，Os registros abaixo podem estar desatualizados。';
    const attention = workspace.agents.filter(agent => ['needs_approval', 'waiting_for_user', 'out_of_credits'].includes(agent.code));
    $('#attention').hidden = !fresh || !attention.length;
    $('#attention-text').textContent = attention.some(agent => agent.code === 'needs_approval') ? 'Há atividades que precisam de aprovação'
      : attention.some(agent => agent.code === 'out_of_credits') ? 'Muse limite de uso requer atenção' : 'Muse aguarda sua resposta';
    const activeRuns = workspace.runs.filter(run => run.status === 'running');
    const busyAgents = workspace.agents.filter(agent => BUSY.has(agent.code));
    const active = activeRuns.length + busyAgents.length;
    $('#task-count').hidden = !fresh || !(active || attention.length);
    $('#task-count').textContent = String(active || attention.length);
    $('#metric-running').textContent = fresh ? String(activeRuns.length) : '—';
    $('#metric-schedules').textContent = fresh ? String(workspace.schedules.filter(item => item.enabled).length) : '—';
    const dates = workspace.schedules.filter(item => item.enabled && item.nextRunAt).map(item => item.nextRunAt);
    const next = dates.length ? Math.min(...dates) : null;
    $('#metric-next').textContent = !fresh || !next ? '—' : next <= Date.now() ? 'A atualizar'
      : new Date(next).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    $('#task-scope').textContent = taskFilter === 'activities'
      ? `${workspace.activities.length} atividades recentes${workspace.activityFresh ? '' : ' · Aguardando sincronização'}`
      : `${workspace.runs.length} execuções recentes · Histórico parcial`;
    if (workspace.invalidSchedules) $('#task-scope').textContent += ` · ${workspace.invalidSchedules} agendamentos com erro`;
    let entries = taskFilter === 'schedules' ? workspace.schedules.map(item => ({ item, category: 'schedule' }))
      : taskFilter === 'runs' ? [...workspace.runs].sort((a, b) => (b.scheduledAt || 0) - (a.scheduledAt || 0)).map(item => ({ item, category: 'run' }))
      : taskFilter === 'activities' ? workspace.activities.map(item => ({ item, category: 'activity' }))
      : [...busyAgents.map(agent => ({ item: { id: agent.id, title: agent.title || 'Muse Atividade da conversa', status: agent.code }, category: 'agent' })),
        ...activeRuns.map(item => ({ item, category: 'run' }))];
    const query = $('#task-search').value.trim().toLocaleLowerCase();
    entries = entries.filter(({ item }) => [item.title, item.summary, item.error].some(value => value?.toLocaleLowerCase().includes(query)));
    const signature = JSON.stringify([taskFilter, query, entries, fresh, workspace.subagents, workspace.activityFresh]);
    if (signature === taskSignature) return;
    taskSignature = signature;
    const list = $('#task-list'); list.replaceChildren();
    if (taskFilter === 'running' && workspace.subagents > 0) list.append(node('p', `${workspace.subagents} subtarefas${fresh ? 'ativas' : '（última sincronização）'}`, 'muted'));
    if (!entries.length) list.append(node('p', query ? 'Nenhuma tarefa encontrada' : !workspace.updatedAt ? 'Aguardando sincronização'
      : taskFilter === 'running' ? fresh ? 'Nenhuma tarefa em execução observada' : 'Estado de execução desconhecido'
      : taskFilter === 'schedules' ? 'Sem agendamentos' : taskFilter === 'activities' && !workspace.activityFresh ? 'Atividades ainda não sincronizadas' : 'Sem registros', 'empty'));
    for (const entry of entries) list.append(row(entry.item, entry.category));
  }
  for (const button of all('[data-task-filter]')) button.onclick = () => {
    taskFilter = button.dataset.taskFilter;
    for (const item of all('[data-task-filter]')) item.setAttribute('aria-pressed', String(item === button));
    renderWorkspace();
  };
  $('#task-search').oninput = renderWorkspace;
  $('#refresh-workspace').onclick = async () => {
    const button = $('#refresh-workspace'); button.disabled = true;
    try {
      const result = await window.composer.refreshWorkspace();
      showFeedback(result?.ok ? 'Tarefas sincronizadas' : 'Não foi possível sincronizar，Verifique a conexão ou tente novamente');
    } catch { showFeedback('Falha na sincronização，Tente novamente mais tarde'); }
    finally { button.disabled = false; }
  };
  function renderSpaces() {
    const state = spaces?.[spaceKind];
    $('#spaces-title').textContent = spaceKind === 'goals' ? 'Metas' : 'Ideias';
    $('#spaces-status').parentElement.hidden = spaceKind !== 'goals';
    $('#spaces-updated').textContent = state?.updatedAt ? `Atualizado em ${formatTime(state.updatedAt)}` : 'Ainda não sincronizado';
    $('#spaces-warning').hidden = !!state?.fresh;
    $('#spaces-warning').textContent = spacesBusy ? 'Sincronizando…' : !state?.online ? 'Conexão indisponível，O conteúdo abaixo pode estar desatualizado。'
      : state.failed ? 'Falha na sincronização，Resultados anteriores mantidos。' : 'Conteúdo aguardando sincronização，Os registros abaixo podem estar desatualizados。';
    $('#spaces-scope').textContent = `${state?.rows.length ?? 0} itens carregados${state?.partial ? ' · Lista incompleta' : ''} · Histórico parcial`;
    const query = $('#spaces-search').value.trim().toLocaleLowerCase(), filter = $('#spaces-status').value;
    const entries = (state?.rows ?? []).filter(row =>
      (spaceKind !== 'goals' || filter === 'all' || (filter === 'completed' ? row.status === 'completed' : row.source === filter)) &&
      [row.title, row.summary, row.description, row.section].some(value => value?.toLocaleLowerCase().includes(query)));
    const signature = JSON.stringify([spaceKind, query, filter, entries, state?.updatedAt]);
    if (signature === spacesSignature) return;
    spacesSignature = signature;
    const list = $('#spaces-list'); list.replaceChildren();
    if (!entries.length) list.append(node('p', query || filter !== 'all' && spaceKind === 'goals' ? 'Nenhum conteúdo encontrado'
      : state?.updatedAt ? 'Sem conteúdo disponível' : 'Aguardando sincronização', 'empty'));
    for (const item of entries) {
      const kind = spaceKind, key = `${kind}:${item.id}`;
      const details = node('details', null, 'task-row');
      details.open = expandedSpaces.has(key);
      details.addEventListener('toggle', () => {
        if (details.isConnected) { if (details.open) expandedSpaces.add(key); else expandedSpaces.delete(key); }
      });
      const head = node('summary'), label = node('div', null, 'task-label');
      label.append(node('strong', item.title));
      if (kind === 'goals') {
        const status = { active: 'Em andamento', in_progress: 'Em andamento', completed: 'Concluído', paused: 'Pausado', archived: 'Arquivado' };
        label.append(node('span', status[item.status] || 'Estado não reconhecido', 'status-pill'));
      }
      head.append(label, node('small', kind === 'ideas' ? item.section || 'Ideias'
        : item.source === 'user_goal' ? 'Minhas metas' : item.source === 'assistant_tracking' ? 'Muse Acompanhamento' : 'Metas'));
      details.append(head);
      const content = node('div', null, 'task-detail');
      for (const value of [item.summary, item.description, item.prerequisite].filter(Boolean)) content.append(node('p', value));
      if (!content.childElementCount) content.append(node('p', 'Sem detalhes adicionais'));
      const discuss = node('button', 'Adicionar ao rascunho', 'text-button');
      discuss.onclick = () => {
        const context = [kind === 'goals' ? 'Quero conversar sobre esta meta：' : 'Quero conversar sobre esta ideia：',
          item.title, item.summary || item.description].filter(Boolean).join('\n');
        const result = window.museDraft.appendContext(context);
        if (result.ok) selectView('chat', true);
        else showFeedback(result.reason === 'length' ? 'Adicionar excederia 8000 caracteres，Rascunho preservado。' : 'Aguarde a entrada ou envio atual terminar，Rascunho preservado。');
      };
      content.append(discuss); details.append(content); list.append(details);
    }
  }
  async function refreshSpaces() {
    if (spacesBusy) return;
    spacesBusy = true; $('#refresh-spaces').disabled = true; renderSpaces();
    try {
      const result = await window.composer.refreshSpaces();
      if (!result?.ok) showFeedback('Parte do conteúdo não foi sincronizada，Verifique a conexão ou tente novamente。');
    } catch { showFeedback('Falha ao sincronizar metas e ideias。'); }
    finally { spacesBusy = false; $('#refresh-spaces').disabled = false; renderSpaces(); }
  }
  for (const button of all('[data-space-kind]')) button.onclick = () => {
    spaceKind = button.dataset.spaceKind;
    for (const item of all('[data-space-kind]')) item.setAttribute('aria-pressed', String(item === button));
    renderSpaces();
  };
  $('#spaces-search').oninput = renderSpaces;
  $('#spaces-status').onchange = renderSpaces;
  $('#refresh-spaces').onclick = refreshSpaces;
  $('#spaces-official').onclick = () => openOfficial(spaceKind);
  function renderLibrary() {
    const assets = replies.messages.flatMap(message => message.attachments.map(asset => ({ message, asset }))).reverse();
    $('#library-count').textContent = `Conversa atual · ${assets.length} anexos`;
    const query = $('#library-search').value.trim().toLocaleLowerCase();
    const selected = assets.filter(({ asset }) => (libraryFilter === 'all' || asset.kind === libraryFilter) && asset.name.toLocaleLowerCase().includes(query));
    const signature = JSON.stringify([libraryFilter, query, selected.map(({ message, asset }) => [message.id, asset])]);
    if (signature === librarySignature) return;
    librarySignature = signature;
    window.museAttachments.clear('library');
    const list = $('#library-list'); list.replaceChildren();
    if (!selected.length) list.append(node('p', assets.length ? 'Nenhum anexo encontrado' : 'Nenhum anexo recebido', 'empty'));
    for (const { message, asset } of selected) list.append(window.museAttachments.create(message, asset, 'library'));
  }
  $('#library-search').oninput = renderLibrary;
  for (const button of all('[data-library-filter]')) button.onclick = () => {
    libraryFilter = button.dataset.libraryFilter;
    for (const item of all('[data-library-filter]')) item.setAttribute('aria-pressed', String(item === button));
    renderLibrary();
  };
  async function openOfficial(key) {
    try { if (!(await window.composer.officialPage(key))?.ok) showFeedback('Não foi possível abrir Muse，Tente novamente mais tarde'); }
    catch { showFeedback('Não foi possível abrir Muse'); }
  }
  for (const button of all('[data-official]')) button.onclick = () => openOfficial(button.dataset.official);
  function renderPreferences() {
    if (!prefs) return;
    $('#notifications-enabled').checked = prefs.notifications;
    const quiet = prefs.quietUntil > Date.now();
    const remaining = prefs.quietUntil - Date.now();
    $('#quiet-duration').value = quiet ? remaining > 3600000 ? '28800000' : '3600000' : '0';
    $('#quiet-status').textContent = quiet ? `Silencioso até ${formatTime(prefs.quietUntil)}` : 'Modo silencioso desativado';
  }
  async function savePreferences(patch) {
    const controls = [$('#notifications-enabled'), $('#quiet-duration')];
    controls.forEach(control => { control.disabled = true; });
    try {
      const result = await window.composer.setPreferences(patch);
      if (result?.ok) prefs = result.value;
      else showFeedback('Não foi possível salvar as configurações');
    } catch { showFeedback('Não foi possível salvar as configurações'); }
    finally { controls.forEach(control => { control.disabled = false; }); renderPreferences(); }
  }
  $('#notifications-enabled').onchange = event => void savePreferences({ notifications: event.target.checked });
  $('#quiet-duration').onchange = event => {
    const duration = Number(event.target.value);
    void savePreferences({ quietUntil: duration ? Date.now() + duration : 0 });
  };
  function receiveWorkspace(value) { if (value) { workspace = value; renderWorkspace(); } }
  function receiveReplies(value) {
    if (value && (value.sessionId ?? null) === (window.museDraft?.sessionId() ?? null) &&
        (value.selection ?? 0) === (window.museDraft?.selection() ?? 0)) { replies = value; renderLibrary(); }
  }
  document.addEventListener('composer:session-change', () => { replies = { messages: [] }; renderLibrary(); });
  window.composer.onWorkspace(receiveWorkspace);
  function receiveSpaces(value) { if (value) { spaces = value; renderSpaces(); } }
  window.composer.onSpaces(receiveSpaces);
  window.composer.onReplies(receiveReplies);
  window.composer.onView(view => selectView(view));
  void window.composer.workspace().then(receiveWorkspace);
  void window.composer.spaces().then(receiveSpaces);
  void window.composer.replies().then(receiveReplies);
  void window.composer.preferences().then(value => { prefs = value; renderPreferences(); });
  window.lucide.createIcons();
})();
