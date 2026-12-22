// 연말 결산 카드 (도트 스타일 PNG). 통계 창의 '결산 카드'로 그해 기록을 한 장에 담는다.
// 프로젝트 이름 · 세션 시간대는 넣지 않는다 (회사 프로젝트명이 퍼지지 않게).
(function () {
  const W = 640, H = 420, T = 2; // 1280 x 840 PNG
  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const LEVELS = ['#23263F', '#4B4420', '#8A7426', '#C9A42E', '#FFD166'];

  const compact = (n) => {
    n = Number(n) || 0;
    for (const [v, u] of [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]) if (n >= v) return `${(n / v).toFixed(n / v >= 100 ? 0 : 1).replace(/\.0$/, '')}${u}`;
    return String(Math.round(n));
  };
  const dk = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  function lighten(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.round(v + (255 - v) * f);
    return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
  }
  const darker = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgb(${Math.round(((n >> 16) & 255) * 0.65)},${Math.round(((n >> 8) & 255) * 0.65)},${Math.round((n & 255) * 0.65)})`; };

  // 칭호: 한 해 동안 쓴 토큰(캐시 읽기 포함)으로 정하는 등급과, 가장 많이 쓴 시간대로 정하는 별명
  function rank(tokens) {
    const R = [[1e10, 'MYTHIC SLAYER', '#FF6BD6'], [1e9, 'LEGEND', '#FF9F1C'], [1e8, 'CHAMPION', '#FFD166'], [1e7, 'KNIGHT', '#8FD3FF'], [0, 'APPRENTICE', '#A1A1AA']];
    return R.find(([v]) => tokens >= v);
  }
  function persona(h) {
    if (h >= 22 || h < 5) return 'NIGHT OWL';
    if (h < 10) return 'EARLY BIRD';
    if (h < 18) return 'DAY WARRIOR';
    return 'AFTER HOURS';
  }

  function renderYearCard(data, packs) {
    const canvas = document.createElement('canvas');
    const sc = new window.Scene(canvas);
    canvas.width = W * T;
    canvas.height = H * T;
    sc.T = T;
    sc.w = W;
    sc.h = H;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;

    sc.frameBox(0, 0, W, H);
    // 위쪽에 흩날리는 눈
    for (let i = 0; i < 70; i++) {
      const x = (i * 97 + 13) % (W - 8) + 4, y = (i * 53) % 52 + 6;
      sc.px(x, y, i % 5 ? 1 : 2, i % 5 ? 1 : 2, `rgba(255,255,255,${i % 3 ? 0.22 : 0.45})`);
    }

    // 제목
    sc.text(`MY ${data.year}`, 24, 18, '#FFD166', { s: 4, outline: '#0B0C16' });
    sc.text('IN TOKENS', 24 + sc.textWidth(`MY ${data.year}`, 4) + 12, 26, '#F4F4F8', { s: 2 });
    sc.text('TOKEN SLAYER  YEAR IN REVIEW', W - 24, 20, '#8A8FA8', { s: 1, align: 'right' });

    // 왼쪽: 총 토큰 · 기본 숫자
    sc.text('TOTAL TOKENS', 24, 54, '#8A8FA8', { s: 1 });
    sc.text(compact(data.tokens), 24, 66, '#FFD166', { s: 6, outline: '#0B0C16' });
    if (data.noCache != null) sc.text(`EXCL. CACHE READS ${compact(data.noCache)}`, 24, 100, '#8A8FA8', { s: 1 });
    const pd = data.peakDay;
    const left = [
      ['ACTIVE DAYS', `${data.activeDays}/${data.elapsed}`],
      ['BEST STREAK', `${data.longest} DAYS`],
      ['BUSIEST DAY', pd ? `${pd.day.slice(5).replace('-', '.')}  ${compact(pd.tokens)}` : '-'],
      ['SESSIONS', String(data.sessions)],
    ];
    left.forEach(([k, v], i) => {
      const y = 120 + i * 18;
      sc.text(k, 24, y, '#8A8FA8', { s: 2 });
      sc.text(v, 236, y, '#F4F4F8', { s: 2, align: 'right' });
    });

    // 가운데: 주로 쓴 에이전트 · 모델 · 시간대 · 요일 · 업적
    const mx = 264, mw = 236;
    const top = (data.agents || [])[0];
    const model = data.model;
    let mname = model ? String(model.name).toUpperCase() : '-';
    while (mname.length > 4 && sc.textWidth(mname, 2) > mw) mname = mname.slice(0, -1);
    const mid = [
      ['TOP AGENT', top ? top.name : '-', top ? lighten(top.color, 0.2) : '#F4F4F8'],
      ['TOP MODEL', mname, '#F4F4F8'],
      ['PEAK HOUR', `${String(data.peakHour).padStart(2, '0')}:00  ${DOW[data.weekday] || ''}`, '#F4F4F8'],
      ...(data.achievements ? [['ACHIEVEMENTS', `${data.achievements.got}/${data.achievements.total}`, '#F4F4F8']] : []),
      ...(data.cost ? [['API VALUE  EST.', `$${Math.round(data.cost).toLocaleString('en-US')}`, '#FFD166']] : []),
    ];
    mid.forEach(([k, v, c], i) => {
      const y = 54 + i * 30;
      sc.text(k, mx, y, '#6B6F86', { s: 1 });
      sc.text(v, mx, y + 10, c, { s: 2 });
    });

    // 오른쪽: 가장 많이 쓴 에이전트의 용사 + 칭호
    const hero = data.hero;
    const hx = W - 112, hy = 52, box = 88;
    sc.px(hx, hy, box, box, '#232742');
    sc.px(hx + 2, hy + 2, box - 4, box - 4, '#2B3050');
    if (hero) {
      const skin = packs.find((k) => k.type === 'hero' && k.id === hero.skin && (!data.openPacks || data.openPacks.includes(`hero:${k.id}`)))
        || packs.find((k) => k.type === 'hero' && k.id === 'knight');
      const pal = { o: '#171522', w: '#FFF1DC', s: '#F3CFA6', ...(skin ? skin.palette : {}), c: hero.color, C: darker(hero.color) };
      const ox = hx + 8, oy = hy + 8, z = 6;
      if (skin) {
        if (skin.hires) { sc.blitHi(skin.grid, ox, oy, pal, z); sc.dotsHi((skin.faces && skin.faces.fight) || [], ox, oy, pal, z, skin.grid.length); } else {
          sc.blit(skin.grid, ox, oy, pal, z);
          sc.dots([[6, 7, 'o'], [6, 8, 'o'], [9, 7, 'o'], [9, 8, 'o'], [4, 8, '#FF9DA7'], [10, 8, '#FF9DA7'], [7, 9, 'o'], [8, 9, 'o']].filter(([, y]) => !(skin.faceNoMouth && y === 9)), ox, oy, pal, z);
        }
      }
    }
    const [, rname, rcolor] = rank(data.tokens);
    sc.text(rname, hx + box / 2, hy + box + 10, rcolor, { s: 2, align: 'center', outline: '#0B0C16' });
    sc.text(persona(data.peakHour), hx + box / 2, hy + box + 30, '#8A8FA8', { s: 1, align: 'center' });

    // 아래: 1월 1일 ~ 12월 31일 히트맵 (진하기는 쓴 날들 안에서의 순위). 아직 안 온 날은 어둡게
    for (let x = 20; x < W - 20; x += 5) sc.px(x, 226, 2, 1, 'rgba(255,255,255,0.10)');
    const vals = (data.heat && data.heat.values) || {};
    const nz = Object.values(vals).filter((v) => v > 0).sort((a, b) => a - b);
    const q = (p) => (nz.length ? nz[Math.min(nz.length - 1, Math.floor(p * nz.length))] : 0);
    const cut = [q(0.25), q(0.5), q(0.75)];
    const level = (v) => (v <= 0 ? 0 : v < cut[0] ? 1 : v < cut[1] ? 2 : v < cut[2] ? 3 : 4);
    const first = new Date(data.year, 0, 1), last = new Date(data.year, 11, 31);
    const start = new Date(first); start.setDate(start.getDate() - start.getDay());
    const step = 10, cell = 8, weeks = Math.ceil(((last - start) / 86400e3 + 1) / 7);
    const hx0 = Math.round((W - weeks * step) / 2) + 12, hy0 = 258;
    DOW.forEach((d, i) => { if (i % 2) sc.text(d, hx0 - 28, hy0 + i * step + 1, '#6B6F86', { s: 1 }); });
    for (let d = new Date(start), c = 0; d <= last; c++) {
      for (let w = 0; w < 7; w++, d.setDate(d.getDate() + 1)) {
        if (d < first || d > last) continue;
        const x = hx0 + c * step, y = hy0 + w * step;
        if (d.getDate() === 1) sc.text(MONTHS[d.getMonth()], x, hy0 - 12, '#8A8FA8', { s: 1 });
        const key = dk(d);
        if (key > data.today) { sc.px(x, y, cell, cell, 'rgba(255,255,255,0.03)'); continue; }
        const lv = level(vals[key] || 0);
        sc.px(x, y, cell, cell, LEVELS[lv]);
        if (lv) sc.px(x, y, cell, 1, 'rgba(255,255,255,0.25)');
      }
    }

    // 한 줄 인사
    sc.text(`${data.activeDays} DAYS OF SLAYING - SEE YOU IN ${data.year + 1}!`, W / 2, 348, '#FFD166', { s: 2, align: 'center', outline: '#0B0C16' });

    // 아래: 범례 · 워터마크
    const fy = H - 18;
    sc.text('LESS', W - 24 - 5 * 12 - 34, fy, '#6B6F86', { s: 1, align: 'right' });
    LEVELS.forEach((c, i) => sc.px(W - 24 - 5 * 12 - 28 + i * 12, fy - 1, 9, 9, c));
    sc.text('MORE', W - 24, fy, '#6B6F86', { s: 1, align: 'right' });
    sc.text('TOKEN-SLAYER.VERCEL.APP', 24, fy, '#8A8FA8', { s: 1 });

    return canvas.toDataURL('image/png');
  }

  window.renderYearCard = renderYearCard;
})();
