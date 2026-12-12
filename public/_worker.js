import { rates } from './wealth.js';
import { bankAreas } from './bank-data.js';

const forbesFeed = 'https://www.forbes.com/forbesapi/person/rtb/0/position/true.json?limit=10';
const forbesProfile = 'https://www.forbes.com/profile/elon-musk/';
const rateFeed = 'https://api.frankfurter.dev/v2/rate/USD/KRW';
const numberSet = ['K','M','B','T'];
const bankAgent = {'User-Agent':'MuskMarket/1.0 (+https://musk-market.pages.dev/)'};

async function resource(url, accept, timeout = 5200, headers = {}) {
  const response = await fetch(url,{headers:{Accept:accept,...headers},signal:AbortSignal.timeout(timeout)});
  if (!response.ok) throw new Error(String(response.status));
  return response;
}

function dateOrNull(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.getUTCFullYear() >= 2020 ? date.toISOString() : null;
}

async function forbes() {
  try {
    const data = await (await resource(forbesFeed,'application/json')).json();
    const person = data.personList?.personsLists?.find(entry=>entry.uri==='elon-musk');
    if (!person || !Number.isFinite(person.finalWorth) || person.finalWorth<=0) throw new Error('Missing Elon Musk');
    return {usd:String(Math.round(person.finalWorth*1e6)),asOf:dateOrNull(person.timestamp??data.personList?.timestamp??data.timestamp),wealthSource:'forbes'};
  } catch {
    const html = await (await resource(forbesProfile,'text/html')).text();
    const significant = html.match(/<(?:div|span)[^>]*class=["'][^"']*profile-info__item-value[^"']*["'][^>]*>\s*\$([\d,.]+)\s*([KMBT])/i);
    const timestamp = html.match(/as of\s*(\d{1,2}\/\d{1,2}\/\d{2,4})/i);
    if (!significant) throw new Error('Forbes profile format changed');
    const amount = Number(significant[1].replaceAll(',','')) * 1000**(numberSet.indexOf(significant[2].toUpperCase())+1);
    return {usd:String(Math.round(amount)),asOf:dateOrNull(timestamp?.[1]),wealthSource:'forbes'};
  }
}

async function fx() {
  const data = await (await resource(rateFeed,'application/json')).json();
  if (!Number.isFinite(data.rate) || data.rate<=0) throw new Error('Missing exchange rate');
  return {krwPerUsd:data.rate,fxDate:data.date??null,fxSource:'frankfurter'};
}

async function cachedFx(cache,request,ctx) {
  const key=new Request(new URL('/api/wealth?fx=1',request.url));
  const current=await cache.match(key);
  if(current) return current.json();
  const quote=await fx();
  ctx.waitUntil(cache.put(key,Response.json(quote,{headers:{'Cache-Control':'public, max-age=900'}})));
  return quote;
}

const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function wealth(request, ctx) {
  const cache = caches.default;
  const key = new Request(new URL('/api/wealth?version=3',request.url));
  const backup = new Request(new URL('/api/wealth?last=1',request.url));
  const current = await cache.match(key);
  if (current) return json(await current.json());
  const [a,b,last] = await Promise.allSettled([forbes(),cachedFx(cache,request,ctx),cache.match(backup).then(hit=>hit?.json())]);
  const previous = last.value;
  const data = {
    ...(a.value ?? {
      usd:previous?.usd??rates.usd,asOf:previous?.asOf??rates.asOf,checkedAt:previous?.checkedAt,
      wealthSource:previous && previous.wealthSource!=='snapshot'?'stale':'snapshot',
    }),
    ...(b.value ?? {
      krwPerUsd:previous?.krwPerUsd??rates.krwPerUsd,fxDate:previous?.fxDate??rates.fxDate,
      fxSource:previous?.fxSource && previous.fxSource!=='reference'?'stale':'reference',
    }),
    ...(a.value?{checkedAt:new Date().toISOString()}:{}),
  };
  const cacheData = ttl=>Response.json(data,{headers:{'Cache-Control':`public, max-age=${ttl}`}});
  ctx.waitUntil(cache.put(key,cacheData(a.value?30:60)));
  if (a.value || b.value) ctx.waitUntil(cache.put(backup,cacheData(86400*7)));
  return json(data);
}

async function ranks(request,ctx) {
  const cache=caches.default;
  const key=new Request(new URL('/api/ranks',request.url));
  const previous=await cache.match(key);
  if(previous) return json(await previous.json());
  try {
    const endpoint=new URL(forbesFeed);
    endpoint.searchParams.set('limit','201');
    const data=await (await resource(endpoint,'application/json',6500)).json();
    const rows=data.personList?.personsLists;
    if(!Array.isArray(rows)) throw new Error('Missing Forbes ranks');
    const worths=rows.filter(p=>p.uri!=='elon-musk'&&Number.isFinite(p.finalWorth)&&p.finalWorth>0)
      .map(p=>Math.round(p.finalWorth*1e6)).sort((a,b)=>b-a).slice(0,200);
    if(worths.length!==200) throw new Error('Incomplete Forbes ranks');
    const estimates={worths};
    ctx.waitUntil(cache.put(key,Response.json(estimates,{headers:{'Cache-Control':'public, max-age=180'}})));
    return json(estimates);
  } catch {
    return json({error:'unavailable'},503);
  }
}

export function distance(aLat,aLon,bLat,bLon) {
  const rad=Math.PI/180;
  const x=Math.sin((bLat-aLat)*rad/2)**2+Math.cos(aLat*rad)*Math.cos(bLat*rad)*Math.sin((bLon-aLon)*rad/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,x)));
}

