export const normalizeSearch = text => text.normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/[\s\p{P}]+/gu,'');

const initials='ᄀᄁᄂᄃᄄᄅᄆᄇᄈᄉᄊᄋᄌᄍᄎᄏᄐᄑᄒ';
function matchesAt(needle,text,start) {
  for(let i=0;i<needle.length;i++) {
    const char=text[start+i];
    if(needle[i]===char) continue;
    const initial=initials.indexOf(needle[i]);
    if(initial<0||!char) return false;
    const code=char.charCodeAt(0)-0xac00;
    if(code<0||code>=11172||Math.floor(code/588)!==initial) return false;
  }
  return true;
}

export function prepareSearch(query) {
  const needles=query.trim().split(/\s+/).map(normalizeSearch).filter(Boolean);
  return text=>{
    const normalized=normalizeSearch(text);
    return needles.every(needle=>{
      for(let i=0;i<=normalized.length-needle.length;i++) {
        if(matchesAt(needle,normalized,i)) return true;
      }
      return false;
    });
  };
}

export function searchSuggestions(query,terms,popular) {
  const needle=normalizeSearch(query);
  if(!needle) return popular;
  return terms.filter(prepareSearch(query))
    .sort((a,b)=>Number(!matchesAt(needle,normalizeSearch(a),0))-Number(!matchesAt(needle,normalizeSearch(b),0))||a.length-b.length)
    .slice(0,6);
}
