import { test, expect } from '../fixtures.js';
import { GuidePage } from '../page-objects/guide.page.js';
import { PagesPage } from '../page-objects/pages.page.js';

// 今日のタスクへ、日付つきの行を足す (本文には 🔔 の印も書ける)
const add = (vault, ...lines) => vault.editNote((s) => s.replace('## 今日のタスク\n', `## 今日のタスク\n${lines.map((l) => `- [ ] ${l} ⏳ ${vault.today} 📅 ${vault.today}\n`).join('')}`));
// ブラウザの時計を指定の時刻にして、20 秒おきの確認を 1 回走らせる
async function at(page, dayline, vault, time, storage = {}) {
  await page.addInitScript((values) => { try { for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value); } catch {} }, { notify: '1', ...storage });
  await page.clock.install({ time: new Date(`${vault.today}T${time}:00`) });
  await dayline.open({ lang: 'ja' });
  await page.clock.runFor(21_000);
}
// 次の確認を必ず 1 回走らせる。runFor のあとブラウザの時計が進む前へ戻ることがあり、20 秒だけでは次の回に届かない
const nextCheck = (page) => page.clock.runFor(41_000);

test.describe('観点: お知らせの出し方 — 上の帯 / 右下のカード / 中央のウィンドウを、全体でも項目ごとでも選べる', () => {
  for (const [style, host] of [['banner', 'alerts'], ['corner', 'alerts-corner']]) {
    test(`パターン: 全体の設定が ${style} なら、その場所に出る`, async ({ page, dayline, vault }) => {
      const guide = new GuidePage(page);
      add(vault, '12:00 会議');
      await at(page, dayline, vault, '11:52', { notifyStyle: style });
      await expect(page.getByTestId(host).getByTestId('alert')).toHaveCount(1);
      await expect(guide.alerts).toHaveCount(1);
      await expect(guide.alerts).toHaveAttribute('data-style', style);
      await expect(guide.alertPart('title')).toHaveText('12:00 会議');
    });
  }

  test('パターン: 全体の設定が modal なら中央のウィンドウで出て、「完了」でその予定が完了になり、ウィンドウも閉じる', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:52', { notifyStyle: 'modal' });
    await expect(page.getByTestId('alert-modal')).toBeVisible();
    await expect(page.getByTestId('alert-modal').getByTestId('alert')).toHaveCount(1);
    await expect(page.getByRole('dialog', { name: 'お知らせ' })).toBeVisible();
    await guide.alertPart('done').click();
    await expect(page.getByTestId('alert-modal')).toHaveCount(0);
    await expect.poll(() => vault.note()).toContain('- [x] 12:00 会議');
  });

  test('パターン: 中央のウィンドウは Esc で閉じられる', async ({ page, dayline, vault }) => {
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:52', { notifyStyle: 'modal' });
    await expect(page.getByTestId('alert-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('alert-modal')).toHaveCount(0);
    await expect.poll(() => vault.note()).toContain('- [ ] 12:00 会議');
  });

  test('パターン: 項目ごとの印 (🔔) が全体の設定より優先される — 出し方・時刻・知らせない', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 中央で早めに 🔔 modal 30m', '12:00 知らせない 🔔 off', '12:00 既定のまま');
    await at(page, dayline, vault, '11:35'); // 既定は 上の帯・10 分前: 25 分前のこの時刻に出るのは、30 分前を指定した項目だけ
    await expect(guide.alerts).toHaveCount(1);
    await expect(guide.alerts).toHaveAttribute('data-style', 'modal');
    await expect(guide.alertPart('title')).toHaveText('12:00 中央で早めに');
    // 一覧には、指定の内容がチップで出る。題名に印は残らない
    await page.keyboard.press('Escape');
    await expect(dayline.task('中央で早めに').getByTestId('chip-remind')).toHaveText('中央のウィンドウ · 30分前から');
    await expect(dayline.task('知らせない').getByTestId('chip-remind')).toHaveText('知らせない');
    await expect(dayline.task('既定のまま').getByTestId('chip-remind')).toHaveCount(0);
    await expect(dayline.task('中央で早めに').getByTestId('task-title')).not.toContainText('🔔');
  });

  test('パターン: 「知らせない」の項目は、10 分前になっても出ない', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 知らせない 🔔 off');
    await at(page, dayline, vault, '11:52');
    await expect(dayline.panel('tasks')).toContainText('知らせない');
    await expect(guide.alerts).toHaveCount(0);
  });

  test('パターン: お知らせが出たあとで上に行が足されても、「完了」はその予定だけを完了にする', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議', '別の件');
    await at(page, dayline, vault, '11:52');
    await expect(guide.alerts).toHaveCount(1);
    add(vault, '割り込みの件'); // 会議の行が 1 つ下へずれ、元の行番号には割り込みの件が入る
    await expect(dayline.task('割り込みの件')).toBeVisible();
    await nextCheck(page);
    await expect(guide.alerts).toHaveCount(1); // 行がずれただけなら、出し直しも片付けもしない
    await guide.alertPart('done').click();
    await expect.poll(() => vault.note()).toContain('- [x] 12:00 会議');
    expect(vault.note()).toContain('- [ ] 割り込みの件');
    expect(vault.note()).toContain('- [ ] 別の件');
  });

  test('パターン: 予定が消されたら、出ているお知らせも片付く', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議', '別の件');
    await at(page, dayline, vault, '11:52');
    await expect(guide.alerts).toHaveCount(1);
    vault.editNote((s) => s.replace(/- \[ \] 12:00 会議.*\n/, ''));
    await expect(dayline.task('会議')).toHaveCount(0);
    await nextCheck(page);
    await expect(guide.alerts).toHaveCount(0);
  });

  test('パターン: ベルで OFF にすると、出ているお知らせもすぐ片付く', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:52', { notifyStyle: 'corner' });
    await expect(guide.alerts).toHaveCount(1);
    await page.getByTestId('bell').click();
    await expect(guide.alerts).toHaveCount(0);
  });

  test('パターン: 編集ダイアログで項目ごとの出し方と時刻を選ぶと、行に 🔔 が書かれ、既定に戻すと消える', async ({ dayline, vault }) => {
    add(vault, '15:00 レビュー', '時刻なしの件');
    await dayline.open({ lang: 'ja' });
    await dayline.openEditDialog('レビュー');
    await dayline.pickOption('remind', 'corner');
    await dayline.pickOption('remind-lead', '5');
    await dayline.saveDialog();
    await expect.poll(() => vault.note()).toContain('- [ ] 15:00 レビュー 🔔 corner 5m ⏳');
    await expect(dayline.task('レビュー').getByTestId('chip-remind')).toHaveText('右下のカード · 5分前から');
    await dayline.openEditDialog('レビュー');
    await dayline.pickOption('remind', '');
    await dayline.pickOption('remind-lead', '');
    await dayline.saveDialog();
    await expect.poll(() => vault.note()).toContain('- [ ] 15:00 レビュー ⏳');
    // 時刻の無い項目には、お知らせの欄を出さない
    await dayline.openEditDialog('時刻なしの件');
    await expect(dayline.field('remind')).toBeHidden();
  });

  test('パターン: Set で出し方を選ぶと保存され、テストのお知らせがその場所に出る。「画面に表示」が OFF なら選べない', async ({ page, vault }) => {
    const guide = new GuidePage(page), pages = new PagesPage(page, vault);
    await page.addInitScript(() => { try { localStorage.setItem('notify', '1'); } catch {} });
    await pages.open('set');
    await expect(page.getByTestId('notify-style-banner')).toHaveAttribute('aria-checked', 'true');
    await page.getByTestId('notify-style-corner').click();
    await expect(page.getByTestId('notify-style-corner')).toHaveAttribute('aria-checked', 'true');
    expect(await guide.storage('notifyStyle')).toBe('corner');
    await page.getByTestId('notify-test').click();
    await expect(page.getByTestId('alerts-corner').getByTestId('alert')).toHaveCount(1);
    await guide.alertPart('close').click();
    await page.getByTestId('notify-style-modal').click();
    await page.getByTestId('notify-test').click();
    await expect(page.getByTestId('alert-modal').getByTestId('alert')).toHaveCount(1);
    await page.getByTestId('alert-modal-close').click();
    await expect(page.getByTestId('alert-modal')).toHaveCount(0);
    await page.getByTestId('notify-banner').uncheck();
    await expect(page.getByTestId('notify-style-modal')).toBeDisabled();
  });
});

