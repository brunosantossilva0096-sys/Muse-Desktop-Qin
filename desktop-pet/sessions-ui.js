(() => {
  'use strict';
  const select = document.querySelector('#session-select'), status = document.querySelector('#session-status');
  let snapshot = { activeId: null, title: 'Conversa principal', ready: false, rows: [] }, signature = '', busy = false;
  function receive(value) {
    if (!value) return;
    const changed = snapshot.activeId !== value.activeId || (snapshot.selection ?? 0) !== (value.selection ?? 0);
    snapshot = value;
    if (changed) document.dispatchEvent(new CustomEvent('composer:session-change', { detail: value }));
    document.dispatchEvent(new CustomEvent('composer:session-state', { detail: value }));
    const nextSignature = JSON.stringify([value.activeId, value.rows]);
    if (nextSignature !== signature) {
      signature = nextSignature; select.replaceChildren();
      const main = document.createElement('option'); main.value = ''; main.textContent = 'Conversa principal'; select.append(main);
      const rows = value.rows.filter(row => row.thread && !row.primary && !row.archived);
      if (value.activeId && !rows.some(row => row.id === value.activeId))
        rows.push({ id: value.activeId, title: value.title || 'Conversa paralela atual (fora da lista)' });
      for (const row of rows) {
        const option = document.createElement('option'); option.value = row.id;
        option.textContent = row.title + (row.unread ? ` (${row.unread})` : ''); select.append(option);
      }
    }
    select.value = value.activeId ?? ''; select.title = value.title;
    document.querySelector('#main-conversation').setAttribute('aria-pressed', String(!value.activeId));
    document.querySelector('#parallel-conversation').setAttribute('aria-pressed', String(!!value.activeId));
    status.hidden = value.ready && value.fresh && !value.partial;
    status.textContent = value.restriction === 'approval' ? 'Conversa paralela precisa de aprovação. Resolva no Muse.'
      : value.restriction === 'limited' ? 'Limite da conversa paralela atingido. Verifique no Muse.'
      : value.restriction === 'unknown' ? 'Estado da conversa paralela desconhecido; envio indisponível.'
      : !value.ready ? value.phase === 'connecting' ? 'Conectando à conversa atual…' : 'Conversa indisponível. Sincronize respostas para reconectar.'
      : !value.fresh ? 'Lista de conversas precisa de atualização.' : value.partial ? 'Apenas parte das conversas é exibida.' : '';
    document.querySelector('#library-scope').textContent = `Anexos recentes: ${value.activeId ? 'Conversa paralela' : 'Conversa principal'}`;
  }
  async function refresh() {
    if (busy) return;
    const button = document.querySelector('#refresh-sessions');
    button.disabled = true;
    try {
      const result = await window.composer.refreshSessions();
      if (!result?.ok) { status.hidden = false; status.textContent = 'Lista indisponível. Atualize mais tarde.'; }
    } catch { status.hidden = false; status.textContent = 'Falha ao sincronizar conversas.'; }
    finally { button.disabled = false; }
  }
  select.onchange = async () => {
    const id = select.value || null;
    if (id === snapshot.activeId) return;
    if (!window.museDraft.beginSwitch()) { select.value = snapshot.activeId ?? ''; return; }
    busy = true; status.hidden = false; status.textContent = 'Trocando de conversa…';
    try {
      const result = await window.composer.selectSession(id);
      if (result?.session) receive(result.session);
      if (result?.ok) await window.draftFiles.sync();
      else {
        status.hidden = false;
        status.textContent = result?.reason === 'attachment_session_capacity'
          ? 'Há anexos em 8 conversas. Envie ou remova alguns antes de continuar.' : 'Troca incompleta. Atualize a lista e tente novamente.';
      }
    } catch { status.hidden = false; status.textContent = 'Falha na troca. Rascunho preservado.'; }
    finally { busy = false; select.value = snapshot.activeId ?? ''; window.museDraft.endSwitch(); }
  };
  document.querySelector('#main-conversation').onclick = () => { if (!select.disabled) { select.value = ''; void select.onchange(); } };
  document.querySelector('#parallel-conversation').onclick = async () => {
    if (select.disabled) return;
    await refresh();
    if (select.options.length <= 1) { status.hidden = false; status.textContent = 'Nenhuma conversa paralela disponível. Crie uma no Muse e atualize a lista.'; return; }
    select.focus(); if (typeof select.showPicker === 'function') { try { select.showPicker(); } catch {} }
    status.hidden = false; status.textContent = 'Selecione uma conversa paralela na lista acima.';
  };
  const createDialog = document.querySelector('#new-parallel-dialog');
  const createText = document.querySelector('#new-parallel-text');
  document.querySelector('#new-parallel').onclick = () => {
    if (!busy && !select.disabled) { createDialog.returnValue = ''; createDialog.showModal(); }
  };
  createDialog.addEventListener('close', async () => {
    if (createDialog.returnValue !== 'send' || !createText.value.trim() || !window.museDraft.beginSwitch()) return;
    busy = true; status.hidden = false; status.textContent = 'Criando conversa no Muse...';
    let result;
    try { result = await window.composer.createParallel(createText.value); }
    catch { result = { status: 'uncertain' }; }
    finally { busy = false; window.museDraft.endSwitch(); }
    if (result?.status === 'confirmed') {
      createText.value = ''; receive(await window.composer.sessions()); select.value = result.id; await select.onchange();
    } else {
      status.hidden = false; status.textContent = result?.status === 'uncertain' ? 'Criacao nao confirmada. Atualize a lista antes de tentar novamente.' : 'Conversa nao criada. Verifique a conexao e os limites.';
    }
  });
  document.querySelector('#refresh-sessions').onclick = refresh;
  window.composer.onSessions(receive);
  void window.composer.sessions().then(receive);
})();
