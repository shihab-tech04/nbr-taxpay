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


Deno.test('logo replacement and restoration clean up only fresh, definitively uncommitted uploads', async ()=>{
  const source=await Deno.readTextFile(new URL('./index.ts',import.meta.url));
  const start=source.indexOf("if(action==='publish-logo'");
  const logo=source.slice(start,source.indexOf("if(action==='publish-banner')",start));
  const update=logo.indexOf(".update({image_path:path");
  const uncertain=logo.indexOf("outcome='uncertain'");
  const rejected=logo.indexOf("outcome='rejected'");
  const committed=logo.indexOf("outcome='committed'");
  if(uncertain<0 || !(uncertain<update && update<rejected && rejected<committed) ||
     !logo.includes("cleanupUncommittedUploads(outcome, uploads") ||
     logo.includes('old.data.image_path') ||
     !source.includes("if(error || !data) return;\n      if(data.image_path!==path) unused.push(path);")) {
    throw new Error('Logo publisher bypassed the artwork recovery policy');
  }
});

Deno.test('Storage uploads are tracked before public verification can fail', async ()=>{
  const source=await Deno.readTextFile(new URL('./index.ts',import.meta.url));
  const upload=source.slice(source.indexOf('async function upload('),source.indexOf('async function removeUnused('));
  const tracked=upload.indexOf('uploads.push(path)');
  if(tracked<0 || tracked>upload.indexOf('const check=await fetch')) {
    throw new Error('A failed public verification can leave an untracked upload');
  }
});

Deno.test('banner cleanup requires a successful historical reference lookup before removal', async ()=>{
  const source=await Deno.readTextFile(new URL('./index.ts',import.meta.url));
  if(!source.includes("db.from('taxpay_site_banner_history')") ||
     !source.includes('if(history.error || !history.data) return;\n    if(!history.data.length) unused.push(path);')) {
    throw new Error('Banner cleanup can remove artwork without confirming history');
  }
});
