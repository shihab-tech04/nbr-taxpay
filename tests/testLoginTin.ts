import {sampleTinForUserNumber} from '../src/data/sampleTinSuggestions';
export function testLoginTin(id:string):string {
  const n=/^user([1-9]|[12][0-9]|30)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
