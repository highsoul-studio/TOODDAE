import { test, expect } from '../fixtures.js';
import { GuidePage } from '../page-objects/guide.page.js';
import { PagesPage } from '../page-objects/pages.page.js';

// 1.1: はじめての人向けのツアー、画面に出るお知らせ (バナー)、Set のセクション、会話として続く AI のダイアログ。
const add = (vault, ...lines) => vault.editNote((s) => s.replace('## 今日のタスク\n', `## 今日のタスク\n${lines.map((l) => `- [ ] ${l} ⏳ ${vault.today} 📅 ${vault.today}\n`).join('')}`));
const WELCOME = { ja: 'TOODDAEへようこそ', ko: 'TOODDAE에 오신 걸 환영해요', en: 'Welcome to TOODDAE', zh: '欢迎使用 TOODDAE' };

test.describe('観点: 使い方ツアー — 初回だけ自動で始まり、部品を 1 つずつ照らして案内する', () => {
  test('パターン: 初回は自動で開き、最後まで進むと閉じて、再読み込みしても出ない', async ({ page, dayline }) => {
    const guide = new GuidePage(page);
    await guide.firstRun();
    await dayline.open({ lang: 'ko' });
    await expect(guide.tour).toBeVisible();
    await expect(guide.tourTitle).toHaveText(WELCOME.ko);
    await expect(guide.tourCount).toHaveText('1 / 9');
    await expect(guide.tourBack).toBeHidden();
    // 2 番目から: 入力欄 → 今日のタスク → ルーティン → Day line → 今後 → AI → ベル → ページ
    for (const [index, target] of ['#quick', '#tasks', '#routine', '#dl-wrap', '#side', '[data-testid="assistant-launch"]', '#bell', '#pages'].entries()) {
      await guide.tourNext.click();
      await expect(guide.tourCount).toHaveText(`${index + 2} / 9`);
      await guide.settleTour();
      const geometry = await guide.tourGeometry(target);
      expect(geometry, target).toMatchObject({ surrounds: true, cardInside: true });
    }
    await expect(guide.tourNext).toHaveText('시작하기');
    await guide.tourNext.click();
    await expect(guide.tour).toHaveCount(0);
    expect(await guide.tourSeen()).toBe('done');
    await page.reload();
    await expect(dayline.panel('tasks')).toBeVisible();
    await expect(guide.tour).toHaveCount(0);
  });

  test('パターン: 最初の取得が追い越されても (SSE 接続時の取得が先に届く)、ツアーは自動で開く', async ({ page, dayline }) => {
    const guide = new GuidePage(page);
    await guide.firstRun();
    await dayline.open({ lang: 'ko' });
    const states = await guide.overtakeFirstState(); // open() は 2 回読み込むので、順番を決めるのはこのあとの 1 回
    await page.reload();
    await expect(guide.tour).toBeVisible();
    expect(states.overtaken()).toBe(true);
  });

  test('パターン: 小さな部品の手順では、説明のカードが照らした部品に重ならない', async ({ page, dayline }) => {
    const guide = new GuidePage(page);
    await guide.firstRun();
    await dayline.open({ lang: 'ja' });
    await guide.tourNext.click();
    await expect(guide.tourCount).toHaveText('2 / 9');
    await guide.settleTour();
    expect((await guide.tourGeometry('#quick')).overlap).toBe(0);
  });

  test('パターン: Esc でスキップでき、戻る・矢印キーでも移動できる。スキップも「見終えた」として残る', async ({ page, dayline }) => {
    const guide = new GuidePage(page);
    await guide.firstRun();
    await dayline.open({ lang: 'en' });
    await expect(guide.tourTitle).toHaveText(WELCOME.en);
    await page.keyboard.press('ArrowRight');
    await expect(guide.tourCount).toHaveText('2 of 9');
    await page.keyboard.press('ArrowLeft');
    await expect(guide.tourCount).toHaveText('1 of 9');
    await guide.tourNext.click();
    await guide.tourBack.click();
    await expect(guide.tourTitle).toHaveText(WELCOME.en);
    await page.keyboard.press('Escape');
    await expect(guide.tour).toHaveCount(0);
    expect(await guide.tourSeen()).toBe('done');
  });

  for (const [lang, title] of Object.entries(WELCOME)) {
    test(`パターン: Set のヘルプから見直せる (${lang})。Do へ移って最初の手順から始まる`, async ({ page, vault }) => {
      const guide = new GuidePage(page), pages = new PagesPage(page, vault);
      await page.addInitScript((l) => { try { localStorage.setItem('lang', l); } catch {} }, lang);
      await pages.open('set');
      await expect(guide.tour).toHaveCount(0); // 見終えた人には自動で出ない
      await page.getByTestId('tour-start').click();
      await expect(guide.tour).toBeVisible();
      await expect(guide.tourTitle).toHaveText(title);
      await expect(guide.tourCount).toContainText('9'); // Do がまだ隠れているうちに手順を決めて、AI の手順を落とさない
      await expect(page.getByTestId('page-do')).toBeVisible();
    });
  }

  test('パターン: AI の機能が無い環境では、AI の手順を飛ばす (8 手順)', async ({ page, vault }) => {
    const guide = new GuidePage(page), pages = new PagesPage(page, vault);
    await pages.setRuntimeCapabilities({ assistant: false });
    await guide.firstRun();
    await page.goto('/');
    await expect(guide.tourCount).toHaveText('1 / 8');
  });

  test('パターン: Do 以外を開いたときは自動で始めない', async ({ page, vault }) => {
    const guide = new GuidePage(page), pages = new PagesPage(page, vault);
    await guide.firstRun();
    await pages.open('set');
    await expect(page.getByTestId('tour-start')).toBeVisible();
    await expect(guide.tour).toHaveCount(0);
    expect(await guide.tourSeen()).toBeNull();
  });
});

