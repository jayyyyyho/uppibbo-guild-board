// 주간 점수표의 소속을 유지한다. 빠진 기록은 0점으로 대체하지 않는다.
function compareWeeks(rows, guild, event, from, to) {
  return rows.filter(row => guild === 'all' || row.g === guild).map(row => {
    const scores = row.h?.[event] || [];
    const start = scores[from], end = scores[to];
    const comparable = Number.isFinite(start) && start > 0 && Number.isFinite(end);
    return { row, start, end, rate: comparable ? (end - start) / start * 100 : null };
  });
}

function setupGrowth(data, openMember) {
  const el = id => document.getElementById(id);
  const start = el('startWeek'), end = el('endWeek');
  const name = el('growthName'), order = el('growthOrder');
  const events = el('events').querySelectorAll('button');
  const labels = data.hw || [];
  const filters = el('growthFilter').querySelectorAll('button');
  let event = 'r', guild = 'all', mode='all';

  if (labels.length < 2) {
    el('vGrowth').querySelector('.card').textContent = '두 주 이상의 기록이 쌓이면 성장률을 볼 수 있어요.';
    el('vGrowth').querySelector('.growth-detail').hidden = true;
    return () => {};
  }

  labels.forEach((label, index) => {
    if (index < labels.length-1) start.add(new Option(label, index));
    if (index > 0) end.add(new Option(label, index));
  });
  start.value = labels.length - 2;
  end.value = labels.length - 1;

  function item(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function formatRate(n) {
    return n == null ? '–' : n.toLocaleString('ko-KR', {
      maximumFractionDigits: 1, signDisplay: 'exceptZero'
    }) + '%';
  }
  function cell(record, week, score) {
    if (!Number.isFinite(score)) return item('td', '–');
    return item('td', record.h[event+'s']?.[week] || score.toLocaleString('ko-KR'));
  }
  function draw() {
    const from = Number(start.value), to = Number(end.value);
    for (const opt of end.options) opt.disabled = Number(opt.value) <= from;
    for (const button of events) button.setAttribute('aria-pressed', String(button.dataset.key === event));
    const entries = compareWeeks(data.rows, guild, event, from, to);
    const valid = entries.filter(x => x.rate != null);
    const increased = valid.filter(x => x.rate > 0).length;
    const avg = valid.length ? valid.reduce((sum,x) => sum + x.rate, 0) / valid.length : null;
    el('criteria').textContent = '주간 점수표 소속 기준 · 두 주 모두 참여하고 시작 점수가 0보다 큰 길드원만 비교해요.';
    el('startLabel').textContent = labels[from];
    el('endLabel').textContent = labels[to];
    const average = item('div',null,'average');
    average.append(item('span','평균 성장률'),item('b',formatRate(avg),avg>0?'up':avg<0?'dn':''),
      item('small',valid.length+'명 비교 가능'));
    const distribution = item('div',null,'distribution');
    const bar = item('div',null,'split-bar');
    bar.setAttribute('aria-hidden','true');
    const labelsBox = item('div',null,'dist-labels');
    const decreased = valid.filter(x => x.rate < 0).length;
    const parts = [['상승',increased],['하락',decreased],['동일',valid.length-increased-decreased],
      ['비교 제외',entries.length-valid.length]];
    parts.forEach(([label,count])=>{
      const part = item('span');
      part.style.flexGrow=count;
      if(!count) part.hidden=true;
      bar.append(part);
      const detail=item('span',label);
      detail.append(item('b',count+'명'));
      labelsBox.append(detail);
    });
    distribution.append(bar,labelsBox);
    el('growthStats').replaceChildren(average,distribution);
    const query = name.value.trim().toLowerCase();
    const category = rate => rate==null?'missing':rate>0?'up':rate<0?'down':'flat';
    for (const button of filters) button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
    const matches = entries.filter(x => (mode==='all' || category(x.rate)===mode)
      && x.row.n.toLowerCase().includes(query));
    el('growthCount').textContent=matches.length+'명 표시 · '+(guild==='all'?'전체 길드':guild);
    matches.sort((a,b) => {
      const byName = a.row.n.localeCompare(b.row.n,'ko');
      if (order.value === 'name') return byName;
      if (a.rate == null || b.rate == null) return (a.rate == null) - (b.rate == null) || byName;
      return (order.value === 'asc' ? a.rate - b.rate : b.rate - a.rate) || byName;
    });
    const body = el('growthRows');
    body.replaceChildren(...matches.map(({row,start,end,rate}) => {
      const tr = item('tr');
      const who = item('td');
      const link = item(row.h ? 'button' : 'span',row.n,'nmb');
      if (row.h) link.onclick = () => openMember(row);
      who.append(link, item('small', row.g + ' · ' + (row.j || '직업 미입력')));
      const rateCell=item('td', rate==null?'비교 제외':formatRate(rate),rate==null?'excluded':rate>0?'up':rate<0?'dn':'');
      rateCell.replaceChildren(item('span',rateCell.textContent));
      if (rate==null) rateCell.title=start===0?'시작 점수가 0이에요.':'비교할 두 주의 점수가 모두 필요해요.';
      tr.append(who, cell(row,from,start), cell(row,to,end),rateCell);
      return tr;
    }));
    if (!matches.length) {
      const tr = item('tr'), empty = item('td','해당하는 길드원이 없어요.');
      empty.colSpan = 4;
      tr.append(empty);
      body.append(tr);
    }
  }
  start.onchange = () => {
    if (Number(start.value) >= Number(end.value)) end.value = Number(start.value)+1;
    draw();
  };
  name.oninput = end.onchange = order.onchange = draw;
  for (const button of filters) button.onclick = () => { mode=button.dataset.mode; draw(); };
  for (const button of events) button.onclick = () => { event = button.dataset.key; draw(); };
  return selection => { guild = selection; draw(); };
}
