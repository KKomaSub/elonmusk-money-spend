export const normalizeSearch = text => text.normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/[\s\p{P}]+/gu,'');

export function searchSuggestions(query, terms, popular) {
  const needle=normalizeSearch(query);
  if(!needle) return popular;
  return terms.filter(term=>normalizeSearch(term).includes(needle))
    .sort((a,b)=>Number(!normalizeSearch(a).startsWith(needle))-Number(!normalizeSearch(b).startsWith(needle)) || a.length-b.length)
    .slice(0,6);
}
