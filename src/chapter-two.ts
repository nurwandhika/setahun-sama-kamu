import './chapter-two.css';
import { prop, type PropKind } from './chapter-two-props.ts';
import type { ChapterTwoContent, MemoryNote } from './chapter-two-data.ts';
import { ARCADE_STORAGE, freshArcade, validArcade, wordHint, wordMatches, type ArcadeState } from './arcade-state.ts';
import { PACKING_BOARD, legalPackingMoves, movePackingPiece, packingCells, packingHint, packingMoveTarget, packingSolved } from './packing-game.ts';

interface ChapterActions { back:()=>void; lock:()=>void; }
const objects:PropKind[]=['bag','bubble','tv','case','note'];
const esc=(value:unknown)=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

export function mountChapterTwo(host:HTMLElement,data:ChapterTwoContent,actions:ChapterActions):()=>void {
  let state=freshArcade();
  try {const saved=JSON.parse(localStorage.getItem(ARCADE_STORAGE)||'null');if(validArcade(saved))state=saved;}catch{/* Private browsing may disable storage. */}
  // A revised private content set must not make saved indices point beyond its bounds.
  state.storyRound=Math.min(state.storyRound,data.story.scenes.length-1);
  const round=data.words.rounds[state.wordRound];
  if(state.wordSlots.some(i=>i>=round.chips.length)||state.wordSlots.length>round.answer.length){state.wordSlots=[];state.wordRevealed=false;}
  let selectedPiece:number|null=null;
  let selectedArtifact:number|null=null;
  let feedback='';
  let active=true;
  const dialogs=new Set<HTMLDialogElement>();
  function persist(){try{localStorage.setItem(ARCADE_STORAGE,JSON.stringify(state));}catch{/* Gameplay remains available. */}}
  function click(id:string,fn:()=>void){host.querySelector<HTMLElement>(`#${id}`)?.addEventListener('click',()=>{if(active)fn();});}
  function focus(selector:string){host.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});}
  function frame(body:string){
    host.innerHTML=`<div class="page chapter-two"><header class="masthead"><span class="edition">CHAPTER 02</span><div class="header-actions"><button id="arcade-chapter-one" class="text-button small">Chapter 1</button><button id="arcade-lock" class="text-button small">Kunci</button></div></header><main class="arcade-main" id="arcade-main" tabindex="-1">${body}</main><footer><span>lima benda, lima cara main.</span><span class="footer-mark" aria-hidden="true">✳</span></footer></div>`;
    click('arcade-chapter-one',actions.back);click('arcade-lock',actions.lock);
  }
  function header(index:number,instruction:string){return `<button id="arcade-back" class="text-button arcade-back">Kembali ke laci</button><div class="arcade-screen-heading"><span class="eyebrow">BENDA ${String(index+1).padStart(2,'0')} / 05</span><h1>${esc(data.activities[index].title)}</h1><p class="arcade-instruction">${instruction}</p></div>`;}
  function note(memory:MemoryNote){return `<section class="arcade-memory"><div class="mono">${esc(memory.date)} · ${esc(memory.speaker)}</div><p class="arcade-evidence-label">${memory.kind==='verbatim'?'Kutipan singkat dari chat':'Parafrasa percakapan'}</p><blockquote>${esc(memory.text)}</blockquote><p>${esc(memory.context)}</p></section>`;}
  function controls(index:number){return `<button id="arcade-skip" class="text-button arcade-skip" data-skip="${index}">Lewati, buka kenangannya</button>`;}
  function navigate(screen:number){state.screen=screen;state.reward=null;feedback='';selectedPiece=null;selectedArtifact=null;persist();render(true);}
  function finish(index:number){state.done[index]=true;feedback='';if(index===4){state.screen=6;state.reward=null;}else state.reward=index;persist();render(true);}
  function wireCommon(index:number){click('arcade-back',()=>navigate(0));click('arcade-skip',()=>finish(index));}
  function render(scroll=false,selector?:string){
    if(!active)return;
    const y=window.scrollY;
    if(state.reward!==null)renderReward(state.reward);
    else if(state.screen===0)renderDrawer();
    else if(state.screen===1)renderWords();
    else if(state.screen===2)renderSort();
    else if(state.screen===3)renderStory();
    else if(state.screen===4)renderPacking();
    else if(state.screen===5)renderArchive();
    else renderFinal();
    if(scroll){focus('#arcade-main');window.scrollTo({top:0,behavior:'instant'});}
    else{window.scrollTo({top:y,behavior:'instant'});if(selector)focus(selector);}
  }
  function openActivity(index:number){
    if(state.done[index]){
      if(index===0){state.wordRound=0;state.wordSlots=[];state.wordRevealed=false;}
      if(index===1){state.sortRound=0;state.sortChoices=[];}
      if(index===2){state.storyRound=0;state.storyRevealed=false;}
      if(index===3){state.pack=[...PACKING_BOARD.initial];state.packUndo=null;}
      if(index===4){state.archiveSlots=[-1,-1,-1];}
    }
    navigate(index+1);
  }
  function renderDrawer(){
    const next=state.done.findIndex(done=>!done);
    frame(`<section class="arcade-intro"><span class="eyebrow">ISI LACI KECIL INI</span><h1>${esc(data.title)}</h1><p>${esc(data.intro)}</p><p class="mono arcade-period">${esc(data.rangeLabel)}</p></section><div class="arcade-drawer" role="group" aria-label="Lima benda, pilih permainan">${data.activities.map((activity,index)=>`<button class="arcade-object ${state.done[index]?'is-collected':''}" data-activity="${index}"><span class="arcade-object-number mono">${String(index+1).padStart(2,'0')}</span>${prop(objects[index])}<span class="arcade-object-label">${esc(activity.title)}</span><span class="arcade-object-state">${state.done[index]?'Tersimpan · bisa main lagi':esc(activity.blurb)}</span></button>`).join('')}</div><div class="arcade-drawer-actions"><button id="arcade-suggested" class="primary arcade-suggested">${next<0?'Baca catatan terakhir':next===0?'Mulai dari kantong pertama':'Lanjutkan benda berikutnya'}</button><p class="mono">Urut boleh. Pilih sesukamu juga boleh.</p><button id="arcade-reset" class="text-button arcade-reset">Ulangi Chapter 2</button></div>`);
    host.querySelectorAll<HTMLElement>('[data-activity]').forEach(button=>button.addEventListener('click',()=>openActivity(+button.dataset.activity!)));
    click('arcade-suggested',()=>next<0?navigate(6):openActivity(next));
    click('arcade-reset',confirmReset);
  }
  function renderWords(){
    const r=data.words.rounds[state.wordRound];
    const revealed=state.wordRevealed;
    frame(`<section class="arcade-screen arcade-words">${header(0,'Ketuk potongan kata, lalu susun di tempat yang kosong.')}<div class="arcade-word-paper">${prop('bag')}<span class="mono">POTONGAN ${state.wordRound+1} / 2</span><blockquote class="arcade-prompt">${esc(r.prompt)}</blockquote><div class="arcade-tray" role="group" aria-label="Susunan jawaban">${r.answer.map((_,index)=>`<button class="arcade-word-slot ${state.wordSlots[index]!==undefined?'is-filled':''}" data-word-slot="${index}" ${state.wordSlots[index]===undefined||revealed?'disabled':''} aria-label="${state.wordSlots[index]===undefined?'Tempat kata '+(index+1):'Lepas kata '+esc(r.chips[state.wordSlots[index]])}">${state.wordSlots[index]===undefined?`<span aria-hidden="true">${index+1}</span>`:esc(r.chips[state.wordSlots[index]])}</button>`).join('')}</div></div>${revealed?note(r.memory):`<div class="arcade-chips" role="group" aria-label="Pilihan potongan kata">${r.chips.map((chip,index)=>`<button class="arcade-chip secondary" data-word-chip="${index}" ${state.wordSlots.includes(index)?'disabled':''}>${esc(chip)}</button>`).join('')}</div><p class="arcade-feedback" role="status">${esc(feedback||'Ketuk kata di tempat jawaban untuk melepasnya lagi.')}</p>`}<div class="arcade-controls">${revealed?'<button id="arcade-word-next" class="primary">'+(state.wordRound===0?'Satu potongan lagi':'Simpan kantongnya')+'</button>':'<button id="arcade-word-hint" class="secondary">Bantu satu kata</button><button id="arcade-word-submit" class="primary">Cocokkan</button>'}</div>${controls(0)}</section>`);
    wireCommon(0);
    host.querySelectorAll<HTMLElement>('[data-word-chip]').forEach(button=>button.addEventListener('click',()=>{
      const index=+button.dataset.wordChip!;
      if(state.wordSlots.length<r.answer.length&&!state.wordSlots.includes(index)){state.wordSlots.push(index);feedback='';persist();render(false,state.wordSlots.length===r.answer.length?'#arcade-word-submit':'[data-word-chip]:not(:disabled)');}
      else{feedback='Tempatnya sudah penuh. Ketuk kata di atas untuk menggantinya.';render(false,'#arcade-word-submit');}
    }));
    host.querySelectorAll<HTMLElement>('[data-word-slot]').forEach(button=>button.addEventListener('click',()=>{state.wordSlots.splice(+button.dataset.wordSlot!,1);feedback='';persist();render(false,'[data-word-chip]:not(:disabled)');}));
    click('arcade-word-hint',()=>{state.wordSlots=wordHint(r.chips,r.answer,state.wordSlots);feedback='Si Struk: satu potongan sudah dibantu.';persist();render(false,state.wordSlots.length===r.answer.length?'#arcade-word-submit':'#arcade-word-hint');});
    click('arcade-word-submit',()=>{
      if(wordMatches(r.chips,r.answer,state.wordSlots)){state.wordRevealed=true;feedback='';persist();render(false,'#arcade-word-next');}
      else{feedback='Si Struk: belum persis. Boleh tukar kata atau minta satu petunjuk.';render(false,'#arcade-word-hint');}
    });
    click('arcade-word-next',()=>{if(state.wordRound===0){state.wordRound=1;state.wordSlots=[];state.wordRevealed=false;feedback='';persist();render(true);}else finish(0);});
  }
  function renderSort(){
    const card=data.sort.cards[state.sortRound];
    const revealed=state.sortChoices[state.sortRound]!==undefined;
    const labels=['Aku',data.people[1],'Kurang lebih sama'];
    const counts=card.counts;
    const comparison=card.mode==='count'&&counts?`<div class="arcade-bars" aria-label="Hitungan di chat yang di-export">${counts.map((count,index)=>`<div class="arcade-bar-row"><span class="arcade-bar-label">${index===0?'Aku':esc(data.people[1])}</span><span class="arcade-bar-track"><span style="width:${count/Math.max(...counts,1)*100}%"></span></span><strong>${count}</strong></div>`).join('')}</div><p class="mono">di chat yang di-export</p><p class="arcade-tie-rule">${esc(data.sort.tieRule)}</p>`:'';
    frame(`<section class="arcade-screen arcade-sort">${header(1,card.mode==='count'?'Ketuk tempat untuk gelembung ini. Setelah itu, balik kartunya.':'Satu pesan pendek. Ketuk siapa yang mengatakannya.')}<div class="arcade-sort-desk"><div class="arcade-phrase-card ${revealed?'is-flipped':''}">${prop('bubble')}<span class="mono">GELEMBUNG ${state.sortRound+1} / 3</span><blockquote>${esc(card.phrase)}</blockquote>${revealed?`<p class="arcade-answer">${esc(labels[card.answer])}</p>${comparison}`:''}</div></div>${revealed?`${note(card.memory)}<button id="arcade-sort-next" class="primary">${state.sortRound===2?'Simpan gelembungnya':'Gelembung berikutnya'}</button>`:`<div class="arcade-sort-targets" role="group" aria-label="Pilih pengirim">${labels.slice(0,card.mode==='count'?3:2).map((label,index)=>`<button class="secondary" data-sort-choice="${index}">${esc(label)}</button>`).join('')}</div><p class="arcade-feedback">${card.mode==='count'?'Satu pesan dihitung sekali. Tidak ada nilai atau peringkat.':'Kartu ini memakai satu pesan terverifikasi, tanpa hitungan.'}</p>`}${controls(1)}</section>`);
    if(card.mode==='quote')host.querySelector('.arcade-screen-heading h1')!.textContent='Siapa yang bilang ini?';
    wireCommon(1);
    if(!revealed&&card.mode==='count'){
      const rule=document.createElement('details');rule.className='arcade-tie-help';
      rule.innerHTML=`<summary>Kapan dianggap sama?</summary><p>${esc(data.sort.tieRule)}</p>`;
      host.querySelector('.arcade-sort-targets')!.before(rule);
    }
    host.querySelectorAll<HTMLElement>('[data-sort-choice]').forEach(button=>button.addEventListener('click',()=>{state.sortChoices[state.sortRound]=+button.dataset.sortChoice!;persist();render(false,'#arcade-sort-next');}));
    click('arcade-sort-next',()=>{if(state.sortRound<2){state.sortRound++;persist();render(true);}else finish(1);});
  }
  function renderStory(){
    const scene=data.story.scenes[state.storyRound];
    frame(`<section class="arcade-screen arcade-story">${header(2,'Ketuk remote: apa yang benar-benar dibahas berikutnya di chat?')}<div class="arcade-frames">${data.story.scenes.slice(0,state.storyRound).map((prior,index)=>`<p><span class="mono">BINGKAI ${index+1}</span>${esc(prior.reply)}</p>`).join('')}</div><div class="arcade-tv">${prop('tv')}<div class="arcade-tv-screen"><span class="mono">BINGKAI ${state.storyRound+1} / ${data.story.scenes.length}</span><p>${esc(scene.prompt)}</p>${state.storyRevealed?`<div class="arcade-tv-reply">${esc(scene.reply)}</div>`:''}</div></div>${state.storyRevealed?`${note(scene.memory)}<button id="arcade-story-next" class="primary">${state.storyRound===data.story.scenes.length-1?'Simpan remotenya':'Buka bingkai berikutnya'}</button>`:`<div class="arcade-remote" role="group" aria-label="Remote pilihan cerita"><span class="mono">SI REMOTE</span>${scene.choices.map((choice,index)=>`<button class="secondary" data-story-choice="${index}"><span class="arcade-remote-dot" aria-hidden="true"></span>${esc(choice)}</button>`).join('')}</div><p class="arcade-feedback" role="status">${esc(feedback||'Pilihan di remote adalah pilihan game. Jawabannya berasal dari percakapan.')}</p><button id="arcade-story-reveal" class="text-button">Lihat kelanjutan di chat</button>`}${controls(2)}</section>`);
    wireCommon(2);
    host.querySelectorAll<HTMLElement>('[data-story-choice]').forEach(button=>button.addEventListener('click',()=>{
      if((+button.dataset.storyChoice!)===scene.answer){state.storyRevealed=true;feedback='';persist();render(false,'#arcade-story-next');}
      else{feedback='Si Remote: saluran ini beda. Coba pilihan lain atau buka kelanjutan aslinya.';render(false,`[data-story-choice="${button.dataset.storyChoice}"]`);}
    }));
    click('arcade-story-reveal',()=>{state.storyRevealed=true;feedback='';persist();render(false,'#arcade-story-next');});
    click('arcade-story-next',()=>{if(state.storyRound<data.story.scenes.length-1){state.storyRound++;state.storyRevealed=false;feedback='';persist();render(true);}else finish(2);});
  }
  function renderPacking(){
    const board=PACKING_BOARD;
    const solved=packingSolved(board,state.pack);
    const moves=selectedPiece===null?[]:legalPackingMoves(board,state.pack,selectedPiece).map(to=>({to,cell:packingMoveTarget(board,state.pack,{piece:selectedPiece!,to})}));
    const labels=['Kotak game','Bungkusan','Cangkir'];
    frame(`<section class="arcade-screen arcade-packing">${header(3,'Ketuk barang, lalu ketuk kotak kosong yang diberi tanda untuk menggesernya.')}<p class="arcade-packing-intro">${esc(data.packing.intro)}</p><div class="arcade-packing-board" role="group" aria-label="Puzzle mengemas empat kali empat">${Array.from({length:16},(_,cell)=>{
      const piece=board.pieces.findIndex((_,index)=>packingCells(board,state.pack,index).includes(cell));
      const wall=board.walls.includes(cell),target=packingCells(board,[...state.pack.slice(0,board.targetPiece),board.targetAnchor,...state.pack.slice(board.targetPiece+1)],board.targetPiece).includes(cell);
      const reach=moves.some(move=>move.cell===cell);
      return `<button class="arcade-pack-cell ${wall?'wall':''} ${target?'goal':''} ${piece>=0?'occupied piece-'+piece+' '+(state.pack[piece]===cell?'piece-start':'piece-end'):''} ${selectedPiece===piece?'selected':''} ${reach?'reachable':''}" data-pack-cell="${cell}" aria-label="Baris ${Math.floor(cell/4)+1}, kolom ${cell%4+1}${piece>=0?', '+labels[piece]:target?', tempat kotak game':''}${reach?', bisa digeser ke sini':''}" ${wall||solved?'disabled':''}>${wall?'<span aria-hidden="true">///</span>':piece>=0?`<span class="arcade-piece" aria-hidden="true">${state.pack[piece]===cell?(piece===0?'▣':piece===1?'▥':'◡'):'·'}</span>`:reach?'<span aria-hidden="true">＋</span>':target?'<span aria-hidden="true">◎</span>':''}</button>`;
    }).join('')}</div><div class="arcade-pack-legend"><span>▣ Kotak game</span><span>▥ Bungkusan</span><span>◡ Cangkir</span><span>◎ Tempat tujuan</span></div><p class="arcade-feedback" role="status">${esc(solved?'Pas, kotaknya sudah sampai.':feedback||'Si Kotak: barang dan susunan ini fiksi untuk permainan.')}</p>${solved?`<button id="arcade-pack-done" class="primary">Buka percakapannya</button>`:`<div class="arcade-controls"><button id="arcade-pack-undo" class="secondary" ${state.packUndo===null?'disabled':''}>Undo</button><button id="arcade-pack-reset" class="secondary">Ulang</button><button id="arcade-pack-hint" class="secondary">Bantu satu langkah</button></div>`}${controls(3)}</section>`);
    wireCommon(3);
    host.querySelectorAll<HTMLElement>('[data-pack-cell]').forEach(button=>button.addEventListener('click',()=>{
      const cell=+button.dataset.packCell!;
      const move=moves.find(m=>m.cell===cell);
      if(selectedPiece!==null&&move){const next=movePackingPiece(board,state.pack,{piece:selectedPiece,to:move.to});state.packUndo=[...state.pack];state.pack=next;feedback='';persist();render(false,packingSolved(board,state.pack)?'#arcade-pack-done':`[data-pack-cell="${move.to}"]`);return;}
      const piece=board.pieces.findIndex((_,index)=>packingCells(board,state.pack,index).includes(cell));
      selectedPiece=piece>=0?piece:null;feedback=piece>=0?'Pilih kotak bertanda ＋ untuk menggeser barang ini.':'Pilih barangnya dulu, ya.';render(false,`[data-pack-cell="${cell}"]`);
    }));
    host.querySelectorAll<HTMLElement>('[data-pack-cell]').forEach(button=>button.addEventListener('keydown',event=>{
      const directions:Record<string,[number,number]>={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
      const direction=directions[event.key];if(!direction)return;
      event.preventDefault();
      const cell=+button.dataset.packCell!,row=Math.floor(cell/4)+direction[0],column=cell%4+direction[1];
      if(row>=0&&row<4&&column>=0&&column<4)focus(`[data-pack-cell="${row*4+column}"]:not(:disabled)`);
    }));
    click('arcade-pack-undo',()=>{if(state.packUndo){state.pack=state.packUndo;state.packUndo=null;feedback='Satu langkah kembali.';persist();render(false,'#arcade-pack-reset');}});
    click('arcade-pack-reset',()=>{state.pack=[...board.initial];state.packUndo=null;selectedPiece=null;feedback='';persist();render(false,'#arcade-pack-hint');});
    click('arcade-pack-hint',()=>{const hint=packingHint(board,state.pack);if(hint){state.packUndo=[...state.pack];state.pack=movePackingPiece(board,state.pack,hint);selectedPiece=hint.piece;feedback='Si Kotak: satu langkah sudah dibantu.';persist();render(false,packingSolved(board,state.pack)?'#arcade-pack-done':'#arcade-pack-hint');}});
    click('arcade-pack-done',()=>finish(3));
  }
  function renderArchive(){
    const items=data.archive.items;
    const full=state.archiveSlots.every(value=>value>=0);
    frame(`<section class="arcade-screen arcade-archive">${header(4,'Pilih satu benda, lalu ketuk petunjuk yang menurutmu cocok.')}<p class="arcade-archive-intro">Petunjuk tiap benda boleh dibuka kapan saja, termasuk kalau tadi memilih lewati.</p><div class="arcade-scrapbook" role="group" aria-label="Tiga tempat di scrapbook">${items.map((item,index)=>`<button class="arcade-archive-slot ${state.archiveSlots[index]>=0?'is-filled':''}" data-archive-slot="${index}"><span class="mono">PETUNJUK ${index+1}</span><span>${esc(item.clue)}</span>${state.archiveSlots[index]>=0?`${prop(items[state.archiveSlots[index]].prop)}<strong>${esc(items[state.archiveSlots[index]].label)}</strong><span class="mono">ketuk untuk melepas</span>`:'<span class="arcade-slot-outline" aria-hidden="true">＋</span>'}</button>`).join('')}</div><div class="arcade-artifacts">${[2,0,1].map(index=>`<div class="arcade-artifact-card"><button class="arcade-artifact ${selectedArtifact===index?'selected':''}" data-archive-item="${index}" aria-pressed="${selectedArtifact===index}" ${state.archiveSlots.includes(index)?'disabled':''}>${prop(items[index].prop)}<span>${esc(items[index].label)}</span></button><button class="text-button arcade-clue-button" data-clue="${index}">Buka petunjuk</button></div>`).join('')}</div><p class="arcade-feedback" role="status">${esc(feedback||(selectedArtifact===null?'Pilih satu benda untuk ditempel di halaman.':'Sekarang pilih tempat untuk benda ini.'))}</p><button id="arcade-archive-finish" class="primary" ${full?'':'disabled'}>Buka catatan terakhir</button>${controls(4)}</section>`);
    wireCommon(4);
    host.querySelectorAll<HTMLElement>('[data-archive-item]').forEach(button=>button.addEventListener('click',()=>{selectedArtifact=+button.dataset.archiveItem!;feedback='';render(false,`[data-archive-item="${selectedArtifact}"]`);}));
    host.querySelectorAll<HTMLElement>('[data-archive-slot]').forEach(button=>button.addEventListener('click',()=>{
      const slot=+button.dataset.archiveSlot!;
      if(selectedArtifact!==null){state.archiveSlots[slot]=selectedArtifact;selectedArtifact=null;feedback='Satu benda ditempel. Halamannya boleh kamu susun ulang.';}
      else if(state.archiveSlots[slot]>=0){selectedArtifact=state.archiveSlots[slot];state.archiveSlots[slot]=-1;feedback='Pilih tempat lain untuk benda ini.';}
      else feedback='Pilih benda di bawah halaman dulu, ya.';
      persist();render(false,state.archiveSlots.every(n=>n>=0)?'#arcade-archive-finish':`[data-archive-slot="${slot}"]`);
    }));
    host.querySelectorAll<HTMLElement>('[data-clue]').forEach(button=>button.addEventListener('click',()=>{
      const index=+button.dataset.clue!;state.archiveSeen[index]=true;persist();
      showDialog(`<h2>${esc(items[index].label)}</h2><p>${esc(items[index].connection)}</p>${note(items[index].memory)}`,'Petunjuk benda');
    }));
    click('arcade-archive-finish',()=>finish(4));
  }
  function renderReward(index:number){
    const memories=index===0?data.words.rounds.map(r=>r.memory):index===1?data.sort.cards.map(c=>c.memory):index===2?data.story.scenes.map(s=>s.memory):[data.packing.memory];
    frame(`<section class="arcade-reward"><span class="eyebrow">BENDA SUDAH TERSIMPAN</span>${prop(objects[index])}<h1>${esc(data.activities[index].title)}</h1><p>Boleh dibuka lagi kapan saja dari laci.</p>${memories.map(note).join('')}<button id="arcade-store" class="primary">Kembali ke laci</button></section>`);
    click('arcade-store',()=>navigate(0));
  }
  function renderFinal(){
    frame(`<section class="arcade-finale"><span class="eyebrow">SELEMBAR CATATAN</span><div class="arcade-final-props" aria-hidden="true">${prop('case')}${prop('setlist')}${prop('bag')}</div><article class="arcade-note"><h1>${esc(data.archive.closing)}</h1><span class="arcade-note-stamp" aria-hidden="true">✳</span></article><p>Semua benda tetap ada di laci. Kamu bisa membukanya lagi.</p><button id="arcade-final-drawer" class="primary">Buka laci lagi</button><button id="arcade-final-one" class="text-button">Kembali ke Chapter 1</button></section>`);
    const archive=document.createElement('details');archive.className='arcade-final-archive';
    archive.innerHTML=`<summary>Buka isi arsipnya</summary>${data.archive.items.map(item=>`<section><h2>${esc(item.label)}</h2><p>${esc(item.connection)}</p>${note(item.memory)}</section>`).join('')}`;
    host.querySelector('#arcade-final-drawer')!.before(archive);
    click('arcade-final-drawer',()=>navigate(0));click('arcade-final-one',actions.back);
  }
  function dismissDialog(dialog:HTMLDialogElement){
    if(dialog.open)dialog.close();
    dialogs.delete(dialog);dialog.remove();
  }
  function showDialog(body:string,label:string){
    // Native close events are queued; remove old dialogs before another can open.
    [...dialogs].forEach(dismissDialog);
    const dialog=document.createElement('dialog');dialog.className='arcade-dialog chapter-two';dialog.setAttribute('aria-label',label);
    dialog.innerHTML=`<button class="secondary arcade-dialog-close" autofocus>Tutup</button>${body}`;
    document.body.append(dialog);dialogs.add(dialog);
    dialog.querySelector('button')!.addEventListener('click',()=>dismissDialog(dialog));
    dialog.addEventListener('cancel',event=>{event.preventDefault();dismissDialog(dialog);});
    dialog.addEventListener('close',()=>dismissDialog(dialog));dialog.showModal();return dialog;
  }
  function confirmReset(){
    const dialog=showDialog('<h2>Mulai lagi dari laci pertama?</h2><p>Progres Chapter 1 tetap tersimpan.</p><button id="arcade-confirm-reset" class="primary">Ya, ulangi Chapter 2</button>','Ulangi Chapter 2');
    dialog.querySelector('#arcade-confirm-reset')!.addEventListener('click',()=>{dismissDialog(dialog);state=freshArcade();feedback='';persist();render(true);});
  }
  persist();render(true);
  return ()=>{active=false;[...dialogs].forEach(dismissDialog);data=undefined as never;};
}
