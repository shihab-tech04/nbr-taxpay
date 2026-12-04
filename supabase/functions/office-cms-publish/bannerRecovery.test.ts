import { cleanupNewBannerUploads, type BannerWriteOutcome } from './bannerRecovery.ts';

for (const outcome of ['not-attempted','rejected','uncertain','committed'] as const) {
  Deno.test('banner recovery cleanup: '+outcome, async () => {
    const calls:string[][]=[];
    await cleanupNewBannerUploads(outcome, ['banners/intro/new.png','banners/intro/new.png'], async paths=>{calls.push(paths);});
    const expected=outcome==='not-attempted'||outcome==='rejected' ? [['banners/intro/new.png']] : [];
    if(JSON.stringify(calls)!==JSON.stringify(expected)) throw new Error('Unexpected cleanup for '+outcome);
  });
}
Deno.test('no cleanup request for empty upload list', async ()=>{
  await cleanupNewBannerUploads('rejected',[],async()=>{throw new Error('Unexpected deletion');});
});
Deno.test('publisher keeps committed artwork on replace and delete', async ()=>{
  const source=await Deno.readTextFile(new URL('./index.ts',import.meta.url));
  const banner=source.slice(source.indexOf("if(action==='publish-banner')"),source.indexOf("return response({error:'Unknown CMS operation'}"));
  if(!banner.includes("outcome='uncertain'")||!banner.includes("outcome='committed'")||
     !banner.includes("cleanupNewBannerUploads(outcome, uploads")||
     /removeUnused\(db,'taxpay-banners',\s*\[prior\./.test(banner)) throw new Error('Publisher removed committed historical artwork or bypassed the cleanup policy');
});
