import './style.css';
import { unlock, type Gift, type Photo } from './content.ts';
import { BOARDS, extendPath, extendTowardCell, hintPath, isSolved, sameCell, validPath, type Cell } from './game.ts';
import { INITIAL_SWAPS, MISSING_TILES, isPermutation, swapTiles, photoSolved, photoHint, validPlacement, placePiece, completionSolved, completionHint } from './photo-game.ts';
import { mountChapterTwo } from './chapter-two.ts';

type Stage = 'cover'|'route1'|'reveal1'|'swap'|'reveal2'|'complete'|'reveal3'|'closing'|'album';
interface Progress { version:2; stage:Stage; photo:number; paths:Cell[][]; tiles:number[][]; round:number; placed:number[]; revealed:number; }
const stages:Stage[] = ['cover','route1','reveal1','swap','reveal2','complete','reveal3','closing','album'];
const storageKey = 'gift-progress-v2';
const app = document.querySelector<HTMLDivElement>('#app')!;
let gift:Gift | null = null;
let state = restore();
let selectedTile:number|null = null;
let selectedPiece:number|null = null;
let pieceFeedback = '';
let busy = false;
let currentChapter=1;
try {currentChapter=localStorage.getItem('gift-view-v1')==='2'?2:1;}catch{/* Storage is optional. */}
let closeChapterTwo:(()=>void)|null=null;
function selectChapter(chapter:number){currentChapter=chapter;try{localStorage.setItem('gift-view-v1',String(chapter));}catch{}render();}
const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function fresh():Progress {return {version:2,stage:'cover',photo:0,paths:[[],[]],tiles:INITIAL_SWAPS.map(tiles=>[...tiles]),round:0,placed:[],revealed:0};}
function restore():Progress {
  try {
    const current=localStorage.getItem(storageKey);
    const s=JSON.parse(current || localStorage.getItem('gift-progress-v1') || 'null');
    if (!s || ![1,2].includes(s.version) || !Number.isInteger(s.photo) || s.photo<0 || s.photo>6 || !Number.isInteger(s.revealed) || s.revealed<0 || s.revealed>7 || !Array.isArray(s.paths) || s.paths.length!==2 || !s.paths.every((p:Cell[],i:number)=>validPath(BOARDS[i],p))) return fresh();
    if (s.version===1) {
      if (![...stages,'route2'].includes(s.stage) || !isPermutation(s.tiles)) return fresh();
      const migrated=fresh();
      migrated.stage=s.stage==='route2'?'complete':s.stage;
      migrated.photo=s.photo; migrated.paths=s.paths; migrated.revealed=s.revealed;
      migrated.tiles[0]=s.tiles;
      if(s.stage==='reveal2')migrated.round=Math.max(0,Math.min(2,s.photo-2));
      return migrated;
    }
    if (!stages.includes(s.stage) || !Number.isInteger(s.round) || s.round<0 || s.round>2 || !Array.isArray(s.tiles) || s.tiles.length!==3 || !s.tiles.every(isPermutation) || !validPlacement(s.placed)) return fresh();
    return {version:2,stage:s.stage,photo:s.photo,paths:s.paths,tiles:s.tiles,round:s.round,placed:s.placed,revealed:s.revealed};
  } catch {return fresh();}
}
function save() {try {localStorage.setItem(storageKey,JSON.stringify(state));localStorage.removeItem('gift-progress-v1');} catch {/* Browsing still works with storage disabled. */}}
function go(stage:Stage,photo=0) {state.stage=stage;state.photo=photo;selectedTile=null;selectedPiece=null;pieceFeedback='';save();render();}
function on(id:string,callback:()=>void) {document.getElementById(id)?.addEventListener('click',callback);}
function shell(body:string,chapter=0) {
  app.innerHTML=`<div class="page ${gift&&state.stage==='cover'?'cover-page':''}"><header class="masthead"><span class="edition">${gift?escape(gift.content.recipient)+' / '+escape(gift.content.age):'UNTUK DIBUKA PELAN-PELAN'}</span>${gift?`<div class="header-actions">${state.revealed===7?'<button id="open-album" class="text-button small">Album</button>':''}<button id="lock" class="text-button small" aria-label="Kunci hadiah">Kunci</button></div>`:'<span class="seal-mark" aria-hidden="true">✳</span>'}</header>${gift?`<div class="chapter-track" aria-label="Bab ${chapter} dari 3"><span style="width:${chapter/3*100}%"></span></div>`:''}<main id="main" tabindex="-1">${body}</main><footer><span>sedikit waktu, banyak cerita.</span><span class="footer-mark" aria-hidden="true">✳</span></footer></div><div id="announcement" class="sr-only" aria-live="polite"></div>`;
  on('lock',lock);
  on('open-album',()=>go('album',0));
  if(gift?.chapter2){
    const access=document.createElement('nav');access.className='chapter-access';access.setAttribute('aria-label','Pilihan chapter');
    access.innerHTML='<button id="open-chapter-two" class="secondary">Buka Chapter 2</button>';
    document.getElementById('main')!.after(access);
    on('open-chapter-two',()=>selectChapter(2));
  }
}
function announce(message:string) {const el=document.getElementById('announcement');if(el)el.textContent=message;}
function lock() {closeChapterTwo?.();closeChapterTwo=null;gift?.photos.forEach(p=>p.url&&URL.revokeObjectURL(p.url));gift=null;document.title='Buka hadiah';render();}
function render() {
  closeChapterTwo?.();closeChapterTwo=null;
  if(!gift) return renderLock();
  document.title='Buka hadiah';
  if(currentChapter===2&&gift.chapter2){closeChapterTwo=mountChapterTwo(app,gift.chapter2,{back:()=>selectChapter(1),lock});return;}
  const stage=state.stage;
  if(stage==='cover') {
    shell(`<section class="cover"><div class="eyebrow">SEBUAH ALBUM KECIL</div><div class="cover-type"><span class="ink-orbit" aria-hidden="true"></span><h1>${escape(gift.content.title)}</h1><span class="cover-star" aria-hidden="true">✳</span></div><div class="cover-bottom"><p>Satu jalan kecil, beberapa potongan foto.<br>Yuk, buka satu-satu.</p><button id="start" class="primary">Mulai</button></div><div class="cover-note mono">disimpan baik-baik. dibuka hari ini.</div></section>`);
    on('start',()=>go('route1'));
  } else if(stage==='route1') renderRoute(0);
  else if(stage==='swap') renderSwap();
  else if(stage==='complete') renderCompletion();
  else if(stage==='closing') renderClosing();
  else renderPhotos();
  document.querySelector<HTMLElement>('#main')?.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
}
function renderLock() {
  shell(`<section class="unlock"><div class="envelope" aria-hidden="true"><span class="envelope-flap"></span><span class="wax">✳</span></div><div class="eyebrow">ADA SESUATU UNTUKMU</div><h1>Buka hadiah<span class="red">.</span></h1><p>Hadiah ini buat kamu.<br>Coba buka dengan tanggal lahirmu.</p><form id="unlock-form"><label for="password">Tanggal lahirmu</label><div class="password-wrap"><input id="password" type="password" inputmode="numeric" autocomplete="off" autocapitalize="none" spellcheck="false" required maxlength="10" placeholder="DDMMYYYY" aria-describedby="date-hint unlock-error" enterkeyhint="go" /><button id="show-password" type="button" class="text-button small" aria-label="Tampilkan tanggal lahir">Lihat</button></div><p id="date-hint" class="input-hint">8 angka: tanggal, bulan, lalu tahun lahir.</p><p id="unlock-error" class="error" role="status"></p><button class="primary" type="submit">Buka hadiah</button></form><span class="lock-note mono">satu tanggal untuk membuka cerita</span></section>`);
  on('show-password',()=>{const input=document.querySelector<HTMLInputElement>('#password')!;input.type=input.type==='password'?'text':'password';const b=document.getElementById('show-password')!;b.textContent=input.type==='password'?'Lihat':'Sembunyikan';b.setAttribute('aria-label',input.type==='password'?'Tampilkan tanggal lahir':'Sembunyikan tanggal lahir');});
  document.getElementById('unlock-form')!.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;busy=true;
    const input=document.querySelector<HTMLInputElement>('#password')!;
    const button=document.querySelector<HTMLButtonElement>('#unlock-form .primary')!;
    const error=document.getElementById('unlock-error')!;
    const date=input.value.replace(/[\s/.-]/g,'');
    if(!/^\d{8}$/.test(date)){error.textContent='Tulis 8 angka tanggal lahirmu, ya: DDMMYYYY.';busy=false;input.focus();return;}
    button.disabled=true;button.textContent='Membuka…';error.textContent='';
    try {gift=await unlock(date);input.value='';save();render();}
    catch(e) {error.textContent=e instanceof Error&&e.message==='unavailable'?'Hadiahnya belum bisa dimuat. Coba lagi sebentar, ya.':'Tanggalnya belum cocok. Coba lagi, ya.';button.disabled=false;button.textContent='Buka hadiah';input.focus();}
    finally {busy=false;}
  });
}
function chapterTitle(index:number) {return gift!.content.chapters[index] || '';}
function renderRoute(index:number) {
  const board=BOARDS[index], chapter=index===0?1:3;
  shell(`<section class="game-section"><div class="chapter-heading"><span class="eyebrow">BAB ${String(chapter).padStart(2,'0')} / 03</span><span id="stamp" class="stamp">BELUM DIBUKA</span></div><h1 class="chapter-title">${escape(chapterTitle(chapter-1))}</h1><p class="instruction">Sambungkan angka secara berurutan.<br>Lewati semua kotak, lalu berhenti di angka terakhir.</p><div class="board-wrap"><div id="board" class="route-board" style="--size:${board.size}" role="group" aria-label="Puzzle jalur ${board.size} kali ${board.size}"><svg class="path-layer" viewBox="0 0 ${board.size*100} ${board.size*100}" aria-hidden="true"><polyline id="drawn-path" points="" /></svg>${Array.from({length:board.size**2},(_,i)=>{
    const cell:Cell=[Math.floor(i/board.size)+1,i%board.size+1];const cp=board.checkpoints.findIndex(c=>sameCell(c,cell));
    return `<button class="cell" data-row="${cell[0]}" data-col="${cell[1]}" aria-label="Baris ${cell[0]}, kolom ${cell[1]}${cp<0?'':', angka '+(cp+1)}"><span class="${cp<0?'cell-dot':'checkpoint'}">${cp<0?'':cp+1}</span></button>`;
  }).join('')}${index===1?'<span class="wall" role="img" aria-label="Dinding antara baris 3 dan 4, kolom 4"></span>':''}</div><div class="board-caption mono"><span id="path-count"></span><span>${index===1?'garis merah = tidak bisa dilewati':'geser atau ketuk kotaknya'}</span></div></div><div class="game-controls"><button id="undo" class="secondary">Undo</button><button id="reset" class="secondary">Ulang</button><button id="hint" class="secondary hint">Bantu satu langkah</button></div><p id="route-status" class="route-status" role="status">Mulai dari angka 1. Pelan-pelan aja.</p><button id="skip" class="text-button skip">Buka memorinya aja</button></section>`,chapter);
  const el=document.getElementById('board')!;
  let pointer:number|null=null;
  let solved=isSolved(board,state.paths[index]);
  function draw() {
    const path=state.paths[index];
    document.getElementById('drawn-path')!.setAttribute('points',path.map(([r,c])=>`${(c-.5)*100},${(r-.5)*100}`).join(' '));
    el.querySelectorAll<HTMLElement>('.cell').forEach(cell=>{const c:Cell=[+cell.dataset.row!,+cell.dataset.col!];cell.classList.toggle('visited',path.some(p=>sameCell(p,c)));cell.classList.toggle('current',path.length>0&&sameCell(path[path.length-1],c));});
    document.getElementById('path-count')!.textContent=`${path.length} / ${board.size**2} kotak`;
    (document.getElementById('undo') as HTMLButtonElement).disabled=path.length===0;
  }
  function finish() {
    solved=true;save();el.classList.add('solved');document.getElementById('stamp')!.textContent='TERBUKA';document.getElementById('stamp')!.classList.add('is-open');
    document.getElementById('route-status')!.textContent='Sampai. Ada momen yang menunggu.';
    document.getElementById('skip')!.textContent='Buka memorinya';document.getElementById('skip')!.className='primary';
    ['undo','reset','hint'].forEach(id=>(document.getElementById(id) as HTMLButtonElement).disabled=true);
    announce('Jalur selesai. Buka memorinya.');
  }
  function update(path:Cell[]) {state.paths[index]=path;save();draw();if(isSolved(board,path))finish();}
  function visit(cell:Cell,interpolate=false) {
    if(solved)return;
    const old=state.paths[index], next=interpolate?extendTowardCell(board,old,cell):extendPath(board,old,cell);
    if(next!==old)update(next);
    else if(!old.length||!sameCell(old[old.length-1],cell)){el.classList.remove('invalid');void el.offsetWidth;el.classList.add('invalid');document.getElementById('route-status')!.textContent='Coba kotak di sebelah jalur, atau mundur satu langkah.';}
  }
  function fromPoint(x:number,y:number):Cell|null {const r=el.getBoundingClientRect();if(x<r.left||x>=r.right||y<r.top||y>=r.bottom)return null;return [Math.floor((y-r.top)/r.height*board.size)+1,Math.floor((x-r.left)/r.width*board.size)+1];}
  el.addEventListener('pointerdown',e=>{const event=e as PointerEvent;if(event.button!==0||pointer!==null||solved)return;pointer=event.pointerId;el.setPointerCapture(pointer);const c=fromPoint(event.clientX,event.clientY);if(c)visit(c);});
  el.addEventListener('pointermove',e=>{const event=e as PointerEvent;if(event.pointerId!==pointer)return;const samples=event.getCoalescedEvents?.()??[];for(const sample of samples.length?samples:[event]){const c=fromPoint(sample.clientX,sample.clientY);if(c)visit(c,true);}});
  const release=(e:Event)=>{const event=e as PointerEvent;if(pointer===event.pointerId){if(el.hasPointerCapture(pointer))el.releasePointerCapture(pointer);pointer=null;}};
  el.addEventListener('pointerup',release);el.addEventListener('pointercancel',release);el.addEventListener('lostpointercapture',()=>{pointer=null;});
  el.querySelectorAll<HTMLButtonElement>('.cell').forEach(cell=>{
    cell.addEventListener('click',e=>{if(e.detail===0)visit([+cell.dataset.row!,+cell.dataset.col!]);});
    cell.addEventListener('keydown',e=>{const offsets:Record<string,Cell>={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};if(offsets[e.key]){e.preventDefault();const [dr,dc]=offsets[e.key];el.querySelector<HTMLButtonElement>(`[data-row="${+cell.dataset.row!+dr}"][data-col="${+cell.dataset.col!+dc}"]`)?.focus();}});
  });
  on('undo',()=>{if(!solved)update(state.paths[index].slice(0,-1));});
  on('reset',()=>{if(!solved)update([]);});
  on('hint',()=>{if(!solved){update(hintPath(board,state.paths[index]));if(!solved)document.getElementById('route-status')!.textContent='Satu langkah sudah dibantu. Lanjut dari ujung jalur, ya.';}});
  on('skip',()=>go(index===0?'reveal1':'reveal3',index===0?0:5));
  draw();if(solved)finish();
}
function renderSwap() {
  const photo=gift!.photos[2+state.round];
  const tiles=state.tiles[state.round];
  const solved=photoSolved(tiles);
  shell(`<section class="game-section photo-game">
    <div class="chapter-heading"><span class="eyebrow">BAB 02 / 03</span><span class="stamp ${solved?'is-open':''}">${solved?'TERBUKA':'BELUM DIBUKA'}</span></div>
    <h1 class="chapter-title">${escape(chapterTitle(1))}</h1>
    <div class="photo-rounds" aria-label="Foto ${state.round+1} dari 3">${[0,1,2].map(i=>`<span class="${i===state.round?'active':i<state.round?'done':''}" ${i===state.round?'aria-current="step"':''}>Foto ${i+1}</span>`).join('')}</div>
    <p class="instruction">Ketuk dua potongan untuk menukar tempatnya.<br>Susun sampai fotonya utuh lagi.</p>
    <div class="swap-board ${solved?'solved':''}" style="--photo-ratio:${photoRatio(photo)}" role="group" aria-label="Puzzle foto sembilan potongan">${tiles.map((tile,i)=>`<button class="tile ${selectedTile===i?'selected':''}" data-tile="${i}" aria-label="Potongan posisi ${i+1}" aria-pressed="${selectedTile===i}" ${solved?'disabled':''} style="${pieceStyle(photo,tile)}"></button>`).join('')}</div>
    <div class="puzzle-actions">
      <p class="route-status" role="status">${solved?'Pas. Sekarang, buka fotonya.':selectedTile===null?'Pilih satu potongan dulu.':'Pilih potongan kedua untuk ditukar.'}</p>
      <div class="game-controls"><button id="swap-reset" class="secondary" ${solved?'disabled':''}>Ulang</button><button id="swap-hint" class="secondary" ${solved?'disabled':''}>Bantu satu langkah</button></div>
      <button id="reference" class="text-button photo-reference">Intip foto utuh</button>
      <button id="skip" class="${solved?'primary':'text-button skip'}">${solved?'Buka memorinya':'Buka memorinya aja'}</button>
    </div>
  </section>`,2);
  document.querySelectorAll<HTMLButtonElement>('[data-tile]').forEach(b=>b.addEventListener('click',()=>{
    const i=+b.dataset.tile!;
    if(selectedTile===null)selectedTile=i;
    else if(selectedTile===i)selectedTile=null;
    else{state.tiles[state.round]=swapTiles(tiles,selectedTile,i);selectedTile=null;save();}
    renderSwap();
    document.querySelector<HTMLButtonElement>(photoSolved(state.tiles[state.round])?'#skip':`[data-tile="${i}"]`)?.focus({preventScroll:true});
  }));
  on('swap-reset',()=>{state.tiles[state.round]=[...INITIAL_SWAPS[state.round]];selectedTile=null;save();renderSwap();document.getElementById('swap-reset')?.focus({preventScroll:true});});
  on('swap-hint',()=>{state.tiles[state.round]=photoHint(tiles);selectedTile=null;save();renderSwap();document.getElementById(photoSolved(state.tiles[state.round])?'skip':'swap-hint')?.focus({preventScroll:true});});
  on('reference',()=>showFull(photo));
  on('skip',()=>go('reveal2',2+state.round));
}
function photoRatio(photo:Photo) {return (photo.width||1)/(photo.height||1);}
function pieceStyle(photo:Photo,tile:number) {return `background-image:url('${photo.url}');background-position:${tile%3*50}% ${Math.floor(tile/3)*50}%;`;}
function renderCompletion() {
  const photo=gift!.photos[5], solved=completionSolved(state.placed);
  shell(`<section class="game-section photo-game completion-game">
    <div class="chapter-heading"><span class="eyebrow">BAB 03 / 03</span><span class="stamp ${solved?'is-open':''}">${solved?'TERBUKA':'BELUM DIBUKA'}</span></div>
    <h1 class="chapter-title">${escape(chapterTitle(2))}</h1>
    <p class="instruction">Ada tiga potongan yang belum terpasang.<br>Pilih potongannya, lalu ketuk tempat yang pas.</p>
    <div class="completion-board ${solved?'solved':''}" style="--photo-ratio:${photoRatio(photo)}" role="group" aria-label="Foto dengan tiga bagian yang perlu dilengkapi">${Array.from({length:9},(_,tile)=>{
      const gap=MISSING_TILES.includes(tile), filled=state.placed.includes(tile);
      return `<button class="photo-slot ${gap&&!filled?'gap':'filled'}" data-slot="${tile}" ${!gap||filled?'disabled':''} aria-label="${gap&&!filled?'Tempat kosong':'Bagian terpasang'}, baris ${Math.floor(tile/3)+1}, kolom ${tile%3+1}" style="${!gap||filled?pieceStyle(photo,tile):''}">${gap&&!filled?'<span aria-hidden="true">+</span>':''}</button>`;
    }).join('')}</div>
    <div class="piece-tray" style="--photo-ratio:${photoRatio(photo)}" role="group" aria-label="Pilih potongan foto">${[7,1,4].map((piece,i)=>`<button class="photo-piece ${state.placed.includes(piece)?'placed':''} ${selectedPiece===piece?'selected':''}" data-piece="${piece}" aria-label="Potongan ${i+1}${state.placed.includes(piece)?', sudah terpasang':''}" aria-pressed="${selectedPiece===piece}" ${state.placed.includes(piece)?'disabled':''} style="${pieceStyle(photo,piece)}"></button>`).join('')}</div>
    <div class="puzzle-actions">
      <p class="route-status" role="status">${solved?'Lengkap. Satu foto lagi sudah terbuka.':pieceFeedback||(selectedPiece===null?'Pilih potongan dari tiga gambar di bawah foto.':'Sekarang ketuk tempat kosong yang cocok.')}</p>
      <div class="game-controls"><button id="completion-reset" class="secondary" ${solved?'disabled':''}>Ulang</button><button id="completion-hint" class="secondary" ${solved?'disabled':''}>Bantu satu langkah</button></div>
      <button id="reference" class="text-button photo-reference">Intip foto utuh</button>
      <button id="skip" class="${solved?'primary':'text-button skip'}">${solved?'Buka memorinya':'Buka memorinya aja'}</button>
    </div>
  </section>`,3);
  document.querySelectorAll<HTMLButtonElement>('[data-piece]').forEach(button=>button.addEventListener('click',()=>{
    const piece=+button.dataset.piece!;selectedPiece=selectedPiece===piece?null:piece;pieceFeedback='';renderCompletion();
    document.querySelector<HTMLButtonElement>(`[data-piece="${piece}"]`)?.focus({preventScroll:true});
  }));
  document.querySelectorAll<HTMLButtonElement>('.photo-slot.gap').forEach(button=>button.addEventListener('click',()=>{
    const slot=+button.dataset.slot!;
    if(selectedPiece===null)pieceFeedback='Pilih satu potongan di bawah foto dulu, ya.';
    else {
      const updated=placePiece(state.placed,selectedPiece,slot);
      if(updated===state.placed)pieceFeedback='Belum pas di situ. Coba tempat kosong lainnya.';
      else{state.placed=updated;selectedPiece=null;pieceFeedback='Pas. Lanjutkan dengan potongan berikutnya.';save();}
    }
    renderCompletion();
    document.querySelector<HTMLButtonElement>(completionSolved(state.placed)?'#skip':selectedPiece===null?'.photo-piece:not(:disabled)':`[data-slot="${slot}"]`)?.focus({preventScroll:true});
  }));
  on('completion-reset',()=>{state.placed=[];selectedPiece=null;pieceFeedback='';save();renderCompletion();document.getElementById('completion-reset')?.focus({preventScroll:true});});
  on('completion-hint',()=>{state.placed=completionHint(state.placed);selectedPiece=null;pieceFeedback='Satu potongan sudah terpasang.';save();renderCompletion();document.getElementById(completionSolved(state.placed)?'skip':'completion-hint')?.focus({preventScroll:true});});
  on('reference',()=>showFull(photo));
  on('skip',()=>go('reveal3',5));
}
function photoFrame(photo:Photo,index:number,album=false) {
  return `<figure class="photo-frame ${index%2===0?'lean-left':'lean-right'} ${album?'album-photo':''}" style="--photo-ratio:${photoRatio(photo)}"><button id="full-photo" class="photo-button" aria-label="Lihat foto utuh"><img draggable="false" src="${photo.url}" alt="${escape(photo.alt)}" style="object-position:${photo.focalPoint?.join('% ')||'50% 50'}%" /></button><figcaption><span class="mono">${photo.dateLabel?escape(photo.dateLabel):String(index+1).padStart(2,'0')+' / 07'}</span><span class="photo-mark" aria-hidden="true">✳</span></figcaption></figure>`;
}
function renderPhotos() {
  const album=state.stage==='album';
  const bounds=album?[0,6]:state.stage==='reveal1'?[0,1]:state.stage==='reveal2'?[2+state.round,2+state.round]:[5,5];
  state.photo=Math.max(bounds[0],Math.min(bounds[1],state.photo));
  state.revealed=Math.max(state.revealed,state.photo+1);save();
  const photo=gift!.photos[state.photo], chapter=state.stage==='reveal1'?1:state.stage==='reveal2'?2:3;
  shell(`<section class="memory ${album?'album':''}"><div class="chapter-heading"><span class="eyebrow">${album?'ALBUM / SEMUANYA DI SINI':'BAB '+String(chapter).padStart(2,'0')+' / TERBUKA'}</span><span class="stamp is-open">${album?'TERSIMPAN':'TERBUKA'}</span></div>${album?'<h1 class="album-title">Bisa dibuka<br>lagi dan lagi.</h1>':'<p class="memory-heading">'+escape(chapterTitle(chapter-1))+'</p>'}<div id="swipe-zone">${photoFrame(photo,state.photo,album)}</div>${photo.caption?`<p class="caption">${escape(photo.caption)}</p>`:''}<div class="photo-navigation"><button id="previous" class="secondary" ${state.photo===bounds[0]?'disabled':''}>Sebelumnya</button><span class="mono">${state.photo-bounds[0]+1} / ${bounds[1]-bounds[0]+1}</span><button id="next" class="${album?'secondary':'primary'}" ${album&&state.photo===bounds[1]?'disabled':''}>${state.photo===bounds[1]&&!album?'Lanjut':'Berikutnya'}</button></div><p class="photo-tip mono">geser fotonya · ketuk untuk lihat utuh</p>${album?'<button id="to-closing" class="text-button">Kembali ke penutup</button>':''}</section>`,chapter);
  const previous=()=>{if(state.photo>bounds[0])go(state.stage,state.photo-1);};
  if(!album && (state.stage==='reveal1'||state.stage==='reveal3')) {
    const routeIndex=state.stage==='reveal1'?0:1, board=BOARDS[routeIndex], path=state.paths[routeIndex];
    if(isSolved(board,path)) {
      const ribbon=document.createElement('div');ribbon.className='route-ribbon';ribbon.setAttribute('aria-hidden','true');
      ribbon.innerHTML=`<svg viewBox="0 0 ${board.size*100} ${board.size*100}"><polyline points="${path.map(([r,c])=>`${(c-.5)*100},${(r-.5)*100}`).join(' ')}" /></svg><span></span>`;
      document.getElementById('swipe-zone')!.prepend(ribbon);
    }
  }
  const next=()=>{
    if(state.photo<bounds[1])go(state.stage,state.photo+1);
    else if(!album){
      if(state.stage==='reveal1')go('swap');
      else if(state.stage==='reveal2'&&state.round<2){state.round+=1;go('swap');}
      else go(state.stage==='reveal2'?'complete':'closing');
    }
  };
  on('previous',previous);on('next',next);on('to-closing',()=>go('closing'));on('full-photo',()=>showFull(photo));
  let start:{x:number,y:number}|null=null;
  const zone=document.getElementById('swipe-zone')!;
  zone.addEventListener('pointerdown',e=>{const p=e as PointerEvent;start={x:p.clientX,y:p.clientY};});
  zone.addEventListener('pointerup',e=>{const p=e as PointerEvent;if(start){const dx=p.clientX-start.x,dy=p.clientY-start.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){zone.addEventListener('click',e=>e.stopImmediatePropagation(),{once:true,capture:true});dx<0?next():previous();}start=null;}});
  zone.addEventListener('pointercancel',()=>{start=null;});
  if(album){
    const restart=document.createElement('button');restart.id='restart';restart.className='text-button';restart.textContent='Main lagi dari awal';
    document.querySelector('.album')!.append(restart);
    restart.addEventListener('click',()=>{const revealed=state.revealed;state=fresh();state.revealed=revealed;go('cover');});
  }
}
function renderClosing() {
  state.revealed=7;save();
  shell(`<section class="closing"><div class="eyebrow">UNTUKMU, HARI INI</div>${photoFrame(gift!.photos[6],6)}<h1>${escape(gift!.content.closing)}</h1><span class="closing-line" aria-hidden="true"></span><button id="album" class="primary">Lihat semua foto</button><p class="mono">tujuh momen. satu album kecil.</p></section>`,3);
  on('album',()=>go('album',0));on('full-photo',()=>showFull(gift!.photos[6]));
}
function showFull(photo:Photo) {
  const dialog=document.createElement('dialog');dialog.className='full-photo-dialog';dialog.setAttribute('aria-label','Foto utuh');
  dialog.innerHTML=`<button class="secondary close-photo" autofocus>Tutup foto</button><img draggable="false" src="${photo.url}" alt="${escape(photo.alt)}" /><p class="mono">Cubit layar untuk memperbesar.</p>`;
  document.body.append(dialog);dialog.querySelector('button')!.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>dialog.remove());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.showModal();
}
render();
