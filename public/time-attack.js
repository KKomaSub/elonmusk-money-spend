export const difficulties = Object.freeze({
  easy:{label:'쉬움',seconds:300},
  normal:{label:'보통',seconds:180},
  hard:{label:'어려움',seconds:60},
});

export const emptyKit = () => ({cart:{},orders:[]});
export const isDifficulty = key => Object.hasOwn(difficulties,key);

export function beginRun(id,difficulty,budget,wealth,now=Date.now()) {
  return {id,difficulty,wealth,budget:String(budget),deadline:now+difficulties[difficulty].seconds*1000,
    status:'running',endedAt:null,kit:emptyKit()};
}

export function validRun(run) {
  return run&&typeof run.id==='string'&&isDifficulty(run.difficulty)&&
    /^\d{1,20}$/.test(run.budget)&&BigInt(run.budget)>0n&&Number.isFinite(run.deadline)&&
    ['running','won','lost'].includes(run.status)&&run.kit?.cart&&Array.isArray(run.kit.orders);
}

export function runStatus(run,now=Date.now()) {
  if(!run) return 'idle';
  return run.status==='running'&&now>=run.deadline?'lost':run.status;
}

export function remainingMs(run,now=Date.now()) {
  if(!run||runStatus(run,now)==='lost') return 0;
  return Math.max(0,run.deadline-(run.endedAt??now));
}

export function finishRun(run,now,balance) {
  if(!run||run.status!=='running') return false;
  if(now>=run.deadline) {
    run.status='lost';
    run.endedAt=run.deadline;
    return true;
  }
  if(balance!==0n) return false;
  run.status='won';
  run.endedAt=now;
  return true;
}

export function timeDisplay(ms) {
  const sec=Math.ceil(ms/1000);
  return `${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;
}

export function worldRank(balanceKrw,krwPerUsd,worths) {
  if(!Number.isFinite(krwPerUsd)||krwPerUsd<.001||!Array.isArray(worths)||worths.length!==200||
    !worths.every(n=>Number.isSafeInteger(n)&&n>0)) return null;
  const rate=BigInt(Math.round(krwPerUsd*1000));
  const amount=balanceKrw*1000n;
  const rank=1+worths.filter(worth=>BigInt(worth)*rate>amount).length;
  return rank<=200?rank:null;
}