test.describe('観点: AI からの設定変更とルーティン削除 — 画面側で反映し、削除は確認を取る', () => {
  test('パターン: AI が返した設定の変更はこのブラウザに反映され、依頼には今の設定が添えられる', async ({ page, vault }) => {
    const guide = new GuidePage(page), pages = new PagesPage(page, vault);
    const values = { reminder_style: 'modal', reminder_lead: '5', daily_note: 'off' };
    const mock = await pages.mockAssistant({ response: { status: 'completed', results: [{ tool: 'app_settings', action: 'updated', changed: true, settings: values, created: {} }], noops: 0, effects: [{ type: 'settings', values }], message: '바꿨어요.', requestId: 'echo', rootId: vault.rootId } });
    mock.release();
    await page.addInitScript(() => { try { localStorage.setItem('lang', 'ko'); localStorage.setItem('notify', '1'); } catch {} });
    await page.goto('/');
    await page.getByTestId('assistant-launch').click();
    await page.getByTestId('assistant-message').fill('알림을 5분 전에 가운데 창으로 바꿔줘');
    await page.getByTestId('assistant-run').click();
    await expect(page.getByTestId('assistant-result')).toContainText('표시 방식: 가운데 창');
    await expect(page.getByTestId('assistant-result')).toContainText('알림 시점: 5분 전부터');
    expect(await guide.storage('notifyStyle')).toBe('modal');
    expect(await guide.storage('notifyLead')).toBe('5');
    expect(await guide.storage('dayline.write.daily')).toBe('0');
    expect(mock.calls[0].body.prefs).toMatchObject({ reminders: 'on', reminder_style: 'banner', reminder_lead: '10', reminder_sound: 'off', daily_note: 'on' });
  });

  for (const [answer, kept] of [['confirm-yes', false], ['confirm-no', true]]) {
    test(`パターン: AI がルーティンの削除を求めると確認が出て、${kept ? 'やめれば残る' : '同意すれば消える'}`, async ({ page, vault }) => {
      const pages = new PagesPage(page, vault);
      const state = await (await page.request.get('/api/state', { headers: pages.apiHeaders })).json();
      const routine = state.routine.flatMap((group) => group.items).find((item) => item.text === '日報');
      const mock = await pages.mockAssistant({ response: { status: 'completed', results: [], noops: 1, effects: [{ type: 'confirm-delete-routine', ref: { file: routine.file, line: routine.line, raw: routine.raw, kind: 'routine' }, text: '日報' }], message: '삭제 확인 창을 열었어요.', requestId: 'echo', rootId: vault.rootId } });
      mock.release();
      await page.addInitScript(() => { try { localStorage.setItem('lang', 'ko'); } catch {} });
      await page.goto('/');
      await page.getByTestId('assistant-launch').click();
      await page.getByTestId('assistant-message').fill('일보 루틴 삭제해줘');
      await page.getByTestId('assistant-run').click();
      await expect(page.getByTestId('confirm-title')).toBeVisible();
      await expect(page.getByTestId('confirm-body')).toContainText('“日報”'); // どのルーティンを消すのかが読める
      expect(vault.template()).toContain('- [ ] 日報'); // 確認の前には消していない
      await page.getByTestId(answer).click();
      await expect(page.getByTestId('assistant-result')).toContainText(kept ? '삭제하지 않았어요' : '삭제 · 루틴: 日報');
      await expect.poll(() => vault.template().includes('- [ ] 日報')).toBe(kept);
      await expect.poll(() => vault.note().includes('- [ ] 日報')).toBe(kept);
    });
  }
});
