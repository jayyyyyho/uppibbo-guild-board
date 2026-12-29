// 시간은 정수 밀리초, 거리는 미터로만 계산한다. UI와 저장소에 의존하지 않는다.
const HitRules = (() => {
  const cutoffs = [0, 10, 30, 50, 100, 300, 500, 8000];
  const distances = [10000, 8500, 6500, 5000, 3000, 800, 200, 5];
  const limit = 10000;
  const target = (random = Math.random) => 3000 + Math.floor(random() * 300) * 10;
  const id = p => JSON.stringify([p.g, p.n]);
  const rival = (players, player, last, random = Math.random) => {
    const pool = players.filter(p => id(p) !== id(player));
    const options = pool.length > 1 ? pool.filter(p => id(p) !== last) : pool;
    return options[Math.floor(random() * options.length)];
  };

  function judge(goal, elapsed) {
    const ms = Math.max(0, Math.min(limit, Math.round(elapsed)));
    const delta = ms - goal, gap = Math.abs(delta);
    const i = cutoffs.findIndex((x, index) => index > 0 && gap <= x);
    const fraction = (gap - cutoffs[i - 1]) / (cutoffs[i] - cutoffs[i - 1]);
    const meters = Math.round((distances[i - 1] + (distances[i] - distances[i - 1]) * fraction) * 100) / 100;
    const grade = ms === limit ? '시간 초과!' : gap === 0 ? '신의 경지!' :
      gap <= 3 ? '전설!' : gap <= 5 ? '초인!' : gap <= 10 ? '대성공!' :
      gap <= 50 ? '강타!' : gap <= 100 ? '성공!' : gap <= 300 ? '빗맞음!' : '솜방망이!';
    return {goal, ms, delta, meters, grade};
  }

  // KST 월요일 0시를 경계로 주간 기록만 바꾼다.
  const week = time => Math.floor((time + 9*3600000 + 3*86400000) / 604800000);
  const monday = time => week(time)*604800000 - 3*86400000 - 9*3600000;
  const registration = (record,time) => record && record.monday === monday(time) &&
    typeof record.n === 'string' && record.n ? record.n : null;
  function validate(row) {
    return row && typeof row.n === 'string' && typeof row.g === 'string' &&
      Number.isSafeInteger(row.at) && Number.isInteger(row.goal) && row.goal >= 3000 &&
      row.goal <= 5990 && row.goal % 10 === 0 && Number.isInteger(row.ms) &&
      row.ms >= 0 && row.ms <= limit && row.meters === judge(row.goal, row.ms).meters;
  }
  const compare = (a, b) => b.meters - a.meters || a.at - b.at;
  function standings(rows) {
    const scores = new Map();
    for (const row of rows.slice().sort(compare)) {
      if (!scores.has(id(row))) scores.set(id(row), []);
      const list = scores.get(id(row));
      if (list.length < 3) list.push(row);
    }
    const byBest = (a,b) => {
      for (let i = 0; i < 3; i++) {
        const difference = (b[i]?.meters || 0) - (a[i]?.meters || 0);
        if (difference) return difference;
      }
      return 0;
    };
    let rank = 1;
    return [...scores.values()].sort(byBest).map((list, i, all) => {
      if (i && byBest(list, all[i-1])) rank = i+1;
      return {rank, row:list[0]};
    });
  }
  // 서버가 한국 시간 기준으로 분리한 이번 주 기록만 받는다.
  // 길드를 옮겨도 같은 닉네임은 최고 기록을 낸 소속에 한 번만 기여한다.
  function guildCup(weekly, guilds) {
    const teams = new Map(guilds.map(g => [g, {g, amount:0, members:[]}]));
    const seen = new Set();
    for (const row of weekly.slice().sort(compare)) {
      if (!teams.has(row.g) || !row.n || !Number.isFinite(row.meters) || row.meters<=0 || seen.has(row.n)) continue;
      seen.add(row.n);
      const team = teams.get(row.g);
      // 0.01m 단위 정수로 더해 동점 판정의 부동 소수점 오차를 피한다.
      team.amount += Math.round(row.meters*100);
      team.members.push({n:row.n, value:row.meters});
    }
    const ordered = [...teams.values()].sort((a,b)=>b.amount-a.amount);
    let rank=0;
    return ordered.map(({g,amount,members},i)=>{
      if (!i || ordered[i-1].amount !== amount) rank=i+1;
      return {g, members, rank:members.length?rank:null, value:amount/100};
    });
  }
  function load(raw, now) {
    const recent = Array.isArray(raw?.recent) ? raw.recent.filter(validate).slice(0,10) : [];
    const best = Array.isArray(raw?.best) ? raw.best.filter(validate) : [];
    const weekly = Array.isArray(raw?.weekly) ? raw.weekly.filter(r => validate(r) && week(r.at) === week(now)) : [];
    return {recent, best, weekly};
  }
  function record(state, row) {
    const {recent, best, weekly} = load(state, row.at);
    const add = rows => {
      const others = rows.filter(r => id(r) !== id(row));
      const own = rows.filter(r => id(r) === id(row));
      return others.concat([...own, row].sort(compare).slice(0,3));
    };
    return {recent:[row, ...recent].slice(0,10), best:add(best), weekly:add(weekly)};
  }
  return {limit, target, id, rival, judge, week, monday, registration, standings, guildCup, load, record};
})();
if (typeof module !== 'undefined') module.exports = HitRules;