test.describe('観点: お知らせ — 時間付きの予定が近づくと、画面にバナーを出す (設定で変えられる)', () => {
  // ブラウザの時計を指定の時刻にして、20 秒おきの確認を 1 回走らせる
  async function at(page, dayline, vault, time, storage = {}) {
    await page.addInitScript((values) => { try { for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value); } catch {} }, { notify: '1', ...storage });
    await page.clock.install({ time: new Date(`${vault.today}T${time}:00`) });
    await dayline.open({ lang: 'ja' });
    await page.clock.runFor(21_000);
  }

  test('パターン: 10 分前からバナーが出る。「完了」でその予定が完了になり、バナーは消える', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:52');
    await expect(guide.alerts).toHaveCount(1);
    await expect(guide.alertPart('title')).toHaveText('12:00 会議');
    await expect(guide.alertPart('text')).toHaveText('8分後に開始します');
    await guide.alertPart('done').click();
    await expect(guide.alerts).toHaveCount(0);
    await expect.poll(() => vault.note()).toMatch(/- \[x\] 12:00 会議/);
  });

  test('パターン: 閉じるボタンで消え、同じ予定のバナーは出し直さない', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '〜12:00 提出資料');
    await at(page, dayline, vault, '11:52');
    await expect(guide.alertPart('text')).toHaveText('締切まであと8分です');
    await guide.alertPart('close').click();
    await expect(guide.alerts).toHaveCount(0);
    await page.clock.runFor(21_000);
    await expect(guide.alerts).toHaveCount(0);
    await expect.poll(() => vault.note()).toContain('- [ ] 〜12:00 提出資料');
  });

  test('パターン: 「画面にバナー」を OFF にすると出ない', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:52', { notifyBanner: '0' });
    await expect(dayline.panel('tasks')).toContainText('会議');
    await expect(guide.alerts).toHaveCount(0);
  });

  test('パターン: お知らせ (ベル) を OFF にすると出ない', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:52', { notify: '0' });
    await expect(dayline.panel('tasks')).toContainText('会議');
    await expect(guide.alerts).toHaveCount(0);
  });

  test('パターン: 知らせるタイミングを 30 分前にすると、25 分前でも出る (既定の 10 分前では出ない時刻)', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:35', { notifyLead: '30' });
    await expect(guide.alertPart('text')).toHaveText('25分後に開始します');
  });

  test('パターン: 既定の 10 分前では、25 分前には出ない', async ({ page, dayline, vault }) => {
    const guide = new GuidePage(page);
    add(vault, '12:00 会議');
    await at(page, dayline, vault, '11:35');
    await expect(dayline.panel('tasks')).toContainText('会議');
    await expect(guide.alerts).toHaveCount(0);
  });

  test('パターン: Set のお知らせ — テストでバナーが出る。ベルと同じ設定で、OFF にすると出し方の項目は使えなくなる', async ({ page, vault }) => {
    const guide = new GuidePage(page), pages = new PagesPage(page, vault);
    await page.addInitScript(() => { try { localStorage.setItem('lang', 'ko'); localStorage.setItem('notify', '1'); } catch {} });
    await pages.open('set');
    await expect(page.getByTestId('notify-on')).toBeChecked();
    await expect(page.getByTestId('notify-banner')).toBeChecked();
    await expect(page.getByTestId('notify-sound')).not.toBeChecked();
    await page.getByTestId('notify-test').click();
    await expect(guide.alertPart('title')).toHaveText('14:00 알림 테스트');
    await expect(guide.alertPart('done')).toHaveCount(0); // テストのお知らせには、完了にする予定が無い
    await guide.alertPart('close').click();
    await page.getByTestId('notify-banner').uncheck();
    expect(await guide.storage('notifyBanner')).toBe('0');
    await page.getByTestId('notify-test').click();
    await expect(page.getByTestId('toast')).toContainText('모든 알림 방식이 꺼져 있어요');
    await expect(guide.alerts).toHaveCount(0);
    // ベルで OFF → Set のチェックも外れ、出し方は使えなくなる
    await page.getByRole('button', { name: '시간이 있는 일정 알림' }).click();
    await expect(page.getByTestId('notify-on')).not.toBeChecked();
    await expect(page.getByTestId('notify-banner')).toBeDisabled();
    expect(await guide.storage('notify')).toBe('0');
  });
});

