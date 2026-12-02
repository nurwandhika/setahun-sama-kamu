import './style.css';
import { unlock, type Gift, type Photo } from './content.ts';
import { BOARDS, extendPath, extendTowardCell, hintPath, isSolved, sameCell, validPath, type Cell } from './game.ts';

type Stage = 'cover'|'route1'|'reveal1'|'swap'|'reveal2'|'route2'|'reveal3'|'closing'|'album';
interface Progress { version:1; stage:Stage; photo:number; paths:Cell[][]; tiles:number[]; revealed:number; }
const stages:Stage[] = ['cover','route1','reveal1','swap','reveal2','route2','reveal3','closing','album'];
const storageKey = 'gift-progress-v1';
const app = document.querySelector<HTMLDivElement>('#app')!;
let gift:Gift | null = null;
let state = restore();
let selectedTile:number|null = null;
let busy = false;
const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
function fresh():Progress {return {version:1,stage:'cover',photo:0,paths:[[],[]],tiles:[1,0,2,3,7,5,6,4,8],revealed:0};}
function restore():Progress {
  try {
    const s=JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (s?.version!==1 || !stages.includes(s.stage) || !Number.isInteger(s.photo) || s.photo<0 || s.photo>6 || !Number.isInteger(s.revealed) || s.revealed<0 || s.revealed>7 || !Array.isArray(s.paths) || s.paths.length!==2 || !s.paths.every((p:Cell[],i:number)=>validPath(BOARDS[i],p)) || !Array.isArray(s.tiles) || s.tiles.length!==9 || !s.tiles.every((v:unknown)=>Number.isInteger(v)) || [...s.tiles].sort().join('')!=='012345678') return fresh();
    return {version:1,stage:s.stage,photo:s.photo,paths:s.paths,tiles:s.tiles,revealed:s.revealed};
  } catch {return fresh();}
}
function save() {try {localStorage.setItem(storageKey,JSON.stringify(state));} catch {/* Browsing still works with storage disabled. */}}
function go(stage:Stage,photo=0) {state.stage=stage;state.photo=photo;selectedTile=null;save();render();}
function on(id:string,callback:()=>void) {document.getElementById(id)?.addEventListener('click',callback);}
function shell(body:string,chapter=0) {
  app.innerHTML=`<div class="page ${state.stage==='cover'?'cover-page':''}"><header class="masthead"><span class="edition">${gift?escape(gift.content.recipient)+' / '+escape(gift.content.age):'UNTUK DIBUKA PELAN-PELAN'}</span>${gift?'<button id="lock" class="text-button small" aria-label="Kunci hadiah">Kunci</button>':'<span class="seal-mark" aria-hidden="true">✳</span>'}</header>${gift?`<div class="chapter-track" aria-label="Bab ${chapter} dari 3"><span style="width:${chapter/3*100}%"></span></div>`:''}<main id="main" tabindex="-1">${body}</main><footer><span>sedikit waktu, banyak cerita.</span><span class="footer-mark" aria-hidden="true">✳</span></footer></div><div id="announcement" class="sr-only" aria-live="polite"></div>`;
  on('lock',lock);
}
function announce(message:string) {const el=document.getElementById('announcement');if(el)el.textContent=message;}
function lock() {gift?.photos.forEach(p=>p.url&&URL.revokeObjectURL(p.url));gift=null;document.title='Buka hadiah';render();}
function render() {
  if(!gift) return renderLock();
  document.title='Buka hadiah';
  const stage=state.stage;
  if(stage==='cover') {
    shell(`<section class="cover"><div class="eyebrow">SEBUAH ALBUM KECIL</div><div class="cover-type"><span class="ink-orbit" aria-hidden="true"></span><h1>${escape(gift.content.title)}</h1><span class="cover-star" aria-hidden="true">✳</span></div><div class="cover-bottom"><p>Tiga permainan kecil.<br>Beberapa momen untuk dibuka lagi.</p><button id="start" class="primary">Mulai</button></div><div class="cover-note mono">disimpan baik-baik. dibuka hari ini.</div></section>`);
    on('start',()=>go('route1'));
  } else if(stage==='route1'||stage==='route2') renderRoute(stage==='route1'?0:1);
  else if(stage==='swap') renderSwap();
  else if(stage==='closing') renderClosing();
  else renderPhotos();
  document.querySelector<HTMLElement>('#main')?.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:'instant'});
}
function renderLock() {
  shell(`<section class="unlock"><div class="envelope" aria-hidden="true"><span class="envelope-flap"></span><span class="wax">✳</span></div><div class="eyebrow">ADA SESUATU UNTUKMU</div><h1>Buka hadiah<span class="red">.</span></h1><p>Masukkan kata sandi yang dikirim<br>bersama hadiah ini.</p><form id="unlock-form"><label for="password">Kata sandi</label><div class="password-wrap"><input id="password" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" required placeholder="Kata sandinya di sini" aria-describedby="unlock-error" /><button id="show-password" type="button" class="text-button small" aria-label="Tampilkan kata sandi">Lihat</button></div><p id="unlock-error" class="error" role="status"></p><button class="primary" type="submit">Buka hadiah</button></form><span class="lock-note mono">hanya terbuka dengan kata sandimu</span></section>`);
  on('show-password',()=>{const input=document.querySelector<HTMLInputElement>('#password')!;input.type=input.type==='password'?'text':'password';const b=document.getElementById('show-password')!;b.textContent=input.type==='password'?'Lihat':'Sembunyikan';b.setAttribute('aria-label',input.type==='password'?'Tampilkan kata sandi':'Sembunyikan kata sandi');});
  document.getElementById('unlock-form')!.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;busy=true;
    const input=document.querySelector<HTMLInputElement>('#password')!;
    const button=document.querySelector<HTMLButtonElement>('#unlock-form .primary')!;
    const error=document.getElementById('unlock-error')!;
    button.disabled=true;button.textContent='Membuka…';error.textContent='';
    try {gift=await unlock(input.value);input.value='';render();}
    catch(e) {error.textContent=e instanceof Error&&e.message==='unavailable'?'Hadiahnya belum bisa dimuat. Coba lagi sebentar, ya.':'Kata sandinya belum cocok. Coba lagi, ya.';button.disabled=false;button.textContent='Buka hadiah';input.focus();}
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
  const photo=gift!.photos[2];
  const solved=state.tiles.every((v,i)=>v===i);
  shell(`<section class="game-section"><div class="chapter-heading"><span class="eyebrow">BAB 02 / 03</span><span class="stamp ${solved?'is-open':''}">${solved?'TERBUKA':'BELUM DIBUKA'}</span></div><h1 class="chapter-title">${escape(chapterTitle(1))}</h1><p class="instruction">Satu foto, sembilan potongan.<br>Ketuk dua potongan untuk menukar tempatnya.</p><div class="swap-board ${solved?'solved':''}" role="group" aria-label="Puzzle foto sembilan potongan">${state.tiles.map((tile,i)=>`<button class="tile ${selectedTile===i?'selected':''}" data-tile="${i}" aria-label="Potongan posisi ${i+1}" aria-pressed="${selectedTile===i}" ${solved?'disabled':''} style="background-image:url('${photo.url}');background-position:${tile%3*50}% ${Math.floor(tile/3)*50}%"></button>`).join('')}</div><p class="route-status" role="status">${solved?'Pas. Sekarang, lihat fotonya utuh.':selectedTile===null?'Pilih satu potongan dulu.':'Sekarang pilih potongan untuk ditukar.'}</p><div class="game-controls"><button id="swap-reset" class="secondary" ${solved?'disabled':''}>Ulang</button><button id="swap-hint" class="secondary" ${solved?'disabled':''}>Bantu satu langkah</button></div><button id="skip" class="${solved?'primary':'text-button skip'}">${solved?'Buka memorinya':'Buka memorinya aja'}</button></section>`,2);
  document.querySelectorAll<HTMLButtonElement>('[data-tile]').forEach(b=>b.addEventListener('click',()=>{
    const i=+b.dataset.tile!;
    if(selectedTile===null)selectedTile=i;else if(selectedTile===i)selectedTile=null;else{[state.tiles[selectedTile],state.tiles[i]]=[state.tiles[i],state.tiles[selectedTile]];selectedTile=null;save();}
    renderSwap();document.querySelector<HTMLButtonElement>(state.tiles.every((v,i)=>v===i)?'#skip':`[data-tile="${i}"]`)?.focus({preventScroll:true});
  }));
  on('swap-reset',()=>{state.tiles=fresh().tiles;selectedTile=null;save();renderSwap();document.getElementById('swap-reset')?.focus({preventScroll:true});});
  on('swap-hint',()=>{const i=state.tiles.findIndex((v,i)=>v!==i);if(i>=0){const j=state.tiles.indexOf(i);[state.tiles[i],state.tiles[j]]=[state.tiles[j],state.tiles[i]];selectedTile=null;save();renderSwap();document.getElementById(state.tiles.every((v,i)=>v===i)?'skip':'swap-hint')?.focus({preventScroll:true});}});
  on('skip',()=>go('reveal2',2));
}
function photoFrame(photo:Photo,index:number,album=false) {
  return `<figure class="photo-frame ${index%2===0?'lean-left':'lean-right'} ${album?'album-photo':''}"><button id="full-photo" class="photo-button" aria-label="Lihat foto utuh"><img draggable="false" src="${photo.url}" alt="${escape(photo.alt)}" style="object-position:${photo.focalPoint?.join('% ')||'50% 50'}%" /></button><figcaption><span class="mono">${photo.dateLabel?escape(photo.dateLabel):String(index+1).padStart(2,'0')+' / 07'}</span><span class="photo-mark" aria-hidden="true">✳</span></figcaption></figure>`;
}
function renderPhotos() {
  const album=state.stage==='album';
  const bounds=album?[0,6]:state.stage==='reveal1'?[0,1]:state.stage==='reveal2'?[2,4]:[5,5];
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
  const next=()=>{if(state.photo<bounds[1])go(state.stage,state.photo+1);else if(!album)go(state.stage==='reveal1'?'swap':state.stage==='reveal2'?'route2':'closing');};
  on('previous',previous);on('next',next);on('to-closing',()=>go('closing'));on('full-photo',()=>showFull(photo));
  let start:{x:number,y:number}|null=null;
  const zone=document.getElementById('swipe-zone')!;
  zone.addEventListener('pointerdown',e=>{const p=e as PointerEvent;start={x:p.clientX,y:p.clientY};});
  zone.addEventListener('pointerup',e=>{const p=e as PointerEvent;if(start){const dx=p.clientX-start.x,dy=p.clientY-start.y;if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5){zone.addEventListener('click',e=>e.stopImmediatePropagation(),{once:true,capture:true});dx<0?next():previous();}start=null;}});
  zone.addEventListener('pointercancel',()=>{start=null;});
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

