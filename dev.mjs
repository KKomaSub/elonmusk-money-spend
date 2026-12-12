import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve,extname,sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root=fileURLToPath(new URL('./public',import.meta.url));
const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const assets={
  async fetch(request) {
    const path=new URL(request.url).pathname;
    const file=resolve(root,'.'+(path==='/'?'/index.html':path));
    if(!file.startsWith(root+sep)) return new Response('Not found',{status:404});
    try { return new Response(await readFile(file),{headers:{'Content-Type':type[extname(file)]??'application/octet-stream'}}); }
    catch { return new Response('Not found',{status:404}); }
  },
};
const worker=(await import(pathToFileURL(resolve(root,'_worker.js')))).default;
const memory=new Map();
globalThis.caches={default:{
  async match(key) {
    const item=memory.get(key.url);
    return item && item.until>Date.now()?item.response.clone():undefined;
  },
  async put(key,response) {
    const ttl=Number(response.headers.get('Cache-Control')?.match(/max-age=(\d+)/)?.[1]??0);
    memory.set(key.url,{response,until:Date.now()+ttl*1000});
  },
}};
createServer(async (req,res)=>{
  try {
    const request=new Request(new URL(req.url,'http://localhost'),{method:req.method});
    const response=await worker.fetch(request,{ASSETS:assets},{waitUntil:promise=>promise.catch(console.error)});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch(error) { console.error(error); res.writeHead(500).end('Internal error'); }
}).listen(Number(process.env.PORT||4173),'0.0.0.0',()=>console.log('Musk Market dev server'));