test.describe('観点: Set — セクションのナビと、ヘルプ / サポートの分離', () => {
  test('パターン: 7 つのセクションへナビから移動でき、サポートと応援はヘルプとは別のセクションにある', async ({ page, vault }) => {
    const guide = new GuidePage(page), pages = new PagesPage(page, vault);
    await page.addInitScript(() => { try { localStorage.setItem('lang', 'en'); } catch {} });
    await pages.open('set');
    expect(await guide.setNavIds()).toEqual(['appearance', 'schedule', 'notify', 'write', 'ai', 'help', 'support']);
    await guide.setNavItem('support').click();
    await expect(guide.setSection('support')).toBeInViewport();
    await expect(guide.setNavItem('support')).toHaveAttribute('aria-current', 'true');
    await expect(guide.setSection('support').getByTestId('support-mail')).toBeVisible();
    await expect(guide.setSection('support').getByTestId('sponsor-open')).toBeVisible();
    await expect(guide.setSection('help').getByTestId('tour-start')).toBeVisible();
    await expect(guide.setSection('help').getByTestId('shortcut-list')).toContainText('Go to Do / Write / Set');
    await expect(guide.setSection('help').getByTestId('support-mail')).toHaveCount(0);
    expect(await pages.hasHorizontalScroll()).toBe(false);
  });

  for (const width of [390, 820]) {
    test(`パターン: 幅 ${width}px でも横にあふれず、ナビは 1 行で使える`, async ({ page, vault }) => {
      const guide = new GuidePage(page), pages = new PagesPage(page, vault);
      await page.setViewportSize({ width, height: 800 });
      await pages.open('set');
      expect(await pages.hasHorizontalScroll()).toBe(false);
      await guide.setNavItem('notify').click();
      await expect(guide.setSection('notify')).toBeInViewport();
    });
  }
});

