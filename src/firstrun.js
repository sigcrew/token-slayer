// 처음 쓰는 사람을 위한 규칙 (순수 함수)

// 설치되지 않은 서비스에 남은 '끔'은 지운다. 메뉴에서는 설치 안 된 서비스를 끌 수 없으니 사용자가 고른 값이 아니다
// (예전 처음 안내가 설치 안 된 서비스까지 '끔'으로 저장해서, 나중에 설치해도 용사가 나오지 않았다). 바뀐 게 없으면 받은 객체를 그대로 돌려준다
function pruneShow(show, data) {
  const stale = Object.keys(show || {}).filter((id) => show[id] === false && data[id] && data[id].error === 'not-installed');
  if (!stale.length) return show;
  const out = { ...show };
  for (const id of stale) delete out[id];
  return out;
}

// 처음 안내를 마친 날인지: 이날은 시즌 · 결산 · 통계 안내를 띄우지 않는다 (기록이 없는 기존 사용자는 해당 없음)
function isFirstDay(onboardedAt, now = Date.now()) {
  return !!onboardedAt && new Date(onboardedAt).toDateString() === new Date(now).toDateString();
}

module.exports = { pruneShow, isFirstDay };
