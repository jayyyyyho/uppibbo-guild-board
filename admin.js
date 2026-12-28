(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fullNumber = value => BigInt(value).toLocaleString('ko-KR');
  const units = ['', '만', '억', '조', '경'];
  function power(value) {
    // 랭킹과 같은 자릿수로 표시하되 반올림 전까지 원본 정수의 정밀도를 유지한다.
    const n = BigInt(value);
    if (n < 10000n) return fullNumber(n);
    let unit = 1, base = 10000n;
    while (unit < units.length-1 && n >= 10000n * base) {
      unit++;
      base *= 10000n;
    }
    const scale = n < 10n*base ? 100n : n < 100n*base ? 10n : 1n;
    const rounded = (n*scale + base/2n) / base;
    if (rounded === 10000n*scale && unit < units.length-1) return '1'+units[unit+1];
    const digits = scale === 1n ? fullNumber(rounded) : (Number(rounded)/Number(scale)).toLocaleString('ko-KR');
    return digits + units[unit];
  }
  const form = el('editForm'), dialog = el('editor');
  const links = [...document.querySelectorAll('#menu a')];
  const perms = {
    member:'길드 현황과 주간 점수 랭킹을 볼 수 있어요.',
    officer:'길드원 메뉴에 더해 개인 기록 비교와 성장 분석을 볼 수 있어요.',
    admin:'세 길드의 명단과 접속 권한을 관리해요.'
  };
  let data, tab, guild = '', timer, csv = '', revision, pending = false;

  function toast(message) {
    clearTimeout(timer);
    el('toast').textContent = message;
    el('toast').hidden = false;
    timer = setTimeout(() => {el('toast').hidden=true;},3000);
  }
  function notify(message) {
    el('alert').textContent = message;
    const a = document.createElement('a');
    a.href = location.href;
    a.textContent = '새로고침';
    a.onclick = e => {e.preventDefault(); location.reload();};
    el('alert').append(a);
    el('alert').hidden = false;
  }
  function failure(e, box) {
    if (e.status===403) return location.replace('/admin/login');
    const msg = e instanceof TypeError ? '서버 연결을 확인해 주세요.' : e.message;
    if (box) el(box).textContent = msg;
    if (!box || e.status===409) notify(msg);
  }
  function describe(m, previous={}) {
    if (m.when) return m.when+' · '+m.updated;
    if (!m.n) return '';
    let combat = m.p == null ? '' : power(m.p);
    if (combat && previous.p != null && power(previous.p)===combat) {
      const diff=BigInt(m.p)-BigInt(previous.p);
      if (diff) combat+=' ('+(diff>0n?'+':'−')+power(diff>0n?diff:-diff)+')';
    }
    return [m.g,m.n,m.j,m.lv && 'Lv. '+m.lv,combat && '전투력 '+combat,
      m.active==null?'':m.active?'활동 중':'탈퇴'].filter(Boolean).join(' · ');
  }
  function view() {
    if (!data) return;
    tab = links.find(a=>a.hash===location.hash)?.hash.slice(1) || 'roster';
    for (const a of links) {
      if (a.hash==='#'+tab) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    for (const key of ['csv','history','settings']) el(key).hidden = key!==tab;
    const missing = ['member','officer'].filter(r=>!data.accounts[r]).map(r=>Uppi.roles[r]);
    el('setup').hidden = tab!=='roster' || !missing.length;
    el('setupText').textContent = missing.join('과 ')+'이 로그인하려면 공용 비밀번호가 필요해요.';
    el('directory').hidden = !['roster','scores'].includes(tab);
    if (!el('directory').hidden) directory();
    if (tab==='history') {
      el('log').innerHTML = data.history.map(x=>{
        const detail = [describe(x.before),describe(x.after,x.before)].filter(Boolean).join(' → ');
        return '<article class="record"><div class="line"><b>'+esc(x.action)+'</b><small>'+esc(x.at)+' · '+esc(x.actor)+'</small></div>'+
          (detail?'<p>'+esc(detail)+'</p>':'')+(x.reason?'<p>사유 · '+esc(x.reason)+'</p>':'')+'</article>';
      }).join('');
    }
    if (tab==='settings') {
      el('roles').innerHTML = Object.entries(perms).map(([key,desc])=>{
        const set = !!data.accounts[key];
        return '<div class="role"><div><h3>'+Uppi.roles[key]+(key==='admin'?' · '+esc(data.accounts.admin):' 공용 비밀번호')+
          '</h3><p>'+desc+'</p></div><span class="'+(set?'':'pending')+'">'+(set?'설정됨':'미설정')+'</span>'+
          '<button class="secondary" data-role="'+key+'" aria-label="'+Uppi.roles[key]+' 비밀번호 '+(set?'변경':'설정')+'">비밀번호 '+(set?'변경':'설정')+'</button></div>';
      }).join('');
    }
  }
  function directory() {
    const scores = tab==='scores';
    const active = el('status').value==='active';
    const q = el('query').value.toLowerCase().trim();
    const list = scores ? data.scores : data.roster.filter(m=>m.active===active);
    el('guilds').innerHTML = ['',...data.guilds].map(g=>{
      const count=list.filter(m=>(!g||m.g===g) && (!scores || m.r!=null || m.w!=null)).length;
      return '<button data-g="'+esc(g)+'" aria-pressed="'+(guild===g)+'"><span class="guild">'+esc(g||'전체')+'</span><b>'+count+'명</b></button>';
    }).join('');
    el('add').hidden=el('status').hidden=el('rosterOrder').hidden=scores;
    el('gotoRank').hidden=el('scoreNote').hidden=!scores;
    el('title').textContent=scores?'주간 참여 기록':active?'현재 길드원':'탈퇴한 길드원';
    el('scoreNote').textContent=data.when+' · 수집 기준 '+data.updated+' · '+(data.synced?'로컬 반영 '+data.synced:'기존 점수표')+
      ' / 참여한 주의 소속으로 표시해요. 점수는 로컬 수집 파일로만 갱신돼요.';
    const matched=list.filter(m=>(!guild||m.g===guild)&&(!q||[m.n,m.j].some(t=>t?.toLowerCase().includes(q))));
    if (!scores) {
      const order=el('rosterOrder').value;
      if (order==='name') matched.sort((a,b)=>a.n.localeCompare(b.n,'ko'));
      if (order==='level') matched.sort((a,b)=>b.lv-a.lv);
      if (order==='power'||order==='weak') {
        const direction=order==='power'?-1:1;
        matched.sort((a,b)=>Math.sign(Number(BigInt(a.p)-BigInt(b.p)))*direction);
      }
    }
    el('count').textContent=matched.length+'명 표시';
    el('heads').innerHTML='<tr>'+['소속 길드','닉네임 · 직업',...(scores?['토벌전','대항전']:['전투력','관리'])].map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr>';
    el('people').innerHTML=matched.map(m=>{
      const index=data.roster.indexOf(m);
      const action=(kind,title,cls='secondary')=>'<button class="'+cls+'" data-i="'+index+'" data-kind="'+kind+'" aria-label="'+esc(m.n)+' '+title+'">'+title+'</button>';
      const scoreCell=(key,label)=>'<td data-label="'+label+'">'+(m[key]==null?'미참여':esc(m[key+'S']||fullNumber(m[key])))+'</td>';
      return '<tr><td><span class="guild" data-g="'+esc(m.g)+'">'+esc(m.g)+'</span></td><td><b>'+esc(m.n)+'</b><small>'+
        (scores?'':(m.lv==null?'레벨 미기록':'Lv. '+esc(m.lv))+' · ')+esc(m.j)+'</small></td>'+
        (scores?scoreCell('r','토벌전')+scoreCell('w','대항전'):'<td data-label="전투력" title="'+fullNumber(m.p)+'">'+power(m.p)+'</td><td class="actions">'+
          (m.active?action('member','수정 · 이동')+action('leave','탈퇴','muted'):action('restore','복귀'))+'</td>')+'</tr>';
    }).join('');
    el('empty').hidden=matched.length>0;
  }
  const send=(kind,fields,rev)=>Uppi.request('admin',{kind,fields,revision:rev});
  async function fetchData() {
    data=await Uppi.request('admin');
    el('alert').hidden=el('loading').hidden=true;
    el('panel').hidden=false;
    el('sample').href='data:text/csv;charset=utf-8,'+encodeURIComponent('\ufeff'+data.header.join(',')+'\r\n');
    el('file').value=csv='';
    el('preview').hidden=true;
    view();
  }
  async function save(kind,fields,rev,button,box) {
    if (pending) return;
    pending=true;
    el(box).textContent='';
    button.disabled=true;
    el('cancel').disabled=true;
    try {
      const result=await send(kind,fields,rev);
      if (result.relogin) return location.replace('/admin/login');
      if (dialog.open) dialog.close();
      if (['member','leave','restore'].includes(kind)) {
        el('status').value=kind==='leave'?'retired':'active';
        if (guild && fields.g) guild=fields.g;
        el('query').value='';
      }
      try {
        await fetchData();
        toast(kind==='password'?'비밀번호를 저장했어요.':'명단에 반영했어요.');
      } catch {notify('저장했어요. 최신 목록을 보려면 새로고침해 주세요.');}
    } catch (e) {failure(e,box);}
    finally {button.disabled=el('cancel').disabled=pending=false;}
  }
  function open(kind, m={}, role='') {
    const title=kind==='password'?Uppi.roles[role]+' 비밀번호 '+(data.accounts[role]?'변경':'설정'):
      kind==='member'?(m.n?'길드원 수정 · 이동':'길드원 등록'):kind==='leave'?'탈퇴 처리':'길드원 복귀';
    const rev=data.revision;
    el('editTitle').textContent=title;
    el('formError').textContent='';
    el('save').textContent=kind==='leave'?'탈퇴 처리':kind==='restore'?'복귀':'저장';
    el('save').className=kind==='leave'?'danger':'primary';
    const options=(values,current)=>values.map(v=>'<option'+(v===current?' selected':'')+'>'+esc(v)+'</option>').join('');
    const guildField='<label>소속 길드<select name="g">'+options(data.guilds,m.g||guild)+'</select></label>';
    const reason='<label>사유'+(kind==='leave'?'':' (선택)')+'<input type="text" name="reason" maxlength="120" '+(kind==='leave'?'required':'')+'></label>';
    let html;
    if (kind==='password') {
      const min=role==='admin'?10:6;
      html='<p class="note">'+perms[role]+' 다른 권한과 서로 다른 비밀번호를 사용해 주세요.</p>'+
        '<label>현재 관리자 비밀번호<input name="current" type="password" autocomplete="current-password" required maxlength="128"></label>'+
        '<label>새 비밀번호<input name="password" type="password" autocomplete="new-password" required minlength="'+min+'" maxlength="128" placeholder="'+min+'자 이상"></label>'+
        '<label>새 비밀번호 확인<input name="confirm" type="password" autocomplete="new-password" required maxlength="128"></label>';
    } else if (kind==='member') {
      html='<div class="pair">'+guildField+'<label>닉네임<input name="n" maxlength="24" required value="'+esc(m.n)+'"></label></div>'+
        '<div class="pair"><label>직업<select name="j" required><option value="">선택</option>'+
        Object.entries(data.groups).map(([k,v])=>'<optgroup label="'+esc(k)+'">'+options(v,m.j)+'</optgroup>').join('')+
        '</select></label><label>레벨<input name="lv" type="number" min="1" max="999" value="'+esc(m.lv)+'" required></label></div>'+
        '<div><label for="powerInput">전투력 <span id="powerPreview" aria-live="polite"></span></label>'+
        '<input id="powerInput" name="p" inputmode="numeric" value="'+esc(m.p)+'" placeholder="단위 없이 숫자로 입력" required></div>'+reason+
        '<p class="note">현재 명단에만 적용돼요. 수집된 주간 점수표의 닉네임과 소속은 유지돼요.</p>';
    } else {
      html='<b>'+esc(m.g)+' · '+esc(m.n)+'</b>'+(kind==='restore'?guildField:
        '<p class="note">활동 명단에서 제외하고 탈퇴 목록에 보관해요. 기존 점수는 유지되고 나중에 복귀할 수 있어요.</p>')+reason;
    }
    el('fields').innerHTML=html;
    if (kind==='member') {
      const input=el('powerInput');
      const preview=()=>{
        const raw=input.value.trim();
        const valid=raw.length<=45 && /^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(raw);
        el('powerPreview').textContent=valid ? power(raw.replaceAll(',','')) : '';
      };
      input.oninput=preview;
      preview();
    }
    form.onsubmit=e=>{
      e.preventDefault();
      const values=Object.fromEntries(new FormData(form));
      if (kind==='password') {
        if (values.password!==values.confirm) {
          el('formError').textContent='새 비밀번호가 일치하지 않아요.';
          return;
        }
        delete values.confirm;
        values.role=role;
      } else if (kind==='member' && m.n) values.original=m.n;
      else if (kind!=='member') values.n=m.n;
      save(kind,values,rev,el('save'),'formError');
    };
    dialog.showModal();
  }
  el('file').onchange=async()=>{
    const file=el('file').files[0];
    el('preview').hidden=true;
    el('csvError').textContent=csv='';
    if (!file) return;
    if (file.size>200000) {el('csvError').textContent='200KB 이하의 CSV 파일을 선택해 주세요.';return;}
    const rev=data.revision;
    try {
      const content=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      const {changes}=await send('csv-preview',{csv:content},rev);
      if (el('file').files[0]!==file) return;
      csv=content;revision=rev;
      const count=changes.filter(c=>c.action!=='동일').length;
      el('previewCount').textContent=changes.length+'명 중 '+count+'명 변경';
      el('changes').innerHTML=changes.map(c=>'<tr><td>'+esc(c.action)+'</td><td>'+esc(describe(c.before)||'–')+'</td><td>'+esc(describe(c.after,c.before))+'</td></tr>').join('');
      el('apply').disabled=!count;
      el('preview').hidden=false;
    } catch(e) {
      if (el('file').files[0]===file) failure(e instanceof TypeError?new Error('UTF-8로 저장한 CSV인지 확인해 주세요.'):e,'csvError');
    }
  };
  el('apply').onclick=()=>{if (csv) save('csv-save',{csv},revision,el('apply'),'csvError');};
  el('guilds').onclick=e=>{
    const button=e.target.closest('button');
    if (button) {guild=button.dataset.g;directory();}
  };
  el('roles').onclick=e=>{if(e.target.dataset.role) open('password',{},e.target.dataset.role);};
  el('people').onclick=e=>{
    const b=e.target.closest('button');
    if (b) open(b.dataset.kind,data.roster[Number(b.dataset.i)]);
  };
  el('add').onclick=()=>open('member');
  el('query').oninput=el('status').onchange=el('rosterOrder').onchange=directory;
  el('cancel').onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(pending)e.preventDefault();};
  dialog.onclose=()=>{el('fields').replaceChildren();form.onsubmit=null;};
  Uppi.shell('admin');
  window.addEventListener('hashchange',()=>{el('query').value='';view();window.scrollTo(0,0);});
  fetchData().then(()=>Uppi.watch('admin',rev=>{
    if (rev!==data.revision && !pending) {
      if (dialog.open || csv) notify('점수표나 관리 정보가 바뀌었어요. 저장 전에 새로고침해 주세요.');
      else fetchData().catch(e=>failure(e));
    }
  })).catch(e=>{el('loading').hidden=true;failure(e);});
})();
