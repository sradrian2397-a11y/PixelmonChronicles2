import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {orderedStores,SUPPORT_STORE_CODE,formatSupportPrice,localSupportImage} from '../src/utils/supportPacks.mjs';
import {authViewScope} from '../src/utils/navigationMotion.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('Chronicles is first and informational support packs second, preserving all other stores',()=>{
 const rows=[{code:'pixelmon',id:1},{code:'server',id:2},{code:'artifacts',id:3},{code:'apoyo',id:4}];
 assert.deepEqual(orderedStores(rows).map(s=>s.code),['server','apoyo','pixelmon','artifacts']);
 assert.equal(orderedStores(rows)[0],rows[1]);assert.equal(rows[0].code,'pixelmon');
 assert.equal(orderedStores([])[0].code,SUPPORT_STORE_CODE);
});
test('support catalog reads authenticated display-only data and has no purchase transport',()=>{
 const view=read('src/components/SupportPacks.jsx');
 assert.match(view,/axios\.get\(ENV\.REACT_APP_BACKEND_URL\+'\/api\/home\/support-packs'/);
 assert.doesNotMatch(view,/axios\.(?:post|put|delete|patch)|shopClient|onSubmit|<form\b/i);
 assert.match(view,/Adquisición no disponible/);
 assert.match(read('src/pages/Shops.jsx'),/support\?<SupportPacks/);
});
test('only the shop path family may preserve the authorized catalog; no admin scope overlap',()=>{
 for(const route of ['/tiendas','/tiendas/server','/tiendas/apoyo'])assert.equal(authViewScope(route),'/tiendas');
 for(const route of ['/admin/users','/admin/shops','/account','/carrito','/tiendas/server/extra'])assert.equal(authViewScope(route),route);
 const gate=read('src/components/ProtectedRoute.jsx');assert.match(gate,/\[pathname,scope,admin,attempt\]/);assert.match(gate,/scope==='\/tiendas'&&previous.status==='ok'/);assert.match(gate,/admin&&user\.rol!=='administrador'/);
});
test('motion respects reduced-motion preference, only invokes native transitions for supported browsers',()=>{
 assert.match(read('src/utils/navigationMotion.mjs'),/prefers-reduced-motion: reduce/);
 assert.match(read('src/styles/ChroniclesMotion.scss'),/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(read('src/pages/Shops.jsx'),/typeof document\.startViewTransition!=='function'/);
 assert.match(read('src/pages/Shops.jsx'),/commit&&commit\.code===shopCode/);
});

test('catalog editor supports prices in cents, editable items and revision-protected save',()=>{
 assert.match(formatSupportPrice(250),/2,50/);
 assert.match(formatSupportPrice(300),/3/);
 assert.equal(localSupportImage('/img/shops/minecraft/bread.png'),'/img/shops/minecraft/bread.png');
 for(const bad of ['https://evil.example/x.png','/img/../private.png','/img/x.svg','/img/a%2f.png'])assert.equal(localSupportImage(bad),'');
 const editor=read('src/pages/AdminSupportPacks.jsx');
 assert.match(editor,/axios\.put\(API,\{revision:saved.revision,content:draft\}/);
 assert.match(editor,/Añadir manualmente/);
 assert.match(editor,/Límite semanal propuesto/);
 assert.match(read('src/App.jsx'),/path="\/admin\/support-packs" element=\{<ProtectedRoute>/);
 assert.match(read('src/components/SupportPacks.jsx'),/Pack repetible de suministros/);
});
test('Pokédex route skips the page-wide fade, navbar cannot apply backdrop blur',()=>{
 assert.match(read('src/components/ProtectedRoute.jsx'),/chronicles-route-entry-pokedex/);
 const css=read('src/styles/ChroniclesMotion.scss');
 assert.match(css,/#root \.chronicles-route-entry-pokedex \{animation:none;\}/);
 assert.match(css,/#root \.App \.navbar,.*backdrop-filter:none/);
 assert.match(css,/dialog\.chronicles-modal:not\(/);
});
