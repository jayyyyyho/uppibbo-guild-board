function setupHit(board, key) {
  const root=document.getElementById('vHit');
  const $=id=>document.getElementById('hit-'+id);
  const dialog=$('panel'), content=$('content'), canvas=$('stage');
  const ctx=canvas.getContext('2d',{alpha:false});
  const {fighter,glove,brushes}=HitArt;
  const {id,judge,limit}=HitRules;
  const mascots=['초록 토끼','노란 병아리','보라 고양이'].map((n,i)=>({n,g:'',type:i}));
  const members=(board.mem||[]).map(({n,g,j})=>({n,g,j,type:Math.max(0,board.guilds.indexOf(g))%3}));
  const players=[...mascots,...members];
  const dots=['#69d080','#ffc338','#bf91f3'];
  const seconds=ms=>(ms/1000).toFixed(2);
  const meters=d=>d.toLocaleString('ko-KR',{maximumFractionDigits:2});
  const verdict=r=>r.delta===0?'오차 0.000초 · 완벽해요!':(Math.abs(r.delta)/1000).toFixed(3)+'초 '+(r.delta<0?'빨랐어요':'늦었어요');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const shared=window.createUppiRank?.({root,$,node,content,dialog,panel,tabs,meters,guilds:board.guilds,members,
    player:()=>me, practice:localHistory});
  let sharedStart;
  let saved=true, history, me, rival, previous, muted, phase, goal, start, expiry, result, audio;
  let frame, lastFrame, w,h,s,ground,left,right,drawGarden, offAt, impact, active=false;
  function read(part) {
    try{return JSON.parse(localStorage.getItem(key+part));}
    catch {return null;}
  }
  function write(part,value) {
    try {localStorage.setItem(key+part,JSON.stringify(value));return true;}
    catch {return false;}
  }
  function reload(){
    history=HitRules.load(saved?read('.scores'):history,Date.now());
  }
  me=players.find(p=>id(p)===read('.player'))||mascots[0];
  muted=read('.mute')===true;
  function soundIcon(){
    $('sound').setAttribute('aria-label',muted?'효과음 켜기':'효과음 끄기');
    $('waves').setAttribute('d',muted?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8M19 5q7 7 0 14');
  }
  $('sound').onclick=()=>{muted=!muted;write('.mute',muted);soundIcon();if(!muted)tone(460,820,.11);};
  function tone(from,to,duration,volume=.09) {
    if(muted||!window.AudioContext)return;
    try {
      audio??=new AudioContext();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      const source=audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime;
      source.type='triangle';
      source.frequency.setValueAtTime(from,t);
      source.frequency.exponentialRampToValueAtTime(to,t+duration);
      gain.gain.setValueAtTime(volume,t);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      source.connect(gain).connect(audio.destination);
      source.start();source.stop(t+duration);
    } catch { /* 효과음 재생이 제한된 기기에서도 게임은 진행한다. */ }
  }
  function scene(next) {
    phase=root.dataset.phase=next;
    $('result').hidden=next!=='end';$('flight').hidden=next!=='flight';
    $('player').disabled=next!=='idle';
    $('help').disabled=$('history').disabled=next==='timing'||next==='flight';
    $('go').querySelector('span').textContent=next==='timing'?'멈춰!':'시작!';
  }
  function label(){
    $('player').querySelector('span').textContent=shared&&me.g?me.g+' · '+me.n:me.n;
    $('player').setAttribute('aria-label','내 캐릭터 변경 · '+me.n);
    $('player').style.setProperty('--dot',dots[me.type]);
    $('rival').textContent='랜덤 상대';
    $('rival').style.removeProperty('--dot');
    rival=mascots[(me.type+1)%3];
  }
  function ready(){
    clearTimeout(expiry);
    reload();
    goal=HitRules.target();
    scene('idle');label();
    $('goal').textContent=seconds(goal);
    $('clock').textContent='0.00';
    $('hint').textContent=shared?shared.hint(me):'1초 뒤 시간이 가려져요. 감으로 멈춰요!';
    root.focus({preventScroll:true});
    lastFrame=0;
    if(!frame)frame=requestAnimationFrame(loop);
  }
  function action(e) {
    if(!active||dialog.open)return;
    const now=performance.now();
    const stamp=e.timeStamp>0&&e.timeStamp<=now+4&&now-e.timeStamp<1000?e.timeStamp:now;
    if(phase==='idle'){
      if(shared&&me.g&&!shared.canStart(me)){shared.choose(me,select);return;}
      start=stamp;
      sharedStart=shared&&me.g?shared.begin(me,goal):null;
      rival=HitRules.rival(members.length>=3?members:players,me,previous);
      previous=id(rival);
      $('rival').textContent=rival.n;
      $('rival').style.setProperty('--dot',dots[rival.type]);
      scene('timing');
      if(!frame)frame=requestAnimationFrame(loop);
      $('hint').textContent='목표 '+seconds(goal)+'초에 멈춰요!';
      expiry=setTimeout(()=>stop(limit),Math.max(0,start+limit-performance.now()));
      tone(445,960,.14);
    } else if(phase==='timing') stop(stamp-start);
  }
  function stop(ms){
    if(phase!=='timing')return;
    clearTimeout(expiry);
    result={n:me.n,g:me.g,...judge(goal,ms),at:Date.now()};
    reload();
    const former=history.best.find(r=>id(r)===id(me))?.meters;
    history=HitRules.record(history,result);
    saved=write('.scores',history);
    const best=history.best.find(r=>id(r)===id(me)).meters;
    $('praise').textContent=result.grade;
    $('score').textContent=meters(result.meters);
    $('detail').textContent='목표 '+seconds(goal)+'초  ·  내 시간 '+(result.ms/1000).toFixed(3)+'초';
    $('delta').textContent=verdict(result);
    $('best').textContent=(former!==undefined&&result.meters>former?'개인 신기록!  ':'내 최고  ')+meters(best)+' m';
    $('save').textContent=saved?'이 브라우저에만 저장했어요':'저장할 수 없어 이 창에서만 기록을 유지해요';
    if(sharedStart)shared.finish(sharedStart,result,()=>result);
    offAt=performance.now();impact=false;
    scene('flight');
    $('flight').querySelector('strong').textContent='0';
    tone(170,735,.23);
  }
  function finish() {
    scene('end');tone(540,1020,.23);
    root.focus({preventScroll:true});
    resultStage();
  }
  $('go').onpointerdown=e=>{
    if(e.button===0&&e.isPrimary){e.preventDefault();action(e);}
  };
  $('go').onclick=e=>{if(!e.detail)action(e);};
  $('again').onclick=ready;
  const keydown=e=>{
    if(dialog.open||e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.code!=='Space'&&!(e.key==='Enter'&&(e.target===root||e.target===$('go')||e.target===$('again'))))return;
    if(e.target.closest('a,button')&&e.target!==$('go')&&e.target!==$('again')&&phase!=='timing')return;
    e.preventDefault();
    if(e.repeat)return;
    if(phase==='end')ready();else action(e);
  };

  // 스프링의 반동, 첫 비행과 짧아지는 두 번의 바운드를 같은 시계로 그린다.
  function resize(){
    w=root.clientWidth; h=root.clientHeight;
    const scale=Math.min(window.devicePixelRatio||1,2,3000/w,2400/h);
    canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
    ctx.setTransform(scale,0,0,scale,0,0);
    s=Math.min(h*.00118,w*.00152);
    ground=h*.713;
    const d=Math.min(w*.23,h*.3);
    left=w/2-d; right=w/2+d;
    drawGarden=hitGarden(w,h,document.documentElement.dataset.theme==='dark');
    if(!frame)frame=requestAnimationFrame(loop);
  }
  const pen=brushes(ctx);
  function shadow(x,scale=1){
    pen.oval(x,ground,81*s*scale,12*s*scale,'#814c3c42');
    pen.oval(x,ground,52*s*scale,7*s*scale,'#814c3c37');
  }
  function character(player,x,y,mirror,t,pose,reach=0){
    ctx.save();ctx.translate(x,y);ctx.scale(s*1.115*(mirror?-1:1),s);
    fighter(ctx,player.type,t,pose,reach);
    if(!mirror){
      ctx.translate(61+reach*8,-59+2*Math.cos(t*3));
      glove(ctx,Math.max(0,(right-left)/(1.115*s)-159)*reach);
    }
    ctx.restore();
  }
  function print(text,x,y,size,color='#fff') {
    ctx.save();
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='1000 '+size+'px system-ui, sans-serif';
    ctx.strokeStyle='#50334d';ctx.lineWidth=size*.17;
    ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y);ctx.restore();
  }
  function stage(t,reach=0) {
    drawGarden(ctx,0,0,t);
    shadow(left);shadow(right);
    character(me,left,ground,false,t,phase==='idle'?'idle':'ready',reach);
    character(rival,right,ground,true,t+.56,reach>.87?'hurt':'idle');
    if(!reach){
      ctx.save();ctx.translate(w/2,ground-(w<h?148:103)*s);ctx.rotate(-.125);
      print('VS',0,0,Math.min(45*s,w*.068),'#fff49a');ctx.restore();
    }
  }
  function resultStage() {
    drawGarden(ctx,0,0,0);
    if(w<h*1.2||h<600)return;
    const d=Math.min(w*.37,h*.52);
    shadow(w/2-d);shadow(w/2+d);
    character(me,w/2-d,ground,false,0,'idle');
    character(rival,w/2+d,ground,true,0,'hurt');
  }
  function launch(time,t) {
    if(reduce.matches){stage(0);if(time>.32)finish();return;}
    if(time<.17){stage(t,(time/.17)**2);return;}
    if(!impact){impact=true;tone(210,39,.27,.26);tone(1210,178,.11);}
    if(time<.3){
      stage(t,1);
      const x=right-43*s,y=ground-92*s,r=s*(92+130*(time-.17));
      pen.star(x,y,r,'#ff8639','#ffe965',11);
      pen.star(x,y,.8*r,'#fff998',null,9);print('팡!',x,y,s*49);
      return;
    }
    const power=Math.sqrt(result.meters/10000);
    const duration=1.25+power*1.49;
    const u=Math.min(1,(time-.3)/duration);
    const b=u<.62?0:u<.875?1:2;
    const f=(u-[0,.62,.875][b])/[.62,.255,.125][b];
    const lift=4*f*(1-f)*[1,.225,.05][b];
    const progress=1-(1-u)**1.43;
    const move=progress*w*(.58+power*3.6);
    const y=ground-(.24+.15*power)*h*lift;
    const x=right-(right-w*.53)*Math.min(1,u*4);
    drawGarden(ctx,move,lift*h*.28*power,t);
    if(left-move>-120*s)character(me,left-move,ground,false,t,'idle');
    if(lift<.05)shadow(x,1-lift*8);
    for(let i=1;i<16;i++) {
      const a=(t*3.5+i*.381)%1, px=x-(45+230*a)*s, py=y+(-58+Math.sin(i*73)*61)*s;
      if(u<.95)pen.star(px,py,(1-a)*s*13,i%2?'#fffbea':'#ffce38',null,4);
    }
    ctx.save();ctx.translate(x,y-s*85);
    ctx.rotate(Math.PI*2*(1+Math.floor(3*power))*progress);
    character(rival,0,s*85,true,t,u<1?'fly':'hurt');
    ctx.restore();
    $('flight').querySelector('strong').textContent=meters(Math.round(result.meters*progress*100)/100);
    if(u>.7)print(power>.7?'집에 어떻게 가지?':'한 번 더!',x,ground-260*s,Math.max(16,25*s));
    if(time>duration+.59)finish();
  }
  function loop(ms) {
    frame=0;
    if(!active||dialog.open||document.hidden)return;
    const t=reduce.matches?0:ms/1000;
    if(phase==='timing'){
      const elapsed=Math.max(0,performance.now()-start);
      const clock=elapsed>=1000?'?.??':(Math.floor(elapsed/10)/100).toFixed(2);
      if($('clock').textContent!==clock)$('clock').textContent=clock;
      if(elapsed>=limit)stop(limit);
    }
    if(phase==='flight')launch(Math.max(0,(ms-offAt)/1000),t);
    else if(phase==='end')resultStage();
    else if(!lastFrame||ms-lastFrame>=32) {stage(t);lastFrame=ms;}
    if(phase!=='end'&&(!reduce.matches||phase!=='idle'))frame=requestAnimationFrame(loop);
  }
  function node(tag,text,cls){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
  }
  function panel(title){
    $('heading').textContent=title;
    content.replaceChildren();
    dialog.showModal();
    dialog.scrollTop=0;
  }
  function tabs(names,draw){
    const bar=node('div',null,'hit-tabs');
    content.append(bar);
    for(const name of names){
      const btn=node('button',name);
      btn.onclick=()=>{
        for(const t of bar.children)t.setAttribute('aria-pressed',String(t===btn));
        draw(name);
      };
      bar.append(btn);
    }
    return bar;
  }
  function select(p){
    me=p;write('.player',id(p));label();
    if(shared)$('hint').textContent=shared.hint(me);
    dialog.close();
    root.focus({preventScroll:true});
  }
  $('close').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{lastFrame=0;if(active&&!frame)frame=requestAnimationFrame(loop);});
  $('player').onclick=()=>{
    panel('내 캐릭터 선택');
    if(shared)shared.intro();
    const options=node('div',null,'hit-animals');
    for(const p of mascots){
      const btn=node('button'), pic=node('canvas');
      pic.width=230;pic.height=226;
      const c=pic.getContext('2d');c.translate(115,218);fighter(c,p.type);
      btn.append(pic,p.n);btn.onclick=()=>select(p);
      options.append(btn);
    }
    content.append(options);
    if(!members.length)return;
    if(shared&&shared.registeredPicker(select))return;
    const search=node('input'), list=node('div',null,'hit-list');
    search.type='search';search.placeholder='길드원 닉네임 또는 직업 검색';
    search.setAttribute('aria-label',search.placeholder);
    content.append(search);
    let guild='전체';
    function refresh(){
      list.replaceChildren();
      const q=search.value.trim().toLowerCase();
      for(const p of members){
        if(guild!=='전체'&&guild!==p.g)continue;
        if(q&&!(p.n+' '+(p.j||'')).toLowerCase().includes(q))continue;
        const btn=node('button',null,'hit-row');
        btn.append(node('small',p.g),node('span',p.n),node('small',p.j||''));
        btn.setAttribute('aria-pressed',String(id(me)===id(p)));
        btn.onclick=()=>shared?shared.choose(p,select):select(p);list.append(btn);
      }
      if(!list.childElementCount)list.append(node('p','일치하는 길드원이 없어요.'));
      list.scrollTop=0;
    }
    const bar=tabs(['전체',...board.guilds],g=>{guild=g;refresh();});
    content.append(list);
    search.oninput=refresh;bar.firstChild.click();
  };
  $('history').onclick=()=>shared?shared.open():localHistory();
  function localHistory(){
    reload();
    panel(shared?'이 브라우저 기록':'내 기록');
    content.append(node('p',saved?(shared?'이 브라우저에서 플레이한 연습과 랭킹전 기록이에요.':'이 브라우저에서 플레이한 기록만 보여요. 다른 길드원에게 자동으로 공개되지 않아요.'):'브라우저 저장이 제한되어 이 창의 기록만 보여요.','hit-info'));
    const list=node('div',null,'hit-list'), info=node('p','','hit-info');
    const bar=tabs(['이번 주','역대','최근 10판'],name=>{
      list.replaceChildren();
      const recent=name==='최근 10판';
      const entries=recent?history.recent.map(row=>({row})):HitRules.standings(name==='이번 주'?history.weekly:history.best);
      for(const {row,rank} of entries){
        const line=node('div',null,'hit-row');
        const label=recent?new Date(row.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'}):rank+'위';
        const person=node('span',row.n);
        if(row.g)person.append(node('small',' · '+row.g));
        line.append(node('small',label),person,node('strong',meters(row.meters)+' m'));
        list.append(line);
      }
      if(!entries.length)list.append(node('p','아직 기록이 없어요. 첫 기록에 도전해 봐요!'));
      info.textContent=recent?'가장 최근에 끝낸 판부터 보여요.':'최고 거리 순이에요. 동점이면 두 번째, 세 번째 기록을 비교해요.'+(name==='이번 주'?' 매주 월요일 0시(한국 시간)에 새로 시작해요.':'');
      list.scrollTop=0;
    });
    content.append(list,info);bar.firstChild.click();
  };
  $('help').onclick=()=>{
    panel('한 대만! 하는 법');
    for(const [head,desc] of [
      ['1. 캐릭터 선택','왼쪽 이름표에서 마스코트나 길드원을 골라요. 상대는 시작할 때 무작위로 정해져요.'],
      ['2. 감으로 멈추기','시작을 누르면 첫 1초만 시간이 보여요. 목표 시간(3.00~5.99초)이 됐다고 느끼면 멈춰요. 스페이스바로도 시작하고 멈출 수 있어요. 10초가 지나면 자동으로 멈춰요.'],
      ['3. 멀리 날리기','정확하면 10,000m, 0.001초 차이면 9,850m! 시간 오차만으로 거리가 정해져요.'],
      ['4. 결과 공유',shared?'마스코트는 연습용이에요. 길드원 닉네임을 고르면 개인 랭킹과 주간 길드 대항전에 참여해요. 한 사람의 이번 주 최고 비거리만 길드 합계에 들어가요.':'기록은 이 브라우저에만 남아요. 결과를 복사하거나 이미지를 저장해서 직접 공유할 수 있어요.']
    ]) {
      const p=node('p');p.append(node('strong',head),node('br'),desc);content.append(p);
    }
  };
  $('copy').onclick=async()=>{
    const summary=['🥊 우삐뽀 · 한 대만!',(me.g?me.g+' · ':'')+me.n+'  '+meters(result.meters)+' m', $('detail').textContent,verdict(result)].join('\n');
    const snapshot=result;
    try{
      await navigator.clipboard.writeText(summary);
      if(snapshot===result)$('save').textContent='결과를 복사했어요. 채팅에 붙여넣어 보세요!';
    } catch {
      if(!active||phase!=='end'||snapshot!==result)return;
      panel('결과 복사');
      const area=node('textarea');area.value=summary;area.readOnly=true;
      content.append(node('p','선택한 내용을 복사해서 공유해 주세요.'),area);
      area.focus();area.select();
    }
  };
  $('card').onclick=()=>{
    const pic=node('canvas');pic.width=1080;pic.height=1080;
    const c=pic.getContext('2d');
    const garden=hitGarden(1080,1080,document.documentElement.dataset.theme==='dark');
    garden(c,0,0,0);
    c.drawImage(root.querySelector('h1 img'),278,31,524,182);
    const {oval}=brushes(c);
    c.beginPath();c.roundRect(145,237,790,415,62);c.fillStyle='#fffbee';c.fill();
    c.lineWidth=9;c.strokeStyle='#553744';c.stroke();
    function text(str,y,px,color='#47354c'){
      c.font='900 '+px+'px system-ui,sans-serif';c.fillStyle=color;c.textAlign='center';
      c.fillText(str,540,y,736);
    }
    text((me.g?me.g+' · ':'')+me.n,318,51);
    text(meters(result.meters)+' m',448,112,'#147859');
    text(verdict(result),531,45,'#bd513a');
    text($('detail').textContent,599,37);
    for(const [x,p] of [[267,me],[813,rival]]){
      oval(x,913,92,17,'#56333840');c.save();c.translate(x,912);
      c.scale(p===me?1.18:-1.18,1.18);fighter(c,p.type);
      if(p===me){c.translate(62,-51);glove(c,0);}
      c.restore();
    }
    c.lineWidth=12;c.strokeStyle='#47354c';c.textAlign='center';c.font='900 42px system-ui,sans-serif';
    c.strokeText('우삐뽀 · 한 대만!',540,1015);text('우삐뽀 · 한 대만!',1015,42,'white');
    const link=node('a');link.download='우삐뽀-한대만.png';link.href=pic.toDataURL('image/png');link.click();
  };
  const resume=()=>{
    if(active&&!document.hidden&&!frame){lastFrame=0;frame=requestAnimationFrame(loop);}
  };
  const observer=new ResizeObserver(()=>{if(active&&(w!==root.clientWidth||h!==root.clientHeight))resize();});
  function enter(){
    if(active)return;
    active=true;
    soundIcon();resize();ready();observer.observe(root);
    window.addEventListener('keydown',keydown);
    document.addEventListener('visibilitychange',resume);
  }
  function leave(){
    if(!active)return;
    active=false;
    dialog.close();observer.disconnect();
    clearTimeout(expiry);cancelAnimationFrame(frame);frame=0;
    drawGarden=null;canvas.width=canvas.height=1;lastFrame=0;
    window.removeEventListener('keydown',keydown);
    document.removeEventListener('visibilitychange',resume);
  }
  return {enter,leave};
}
