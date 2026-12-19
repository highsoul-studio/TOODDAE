// 使い方ツアー・お知らせのバナー・Set のセクション。セレクタと DOM の計測はここだけに置く。
export class GuidePage {
  constructor(page) { this.page = page; }
  get tour() { return this.page.getByTestId('tour'); }
  get tourTitle() { return this.page.getByTestId('tour-title'); }
  get tourCount() { return this.page.getByTestId('tour-count'); }
  get tourNext() { return this.page.getByTestId('tour-next'); }
  get tourBack() { return this.page.getByTestId('tour-back'); }
  get tourSkip() { return this.page.getByTestId('tour-skip'); }
  get alerts() { return this.page.getByTestId('alert'); }
  alertPart(name) { return this.page.getByTestId(`alert-${name}`); }
  // 既定の「ツアーは見終えた」(fixtures.js) を、このタブの最初の表示のときだけ外す。見終えたあとの再読み込みでは外さない
  firstRun() {
    // 共通の fixture は読み込みのたびに「ツアーは見た」を入れる。ここではアプリ自身が書いた値だけを sessionStorage に写し、
    // 読み込みのたびに本当の状態へ戻す (再読み込みをはさんでも「初回」のまま。見終えたあとは開かない)
    return this.page.addInitScript(() => {
      try {
        if (sessionStorage.getItem('guide-tour') === 'done') localStorage.setItem('tour', 'done'); else localStorage.removeItem('tour');
        const set = Storage.prototype.setItem;
        Storage.prototype.setItem = function (key, value) {
          if (this === localStorage && key === 'tour') set.call(sessionStorage, 'guide-tour', value);
          return set.call(this, key, value);
        };
      } catch {}
    });
  }
  // 1 つ目の一覧の応答を、2 つ目の応答が届き終わるまで止める (順番を運任せにしない)
  async overtakeFirstState() {
    let count = 0, done = false;
    await this.page.route('**/api/state', async (route) => {
      const first = ++count === 1;
      const second = first && this.page.waitForResponse((r) => new URL(r.url()).pathname === '/api/state').then((r) => r.finished());
      const response = await route.fetch();
      if (first) { await second; done = true; }
      await route.fulfill({ response });
    });
    return { overtaken: () => done && count >= 2 };
  }
  tourSeen() { return this.page.evaluate(() => localStorage.getItem('tour')); }
  // 照らす枠が、その手順の部品を (画面に見えている範囲で) 囲んでいるか・カードが画面の中にあるか・カードが枠に重なっていないか
  tourGeometry(selector) {
    return this.page.evaluate((target) => {
      const rect = (el) => el.getBoundingClientRect();
      const hole = rect(document.querySelector('[data-testid="tour-hole"]')), card = rect(document.querySelector('[data-testid="tour-card"]')), el = rect(document.querySelector(target));
      const clip = { left: Math.max(0, el.left), top: Math.max(0, el.top), right: Math.min(innerWidth, el.right), bottom: Math.min(innerHeight, el.bottom) };
      const overlap = Math.max(0, Math.min(hole.right, card.right) - Math.max(hole.left, card.left)) * Math.max(0, Math.min(hole.bottom, card.bottom) - Math.max(hole.top, card.top));
      return {
        surrounds: hole.left <= clip.left + 1 && hole.top <= clip.top + 1 && hole.right >= clip.right - 1 && hole.bottom >= clip.bottom - 1,
        cardInside: card.left >= 0 && card.top >= 0 && card.right <= innerWidth + 1 && card.bottom <= innerHeight + 1,
        overlap,
        cardArea: card.width * card.height,
      };
    }, selector);
  }
  // 枠とカードは位置の変化をアニメーションする。動きが止まってから測る
  async settleTour() {
    await this.page.evaluate(() => Promise.all(['tour-hole', 'tour-card'].flatMap((id) => document.querySelector(`[data-testid="${id}"]`).getAnimations().map((animation) => animation.finished.catch(() => {})))));
  }
  setNavItem(id) { return this.page.getByTestId(`set-nav-${id}`); }
  setSection(id) { return this.page.getByTestId(`${id}-section`); }
  setNavIds() { return this.page.getByTestId('set-nav').locator('[data-nav]').evaluateAll((items) => items.map((item) => item.dataset.nav)); }
  storage(key) { return this.page.evaluate((name) => localStorage.getItem(name), key); }
  assistantLog() {
    return this.page.getByTestId('assistant-log').evaluate((log) => [...log.children].filter((el) => !el.hidden).map((el) => `${el.dataset.testid}:${el.textContent.trim().slice(0, 40)}`));
  }
}
