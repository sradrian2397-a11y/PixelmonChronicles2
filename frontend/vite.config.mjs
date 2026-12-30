import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
 plugins:[react()],
 base:'/',
 envPrefix:'VITE_CHRONICLES_PUBLIC_',
 server:{host:'127.0.0.1',port:3000,strictPort:true},
 preview:{host:'127.0.0.1'},
 build:{outDir:'build',emptyOutDir:true,sourcemap:false}
});
