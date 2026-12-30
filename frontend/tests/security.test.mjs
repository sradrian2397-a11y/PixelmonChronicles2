import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('production uses same-origin API, Vite disables source maps and dev stays on loopback',()=>{
 assert.match(read('src/utils/env.js'),/import\.meta\.env\.DEV\?`http:\/\/\$\{devHost\}:3020`:''/);
 assert.match(read('vite.config.mjs'),/sourcemap:false/);assert.match(read('vite.config.mjs'),/host:'127\.0\.0\.1'/);
});
test('all inspected unsafe transports use the non-safelisted write header',()=>{
 assert.match(read('src/utils/requestSecurity.js'),/X-Chronicles-Request/);
 assert.match(read('src/utils/shopClient.js'),/attachRequestSecurity\(axios\.create/);
 assert.match(read('src/App.jsx'),/X-Chronicles-Request/);
 assert.match(read('src/index.jsx'),/import '\.\/utils\/requestSecurity'/);
});
test('admin page permission comes from authenticated server identity',()=>{
 assert.match(read('src/components/ProtectedRoute.jsx'),/admin&&user\.rol!=='administrador'/);
 assert.match(read('src/components/ProtectedRoute.jsx'),/api\/auth\/me/);
});
