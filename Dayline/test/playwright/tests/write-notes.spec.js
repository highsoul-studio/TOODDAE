import { test, expect } from '../fixtures.js';
import { WriteNotesPage } from '../page-objects/write-notes.page.js';

test.describe('観点: Write のセクション — ノートをまとまりに分け、一覧を絞り込む', () => {
  test('パターン: セクションを作って今のノートを入れると、カードのバッジと絞り込みに出る', async ({ page, vault }) => {
    const notes = new WriteNotesPage(page, vault);
    const yesterday = vault.day(-1);
    await notes.seedNote(yesterday, '# 昨日のノート\n\n本文\n');
    await notes.open();
    await notes.addSection('仕事');
    await notes.noteLink(yesterday).click();
    await expect(notes.noteLink(yesterday)).toHaveAttribute('aria-current', 'date');
    await notes.assignCurrent('仕事');
    await expect(notes.noteBadges).toHaveText(['仕事']);
    // 絞り込むと、そのセクションのノートだけ (今日の仮のカードも出ない)
    await notes.sectionChip('仕事').click();
    await expect(notes.sectionChip('仕事')).toHaveAttribute('aria-pressed', 'true');
    await expect(notes.noteLinks).toHaveCount(1);
    expect(await notes.noteIds()).toEqual([yesterday]);
    await notes.sectionAll.click();
    await expect(notes.noteLink(vault.today)).toBeVisible();
    // 対応はノートのファイルの外に持つ (ノートの本文は変わらない)
    expect(notes.noteFile(yesterday)).toBe('# 昨日のノート\n\n本文\n');
    expect(JSON.parse(vault.read('.dayline/write-sections.json')).notes).toEqual({ [yesterday]: '仕事' });
  });

  test('パターン: 長い題名と長いセクション名でも、カードのバッジは題名にも抜粋にも重ならない', async ({ page, vault }) => {
    const notes = new WriteNotesPage(page, vault);
    const yesterday = vault.day(-1);
    await notes.seedNote(yesterday, '# カードの幅に収まらないくらい長い題名のノートです\n\nカードの幅に収まらないくらい長い本文の抜粋です\n');
    await notes.open();
    await notes.addSection('とても長いセクションの名前');
    await notes.noteLink(yesterday).click();
    await expect(notes.noteLink(yesterday)).toHaveAttribute('aria-current', 'date');
    await notes.assignCurrent('とても長いセクションの名前');
    await expect(notes.noteBadges).toHaveCount(1);
    expect(await notes.badgeOverlap()).toBe(0);
  });

  test('パターン: AI がセクションの名前を変えたら、開いているノートのボタンも新しい名前になる', async ({ page, vault }) => {
    const notes = new WriteNotesPage(page, vault);
    const yesterday = vault.day(-1);
    await notes.seedNote(yesterday, '# 昨日のノート\n\n本文\n');
    await notes.open();
    await notes.addSection('仕事');
    await notes.noteLink(yesterday).click();
    await notes.assignCurrent('仕事');
    await notes.renameSectionElsewhere('仕事', '会社');
    await expect(notes.sectionButton).toHaveText('会社');
    await expect(notes.noteBadges).toHaveText(['会社']);
  });

  test('パターン: 絞り込んだまま追加したノートは、そのセクションに入る', async ({ page, vault }) => {
    const notes = new WriteNotesPage(page, vault);
    await notes.open();
    await notes.addSection('アイデア');
    await notes.sectionChip('アイデア').click();
    await expect(notes.notesEmpty).toBeVisible();
    await expect(notes.noteLinks).toHaveCount(0);
    await notes.noteAdd.click();
    await expect(notes.noteLinks).toHaveCount(1);
    await expect(notes.sectionChip('アイデア')).toHaveAttribute('aria-pressed', 'true');
    await notes.sectionAll.click();
    await expect(notes.noteBadges).toHaveText(['アイデア']);
  });

  test('パターン: 名前を変えるとノートごと付け替わり、同じ名前は作れず、削除してもノートは残る', async ({ page, vault, allowedConsoleErrors }) => {
    allowedConsoleErrors.push(/status of 400/); // 同じ名前の追加はサーバが 400 で断る (画面には理由を出す)
    const notes = new WriteNotesPage(page, vault);
    const yesterday = vault.day(-1);
    await notes.seedNote(yesterday, '# 残るノート\n');
    await notes.open();
    await notes.addSection('旧');
    await notes.noteLink(yesterday).click();
    await expect(notes.noteLink(yesterday)).toHaveAttribute('aria-current', 'date');
    await notes.assignCurrent('旧');
    // 名前の変更
    await notes.sectionChip('旧').click();
    await notes.sectionEdit.click();
    await notes.sectionName.fill('新');
    await notes.sectionSubmit.click();
    await expect(notes.sectionDialog).toHaveCount(0);
    expect(await notes.sectionNames()).toEqual(['新']);
    await expect(notes.sectionButton).toHaveText('新');
    await expect(notes.noteLinks).toHaveCount(1);
    // 同じ名前は追加できない
    await notes.sectionAdd.click();
    await notes.sectionName.fill('新');
    await notes.sectionSubmit.click();
    await expect(notes.sectionError).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(notes.sectionDialog).toHaveCount(0);
    // 削除: 確認のあと、セクションだけ消える
    await notes.sectionEdit.click();
    await notes.sectionDelete.click();
    await page.getByTestId('confirm-yes').click();
    await expect(notes.sectionChips).toHaveCount(0);
    await expect(notes.noteLink(yesterday)).toBeVisible();
    await expect(notes.noteBadges).toHaveCount(0);
    expect(notes.noteFile(yesterday)).toBe('# 残るノート\n');
  });
});

