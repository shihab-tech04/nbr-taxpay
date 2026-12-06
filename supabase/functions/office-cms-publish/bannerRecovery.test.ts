import { cleanupUncommittedUploads } from './bannerRecovery.ts';

for (const outcome of ['not-attempted','rejected','uncertain','committed'] as const) {
  Deno.test('banner recovery cleanup: '+outcome, async () => {
    const calls:string[][]=[];
    await cleanupUncommittedUploads(outcome, ['banners/intro/new.png','banners/intro/new.png'], async paths=>{calls.push(paths);});
    const expected=outcome==='not-attempted'||outcome==='rejected' ? [['banners/intro/new.png']] : [];
    if(JSON.stringify(calls)!==JSON.stringify(expected)) throw new Error('Unexpected cleanup for '+outcome);
  });
}
Deno.test('no cleanup request for empty upload list', async ()=>{
  await cleanupUncommittedUploads('rejected',[],async()=>{throw new Error('Unexpected deletion');});
});
Deno.test('publisher keeps committed artwork on replace and delete', async ()=>{
  const source=await Deno.readTextFile(new URL('./index.ts',import.meta.url));
  const banner=source.slice(source.indexOf("if(action==='publish-banner')"),source.indexOf("return response({error:'Unknown CMS operation'}"));
  if(!banner.includes("outcome='uncertain'")||!banner.includes("outcome='committed'")||
     !banner.includes("cleanupUncommittedUploads(outcome, uploads")||
     /removeUnused\(db,'taxpay-banners',\s*\[prior\./.test(banner)) throw new Error('Publisher removed committed historical artwork or bypassed the cleanup policy');
});


Deno.test('logo cleanup preserves artwork after an uncertain write or failed reference read', async ()=>{
  const source=await Deno.readTextFile(new URL('./index.ts',import.meta.url));
  const start=source.indexOf("if(action==='publish-logo'");
  const logo=source.slice(start,source.indexOf("if(action==='publish-banner')",start));
  const update=logo.indexOf(".update({image_path:path");
  const uncertain=logo.indexOf("outcome='uncertain'");
  const rejected=logo.indexOf("outcome='rejected'");
  const committed=logo.indexOf("outcome='committed'");
  if(uncertain<0 || !(uncertain<update && update<rejected && rejected<committed) ||
     !logo.includes("cleanupUncommittedUploads(outcome, path ? [path] : []") ||
     !source.includes("if(error || !data) return;\n    const unused=paths.filter(p=>p!==data.image_path)")) {
    throw new Error('Logo publisher bypassed the artwork recovery policy');
  }
});
