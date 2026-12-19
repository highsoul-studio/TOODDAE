// はじめての人向けの案内 (ツアー)。実際の画面の部品を 1 つずつ照らし、そばに短い説明を出す。
// 初回だけ自動で始まり (app.js)、Set の「ヘルプ」からいつでも見直せる。見終えた・スキップしたことは localStorage に残す。
import { t, escapeHtml as esc } from '/i18n.js';
import * as ui from '/ui.js';

const KEY = 'tour';
const markSeen = () => { try { localStorage.setItem(KEY, 'done'); } catch {} };
export const seen = () => { try { return localStorage.getItem(KEY) === 'done'; } catch { return true; } };

// target: 照らす部品 (無ければ画面中央のカードだけ)。optional: 部品が無い環境 (AI 機能なし等) ではその手順を飛ばす
const STEPS = [
  { id: 'welcome', mascot: 'welcome' },
  { id: 'quick', target: '#quick' },
  { id: 'tasks', target: '#tasks' },
  { id: 'routine', target: '#routine' },
  { id: 'dayline', target: '#dl-wrap' },
  { id: 'side', target: '#side' },
  { id: 'assistant', target: '[data-testid="assistant-launch"]', optional: true },
  { id: 'bell', target: '#bell' },
  { id: 'nav', target: '#pages', mascot: 'success' },
];
const PAD = 6; // 照らす枠を、部品より少し外へ広げる
const GAP = 12; // 枠とカードの間
const EDGE = 16; // カードと画面の端の間

let active = null; // 表示中のツアー (二重に開かない)

const visible = (el) => !!el && el.getClientRects().length > 0;
const ready = () => new Promise((resolve) => {
  const started = performance.now();
  (function wait() {
    // Do の一覧が見えるまで (最大 3 秒)。ほかのページから来たときは、一覧はもう描かれているが Do がまだ隠れている。
    // 隠れたまま進むと、部品が見えない手順が省かれてしまう。見えないままなら、中央のカードだけで案内する
    const tasks = document.querySelector('#tasks');
    if ((tasks?.childElementCount && visible(tasks)) || performance.now() - started > 3000) return resolve();
    requestAnimationFrame(wait);
  })();
});

