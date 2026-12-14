'use strict';
const draft = document.querySelector('#draft'), send = document.querySelector('#send'), voice = document.querySelector('#voice');
const feedback = document.querySelector('#feedback'), recordingStrip = document.querySelector('#recording');
const shortcutLabel = navigator.userAgent.includes('Windows') ? 'Ctrl' : '⌘';
document.querySelector('#shortcut').textContent = `${shortcutLabel}⇧M Acesso rápido`;
document.querySelector('#account').addEventListener('click', () => window.composer.accountMenu());
let connected = false, sending = false, transcribing = false, requestingMic = false, recording = null, attaching = false;
let revision = 0, operation = 0, currentDraftId = crypto.randomUUID();
let uncertainDrafts = new Set(), activeSessionId = null, activeSelection = 0, activeSessionTitle = 'Conversa principal', sessionReady = true, switchingSession = false;
const sessionDrafts = new Map();
function draftKey() { return JSON.stringify([draft.value, window.draftFiles?.ids() ?? []]); }
async function deadline(promise, ms) {
  let timer;
  try { return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('audio_setup_timeout')), ms); })]); }
  finally { clearTimeout(timer); }
}
function note(text, level = '') { feedback.textContent = text; feedback.dataset.level = level; }
function update() {
  document.querySelector('#count').textContent = `${draft.value.length} / 8000`;
  send.disabled = !connected || !sessionReady || switchingSession || sending || transcribing || requestingMic || !!recording || attaching ||
    (!draft.value.trim() && !window.draftFiles?.ids().length) || uncertainDrafts.has(draftKey());
  send.innerHTML = sending ? '<i data-lucide="loader-circle"></i><span>Enviando</span>' : '<i data-lucide="arrow-up"></i><span>Enviar</span>';
  send.title = `Enviar (${shortcutLabel}+Enter)`;
  voice.disabled = switchingSession || !sessionReady || sending || transcribing || requestingMic || attaching || (!connected && !recording);
  document.querySelector('#capture').disabled = switchingSession || sending || transcribing || requestingMic || attaching || !!recording;
  window.draftFiles?.setDisabled(switchingSession || sending || transcribing || requestingMic || !!recording);
  document.querySelector('#session-select').disabled = switchingSession || sending || transcribing || requestingMic || attaching || !!recording;
  draft.disabled = switchingSession;
  const voiceLabel = recording ? 'Parar e transcrever' : transcribing ? 'Transcrevendo' : requestingMic ? 'Aguardando microfone' : 'Entrada de voz';
  voice.innerHTML = `<i data-lucide="${recording ? 'square' : transcribing || requestingMic ? 'loader-circle' : 'mic'}"></i>`;
  voice.title = voiceLabel; voice.setAttribute('aria-label', voiceLabel);
  window.lucide?.createIcons();
  document.body.dataset.recording = String(!!recording);
  recordingStrip.hidden = !recording && !transcribing && !requestingMic;
  if (!recording) document.querySelector('#recording-label').textContent = transcribing ? 'Transcrevendo' : requestingMic ? 'Aguardando microfone' : '';
}
function render(state) {
  connected = state?.mode === 'native' && !state.requiresApproval && !state.limited &&
    !['unknown','login','syncing','approval','limited'].includes(state.kind);
  document.body.dataset.connected = String(connected);
  document.querySelector('#connection').textContent = state?.label || 'Aguardando conexão direta';
  if (state?.shortcutAvailable === false) document.querySelector('#shortcut').textContent = 'Atalho ocupado; abra pelo menu';
  update();
}
draft.addEventListener('input', () => { revision++; currentDraftId = crypto.randomUUID(); update(); });
document.addEventListener('composer:attachments-changed', () => { revision++; currentDraftId = crypto.randomUUID(); update(); });
document.addEventListener('composer:input-busy', event => { attaching = event.detail; update(); });
document.addEventListener('composer:input-note', event => note(event.detail.text, event.detail.level));
window.museDraft = Object.freeze({
  sessionId: () => activeSessionId,
  selection: () => activeSelection,
  beginSwitch() {
    if (switchingSession || sending || transcribing || requestingMic || recording || attaching || document.querySelector('dialog[open]')) return false;
    switchingSession = true; cancelAudio(); update(); return true;
  },
  endSwitch() { switchingSession = false; update(); },
  appendContext(text) {
    if (switchingSession || sending || transcribing || requestingMic || recording || attaching) return { ok: false, reason: 'busy' };
    if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'invalid' };
    const next = draft.value + (draft.value ? '\n\n' : '') + text;
    if (next.length > 8000) return { ok: false, reason: 'length' };
    draft.value = next; draft.dispatchEvent(new Event('input', { bubbles: true }));
    note('Adicionado ao rascunho, ainda não enviado.', 'success');
    return { ok: true };
  },
});
document.addEventListener('composer:session-change', event => {
  sessionDrafts.set(activeSessionId, { text: draft.value, id: currentDraftId, uncertain: uncertainDrafts });
  activeSessionId = event.detail.activeId;
  activeSelection = event.detail.selection ?? 0;
  const saved = sessionDrafts.get(activeSessionId);
  draft.value = saved?.text ?? ''; currentDraftId = saved?.id ?? crypto.randomUUID();
  uncertainDrafts = saved?.uncertain ?? new Set(); revision++; note(''); cancelAudio(); update();
});
document.addEventListener('composer:session-state', event => {
  activeSessionTitle = event.detail.title || 'Conversa atual'; sessionReady = event.detail.ready;
  draft.placeholder = `Enviar mensagem para ${activeSessionTitle}…`; update();
});
async function submit() {
  if (send.disabled) return;
  const text = draft.value, id = currentDraftId, atRevision = revision, key = draftKey();
  const attachmentIds = window.draftFiles?.ids() ?? [];
  sending = true; note(`Enviando para Muse: ${activeSessionTitle}…`); update();
  try {
    const result = await window.composer.send({ id, text, attachmentIds, sessionId: activeSessionId });
    if (result?.status === 'accepted') {
      if (revision === atRevision) { draft.value = ''; currentDraftId = crypto.randomUUID(); revision++; }
      await window.draftFiles?.sync();
      note('Muse confirmou o recebimento. Acompanhe o estado no mascote.', 'success');
    } else if (result?.status === 'uncertain') {
      uncertainDrafts.add(key);
      note('Entrega incerta. Verifique no Muse; não haverá reenvio automático. Rascunho preservado.', 'error');
    } else note(result?.reason === 'cancelled' ? 'Envio cancelado. Rascunho e anexos preservados.' : result?.status === 'rejected' ? 'Muse recusou a solicitação. Rascunho preservado; verifique conta ou aprovação.' : 'Mensagem não enviada. Verifique conexão e entrada e tente novamente.', 'error');
  } catch { uncertainDrafts.add(key); note('Entrega não confirmada. Verifique no Muse antes de reenviar.', 'error'); }
  finally { sending = false; update(); }
}
function clearSamples(capture) { for (const samples of capture.chunks) samples.fill(0); capture.chunks.length = 0; }
async function stopRecording(transcribe) {
  const capture = recording; if (!capture) return;
  recording = null; clearInterval(capture.timer); capture.stream.getTracks().forEach(track => track.stop());
  const op = operation;
  if (transcribe) { transcribing = true; note('Gravação encerrada; Muse está transcrevendo…'); }
  update();
  try {
    await new Promise(resolve => { capture.flushed = resolve; capture.node.port.postMessage('flush'); setTimeout(resolve, 180); });
    capture.node.disconnect(); capture.source.disconnect(); await capture.context.close();
    capture.node.port.onmessage = null; capture.node.port.close();
    if (!transcribe || op !== operation) { clearSamples(capture); return; }
    const total = capture.chunks.reduce((sum, chunk) => sum+chunk.length, 0);
    const samples = new Float32Array(Math.min(total, capture.context.sampleRate*60));
    let offset = 0;
    for (const chunk of capture.chunks) { const take = Math.min(chunk.length, samples.length-offset); if (take > 0) samples.set(chunk.subarray(0, take), offset); offset += take; }
    clearSamples(capture);
    let result;
    try { result = await window.composer.transcribe({ id: crypto.randomUUID(), permissionId: capture.permissionId, samples: samples.buffer, sampleRate: capture.context.sampleRate }); }
    finally { samples.fill(0); }
    if (op !== operation) return;
    if (result?.status === 'transcribed' && typeof result.text === 'string' && result.text.trim()) {
      const text = result.text.trim();
      if (draft.value.length + text.length + 1 > 8000) { note('A transcrição excederia 8000 caracteres. Reduza o rascunho e grave novamente.', 'error'); return; }
      draft.value += (draft.value && !/\s$/.test(draft.value) ? '\n' : '') + text;
      revision++; currentDraftId = crypto.randomUUID();
      note('Transcrição pronta. Revise e clique em Enviar.', 'success'); draft.focus();
    } else note(result?.status === 'transcribed' ? 'Nenhuma fala reconhecida. Tente novamente.' : 'Transcrição indisponível. Reconecte e tente novamente; nenhuma tarefa enviada.', 'error');
  } catch { if (op === operation) note('Falha na gravação ou transcrição. Nenhuma tarefa enviada.', 'error'); }
  finally { clearSamples(capture); if (op === operation) transcribing = false; update(); }
}
async function beginRecording() {
  if (!connected || sending || transcribing || recording || requestingMic) return;
  const op = ++operation; requestingMic = true; note('O primeiro uso solicita acesso ao microfone. Áudio usado apenas para transcrição Muse.'); update();
  let stream, context, capture;
  try {
    const permission = await window.composer.microphone();
    if (op !== operation) return;
    if (!permission?.allowed) { note('Microfone sem autorização. Permita Electron nas configurações de privacidade do sistema.', 'error'); return; }
    if (op !== operation || !document.hasFocus()) { note('Permissão concedida. Volte ao campo e inicie a gravação.'); return; }
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
    if (op !== operation || !document.hasFocus()) { stream.getTracks().forEach(track => track.stop()); return; }
    context = new AudioContext();
    await deadline(context.audioWorklet.addModule('./pcm-worklet.js'), 5000);
    const source = context.createMediaStreamSource(stream), node = new AudioWorkletNode(context, 'muse-pcm-capture', { channelCount: 1 });
    capture = { stream, context, source, node, chunks: [], permissionId: permission.id, started: Date.now(), timer: null, flushed: null };
    node.port.onmessage = event => {
      if (event.data.samples && (recording === capture || capture.flushed)) capture.chunks.push(event.data.samples);
      if (event.data.flushed) capture.flushed?.();
      if (event.data.limit && recording === capture) void stopRecording(true);
    };
    if (op !== operation || !document.hasFocus()) { stream.getTracks().forEach(track => track.stop()); await context.close(); return; }
    recording = capture;
    document.querySelector('#recording-label').textContent = 'Gravando 0s / 60s';
    source.connect(node); node.connect(context.destination); await deadline(context.resume(), 5000);
    if (op !== operation || recording !== capture) return;
    capture.timer = setInterval(() => {
      const elapsed = Math.floor((Date.now()-capture.started)/1000);
      document.querySelector('#recording-label').textContent = `Gravando ${elapsed}s / 60s`;
      if (elapsed >= 60) void stopRecording(true);
    }, 250);
    note('Clique em Parar e transcrever. Máximo de 60 segundos; trocar de janela cancela a gravação.');
  } catch {
    if (capture) { clearInterval(capture.timer); capture.node.port.onmessage = null; capture.node.port.close(); clearSamples(capture); }
    stream?.getTracks().forEach(track => track.stop()); if (context && context.state !== 'closed') await context.close();
    if (op === operation) { recording = null; note('Não foi possível abrir o microfone. Verifique permissões e dispositivo.', 'error'); }
  } finally { if (op === operation) requestingMic = false; update(); }
}
function cancelAudio(notify = true) {
  operation++; requestingMic = false; transcribing = false;
  void stopRecording(false); update();
  if (notify) window.composer.cancelVoice();
}
voice.addEventListener('click', () => { if (recording) void stopRecording(true); else void beginRecording(); });
document.querySelector('#cancel-recording').addEventListener('click', () => {
  const wasTranscribing = transcribing;
  cancelAudio();
  note(wasTranscribing ? 'Transcrição cancelada; resultado ignorado. Áudio já enviado não pode ser recuperado.' : 'Gravação cancelada; nada foi enviado.');
});
send.addEventListener('click', () => void submit());
document.querySelector('#close').addEventListener('click', () => { cancelAudio(); window.composer.hide(); });
document.addEventListener('keydown', event => {
  if (event.isComposing) return;
  if (event.key === 'Escape' && !document.querySelector('dialog[open]')) { event.preventDefault(); cancelAudio(); window.composer.hide(); }
  if (document.querySelector('dialog[open]')) return;
  if (document.body.dataset.view === 'chat' && event.key === 'Enter' &&
      (navigator.userAgent.includes('Mac') ? event.metaKey : event.ctrlKey)) { event.preventDefault(); void submit(); }
});
window.addEventListener('blur', () => { if (recording) { cancelAudio(); note('Troca de janela cancelou a gravação; nada foi enviado.'); } });
window.addEventListener('beforeunload', cancelAudio);
window.composer.onHidden(() => cancelAudio(false));
window.composer.onFocus(() => { if (document.body.dataset.view === 'chat') draft.focus(); });
document.addEventListener('composer:view-change', event => {
  if (event.detail !== 'chat') cancelAudio();
  else draft.focus();
});
window.composer.onState(render);
void window.composer.state().then(render);
draft.focus(); update();
