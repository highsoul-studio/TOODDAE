import {test,expect} from '../fixtures.js';

const progressVault=(vault,total,done)=>{vault.write('Templates/Daily.md','## 今日のタスク\n\n## ルーティン\n');vault.write('Inbox.md','# Inbox\n');vault.write(`Daily/${vault.today}.md`,`## 今日のタスク\n${Array.from({length:total},(_,i)=>`- [${i<done?'x':' '}] Progress ${i} ⏳ ${vault.today}${i<done?` ✅ ${vault.today}`:''}`).join('\n')}\n\n## ルーティン\n`);};
const monotonic=(values,direction,epsilon=.002)=>values.every((value,index)=>!index||(direction==='up'?value+epsilon>=values[index-1]:value-epsilon<=values[index-1]));
const distinct=values=>new Set(values.map(value=>Math.round(value*1000))).size;

test.describe('観点: hero progress direction and completion merge',()=>{
  test('パターン: main progress는 future due를 제외하고 early completion을 별도 표시하며 panel count는 유지한다',async({dayline,vault})=>{vault.write('Templates/Daily.md','## 今日のタスク\n\n## ルーティン\n');vault.write('Inbox.md','# Inbox\n');vault.write(`Daily/${vault.today}.md`,`## 今日のタスク\n- [ ] future ⏳ ${vault.today} 📅 ${vault.day(1)}\n- [x] early ⏳ ${vault.today} 📅 ${vault.day(1)} ✅ ${vault.today}\n- [x] due today 📅 ${vault.today} ✅ ${vault.today}\n- [ ] overdue 📅 ${vault.day(-1)}\n- [ ] no due active\n- [-] canceled 📅 ${vault.today}\n## ルーティン\n- [x] routine\n`);await dayline.open();expect(await dayline.progressStats()).toMatchObject({done:2,total:4});await expect(dayline.page.getByTestId('early-completed')).toContainText('1');await expect(dayline.panelCount('tasks')).toContainText('2/5');await expect(dayline.task('future','tasks')).toBeVisible();});

  test('パターン: named section progress는 toggle/SSE rerender 중 현재 fill에서 target으로 단조 증가한다',async({dayline,vault})=>{vault.write('Templates/Daily.md','## 今日のタスク\n### A\n- [ ] one\n- [ ] two\n## ルーティン\n');vault.write('Inbox.md','# Inbox\n');vault.write(`Daily/${vault.today}.md`,`## 今日のタスク\n### A\n- [x] one ✅ ${vault.today}\n- [ ] two\n## ルーティン\n`);await dayline.open();await dayline.startSectionProgressSampling('tasks','A');await dayline.taskCheck('two','tasks').click();const samples=await dayline.sectionProgressSamples();expect(monotonic(samples,'up')).toBe(true);expect(distinct(samples)).toBeGreaterThanOrEqual(3);expect(samples.at(-1)).toBeCloseTo(1,2);});

  test('パターン: zero eligible tasks는 완료 bar로 표시하지 않는다',async({dayline,vault})=>{progressVault(vault,0,0);await dayline.open({withTasks:false});await expect(dayline.progressBar).toHaveCount(0);await expect(dayline.progressNum).toContainText('0/0');});

  test('パターン: 100 tasks fill left→right, unfill right→left, and only 100% closes gaps',async({dayline,vault})=>{progressVault(vault,100,99);await dayline.open();let stats=await dayline.progressStats();expect(stats).toMatchObject({done:99,total:100,gaps:39});expect(stats.label).toContain('99');expect(stats.label).toContain('100');await dayline.startProgressSampling();await dayline.taskCheck('Progress 99','tasks').click();await expect(dayline.progressBar).toHaveAttribute('data-done','100');let samples=await dayline.progressSamples(),fills=samples.map(sample=>sample.fraction),gaps=samples.map(sample=>sample.gap),lefts=samples.map(sample=>sample.left),rights=samples.map(sample=>sample.right);expect(monotonic(fills,'up'),JSON.stringify(samples)).toBe(true);expect(monotonic(gaps,'down',.2),JSON.stringify(samples)).toBe(true);expect(distinct(fills)).toBeGreaterThanOrEqual(3);expect(distinct(gaps)).toBeGreaterThanOrEqual(3);expect(Math.max(...lefts)-Math.min(...lefts)).toBeLessThan(0.002);expect(monotonic(rights,'up')).toBe(true);expect(fills.at(-1)).toBeCloseTo(1,2);expect(gaps.at(-1)).toBeLessThan(1);await dayline.startProgressSampling();await dayline.taskCheck('Progress 99','tasks').click();await expect(dayline.progressBar).toHaveAttribute('data-done','99');samples=await dayline.progressSamples();fills=samples.map(sample=>sample.fraction);gaps=samples.map(sample=>sample.gap);lefts=samples.map(sample=>sample.left);rights=samples.map(sample=>sample.right);expect(monotonic(fills,'down'),JSON.stringify(samples)).toBe(true);expect(monotonic(gaps,'up',.2),JSON.stringify(samples)).toBe(true);expect(distinct(fills)).toBeGreaterThanOrEqual(3);expect(distinct(gaps)).toBeGreaterThanOrEqual(3);expect(Math.max(...lefts)-Math.min(...lefts)).toBeLessThan(0.002);expect(monotonic(rights,'down')).toBe(true);expect(samples.at(-1).gap).toBeGreaterThan(1);});

  test('パターン: 1000 tasks keep exact accessible counts with at most 40 visual segments',async({dayline,vault,page},testInfo)=>{progressVault(vault,1000,999);const started=Date.now();await dayline.open();const elapsed=Date.now()-started;let stats=await dayline.progressStats();testInfo.annotations.push({type:'render-observation',description:`1000 tasks ready in ${elapsed}ms`});expect(stats).toMatchObject({done:999,total:1000,gaps:39});expect(stats.label).toContain('999');expect(stats.label).toContain('1000');expect(await dayline.progressGapCount()).toBeLessThanOrEqual(39);await dayline.taskCheck('Progress 999','tasks').click();await expect(dayline.progressBar).toHaveAttribute('data-done','1000');await page.reload();await dayline.ready();stats=await dayline.progressStats();expect(stats).toMatchObject({done:1000,total:1000,gaps:39});});

  test('パターン: rapid toggle, SSE, reload, reduced motion에서도 count와 bar 상태가 일치한다',async({dayline,vault,page})=>{progressVault(vault,10,5);await page.emulateMedia({reducedMotion:'reduce'});await dayline.open();expect(await dayline.progressTransitionDuration()).toBeLessThan(0.001);const gapMotion=await dayline.progressGapMotion();expect(gapMotion.duration).toBeLessThan(0.001);expect(gapMotion.delay).toBe(0);await dayline.taskCheck('Progress 5','tasks').click();await dayline.taskCheck('Progress 5','tasks').click();await expect(dayline.progressBar).toHaveAttribute('data-done','5');vault.editNote(text=>text.replace(`- [ ] Progress 5 ⏳ ${vault.today}`,`- [x] Progress 5 ⏳ ${vault.today} ✅ ${vault.today}`));await vault.settle();await expect(dayline.progressBar).toHaveAttribute('data-done','6');await page.reload();await dayline.ready();await expect(dayline.progressBar).toHaveAttribute('data-done','6');});

  test('パターン: SSE の通知が届かなくても、チェック直後に hero の N/M が更新される',async({dayline,vault,page})=>{
    vault.write('Templates/Daily.md','## 今日のタスク\n\n## ルーティン\n');vault.write('Inbox.md','# Inbox\n');
    vault.write(`Daily/${vault.today}.md`,'## 今日のタスク\n- [ ] 30만원 이체 〜12:00\n- [ ] 샤워 07:00-08:00\n');
    // SSE の change 通知が届かない状態 (接続が詰まる等) を再現する。接続自体は生かしておく
    await page.addInitScript(()=>{const add=EventSource.prototype.addEventListener;EventSource.prototype.addEventListener=function(type,fn,options){if(type==='change')return;return add.call(this,type,fn,options);};});
    await dayline.open();await expect(dayline.progressNum).toContainText('0/2');
    await dayline.taskCheck('30만원 이체').click();
    await expect(dayline.progressNum).toContainText('1/2');
  });

  test('パターン: 0 件では AI ボタンが完了数の隣にあり、1 件目で左へ滑らかに離れ、0 件に戻ると隣へ戻る',async({dayline,vault})=>{
    progressVault(vault,0,0);await dayline.open({withTasks:false});
    const near=await dayline.heroGap();expect(near).toBeGreaterThan(8);expect(near).toBeLessThan(24);
    for(const direction of ['up','down']){
      await dayline.startHeroGapSampling();progressVault(vault,direction==='up'?1:0,0);
      await expect(dayline.progressNum).toContainText(direction==='up'?'0/1':'0/0');
      const samples=await dayline.heroGapSamples(),gaps=samples.map(item=>item.gap),end=gaps.at(-1);
      if(direction==='up'){expect(end).toBeGreaterThan(near+40);expect(samples.at(-1).button).toBeLessThan(samples[0].button-40);}else expect(Math.abs(end-near)).toBeLessThan(1);
      expect(monotonic(gaps,direction,1)).toBe(true);expect(distinct(gaps.map(gap=>gap/1000))).toBeGreaterThan(8);
    }
  });

  test('パターン: 動いている途中で画面が作り直されても、AI ボタンは跳ばずに続きから動く',async({dayline,vault})=>{
    progressVault(vault,0,0);await dayline.open({withTasks:false});await dayline.startHeroGapSampling(2500);
    await dayline.quickInput.fill('first');await dayline.quickInput.press('Enter'); // 自分の描画 + SSE の反映で 2 回以上作り直される
    await expect(dayline.progressNum).toContainText('0/1');
    const gaps=(await dayline.heroGapSamples()).map(item=>item.gap);
    expect(monotonic(gaps,'up',1)).toBe(true);expect(distinct(gaps.map(gap=>gap/1000))).toBeGreaterThan(8);
  });

  test('パターン: reduced motion では AI ボタンの位置が途中を挟まず切り替わる',async({dayline,vault,page})=>{
    await page.emulateMedia({reducedMotion:'reduce'});progressVault(vault,0,0);await dayline.open({withTasks:false});
    await dayline.startHeroGapSampling();progressVault(vault,1,0);await expect(dayline.progressNum).toContainText('0/1');
    expect(distinct((await dayline.heroGapSamples()).map(item=>item.gap/1000))).toBe(2);
  });
});
