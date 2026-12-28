(async function () {
  const el = id => document.getElementById(id);
  const admin = location.pathname === '/admin/login';
  const next = new URLSearchParams(location.search).get('next');
  const target = ['home','rank','growth'].includes(next) ? next : 'home';
  const tabs = document.querySelectorAll('.role-tabs a');
  tabs[admin ? 1 : 0].setAttribute('aria-current','page');
  if (next === target) for (const a of tabs) a.href += '?next=' + target;
  try {
    const session = await Uppi.request('session');
    if (admin && session.role === 'admin') return location.replace('/admin');
    const setup = admin && !session.ready;
    const needSetup = !admin && !session.shared;
    const title = setup ? '첫 관리자 설정' : admin ? '관리자 로그인' : '길드 로그인';
    el('loginTitle').textContent = title;
    document.title = title + ' · 우삐뽀';
    el('guide').textContent = setup ? '세 길드를 함께 관리할 아이디와 비밀번호를 정해 주세요. 다음부터 이 정보로 로그인할 수 있어요.'
      : admin ? '우화·삐약단·보라 통합 관리자 계정으로 접속해요.'
      : needSetup ? (session.ready?'관리자 센터에서 길드원 또는 운영진 비밀번호를 먼저 설정해 주세요.':'이 컴퓨터에서 처음 실행했어요. 관리자를 먼저 설정해 주세요.')
      : target === 'growth' ? '성장 분석은 운영진 비밀번호로 열 수 있어요.'
      : '안내받은 공용 비밀번호를 입력해 주세요. 권한에 따라 볼 수 있는 메뉴가 달라져요.';
    el('entryForm').hidden = needSetup;
    el('firstSetup').hidden = !needSetup;
    if (session.ready) el('firstSetup').textContent = '관리자 센터로 이동';
    el('idBox').hidden = !admin;
    el('username').required = admin;
    el('confirmBox').hidden = !setup;
    el('confirmSecret').required = setup;
    if (setup) {
      el('secret').minLength = 10;
      el('secret').autocomplete = 'new-password';
      el('secret').placeholder = '10자 이상';
      el('username').placeholder = '3자 이상';
      el('enter').textContent = '관리자 만들고 시작하기';
    }
    el('entryForm').onsubmit = async event => {
      event.preventDefault();
      el('error').textContent = '';
      const password = el('secret').value;
      if (setup && password !== el('confirmSecret').value) {
        el('error').textContent = '비밀번호가 일치하지 않아요.';
        return;
      }
      el('enter').disabled = true;
      try {
        const result = await Uppi.request(setup?'setup':'login',{
          mode:admin?'admin':'shared', name:el('username').value.trim(),password,
          growth: !admin && target === 'growth'
        });
        location.replace(admin && (!next || setup) ? '/admin' : '/#' + target);
      } catch (error) {
        el('error').textContent = error.message;
        el('secret').value = el('confirmSecret').value = '';
        el('secret').focus();
      } finally {el('enter').disabled = false;}
    };
  } catch {el('error').textContent = '로컬 서버 연결을 확인하고 새로고침해 주세요.';}
})();
