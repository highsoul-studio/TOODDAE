import {test,expect} from '../fixtures.js';
import {PagesPage} from '../page-objects/pages.page.js';

// 観点: 後援 (Set > サポートと後援)。どの言語でも Ko-fi のページを新しいタブで開くリンクで、アプリ内に決済はない
for(const lang of ['ko','ja','en','zh']){
  test(`パターン: ${lang} の後援は Ko-fi への外部リンクになっている`,async({page,vault})=>{
    const pages=new PagesPage(page,vault);await page.addInitScript(l=>{try{localStorage.setItem('lang',l);}catch{}},lang);
    await pages.open('set');
    const link=page.getByTestId('sponsor-open');
    await expect(link).toHaveAttribute('href','https://ko-fi.com/highsoulstudio');
    await expect(link).toHaveAttribute('target','_blank');
    await expect(link).toHaveAttribute('rel','noopener noreferrer');
    await expect(link).toContainText('Ko-fi');
  });
}
