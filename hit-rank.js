// 배포본에는 게임 함수의 공개 주소만 연결한다. 전용 로컬 실행기는 같은 출처를 쓴다.
const hitEndpoint = document.currentScript.dataset.endpoint || './hit-rank';
// 같은 브라우저에서 여러 탭을 동시에 열어도 쓰기 트랜잭션 하나만 번호를 만든다.
function hitBrowser(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('uppibbo-hit',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('browser');
    req.onerror=req.onblocked=()=>reject(new Error('storage'));
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('browser','readwrite');
      const store=tx.objectStore('browser');
      const read=store.get('id');
      let value;
      read.onsuccess=()=>{
        value=read.result;
        if(!value){
          value=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
          store.add(value,'id');
        }
      };
      tx.oncomplete=()=>resolve(value);
      tx.onabort=()=>reject(new Error('storage'));
      db.close();
    };
  });
}
window.createUppiRank = function({root,$,node,content,dialog,panel,tabs,meters,guilds,members,player,practice}){
  root.classList.add('rank-enabled');
  $('history').querySelector('span').textContent='길드 랭킹';
  $('history').setAttribute('aria-label','길드 랭킹');
  const pick=node('button','닉네임 고르고 랭킹 참여 ›','hit-pick');
  pick.onclick=()=>$('player').click();
  const gameSite='https://guild-board-gamma.vercel.app';
  const onPages=location.origin==='https://jayyyyyho.github.io';
  const weeklyKey='uppibbo-hit-weekly-v1';
  function currentName(){
    try{return HitRules.registration(JSON.parse(localStorage.getItem(weeklyKey)),Date.now());}
    catch{return null;}
  }
  function remember(record){
    if(!HitRules.registration(record,Date.now()))throw new Error('week');
    localStorage.setItem(weeklyKey,JSON.stringify({n:record.n,monday:record.monday}));
  }
  const canStart=me=>!onPages&&currentName()===me.n;
  function registeredPicker(select){
    if(onPages){
      const link=node('a','운영 홈페이지에서 랭킹 참여 ›','hit-join');
      link.href=gameSite+'/#hit';
      content.append(link);
      return true;
    }
    const name=currentName();
    if(!name)return false;
    const me=members.find(p=>p.n===name);
    const button=node('button',me?me.g+' · '+name+' 선택':name+' · 현재 명단에 없음','hit-join');
    button.disabled=!me;
    button.onclick=()=>choose(me,select);
    content.append(button);
    const reset=setTimeout(()=>{
      if(button.isConnected&&dialog.open)$('player').click();
    },HitRules.monday(Date.now())+604800000-Date.now()+100);
    dialog.addEventListener('close',()=>clearTimeout(reset),{once:true});
    return true;
  }
  function choose(me,select){
    if(canStart(me))return select(me);
    if(onPages||currentName())return $('player').click();
    const monday=HitRules.monday(Date.now());
    panel('이번 주 캐릭터 등록');
    const card=node('div',null,'hit-confirm');
    const face=node('canvas');
    face.width=216;face.height=226;
    const c=face.getContext('2d');c.translate(108,218);HitArt.fighter(c,me.type);
    card.append(face,node('small',me.g),node('strong',me.n));
    const warning=node('p');
    warning.append('이번 주에는 이 브라우저에서 ',node('strong',me.n+' 캐릭터로만'),' 랭킹에 참여할 수 있어요.');
    const note=node('p','매주 월요일 0시(한국 시간)에 다시 선택할 수 있어요. 마스코트 연습은 언제든 가능해요.','hit-info');
    const msg=node('div',null,'hit-register-status');
    msg.setAttribute('role','status');
    const buttons=node('div',null,'hit-register-actions');
    const back=node('button','다시 선택'), confirm=node('button','이 캐릭터로 등록');
    back.onclick=()=>$('player').click();
    confirm.onclick=async()=>{
      if(confirm.disabled)return;
      if(currentName()&&currentName()!==me.n)return $('player').click();
      back.disabled=confirm.disabled=true;
      msg.textContent='등록을 확인하고 있어요.';
      try{
        const browser=await hitBrowser();
        const result=await request('register',{n:me.n,monday,browser});
        remember(result);
        if(dialog.open&&confirm.isConnected&&result.n===me.n)select(me);
      }catch(e){
        if(e.message==='locked'&&currentName()&&dialog.open&&confirm.isConnected)return $('player').click();
        msg.textContent=({
          week:'주간 기준이 달라졌어요. 기기 시간을 확인하고 다시 선택해 주세요.',
          roster:'현재 길드원 명단에 없어요. 페이지를 새로고침해 주세요.',
          storage:'브라우저에서 사이트 데이터 저장을 허용해 주세요.',
        })[e.message]||'등록을 확인할 수 없어요. 다시 시도해 주세요.';
        back.disabled=false;
        confirm.disabled=e.message==='week';
      }
    };
    buttons.append(back,confirm);
    content.append(card,warning,note,msg,buttons);
    back.focus({preventScroll:true});
  }
  window.addEventListener('storage',e=>{
    if(e.key===weeklyKey&&dialog.open&&content.querySelector('.hit-animals,.hit-confirm'))$('player').click();
  });

  async function request(op, body){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12500);
    try{
      const response=await fetch(hitEndpoint+'/'+op,{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify(body),signal:controller.signal,cache:'no-store',credentials:'omit'
      });
      const result=await response.json();
      if(result.error==='locked')remember(result);
      if(result.error==='unregistered'&&currentName()===body.n)localStorage.removeItem(weeklyKey);
      if(!response.ok||result.error)throw new Error(result.error||'unavailable');
      return result;
    }finally{clearTimeout(timer);}
  }

  const begin=(me,goal)=>hitBrowser().then(async browser=>{
    const {run}=await request('start',{n:me.n,goal,browser});
    return {run,browser};
  }).catch(e=>({error:e.message}));
  let saving;
  function finish(ticket,row,current){
    $('save').textContent='길드 랭킹에 기록하는 중…';
    saving=(async()=>{
      try{
        const round=await ticket;
        if(!round?.run)throw new Error(round?.error||'round');
        const saved=await request('finish',{run:round.run,n:row.n,ms:row.ms,browser:round.browser});
        if(!Number.isFinite(saved.best)||!Number.isFinite(saved.week))throw new Error('unavailable');
        if(row!==current())return;
        $('best').textContent='이번 주 '+meters(saved.week)+' m  ·  역대 '+meters(saved.best)+' m';
        $('save').textContent=row.g+' 대항전 기여 거리  '+meters(saved.week)+' m';
      }catch(e){
        if(row===current())$('save').textContent=['locked','unregistered','week'].includes(e.message)
          ?'랭킹에 반영되지 않았어요. 이번 주 캐릭터를 다시 확인해 주세요.'
          :'랭킹 저장을 확인할 수 없어요. 길드 랭킹을 확인해 주세요.';
      }
    })();
  }

  function hint(me){
    if(!pick.isConnected)$('hint').before(pick);
    pick.hidden=!!me.g;
    const locked=currentName();
    const needs=me.g&&!canStart(me);
    pick.textContent=onPages?'운영 홈페이지에서 랭킹 참여 ›':locked?locked+' 랭킹 도전 ›':'닉네임 고르고 랭킹 참여 ›';
    $('go').querySelector('span').textContent=needs?'캐릭터 확인':me.g?'시작!':'연습 시작!';
    if(needs)return '이번 주 랭킹에 참여할 캐릭터를 확인해 주세요.';
    return me.g?'랭킹 도전 · 1초 뒤 시간이 가려져요':'1초 뒤 시간이 가려져요. 감으로 멈춰요!';
  }
  function intro(){
    const info=node('p',null,'hit-note');
    const locked=currentName();
    info.append(node('strong',locked?'이번 주 등록 캐릭터 · '+locked:'마스코트로 연습 · 길드원으로 랭킹 도전'),node('br'),
      locked?'월요일 0시(한국 시간)에 다시 선택할 수 있어요.':onPages?'랭킹 참여는 운영 홈페이지에서 가능해요.':
      '한 브라우저에서 매주 한 캐릭터만 등록할 수 있어요. 본인 닉네임을 골라 주세요.');
    content.append(info);
  }

  function createCup(me){
    const section=node('div',null,'hit-cup');
    const meta=node('div',null,'hit-row cup-meta');
    const date=node('strong');
    const note=node('div','길드원마다 이번 주 최고 비거리 한 번만 더해요.','cup-guide');
    const leaders=node('div',null,'cup-leaders'), board=node('div',null,'cup-teams');
    const opened=new Set();
    const format=value=>meters(value)+' m';
    function update(weekly){
      const monday=HitRules.week(Date.now())*604800000-3*86400000;
      const day=ms=>{const d=new Date(ms);return (d.getUTCMonth()+1)+'.'+d.getUTCDate();};
      date.textContent='이번 주  '+day(monday)+' – '+day(monday+6*86400000);
      const teams=HitRules.guildCup(weekly,guilds);
      const first=teams.filter(t=>t.rank===1);
      const most=teams[0]?.value||0;
      const lead=first.map(t=>t.g).join(' · ');
      const second=teams.find(t=>t.rank===2);
      let title=first.length>1?lead+' 공동 선두':first.length?lead+' 선두':'아직 참여한 길드가 없어요';
      if(second)title+='  ·  2위와 '+format(most-second.value)+' 차이';
      leaders.textContent=title;
      const focus=document.activeElement?.closest('.cup-team')?.dataset.guild;
      board.replaceChildren();
      for(const team of teams){
        const idx=guilds.indexOf(team.g);
        const detail=node('details',null,'cup-team');
        detail.dataset.guild=team.g;
        detail.dataset.mascot=String(idx);
        const top=node('summary');
        const rank=node('span',team.rank?team.rank+'위':'–','cup-place');
        const icon=node('canvas');
        icon.width=216;icon.height=226;icon.setAttribute('aria-hidden','true');
        const c=icon.getContext('2d');c.translate(108,218);HitArt.fighter(c,idx);
        const data=node('div',null,'cup-data');
        const line=node('div',null,'hit-row');
        line.append(node('b',team.g),node('strong',format(team.value)));
        const meter=node('div',null,'cup-meter'), fill=node('div');
        fill.style.width=(most?team.value/most*100:0)+'%';
        meter.append(fill);
        const foot=node('div',null,'hit-row');
        const count=members.filter(p=>p.g===team.g).length;
        foot.append(node('span',team.members.length+'명 참여 / '+count+'명'));
        const mine=me.g===team.g&&team.members.find(m=>m.n===me.n);
        if(mine)foot.append(node('b','내 기여 '+format(mine.value)));
        else if(team.rank>1)foot.append(node('span','선두까지 '+format(most-team.value)));
        data.append(line,meter,foot);
        top.append(rank,icon,data,node('i'));
        detail.append(top);
        const scores=node('div',null,'cup-contributions');
        for(const item of team.members){
          const contribution=node('div',null,'hit-row');
          contribution.append(node('span',item.n),node('strong',format(item.value)));
          scores.append(contribution);
        }
        if(!team.members.length)scores.append(node('span','아직 이번 주 기록이 없어요.'));
        detail.append(scores);
        detail.open=opened.has(team.g);
        detail.ontoggle=()=>{
          if(detail.isConnected){
            if(detail.open)opened.add(team.g);else opened.delete(team.g);
          }
        };
        board.append(detail);
        if(focus===team.g)top.focus({preventScroll:true});
      }
    }
    meta.append(date);
    section.append(meta,note,leaders,board);
    return {section,update};
  }

  let interval;
  dialog.addEventListener('close',()=>clearInterval(interval));
  function open(){
    panel('길드 랭킹');
    let scores=null, period='대항전', guild='전체', loading=false;
    const me=player();
    const cup=createCup(me);
    const status=node('p',null,'hit-info');
    status.setAttribute('role','status');
    const list=node('div',null,'hit-list hit-ranks');
    const summary=node('div',null,'hit-note');
    const footer=node('div',null,'hit-row hit-rank-footer');
    const refresh=node('button','새로고침'), mine=node('button','이 브라우저 기록');
    function draw(){
      const battle=period==='대항전';
      const recent=period==='최근 10판';
      $('heading').textContent=battle?'길드 대항전':'개인 랭킹';
      filters.hidden=battle||recent;
      list.hidden=summary.hidden=battle;
      cup.section.hidden=!battle;
      if(!scores)return;
      status.textContent=battle?'월요일 0시(한국 시간)에 새로 시작해요. 길드를 누르면 기여 기록을 볼 수 있어요.':'동점이면 두 번째, 세 번째로 좋은 기록을 차례로 비교해요.';
      if(battle){cup.update(scores.weekly);return;}
      const source=recent?scores.recent:(period==='주간 개인'?scores.weekly:scores.best);
      const rows=recent?source.map(row=>({row})):HitRules.standings(source.filter(row=>guild==='전체'||guild===row.g));
      const own=rows.find(e=>HitRules.id(me)===HitRules.id(e.row));
      if(recent)summary.textContent=me.n+' 닉네임으로 남긴 최근 기록이에요.';
      else if(own)summary.textContent=me.n+'  ·  '+own.rank+'위  ·  최고 '+meters(own.row.meters)+' m';
      else summary.textContent=me.g?'선택한 순위에 내 기록이 아직 없어요.':'왼쪽 이름표에서 닉네임을 고르면 참여할 수 있어요.';
      const position=list.scrollTop;
      list.replaceChildren();
      for(const {row,rank} of rows){
        const line=node('div',null,'hit-row hit-rank-line');
        if(HitRules.id(me)===HitRules.id(row))line.classList.add('hit-own');
        const time=new Date(row.at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
        const order=node('small',recent?time:rank+'위');
        if(rank<=3)order.dataset.medal=String(rank);
        const team=node('small',row.g);
        team.dataset.team=String(guilds.indexOf(row.g));
        line.append(order,team,node('span',row.n),node('strong',meters(row.meters)+' m'));
        list.append(line);
      }
      if(!rows.length)list.append(node('p','아직 기록이 없어요. 첫 기록에 도전해 봐요!'));
      list.scrollTop=position;
    }
    const periods=tabs(['대항전','주간 개인','역대 개인',...(me.g?['최근 10판']:[])],name=>{
      period=name;list.scrollTop=0;draw();
    });
    periods.classList.add('rank-periods');
    const filters=tabs(['전체',...guilds],name=>{guild=name;list.scrollTop=0;draw();});
    async function update(){
      if(loading||document.hidden||!list.isConnected||!dialog.open)return;
      loading=true;
      refresh.disabled=true;
      if(!scores)status.textContent='길드 랭킹을 불러오고 있어요.';
      try{
        await saving;
        const next=await request('ranking',{n:me.g?me.n:null});
        if(![next.weekly,next.best,next.recent].every(Array.isArray))throw new Error();
        scores=next;
        draw();
      }catch{
        status.textContent=scores?'최신 기록을 불러오지 못해 직전 순위를 보여드려요.':'랭킹을 불러오지 못했어요. 다시 시도해 주세요.';
      }finally{loading=false;refresh.disabled=false;}
    }
    refresh.onclick=update;
    mine.onclick=()=>{clearInterval(interval);practice();};
    footer.append(mine,refresh);
    content.append(cup.section,summary,list,status,footer);
    periods.firstChild.click();filters.firstChild.click();
    update();
    clearInterval(interval);
    interval=setInterval(update,15000);
  }
  return {begin,finish,hint,intro,open,choose,canStart,registeredPicker};
};
