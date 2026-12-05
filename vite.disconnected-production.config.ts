import {defineConfig, mergeConfig} from 'vite';
import {fileURLToPath} from 'node:url';
import existing from './vite.config';

// This is exclusively the standalone backend-disabled static artifact.
// A connected build must never resolve the disabled client.
if(process.env.VITE_SUPABASE_DISABLED!=='true' ||
   Boolean(process.env.VITE_SUPABASE_URL?.trim()) ||
   Boolean(process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim())){
  throw new Error('Disconnected build requires explicit disablement and no hosted configuration.');
}

export default defineConfig(mergeConfig(existing,{
  base:'/',
  resolve:{alias:[{
    find:/^@supabase\/supabase-js$/,
    replacement:fileURLToPath(new URL('./src/services/disconnectedSupabaseSdk.ts',import.meta.url)),
  }]},
}));