test.describe('観点: AI のダイアログ — 会話として続き、失敗は理由ごとに言い分ける', () => {
  test('パターン: 例を押すと入力欄に入り、2 回目の依頼には直前のやり取りが添えられる', async ({ page, vault }) => {
    const guide = new GuidePage(page), pages = new PagesPage(page, vault);
    const mock = await pages.mockAssistant({ response: { status: 'needs-input', results: [], noops: 0, message: '어느 날짜로 할까요?', requestId: 'echo', rootId: vault.rootId } });
    mock.release();
    await page.addInitScript(() => { try { localStorage.setItem('lang', 'ko'); } catch {} });
    await page.goto('/');
    await page.getByTestId('assistant-launch').click();
    await page.getByTestId('assistant-example').first().click();
    await expect(page.getByTestId('assistant-message')).toHaveValue('내일 오후 3시에 치과 예약 추가해줘');
    await page.getByTestId('assistant-message').fill('회의 추가해줘');
    await page.getByTestId('assistant-run').click();
    // 返事だけ (質問) のときは「まだ変更していない」の見出しを付けず、返事をそのまま見せる
    await expect(page.getByTestId('assistant-result')).toHaveText('어느 날짜로 할까요?');
    await expect(page.getByTestId('assistant-examples')).toBeHidden();
    await expect(page.getByTestId('assistant-message')).toHaveValue('');
    await page.getByTestId('assistant-message').fill('내일 오전 10시');
    await page.getByTestId('assistant-run').click();
    await expect.poll(() => mock.calls.length).toBe(2);
    expect(mock.calls[0].body.history).toBeUndefined();
    expect(mock.calls[1].body.message).toBe('내일 오전 10시');
    expect(mock.calls[1].body.history).toEqual([{ role: 'user', text: '회의 추가해줘' }, { role: 'assistant', text: '어느 날짜로 할까요?' }]);
    await expect(page.getByTestId('assistant-reply')).toHaveCount(1);
    expect(await guide.assistantLog()).toEqual(['assistant-user:회의 추가해줘', 'assistant-reply:어느 날짜로 할까요?', 'assistant-user:내일 오전 10시', 'assistant-result:어느 날짜로 할까요?']);
  });

  for (const [code, text] of [['timeout', '시간 안에 끝나지 않았어요'], ['rate-limit', '사용 한도'], ['auth', '인증에 실패'], ['round-limit', '한 번에 처리할 수 있는 양'], ['truncated', '중간에 끊겼어요'], ['unknown-code', '내용과 연결을 확인']]) {
    test(`パターン: 失敗 ${code} は、その理由と次の一手を伝える`, async ({ page, vault }) => {
      const pages = new PagesPage(page, vault);
      const mock = await pages.mockAssistant({ response: { status: 'failed', results: [], noops: 0, message: '', error: { code }, requestId: 'echo', rootId: vault.rootId } });
      mock.release();
      await page.addInitScript(() => { try { localStorage.setItem('lang', 'ko'); } catch {} });
      await page.goto('/');
      await page.getByTestId('assistant-launch').click();
      await page.getByTestId('assistant-message').fill('테스트');
      await page.getByTestId('assistant-run').click();
      await expect(page.getByTestId('assistant-result')).toContainText(text);
    });
  }

  test('パターン: 取り消しの receipt は「取り消し」として表示される (4 言語)', async ({ page, vault }) => {
    const pages = new PagesPage(page, vault);
    const mock = await pages.mockAssistant({ response: { status: 'completed', results: [{ tool: 'cancel_task', action: 'cancelled', changed: true, created: { id: 'T1', text: 'Drop me', file: 'Daily/x.md' } }], noops: 0, message: '', requestId: 'echo', rootId: vault.rootId } });
    mock.release();
    for (const [lang, label] of [['ja', '取り消し · タスクを取り消し: Drop me'], ['ko', '취소 · 할 일 취소: Drop me'], ['en', 'Cancelled · Cancel task: Drop me'], ['zh', '已取消 · 取消任务: Drop me']]) {
      await page.goto('/');
      await page.evaluate((value) => localStorage.setItem('lang', value), lang);
      await page.reload();
      await page.getByTestId('assistant-launch').click();
      await page.getByTestId('assistant-message').fill('cancel');
      await page.getByTestId('assistant-run').click();
      await expect(page.getByTestId('assistant-result')).toContainText(label);
      await page.getByTestId('assistant-cancel').click();
    }
  });
});
