const Uppi = (() => {
  const root = document.documentElement;
  const revision = new URL(document.currentScript.src).search;
  try { root.dataset.theme = localStorage.getItem('uppibbo-demo-theme') === 'dark' ? 'dark' : 'light'; }
  catch { root.dataset.theme = 'light'; }

  function icon(name) {
    return '<svg class="glyph" aria-hidden="true"><use href="assets/menu.svg#'+name+'"/></svg>';
  }

  function shell() {
    const rail = document.querySelector('.rail');
    const pages=[
      ['home','grid','길드 현황'], ['rank','cup','점수 랭킹'],
      ['growth','pulse','성장 분석'], ['calc','math','계산기']
    ];
    rail.innerHTML = '<a href="./#portal" class="rail-logo" aria-label="우삐뽀 첫 화면"><img alt="우삐뽀" src="assets/uppibbo.svg"></a>'+
      '<nav aria-label="길드 메뉴">'+pages.map(([key,glyph,text])=>
        '<a href="./#'+key+'" data-section="'+key+'">'+icon(glyph)+'<span>'+text+'</span></a>').join('')+'</nav>'+
      '<div class="account-actions"><a href="admin.html" data-section="admin">'+icon('gear')+'관리자 센터</a>'+
      '<span class="demo-label">미리보기</span></div><div class="rail-scene" aria-hidden="true"></div>';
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
      try { localStorage.setItem('uppibbo-demo-theme',root.dataset.theme); } catch {}
      paint();
    };
    function update() {
      const page=document.body.dataset.page;
      rail.hidden=page==='portal';
      for(const a of rail.querySelectorAll('[data-section]')) {
        if (a.dataset.section===page) a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      }
      paint();
    }
    update();
    return update;
  }

  async function readBoard() {
    const response=await fetch('./data.json'+revision,{credentials:'omit'});
    if(!response.ok) throw Error('점수표를 찾을 수 없어요.');
    return response.json();
  }

  async function start(render) {
    const menu = document.querySelector('.identity-links');
    menu.setAttribute('aria-label','미리보기 메뉴');
    menu.innerHTML = '<span class="demo-label">미리보기</span><a href="admin.html">관리자 센터</a>';
    try { render(await readBoard(), 'preview'); }
    catch {
      document.getElementById('app').hidden=true;
      const note=document.getElementById('msg');
      note.hidden=false;
      note.textContent='미리보기를 불러오지 못했어요. 새로고침해 주세요.';
    }
  }
  return {preview:true, readBoard, start, shell, icon, gate:()=>false};
})();