test.describe('観点: 毎日のノート — 今日のノートを自動で用意するかを Set で選べる', () => {
  test('パターン: OFF にすると今日の仮のカードが出ず、ノートが無ければ空の案内になり、追加はできる。ON に戻すと出る', async ({ page, vault }) => {
    const notes = new WriteNotesPage(page, vault);
    await notes.open('set');
    await expect(notes.dailyToggle).toBeChecked();
    await notes.dailyToggle.uncheck();
    await notes.go('write');
    await expect(notes.notesEmpty).toBeVisible();
    await expect(notes.noteLinks).toHaveCount(0);
    await expect(notes.editAction).toBeDisabled();
    await expect(notes.deleteNote).toBeHidden();
    await notes.noteAdd.click();
    await expect(notes.noteLinks).toHaveCount(1);
    await expect(notes.noteLink(vault.today)).toHaveCount(0);
    await notes.go('set');
    await notes.dailyToggle.check();
    await notes.go('write');
    await expect(notes.noteLink(vault.today)).toBeVisible();
    await expect(notes.noteLinks).toHaveCount(2);
  });

  test('パターン: OFF のとき、開いた直後は今日ではなく いちばん新しいノートを開く', async ({ page, vault }) => {
    const notes = new WriteNotesPage(page, vault);
    const yesterday = vault.day(-1);
    await notes.seedNote(yesterday, '# 前のノート\n');
    await notes.open('set');
    await notes.dailyToggle.uncheck();
    await notes.go('write');
    await expect(notes.noteLink(yesterday)).toHaveAttribute('aria-current', 'date');
    await expect(notes.noteLink(vault.today)).toHaveCount(0);
    await expect(notes.editAction).toBeEnabled();
  });
});

test.describe('観点: Write の見た目と保存', () => {
  for (const theme of ['light', 'dark']) {
    test(`パターン: 編集ボタンはハイライト色 (${theme})`, async ({ page, vault }) => {
      const notes = new WriteNotesPage(page, vault);
      await notes.open();
      await notes.setTheme(theme);
      await expect(notes.editAction).toBeVisible();
      const colours = await notes.editColours();
      expect(colours.button).toBe(colours.accent);
    });
  }

  test('パターン: 入力中の自動保存と変更の通知が重なっても、自分の保存を「競合」と見誤らない', async ({ page, vault }) => {
    const notes = new WriteNotesPage(page, vault);
    await notes.open();
    await notes.openWriteEdit();
    const hold = await notes.holdSaveResponse();
    const listed = page.waitForResponse((response) => response.url().includes('/api/write/notes?'));
    await notes.editor.fill('自動保存の途中');
    await hold.started; // サーバには保存された。返事はまだ画面に届いていない
    await listed; // その保存の「変更あり」が画面に届き、一覧を取り直した
    await notes.roundTrip();
    await expect(notes.conflict).toBeHidden();
    hold.release();
    await expect(notes.status).toBeEmpty();
    await expect(notes.conflict).toBeHidden();
    expect(notes.noteFile(vault.today)).toContain('自動保存の途中');
  });
});
