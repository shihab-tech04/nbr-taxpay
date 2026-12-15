import {test,expect} from '@playwright/test';
import {randomBytes,randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';

/** Real disposable Supabase Auth + PostgREST + React/Playwright journey, no mocked transport. */
test('bound taxpayers and TaxPay officer read back a multi-beneficiary payment while its Office mirror is pending',async({browser})=>{
 // This real multi-account journey performs numerous isolated SQL and browser
 // round trips. Bound the full scenario separately from each assertion.
 test.setTimeout(120_000);
 const root=process.env.TAXPAY_LOCAL_SUPABASE_URL;
 const key=process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
 const dsn=process.env.TAXPAY_LOCAL_PG_DSN;
 if(!root||!key||!dsn)throw Error('Local Supabase required');
 const anonKey=key;
 const u=new URL(root),db=new URL(dsn);
 if(u.protocol!=='http:'||!['localhost','127.0.0.1'].includes(u.hostname)||
    !['localhost','127.0.0.1'].includes(db.hostname))throw Error('Remote writes forbidden');
 function psql(sql:string){
  const r=spawnSync('psql',['-X','-At','-v','ON_ERROR_STOP=1','-c',sql],{encoding:'utf8',timeout:10000,
   env:{...process.env,PGHOST:db.hostname,PGPORT:db.port||'5432',PGUSER:decodeURIComponent(db.username),
   PGPASSWORD:decodeURIComponent(db.password),PGDATABASE:db.pathname.slice(1)}});
  if(r.status!==0)throw Error(r.stderr.slice(0,450));
  return r.stdout.trim();
 }
 async function request(path:string,data:Record<string,unknown>,token?:string){
  const response=await fetch(u.origin+path,{method:'POST',
   headers:{apikey:anonKey,Authorization:'Bearer '+(token||anonKey),'Content-Type':'application/json'},
   body:JSON.stringify(data)});
  const raw=await response.text();
  let result:unknown;try{result=JSON.parse(raw)}catch{result=raw}
  return {status:response.status,data:result};
 }
 async function account(name:string){
  const email=name+'-'+randomUUID()+'@example.invalid';
  const password=randomBytes(25).toString('base64url');
  const result=await request('/auth/v1/signup',{email,password});
  expect(result.status).toBe(200);
  const info=result.data as {user:{id:string};access_token:string;refresh_token:string;expires_at:number};
  expect(info.user.id).toBeTruthy();
  expect(info.access_token).toBeTruthy();
  psql("update auth.users set email_confirmed_at=coalesce(email_confirmed_at,now()) where id='"+info.user.id+"'::uuid");
  return {id:info.user.id,email,session:info};
 }
 const payer=await account('sim-ui-user6'),beneficiary=await account('sim-ui-user7'),approver=await account('sim-ui-approver');
 psql("insert into public.taxpay_officer_roles(user_uid,role) values('"+approver.id+"'::uuid,'APPROVER')");
 for(const [profile,who] of [['user6',payer],['user7',beneficiary]] as const){
  const b=await request('/rest/v1/rpc/sim_bind_taxpayer_email',{p_user_id:profile,p_email:who.email},approver.session.access_token);
  expect(b.status,JSON.stringify(b.data)).toBe(200);
  expect(b.data).toBe(profile);
 }
 type PreviewSession={profileId:'user6'|'user7';capability:string;paymentSessionId:string;language:'en'|'bn';selectedListId:string|null};
 const previewSession=async(profileId:'user6'|'user7'):Promise<PreviewSession>=>{
  const response=await fetch(u.origin+'/functions/v1/taxpay-guest-beneficiaries',{method:'POST',
   headers:{Origin:'http://127.0.0.1:4173',apikey:anonKey,'Content-Type':'application/json'},
   body:JSON.stringify({action:'demo-login',userId:profileId,password:profileId})});
  const raw=await response.json() as {success?:boolean;data?:PreviewSession};
  expect(response.status,JSON.stringify(raw)).toBe(200);
  expect(raw.success).toBe(true);
  expect(raw.data).toMatchObject({profileId});
  expect(raw.data?.capability).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(raw.data?.paymentSessionId).toMatch(/^[0-9a-f-]{36}$/i);
  return raw.data!;
 };
 const payerPreview=await previewSession('user6');
 const visit=async(who:typeof payer,route:string,viewport:{width:number;height:number},preview?:PreviewSession)=>{
  const context=await browser.newContext({baseURL:'http://127.0.0.1:4173',viewport});
  if(preview)await context.addInitScript(session=>{
   window.sessionStorage.setItem('taxpay-taxpayer-preview-user',session.profileId);
   window.sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify(session));
  },preview);
  const page=await context.newPage();
  const session=who.session;
  await page.goto('/?action='+route+'#access_token='+encodeURIComponent(session.access_token)+
   '&refresh_token='+encodeURIComponent(session.refresh_token)+
   '&token_type=bearer&expires_in=3600&expires_at='+(session.expires_at||Math.floor(Date.now()/1000)+3600));
  return {page,context};
 };
 const one=await visit(payer,'history',{width:375,height:812},payerPreview);
 await expect(one.page.getByRole('heading',{name:'Payments and transaction history'})).toBeVisible({timeout:15000});
 // The approved compact heading no longer displays the account subtitle.
 // Verify the actual authenticated SQL binding and the rendered self allocation.
 const ownerBinding=await request('/rest/v1/rpc/sim_my_taxpayer_profile',{},payer.session.access_token);
 expect(ownerBinding.status).toBe(200);
 expect(ownerBinding.data).toBe('user6');
 await expect(one.page.getByRole('heading',{name:'Choose payment category'})).toBeVisible();
 // Tax with Return is deliberately exclusive; use an eligible mixed-head pair.
 await one.page.getByRole('button',{name:/ADVANCE TAX/i}).click();
 await expect(one.page.getByRole('heading',{name:'Information before payment'})).toBeVisible();
 await one.page.getByRole('button',{name:'Make Payment →'}).click();
 await expect(one.page.getByLabel('Pay for').first()).toHaveValue('user6');
 await expect(one.page.getByLabel('Pay for').first().locator('option:checked')).toHaveText('user6 (self)');
 await one.page.getByLabel('Amount (৳)').first().fill('150.25');
 await one.page.getByRole('button',{name:'Add beneficiary / category'}).click();
 await one.page.getByLabel('Pay for').nth(1).selectOption('user7');
 await one.page.getByLabel('Payment category').nth(1).selectOption('PENALTY');
 await one.page.getByLabel('Assessment year').nth(1).selectOption('2025-26');
 await one.page.getByLabel('Amount (৳)').nth(1).fill('23.50');
 await one.page.getByRole('button',{name:'Save payment record'}).click();
 // The disposable TaxPay database cannot be treated as source data by hosted
 // Office. The browser must report the unacknowledged mirror and retain the
 // original SQL records/outbox; a separate local Office journey verifies ACK.
 await expect(one.page.getByRole('status').filter({
  hasText:'Payment record saved. Office copy pending; Treasury settlement unverified:'
 })).toBeVisible({timeout:15000});
 const author=await request('/rest/v1/rpc/sim_my_payment_history',{p_view:'payer'},payer.session.access_token);
 expect(author.status).toBe(200);
 const tx=(author.data as Array<{transactionId:string;id:string;totalMinor:number;allocations:Array<{beneficiary:string;amountMinor:number}>}>)
  .find(t=>t.totalMinor===17375 && t.allocations.some(a=>a.beneficiary==='user7'));
 expect(tx).toBeTruthy();
 expect(tx!.allocations.reduce((sum,a)=>sum+a.amountMinor,0)).toBe(17375);
 expect(psql("select count(*) from demo_payment.mirror_outbox o join demo_payment.story_payments p on p.id=o.entity_id where o.entity_type='PAYMENT' and p.data->'details'->>'sourceTransactionId'='"+tx!.transactionId+"' and o.status='PENDING'")).toBe('1');
 const admin=await request('/rest/v1/rpc/sim_payment_history',{p_user_id:null,p_view:'all'},approver.session.access_token);
 expect(admin.status).toBe(200);
 expect((admin.data as Array<{transactionId:string}>).some(t=>t.transactionId===tx!.transactionId)).toBe(true);
 const two=await visit(beneficiary,'history',{width:320,height:730});
 await expect(two.page.getByRole('heading',{name:'Payments and transaction history'})).toBeVisible({timeout:15000});
 const received=two.page.getByRole('button',{name:'Payments allocated to me',exact:true});
 await received.click();
 await expect(received).toHaveAttribute('aria-pressed','true');
 const recipientHistory=await request('/rest/v1/rpc/sim_my_payment_history',{p_view:'beneficiary'},beneficiary.session.access_token);
 expect(recipientHistory.status).toBe(200);
 const recipientTx=(recipientHistory.data as Array<{transactionId:string;allocations:Array<{beneficiary:string;amountMinor:number}>}>)
   .find(record=>record.transactionId===tx!.transactionId);
 expect(recipientTx?.allocations).toHaveLength(1);
 expect(recipientTx?.allocations[0]).toMatchObject({beneficiary:'user7',amountMinor:2350});
 // The compact register omits the reference from cards; use the original
 // reference-search control and confirm exact transaction identity in details.
 await two.page.getByLabel('Search transactions',{exact:true}).fill(tx!.id);
 const transactionCard=two.page.getByTestId('signed-in-payment-activity-cards').locator(':scope > li');
 await expect(transactionCard).toHaveCount(1,{timeout:15000});
 // The approved shared register opens allocation details directly from the card.
 await expect(transactionCard).toHaveAttribute('role','button');
 await expect(transactionCard.getByRole('button')).toHaveCount(0);
 await expect(two.page.getByTestId('pay-again-mobile')).toHaveCount(0);
 await transactionCard.click();
 const recipientDetails=two.page.getByRole('dialog',{name:'Payment details'});
 await expect(recipientDetails).toBeVisible();
 await expect(recipientDetails.getByRole('heading',{name:tx!.id,exact:true})).toBeVisible();
 await expect(recipientDetails).toContainText(tx!.transactionId);
 const recipientAllocations=recipientDetails.getByRole('region',{name:'Allocation identities'});
 await expect(recipientAllocations.getByRole('listitem')).toHaveCount(1);
 await expect(recipientAllocations).toContainText(/৳\s*23\.50/);
 await expect(recipientAllocations).not.toContainText(/৳\s*150\.25/);
 await expect(recipientDetails.getByTestId('pay-again-details')).toHaveCount(0);
 await two.page.keyboard.press('Escape');
 await expect(two.page.getByRole('dialog')).toHaveCount(0);

 // Save the recipient through the account's existing beneficiary form.
 // The private simulator ledger remains in its own SQL-backed activity; it is
 // not a Story1 payment receipt and must not be read as one.
 await one.page.goto('/?action=beneficiaries');
 await expect(one.page.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
 await one.page.getByRole('button',{name:'Create list',exact:true}).first().click();
 const listDialog=one.page.getByRole('dialog',{name:'Create list'});
 await listDialog.locator('#beneficiary-create-list-name').fill('Profile acceptance');
 await listDialog.getByRole('button',{name:'Create list',exact:true}).click();
 await one.page.getByRole('button',{name:'Add beneficiary',exact:true}).click();
 const beneficiaryDialog=one.page.getByRole('dialog',{name:'Beneficiary entry'});
 await beneficiaryDialog.locator('#beneficiary-tin').fill('777777777777');
 await beneficiaryDialog.locator('#beneficiary-name').fill('User 7');
 await beneficiaryDialog.locator('#beneficiary-tag').click();
 await beneficiaryDialog.locator('#beneficiary-tag-options [role="option"][data-option-value="clients"]').click();
 await beneficiaryDialog.getByRole('button',{name:'Add beneficiary',exact:true}).click();
 await expect(one.page.getByText('Beneficiary saved.',{exact:true})).toBeVisible({timeout:15000});

 const listQuery=new URL('/rest/v1/taxpay_beneficiary_lists',u.origin);
 listQuery.searchParams.set('select','id,owner_uid,name');
 listQuery.searchParams.set('owner_uid','eq.'+payer.id);
 listQuery.searchParams.set('name','eq.Profile acceptance');
 const listResponse=await fetch(listQuery,{headers:{apikey:anonKey,Authorization:'Bearer '+payer.session.access_token}});
 expect(listResponse.status).toBe(200);
 const savedLists=await listResponse.json() as Array<{id:string;owner_uid:string;name:string}>;
 expect(savedLists).toHaveLength(1);
 expect(savedLists[0]).toMatchObject({owner_uid:payer.id,name:'Profile acceptance'});
 const savedListId=savedLists[0].id;
 const contactQuery=new URL('/rest/v1/taxpay_beneficiaries',u.origin);
 contactQuery.searchParams.set('select','id,owner_uid,list_id,tin,display_name,tag,relationship,other_label');
 contactQuery.searchParams.set('owner_uid','eq.'+payer.id);
 contactQuery.searchParams.set('list_id','eq.'+savedListId);
 const contactResponse=await fetch(contactQuery,{headers:{apikey:anonKey,Authorization:'Bearer '+payer.session.access_token}});
 expect(contactResponse.status).toBe(200);
 const savedContacts=await contactResponse.json() as Array<{id:string;owner_uid:string;list_id:string;tin:string;display_name:string;tag:string;relationship:string|null;other_label:string|null}>;
 expect(savedContacts).toHaveLength(1);
 expect(savedContacts[0]).toMatchObject({owner_uid:payer.id,list_id:savedListId,tin:'777777777777',display_name:'User 7',tag:'clients',relationship:null,other_label:null});
 const recipientCannotReadPayerContact=await fetch(new URL('/rest/v1/taxpay_beneficiaries?select=id,tin&tin=eq.777777777777',u.origin),{
  headers:{apikey:anonKey,Authorization:'Bearer '+beneficiary.session.access_token}
 });
 expect(recipientCannotReadPayerContact.status).toBe(200);
 expect(await recipientCannotReadPayerContact.json()).toEqual([]);

 // A separate browser with the same payer Auth session reads the SQL-backed
 // list after navigation/refresh; the saved contact remains owner-scoped.
 const payerSecondContext=await browser.newContext({baseURL:'http://127.0.0.1:4173',viewport:{width:320,height:720}});
 const payerSecondPage=await payerSecondContext.newPage();
 await payerSecondContext.addInitScript(session=>{
  window.sessionStorage.setItem('taxpay-taxpayer-preview-user',session.profileId);
  window.sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify(session));
 },payerPreview);
 await payerSecondPage.goto('/?action=beneficiaries#access_token='+encodeURIComponent(payer.session.access_token)+
  '&refresh_token='+encodeURIComponent(payer.session.refresh_token)+'&token_type=bearer&expires_in=3600&expires_at='+
  (payer.session.expires_at||Math.floor(Date.now()/1000)+3600));
 await expect(payerSecondPage.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
 const ownerDirectory=payerSecondPage.getByTestId('beneficiary-directory-mobile');
 await expect(ownerDirectory).toContainText('User 7',{timeout:15000});
 await expect(ownerDirectory).toContainText('777*********');
 await payerSecondPage.reload();
 await expect(payerSecondPage.getByTestId('beneficiary-directory-mobile')).toContainText('User 7',{timeout:15000});
 await payerSecondContext.close();

 await one.page.goto('/?action=history');
 await expect(one.page.getByRole('heading',{name:'Payments and transaction history'})).toBeVisible({timeout:15000});
 await one.page.getByRole('button',{name:'Payments I initiated',exact:true}).click();
 await one.page.getByLabel('Search transactions',{exact:true}).fill(tx!.id);
 const payerCard=one.page.getByTestId('signed-in-payment-activity-cards').locator(':scope > li');
 await expect(payerCard).toHaveCount(1,{timeout:15000});
 await payerCard.click();
 const payerDetails=one.page.getByRole('dialog',{name:'Payment details'});
 await expect(payerDetails.getByRole('heading',{name:tx!.id,exact:true})).toBeVisible();
 await expect(payerDetails).toContainText(tx!.transactionId);
 const profileLink=one.page.getByRole('dialog',{name:'Payment details'}).getByRole('button',{name:'Open beneficiary profile for User 7'});
 await expect(profileLink).toBeVisible({timeout:15000});
 await profileLink.click();
 const profile=one.page.getByTestId('beneficiary-profile');
 await expect(profile).toBeVisible({timeout:15000});
 const timeline=profile.getByTestId('beneficiary-chronological-timeline');
 await expect(timeline.locator('li')).toHaveCount(1);
 await expect(timeline).toContainText('Penalty');
 await expect(timeline).toContainText('2025-26');
 await expect(timeline).toContainText(tx!.id);
 await expect(timeline).toContainText(/৳\s*23\.50?/);
 await expect(timeline).not.toContainText('Advance tax');
 await expect(timeline).not.toContainText('৳ 150.25');

 await two.page.goto('/?action=beneficiaries');
 await expect(two.page.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
 await expect(two.page.getByText('User 7',{exact:true})).toHaveCount(0);
 await two.page.goto('/?action=notifications');
 await expect(two.page.getByRole('heading',{name:'Payment notifications',exact:true})).toBeVisible({timeout:15000});
 await two.page.getByRole('button',{name:'View payment details'}).click();
 const noticeDetails=two.page.getByTestId('payment-lifecycle-details');
 await expect(noticeDetails).toContainText(tx!.transactionId);
 await expect(noticeDetails).toContainText(/৳\s*23\.50/);
 const allocationHeading=noticeDetails.getByRole('heading',{name:'Taxpayer allocations'});
 await expect(allocationHeading).toBeVisible();
 const ownAllocations=allocationHeading.locator('xpath=ancestor::section[1]');
 await expect(ownAllocations).toContainText('user7');
 await expect(ownAllocations).not.toContainText('user6');
 await expect(ownAllocations).not.toContainText(/৳\s*150\.25/);
 await expect(noticeDetails).not.toContainText(/৳\s*173\.75/);
 await two.page.getByRole('button',{name:'Close modal'}).click();
 await expect(two.page.getByRole('button',{name:'Mark read'})).toBeVisible({timeout:15000});
 await two.page.getByRole('button',{name:'Mark read'}).click();
 await expect(two.page.getByRole('button',{name:'Mark unread'})).toBeVisible({timeout:10000});
 const notices=await request('/rest/v1/rpc/sim_my_payment_notices',{},beneficiary.session.access_token);
 expect(notices.status).toBe(200);
 const own=(notices.data as Array<{transactionId:string;isRead:boolean}>).find(n=>n.transactionId===tx!.transactionId);
 expect(own?.isRead).toBe(true);
 // WS2 F-085/F-088: delayed real local SQL ACK from recipient Account A
 // must not paint that recipient's notice or an error onto payer Account B.
 // This is a disposable Supabase + actual mobile Chromium journey, not a mock
 // of auth ownership/RLS or a hosted production transaction.
 const aNoticeId=(notices.data as Array<{id:number;transactionId:string}>)
   .find(n=>n.transactionId===tx!.transactionId)?.id;
 expect(aNoticeId).toBeTruthy();
 const race=await visit(beneficiary,'notifications',{width:375,height:812});
 await expect(race.page.getByRole('button',{name:'Mark unread'})).toBeVisible({timeout:15000});
 let releaseDelayedAck!:()=>void;
 let acknowledgeStarted!:()=>void;
 const holdAck=new Promise<void>(resolve=>{releaseDelayedAck=resolve;});
 const ackStarted=new Promise<void>(resolve=>{acknowledgeStarted=resolve;});
 await race.page.route('**/rest/v1/rpc/sim_set_my_notice_read',async route=>{
   const actualSqlResponse=await route.fetch();
   expect(actualSqlResponse.status()).toBe(200);
   expect(await actualSqlResponse.json()).toMatchObject({id:aNoticeId,isRead:false,userId:'user7'});
   acknowledgeStarted();
   await holdAck;
   await route.fulfill({response:actualSqlResponse});
 });
 await race.page.getByRole('button',{name:'Mark unread'}).click();
 await ackStarted;
 // Auth changes while the A request is in flight and its SQL reply withheld.
 await race.page.locator('[data-mobile-dock-more="true"]').click();
 const afterSignoutUrl=new URL('/?action=home-2',race.page.url()).href;
 await race.page.locator('.citizen-dialog-signout').click();
 await race.page.waitForURL(afterSignoutUrl,{waitUntil:'load',timeout:15000});
 await race.page.goto('/?action=notifications#access_token='+encodeURIComponent(payer.session.access_token)+
  '&refresh_token='+encodeURIComponent(payer.session.refresh_token)+
  '&token_type=bearer&expires_in=3600&expires_at='+
  (payer.session.expires_at||Math.floor(Date.now()/1000)+3600));
 await expect(race.page.getByRole('heading',{name:'Payment notifications',exact:true})).toBeVisible({timeout:15000});
 await expect(race.page.getByText('৳173.75').filter({visible:true}).first()).toBeVisible({timeout:15000});
 await expect(race.page.getByText('৳23.50')).toHaveCount(0);
 // A same-page request may be cancelled by the full navigation needed to
 // authenticate B. The server ACK was already verified through route.fetch()
 // before the switch, so do not wait for a response event from the old page.
 // The isolated unit test verifies that an *uncancelled* late result is ignored.
 releaseDelayedAck();
 await race.page.waitForTimeout(250);
 await expect(race.page.getByText('৳23.50')).toHaveCount(0);
 await expect(race.page.getByText('Account changed during payment operation')).toHaveCount(0);
 await expect(race.page.getByText('Notification update failed')).toHaveCount(0);
 await expect(race.page.getByText('৳173.75').filter({visible:true}).first()).toBeVisible();
 // A's immutable notice ID is not writable by B even with a direct RPC.
 const unauthorizedAck=await request('/rest/v1/rpc/sim_set_my_notice_read',
   {p_notice_id:aNoticeId,p_is_read:true},payer.session.access_token);
 expect(unauthorizedAck.status).toBeGreaterThanOrEqual(400);
 await race.page.reload({waitUntil:'domcontentloaded'});
 await expect(race.page.getByText('৳173.75').filter({visible:true}).first()).toBeVisible({timeout:15000});
 await expect(race.page.getByText('৳23.50')).toHaveCount(0);
 await race.context.close();
 // The profile navigation above leaves Activity. Return to Activity and reload
 // so this proves the initiating payer view remains the default after refresh.
 await one.page.goto('/?action=history');
 await expect(one.page.getByRole('heading',{name:'Payments and transaction history'})).toBeVisible({timeout:15000});
 await one.page.reload({waitUntil:'domcontentloaded'});
 await expect(one.page.getByRole('button',{name:'Payments I initiated'}))
   .toHaveAttribute('aria-pressed','true',{timeout:15000});
 // The recorded payer, not a beneficiary, can reuse the complete historical
 // transaction. A supported historical year remains selected and editable.
 const repeatCard=one.page.getByTestId('signed-in-payment-activity-cards')
  .locator(':scope > li').filter({hasText:tx!.id}).first();
 await expect(repeatCard).toHaveAttribute('role','button',{timeout:15000});
 await expect(repeatCard.getByRole('button')).toHaveCount(0);
 await repeatCard.click();
 await expect(one.page.getByRole('dialog').getByTestId('pay-again-details')).toBeEnabled();
 await one.page.getByRole('dialog').getByTestId('pay-again-details').click();
 await expect(one.page.getByTestId('pay-again-copy-status')).toContainText(tx!.id);
 await expect(one.page.getByLabel('Payment category').nth(0)).toHaveValue('ADVANCE_TAX');
 await expect(one.page.getByLabel('Payment category').nth(1)).toHaveValue('PENALTY');
 await expect(one.page.getByLabel('Amount (৳)').nth(0)).toHaveValue('150.25');
 await expect(one.page.getByLabel('Amount (৳)').nth(1)).toHaveValue('23.50');
 await expect(one.page.getByLabel('Assessment year').nth(0)).toHaveValue('2026-27');
 await expect(one.page.getByLabel('Assessment year').nth(1)).toHaveValue('2025-26');
 // Reuse remains editable. Simply opening/changing a copy cannot mutate the
 // immutable SQL payment or produce a second receipt.
 await one.page.getByLabel('Assessment year').nth(1).selectOption('2026-27');
 await one.page.getByLabel('Amount (৳)').nth(0).fill('150.30');
 const original=await request('/rest/v1/rpc/sim_my_payment_history',{p_view:'payer'},payer.session.access_token);
 const prior=(original.data as Array<{transactionId:string;totalMinor:number;allocations:Array<{assessmentYear:string;amountMinor:number}>}>)
   .find(row=>row.transactionId===tx!.transactionId);
 expect(prior?.totalMinor).toBe(17375);
 expect(prior?.allocations.map(a=>a.amountMinor)).toEqual([15025,2350]);
 expect(prior?.allocations.map(a=>a.assessmentYear)).toEqual(['2026-27','2025-26']);

 // F-071/F-072: complete Pay Again through the real disposable browser→Auth
 // SQL journey, not merely a copied form. Capture the *actual* UI RPC body
 // without mocking its response or creating any hosted payment.
 const repeatRequests:Record<string,unknown>[]=[];
 one.page.on('request',requestEvent=>{
  if(requestEvent.method()==='POST' &&
     requestEvent.url().includes('/rest/v1/rpc/sim_submit_my_payment')){
    repeatRequests.push(requestEvent.postDataJSON() as Record<string,unknown>);
  }
 });
 await one.page.getByRole('button',{name:'Save payment record'}).click();
 await expect(one.page.getByRole('status').filter({
  hasText:'Payment record saved. Office copy pending; Treasury settlement unverified:'
 })).toBeVisible({timeout:15000});
 expect(repeatRequests).toHaveLength(1);
 const afterRepeat=await request('/rest/v1/rpc/sim_my_payment_history',
  {p_view:'payer'},payer.session.access_token);
 expect(afterRepeat.status).toBe(200);
 type RepeatRow={id:string;transactionId:string;totalMinor:number;
  allocations:Array<{beneficiary:string;assessmentYear:string;amountMinor:number}>};
 const readbackRows=afterRepeat.data as RepeatRow[];
 const repeated=readbackRows.find(row=>row.transactionId!==tx!.transactionId &&
  row.totalMinor===17380 &&
  row.allocations.some(a=>a.beneficiary==='user7'&&a.amountMinor===2350));
 expect(repeated).toBeTruthy();
 expect(repeated!.allocations.map(a=>[a.beneficiary,a.assessmentYear,a.amountMinor]))
  .toEqual([['user6','2026-27',15030],['user7','2026-27',2350]]);
 expect(readbackRows.find(row=>row.transactionId===tx!.transactionId)?.allocations
  .map(a=>a.amountMinor)).toEqual([15025,2350]);
 expect(psql("select count(*) from demo_payment.mirror_outbox o join demo_payment.story_payments p on p.id=o.entity_id where o.entity_type='PAYMENT' and p.data->'details'->>'sourceTransactionId'='"+repeated!.transactionId+"' and o.status='PENDING'")).toBe('1');
 // Exactly the same key and unchanged allocations replay the same source row.
 const replay=await request('/rest/v1/rpc/sim_submit_my_payment',
  repeatRequests[0],payer.session.access_token);
 expect(replay.status,JSON.stringify(replay.data)).toBe(200);
 expect((replay.data as {transactionId:string}).transactionId).toBe(repeated!.transactionId);
 const replayHistory=await request('/rest/v1/rpc/sim_my_payment_history',
  {p_view:'payer'},payer.session.access_token);
 expect(replayHistory.status).toBe(200);
 expect((replayHistory.data as RepeatRow[]).filter(row=>
  row.transactionId===repeated!.transactionId)).toHaveLength(1);
 await one.page.goto('/?action=history');
 await one.page.reload({waitUntil:'domcontentloaded'});
 const repeatedCard=one.page.getByTestId('signed-in-payment-activity-cards')
  .locator(':scope > li').filter({hasText:repeated!.id}).first();
 await expect(repeatedCard.getByText(repeated!.id)).toBeVisible({timeout:15000});

 // Removing a private address-book list must transfer the original contact
 // to another owner-scoped list and preserve its identity/classification.
 // The payer's immutable payment and beneficiary allocation remain readable.
 await one.page.goto('/?action=beneficiaries');
 await expect(one.page.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
 const destinationResponse=await fetch(new URL('/rest/v1/taxpay_beneficiary_lists',u.origin),{
  method:'POST',headers:{apikey:anonKey,Authorization:'Bearer '+payer.session.access_token,
   'Content-Type':'application/json',Prefer:'return=representation'},
  body:JSON.stringify({owner_uid:payer.id,name:'Retained acceptance'}),
 });
 expect(destinationResponse.status).toBe(201);
 const destination=(await destinationResponse.json())[0] as {id:string;owner_uid:string;name:string};
 expect(destination).toMatchObject({owner_uid:payer.id,name:'Retained acceptance'});
 await one.page.reload();
 await expect(one.page.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
 // The approved shared register keeps its advanced list selector behind Filters.
 await one.page.getByRole('button',{name:'Filter',exact:true}).click();
 await expect(one.page.getByRole('button',{name:'Selected list'})).toBeVisible();
 await one.page.getByRole('button',{name:'Selected list'}).click();
 await one.page.getByRole('dialog',{name:'Choose beneficiary list'})
   .getByRole('button',{name:'Edit Profile acceptance'}).click();
 await one.page.getByRole('dialog',{name:'Edit beneficiary list'}).getByRole('button',{name:'Delete list'}).click();
 const confirmDelete=one.page.getByRole('dialog',{name:'Confirm list deletion'});
 await expect(confirmDelete).toContainText('Move the saved beneficiaries');
 await expect(confirmDelete.getByRole('button',{name:'Delete list',exact:true})).toBeDisabled();
 await confirmDelete.getByRole('button',{name:'Transfer to list'}).click();
 await confirmDelete.getByRole('option',{name:'Retained acceptance',exact:true}).click();
 await expect(confirmDelete.getByRole('button',{name:'Delete list',exact:true})).toBeEnabled();
 await confirmDelete.getByRole('button',{name:'Delete list',exact:true}).click();
 await expect(one.page.getByText('Beneficiary list deleted.',{exact:true})).toBeVisible({timeout:15000});

 const listsAfterResponse=await fetch(new URL('/rest/v1/taxpay_beneficiary_lists?select=id&id=eq.'+savedListId,u.origin),{
  headers:{apikey:anonKey,Authorization:'Bearer '+payer.session.access_token}
 });
 expect(listsAfterResponse.status).toBe(200);
 expect(await listsAfterResponse.json()).toEqual([]);
 const contactsAfterResponse=await fetch(new URL('/rest/v1/taxpay_beneficiaries?select=id,owner_uid,list_id,tin,display_name,tag,relationship,other_label&id=eq.'+savedContacts[0].id,u.origin),{
  headers:{apikey:anonKey,Authorization:'Bearer '+payer.session.access_token}
 });
 expect(contactsAfterResponse.status).toBe(200);
 expect(await contactsAfterResponse.json()).toEqual([{...savedContacts[0],list_id:destination.id}]);
 const historyAfterDelete=await request('/rest/v1/rpc/sim_my_payment_history',{p_view:'payer'},payer.session.access_token);
 expect(historyAfterDelete.status).toBe(200);
 const preservedPayment=(historyAfterDelete.data as Array<{transactionId:string;totalMinor:number;allocations:Array<{beneficiary:string;amountMinor:number}>}>)
  .find(row=>row.transactionId===tx!.transactionId);
 expect(preservedPayment?.totalMinor).toBe(17375);
 expect(preservedPayment?.allocations).toEqual(expect.arrayContaining([
  expect.objectContaining({beneficiary:'user7',amountMinor:2350})
 ]));
 await one.page.goto('/?action=history');
 const preservedCard=one.page.getByTestId('signed-in-payment-activity-cards')
  .locator(':scope > li').filter({hasText:tx!.id}).first();
 await expect(preservedCard.getByText(tx!.id)).toBeVisible({timeout:15000});
 await preservedCard.click();
 // The retained address-book display name remains authoritative for the payer UI;
 // the immutable full SQL allocation identity was independently asserted above.
 const preservedAllocations=one.page.getByRole('dialog',{name:'Payment details'}).getByRole('region',{name:'Allocation identities'});
 await expect(preservedAllocations.getByRole('button',{name:'Open beneficiary profile for '+savedContacts[0].display_name})).toBeVisible();
 const maskedTin=savedContacts[0].tin.slice(0,4)+'•'.repeat(savedContacts[0].tin.length-8)+savedContacts[0].tin.slice(-4);
 await expect(preservedAllocations).toContainText(maskedTin);
 await expect(preservedAllocations).not.toContainText(savedContacts[0].tin);
 await expect(preservedAllocations).toContainText(/৳\s*23\.50/);
 await one.context.close();await two.context.close();
});