import { readFileSync } from 'node:fs';
import { estimatorManifestFor,estimatorWebAvailable } from './src/modules/estimates/app/estimatorApp.mjs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { resolveAppEnvironment, validateBuildEnvironment } from './src/lib/environmentContract.mjs';

// Deployed at rnsolutions.net/northgate — assets must resolve under that path.
// Override with VITE_BASE_PATH if the address ever changes.
const base = process.env.VITE_BASE_PATH
  ? `${process.env.VITE_BASE_PATH.replace(/\/$/, '')}/`
  : '/northgate/';

export default defineConfig(({ command, mode }) => {
  const env = { ...loadEnv(mode, process.cwd(), 'VITE_'), ...process.env };
  if (command === 'build') {
    const missing = ['VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','VITE_CLERK_PUBLISHABLE_KEY'].filter((key) => !env[key]?.trim());
    if (missing.length) throw new Error(`Build stopped: missing ${missing.join(', ')}. Load the target environment before building; do not deploy an unconfigured bundle.`);
    validateBuildEnvironment(env);
  }
  return {
  plugins: [react(), ...(estimatorWebAvailable(resolveAppEnvironment(env),env.VITE_ELECTRICAL_BETA)?[{
   name:'electrical-estimator-manifest',
   apply:'build',
   async generateBundle(){
    this.emitFile({type:'asset',fileName:'estimator-app/manifest.webmanifest',source:JSON.stringify(estimatorManifestFor(resolveAppEnvironment(env)).manifest)});
    const icon=readFileSync(new URL('./public/app-icon-512.png',import.meta.url));
    this.emitFile({type:'asset',fileName:'estimator-app/icon-512.png',source:icon});
    this.emitFile({type:'asset',fileName:'estimator-app/icon-192.png',source:readFileSync(new URL('./public/estimator-icon-192.png',import.meta.url))});
   },
  }]:[])],
  base,
  cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
  server: {
    allowedHosts: ['rnsolutions.net'],
  },
  build: { outDir: 'dist', sourcemap: false },
  };
});
