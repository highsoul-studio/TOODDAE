// お知らせ (時間付きの予定のリマインダー) の設定と、その出し方。
// 出し方は 3 つ: 画面のバナー (このアプリの中に大きく出る) / OS の通知 / 音。設定はブラウザごとに localStorage へ置く (Set の「お知らせ」とベルのボタンが同じ値を読む)。
import { t, escapeHtml as esc } from '/i18n.js';
import * as ui from '/ui.js';

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const permitted = () => globalThis.Notification?.permission === 'granted';

export const LEADS = [5, 10, 15, 30]; // 何分前から知らせるか
export const STYLES = ['banner', 'corner', 'modal']; // 画面のどこに出すか: 上の帯 / 右下のカード / 中央のダイアログ
export const KEYS = { on: 'notify', banner: 'notifyBanner', system: 'notifySystem', sound: 'notifySound', lead: 'notifyLead', style: 'notifyStyle' };

// 既定: お知らせ ON・画面に出す (上の帯)・音 OFF・10 分前。OS の通知は、すでに許可済みのブラウザだけ既定で ON (以前ベルを ON にしていた人の動きを変えない)
export function prefs() {
  const lead = Number(read(KEYS.lead)), style = read(KEYS.style);
  return {
    on: read(KEYS.on) !== '0',
    banner: read(KEYS.banner) !== '0',
    system: (read(KEYS.system) ?? (permitted() ? '1' : '0')) === '1' && permitted(),
    sound: read(KEYS.sound) === '1',
    lead: LEADS.includes(lead) ? lead : 10,
    style: STYLES.includes(style) ? style : 'banner',
  };
}
export function setPref(name, value) {
  write(KEYS[name], name === 'lead' || name === 'style' ? String(value) : value ? '1' : '0');
  dispatchEvent(new CustomEvent('tooddae-notify-prefs'));
}
// OS の通知は許可が要る。許可されなければ false (設定は OFF のまま)
export async function enableSystem() {
  if (!globalThis.Notification) return 'unsupported';
  if (!permitted() && (await Notification.requestPermission()) !== 'granted') return 'denied';
  setPref('system', true);
  return 'ok';
}
// 項目ごとの印 (🔔 modal 5m → 'modal 5m')。style / lead は、無ければ null (= Set の既定に従う)
export function parseOwn(mark) {
  const m = String(mark ?? '').match(/^(banner|corner|modal|off)?\s*(?:(\d{1,2})m)?$/);
  return { style: m?.[1] ?? null, lead: m?.[2] == null ? null : Number(m[2]) };
}
// 一覧のチップに出す短い説明 (「画面中央 · 5 分前」「知らせない」)
export function ownLabel(mark) {
  const own = parseOwn(mark);
  if (own.style === 'off') return t('remind.style.off');
  return [own.style ? t(`remind.style.${own.style}`) : '', own.lead == null ? '' : own.lead ? t('remind.lead.n', { n: own.lead }) : t('remind.lead.at')].filter(Boolean).join(' · ');
}

