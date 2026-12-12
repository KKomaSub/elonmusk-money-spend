const numberFormat = new Intl.NumberFormat('ko-KR');

export function formatWon(value,mode='number') {
  const amount=BigInt(value);
  if(mode!=='units'||amount===0n) return `${numberFormat.format(amount)}원`;
  const prefix=amount<0n?'−':'';
  let rest=amount<0n?-amount:amount;
  const terms=[];
  for(const [unit,label] of [[10000000000000000n,'경'],[1000000000000n,'조'],[100000000n,'억'],[10000n,'만'],[1n,'']]) {
    const count=rest/unit;
    if(count) terms.push(`${numberFormat.format(count)}${label}`);
    rest%=unit;
  }
  return `${prefix}${terms.join(' ')}원`;
}
