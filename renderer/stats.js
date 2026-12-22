// 사용 통계 창: 메인 프로세스(src/stats.js)가 집계한 요약을 그린다.
(function () {
  const $ = (s) => document.querySelector(s);
  const T = (ko, vars) => window.TSI18N.tr(ko, vars);
  const lang = window.TSI18N.getLang();
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => new Intl.NumberFormat(lang === 'en' ? 'en' : 'ko', { notation: 'compact', maximumFractionDigits: 1 }).format(n || 0);
  const full = (n) => new Intl.NumberFormat(lang === 'en' ? 'en' : 'ko').format(n || 0);
  const NAMES = { claude: 'Claude', codex: 'Codex', antigravity: 'Antigravity', cursor: 'Cursor' };
  const COLORS = { claude: '#E07A5F', codex: '#6C8CFF', antigravity: '#3FCF8E', cursor: '#B98CFF' };
  const SRC = { app: () => T('Codex 앱 · IDE'), cli: () => T('터미널 (CLI)'), exec: () => T('자동 실행 (codex exec)') };
  // 모델 id → 읽기 쉬운 이름: claude-opus-5-5 → Claude Opus 5.5 · gpt-6-astra → GPT-6 Astra · claude-sonnet-4-5-20250929 → Claude Sonnet 4.5
  function prettyModel(id) {
    const parts = String(id || '').split('-').filter((p) => !/^\d{8}$/.test(p));
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (/^gpt$/i.test(p) && parts[i + 1] && /^[\d.]+$/.test(parts[i + 1])) { out.push(`GPT-${parts[++i]}`); continue; }
      if (/^\d+$/.test(p) && out.length && /^\d+(\.\d+)*$/.test(out[out.length - 1])) { out[out.length - 1] += `.${p}`; continue; }
      out.push(/^[\d.]+$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1));
    }
    return out.join(' ') || String(id || '');
  }
  const WEEK = () => [T('일'), T('월'), T('화'), T('수'), T('목'), T('금'), T('토')];

  // 데모: 브라우저에서 열어 볼 때 (?demo=1)
  const bridge = window.statsBridge || { get: async () => ({ summary: null }), onProgress: () => {} };

  let days = 30;
  try { const raw = localStorage.getItem('ts.stats.days'); const v = Number(raw); if (raw !== null && [7, 30, 0].includes(v)) days = v; } catch {}
  let hideProjects = false;
  try { hideProjects = localStorage.getItem('ts.stats.hideProjects') === '1'; } catch {}
  // 비율 · 막대는 기본으로 캐시 읽기를 뺀 값. 캐시 읽기는 응답마다 대화 전체를 다시 읽은 양이라
  // 대화가 긴 에이전트(Claude Code)일수록 크게 부풀어 체감 사용량과 멀어진다
  let withCache = false;
  try { withCache = localStorage.getItem('ts.stats.withCache') === '1'; } catch {}
  // 공유 카드에 환산 금액을 넣을지 (기본은 넣지 않음)
  let cardCost = false;
  try { cardCost = localStorage.getItem('ts.stats.cardCost') === '1'; } catch {}
  const usd = (v) => `$${v >= 100 ? Math.round(v).toLocaleString('en-US') : v.toFixed(2)}`;
  // 사용량 추이 막대를 무엇별로 쌓을지
  let trendBy = 'model';
  try { if (localStorage.getItem('ts.stats.trendBy') === 'agent') trendBy = 'agent'; } catch {}
  const amt = (x) => (withCache ? x.tokens : x.tokens - x.cr);
  const byAmt = (list) => list.filter((x) => amt(x) > 0).sort((a, b) => amt(b) - amt(a));

  document.title = T('사용 통계');
  $('#title').textContent = T('사용 통계');
  $('#refresh').textContent = T('다시 계산');
  const tabs = [[7, T('7일')], [30, T('30일')], [0, T('전체')]];
  $('#tabs').innerHTML = tabs.map(([d, l]) => `<button data-d="${d}">${esc(l)}</button>`).join('');
  const markTabs = () => document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', Number(b.dataset.d) === days));
  markTabs();
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    days = Number(b.dataset.d); markTabs();
    try { localStorage.setItem('ts.stats.days', String(days)); } catch {}
    load(false);
  });
  $('#refresh').addEventListener('click', () => load(true));
  // 카드로 공유: 프로젝트 이름 · 세션 시간대는 빼고, 기간 요약과 6개월 히트맵만 보낸다
  $('#share').textContent = T('카드로 공유');
  if (!bridge.card) $('#share').hidden = true;
  $('#share').addEventListener('click', async () => {
    const s = last && last.summary;
    if (!s || !s.totals.n) return;
    const agents = byAmt(s.byAgent);
    const agentTotal = agents.reduce((a, x) => a + amt(x), 0) || 1;
    const models = byAmt(s.byModel);
    const data = {
      days: s.days || 0,
      from: s.days ? (() => { const d = new Date(s.since); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })() : null,
      tokens: s.totals.tokens, noCache: s.totals.tokens - s.totals.cr, activeDays: s.activeDays, streak: s.streak.current, longest: s.streak.longest, sessions: s.sessions,
      agents: agents.slice(0, 3).map((a) => ({ id: a.key, name: NAMES[a.key] || a.key, color: COLORS[a.key] || '#FFD166', share: Math.round((amt(a) / agentTotal) * 100), tokens: amt(a) })),
      withCache,
      cost: cardCost && s.cost.usd > 0 ? s.cost.usd : null,
      // 총 토큰(캐시 포함) 아래에 적는 에이전트별 합계
      agentTotals: s.byAgent.filter((a) => a.tokens > 0).slice(0, 3).map((a) => ({ name: NAMES[a.key] || a.key, color: COLORS[a.key] || '#FFD166', tokens: a.tokens })),
      models: models.slice(0, 3).map((m) => ({ name: prettyModel(m.key), color: COLORS[m.agent] || '#FFD166', tokens: amt(m) })),
      heat: s.heat,
    };
    $('#share').disabled = true;
    try {
      const r = await bridge.card(data);
      $('#progress').textContent = r && r.ok ? T('카드를 다운로드 폴더에 저장하고 클립보드에 복사했어요') : T('카드를 만들지 못했어요');
    } catch { $('#progress').textContent = T('카드를 만들지 못했어요'); }
    $('#share').disabled = false;
  });
  // 연말 결산 카드: 그해 1월 1일부터(1월 14일까지는 지난해) 집계해서 한 장으로. 프로젝트 이름은 넣지 않는다
  const now0 = new Date();
  const YEAR = now0.getMonth() === 0 && now0.getDate() <= 14 ? now0.getFullYear() - 1 : now0.getFullYear();
  $('#yearShare').textContent = T('🎁 {y} 결산 카드', { y: YEAR });
  if (!bridge.card) $('#yearShare').hidden = true;
  const dkey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  async function yearCard() {
    const btn = $('#yearShare');
    btn.disabled = true;
    $('#progress').textContent = T('{y} 기록 모으는 중…', { y: YEAR });
    try {
      const r = await bridge.get({ year: YEAR });
      const s = r && r.summary;
      if (!s || !s.totals.tokens) { $('#progress').textContent = T('{y}년 기록이 없어요', { y: YEAR }); return; }
      const agents = byAmt(s.byAgent), models = byAmt(s.byModel);
      // 그해 안에서 가장 긴 연속 사용
      let best = 0, run = 0, prev = null;
      for (const d of s.daily.filter((x) => x.tokens > 0).map((x) => x.day)) {
        const t = Date.parse(`${d}T12:00:00`);
        run = prev != null && Math.round((t - prev) / 86400e3) === 1 ? run + 1 : 1;
        best = Math.max(best, run); prev = t;
      }
      const end = new Date(Math.min(Date.now(), new Date(YEAR + 1, 0, 1).getTime() - 1));
      const elapsed = Math.round((new Date(end.getFullYear(), end.getMonth(), end.getDate()) - new Date(YEAR, 0, 1)) / 86400e3) + 1;
      const hour = s.byHour.indexOf(Math.max(...s.byHour));
      const wd = s.byWeekday.indexOf(Math.max(...s.byWeekday));
      const data = {
        kind: 'year', year: YEAR, today: dkey(end), elapsed,
        tokens: s.totals.tokens, noCache: s.totals.tokens - s.totals.cr, activeDays: s.activeDays, longest: best, sessions: s.sessions,
        cost: cardCost && s.cost.usd > 0 ? s.cost.usd : null,
        peakDay: s.peakDay, peakHour: hour, weekday: wd,
        agents: agents.slice(0, 3).map((a) => ({ id: a.key, name: NAMES[a.key] || a.key, color: COLORS[a.key] || '#FFD166', tokens: amt(a) })),
        model: models[0] ? { name: prettyModel(models[0].key), color: COLORS[models[0].agent] || '#FFD166' } : null,
        heat: { values: s.heat.values },
      };
      const c = await bridge.card(data);
      $('#progress').textContent = c && c.ok ? T('카드를 다운로드 폴더에 저장하고 클립보드에 복사했어요') : T('카드를 만들지 못했어요');
    } catch { $('#progress').textContent = T('카드를 만들지 못했어요'); }
    finally { btn.disabled = false; }
  }
  $('#yearShare').addEventListener('click', yearCard);
  bridge.onProgress(({ done, total }) => {
    const msg = T('기록 읽는 중… {n}%', { n: total ? Math.round((done / total) * 100) : 0 });
    $('#progress').textContent = msg;
    const pm = $('#playmsg'); if (pm) pm.textContent = msg;
    if (window.StatsPlay) window.StatsPlay.setProgress(total ? done / total : 0);
  });

  // 처음 기록을 읽는 동안(수십 초 걸릴 수 있음) 위젯의 용사들이 노는 화면(토큰 줍기 · 술래잡기 · 공놀이 중 하나)을 보여 준다. 금방 끝나면 띄우지 않음
  let playTimer = null;
  function showPlay() {
    playTimer = setTimeout(async () => {
      playTimer = null;
      if (last || !window.StatsPlay || !bridge.heroes) return;
      let heroes = [];
      try { heroes = await bridge.heroes(); } catch {}
      if (last || !heroes.length) return;
      $('#main').innerHTML = `<div class="card playcard"><canvas id="play"></canvas><p class="note" id="playmsg">${esc($('#progress').textContent || T('기록 읽는 중…'))}</p><p class="note">${esc(T('처음 한 번만 오래 걸려요. 다음부터는 바뀐 기록만 읽어서 금방 열려요.'))}</p></div>`;
      window.StatsPlay.start($('#play'), heroes);
    }, 400);
  }
  function hidePlay() { clearTimeout(playTimer); playTimer = null; if (window.StatsPlay) window.StatsPlay.stop(); }

  const bars = (list, { color, label, max, dim, keep } = {}) => {
    if (!keep) list = byAmt(list);
    const top = max || Math.max(1, ...list.map(amt));
    return list.map((x) => `<div class="bar${dim && dim(x) ? ' dim' : ''}"><span class="name" title="${esc(label ? label(x) : x.key)}">${label ? label(x) : esc(x.key)}</span><span class="track"><span class="fill" style="display:block;width:${Math.max(1, (amt(x) / top) * 100).toFixed(1)}%;background:${color ? color(x) : 'var(--gold)'}"></span></span><span class="v" title="${full(amt(x))}">${fmt(amt(x))}</span></div>`).join('');
  };

  function heatmap(h) {
    const vals = h.values || {};
    // 진하기는 "내가 쓴 날들" 안에서의 순위로 나눈다 (가장 많이 쓴 하루 기준이면 대부분 같은 색이 됨)
    const nz = Object.values(vals).filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p) => (nz.length ? nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] : 0);
    const cut = [q(0.25), q(0.5), q(0.75)];
    const level = (v) => (v <= 0 ? 0 : v < cut[0] ? 1 : v < cut[1] ? 2 : v < cut[2] ? 3 : 4);
    const first = new Date(h.since); first.setHours(0, 0, 0, 0);
    const start = new Date(first);
    start.setDate(start.getDate() - start.getDay()); // 일요일부터 한 주
    const end = new Date(); end.setHours(0, 0, 0, 0);
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const legend = `<div class="legend">${esc(T('적음'))} <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> ${esc(T('많음'))}</div>`;
    // 6주 이하(7일 · 30일)는 달력 모양: 가로 7칸이 요일, 한 줄이 한 주
    if ((end - start) / 86400e3 < 42) {
      const rows = [];
      for (let d = new Date(start); d <= end;) {
        const cells = [];
        for (let w = 0; w < 7; w++, d.setDate(d.getDate() + 1)) {
          if (d < first || d > end) { cells.push('<i class="blank"></i>'); continue; }
          const k = key(d), v = vals[k] || 0;
          cells.push(`<i class="l${level(v)}" title="${esc(dateText(k))} · ${full(v)}"><span>${d.getDate() === 1 ? `${d.getMonth() + 1}/1` : d.getDate()}</span></i>`);
        }
        rows.push(cells.join(''));
      }
      return `<div class="cal">${WEEK().map((w) => `<b>${esc(w)}</b>`).join('')}${rows.join('')}</div>` + legend;
    }
    const cols = [];
    let months = [];
    for (let d = new Date(start), c = 0; d <= end; c++) {
      const cells = [];
      for (let w = 0; w < 7; w++, d.setDate(d.getDate() + 1)) {
        if (d < first || d > end) { cells.push('<i class="blank"></i>'); continue; }
        const k = key(d);
        const v = vals[k] || 0;
        if (d.getDate() === 1 || (c === 0 && w === 0)) months.push({ c, label: d.toLocaleDateString(lang === 'en' ? 'en-US' : 'ko-KR', { month: 'short' }) });
        cells.push(`<i class="l${level(v)}" title="${esc(dateText(k))} · ${full(v)}"></i>`);
      }
      cols.push(`<div class="wk">${cells.join('')}</div>`);
    }
    // 첫 칸의 월 표시가 바로 다음 1일과 겹치면 하나만
    months = months.filter((m, i) => !(i === 0 && months[1] && months[1].c - m.c < 3));
    const week = WEEK();
    // 요일은 일요일부터 7개 모두 표시 (월·수·금만 있으면 어느 줄이 무슨 요일인지 헷갈림)
    return `<div class="heatwrap"><div class="days"><span></span>${week.map((w) => `<span>${esc(w)}</span>`).join('')}</div>`
      + `<div><div class="months">${months.map((m) => `<span style="left:${m.c * 15}px">${esc(m.label)}</span>`).join('')}</div><div class="heat">${cols.join('')}</div></div></div>`
      + legend;
  }

  function columns(arr, labels, every) {
    const max = Math.max(1, ...arr);
    const peak = arr.indexOf(Math.max(...arr));
    return `<div class="cols">${arr.map((v, i) => `<div class="${i === peak && v > 0 ? 'hot' : ''}" style="height:${((v / max) * 100).toFixed(1)}%" title="${esc(labels[i])} · ${full(v)}"></div>`).join('')}</div>`
      + `<div class="axis">${labels.filter((_, i) => i % every === 0).map((l) => `<span>${esc(l)}</span>`).join('')}</div>`;
  }

  // ── 사용량 추이: 날짜별(두 달이 넘으면 주별) 누적 막대 ──
  // 모델 색은 색각 이상에서도 이웃한 색이 구분되는지 확인한 5색. 모델마다 한 번 정한 색은 기간을 바꿔도 그대로 쓰고, 6번째부터는 '기타'
  const MODEL_COLORS = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'];
  const OTHER_COLOR = '#6B7090';
  const modelSlot = new Map();
  function modelColors(keys) {
    const used = new Set(keys.filter((k) => modelSlot.has(k)).map((k) => modelSlot.get(k)));
    for (const k of keys) if (!modelSlot.has(k)) {
      const i = MODEL_COLORS.findIndex((_, n) => !used.has(n));
      used.add(i);
      for (const [o, n] of modelSlot) if (n === i) modelSlot.delete(o);
      modelSlot.set(k, i);
    }
    return Object.fromEntries(keys.map((k) => [k, MODEL_COLORS[modelSlot.get(k)]]));
  }
  let trendData = null;
  function trend(s) {
    const byKey = Object.fromEntries(s.daily.map((d) => [d.day, d.stack[trendBy]]));
    const start = new Date(s.days ? s.since : `${s.daily[0].day}T00:00:00`); start.setHours(0, 0, 0, 0);
    const end = new Date(s.now); end.setHours(0, 0, 0, 0);
    const weekly = (end - start) / 86400e3 > 62;
    if (weekly) start.setDate(start.getDate() - start.getDay());
    const cols = [];
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      if (!weekly || d.getDay() === 0 || !cols.length) cols.push({ day: dkey(d), v: {} });
      const c = cols[cols.length - 1];
      for (const [k, x] of Object.entries(byKey[dkey(d)] || {})) c.v[k] = (c.v[k] || 0) + amt(x);
    }
    const sum = {};
    for (const c of cols) for (const [k, v] of Object.entries(c.v)) sum[k] = (sum[k] || 0) + v;
    const ranked = Object.keys(sum).filter((k) => k && sum[k] > 0).sort((a, b) => sum[b] - sum[a]);
    const keys = ranked.slice(0, MODEL_COLORS.length);
    const colors = trendBy === 'model' ? modelColors(keys) : COLORS;
    const series = keys.map((k) => ({ key: k, name: trendBy === 'model' ? prettyModel(k) : NAMES[k] || k, color: colors[k] || OTHER_COLOR }));
    for (const c of cols) {
      c.total = Object.values(c.v).reduce((a, v) => a + v, 0);
      c.other = c.total - keys.reduce((a, k) => a + (c.v[k] || 0), 0);
    }
    if (cols.some((c) => c.other > 0)) series.push({ key: null, name: T('기타'), color: OTHER_COLOR });
    const val = (c, x) => (x.key === null ? c.other : c.v[x.key] || 0);
    const max = Math.max(1, ...cols.map((c) => c.total));
    const label = (c) => (weekly ? T('{d}부터 1주', { d: shortDate(c.day) }) : dateText(c.day));
    trendData = { cols, series, val, label };
    const every = Math.max(1, Math.ceil(cols.length / 8));
    const table = `<details class="tbl"><summary>${esc(T('표로 보기'))}</summary><div class="scroll"><table><tr><th>${esc(weekly ? T('주') : T('날짜'))}</th>${series.map((x) => `<th>${esc(x.name)}</th>`).join('')}<th>${esc(T('합계'))}</th></tr>${cols.slice().reverse().filter((c) => c.total > 0).map((c) => `<tr><td>${esc(label(c))}</td>${series.map((x) => `<td>${fmt(val(c, x))}</td>`).join('')}<td>${fmt(c.total)}</td></tr>`).join('')}</table></div></details>`;
    return `<div class="keys">${series.map((x) => `<span><span class="dot" style="background:${x.color}"></span>${esc(x.name)}</span>`).join('')}</div>
      <div class="trend"><div class="ymax">${fmt(max)}</div><div class="tcols">${cols.map((c, i) => `<div class="tcol" data-i="${i}">${c.total > 0 ? `<div class="tstack" style="height:${((c.total / max) * 100).toFixed(2)}%">${series.slice().reverse().filter((x) => val(c, x) > 0).map((x) => `<i style="flex:${val(c, x) / c.total};background:${x.color}"></i>`).join('')}</div>` : ''}</div>`).join('')}</div>
      <div class="taxis">${cols.map((c, i) => `<span>${i % every === 0 ? esc(shortDate(c.day)) : ''}</span>`).join('')}</div><div id="tip" hidden></div></div>${table}`;
  }
  function wireTrend() {
    const box = document.querySelector('.trend'), tip = $('#tip');
    if (!box) return;
    box.addEventListener('mousemove', (e) => {
      const el = e.target.closest('.tcol');
      if (!el) { tip.hidden = true; return; }
      const { cols, series, val, label } = trendData, c = cols[Number(el.dataset.i)];
      tip.innerHTML = `<b>${esc(label(c))}</b><span>${esc(T('합계'))}</span><em>${fmt(c.total)}</em>${series.filter((x) => val(c, x) > 0).map((x) => `<span><span class="dot" style="background:${x.color}"></span>${esc(x.name)}</span><em>${fmt(val(c, x))}</em>`).join('')}`;
      tip.hidden = false;
      const r = box.getBoundingClientRect(), x = e.clientX - r.left;
      tip.style.left = `${Math.max(0, x > r.width / 2 ? x - tip.offsetWidth - 12 : x + 12)}px`;
    });
    box.addEventListener('mouseleave', () => { tip.hidden = true; });
  }
  // 바로 앞 같은 길이의 기간과 비교 (많이 쓴 게 좋고 나쁜 일은 아니라서 색은 넣지 않는다)
  function delta(s) {
    const cur = amt(s.totals), was = s.prev ? amt(s.prev) : 0;
    if (!was) return '';
    const p = Math.round((cur / was - 1) * 100);
    const v = p > 999 ? T('{n}배', { n: Math.round(cur / was) }) : p > 0 ? `▲ ${p}%` : p < 0 ? `▼ ${-p}%` : T('같음');
    return `<span title="${esc(T('지난 기간도 지금과 같은 시각까지만 세서 비교해요'))} · ${full(was)} → ${full(cur)}">${esc(T('직전 {d}일 대비 {v}', { d: s.days, v }))}</span>`;
  }
  // 추론 강도: 약한 것부터 센 것 순서로
  const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max', 'ultra'];
  function efforts(s) {
    const list = s.byEffort.filter((x) => amt(x) > 0);
    const total = list.reduce((a, x) => a + amt(x), 0) || 1;
    const at = (x) => (x.key ? (EFFORTS.indexOf(x.key) + 1 || EFFORTS.length + 1) : 99);
    const pct = (x) => { const v = amt(x) / total; return v < 0.01 ? '<1' : Math.round(v * 100); };
    return bars(list.sort((a, b) => at(a) - at(b)), { keep: true, dim: (x) => !x.key, label: (x) => esc(`${x.key || T('표시 없음')} · ${pct(x)}%`) });
  }
  // API 단가로 환산한 추정 금액 (실제로 낸 돈이 아님)
  function costCard(s) {
    const c = s.cost;
    const top = Math.max(0.01, ...c.byModel.map((x) => x.usd));
    const left = c.unpricedTokens / (s.totals.tokens || 1);
    const names = c.unpriced.map((k) => (k ? prettyModel(k) : T('모델 이름 없음'))).join(', ');
    return `<div class="card"><h2>${esc(T('API로 썼다면 (추정)'))} <button class="tool mini" id="cardCost" aria-pressed="${cardCost}">${esc(cardCost ? T('공유 카드에서 금액 빼기') : T('공유 카드에 금액 넣기'))}</button></h2>
      <div class="sum"><b>${c.usd > 0 ? `${esc(T('약 {v}', { v: usd(c.usd) }))}` : '–'}</b></div>
      ${c.byModel.map((x) => `<div class="bar"><span class="name" title="${esc(x.key)}">${esc(prettyModel(x.key))}</span><span class="track"><span class="fill" style="display:block;width:${Math.max(1, (x.usd / top) * 100).toFixed(1)}%;background:${COLORS[x.agent] || 'var(--gold)'}"></span></span><span class="v">${usd(x.usd)}</span></div>`).join('')}
      <p class="note">${esc(T('실제로 낸 돈이 아니에요. 같은 양을 API로 썼을 때를 2026년 12월 공개 표준 단가로 어림한 값이고, 캐시 읽기 · 쓰기 단가도 따로 계산했어요.'))}${left > 0 ? ` ${esc(T('공개 단가가 없어 뺀 모델: {m} (전체 토큰의 {p}%)', { m: names, p: left < 0.01 ? '<1' : Math.round(left * 100) }))}` : ''}</p></div>`;
  }
  // 서브에이전트가 쓴 비중
  function subCard(s) {
    const total = amt(s.totals) || 1, part = amt(s.sub);
    const pct = (v) => (v > 0 && v < 0.01 ? '<1%' : `${Math.round(v * 100)}%`);
    const agents = s.byAgent.filter((a) => s.sub.byAgent[a.key] && amt(s.sub.byAgent[a.key]) > 0).map((a) => ({ key: a.key, v: amt(s.sub.byAgent[a.key]), share: amt(s.sub.byAgent[a.key]) / (amt(a) || 1) }));
    return `<div class="card"><h2>${esc(T('서브에이전트 비중'))} · ${esc(withCache ? T('캐시 읽기 포함') : T('캐시 읽기 제외'))}</h2>
      <div class="sum"><b>${esc(pct(part / total))}</b><span>${esc(T('전체 {t} 중 {n}', { t: fmt(total), n: fmt(part) }))}</span></div>
      ${agents.map((x) => `<div class="bar"><span class="name">${esc(NAMES[x.key] || x.key)}</span><span class="track"><span class="fill" style="display:block;width:${Math.max(1, x.share * 100).toFixed(1)}%;background:${COLORS[x.key] || '#888'}"></span></span><span class="v" title="${full(x.v)}">${esc(pct(x.share))}</span></div>`).join('')}
      <p class="note">${esc(T('대화가 따로 시킨 보조 에이전트가 쓴 양이에요. 막대는 그 에이전트 사용량 가운데 서브에이전트 몫이에요. Codex는 자동 검토도 들어가요.'))}</p></div>`;
  }
  function topList(s) {
    return `<div class="tops">${byAmt(s.topSessions).slice(0, 10).map((x, i) => {
      const a = dkey(new Date(x.start)), b = dkey(new Date(x.end - 1));
      return `<div><em>${i + 1}</em><span class="who"><span class="dot" style="background:${COLORS[x.agent] || '#888'}"></span>${proj(x.project)}<small>${esc([NAMES[x.agent] || x.agent, x.model && prettyModel(x.model), a === b ? shortDate(a) : `${shortDate(a)} ~ ${shortDate(b)}`, dur(x.activeHours)].filter(Boolean).join(' · '))}</small></span><b title="${full(amt(x))}">${fmt(amt(x))}</b></div>`;
    }).join('')}</div>`;
  }
  const shortDate = (k) => { const [, m, d] = k.split('-'); return `${+m}/${+d}`; };

  const dur = (h) => (h >= 24 ? T('{d}일 {h}시간', { d: Math.floor(h / 24), h: h % 24 }) : T('{h}시간', { h }));
  const dateText = (k) => { const d = new Date(`${k}T12:00:00`); return d.toLocaleDateString(lang === 'en' ? 'en-US' : 'ko-KR', { month: 'short', day: 'numeric', weekday: 'short' }); };
  const proj = (p) => (hideProjects ? T('(가림)') : esc(p || T('(폴더 없음)')));

  function render(s, meta) {
    if (!s || !s.totals.n) {
      $('#main').innerHTML = `<div class="card"><p class="note">${esc(T('아직 집계할 기록이 없어요. Claude Code · Codex · Antigravity를 쓰면 이 컴퓨터에 남는 기록에서 토큰 사용량을 모아 보여 줘요.'))}</p></div>`;
      return;
    }
    const t = s.totals;
    const agents = byAmt(s.byAgent);
    const agentTotal = agents.reduce((a, x) => a + amt(x), 0) || 1;
    const share = (x) => amt(x) / agentTotal;
    const html = [];
    html.push(`<div class="big">
      <div class="card"><small>${esc(T('총 토큰'))}</small><b title="${full(t.tokens)}">${fmt(t.tokens)}</b><small>${esc(T('캐시 읽기 제외 {n}', { n: fmt(t.tokens - t.cr) }))}</small><br><small>${esc(T('입력 {i} · 출력 {o}', { i: fmt(t.in), o: fmt(t.out) }))}</small></div>
      <div class="card"><small>${esc(T('사용한 날'))}</small><b>${s.activeDays}</b><small>${esc(T('하루 평균 {n}', { n: fmt(s.avgPerActiveDay) }))}</small></div>
      <div class="card"><small>${esc(T('연속 사용'))}</small><b>${esc(T('{n}일', { n: s.streak.current }))}</b><small>${esc(T('최장 {n}일', { n: s.streak.longest }))}</small></div>
      <div class="card"><small>${esc(T('대화(세션)'))}</small><b>${full(s.sessions)}</b><small>${esc(T('응답 {n}번', { n: fmt(t.n) }))}</small></div>
    </div>`);
    html.push(`<div class="card"><h2>${esc(T('사용량 추이'))} · ${esc(withCache ? T('캐시 읽기 포함') : T('캐시 읽기 제외'))} <button class="tool mini" id="trendBy">${esc(trendBy === 'model' ? T('에이전트별로 보기') : T('모델별로 보기'))}</button></h2>
      <div class="sum"><b title="${full(amt(t))}">${fmt(amt(t))}</b>${delta(s)}</div>${trend(s)}</div>`);
    html.push(`<div class="card"><h2>${esc(T('날짜별 사용량'))}</h2>${heatmap(s.heat)}</div>`);
    html.push(`<div class="card"><h2>${esc(T('에이전트별'))} · ${esc(withCache ? T('캐시 읽기 포함') : T('캐시 읽기 제외'))} <button class="tool" id="cacheMode" style="float:right;padding:2px 8px;font-size:11px">${esc(withCache ? T('캐시 읽기 빼고 보기') : T('캐시 읽기 포함해서 보기'))}</button></h2>
      <div class="stack">${agents.map((x) => `<div style="width:${(share(x) * 100).toFixed(2)}%;background:${COLORS[x.key] || '#888'}" title="${esc(NAMES[x.key] || x.key)} · ${full(amt(x))}"></div>`).join('')}</div>
      ${bars(s.byAgent, { color: (x) => COLORS[x.key] || '#888', label: (x) => `<span class="dot" style="background:${COLORS[x.key] || '#888'}"></span>${esc(NAMES[x.key] || x.key)} · ${share(x) < 0.01 ? '&lt;1' : Math.round(share(x) * 100)}%`, dim: (x) => share(x) < 0.01 })}</div>`);
    html.push(`<div class="split">${costCard(s)}${subCard(s)}</div>`);
    html.push(`<div class="split">
      <div class="card"><h2>${esc(T('모델별'))}</h2>${bars(s.byModel, { color: (x) => COLORS[x.agent] || 'var(--gold)', label: (x) => `<span title="${esc(x.key)}">${esc(prettyModel(x.key))}</span>` })}</div>
      <div class="card"><h2>${esc(T('프로젝트별'))} <button class="tool" id="hideProj" style="float:right;padding:2px 8px;font-size:11px">${esc(hideProjects ? T('이름 보이기') : T('이름 가리기'))}</button></h2>${s.byProject.length ? bars(s.byProject, { label: (x) => proj(x.key) }) : `<p class="note">${esc(T('폴더 정보가 있는 기록이 없어요'))}</p>`}</div>
    </div>`);
    const hours = Array.from({ length: 24 }, (_, i) => T('{h}시', { h: i }));
    html.push(`<div class="split">
      <div class="col"><div class="card"><h2>${esc(T('추론 강도별'))}</h2>${efforts(s)}<p class="note">${esc(T('모델이 얼마나 오래 생각하고 답하게 했는지예요. 기록에 강도가 없는 응답은 표시 없음으로 모아요.'))}</p></div>
      <div class="card"><h2>${esc(T('시간대별'))}</h2>${columns(s.byHour, hours, 6)}</div>
      <div class="card"><h2>${esc(T('요일별'))}</h2>${columns(s.byWeekday, WEEK(), 1)}</div></div>
      <div class="card"><h2>${esc(T('많이 쓴 대화'))}</h2>${topList(s)}<p class="note">${esc(T('서브에이전트가 쓴 양은 일을 시킨 대화에 더해요. 대화 제목은 읽지 않아서 폴더 이름과 날짜로 보여 줘요.'))}</p></div>
    </div>`);
    const rows = [];
    if (s.peakDay) rows.push(`<span>${esc(T('가장 많이 쓴 날'))}</span><div>${esc(dateText(s.peakDay.day))} · ${fmt(s.peakDay.tokens)}</div>`);
    if (s.longestSession) rows.push(`<span>${esc(T('가장 오래 일한 대화'))}</span><div>${esc(NAMES[s.longestSession.agent] || '')} · ${proj(s.longestSession.project)} · ${esc(dur(s.longestSession.activeHours))} · ${fmt(s.longestSession.tokens)}</div>`);
    rows.push(`<span>${esc(T('캐시에서 읽음'))}</span><div>${fmt(t.cr)} (${Math.round((t.cr / (t.tokens || 1)) * 100)}%) · ${esc(T('캐시에 씀'))} ${fmt(t.cw)}</div>`);
    if (t.rs) rows.push(`<span>${esc(T('추론 토큰 (Codex)'))}</span><div>${fmt(t.rs)}</div>`);
    html.push(`<div class="card"><h2>${esc(T('기록'))}</h2><div class="rows">${rows.join('')}</div></div>`);
    if (s.bySrc.length) html.push(`<div class="card"><h2>${esc(T('Codex 실행 방식'))}</h2>${bars(s.bySrc, { color: () => COLORS.codex, label: (x) => esc(SRC[x.key] ? SRC[x.key]() : x.key) })}<p class="note">${esc(T('자동 실행은 다른 도구나 스크립트가 codex exec로 Codex를 대신 부른 경우예요.'))}</p></div>`);
    const when = meta && meta.scannedAt ? new Date(meta.scannedAt).toLocaleString(lang === 'en' ? 'en-US' : 'ko-KR') : '';
    html.push(`<p class="note">${esc(T('이 컴퓨터에 남은 Claude Code · Codex · Antigravity 기록에서 토큰 수 · 시각 · 모델 · 추론 강도 · 폴더 이름만 읽어 집계해요. 대화 내용은 읽지 않고, 어디로도 보내지 않아요. claude.ai 웹 · Claude 앱 · Cursor처럼 이 컴퓨터에 토큰 기록을 남기지 않는 사용은 빠져요. 총 토큰은 캐시에서 읽은 토큰까지 포함하고, 추이 · 에이전트 · 모델 · 프로젝트 · 추론 강도별 막대와 대화 순위는 기본으로 캐시 읽기를 뺀 값이에요. 캐시 읽기는 응답할 때마다 대화 전체를 다시 읽은 양이라 대화가 긴 에이전트일수록 크게 늘어나요.'))}${when ? ` ${esc(T('마지막 계산: {t}', { t: when }))}` : ''}</p>`);
    $('#main').innerHTML = html.join('');
    const hp = $('#hideProj');
    wireTrend();
    $('#cardCost').addEventListener('click', () => { cardCost = !cardCost; try { localStorage.setItem('ts.stats.cardCost', cardCost ? '1' : '0'); } catch {} render(s, meta); });
    $('#trendBy').addEventListener('click', () => { trendBy = trendBy === 'model' ? 'agent' : 'model'; try { localStorage.setItem('ts.stats.trendBy', trendBy); } catch {} render(s, meta); });
    $('#cacheMode').addEventListener('click', () => { withCache = !withCache; try { localStorage.setItem('ts.stats.withCache', withCache ? '1' : '0'); } catch {} render(s, meta); });
    if (hp) hp.addEventListener('click', () => { hideProjects = !hideProjects; try { localStorage.setItem('ts.stats.hideProjects', hideProjects ? '1' : '0'); } catch {} render(s, meta); });
  }

  let last = null;
  async function load(refresh) {
    $('#progress').textContent = refresh || !last ? T('기록 읽는 중…') : '';
    if (!last) showPlay();
    try {
      const r = await bridge.get({ days, refresh });
      hidePlay();
      last = r;
      $('#progress').textContent = '';
      render(r.summary, r);
    } catch (e) {
      hidePlay();
      $('#progress').textContent = T('통계를 계산하지 못했어요');
    }
  }
  // 주간 안내 배너의 '카드로 공유': 그 기간을 열고 다 읽으면 카드를 만든다 (고른 기간은 저장하지 않음)
  let pendingShare = 0;
  async function autoShare(d) {
    days = d; markTabs();
    pendingShare = d;
    await load(false);
    if (pendingShare === d && last && last.summary && days === d) { pendingShare = 0; $('#share').click(); }
  }
  const qShare = Number(new URLSearchParams(location.search).get('share'));
  const qs = new URLSearchParams(location.search).get('share');
  if (qShare === 7) autoShare(7); else load(false).then(() => { if (qs === 'year') yearCard(); });
  if (bridge.onShare) bridge.onShare((d) => { if (d === 7) autoShare(7); else if (d === 'year') yearCard(); });
})();