function entryName(tags) {
  const value = tags['name:ko'] || tags.name || tags['brand:ko'] || tags.brand || tags.operator;
  return typeof value==='string' ? value.trim().slice(0,100) : '';
}

function overpassBanks(data) {
  if (!Array.isArray(data.elements) || data.remark) throw new Error('Incomplete bank data');
  return data.elements.flatMap(entry=>{
    const name = entryName(entry.tags??{});
    const coordinates = entry.center??entry;
    return name && Number.isFinite(coordinates.lat) && Number.isFinite(coordinates.lon)
      ? [{name,lat:coordinates.lat,lon:coordinates.lon}] : [];
  });
}

function mapBanks(data) {
  if (!Array.isArray(data.elements)) throw new Error('Invalid map data');
  const nodes = new Map(data.elements.filter(entry=>entry.type==='node').map(node=>[node.id,node]));
  return data.elements.flatMap(entry=>{
    if (entry.tags?.amenity!=='bank') return [];
    const name = entryName(entry.tags);
    if (!name) return [];
    if (entry.type==='node') return [{name,lat:entry.lat,lon:entry.lon}];
    const members = (entry.nodes??[]).map(id=>nodes.get(id)).filter(Boolean);
    if (!members.length) return [];
    const center = key => (Math.min(...members.map(node=>node[key]))+Math.max(...members.map(node=>node[key])))/2;
    return [{name,lat:center('lat'),lon:center('lon')}];
  });
}

async function fetchBanks(lat,lon) {
  const query = `[out:json][timeout:5];nwr(around:8000,${lat},${lon})["amenity"="bank"];out center;`;
  const providers = ['https://overpass.private.coffee/api/interpreter','https://overpass-api.de/api/interpreter'];
  try {
    return await Promise.any(providers.map(async endpoint => {
      const data = await (await resource(`${endpoint}?data=${encodeURIComponent(query)}`,'application/json',4500,bankAgent)).json();
      return overpassBanks(data);
    }));
  } catch {
    // This small map window is queried only when the filtered Overpass services fail.
    const bbox=[lon-.0075,lat-.006,lon+.0075,lat+.006].map(n=>n.toFixed(4)).join(',');
    const data=await (await resource(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${bbox}`,'application/json',7500,bankAgent)).json();
    return mapBanks(data);
  }
}

function nearestBank(candidates,lat,lon) {
  let nearest = null;
  for (const candidate of candidates) {
    const meters=distance(lat,lon,candidate.lat,candidate.lon);
    if (Number.isFinite(meters) && (!nearest || meters<nearest.meters)) nearest={name:candidate.name,meters};
  }
  return nearest && {...nearest,meters:Math.round(nearest.meters)};
}

function regionalBank(lat,lon) {
  for (const area of bankAreas) {
    const edgeLat=area.rad-Math.abs(area.lat-lat);
    const edgeLon=area.rad*1.28-Math.abs(area.lon-lon);
    if (edgeLat<=0 || edgeLon<=0) continue;
    const closest=nearestBank(area.banks.map(([name,lat,lon])=>({name,lat,lon})),lat,lon);
    const coverage=Math.min(110000*edgeLat,85000*edgeLon);
    if (closest && (closest.meters<coverage || (Math.abs(area.lat-lat)<=.0005 && Math.abs(area.lon-lon)<=.0005))) return closest;
  }
  return null;
}

async function bank(request,ctx) {
  const url = new URL(request.url);
  if (!url.searchParams.get('lat') || !url.searchParams.get('lon')) return json({error:'coordinates'},400);
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat)||!Number.isFinite(lon)||lat<32||lat>39||lon<123||lon>133) return json({error:'region'},400);
  const local=regionalBank(lat,lon);
  if (local) return json(local);
  const gridLat=Number(lat.toFixed(3)), gridLon=Number(lon.toFixed(3));
  const cache = caches.default;
  const key = new Request(new URL(`/api/banks?tile=${gridLat},${gridLon}`,request.url));
  let candidates = await cache.match(key).then(hit=>hit?.json());
  if (!candidates) {
    try {
      candidates = await fetchBanks(gridLat,gridLon);
      ctx.waitUntil(cache.put(key,Response.json(candidates,{headers:{'Cache-Control':'public, max-age=86400'}})));
    } catch {
      return json({error:'unavailable'},503);
    }
  }
  const nearest=nearestBank(candidates,lat,lon);
  return nearest?json(nearest):json({error:'not-found'},404);
}

export default {
  async fetch(request,env,ctx) {
    const route = new URL(request.url).pathname;
    if (route==='/api/wealth' || route==='/api/banks' || route==='/api/ranks') {
      if (request.method!=='GET') return new Response(null,{status:405,headers:{Allow:'GET'}});
      if(route==='/api/wealth') return wealth(request,ctx);
      if(route==='/api/ranks') return ranks(request,ctx);
      return bank(request,ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
