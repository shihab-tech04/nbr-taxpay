import {expect,test} from '@playwright/test';
import {randomBytes,randomUUID} from 'node:crypto';

// Only disposable loopback Auth + PostgREST. Never run against a hosted project.
test('real account restores its own language and selected beneficiary list in a fresh browser, without leaking to another account',async({browser})=>{
  test.setTimeout(120_000);
  const raw=process.env.TAXPAY_LOCAL_SUPABASE_URL;
  const key=process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
  if(!raw||!key)throw new Error('Disposable Supabase credentials required.');
  const api=new URL(raw);
  // This acceptance case is specifically the 375px owner-switch journey.
  const viewport={width:375,height:812};
  if(api.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(api.hostname))
    throw new Error('Refusing a non-loopback preferences test.');

  const signUp=async()=>{
    const email='preferences-'+randomUUID()+'@example.invalid';
    const password=randomBytes(32).toString('base64url');
    const response=await fetch(new URL('/auth/v1/signup',api.origin),{
      method:'POST',headers:{apikey:key,'content-type':'application/json'},
      body:JSON.stringify({email,password}),
    });
    expect(response.status).toBe(200);
    const body=await response.json();
    const session=body.session??body;
    expect(session.access_token).toBeTruthy();
    return {email,password,session};
  };
  const signIn=async(email:string,password:string)=>{
    const response=await fetch(new URL('/auth/v1/token?grant_type=password',api.origin),{
      method:'POST',headers:{apikey:key,'content-type':'application/json'},
      body:JSON.stringify({email,password}),
    });
    expect(response.status).toBe(200);
    const body=await response.json();
    expect(body.access_token).toBeTruthy();
    return body;
  };
  const url=(session:{access_token:string;refresh_token:string;expires_at?:number})=>
    '/?action=beneficiaries#access_token='+encodeURIComponent(session.access_token)+
    '&refresh_token='+encodeURIComponent(session.refresh_token)+
    '&token_type=bearer&expires_in=3600&expires_at='+
    (session.expires_at??Math.floor(Date.now()/1000)+3600);
  const authUser=async(token:string)=>{
    const response=await fetch(new URL('/auth/v1/user',api.origin),{
      headers:{apikey:key,Authorization:'Bearer '+token}
    });
    expect(response.status).toBe(200);
    return response.json() as Promise<{id:string;user_metadata?:Record<string,unknown>}>;
  };

  const a=await signUp();
  const first=await browser.newContext({baseURL:'http://127.0.0.1:4173',viewport});
  const page=await first.newPage();
  await page.goto(url(a.session));
  await expect(page.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});

  async function addList(name:string){
    await page.getByRole('button',{name:'Create list',exact:true}).first().click();
    const dialog=page.getByRole('dialog',{name:'Create list'});
    await dialog.locator('#beneficiary-create-list-name').fill(name);
    await dialog.getByRole('button',{name:'Create list',exact:true}).click();
    await expect(dialog).toBeHidden();
  }
  await addList('Family');
  await addList('Clients');
  if(await page.locator('#beneficiary-list').count()===0)
    await page.getByRole('button',{name:'Filter',exact:true}).click();
  await expect(page.locator('#beneficiary-list')).toContainText('Clients');
  const ownedLists=await fetch(new URL('/rest/v1/taxpay_beneficiary_lists?select=id,name',api.origin),{
    headers:{apikey:key,Authorization:'Bearer '+a.session.access_token}
  });
  expect(ownedLists.status).toBe(200);
  const own=(await ownedLists.json()) as {id:string;name:string}[];
  const clientsId=own.find(list=>list.name==='Clients')?.id;
  const familyId=own.find(list=>list.name==='Family')?.id;
  expect(clientsId).toBeTruthy();expect(familyId).toBeTruthy();
  await expect.poll(async()=>(await authUser(a.session.access_token)).user_metadata?.taxpay_last_beneficiary_list_id,
    {timeout:10000}).toBe(clientsId);
  await page.locator('#beneficiary-list').click();
  await page.locator('#beneficiary-list-menu').getByRole('button',{name:'Family',exact:true}).click();
  await expect(page.locator('#beneficiary-list')).toContainText('Family');
  // Verify latest selected list was saved to SQL-backed Auth, not just React state.
  await expect.poll(async()=>(await authUser(a.session.access_token)).user_metadata?.taxpay_last_beneficiary_list_id,
    {timeout:10000}).toBe(familyId);

  // Verify an actual tagged contact is owner-scoped SQL data, not a browser
  // preview capability, before starting the second browser session.
  const savedPerson=await fetch(new URL('/rest/v1/taxpay_beneficiaries',api.origin),{
    method:'POST',
    headers:{apikey:key,Authorization:'Bearer '+a.session.access_token,
      'content-type':'application/json',Prefer:'return=representation'},
    body:JSON.stringify({owner_uid:(await (await fetch(new URL('/auth/v1/user',api.origin),{
      headers:{apikey:key,Authorization:'Bearer '+a.session.access_token}
    })).json()).id,list_id:familyId,tin:'000000000047',
      display_name:'Sajid Khan',tag:'friends_family',relationship:'friends'})
  });
  expect(savedPerson.status).toBe(201);

  await page.goto('/?action=account_settings');
  const accountPages=page.getByRole('navigation',{name:'Account pages'});
  await accountPages.getByRole('button',{name:'Profile',exact:true}).click();
  await expect(accountPages.getByRole('button',{name:'Profile',exact:true})).toHaveAttribute('aria-current','page');
  // M02 F-166: actual disposable Auth email stays private until the explicit
  // owner's eye action; signing in must not print it in the account summary.
  const localPart=a.email.slice(0,a.email.indexOf('@'));
  const maskedEmail=localPart.slice(0,2)+'*'.repeat(Math.max(3,localPart.length-2))+'@****.***';
  await expect(page.getByText(maskedEmail,{exact:true})).toBeVisible();
  await expect(page.getByText(a.email,{exact:true})).toHaveCount(0);
  const revealEmail=page.getByRole('button',{name:'Show Account email',exact:true});
  await expect(revealEmail).toBeVisible();
  await expect(page.getByRole('button',{name:'Copy Account email',exact:true})).toBeVisible();
  await revealEmail.click();
  await expect(page.getByText(a.email,{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Hide Account email',exact:true}).click();
  await expect(page.getByText(a.email,{exact:true})).toHaveCount(0);
  await accountPages.getByRole('button',{name:'Profile settings'}).click();
  await expect(page.locator('#taxpay-profile-language')).toBeVisible();
  await page.locator('#taxpay-profile-display-name').fill('Account A profile');
  await page.getByRole('checkbox',{name:'Show my in-app draft notifications'}).uncheck();
  await page.locator('#taxpay-profile-language').selectOption('bn');
  await page.locator('form.taxpayer-account-fields button[type="submit"]').click();
  await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang','bn');
  await expect.poll(async()=>{
    const metadata=(await authUser(a.session.access_token)).user_metadata??{};
    return [metadata.taxpay_display_name,metadata.taxpay_in_app_notifications,metadata.taxpay_language];
  },{timeout:10000}).toEqual(['Account A profile',false,'bn']);
  await expect.poll(async()=>{
    const activity=await fetch(new URL('/rest/v1/taxpay_account_activity?select=event_type,route&owner_uid=eq.'+
      (await authUser(a.session.access_token)).id+'&order=occurred_at.asc',api.origin),{
        headers:{apikey:key,Authorization:'Bearer '+a.session.access_token}
      });
    expect(activity.status).toBe(200);
    return await activity.json() as {event_type:string;route:string|null}[];
  },{timeout:10000}).toEqual(expect.arrayContaining([
    expect.objectContaining({event_type:'PAGE_OPENED',route:'account_profile'}),
    expect.objectContaining({event_type:'PAGE_OPENED',route:'account_settings'}),
    expect.objectContaining({event_type:'BENEFICIARY_LIST_SELECTED',route:'beneficiaries'}),
    expect.objectContaining({event_type:'LANGUAGE_CHANGED',route:'bn'}),
    expect.objectContaining({event_type:'PROFILE_SAVED',route:'account_settings'})
  ]));
  // Sign out immediately after selecting Bangla. The owner preference must
  // finish saving before the session is revoked: no waiting for SQL here.
  await page.locator('.citizen-mobile-menu-trigger').click();
  // The approved Home2 route is the single logout destination. The chosen
  // Bengali preference must survive sign-out; keep the exact URL assertion.
  const signedOutUrl=new URL('/?action=home-2&lang=bn',page.url()).href;
  await page.locator('.citizen-dialog-signout').click();
  await page.waitForURL(signedOutUrl,{waitUntil:'load',timeout:15000});
  // F-017-T03/T04: successful local Auth sign-out clears persisted credentials
  // from either Remember-me storage mode, including after browser reload.
  // This checks the actual browser session, not an invented account identity.
  const storedAuthTokens=()=>page.evaluate(()=>[window.localStorage,window.sessionStorage]
    .flatMap(storage=>Object.keys(storage).filter(key=>/^sb-.*-auth-token$/.test(key))));
  await expect.poll(storedAuthTokens,{timeout:10000}).toEqual([]);
  await page.reload();
  expect(await storedAuthTokens()).toEqual([]);
  await page.goto('/?action=beneficiaries');
  await expect(page.getByText('Account A profile')).toHaveCount(0);
  await expect(page.getByText('Sajid Khan')).toHaveCount(0);
  await first.close();

  const aSession=await signIn(a.email,a.password);
  expect((await authUser(aSession.access_token)).user_metadata?.taxpay_language).toBe('bn');
  const second=await browser.newContext({baseURL:'http://127.0.0.1:4173',viewport});
  const again=await second.newPage();
  expect(again.viewportSize()).toEqual(viewport);
  await again.goto(url(aSession));
  expect(again.viewportSize()).toEqual(viewport);
  await expect(again.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
  await expect(again.locator('.taxpay-citizen-shell')).toHaveAttribute('lang','bn');
  if(await again.locator('#beneficiary-list').count()===0)
    await again.getByRole('button',{name:/^(Filter|ফিল্টার)$/}).click();
  await expect(again.locator('#beneficiary-list')).toContainText('Family');
  await expect(again.getByTestId('beneficiary-records')).toContainText('Sajid Khan');
  await expect(again.getByTestId('beneficiary-records')).toContainText('000*********');
  await expect(again.getByTestId('beneficiary-records')).not.toContainText('000000000047');
  await expect(again.getByTestId('beneficiary-records')).toContainText('বন্ধু');
  await expect((await authUser(aSession.access_token)).user_metadata?.taxpay_display_name).toBe('Account A profile');
  await expect((await authUser(aSession.access_token)).user_metadata?.taxpay_in_app_notifications).toBe(false);
  await again.goto('/?action=account_profile');
  await expect(again.getByRole('heading',{name:'আমার সাম্প্রতিক কার্যক্রম'})).toBeVisible();
  await expect(again.getByText('প্রোফাইল সেটিংস সংরক্ষণ করেছেন · প্রোফাইল সেটিংস')).toBeVisible();
  await expect(again.getByText('ভাষা পরিবর্তন করেছেন · বাংলা')).toBeVisible();
  await again.reload();
  await expect(again.getByRole('heading',{name:'আমার সাম্প্রতিক কার্যক্রম'})).toBeVisible();
  await expect(again.getByText('উপকারভোগীর তালিকা নির্বাচন করেছেন · উপকারভোগী').first()).toBeVisible();

  expect((await authUser(aSession.access_token)).user_metadata?.taxpay_last_beneficiary_list_id).toBe(familyId);
  const aUserId=(await authUser(aSession.access_token)).id;

  const b=await signUp();
  const third=await browser.newContext({baseURL:'http://127.0.0.1:4173',viewport});
  const another=await third.newPage();
  await another.goto(url(b.session));
  expect(another.viewportSize()).toEqual(viewport);
  await expect(another.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
  await expect(another.locator('.taxpay-citizen-shell')).toHaveAttribute('lang','en');
  await expect(another.locator('#beneficiary-list')).toHaveCount(0);
  await expect(another.getByTestId('beneficiary-records')).toHaveCount(0);

  await expect(another.getByText('Sajid Khan')).toHaveCount(0);
  await another.goto('/?action=account_profile');
  await expect(another.getByRole('heading',{name:'My recent activity'})).toBeVisible();
  await expect(another.getByText('No saved activity yet.')).toBeVisible();
  await expect(another.getByText('Account A profile')).toHaveCount(0);
  const isolatedActivity=await fetch(new URL('/rest/v1/taxpay_account_activity?select=id',api.origin),{
    headers:{apikey:key,Authorization:'Bearer '+b.session.access_token}
  });
  expect(isolatedActivity.status).toBe(200);
  expect(await isolatedActivity.json()).toEqual([]);
  const foreignActivity=await fetch(new URL('/rest/v1/taxpay_account_activity',api.origin),{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+b.session.access_token,
      'content-type':'application/json'},
    body:JSON.stringify({owner_uid:aUserId,
      event_type:'PAGE_OPENED',route:'account_profile'})
  });
  expect(foreignActivity.status).toBeGreaterThanOrEqual(400);
  const forgedActivity=await fetch(new URL('/rest/v1/taxpay_account_activity',api.origin),{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+b.session.access_token,
      'content-type':'application/json'},
    body:JSON.stringify({owner_uid:(await authUser(b.session.access_token)).id,
      event_type:'PAYMENT_CONFIRMED',route:'account_profile'})
  });
  expect(forgedActivity.status).toBeGreaterThanOrEqual(400);

  await third.close();

  // Repeat the account switch in the SAME 375px browser context. Separate-context
  // isolation remains above; this also catches stale client state after sign-out.
  await again.locator('.citizen-mobile-menu-trigger').click();
  const ownerASignedOutUrl=new URL('/?action=home-2&lang=bn',again.url()).href;
  await again.locator('.citizen-dialog-signout').click();
  await again.waitForURL(ownerASignedOutUrl,{waitUntil:'load',timeout:15000});
  await again.goto(url(b.session));
  expect(again.viewportSize()).toEqual(viewport);
  await expect(again.getByTestId('beneficiaries-page')).toBeVisible({timeout:15000});
  await expect(again.locator('.taxpay-citizen-shell')).toHaveAttribute('lang','en');
  await expect(again.locator('#beneficiary-list')).toHaveCount(0);
  await expect(again.getByTestId('beneficiary-records')).toHaveCount(0);
  await expect(again.getByText('Sajid Khan')).toHaveCount(0);
  await again.goto('/?action=account_profile');
  await expect(again.getByRole('heading',{name:'My recent activity'})).toBeVisible();
  await expect(again.getByText('No saved activity yet.')).toBeVisible();
  await expect(again.getByText('Account A profile')).toHaveCount(0);

  const sameBrowserBUserId=(await authUser(b.session.access_token)).id;
  const sameBrowserActivity=await fetch(new URL('/rest/v1/taxpay_account_activity?select=id&owner_uid=eq.'+
    sameBrowserBUserId,api.origin),{
      headers:{apikey:key,Authorization:'Bearer '+b.session.access_token}
    });
  expect(sameBrowserActivity.status).toBe(200);
  expect(await sameBrowserActivity.json()).toEqual([]);
  const sameBrowserForeignActivity=await fetch(new URL('/rest/v1/taxpay_account_activity',api.origin),{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+b.session.access_token,
      'content-type':'application/json'},
    body:JSON.stringify({owner_uid:aUserId,event_type:'PAGE_OPENED',route:'account_profile'})
  });
  expect(sameBrowserForeignActivity.status).toBeGreaterThanOrEqual(400);
  const sameBrowserForgedActivity=await fetch(new URL('/rest/v1/taxpay_account_activity',api.origin),{
    method:'POST',headers:{apikey:key,Authorization:'Bearer '+b.session.access_token,
      'content-type':'application/json'},
    body:JSON.stringify({owner_uid:sameBrowserBUserId,event_type:'PAYMENT_CONFIRMED',route:'account_profile'})
  });
  expect(sameBrowserForgedActivity.status).toBeGreaterThanOrEqual(400);

  await second.close();
});

// Exercise the real PostgREST keyset transport and rendered older-activity recovery,
// not only the pure page parser. All fixture rows belong to disposable test Auth.
test('real owner activity paginates 121 saved events with microsecond ordering, retry and account isolation',async({browser})=>{
  test.setTimeout(120_000);
  const raw=process.env.TAXPAY_LOCAL_SUPABASE_URL;
  const key=process.env.TAXPAY_LOCAL_SUPABASE_ANON_KEY;
  if(!raw||!key)throw Error('Disposable Supabase credentials required.');
  const api=new URL(raw);
  if(api.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(api.hostname))
    throw Error('Refusing a non-loopback activity test.');
  async function signUp(){
    const response=await fetch(new URL('/auth/v1/signup',api.origin),{
      method:'POST',headers:{apikey:key!,'content-type':'application/json'},
      body:JSON.stringify({email:'activity-'+randomUUID()+'@example.invalid',password:randomBytes(32).toString('base64url')})
    });
    expect(response.status).toBe(200);
    const body=await response.json();
    const session=body.session??body;
    expect(session.access_token).toBeTruthy();
    const user=await fetch(new URL('/auth/v1/user',api.origin),{
      headers:{apikey:key!,Authorization:'Bearer '+session.access_token}
    });
    expect(user.status).toBe(200);
    return {session,uid:(await user.json()).id as string};
  }
  const a=await signUp(),b=await signUp();
  const headers=(token:string)=>({apikey:key!,Authorization:'Bearer '+token});
  const seeded=Array.from({length:121},(_,i)=>({
    id:randomUUID(),owner_uid:a.uid,event_type:'PAGE_OPENED',route:'dashboard',
    occurred_at:i<61?'2026-01-02T10:00:00.123456+00:00':'2026-01-02T10:00:00.123455+00:00'
  }));
  const write=await fetch(new URL('/rest/v1/taxpay_account_activity',api.origin),{
    method:'POST',headers:{...headers(a.session.access_token),'content-type':'application/json',Prefer:'return=representation'},
    body:JSON.stringify(seeded)
  });
  expect(write.status).toBe(201);
  expect((await write.json()).length).toBe(121);
  const seedIds=new Set(seeded.map(row=>row.id));
  const sql=await fetch(new URL('/rest/v1/taxpay_account_activity?select=id,occurred_at&order=occurred_at.desc,id.desc',api.origin),{
    headers:headers(a.session.access_token)
  });
  expect(sql.status).toBe(200);
  const expected=(await sql.json() as {id:string}[]).map(row=>row.id);
  expect(expected.length).toBe(121);
  const foreign=await fetch(new URL('/rest/v1/taxpay_account_activity?select=id&owner_uid=eq.'+a.uid,api.origin),{
    headers:headers(b.session.access_token)
  });
  expect(foreign.status).toBe(200);
  expect(await foreign.json()).toEqual([]);
  const ctx=await browser.newContext({baseURL:'http://127.0.0.1:4173',viewport:{width:375,height:812}});
  try{
    const page=await ctx.newPage();
    const url=(session:{access_token:string;refresh_token:string;expires_at?:number})=>
      '/?action=account_profile#access_token='+encodeURIComponent(session.access_token)+
      '&refresh_token='+encodeURIComponent(session.refresh_token)+'&token_type=bearer&expires_in=3600&expires_at='+
      (session.expires_at??Math.floor(Date.now()/1000)+3600);
    type RetryPhase='transient'|'terminal'|'recover';
    let retryPhase:RetryPhase='transient';
    const transientCursorRequests:string[]=[];
    const terminalCursorRequests:string[]=[];
    const explicitRetryCursorRequests:string[]=[];
    let signalAutomaticRetry!:()=>void;
    let releaseAutomaticRetry!:()=>void;
    const automaticRetryStarted=new Promise<void>(resolve=>{signalAutomaticRetry=resolve});
    const automaticRetryGate=new Promise<void>(resolve=>{releaseAutomaticRetry=resolve});
    const unavailable=()=>routeFulfillUnavailable();
    async function routeFulfillUnavailable(){
      return new Response('{"message":"disposable pagination retry"}',{
        status:503,headers:{'content-type':'application/json','access-control-allow-origin':'*','access-control-allow-headers':'*'}
      });
    }
    await page.route(u=>u.origin===api.origin&&u.pathname==='/rest/v1/taxpay_account_activity'&&u.searchParams.has('or'),async route=>{
      const u=new URL(route.request().url());
      expect(u.searchParams.get('owner_uid')).toBe('eq.'+a.uid);
      expect(u.searchParams.get('order')).toBe('occurred_at.desc,id.desc');
      expect(u.searchParams.get('limit')).toBe('61');
      const cursor=u.searchParams.get('or')!;
      if(retryPhase==='transient'){
        transientCursorRequests.push(cursor);
        if(transientCursorRequests.length===1)
          return route.fulfill({status:503,contentType:'application/json',body:'{"message":"disposable pagination retry"}',
            headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
        if(transientCursorRequests.length===2){
          signalAutomaticRetry();
          await automaticRetryGate;
        }
        return route.continue();
      }
      if(retryPhase==='terminal'){
        terminalCursorRequests.push(cursor);
        return route.fulfill({status:503,contentType:'application/json',body:'{"message":"disposable pagination retry"}',
          headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
      }
      explicitRetryCursorRequests.push(cursor);
      return route.continue();
    });
    await page.goto(url(a.session));
    const panel=page.locator('[aria-labelledby="account-recent-activity"]');
    await expect(panel.getByRole('heading',{name:'My recent activity'})).toBeVisible({timeout:15000});
    const rows=panel.locator('[data-activity-id]');
    const visibleIds=()=>rows.evaluateAll(items=>items.map(item=>item.getAttribute('data-activity-id')!));
    await expect(rows).toHaveCount(60);
    const first=await visibleIds();
    await panel.getByRole('button',{name:'Show older activity'}).click();
    await automaticRetryStarted;
    await expect(rows).toHaveCount(60);
    expect(await visibleIds()).toEqual(first);
    releaseAutomaticRetry();
    await expect(rows).toHaveCount(120);
    expect(transientCursorRequests).toHaveLength(2);
    expect(transientCursorRequests[0]).toEqual(transientCursorRequests[1]);
    expect(transientCursorRequests[0]).toContain('occurred_at.lt.');
    expect(transientCursorRequests[0]).toContain('id.lt.');
    expect((await visibleIds()).slice(0,60)).toEqual(first);

    retryPhase='terminal';
    const first120=await visibleIds();
    await panel.getByRole('button',{name:'Show older activity'}).click();
    await expect(panel.getByRole('alert')).toHaveText('Could not load older activity.',{timeout:30000});
    expect(await visibleIds()).toEqual(first120);
    expect(terminalCursorRequests).toHaveLength(4);
    expect(new Set(terminalCursorRequests).size).toBe(1);
    expect(terminalCursorRequests[0]).toContain('occurred_at.lt.');
    expect(terminalCursorRequests[0]).toContain('id.lt.');

    retryPhase='recover';
    await panel.getByRole('button',{name:'Retry',exact:true}).click();
    await expect(rows).toHaveCount(121);
    expect(explicitRetryCursorRequests).toHaveLength(1);
    expect(explicitRetryCursorRequests[0]).toEqual(terminalCursorRequests[0]);
    await expect(panel.getByRole('button',{name:'Show older activity'})).toHaveCount(0);
    await expect.poll(async()=>(await visibleIds()).filter(id=>seedIds.has(id))).toEqual(expected);
    const all=await visibleIds();
    expect(all).toHaveLength(121);
    expect(all).toEqual(expected);
    expect(new Set(all).size).toBe(all.length);
    await page.reload();
    await expect(rows).toHaveCount(60);
    await page.locator('.citizen-mobile-menu-trigger').click();
    await page.locator('.citizen-dialog-signout').click();
    await page.waitForURL(u=>u.searchParams.get('action')==='home-2',{waitUntil:'load',timeout:15000});
    await page.goto(url(b.session));
    await expect(panel.getByRole('heading',{name:'My recent activity'})).toBeVisible({timeout:15000});
    await expect(panel.getByRole('button',{name:'Show older activity'})).toHaveCount(0);
    expect((await visibleIds()).filter(id=>seedIds.has(id))).toEqual([]);
  }finally{
    await ctx.close();
  }
});
