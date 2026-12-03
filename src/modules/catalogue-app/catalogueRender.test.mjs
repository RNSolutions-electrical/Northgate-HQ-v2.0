import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createMemoryRouter,RouterProvider} from 'react-router-dom';

// Exercise the active materials route's real first render, not just its
// permission helper or source structure. No credential or API is needed.
test('opening an allowed Catalogue materials view renders without an initialization error',async()=>{
 const server=await createServer({server:{middlewareMode:true,watch:null,ws:false},appType:'custom',
  define:{'import.meta.env.VITE_SUPABASE_URL':JSON.stringify('https://catalogue-render-test.supabase.co'),'import.meta.env.VITE_SUPABASE_ANON_KEY':JSON.stringify('render-test-key')}});
 const priorWindow=globalThis.window;
 try{
  const {CatalogueBody}=await server.ssrLoadModule('/src/modules/catalogue-app/CatalogueWorkspace.jsx');
  const permissions={permissionSource:'server',canEstimate:true,role:'Estimator',division:'Electrical'};
  const router=createMemoryRouter([{path:'/catalogue/',element:React.createElement(CatalogueBody,{permissions,actor:'synthetic',getToken:()=>{throw Error('No network in render test');}})}],{initialEntries:['/catalogue/']});
  globalThis.window={matchMedia:()=>({matches:false})};
  const html=renderToStaticMarkup(React.createElement(RouterProvider,{router}));
  assert.match(html,/Loading catalogue/);
  assert.match(html,/Install/);
 }finally{
  if(priorWindow===undefined)delete globalThis.window;else globalThis.window=priorWindow;
  await server.close();
 }
});
