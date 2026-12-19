import { expect } from '@playwright/test';
import { PagesPage } from './pages.page.js';

// Write の一覧: セクション (まとまり)・毎日のノートの設定・編集ボタンの色・自動保存と通知の重なり
export class WriteNotesPage extends PagesPage {
  get sectionChips() { return this.page.getByTestId('note-section'); }
  sectionChip(name) { return this.sectionChips.and(this.page.locator(`[data-section="${name}"]`)); }
  get sectionAll() { return this.page.getByTestId('note-section-all'); }
  get sectionAdd() { return this.page.getByTestId('note-section-add'); }
  get sectionEdit() { return this.page.getByTestId('note-section-edit'); }
  get sectionDialog() { return this.page.getByTestId('note-section-dialog'); }
  get sectionName() { return this.page.getByTestId('note-section-name'); }
  get sectionSubmit() { return this.page.getByTestId('note-section-submit'); }
  get sectionDelete() { return this.page.getByTestId('note-section-delete'); }
  get sectionError() { return this.page.getByTestId('note-section-error'); }
  get sectionButton() { return this.page.getByTestId('write-section'); }
  get noteBadges() { return this.page.getByTestId('note-link-section'); }
  get notesEmpty() { return this.page.getByTestId('notes-empty'); }
  get editAction() { return this.page.getByTestId('write-edit'); }
  get dailyToggle() { return this.page.getByTestId('write-daily'); }
  // バッジと、同じカードの題名・本文の抜粋が重なる面積の合計 (0 = 重なりなし)
  badgeOverlap() {
    return this.noteBadges.first().evaluate((badge) => {
      const b = badge.getBoundingClientRect();
      return [...badge.parentElement.children].filter((el) => el !== badge).reduce((sum, el) => {
        const r = el.getBoundingClientRect();
        return sum + Math.max(0, Math.min(b.right, r.right) - Math.max(b.left, r.left)) * Math.max(0, Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top));
      }, 0);
    });
  }
  sectionNames() { return this.sectionChips.evaluateAll((chips) => chips.map((chip) => chip.dataset.section)); }

  async addSection(name) {
    await this.sectionAdd.click();
    await this.sectionName.fill(name);
    await this.sectionSubmit.click();
    await expect(this.sectionChip(name)).toBeVisible();
  }
  // 今のノートを、ツールバーのボタンからセクションへ入れる
  async assignCurrent(name) {
    await this.sectionButton.click();
    await this.page.getByTestId('popover').getByRole('option', { name, exact: true }).click();
    await expect(this.sectionButton).toHaveText(name);
  }
  // この画面を通さずに名前を変え、Do の AI が終わったときと同じ合図を送る
  async renameSectionElsewhere(name, to) {
    const response = await this.apiPost('/api/write/section', { op: 'rename', name, to });
    expect(response.status()).toBe(200);
    await this.page.evaluate(() => dispatchEvent(new CustomEvent('tooddae-write-prefs')));
  }
  // ファイルを作ってから開き直す (一覧に実在のノートを並べるため)
  async seedNote(date, text) {
    this.vault.write(`Write/${date}.md`, text);
    await this.vault.settle();
  }
  go(route) { return this.page.getByTestId(`nav-${route}`).click(); }

  // 編集ボタンの背景と、ハイライト (--accent) の実際の色
  editColours() {
    return this.editAction.evaluate((button) => {
      const probe = document.createElement('i');
      probe.style.background = 'var(--accent)';
      document.body.append(probe);
      const accent = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { button: getComputedStyle(button).backgroundColor, accent };
    });
  }

  // 次の保存を「サーバには届いたが、返事はまだ画面に届いていない」状態で止める
  async holdSaveResponse() {
    let release, start, held = false;
    const gate = new Promise((resolve) => { release = resolve; }), started = new Promise((resolve) => { start = resolve; });
    await this.page.route('**/api/write/save', async (route) => {
      if (held) return route.continue();
      held = true;
      const response = await route.fetch();
      start();
      await gate;
      await route.fulfill({ response });
    });
    return { release, started };
  }
  // 通知を受けた画面が出すリクエストが 1 往復し終わるまで (画面の中から 1 回問い合わせて、描画を 1 回待つ)
  roundTrip() { return this.page.evaluate(async () => { await fetch('/api/status').catch(() => {}); await new Promise(requestAnimationFrame); }); }
}
