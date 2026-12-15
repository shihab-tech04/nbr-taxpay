import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import {expect, test} from '@playwright/test';

test('authorization request uses Add taxpayer and inline Cancel, never a large Close action', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'One representative account journey');
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations**', route => route.fulfill({
    status:200, contentType:'application/json', body:JSON.stringify({success:true,data:[]})
  }));
  await page.goto('/?action=taxpayer_login');
  const login=page.getByRole('dialog',{name:'Login to your sohojkor account'});
  await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
  await login.getByRole('textbox',{name:'Password'}).fill('user1');
  await login.getByRole('button',{name:'Login'}).click();
  // Offline layout fixture only: the hosted demo consent API separately
  // verifies that this fabricated capability is not valid for any account.
  await page.evaluate(() => {
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({
      profileId:'user1',capability:'A'.repeat(43),
      paymentSessionId:'00000000-0000-4000-8000-000000000001',
      language:'en',selectedListId:null
    }));
  });
  await page.goto('/?action=manage_authorization');
  const panel=page.getByTestId('manage-authorization');
  const add=panel.getByRole('button',{name:'Add taxpayer'});
  await expect(add).toBeVisible();
  await add.click();
  await expect(panel.getByLabel('Taxpayer account reference')).toBeFocused();
  await expect(panel.getByRole('button',{name:'Close',exact:true})).toHaveCount(0);
  await expect(panel.getByRole('button',{name:'Request authorization'})).toBeVisible();
  await panel.getByLabel('Taxpayer account reference').fill('2222222222222');
  await panel.getByRole('button',{name:'Discard',exact:true}).click();
  await expect(panel.getByLabel('Taxpayer account reference')).toHaveCount(0);
  await expect(add).toBeVisible();
  await expect(add).toBeFocused();
  await add.click();
  await expect(panel.getByLabel('Taxpayer account reference')).toHaveValue('');
});

test('transaction search has one outer focus boundary at mobile and desktop widths',async({page},info)=>{
  test.skip(info.project.name !== 'desktop-1280', 'Responsive matrix on a single worker');
  for(const width of [375,1280]){
    await page.setViewportSize({width,height:850});
    await page.goto('/?action=taxpayer_home&demoUser=user1');
    await page.getByRole('button',{name:'View all activity'}).click();
    await expect(page.getByRole('heading',{name:'Transaction history'})).toBeVisible();
    const filter=page.locator('.taxpayer-transaction-panel').getByRole('button',{name:'Filter',exact:true});
    if(await filter.getAttribute('aria-expanded')==='false') await filter.click();
    await expect(filter).toHaveAttribute('aria-expanded','true');
    await page.getByRole('combobox',{name:'Assessment year'}).selectOption('2023-2024');
    const wrapper=page.locator('.taxpay-office-register__actions .taxpay-record-toolbar__search');
    const search=wrapper.locator('input[type="search"]');
    await expect(search).toHaveCount(1);
    await expect(search).toHaveCSS('border-top-width','0px');
    await search.focus();
    await expect(search).toHaveCSS('outline-style','none');
    await expect(search).toHaveCSS('box-shadow','none');
    await expect(wrapper).toHaveCSS('outline-style','solid');
    await search.fill('Advance');
    await expect(page.getByText('Advance tax',{exact:true}).filter({visible:true}).first()).toBeVisible();
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
    expect(overflow,'unexpected horizontal overflow at '+width).toBeLessThanOrEqual(2);
  }
});
