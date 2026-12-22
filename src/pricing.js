// "API로 썼다면 얼마" 추정용 공개 단가 (표준 요금 · 100만 토큰당 달러). 2026-12-22에 확인
//  - Claude: https://platform.claude.com/docs/en/about-claude/pricing
//  - OpenAI: https://developers.openai.com/api/docs/pricing
// 여기 없는 모델은 추측하지 않고 금액에서 뺀다 (얼마나 빠졌는지는 화면에 보여 준다).
// 새 모델이 나오면 한 줄 추가하면 된다: 기록은 토큰 수만 저장하므로 다시 읽을 필요가 없다.

// [새 입력, 캐시 읽기, 출력]. 캐시 쓰기는 Claude 5분 · OpenAI 30분 = 입력의 1.25배, Claude 1시간 = 2배
const PRICES = {
  'claude-fable-5-2': [8, 0.2, 40], 'claude-fable-5-1': [10, 0.25, 50], 'claude-fable-5': [10, 1, 50],
  'claude-opus-5-6': [4, 0.2, 20], 'claude-opus-5-5': [4, 0.2, 20], 'claude-opus-5': [5, 0.5, 25],
  'claude-opus-4-8': [5, 0.5, 25], 'claude-opus-4-7': [5, 0.5, 25], 'claude-opus-4-6': [5, 0.5, 25], 'claude-opus-4-5': [5, 0.5, 25],
  'claude-opus-4-1': [15, 1.5, 75], 'claude-opus-4': [15, 1.5, 75],
  'claude-sonnet-5-6': [2, 0.1, 10], 'claude-sonnet-5-5': [2, 0.1, 10], 'claude-sonnet-5': [2, 0.2, 10],
  'claude-sonnet-4-6': [3, 0.3, 15], 'claude-sonnet-4-5': [3, 0.3, 15], 'claude-sonnet-4': [3, 0.3, 15],
  'claude-haiku-5-5': [0.1, 0.01, 0.5], 'claude-haiku-4-5': [1, 0.1, 5],
  'gpt-6.3-astra': [8, 0.4, 40], 'gpt-6.2-astra': [8, 0.4, 40], 'gpt-6-astra': [10, 1, 50],
  'gpt-6.2-sol': [2, 0.1, 10], 'gpt-6.1-sol': [2, 0.1, 10], 'gpt-6-sol': [2, 0.2, 10],
  'gpt-6.1-terra': [1, 0.05, 5], 'gpt-6-luna': [0.1, 0.01, 0.5],
  'gpt-5.6-sol': [5, 0.5, 30], 'gpt-5.6-terra': [2, 0.2, 12], 'gpt-5.6-luna': [0.2, 0.02, 1.2],
  'gpt-5.5': [5, 0.5, 30], 'gpt-5.4': [2.5, 0.25, 15], 'gpt-5.4-mini': [0.75, 0.075, 4.5], 'gpt-5.4-nano': [0.2, 0.02, 1.25],
  'gpt-5.3-codex': [1.75, 0.175, 14], 'gpt-5.2': [1.75, 0.175, 14], 'gpt-5.1': [1.25, 0.125, 10],
};
// 한 요청의 입력(캐시 포함)이 이만큼을 넘으면 그 요청 전체에 붙는 배율: [기준 토큰, 입력 쪽, 출력]
const LONG = { 'claude-haiku-5-5': [100000, 5, 5] };
for (const id of ['gpt-6.3-astra', 'gpt-6.2-astra', 'gpt-6-astra', 'gpt-6.2-sol', 'gpt-6.1-sol', 'gpt-6-sol', 'gpt-6.1-terra', 'gpt-6-luna', 'gpt-5.6-sol', 'gpt-5.6-terra', 'gpt-5.6-luna', 'gpt-5.5', 'gpt-5.4']) LONG[id] = [272000, 2, 1.5];
// Claude 빠른 모드: 표준의 2배
const FAST = new Set(['claude-fable-5-2', 'claude-opus-5-6', 'claude-opus-5-5', 'claude-opus-5']);

// 날짜 · 옵션 꼬리를 뗀 이름 (claude-haiku-4-5-20251001 · claude-opus-5[1m])
const baseId = (model) => String(model || '').replace(/\[.*$/, '').replace(/-\d{8}$/, '');
const isLong = (model, prompt) => { const l = LONG[baseId(model)]; return !!l && prompt > l[0]; };

// 토큰 묶음의 달러 값. 단가를 모르면 null. flags: L = 긴 입력, F = 빠른 모드
function costOf(model, r, flags = '') {
  const id = baseId(model), p = Object.hasOwn(PRICES, id) ? PRICES[id] : null;
  if (!p) return null;
  const long = flags.includes('L') && LONG[id];
  const fast = flags.includes('F') && FAST.has(id) ? 2 : 1;
  const w1 = Math.min(r.w1 || 0, r.cw);
  const input = (r.in + (r.cw - w1) * 1.25 + w1 * 2) * p[0] + r.cr * p[1];
  return ((input * (long ? long[1] : 1) + r.out * p[2] * (long ? long[2] : 1)) * fast) / 1e6;
}

module.exports = { PRICES, costOf, isLong, baseId };
