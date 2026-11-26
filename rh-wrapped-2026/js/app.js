/* RH Wrapped 2026 — compositor determinístico. Sem bibliotecas ou rede. */
(async () => {
  'use strict';
  if(window.WrappedProject) await window.WrappedProject.ready();
  let C = window.WrappedProject?.get() || window.SHOW_CONTENT;
  const $ = id => document.getElementById(id);
  const clamp = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
  const smooth = x => { x=clamp(x);return x*x*(3-2*x); };
  const ease = x => 1-Math.pow(1-clamp(x),3);
  const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const media = value => {
    const path=typeof value==='string'?value:'';
    if(/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(path))return path;
    const local=/^assets\/[a-z0-9_./-]+$/i.test(path)&&!path.includes('..')?path:'assets/photos/portrait-01.svg';
    return window.WRAPPED_ASSETS?.[local] || local;
  };
  if(!C){ $('status').textContent='Conteúdo não carregado. Confira a pasta content.';$('status').classList.add('visible');return; }
  const duration=C.duration;
  const record = (cls='',label='RH<br>WRAPPED',year=C.year) => `<div class="vinyl ${cls}"><div class="vinyl-label"><span>${label}</span><b>${esc(year)}</b></div></div>`;
  const kicker = (n,t) => `<p class="scene-kicker">${n} / ${t}</p>`;
  let scenes=[],chapterButtons=[],nodes={};
  function buildScenes(){
  const cards=C.people.map((p,i)=>`<div class="artist" style="left:${(1920-Math.min(6,C.people.length)*278)/2+(i%6)*278}px"><img src="${media(p.image)}" alt="${esc(p.name)}"><div class="artist-info"><b>${esc(p.name)}</b><span>${esc(p.role)}</span></div></div>`).join('');
  $('scenes').innerHTML=`
    <section id="scene-opening" class="scene opening" aria-label="Ato 1: Abertura" aria-hidden="true">
      <div class="opening-orbit"></div><div class="record-halo"></div>
      <div class="opening-copy">${kicker('01','O SHOW VAI COMEÇAR')}<p class="opening-credit">RH MATRICIAL</p><p class="opening-credit">PROJETOS</p><p class="opening-credit">RH ONLINE</p></div>
      <div class="opening-year">2026</div><div class="opening-subtitle">O nosso ano. No volume máximo.</div>
      ${record('opening-record')}<div class="tonearm"><div class="arm-pivot"></div><div class="arm-shaft"></div><div class="arm-head"></div></div>
      <div class="opening-caption">CELEBRAR QUEM SOMOS <span>—</span> LADO A</div>
    </section>
    <section id="scene-stars" class="scene stars" aria-label="Ato 2: Estrelas" aria-hidden="true">
      ${[200,690,1200].map(x=>`<div class="spotlight" style="left:${x}px"></div>`).join('')}
      <div class="scene-head">${kicker('02','AS ESTRELAS')}<h2 class="display">O nosso<br><em>line-up.</em></h2></div>
      <div class="lineup-quote">Todo grande espetáculo<br>precisa de <em>grandes artistas.</em></div><div class="lineup-word">JUNTOS</div>${cards}<div class="lineup-footer">CADA TALENTO, UMA FREQUÊNCIA. JUNTOS, O NOSSO SOM.</div>
    </section>
    <section id="scene-hits" class="scene hits" aria-label="Ato 3: Hits" aria-hidden="true">
      <div class="scene-head">${kicker('03','NO REPEAT')}<h2 class="display">Os nossos<br><em>grandes hits.</em></h2></div>
      <div class="jukebox">${record('mini-vinyl')}<div class="album"><img id="hit-cover" alt="Capa abstrata de entrega fictícia"><div class="album-meta"><span>RH WRAPPED</span><span id="album-number">01 / 03</span></div></div></div>
      <div class="hit-data"><span class="hit-track" id="hit-track"></span><h3 class="hit-title" id="hit-title"></h3><div class="hit-number" id="hit-number">0</div><p class="hit-unit" id="hit-unit"></p><span class="fiction-label">INDICADOR FICTÍCIO · DEMONSTRAÇÃO</span><p class="hit-note" id="hit-note"></p></div>
      <div class="hit-progress"><span></span></div><div class="hit-impact" id="hit-impact"></div>
    </section>
    <section id="scene-feats" class="scene feats" aria-label="Ato 4: Feats" aria-hidden="true">
      <div class="scene-head">${kicker('04','OS FEATS')}<h2 class="display">O melhor<br>acontece<br><em>em parceria.</em></h2><p class="feats-subtitle">Quando a gente soma,<br>o som vai além.</p></div>
      <div class="waveform" aria-hidden="true">${Array.from({length:65},()=>'<i></i>').join('')}</div>
      <div class="duet">${record('','ÁREA<br>PARCEIRA','A')}${record('','ÁREA<br>PARCEIRA','B')}</div><div class="feats-plus">+</div>
      <div class="partner-label partner-a">${esc(C.partners[0].name)}<span>PARCERIA ILUSTRATIVA</span></div><div class="partner-label partner-b">${esc(C.partners[1].name)}<span>PARCERIA ILUSTRATIVA</span></div>
      <p class="feats-result">Áreas e resultado conjunto a validar.<br>Este é um exemplo de composição.</p>
    </section>
    <section id="scene-memories" class="scene memories" aria-label="Ato 5: Registros" aria-hidden="true">
      <div class="memory-background"></div><div class="film-strip"></div><div class="scene-head">${kicker('05','ENTRE UMA BATIDA E OUTRA')}<h2 class="display">O que a gente<br><em>leva daqui.</em></h2></div>
      <p class="memory-caption">Os encontros.<br>As trocas.<br>O que fica além dos números.</p>
      <div class="polaroid photo-main"><img id="memory-main" alt="Registro provisório ilustrativo"><span id="memory-caption"></span></div><div class="polaroid photo-secondary"><img id="memory-secondary" alt="Registro provisório ilustrativo"><span>Memórias em construção.</span></div><span class="memory-time" id="memory-time"></span>
    </section>
    <section id="scene-backstage" class="scene backstage" aria-label="Ato 6: Bastidores" aria-hidden="true">
      <div class="scene-head">${kicker('06','LADO B / BASTIDORES')}<h2 class="display">Dá o<br>rewind.</h2></div><span class="rewind-mark">◀◀ &nbsp; REC. / REWIND</span>
      <div class="cassette"><div class="cassette-label"><b>CELEBRAR QUEM SOMOS</b><span>B</span><div class="tape-window"><div class="reel"></div><div class="reel"></div></div></div><div class="cassette-foot"></div></div>
      <p class="backstage-quote">Mas nem todo hit<br>nasceu de primeira...</p><div class="backstage-insight"><b id="backstage-title"></b><span id="backstage-text"></span></div><span class="fiction-label">RELATO ILUSTRATIVO · A VALIDAR</span>
      <div class="rewind-thumbs">${C.memories.slice(0,3).reverse().map(m=>`<img src="${media(m.image)}" alt="Registro ilustrativo rebobinado">`).join('')}</div>
    </section>
    <section id="scene-finale" class="scene finale" aria-label="Ato 7: Encerramento" aria-hidden="true">
      ${kicker('07','CELEBRAR QUEM SOMOS')}<div class="finale-star">✳</div>${record('finale-record')}
      <h2 class="closing-quote">Os números contam<br>o que entregamos.<br><em>As pessoas contam<br>por que tudo isso<br>foi possível.</em></h2>
      <div class="closing-next"><strong>2026.</strong><h2>Que venham<br>os próximos hits.</h2></div><div class="album-title">CELEBRAR QUEM SOMOS — 2026<br><small>UM ÁLBUM FEITO DE GENTE.</small></div>
    </section>`;
  scenes=C.acts.map(a=>$('scene-'+a.id));
  $('chapters').replaceChildren();
  chapterButtons=C.acts.map((a,i)=>{const b=document.createElement('button');b.className='chapter';b.innerHTML=`<span>${String(i+1).padStart(2,'0')}</span>${esc(a.title.toUpperCase())}`;b.setAttribute('aria-label',`Ir para ato ${i+1}: ${a.title}`);b.addEventListener('click',()=>goAct(i));$('chapters').append(b);return b;});
  nodes={credits:[...document.querySelectorAll('.opening-credit')],artists:[...document.querySelectorAll('.artist')],spots:[...document.querySelectorAll('.spotlight')],wave:[...document.querySelectorAll('.waveform i')],reels:[...document.querySelectorAll('.reel')],thumbs:[...document.querySelectorAll('.rewind-thumbs img')]};
  applyCopy();
  wireImages();
  }
  function applyCopy(){
    const copy=C.copy||{};
    const put=(selector,value)=>{const el=document.querySelector(selector);if(el){el.textContent=value;el.style.whiteSpace='pre-line';}};
    const title=(selector,value)=>{const el=document.querySelector(selector);if(!el)return;el.style.fontSize='';const lines=String(value).split('\n');el.innerHTML=lines.map((line,i)=>i===lines.length-1?`<em>${esc(line)}</em>`:esc(line)).join('<br>');const longest=Math.max(...lines.map(x=>x.length));el.style.fontSize=longest>21?Math.max(54,parseFloat(getComputedStyle(el).fontSize)*21/longest)+'px':'';};
    title('.intro h1',C.title.includes('\n')?C.title:C.title.replace(/\s/,'\n'));put('.intro-description',C.subtitle);
    put('.brand-year',C.year);put('.intro .eyebrow',`✳ RH WRAPPED / VOL. ${C.year}`);
    put('.sleeve>span',C.title);put('.sleeve>b',`VOL.\n${C.year}`);put('.intro-vinyl b',C.year);
    put('.header-note',`${C.title.toUpperCase().replace(/\n/g,' ')} — FESTIVAL IMERSIVO`);
    document.querySelector('.stage-topline>span').innerHTML=C.areaNames.map(esc).join(' <b>·</b> ');
    nodes.credits.forEach((el,i)=>el.textContent=C.areaNames[i]);
    put('.opening-year',C.year);put('.opening-subtitle',copy.openingSubtitle);
    put('.opening-caption',`${C.title.toUpperCase().replace(/\n/g,' ')} — LADO A`);
    ['opening','stars','hits','feats','memories','backstage','finale'].forEach((act,i)=>put(`#scene-${act} .scene-kicker`,`${String(i+1).padStart(2,'0')} / ${copy[act+'Kicker']}`));
    ['stars','hits','feats','memories','backstage'].forEach(act=>title(`#scene-${act} .display`,copy[act+'Title']));
    put('.lineup-quote',copy.starsQuote);put('.lineup-footer',copy.starsFooter);
    put('.feats-subtitle',copy.featsSubtitle);put('.feats-result',copy.featsResult);
    ['a','b'].forEach((suffix,i)=>{const el=document.querySelector('.partner-'+suffix);el.replaceChildren();el.append(document.createTextNode(C.partners[i].name));const desc=document.createElement('span');desc.textContent=C.partners[i].description;el.append(desc);});
    put('.memory-caption',copy.memoriesSubtitle);put('.backstage-quote',copy.backstageQuote);put('.cassette-label>b',C.title.toUpperCase().replace(/\n/g,' '));
    const closing=String(copy.closingQuote).split('\n');document.querySelector('.closing-quote').innerHTML=closing.slice(0,2).map(esc).join('<br>')+(closing.length>2?'<br><em>'+closing.slice(2).map(esc).join('<br>')+'</em>':'');
    put('.closing-next strong',`${C.year}.`);put('.closing-next h2',copy.closingTitle);
    const album=document.querySelector('.album-title');album.textContent=`${C.title.toUpperCase().replace(/\n/g,' ')} — ${C.year}`;album.append(document.createElement('br'));const credit=document.createElement('small');credit.textContent=copy.closingCredit;album.append(credit);
    put('.prototype-tag',C.demoMode?'PRÉVIA CRIATIVA · CONTEÚDO FICTÍCIO':'PRÉVIA EM EDIÇÃO · CONTEÚDO A VALIDAR');
    put('.hits .fiction-label',C.demoMode?'INDICADOR FICTÍCIO · DEMONSTRAÇÃO':'INDICADOR EM EDIÇÃO · A VALIDAR');
    put('.backstage .fiction-label',C.demoMode?'RELATO ILUSTRATIVO · A VALIDAR':'BASTIDORES · CONTEÚDO A VALIDAR');
    put('.content-note',C.demoMode?'Fotos ilustrativas e números de exemplo. Identidade e conteúdo sujeitos à validação.':'Prévia em edição. Identidade e conteúdo sujeitos à validação.');
    document.title=`RH Wrapped ${C.year} · ${C.title.replace(/\n/g,' ')}`;
  }
  let audio=null,audioReady=false,audioFailed=false,playing=false,started=false,manual=false,muted=false,t=0,anchor=0,base=0,lastAct=-1,lastHit=-1,lastMemory=-1,lastBack=-1,lastUI=-1,lastFrame=performance.now(),visibleFrames=0,frameTotal=0,largestGap=0,controlsUntil=0,noticeUntil=0;
  const canvas=$('atmosphere'),ctx=canvas.getContext('2d');
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const particles=Array.from({length:75},(_,i)=>({x:((Math.sin(i*127.1)*43758.5453)%1+1)%1*1920,y:((Math.sin(i*311.7)*9178.232)%1+1)%1*1080,r:1+i%3,v:7+i%7}));
  const safeOpacity=(el,x)=>el.style.opacity=clamp(x);
  const tr=(el,value)=>el.style.transform=value;
  function resize(){const fs=!!document.fullscreenElement;const reserve=window.innerWidth<850?183:205;const w=Math.min(window.innerWidth-(fs?0:48),(window.innerHeight-(fs?0:reserve))*16/9);const width=Math.max(150,w);$('screen-shell').style.width=width+'px';$('screen-shell').style.height=width*9/16+'px';$('app').style.setProperty('--shell-width',width+'px');$('stage').style.setProperty('--stage-scale',width/1920);}
  window.addEventListener('resize',resize);document.addEventListener('fullscreenchange',resize);resize();
  function notify(message){$('status').textContent=message;$('status').classList.add('visible');noticeUntil=performance.now()+3500;}
  function actAt(time){for(let i=C.acts.length-1;i>=0;i--)if(time>=C.acts[i].start)return i;return 0;}
  function clockTime(){if(!playing)return t;if(audioReady&&audio?.getTime){const x=audio.getTime();if(Number.isFinite(x))return clamp(x,0,duration);}return clamp(base+(performance.now()-anchor)/1000,0,duration);}
  async function prepareAudio(){if(audioReady||audioFailed)return;try{if(!window.WrappedAudio)throw new Error('Motor de áudio indisponível');audio=audio||new window.WrappedAudio();const ready=await audio.init();if(!ready)throw new Error(audio.lastError||'Contexto de áudio suspenso');audioReady=true;audio.setMuted(muted);}catch(e){audioFailed=true;console.warn('Áudio indisponível:',e);notify('Áudio indisponível neste navegador. O visual continua funcionando.');}}
  let starting=false,diagnosticAt=0,transitionSkip=-1;
  async function play(){if(playing||starting)return;starting=true;const firstAudio=!audioReady&&!audioFailed;await prepareAudio();if(document.hidden){starting=false;return;}if(t>=duration)t=0;started=true;$('intro').hidden=true;$('end-overlay').hidden=true;playing=true;base=t;anchor=performance.now();if(audioReady)audio.play(t);starting=false;updateUI(true);if(firstAudio)notify(audioFailed?'Reprodução visual iniciada':'Som ativado. Bom show!');}
  function pause(){if(!playing)return;t=clockTime();playing=false;if(audioReady)audio.pause();render(t);updateUI(true);}
  function seek(value){const next=clamp(Number(value)||0,0,duration),a=C.acts[actAt(next)];transitionSkip=next-a.start<1.3?a.start+1.3:-1;t=next;base=next;anchor=performance.now();if(audioReady)audio.seek(next,playing&&next<duration);if(next>=duration){playing=false;$('end-overlay').hidden=false;}else $('end-overlay').hidden=true;lastUI=-1;render(t);updateUI(true);}
  function reveal(){if(started)return;started=true;$('intro').hidden=true;}
  function goAct(index){index=clamp(index,0,C.acts.length-1);reveal();seek(C.acts[index].start);if(manual&&playing)pause();notify(`Ato ${index+1} · ${C.acts[index].title}`);}
  function next(){const i=actAt(t);if(i<C.acts.length-1)goAct(i+1);}
  function previous(){const i=actAt(t);goAct(i-1);}
  function toggle(){playing?pause():play();}
  function restart(){reveal();seek(0);if(!playing)render(0);notify('De volta ao primeiro sulco.');}
  async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await $('app').requestFullscreen();showControls();}catch{notify('Use o comando de tela cheia do navegador.');}}
  function showControls(){controlsUntil=performance.now()+3000;$('app').classList.add('controls-visible');}
  $('app').addEventListener('pointermove',showControls,{passive:true});
  $('start').addEventListener('click',play);$('replay').addEventListener('click',()=>{seek(0);play();});$('play').addEventListener('click',toggle);$('restart').addEventListener('click',restart);$('previous').addEventListener('click',previous);$('next').addEventListener('click',next);$('fullscreen').addEventListener('click',fullscreen);
  $('seek').addEventListener('input',e=>{reveal();seek(e.target.value);});
  $('mode').addEventListener('click',()=>{manual=!manual;$('mode').innerHTML=(manual?'MANUAL':'AUTO')+' <span>↔</span>';notify(manual?'Modo manual: pausa ao final de cada ato.':'Modo automático: 5 minutos contínuos.');});
  $('mute').addEventListener('click',()=>{muted=!muted;audio?.setMuted(muted);$('mute').innerHTML=(muted?'MUDO':'SOM')+' <span>'+(muted?'×':'◖))')+'</span>';$('mute').setAttribute('aria-pressed',String(muted));$('mute').setAttribute('aria-label',muted?'Ativar áudio':'Silenciar áudio');});
  document.addEventListener('keydown',e=>{if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||e.target.matches('input,textarea,select,[contenteditable]'))return;if(e.code==='Space'){if(e.target.matches('button'))return;e.preventDefault();toggle();}else if(e.key==='ArrowRight'){e.preventDefault();next();}else if(e.key==='ArrowLeft'){e.preventDefault();previous();}else if(e.key.toLowerCase()==='r')restart();else if(e.key.toLowerCase()==='f')fullscreen();showControls();});
  // Um retorno de aba não pode perder cinco minutos de conteúdo: pausar é explícito.
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing){pause();notify('Apresentação pausada ao sair da aba.');}});
  function wireImages(){document.querySelectorAll('#stage img').forEach(img=>{
    const originalAlt=img.alt;
    img.addEventListener('error',()=>{
      if(img.getAttribute('src')===media('assets/art/fallback.svg'))return;
      img.dataset.fallback='true';
      img.src=media('assets/art/fallback.svg');
      img.alt='Mídia ausente · espaço reservado';
    });
    img.addEventListener('load',()=>{
      if(img.getAttribute('src')!==media('assets/art/fallback.svg')){
        delete img.dataset.fallback;
        img.alt=originalAlt;
      }
    });
  });}
  const formatTime=x=>String(Math.floor(x/60)).padStart(2,'0')+':'+String(Math.floor(x%60)).padStart(2,'0');
  function updateUI(force=false){const tick=Math.floor(t*5);if(!force&&tick===lastUI)return;lastUI=tick;const index=actAt(t);$('current-time').textContent=formatTime(t);$('seek').value=t;$('play').textContent=playing?'Ⅱ':'▶';$('play').setAttribute('aria-label',playing?'Pausar':'Reproduzir');$('play-state').textContent=playing?(manual?'MANUAL · EM REPRODUÇÃO':'AUTO · EM REPRODUÇÃO'):(t>=duration?'SHOW CONCLUÍDO':started?'PAUSADO':'PRONTO PARA O PLAY');$('current-act').textContent=started?`${String(index+1).padStart(2,'0')} / ${C.acts[index].title}`:'O show vai começar';chapterButtons.forEach((b,i)=>{b.classList.toggle('active',started&&i===index);b.style.setProperty('--progress',clamp((t-C.acts[i].start)/C.acts[i].duration));b.setAttribute('aria-current',started&&i===index?'step':'false');});$('previous').disabled=!started||index===0;$('next').disabled=started&&index===6;$('scene-index').textContent=`SIDE ${index<5?'A':'B'} / ${String(index+1).padStart(2,'0')}`;}
  function atmosphere(time,act){if(!ctx)return;ctx.clearRect(0,0,1920,1080);if(act===5)return;const bt=1-Math.min(1,(time%.5)*2);const glow=ctx.createRadialGradient(1450,490,30,1450,490,950);glow.addColorStop(0,`rgba(64,214,189,${.10+bt*.025})`);glow.addColorStop(1,'rgba(13,57,60,0)');ctx.fillStyle=glow;ctx.fillRect(0,0,1920,1080);ctx.fillStyle='#ccefd3';for(const p of particles){const y=(p.y-time*p.v%1200+1200)%1200-60;const x=p.x+Math.sin(time*.16+p.y)*26;ctx.globalAlpha=.12+.2*Math.sin(p.x+time*.4)**2;ctx.beginPath();ctx.arc(x,y,p.r,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=.12;ctx.strokeStyle='#69ccb8';ctx.lineWidth=1;for(let j=0;j<3;j++){ctx.beginPath();for(let i=0;i<=100;i++){const x=i*22,y=950+Math.sin(i*.04+time*.09+j)*120-j*12;i?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();}ctx.globalAlpha=1;}
  function opening(local){const scene=scenes[0];const year=scene.querySelector('.opening-year'),sub=scene.querySelector('.opening-subtitle');nodes.credits.forEach((el,i)=>{const start=2+i*2.2,p=smooth((local-start)/.6)*(1-smooth((local-start-1.6)/.6));safeOpacity(el,p);tr(el,`translate3d(${(1-p)*-70}px,${(1-p)*15}px,0) scale(${.95+p*.05})`);});const y=smooth((local-9)/1.5);safeOpacity(year,y);tr(year,`translate3d(0,${90*(1-y)}px,0) scale(${.8+y*.2})`);safeOpacity(sub,smooth((local-11.5)/1.3));tr(sub,`translateY(${(1-smooth((local-11.5)/1.3))*35}px)`);tr(scene.querySelector('.opening-record'),`rotate(${local*28}deg) scale(${.92+smooth(local/5)*.08})`);tr(scene.querySelector('.tonearm'),`rotate(${-36+smooth((local-.7)/1.3)*32}deg)`);safeOpacity(scene.querySelector('.opening-copy'),1-smooth((local-9)/1.2));safeOpacity(scene.querySelector('.record-halo'),.35+y*.65);}
  function stars(local){
    nodes.spots.forEach((el,i)=>tr(el,`rotate(${Math.sin(local*.22+i*1.8)*19}deg)`));
    const n=nodes.artists.length,pages=Math.ceil(n/6),collective=smooth((local-24)/4),pageSpan=24/pages;
    nodes.artists.forEach((el,i)=>{
      const page=Math.floor(i/6),slot=i%6;
      const p=ease((local-(pages===1?2+i*1.5:page*pageSpan+.5+slot*.35))/1.2);
      const visible=pages===1?p:p*(1-smooth((local-(page+1)*pageSpan+.7)/.7));
      safeOpacity(el,visible*(1-collective)+collective);
      let dx=Math.sin(i*1.5)*12*(1-collective),dy=(1-p)*300+Math.sin(local*.35+i)*6,scale=.86+.14*p;
      if(n>6){
        const cols=Math.min(8,n),rows=Math.ceil(n/cols),size=Math.min(.83,1660/(cols*278),460/(rows*450));
        const left=(1920-cols*278*size)/2+(i%cols)*278*size,top=425+Math.floor(i/cols)*450*size;
        const baseLeft=(1920-Math.min(6,n)*278)/2+slot*278;
        dx+=(left-baseLeft)*collective;dy=dy*(1-collective)+(top-490)*collective;scale=scale*(1-collective)+size*collective;el.style.transformOrigin='top left';
      }
      tr(el,`translate3d(${dx}px,${dy}px,0) rotate(${[-5,3,-2,4,-3,4][i%6]*(1-collective)}deg) scale(${scale})`);
    });safeOpacity(scenes[1].querySelector('.lineup-word'),smooth((local-22)/5));
  }
  function hits(local){const span=C.acts[2].duration/C.hits.length,index=Math.min(C.hits.length-1,Math.floor(local/span));const hit=C.hits[index],u=local-index*span;const scene=scenes[2];if(index!==lastHit){lastHit=index;$('hit-title').textContent=hit.title;$('hit-unit').textContent=hit.unit;$('hit-note').textContent=hit.subtitle;$('hit-impact').textContent=hit.impact;$('hit-track').textContent=`FAIXA ${String(index+1).padStart(2,'0')} / ENTREGAS`;$('album-number').textContent=`${String(index+1).padStart(2,'0')} / ${String(C.hits.length).padStart(2,'0')}`;$('hit-cover').src=media(hit.image||`assets/art/album-0${index%3+1}.svg`);scene.style.setProperty('--acid',hit.color);$('hit-title').style.fontSize=hit.title.length>45?'48px':'64px';}
    const arrive=ease(u/1.5),exit=smooth((u-span+1.2)/1.2),on=arrive*(1-exit);const digits=Number.isInteger(hit.value)?0:2;const number=(hit.value*ease((u-1)/3.5)).toLocaleString('pt-BR',{minimumFractionDigits:digits,maximumFractionDigits:digits});$('hit-number').textContent=number;$('hit-number').style.fontSize=Math.min(235,1320/Math.max(1,number.length))+'px';tr(scene.querySelector('.hit-data'),`translate3d(${(1-arrive)*130-exit*60}px,0,0)`);safeOpacity(scene.querySelector('.hit-data'),on);tr(scene.querySelector('.album'),`translate3d(${(1-arrive)*-350}px,0,0) rotate(${-5+Math.sin(u*.15)*2}deg) scale(${.88+.12*arrive})`);safeOpacity(scene.querySelector('.album'),on);tr(scene.querySelector('.mini-vinyl'),`rotate(${local*24}deg) translateX(${smooth(u/3)*35}px)`);scene.querySelector('.hit-progress span').style.width=clamp(u/span)*100+'%';tr($('hit-impact'),`translateY(${Math.sin(u*.5)*5}px)`);}
  function feats(local){const merge=smooth((local-4)/10);const discs=scenes[3].querySelectorAll('.duet .vinyl');tr(discs[0],`translateX(${merge*28}px) rotate(${local*25}deg)`);tr(discs[1],`translateX(${-merge*28}px) rotate(${-local*25}deg)`);nodes.wave.forEach((bar,i)=>{bar.style.height=(18+Math.sin(i*.42+local*3)**2*250*(.3+.7*smooth(local/8)))+'px';});tr(scenes[3].querySelector('.feats-plus'),`scale(${.9+Math.sin(local*Math.PI*4)*.04})`);safeOpacity(scenes[3].querySelector('.feats-result'),smooth((local-10)/3));}
  function memories(local){const index=Math.min(C.memories.length-1,Math.floor(local/(45/C.memories.length))),u=local%(45/C.memories.length);const scene=scenes[4];if(index!==lastMemory){lastMemory=index;$('memory-main').src=media(C.memories[index].image);$('memory-secondary').src=media(C.memories[(index+3)%C.memories.length].image);$('memory-caption').textContent=C.memories[index].caption;$('memory-time').textContent=`FRAME ${String(index+1).padStart(2,'0')} / ${C.year}`;scene.querySelector('.memory-background').style.backgroundImage=`url("${media(C.memories[index].image)}")`;}
    const p=ease(u/1.2),q=smooth((u-2)/2.5),main=scene.querySelector('.photo-main');main.style.left=795*q+'px';main.style.top=190*q+'px';main.style.width=1920-980*q+'px';main.style.height=1080-445*q+'px';main.style.padding=`${20*q}px ${20*q}px ${75*q}px`;main.style.setProperty('--scrim',1-q);tr(main,`rotate(${(4-u*.28)*q}deg) scale(${1+u*.002*(1-q)})`);safeOpacity(main,p);tr(scene.querySelector('.photo-secondary'),`translate3d(${(1-q)*-150}px,${(1-q)*180}px,0) rotate(${-10+u*.15}deg)`);safeOpacity(scene.querySelector('.photo-secondary'),q);tr(scene.querySelector('.film-strip'),`translateX(${-local*11}px) rotate(-9deg)`);}
  function backstage(local){const span=45/C.backstage.length,i=Math.min(C.backstage.length-1,Math.floor(local/span));if(i!==lastBack){lastBack=i;$('backstage-title').textContent=C.backstage[i].title;$('backstage-text').textContent=C.backstage[i].text;}const rew=1-smooth((local-5)/3);nodes.reels.forEach((r,i)=>tr(r,`rotate(${-local*(rew*350+35)*(i?1.08:1)}deg)`));tr(scenes[5].querySelector('.cassette'),`translate3d(${(1-ease(local/2))*550}px,0,0) rotate(${7+Math.sin(local*1.5)*rew*1.3}deg)`);nodes.thumbs.forEach((el,i)=>{const swap=Math.floor(local*(rew*5+.2)+i)%C.memories.length;if(el.dataset.frame!==String(swap)){el.dataset.frame=String(swap);el.src=media(C.memories[swap].image);}tr(el,`translateX(${Math.sin(local*9+i)*rew*12}px)`);});safeOpacity(scenes[5].querySelector('.backstage-insight'),smooth((local-5)/3)*(1-smooth(((local%span)-span+1.2)/1.2)));}
  function finale(local){const change=smooth((local-9)/1.7);safeOpacity(scenes[6].querySelector('.closing-quote'),1-change);tr(scenes[6].querySelector('.closing-quote'),`translateY(${-change*40}px)`);safeOpacity(scenes[6].querySelector('.closing-next'),change);tr(scenes[6].querySelector('.closing-next'),`translateY(${(1-change)*80}px)`);tr(scenes[6].querySelector('.finale-record'),`rotate(${local*22}deg) scale(${1+change*.06})`);tr(scenes[6].querySelector('.finale-star'),`rotate(${local*8}deg) scale(${.85+smooth(local/3)*.15})`);safeOpacity(scenes[6].querySelector('.album-title'),1-smooth((local-18)/2));}
  const animators=[opening,stars,hits,feats,memories,backstage,finale];
  function render(time) {
    const i=actAt(time),local=time-C.acts[i].start;
    const blend=i>0&&time>=transitionSkip&&local<1.25;
    atmosphere(time,i);
    if(!started)return;
    $('blackout').hidden=i!==0||local>3;
    safeOpacity($('blackout'),1-smooth((local-.3)/2.7));
    scenes.forEach((el,j)=>{
      const outgoing=blend&&j===i-1,active=j===i||outgoing;
      el.classList.toggle('active',active);
      el.setAttribute('aria-hidden',j===i?'false':'true');
      if(active){
        const enter=blend?smooth(local/1.25):1;
        safeOpacity(el,j===i?enter:1-enter);
        tr(el,j===i?`scale(${1.035-.035*enter})`:`scale(${1+.05*enter})`);
      }
    });
    lastAct=i;
    $('stage').dataset.act=C.acts[i].id;
    animators[i](local);
    if(blend){
      const q=local/1.3;
      safeOpacity($('transition-disc'),Math.sin(q*Math.PI)*.16);
      tr($('transition-disc'),`translate(-50%,-50%) scale(${2+q*28}) rotate(${q*120}deg)`);
    }else safeOpacity($('transition-disc'),0);
  }
  function frame(now){const dt=now-lastFrame;lastFrame=now;if(!document.hidden&&playing){visibleFrames++;frameTotal+=dt;largestGap=Math.max(largestGap,dt);}if(playing){const prior=t;t=clockTime();if(manual){const i=actAt(prior),end=C.acts[i].start+C.acts[i].duration;if(t>=end&&end<duration){t=end-.001;playing=false;audio?.pause();audio?.seek(t,false);notify('Fim do ato. Use → para avançar e Espaço para reproduzir.');}}
      if(t>=duration){t=duration;playing=false;audio?.pause();$('end-overlay').hidden=false;lastUI=-1;}if(!playing)lastUI=-1;}
    if(started){if(playing||lastUI<0)render(t);}else{atmosphere(now/1000,0);tr(document.querySelector('.intro-vinyl'),`rotate(${reduced?16:16+now*.003}deg)`);}
    updateUI();if(now>diagnosticAt){diagnosticAt=now+250;$('stage').dataset.diagnostics=JSON.stringify(window.RHWrapped?.getState());}if(now>noticeUntil)$('status').classList.remove('visible');if(now>controlsUntil)$('app').classList.remove('controls-visible');requestAnimationFrame(frame);}
  // Interface de diagnóstico e montagem; também permite capturas em tempos exatos.
  window.RHWrapped={play,pause,seek,goAct,restart,getState:()=>({time:t,playing,started,manual,muted,act:C.acts[actAt(t)].id,duration,audioReady,audioFailed,audio:audio?.getDiagnostics?.()??null,performance:{frames:visibleFrames,meanFrameMs:visibleFrames?frameTotal/visibleFrames:0,largestGapMs:largestGap},missingImages:[...document.images].filter(x=>x.dataset.fallback).length}),setManual:value=>{if(manual!==!!value)$('mode').click();},renderAt:value=>{pause();reveal();seek(value);}};
  buildScenes();
  document.addEventListener('wrapped:content-changed',()=>{
    pause();C=window.WrappedProject.get();lastAct=lastHit=lastMemory=lastBack=-1;lastUI=-1;
    buildScenes();render(t);updateUI(true);notify('Conteúdo atualizado. Dê o play para conferir.');
  });
  const preview=new URLSearchParams(location.search).get('preview');
  if(preview!==null&&Number.isFinite(Number(preview))){reveal();seek(Number(preview));}
  render(t);updateUI(true);requestAnimationFrame(frame);
})();

