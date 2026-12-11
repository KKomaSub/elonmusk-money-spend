import { rates } from './wealth.js';

const forbesFeed = 'https://www.forbes.com/forbesapi/person/rtb?limit=10';
const forbesProfile = 'https://www.forbes.com/profile/elon-musk/';
const rateFeed = 'https://api.frankfurter.dev/v2/rate/USD/KRW';
const numberSet = ['K','M','B','T'];

async function resource(url, accept, timeout = 5200) {
  const response = await fetch(url,{headers:{Accept:accept},signal:AbortSignal.timeout(timeout)});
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

const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function wealth(request, ctx) {
  const cache = caches.default;
  const key = new Request(new URL('/api/wealth',request.url));
  const backup = new Request(new URL('/api/wealth?last=1',request.url));
  const current = await cache.match(key);
  if (current) return json(await current.json());
  const [a,b,last] = await Promise.allSettled([forbes(),fx(),cache.match(backup).then(hit=>hit?.json())]);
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
  ctx.waitUntil(cache.put(key,cacheData(a.value?300:60)));
  if (a.value || b.value) ctx.waitUntil(cache.put(backup,cacheData(86400*7)));
  return json(data);
}

export function distance(aLat,aLon,bLat,bLon) {
  const rad=Math.PI/180;
  const x=Math.sin((bLat-aLat)*rad/2)**2+Math.cos(aLat*rad)*Math.cos(bLat*rad)*Math.sin((bLon-aLon)*rad/2)**2;
  return 12742000*Math.asin(Math.sqrt(Math.min(1,x)));
}

async function bank(request,ctx) {
  const url = new URL(request.url);
  if (!url.searchParams.get('lat') || !url.searchParams.get('lon')) return json({error:'coordinates'},400);
  const lat = Number(url.searchParams.get('lat'));
  const lon = Number(url.searchParams.get('lon'));
  if (!Number.isFinite(lat)||!Number.isFinite(lon)||lat<32||lat>39||lon<123||lon>133) return json({error:'region'},400);
  const gridLat=Number(lat.toFixed(2)), gridLon=Number(lon.toFixed(2));
  const cache = caches.default;
  const key = new Request(new URL(`/api/banks?tile=${gridLat},${gridLon}`,request.url));
  let candidates = await cache.match(key).then(hit=>hit?.json());
  if (!candidates) {
    const query = `[out:json][timeout:5];nwr(around:8000,${gridLat},${gridLon})["amenity"="bank"];out center;`;
    const providers = ['https://overpass.kumi.systems/api/interpreter','https://overpass-api.de/api/interpreter'];
    try {
      candidates = await Promise.any(providers.map(async endpoint => {
        const data = await (await resource(`${endpoint}?data=${encodeURIComponent(query)}`,'application/json',7000)).json();
        if (!Array.isArray(data.elements) || data.remark) throw new Error('Incomplete bank data');
        return data.elements.flatMap(entry=>{
          const tags = entry.tags??{};
          const name = tags['name:ko'] || tags.name || tags['brand:ko'] || tags.brand || tags.operator;
          const coordinates = entry.center??entry;
          return name && Number.isFinite(coordinates.lat) && Number.isFinite(coordinates.lon)
            ? [{name:name.slice(0,100),lat:coordinates.lat,lon:coordinates.lon}] : [];
        });
      }));
      ctx.waitUntil(cache.put(key,Response.json(candidates,{headers:{'Cache-Control':'public, max-age=86400'}})));
    } catch {
      return json({error:'unavailable'},503);
    }
  }
  let nearest = null;
  for (const candidate of candidates) {
    const meters=distance(lat,lon,candidate.lat,candidate.lon);
    if (!nearest || meters<nearest.meters) nearest={name:candidate.name,meters};
  }
  return nearest?json({name:nearest.name,meters:Math.round(nearest.meters)}):json({error:'not-found'},404);
}

export default {
  async fetch(request,env,ctx) {
    const route = new URL(request.url).pathname;
    if (route==='/api/wealth' || route==='/api/banks') {
      if (request.method!=='GET') return new Response(null,{status:405,headers:{Allow:'GET'}});
      return route==='/api/wealth'?wealth(request,ctx):bank(request,ctx);
    }
    return env.ASSETS.fetch(request);
  },
};