// ---------- 画面に出す (同じカードを、出し方ごとの置き場へ入れる) ----------
const MAX_CARDS = 4;
let modal = null; // 中央のダイアログ (必要になったときに作る)
function modalHost() {
  if (modal?.isConnected) return modal.querySelector('.alert-modal__list');
  modal = document.createElement('dialog');
  modal.className = 'alert-modal';
  modal.dataset.testid = 'alert-modal';
  modal.setAttribute('aria-labelledby', 'alert-modal-h');
  modal.innerHTML = `<h2 id="alert-modal-h" class="alert-modal__h">${esc(t('notif.region'))}</h2><div class="alert-modal__list" data-testid="alert-modal-list"></div><div class="alert-modal__foot"><button type="button" class="btn btn--ghost" data-testid="alert-modal-close">${esc(t('btn.close'))}</button></div>`;
  const close = () => { ui.unmountMascots(modal); modal.close(); modal.remove(); modal = null; };
  modal.oncancel = (event) => { event.preventDefault(); close(); }; // Esc = 全部閉じる
  modal.querySelector('[data-testid="alert-modal-close"]').onclick = close;
  document.body.append(modal);
  return modal.querySelector('.alert-modal__list');
}
// 中央のダイアログは、ほかのダイアログ (入力中かもしれない) の上には重ねない。そのときだけ右下のカードで出す
const hostFor = (style) => (style === 'modal' ? (document.querySelector('dialog[open]:not(.alert-modal)') ? document.querySelector('#alerts-corner') : modalHost()) : document.querySelector(style === 'corner' ? '#alerts-corner' : '#alerts'));
const cards = () => [...document.querySelectorAll('[data-testid="alert"]')];
function drop(el) {
  ui.unmountMascots(el);
  el.remove();
  if (modal && !modal.querySelector('[data-testid="alert"]')) { modal.close(); modal.remove(); modal = null; } // 最後の 1 枚を片付けたら、ダイアログも閉じる
}
const dismiss = (key) => { for (const el of cards()) if (el.dataset.key === key) drop(el); };
// 今も有効な予定のカードだけを残す (Set の「テスト」のカードは予定ではないので触らない)
export function keepOnly(keys) { for (const el of cards()) if (!keys.has(el.dataset.key) && !el.dataset.key.startsWith('test-')) drop(el); }
// onDone があれば「完了」ボタンを出す (押すとその予定を完了にして閉じる)。style = banner (既定) / corner / modal
export function showBanner({ key, title, body, onDone, style = 'banner' }) {
  dismiss(key);
  const box = hostFor(style);
  if (!box) return null;
  const el = document.createElement('div');
  el.className = 'alert';
  el.dataset.testid = 'alert';
  el.dataset.key = key;
  el.dataset.style = box.id === 'alerts-corner' ? 'corner' : box.id === 'alerts' ? 'banner' : 'modal';
  el.setAttribute('role', 'alert');
  el.innerHTML = `${ui.badge('notice', 44)}<div class="alert__body"><strong class="alert__title" data-testid="alert-title">${esc(title)}</strong><span class="alert__text" data-testid="alert-text">${esc(body)}</span></div><div class="alert__actions">${onDone ? `<button type="button" class="btn btn--primary btn--sm" data-testid="alert-done">${ui.icon('check')}<span>${esc(t('notif.done'))}</span></button>` : ''}<button type="button" class="icon-btn" data-testid="alert-close" aria-label="${esc(t('notif.close'))}" title="${esc(t('notif.close'))}">${ui.icon('x')}</button></div>`;
  el.querySelector('[data-testid="alert-close"]').onclick = () => drop(el);
  const done = el.querySelector('[data-testid="alert-done"]');
  if (done) done.onclick = () => { drop(el); onDone(); };
  box.prepend(el);
  while (box.children.length > MAX_CARDS) drop(box.lastElementChild);
  ui.mountMascots(el);
  if (el.dataset.style === 'modal' && !modal.open) modal.showModal();
  return el;
}

// ---------- 音 (2 音のチャイム。音源ファイルは持たず、その場で鳴らす) ----------
let audio = null;
export function chime() {
  try {
    const Ctx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Ctx) return;
    audio ??= new Ctx();
    if (audio.state === 'suspended') audio.resume().catch(() => {}); // まだ一度も操作していないタブでは鳴らせない (ブラウザの制限)
    const t0 = audio.currentTime;
    for (const [i, hz] of [880, 1174.66].entries()) {
      const osc = audio.createOscillator(), gain = audio.createGain(), at = t0 + i * 0.17;
      osc.type = 'sine';
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.14, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      osc.connect(gain).connect(audio.destination);
      osc.start(at);
      osc.stop(at + 0.55);
    }
  } catch {}
}

// 設定に従って知らせる。style = その項目だけの出し方 (無ければ Set の既定。項目に指定があれば、「画面に出す」が OFF でも出す)。
// 戻り値 = 実際に使った出し方 (何も出さなかったら空)
export function remind({ key, title, body, onDone, style = null }) {
  const p = prefs(), used = [];
  if ((style || p.banner) && showBanner({ key, title, body, onDone, style: style ?? p.style })) used.push(style ?? p.style);
  if (p.system) { try { new Notification(title, { body, tag: key }); used.push('system'); } catch {} }
  if (p.sound) { chime(); used.push('sound'); }
  return used;
}
