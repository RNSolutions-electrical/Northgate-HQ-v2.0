import {daybookAppAvailable,daybookManifestFor} from './src/modules/daybook/daybookApp.mjs';
import {catalogueAppAvailable,catalogueManifestFor} from './src/modules/catalogue-app/catalogueApp.mjs';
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
    const appEnv=resolveAppEnvironment(env);
    const manifest=JSON.stringify(estimatorManifestFor(appEnv).manifest);
    const icons=[192,512].map(n=>[n,readFileSync(new URL('./src/modules/estimates/app/estimator-blue-'+n+'.png',import.meta.url))]);
    const favicon=readFileSync(new URL('./src/modules/estimates/app/estimator-icon.svg',import.meta.url));
    for(const prefix of (appEnv==='production'?['','northgate/']:[''])){
     this.emitFile({type:'asset',fileName:prefix+'estimator-app/manifest.webmanifest',source:manifest});
     this.emitFile({type:'asset',fileName:prefix+'estimator-app/favicon.svg',source:favicon});
     for(const [n,source] of icons)this.emitFile({type:'asset',fileName:prefix+'estimator-app/icon-'+n+'.png',source});
    }
   },
  }]:[]),...(catalogueAppAvailable(resolveAppEnvironment(env))?[{
   name:'material-catalogue-manifest',
   apply:'build',
   generateBundle(){
    const appEnv=resolveAppEnvironment(env);
    const manifest=JSON.stringify(catalogueManifestFor(appEnv).manifest);
    const icons=[192,512].map(n=>[n,readFileSync(new URL('./src/modules/catalogue-app/catalogue-icon-'+n+'.png',import.meta.url))]);
    const favicon=readFileSync(new URL('./src/modules/catalogue-app/catalogue-icon.svg',import.meta.url));
    for(const prefix of (appEnv==='production'?['','northgate/']:[''])){
     this.emitFile({type:'asset',fileName:prefix+'catalogue-app/manifest.webmanifest',source:manifest});
     this.emitFile({type:'asset',fileName:prefix+'catalogue-app/favicon.svg',source:favicon});
     for(const [n,source] of icons)this.emitFile({type:'asset',fileName:prefix+'catalogue-app/icon-'+n+'.png',source});
    }
   },
  }]:[]),...(daybookAppAvailable(resolveAppEnvironment(env))?[{
   name:'daybook-install-manifest',
   apply:'build',
   generateBundle(){
    const appEnv=resolveAppEnvironment(env);
    const manifest=JSON.stringify(daybookManifestFor(appEnv).manifest);
    const icons=[192,512].map(n=>[n,readFileSync(new URL('./src/modules/daybook/daybook-icon-'+n+'.png',import.meta.url))]);
    const favicon=readFileSync(new URL('./src/modules/daybook/daybook-icon.svg',import.meta.url));
    for(const prefix of (appEnv==='production'?['','northgate/']:[''])){
     this.emitFile({type:'asset',fileName:prefix+'daybook-app/manifest.webmanifest',source:manifest});
     this.emitFile({type:'asset',fileName:prefix+'daybook-app/favicon.svg',source:favicon});
     for(const [n,source] of icons)this.emitFile({type:'asset',fileName:prefix+'daybook-app/icon-'+n+'.png',source});
    }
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
