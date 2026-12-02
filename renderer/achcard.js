// 업적 공유 카드 (도트 스타일 PNG). 업적 토스트의 '카드로 공유'로 만든다.
// 도트 글꼴은 영문뿐이라 업적 이름 · 설명은 시스템 글꼴로 쓴다 (한국어 그대로).
(function () {
  const W = 640, H = 300, T = 2; // 1280 x 600 PNG
  const FONT = '-apple-system, "Apple SD Gothic Neo", "Malgun Gothic", "Segoe UI", system-ui, sans-serif';

  function lighten(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.round(v + (255 - v) * f);
    return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
  }
  const darker = (hex) => { const n = parseInt(hex.slice(1), 16); return `rgb(${Math.round(((n >> 16) & 255) * 0.65)},${Math.round(((n >> 8) & 255) * 0.65)},${Math.round((n & 255) * 0.65)})`; };

  // 폭에 맞춰 줄바꿈 (공백이 없는 긴 글은 글자 단위로)
  function wrap(ctx, text, max) {
    const lines = [];
    let cur = '';
    for (const word of String(text).split(/(\s+)/)) {
      const next = cur + word;
      if (ctx.measureText(next).width <= max || !cur.trim()) { cur = next; continue; }
      lines.push(cur.trim()); cur = word.trimStart();
    }
    if (cur.trim()) lines.push(cur.trim());
    return lines.flatMap((l) => {
      if (ctx.measureText(l).width <= max) return [l];
      const out = []; let s = '';
      for (const ch of l) { if (ctx.measureText(s + ch).width > max && s) { out.push(s); s = ch; } else s += ch; }
      if (s) out.push(s);
      return out;
    });
  }

  function renderAchCard(data, packs) {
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
    for (let i = 0; i < 40; i++) {
      const x = (i * 97) % W, y = (i * 53) % 60 + 6;
      sc.px(x, y, 1, 1, 'rgba(255,255,255,0.25)');
    }

    // 제목
    sc.text('ACHIEVEMENT UNLOCKED', 24, 22, '#FFD166', { s: 3, outline: '#0B0C16' });
    sc.text(`${data.got}/${data.total}`, W - 24, 26, '#F4F4F8', { s: 2, align: 'right' });

    // 왼쪽: 레벨이 가장 높은 용사
    const hero = data.hero;
    const hx = 24, hy = 64, box = 136;
    sc.px(hx, hy, box, box, '#232742');
    sc.px(hx + 2, hy + 2, box - 4, box - 4, '#2B3050');
    if (hero) {
      const skin = packs.find((k) => k.type === 'hero' && k.id === hero.skin && (!data.openPacks || data.openPacks.includes(`hero:${k.id}`)))
        || packs.find((k) => k.type === 'hero' && k.id === 'knight');
      const pal = { o: '#171522', w: '#FFF1DC', s: '#F3CFA6', ...(skin ? skin.palette : {}), c: hero.color, C: darker(hero.color) };
      const ox = hx + 8, oy = hy + 8;
      if (skin) {
        if (skin.hires) { sc.blitHi(skin.grid, ox, oy, pal, 10); sc.dotsHi((skin.faces && skin.faces.fight) || [], ox, oy, pal, 10, skin.grid.length); } else {
          sc.blit(skin.grid, ox, oy, pal, 10);
          sc.dots([[6, 7, 'o'], [6, 8, 'o'], [9, 7, 'o'], [9, 8, 'o'], [4, 8, '#FF9DA7'], [10, 8, '#FF9DA7'], [7, 9, 'o'], [8, 9, 'o']].filter(([, y]) => !(skin.faceNoMouth && y === 9)), ox, oy, pal, 10);
        }
      }
      sc.text(`LV${hero.level}`, hx + box / 2, hy + box + 10, lighten(hero.color, 0.2), { s: 2, align: 'center' });
    }

    // 오른쪽: 아이콘 · 업적 이름 · 설명
    const tx = hx + box + 28, maxW = W - 24 - tx;
    ctx.textBaseline = 'top';
    ctx.font = `${44 * T}px ${FONT}`;
    ctx.fillText(data.icon || '🏆', tx * T, 66 * T);
    ctx.fillStyle = '#F4F4F8';
    ctx.font = `bold ${30 * T}px ${FONT}`;
    let y = 124;
    for (const line of wrap(ctx, data.name, maxW * T).slice(0, 2)) { ctx.fillText(line, tx * T, y * T); y += 38; }
    ctx.fillStyle = '#A1A1AA';
    ctx.font = `${16 * T}px ${FONT}`;
    y += 4;
    for (const line of wrap(ctx, data.desc, maxW * T).slice(0, 3)) { ctx.fillText(line, tx * T, y * T); y += 22; }

    // 아래: 워터마크
    const fy = H - 26;
    for (let x = 20; x < W - 20; x += 5) sc.px(x, fy - 10, 2, 1, 'rgba(255,255,255,0.10)');
    sc.text('TOKEN-SLAYER.VERCEL.APP', 24, fy, '#8A8FA8', { s: 2 });
    sc.text('TOKEN SLAYER', W - 24, fy + 3, '#4B4F6A', { s: 1, align: 'right' });

    return canvas.toDataURL('image/png');
  }

  window.renderAchCard = renderAchCard;
})();