export async function startTour({ force = false } = {}) {
  if (active || (!force && seen()) || document.querySelector('dialog[open]')) return false;
  active = true;
  if (location.hash && location.hash !== '#/do') location.hash = '#/do'; // 案内する部品は Do と上部のバーにある
  await ready();
  const steps = STEPS.filter((step) => !step.target || visible(document.querySelector(step.target)) || !step.optional);
  const dialog = document.createElement('dialog');
  dialog.className = 'tour';
  dialog.dataset.testid = 'tour';
  dialog.setAttribute('aria-labelledby', 'tour-title');
  dialog.innerHTML = `<div class="tour__hole" data-testid="tour-hole" aria-hidden="true"></div><div class="tour__card" data-testid="tour-card"><div class="tour__mascot"></div><div class="tour__text" aria-live="polite"><span class="tour__count" data-testid="tour-count"></span><h2 id="tour-title" data-testid="tour-title"></h2><p data-testid="tour-body"></p></div><div class="tour__foot"><button type="button" class="btn btn--ghost btn--sm" data-testid="tour-skip">${esc(t('tour.skip'))}</button><span class="grow"></span><button type="button" class="btn btn--sm" data-testid="tour-back">${esc(t('tour.back'))}</button><button type="button" class="btn btn--primary btn--sm" data-testid="tour-next"></button></div></div>`;
  document.body.append(dialog);
  const hole = dialog.querySelector('.tour__hole'), card = dialog.querySelector('.tour__card'), mascot = dialog.querySelector('.tour__mascot');
  const back = dialog.querySelector('[data-testid="tour-back"]'), next = dialog.querySelector('[data-testid="tour-next"]');
  let index = 0;

  // 枠 (照らす場所) とカードの位置を決める。部品は再描画で入れ替わるので、毎回探し直す
  function place() {
    const step = steps[index], el = step.target ? document.querySelector(step.target) : null;
    const vw = innerWidth, vh = innerHeight, cw = card.offsetWidth, ch = card.offsetHeight;
    if (!visible(el)) {
      Object.assign(hole.style, { left: `${vw / 2}px`, top: `${vh / 2}px`, width: '0px', height: '0px' });
      Object.assign(card.style, { left: `${Math.max(EDGE, (vw - cw) / 2)}px`, top: `${Math.max(EDGE, (vh - ch) / 2)}px` });
      return;
    }
    const r = el.getBoundingClientRect();
    const box = { left: Math.max(4, r.left - PAD), top: Math.max(4, r.top - PAD), right: Math.min(vw - 4, r.right + PAD), bottom: Math.min(vh - 4, r.bottom + PAD) };
    Object.assign(hole.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${Math.max(0, box.right - box.left)}px`, height: `${Math.max(0, box.bottom - box.top)}px` });
    const clampX = (x) => Math.min(Math.max(EDGE, x), vw - cw - EDGE), clampY = (y) => Math.min(Math.max(EDGE, y), vh - ch - EDGE);
    // 下 → 上 → 右 → 左 の順に、入る場所へ。どこにも入らない (部品が画面いっぱい) なら、下端に重ねる
    let left, top;
    if (box.bottom + GAP + ch <= vh - EDGE) { left = clampX(box.left); top = box.bottom + GAP; }
    else if (box.top - GAP - ch >= EDGE) { left = clampX(box.left); top = box.top - GAP - ch; }
    else if (box.right + GAP + cw <= vw - EDGE) { left = box.right + GAP; top = clampY(box.top); }
    else if (box.left - GAP - cw >= EDGE) { left = box.left - GAP - cw; top = clampY(box.top); }
    else { left = clampX((vw - cw) / 2); top = vh - ch - EDGE; }
    Object.assign(card.style, { left: `${left}px`, top: `${top}px` });
  }

  function show(i) {
    index = Math.min(Math.max(0, i), steps.length - 1);
    const step = steps[index], last = index === steps.length - 1;
    dialog.dataset.step = step.id;
    dialog.querySelector('[data-testid="tour-count"]').textContent = t('tour.step', { n: index + 1, total: steps.length });
    dialog.querySelector('[data-testid="tour-title"]').textContent = t(`tour.${step.id}.title`);
    dialog.querySelector('[data-testid="tour-body"]').textContent = t(`tour.${step.id}.body`);
    ui.unmountMascots(mascot);
    mascot.innerHTML = step.mascot ? ui.badge(step.mascot, 64) : '';
    mascot.hidden = !step.mascot;
    ui.mountMascots(mascot);
    back.hidden = index === 0;
    next.textContent = t(last ? 'tour.done' : 'tour.next');
    const el = step.target ? document.querySelector(step.target) : null;
    if (visible(el)) el.scrollIntoView({ block: 'center', inline: 'nearest' }); // 画面の外にある部品は、先に見える位置へ
    else scrollTo(0, 0);
    place();
    next.focus({ preventScroll: true });
  }

  const follow = setInterval(place, 400); // 再描画・スクロール・幅の変化に追従する
  const onResize = () => place();
  function finish() {
    if (!active) return;
    active = null;
    markSeen();
    clearInterval(follow);
    removeEventListener('resize', onResize);
    removeEventListener('scroll', onResize, true);
    ui.unmountMascots(dialog);
    dialog.close();
    dialog.remove();
    scrollTo(0, 0);
  }
  addEventListener('resize', onResize);
  addEventListener('scroll', onResize, true);
  dialog.querySelector('[data-testid="tour-skip"]').onclick = finish;
  back.onclick = () => show(index - 1);
  next.onclick = () => (index === steps.length - 1 ? finish() : show(index + 1));
  dialog.oncancel = (event) => { event.preventDefault(); finish(); }; // Esc = スキップ
  dialog.onkeydown = (event) => {
    if (event.key === 'ArrowRight') { event.preventDefault(); next.click(); }
    else if (event.key === 'ArrowLeft' && index > 0) { event.preventDefault(); show(index - 1); }
  };
  dialog.showModal();
  show(0);
  return true;
}
