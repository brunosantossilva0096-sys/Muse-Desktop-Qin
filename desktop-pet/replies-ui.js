(() => {
  'use strict';
  const feed=document.querySelector('#replies'), newer=document.querySelector('#new-replies');
  const rows=new Map(), media=new Map(); let mediaBytes=0, epoch=0;
  function textNode(tag,text,className) { const el=document.createElement(tag);el.textContent=text;if(className)el.className=className;return el; }
  function messageText(container,text,id) {
    container.replaceChildren(); let at=0,codeIndex=0;
    for(const match of text.matchAll(/```([^\n`]*)\n([\s\S]*?)```/g)) {
      if(match.index>at)container.append(textNode('div',text.slice(at,match.index),'reply-text'));
      const box=document.createElement('div');box.className='code-box';
      const head=document.createElement('div');head.className='code-head';head.append(textNode('span',match[1].trim()||'Código'));
      const copy=textNode('button','Copiar'),index=codeIndex++;
      copy.onclick=async()=>{const result=await window.composer.copyCode(id,index);copy.textContent=result?.ok?'Copiado':'Não foi possível copiar';};
      head.append(copy);box.append(head,textNode('pre',match[2]));container.append(box);at=match.index+match[0].length;
    }
    if(at<text.length)container.append(textNode('div',text.slice(at),'reply-text'));
  }
  function release(key) {
    const item=media.get(key);if(!item)return;
    item.preview.querySelectorAll('audio').forEach(audio=>{audio.pause();audio.removeAttribute('src');audio.load();});
    URL.revokeObjectURL(item.url);media.delete(key);mediaBytes-=item.size;
    item.preview.replaceChildren();item.load.disabled=false;item.load.textContent=item.label;
  }
  function attachment(row,asset,surface='chat') {
    const card=document.createElement('div');card.className='attachment';
    const head=document.createElement('div');head.className='attachment-head';
    const names={code:'Código',image:'Imagem',audio:'Áudio',file:'Arquivo'};
    head.append(textNode('span',names[asset.kind]||'Arquivo','attachment-icon'));
    const name=textNode('div',asset.name,'attachment-name');
    if(Number.isFinite(asset.size))name.append(textNode('small',`${asset.size.toLocaleString()} bytes`));head.append(name);
    const label=asset.kind==='audio'?'Carregar áudio':asset.kind==='image'?'Ver imagem':'Visualizar código';
    const load=textNode('button',label),save=textNode('button','Salvar');
    if(asset.kind!=='file')head.append(load);head.append(save);
    const preview=document.createElement('div');preview.className='attachment-preview';
    const note=textNode('div','','attachment-note');card.append(head,preview,note);
    const key=`${surface}:${row.id}:${asset.id}`;
    load.onclick=async()=>{
      const requestEpoch=epoch;load.disabled=true;note.textContent='Carregando anexo…';
      try {
        const result=await window.composer.attachment(row.id,asset.id);
        if(requestEpoch!==epoch||!card.isConnected){load.disabled=false;note.textContent='';return;}
        if(!result?.ok){note.textContent='Prévia indisponível. Salve ou abra no Muse.';load.disabled=false;return;}
        preview.replaceChildren();
        if(result.kind==='code') {preview.append(textNode('pre',result.text));note.textContent='O código é apenas exibido, não executado.';load.textContent='Visualizado';return;}
        while(media.size>=6||mediaBytes+result.size>24*1024*1024){const oldest=media.keys().next().value;if(!oldest)break;release(oldest);}
        if(media.has(key))release(key);
        const url=URL.createObjectURL(new Blob([result.bytes],{type:result.mime}));
        media.set(key,{url,size:result.size,preview,load,label});mediaBytes+=result.size;
        if(result.kind==='image'){
          const image=document.createElement('img');image.alt=asset.name;image.src=url;
          image.onerror=()=>{note.textContent='Falha ao abrir imagem. Salve para visualizar.';};preview.append(image);note.textContent='';
        } else {
          preview.append(window.museAudio.create(url,asset.name,()=>{note.textContent='Áudio indisponível. Salve para ouvir.';}));
          window.lucide?.createIcons();note.textContent='';
        }
        load.textContent='Carregado';
      } catch {note.textContent='Falha na leitura. Verifique a conexão.';load.disabled=false;}
    };
    save.onclick=async()=>{
      save.disabled=true;
      try{const result=await window.composer.saveAttachment(row.id,asset.id);note.textContent=result?.ok?'Salvo, sem abrir ou executar automaticamente.':result?.reason==='cancelled'?'':result?.reason==='already_exists'?'Arquivo existente. Escolha outro nome.':'Falha ao salvar. Verifique a conexão.';}
      catch{note.textContent='Falha ao salvar.';}finally{save.disabled=false;}
    };
    return card;
  }
  function render(snapshot) {
    if(!snapshot)return;
    if((snapshot.sessionId??null)!==(window.museDraft?.sessionId()??null))return;
    if((snapshot.selection??0)!==(window.museDraft?.selection()??0))return;
    const nearBottom=feed.scrollHeight-feed.scrollTop-feed.clientHeight<70;
    if(snapshot.messages.length)feed.querySelector('.empty')?.remove();
    const wanted=new Set(snapshot.messages.map(message=>message.id));
    for(const [id,entry]of rows)if(!wanted.has(id)){entry.article.remove();rows.delete(id);for(const key of [...media.keys()])if(key.startsWith('chat:'+id+':'))release(key);}
    for(const message of snapshot.messages){
      let entry=rows.get(message.id);
      if(!entry){
        const article=document.createElement('article');article.className=`reply ${message.role}`;
        article.append(textNode('div',message.role==='user'?'Você':'Muse','reply-label'));
        const content=document.createElement('div'),assets=document.createElement('div'),status=textNode('div','','reply-status');
        article.append(content,assets,status);entry={article,content,assets,status,text:null,assetSignature:null};rows.set(message.id,entry);
      }
      if(entry.text!==message.text){messageText(entry.content,message.text,message.id);entry.text=message.text;}
      const signature=JSON.stringify(message.attachments);
      if(entry.assetSignature!==signature){
        for(const key of [...media.keys()])if(key.startsWith('chat:'+message.id+':'))release(key);
        entry.assets.replaceChildren(...message.attachments.map(asset=>attachment(message,asset)));entry.assetSignature=signature;
      }
      entry.status.textContent=message.state==='streaming'?'Recebendo…':message.state==='interrupted'?'Conexão interrompida; resposta possivelmente incompleta.':message.state==='error'?'Erro na resposta. Verifique no Muse.':message.truncated?'Conteúdo longo, exibido parcialmente.':'';
      feed.append(entry.article);
    }
    if(!snapshot.messages.length && !feed.querySelector('.empty'))feed.append(textNode('p','Sem respostas recentes','empty'));
    if(nearBottom){feed.scrollTop=feed.scrollHeight;newer.hidden=true;if(document.hasFocus() && document.body.dataset.view==='chat')window.composer.markRead();}
    else newer.hidden=!snapshot.unread;
  }
  newer.onclick=()=>{feed.scrollTop=feed.scrollHeight;newer.hidden=true;window.composer.markRead();};
  feed.addEventListener('scroll',()=>{if(feed.scrollHeight-feed.scrollTop-feed.clientHeight<50&&document.hasFocus()&&document.body.dataset.view==='chat'){newer.hidden=true;window.composer.markRead();}});
  document.querySelector('#refresh-replies').onclick=async event=>{
    const button=event.currentTarget;button.disabled=true;button.title='Sincronizando';
    try{const result=await window.composer.refreshReplies();button.title=result?.ok?'Sincronizado':'Falha na sincronização';}
    catch{button.title='Falha na sincronização';}finally{button.disabled=false;}
  };
  window.composer.onReplies(render);
  document.addEventListener('composer:session-change', () => {
    epoch++; for(const key of [...media.keys()])release(key);
    rows.clear();feed.replaceChildren(textNode('p','Aguardando sincronização da conversa','empty'));newer.hidden=true;
    void window.composer.replies().then(render);
  });
  window.composer.onHidden(()=>{epoch++;for(const key of [...media.keys()])release(key);});
  window.composer.onFocus(()=>{void window.composer.replies().then(render);});
  void window.composer.replies().then(render);
  window.museAttachments = Object.freeze({ create:attachment, clear(surface) {
    epoch++;
    for(const key of [...media.keys()])if(key.startsWith(surface+':'))release(key);
  } });
  document.addEventListener('composer:view-change', event => {
    epoch++; for(const key of [...media.keys()])release(key);
    if(event.detail==='chat')void window.composer.replies().then(render);
  });
})();
