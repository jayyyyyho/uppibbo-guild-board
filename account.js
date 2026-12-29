const Uppi = (() => {
  const roles = {admin:'관리자',officer:'운영진',member:'길드원'};
  const root = document.documentElement;
  try { root.dataset.theme = localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'; }
  catch { root.dataset.theme = 'light'; }

  async function request(route, params) {
    const res = await fetch('/api/' + route, {
      cache:'no-store', credentials:'same-origin',
      ...(params ? {method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(params)} : {})
    });
    const data = await res.json();
    if (!res.ok) {
      const failure = new Error(data.error || '요청을 완료하지 못했어요.');
      failure.status = res.status;
      throw failure;
    }
    return data;
  }

  async function logout() {
    try {
      await request('logout',{});
      location.replace('/');
    } catch { alert('로그아웃을 완료하지 못했어요. 서버 연결을 확인해 주세요.'); }
  }

  function watch(role, onChange) {
    let active = false;
    async function check() {
      if (document.hidden || active) return;
      active = true;
      try {
        const info = await request('session');
        if (info.role !== role) location.reload();
        else if (role) onChange(info.revision);
      } catch {
        if (role) location.reload();
      } finally { active = false; }
    }
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pageshow',e => {if(e.persisted) check();});
    setInterval(check,30000);
  }

  function mountAccount(info) {
    const slot = document.createElement('div');
    slot.className = 'identity-links';
    slot.setAttribute('aria-label','계정 메뉴');
    document.querySelector('.tools').prepend(slot);
    if (info.role === 'member') {
      document.querySelector('#vRank .sub').textContent='토벌전과 대항전은 주간 점수표의 소속을 기준으로 집계해요. 개인별 비교는 운영진 로그인 후 볼 수 있어요.';
    }
    const link = (href,label) => {
      const anchor = document.createElement('a');
      anchor.href = href;
      anchor.textContent = label;
      slot.append(anchor);
    };
    if (!info.role) {
      link('/login','로그인');
      link('/admin',info.ready?'관리자':'관리자 설정');
    } else {
      if (info.role === 'admin') link('/admin','관리자 센터');
      else link('/login',roles[info.role]);
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = '로그아웃';
      button.onclick = logout;
      slot.append(button);
    }
  }

  function icon(name) {
    return '<svg class="glyph" aria-hidden="true"><use href="/assets/menu.svg#'+name+'"/></svg>';
  }

  function shell(role) {
    const rail = document.querySelector('.rail');
    const pages=[
      ['home','grid','길드 현황'], ['rank','cup','점수 랭킹'],
      ['growth','pulse','성장 분석'], ['calc','math','계산기'], ['hit','pad','한 대만!']
    ];
    const account = role==='admin' ? '/admin' : '/login';
    const label = role==='admin' ? '관리자 센터' : roles[role] || '로그인';
    rail.innerHTML = '<a href="/#portal" class="rail-logo" aria-label="우삐뽀 첫 화면"><img alt="우삐뽀" src="/assets/uppibbo.svg"></a>'+
      '<nav aria-label="길드 메뉴">'+pages.map(([key,glyph,text])=>
        '<a href="/#'+key+'" data-section="'+key+'">'+icon(glyph)+'<span>'+text+'</span></a>').join('')+'</nav>'+
      '<div class="account-actions"><a href="'+account+'" data-section="admin">'+icon(role==='admin'?'gear':'person')+label+'</a>'+
        (role ? '<button id="deskLogout">'+icon('exit')+'로그아웃</button>':'<a href="/admin">'+icon('gear')+'관리자</a>')+
      '</div><div class="rail-scene" aria-hidden="true"></div>';
    if (role) document.getElementById('deskLogout').onclick=logout;
    const slot = document.querySelector('.mode-slot');
    slot.innerHTML = '<button type="button" class="mode-btn">'+icon('moon')+icon('sun')+'</button>';
    const toggle=slot.querySelector('button');
    const paint = () => {
      const mode = root.dataset.theme;
      toggle.title = mode==='dark'?'낮 테마로 전환':'밤 테마로 전환';
      toggle.setAttribute('aria-label',toggle.title);
      for(const b of document.querySelectorAll('.thmset button')) b.setAttribute('aria-pressed',String(b.dataset.t===mode));
    };
    toggle.onclick=()=>{
      root.dataset.theme = root.dataset.theme==='dark'?'light':'dark';
      try { localStorage.setItem('theme',root.dataset.theme); } catch {}
      paint();
    };
    function update() {
      const page=document.body.dataset.page;
      rail.hidden=page==='portal'||page==='hit';
      for(const a of rail.querySelectorAll('[data-section]')) {
        if (a.dataset.section===page) a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      }
      paint();
    }
    update();
    return update;
  }

  async function start(run) {
    try {
      const info = await request('session');
      const board = info.role ? await request('board') : null;
      mountAccount(info);
      const empty = {guilds:['우화','삐약단','보라'],colors:{},rows:[],hw:[]};
      run(board?.data || empty, info.role);
      watch(info.role, rev => { if (board?.revision !== rev) location.reload(); });
    } catch {
      document.getElementById('app').hidden = true;
      const message = document.getElementById('msg');
      message.hidden = false;
      message.textContent = '홈페이지를 불러오지 못했어요. 우삐뽀 실행 파일로 다시 열어 주세요.';
    }
  }
  function gate(view, role) {
    if (['portal','calc','hit'].includes(view)) return false;
    if (!role || (view === 'growth' && role === 'member')) {
      location.replace('/login?next='+view);
      return true;
    }
    return false;
  }
  return { request, start, gate, roles, watch, logout, shell, icon };
})();
