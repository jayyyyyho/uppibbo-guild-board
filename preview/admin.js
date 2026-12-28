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
  const links = [...document.querySelectorAll('#menu a')];
  let data,tab,guild='';
  function view() {
    if (!data) return;
    tab = links.find(a=>a.hash===location.hash)?.hash.slice(1) || 'roster';
    for (const a of links) {
      if (a.hash==='#'+tab) a.setAttribute('aria-current','page');
      else a.removeAttribute('aria-current');
    }
    el('settings').hidden=tab!=='settings';
    el('directory').hidden=tab==='settings';
    if(!el('directory').hidden) directory();
  }
  function directory() {
    const scores = tab==='scores';
    const q = el('query').value.toLowerCase().trim();
    const list = scores ? data.rows : data.mem;
    el('guilds').innerHTML = ['',...data.guilds].map(g=>{
      const count=list.filter(m=>(!g||m.g===g) && (!scores || m.r!=null || m.w!=null)).length;
      return '<button data-g="'+esc(g)+'" aria-pressed="'+(guild===g)+'"><span class="guild">'+esc(g||'전체')+'</span><b>'+count+'명</b></button>';
    }).join('');
    el('rosterOrder').hidden=scores;
    el('gotoRank').hidden=el('scoreNote').hidden=!scores;
    el('title').textContent=scores?'주간 참여 기록':'현재 길드원';
    el('scoreNote').textContent=data.when+' · 수집 기준 '+data.updated+' · 참여 당시 소속 기준';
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
    el('heads').innerHTML='<tr>'+['소속 길드','닉네임 · 직업',...(scores?['토벌전','대항전']:['전투력','레벨'])].map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr>';
    el('people').innerHTML=matched.map(m=>{
      const scoreCell=(key,label)=>'<td data-label="'+label+'">'+(m[key]==null?'미참여':esc(m[key+'S']||fullNumber(m[key])))+'</td>';
      return '<tr><td><span class="guild" data-g="'+esc(m.g)+'">'+esc(m.g)+'</span></td><td><b>'+esc(m.n)+'</b><small>'+
        esc(m.j)+'</small></td>'+
        (scores?scoreCell('r','토벌전')+scoreCell('w','대항전'):'<td data-label="전투력" title="'+fullNumber(m.p)+'">'+power(m.p)+'</td><td data-label="레벨">'+esc(m.lv??'미기록')+'</td>')+'</tr>';
    }).join('');
    el('empty').hidden=matched.length>0;
  }
  el('guilds').onclick=e=>{
    const button=e.target.closest('button');
    if (button) {guild=button.dataset.g;directory();}
  };
  el('query').oninput=el('rosterOrder').onchange=directory;
  Uppi.shell();
  window.addEventListener('hashchange',()=>{el('query').value='';view();window.scrollTo(0,0);});
  Uppi.readBoard().then(snapshot=>{
    data=snapshot;
    view();
    el('loading').hidden=true;
    el('panel').hidden=false;
  }).catch(()=>{el('loading').textContent='공개 명단을 불러오지 못했어요. 새로고침해 주세요.';});
})();
