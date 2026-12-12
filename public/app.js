import { categories, products, byId, featured } from './catalog.js?v=5';
import { prepareSearch, searchSuggestions } from './search.js?v=4';
import {
  beginRun, customMinSeconds, customMaxSeconds, difficulties, emptyKit, finishRun,
  isDifficulty, orderThreshold, remainingMs, runDuration, runStatus, timeDisplay,
  validDuration, validRun, worldRank,
} from './time-attack.js?v=5';
import { rates } from './wealth.js';
import { formatWon } from './prices.js';
import { maximumQuantity, stockIssue, stockLeft } from './inventory.js';
import { deliverNotification, enableNotifications, notificationStatus, prepareNotifications } from './notifications.js?v=5';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const format = new Intl.NumberFormat('ko-KR');
const won = value => formatWon(value,state.priceMode);
const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const routeUrl = (params={}) => '#/?'+new URLSearchParams(Object.entries(params).filter(([,v])=>v)).toString();
const categoriesByKey = new Map(categories.map(item=>[item[0],item]));
const availability = {idle:'', loading:'주변 은행을 조회하는 중…', unavailable:'주변 은행을 확인하지 못했습니다. 다시 시도하거나 다른 지역을 선택하세요.', missing:'선택 위치 근처에서 등록된 은행을 찾지 못했습니다.', blocked:'기기 위치를 확인하지 못했습니다. 아래 목록에서 지역을 선택하세요.'};
const regions = [
  ['서울 중구',37.5663,126.9779],['서울 강남',37.4979,127.0276],['서울 여의도',37.5217,126.9242],
  ['부산 서면',35.1579,129.0592],['인천 남동',37.4563,126.7052],['대구 동성로',35.8697,128.5955],
  ['대전 둔산',36.3504,127.3845],['광주 금남로',35.1478,126.9152],['울산 삼산',35.5384,129.3384],
  ['세종 나성',36.4869,127.2639],['수원 팔달',37.2818,127.0182],['성남 판교',37.3948,127.1113],
  ['고양 일산',37.6524,126.7778],['청주 상당',36.6359,127.4906],['천안 신부',36.8207,127.1569],
  ['전주 완산',35.8183,127.1479],['목포 하당',34.8072,126.4275],['춘천 명동',37.8797,127.7297],
  ['원주 중앙',37.3494,127.9504],['창원 상남',35.2217,128.6864],['포항 중앙',36.0364,129.3662],
  ['제주 연동',33.4892,126.4914],
];

const symbols = {
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
  cart:'<path d="M2 3h3l3 12h11l2-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
  receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  wallet:'<path d="M3 7h17v13H3zM3 7l12-4 2 4m3 5h-5v4h5"/>',
  spend:'<path d="M4 19h16M5 15l5-5 4 3 5-7m-5 0h5v5"/>',
  pin:'<path d="M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
};
const icon = name => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${symbols[name]??''}</svg>`;
for (const item of document.querySelectorAll('[data-icon]')) item.insertAdjacentHTML('afterbegin',icon(item.dataset.icon));

function saved(key,fallback) {
  try { return JSON.parse(localStorage.getItem(`musk-market:${key}`)) ?? fallback; } catch { return fallback; }
}
function save(key,value) {
  try { localStorage.setItem(`musk-market:${key}`,JSON.stringify(value)); } catch { /* Use the in-memory session when storage is unavailable. */ }
}

const validWealth = data => data && /^\d{1,16}$/.test(data.usd) && BigInt(data.usd)>0n && Number.isFinite(data.krwPerUsd) && data.krwPerUsd>0 && data.krwPerUsd<100000;
function readRun(fallback=null) {
  const run=saved('time-attack',fallback);
  return validRun(run)&&validWealth(run.wealth)?run:null;
}

function savedMode() {
  try { return sessionStorage.getItem('musk-market:mode')==='attack'; } catch { return false; }
}

const state = {
  wealth:saved('wealth',rates),
  priceMode:saved('price-mode','number'),
  shopKit:saved('kit',emptyKit()),
  run:readRun(), attackMode:savedMode(),
  get kit() { return this.attackMode&&this.run?this.run.kit:this.shopKit; },
  bank:null, bankState:'idle', region:'', bankRequest:null, limit:24,
};
if(!validWealth(state.wealth)) state.wealth=rates;
if(!state.shopKit?.cart||!Array.isArray(state.shopKit.orders)) state.shopKit=emptyKit();
const currentRun = () => state.attackMode?state.run:null;
const canOrder = (now=Date.now()) => !currentRun()||runStatus(state.run,now)==='running';
const purchased = () => state.kit.orders.reduce((sum,order)=>sum+BigInt(order.total),0n);
const liveBudget = () => BigInt(state.wealth.usd)*BigInt(Math.round(state.wealth.krwPerUsd*1000))/1000n;
const budget = () => BigInt(currentRun()?.budget??state.shopKit.completedBudget??liveBudget());
const threshold = () => currentRun()?orderThreshold(runDuration(state.run)):null;
const exceedsLimit = amount => currentRun()!==null&&amount>=threshold();
const limitText = amount => formatWon(amount,'units');
const quantityPattern = /^\d{1,21}$/;
const remainderProduct = byId.get('impact-16');
const isRemainder = product => product.id===remainderProduct.id;
const directFinish = query => query.get('finish')==='1';
const displayWealth = () => currentRun()?.wealth??state.wealth;
const balance = () => {
  const left=budget()-purchased();
  return left>0n?left:0n;
};
const cartItems = () => Object.entries(state.kit.cart).flatMap(([id,qty])=>byId.has(id)&&quantityPattern.test(qty)&&BigInt(qty)>0n?[[byId.get(id),BigInt(qty)]]:[]);
const total = lines => lines.reduce((sum,[product,qty])=>sum+product.price*qty,0n);
const count = () => cartItems().reduce((sum,[,qty])=>sum+qty,0n);
const available = product => stockLeft(product,state.kit.orders);
const affordable = product => {
  const left=balance();
  const ceiling=exceedsLimit(left)?threshold()-1n:left;
  return maximumQuantity(product,state.kit.orders,ceiling);
};
const remainderQuantity = () => canOrder()?affordable(remainderProduct):0n;
const remainderLabel = () => remainderQuantity()===balance()?'잔액 전액 사용':'한도까지 사용';

function checkoutIssue(lines) {
  const amount=total(lines);
  if(!canOrder()) return '타임어택 종료';
  if(!amount) return '결제할 금액 없음';
  if(stockIssue(lines,state.kit.orders)) return '구매 수량 초과';
  if(exceedsLimit(amount)) return '주문 한도 초과';
  if(amount>balance()) return '잔액 부족';
  return '';
}
const dateStr = (value,withTime=true) => {
  const date = new Date(value);
  if (!value || !Number.isFinite(date.valueOf())) return '';
  return new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'short',day:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit'}:{})}).format(date);
};

let toastTimer;
function toast(text) {
  const elem=$('#toast');
  elem.textContent=text;
  elem.hidden=false;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{elem.hidden=true;},3600);
}
function saveKit() {
  if(currentRun()) save('time-attack',state.run);
  else save('kit',state.shopKit);
}
function updateCount() {
  const current=count();
  for(const el of document.querySelectorAll('[data-count]')) {
    el.textContent=current>999n?'999+':format.format(current);
    el.closest('a').setAttribute('aria-label',`장바구니 ${format.format(current)}개`);
  }
}

const usdDisplay = () => `US$${Number(BigInt(displayWealth().usd)/1000000n)/1000}B`;
const rateDisplay = () => {
  const {fxSource,krwPerUsd}=displayWealth();
  const label=fxSource==='reference'?'예시 환율':fxSource==='stale'?'마지막 환율':'환율';
  return `${label} ₩${format.format(krwPerUsd)}`;
};
const spentPercent = () => Math.min(100,Number(purchased()*10000n/budget())/100);

function financeBand() {
  const pct=spentPercent();
  return `<section class="finances" aria-label="재산 및 잔액"><div class="finance-major">
      <div class="balance-label">남은 잔액</div><strong class="balance" data-balance>${won(balance())}</strong>
      <div class="balance-controls"><a class="button finish-balance" data-finish-balance href="#/checkout?finish=1" ${remainderQuantity()?'':'hidden'}>${remainderLabel()}</a><label class="price-setting"><span>가격 표기</span><select id="price-mode"><option value="number" ${state.priceMode==='number'?'selected':''}>숫자</option><option value="units" ${state.priceMode==='units'?'selected':''}>한글 단위</option></select></label>${currentRun()?'':'<button type="button" class="button orange attack-entry" data-open-attack>타임어택</button>'}</div></div>
    <div class="finance-item"><span class="fin-icon">${icon('wallet')}</span><div><small>포브스 추정 재산</small><strong data-usd>${usdDisplay()}</strong><span class="fx" data-fx>${rateDisplay()}</span></div></div>
    <div class="finance-item"><span class="fin-icon">${icon('spend')}</span><div><small>지금까지 사용</small><strong>${won(purchased())}</strong><div class="progress" role="progressbar" aria-label="재산 사용률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div></div></div></section>`;
}

function image(product) {
  const photo=product.photo;
  if(!photo) return '<div class="product-image no-photo"><span>등록된 사진 없음</span></div>';
  if(photo.sheet!==undefined) return `<div class="product-image photo-sheet" aria-hidden="true" style="--sheet:url('/images/photos-${photo.sheet}.webp');--tile-x:${photo.x}%;--tile-y:${photo.y}%"></div>`;
  return `<div class="product-image" data-photo><img loading="lazy" alt="" width="480" height="360" src="${escape(photo.src)}"><span class="photo-error" hidden>사진을 불러오지 못했습니다.</span></div>`;
}

function card(product) {
  const soldOut=available(product)===0n;
  const capped=exceedsLimit(product.price);
  return `<article class="product"><a href="#/product/${product.id}" class="product-link">${image(product)}<div class="product-copy"><span>${product.label}</span><h3>${product.name}</h3><strong>${won(product.price)}</strong>${soldOut?'<small class="sold-out">구매 한도 도달</small>':capped?'<small class="sold-out capped">타임어택 한도 초과</small>':''}</div></a><button class="quick" type="button" data-add="${product.id}" title="장바구니 담기" aria-label="${product.name} 장바구니 담기" ${soldOut||capped||!canOrder()?'disabled':''}>${icon('plus')}</button></article>`;
}

function categoryNav(active) {
  return `<nav class="category-list" aria-label="상품 카테고리">${[['','전체','✦'],...categories].map(([id,label,sign])=>`<a href="${routeUrl(id?{category:id}:{all:1})}" ${active===id?'aria-current="page"':''}><span aria-hidden="true">${sign}</span>${label}</a>`).join('')}</nav>`;
}

function collection(params) {
  const query=(params.get('q')??'').slice(0,100).trim();
  const category=categoriesByKey.has(params.get('category'))?params.get('category'):'';
  const sort=params.get('sort')??'';
  const home=!params.has('all')&&!category&&!query;
  const matchesQuery=prepareSearch(query);
  const matches=products.filter(item=>(!category||item.category===category)&&matchesQuery(`${item.name} ${item.label} ${item.desc} ${item.spec}`));
  if(sort==='asc'||sort==='desc') matches.sort((a,b)=>(a.price===b.price?0:a.price>b.price?1:-1)*(sort==='asc'?1:-1));
  else matches.sort((a,b)=>(featured.includes(a.id)?featured.indexOf(a.id):999)-(featured.includes(b.id)?featured.indexOf(b.id):999));
  collectionItems=matches;
  return `${home?`<section class="hero"><div class="hero-text"><p class="hero-kicker">일론 머스크 재산 쓰기</p><h1>이 돈을<br>어디에 쓸까요?</h1><a class="button orange" href="#/?all=1">쇼핑 시작 ${icon('arrow')}</a></div></section>`:''}
    ${financeBand()}
    ${categoryNav(category)}
    <section class="market" id="market" aria-label="상품 목록">
      <div class="section-head"><div><h${home?'2':'1'}>${query?`‘${escape(query)}’ 검색 결과`:category?categoriesByKey.get(category)[1]:home?'추천 상품':'전체 상품'}</h${home?'2':'1'}><p>상품 ${matches.length}개</p></div>
        <label class="sort"><span class="sr">정렬</span><select id="sort"><option value="">추천순</option><option value="asc" ${sort==='asc'?'selected':''}>낮은 가격순</option><option value="desc" ${sort==='desc'?'selected':''}>높은 가격순</option></select></label></div>
      ${matches.length?`<div class="product-grid">${matches.slice(0,state.limit).map(card).join('')}</div>`:'<p class="empty">검색 결과가 없습니다.</p>'}
      ${matches.length>state.limit?'<button class="button outline more" data-more>상품 더 보기</button>':''}
    </section>`;
}

function selectQuantity(qty,limit,remaining) {
  return `<div class="quantity"><button type="button" data-step="-1" aria-label="수량 줄이기" ${remaining?'':'disabled'}>−</button><input id="quantity" aria-label="수량" inputmode="numeric" pattern="[0-9]*" maxlength="21" value="${qty}" ${remaining?'':'disabled'}><button type="button" data-step="1" aria-label="수량 늘리기" ${remaining?'':'disabled'}>+</button><button type="button" class="allqty" data-max="${limit}" ${limit?'':'disabled'}>최대</button></div>`;
}

function detail(product) {
  if(!product) return '<p class="empty">이 상품을 찾을 수 없습니다. <a href="#/?all=1">전체 상품 보기</a></p>';
  const others=products.filter(item=>item.id!==product.id&&item.category===product.category).slice(0,4);
  const left=available(product);
  const maximum=canOrder()?affordable(product):0n;
  const stockDetails=isRemainder(product)?'잔액 또는 주문 한도까지 선택':`최대 ${format.format(product.stock.limit)}개 · 남은 ${format.format(left)}개`;
  return `${financeBand()}<nav class="crumb"><a href="#/">홈</a><span>›</span><a href="${routeUrl({category:product.category})}">${product.label}</a><span>›</span><span>${product.name}</span></nav>
    <div class="detail">
      <div>${image(product)}</div>
      <div class="detail-copy"><span class="overline">${product.label}</span><h1>${product.name}</h1><strong class="detail-price">${won(product.price)}</strong>${product.desc?`<p>${product.desc}</p>`:''}
      <dl>${product.spec?`<dt>상품 구성</dt><dd>${product.spec}</dd>`:''}<dt>구매 한도</dt><dd>${stockDetails}${product.stock.basis?`<br><span class="stock-note">${product.stock.basis}</span>`:''}${product.stock.basis&&product.stock.source?` · <a href="${escape(product.stock.source)}" target="_blank" rel="noopener">자료 ↗</a>`:''}</dd></dl>
      <div class="detail-controls">${selectQuantity(maximum?1n:0n,maximum,maximum)}<b id="line-total">${won(maximum?product.price:0n)}</b></div>
      <div class="cta detail-buybar"><button class="button outline" type="button" data-detail-add="${product.id}" ${maximum?'':'disabled'}>${icon('cart')} 장바구니 담기</button><button class="button orange" type="button" data-buy="${product.id}" ${maximum?'':'disabled'}>${exceedsLimit(product.price)?'한도 초과':left?'바로 구매':'구매 한도 도달'} ${icon('arrow')}</button></div></div>
    </div><section class="market related"><div class="section-head"><h2>함께 둘러보기</h2></div><div class="product-grid">${others.map(card).join('')}</div></section>`;
}

function linesMarkup(lines,editable) {
  return lines.map(([product,qty])=>`<li class="line">${image(product)}<div class="line-copy"><a href="#/product/${product.id}">${product.name}</a><small>${won(product.price)} / 개</small>
    ${editable?`<form class="line-qty" data-line="${product.id}"><label class="sr" for="qty-${product.id}">수량</label><input id="qty-${product.id}" inputmode="numeric" pattern="[0-9]+" maxlength="21" required value="${qty}"><button type="submit">변경</button></form>`:`<small>수량 ${format.format(qty)}개</small>`}</div>
    <div class="line-amount"><strong>${won(product.price*qty)}</strong>${editable?`<button type="button" data-remove="${product.id}">삭제</button>`:''}</div></li>`).join('');
}

function cart() {
  const lines=cartItems();
  const amount=total(lines);
  const issue=checkoutIssue(lines);
  return `${financeBand()}<div class="section-head page-title"><h1>장바구니</h1><span>${lines.length}종</span></div>
    ${lines.length?`<div class="order-layout"><ul class="lines">${linesMarkup(lines,canOrder())}</ul><section class="summary"><h2>주문 예상 금액</h2>
      <p><span>상품 합계</span><strong>${won(amount)}</strong></p><p class="grand"><span>결제 금액</span><strong>${won(amount)}</strong></p>
      <p class="error" data-cart-warning ${issue?'':'hidden'}>${issue}</p><a class="button orange" data-cart-checkout href="#/checkout" ${issue?'hidden':''}>결제하기</a>
      <a class="continue" href="#/?all=1">상품 더 둘러보기</a></section></div>`:'<div class="empty"><span>장바구니에 담긴 상품이 없습니다.</span><a class="button orange" href="#/?all=1">상품 둘러보기</a></div>'}`;
}

function checkoutLines(params) {
  if(directFinish(params)) {
    const qty=remainderQuantity();
    return qty?[[remainderProduct,qty]]:[];
  }
  const product=byId.get(params.get('item'));
  if(!product) return params.has('item')?[]:cartItems();
  const qty=params.get('qty')??'';
  return quantityPattern.test(qty)&&BigInt(qty)>0n?[[product,BigInt(qty)]]:[];
}

function checkout(params) {
  const lines=checkoutLines(params);
  if(!lines.length) return cart();
  const amount=total(lines);
  return `${financeBand()}<div class="section-head page-title"><h1>결제</h1></div><div class="order-layout">
    <div><ul class="lines" data-checkout-lines>${linesMarkup(lines,false)}</ul><section class="bank-panel">
      <h2>${icon('pin')} 지역 은행 안내</h2>
      <div class="bank-input"><label class="sr" for="region">지역 선택</label><select id="region"><option value="">지역 선택</option>${regions.map(([name],i)=>`<option value="${i}" ${state.region===String(i)?'selected':''}>${name}</option>`).join('')}</select><button class="button outline" data-locate>${icon('pin')} 내 위치 사용</button></div>
      <p id="bank-status" class="bank-status" aria-live="polite"></p><small>지도 데이터 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></small>
    </section></div>
    <section class="summary"><h2>결제 금액</h2><p class="grand"><span>결제</span><strong data-checkout-total>${won(amount)}</strong></p><p><span>결제 후 잔액</span><strong data-checkout-balance>${won(balance()-amount)}</strong></p>
      <small class="checkout-note">실제 결제 없음</small>
      <div class="device-notify" id="device-notify">${notificationPanel()}</div>
      <button class="button orange" data-pay ${amount>balance()?'disabled':''}>${amount>balance()?'잔액 부족':'결제 확정'}</button><a class="continue" href="#/cart">장바구니 가기</a></section></div>`;
}

function orders() {
  return `${financeBand()}<div class="section-head page-title"><h1>주문내역</h1>${state.kit.orders.length&&!currentRun()?'<button class="button outline" data-reset>게임 초기화</button>':''}</div>
    ${state.kit.orders.length?`<div class="orders">${state.kit.orders.map(order=>`<article><div class="order-title"><div><strong>${dateStr(order.date)}</strong><small>결제 완료${order.bank?' · '+escape(order.bank.name):''}</small></div><strong>${won(BigInt(order.total))}</strong></div><ul class="lines">${linesMarkup(order.items.flatMap(([id,qty])=>byId.has(id)?[[byId.get(id),BigInt(qty)]]:[]),false)}</ul></article>`).join('')}</div>`:'<div class="empty"><span>주문내역이 없습니다.</span><a class="button orange" href="#/?all=1">상품 둘러보기</a></div>'}`;
}

let route;
let params;
let collectionItems=[];
let navigationTimer;
let moreTimer;
function render({jump=false,focus=false}={}) {
  const [path,query='']=location.hash.slice(1).split('?');
  params=new URLSearchParams(query);
  route=path??'/';
  const [page,id]=route.split('/').slice(1);
  if(jump) searchInput.value=params.get('q')??'';
  main.innerHTML=page==='product'?detail(byId.get(id)):page==='cart'?cart():page==='checkout'?checkout(params):page==='orders'?orders():collection(params);
  updateCount();
  updateBank();
  renderAttackHud();
  for(const link of document.querySelectorAll('.mobile-nav a')) {
    const active=link.hash==='#/'?!page&&!query:link.hash===location.hash;
    if(active) link.setAttribute('aria-current','page'); else link.removeAttribute('aria-current');
  }
  if(jump) {
    main.removeAttribute('data-enter');
    requestAnimationFrame(()=>main.setAttribute('data-enter',''));
    window.scrollTo(0,0);
  }
  if(focus) main.focus({preventScroll:true});
}

function updateBank() {
  const status=$('#bank-status');
  if(!status) return;
  status.textContent=state.bank?`${state.bank.name} · 약 ${format.format(state.bank.meters)}m`:availability[state.bankState];
  const button=$('[data-pay]');
  if(button) {
    const issue=checkoutIssue(checkoutLines(params));
    button.disabled=Boolean(issue)||state.bankState==='loading'||state.paying;
    button.textContent=issue||'결제 확정';
  }
}

function quantity() {
  const value=$('#quantity')?.value??'';
  return quantityPattern.test(value)?BigInt(value):0n;
}
function detailTotal() {
  const product=byId.get(route?.split('/')[2]);
  const field=$('#line-total');
  if(field&&product) field.textContent=won(quantity()*product.price);
}
function add(id,qty,replace=false) {
  const product=byId.get(id);
  if(!product||qty<=0n) { toast('수량은 1개 이상이어야 합니다.'); return; }
  const previous=BigInt(state.kit.cart[id]??0);
  const next=qty+(replace?0n:previous);
  if(next>previous&&exceedsLimit(product.price*next)) {
    toast('타임어택 주문 한도를 초과했습니다.');
    return;
  }
  if(next>available(product)) {
    toast(`장바구니에 담을 수 있는 최대 수량은 ${format.format(available(product))}개입니다.`);
    return;
  }
  state.kit.cart[id]=String(next);
  saveKit();
  updateCount();
  if(replace) render();
  toast(replace?'수량을 변경했습니다.':`${product.name} 상품을 장바구니에 담았습니다.`);
}

function setBankState(value,bank=null) {
  state.bankState=value;
  state.bank=bank;
  updateBank();
}
async function lookupBank(lat,lon) {
  state.bankRequest?.abort();
  const request=new AbortController();
  state.bankRequest=request;
  setBankState('loading');
  try {
    const res=await fetch(`/api/banks?lat=${lat.toFixed(3)}&lon=${lon.toFixed(3)}`,{signal:request.signal});
    const bank=await res.json();
    if(request.signal.aborted || state.bankRequest!==request) return;
    if(res.ok && typeof bank.name==='string' && Number.isInteger(bank.meters)) setBankState('idle',bank);
    else setBankState(res.status===404?'missing':'unavailable');
  } catch {
    if(!request.signal.aborted && state.bankRequest===request) setBankState('unavailable');
  }
}
let locationAttempt=0;

function locate() {
  if(!navigator.geolocation) { setBankState('blocked'); return; }
  state.bankRequest?.abort();
  state.region='';
  $('#region').value='';
  const attempt=++locationAttempt;
  setBankState('loading');
  navigator.geolocation.getCurrentPosition(({coords})=>{
    if(attempt===locationAttempt) lookupBank(coords.latitude,coords.longitude);
  },()=>{
    if(attempt===locationAttempt) setBankState('blocked');
  },{enableHighAccuracy:false,timeout:9000,maximumAge:300000});
}

function notificationPanel(status=notificationStatus()) {
  if(status==='enabled') return '<span>기기 알림 켜짐</span>';
  if(status==='denied') return '<span>기기 알림이 차단되어 있습니다.</span>';
  if(status==='unsupported') return '';
  return `<button type="button" class="button outline" data-alert-permission>${status==='error'?'알림 설정 다시 시도':'기기 알림 켜기'}</button>`;
}

window.addEventListener('market-notification-status',()=>{
  const panel=$('#device-notify');
  if(panel) panel.innerHTML=notificationPanel();
});

async function sendReceipt(order) {
  const sent=await deliverNotification({
    title:order.bank?`머스크 마켓 · ${order.bank.name}`:'머스크 마켓 · 결제 완료',
    body:`결제 완료 · ${won(BigInt(order.total))} 사용`,
    tag:`musk-order-${order.id}`,
  });
  if(dialog.open && dialog.dataset.order===order.id) {
    const slot=$('#receipt-alert');
    slot.textContent=sent?'':'기기 알림을 보내지 못했습니다.';
  }
}

function receipt(order,cleared=false) {
  dialog.innerHTML=`<div class="dialog-icon">${icon('check')}</div><h2 id="dialog-title">${cleared?'머스크가 파산했습니다!':'결제 완료'}</h2>${cleared?(currentRun()?`<p>${timeDisplay(remainingMs(state.run))} 남기고 클리어했습니다.</p>`:'<p>남은 잔액 0원</p>'):`<p>잔액에서 <strong>${won(BigInt(order.total))}</strong>을 사용했습니다.</p>`}
  <div class="bank-note">${icon('pin')} <span>${order.bank?`가까운 은행 · <strong>${escape(order.bank.name)}</strong><br><small>선택 위치에서 약 ${format.format(order.bank.meters)}m</small>`:'지역 은행 정보 없음'}</span></div>
  <p id="receipt-alert" class="notify-status" role="status"></p><form method="dialog"><button class="button orange">확인</button></form>`;
  dialog.dataset.order=order.id;
  dialog.showModal();
  if(cleared) celebrate();
  if(notificationStatus()==='enabled') void sendReceipt(order);
}

function reloadKit(runId) {
  if((currentRun()?.id??null)!==runId) return false;
  if(runId) {
    const latest=readRun(state.run);
    if(latest?.id!==runId) return false;
    state.run=latest;
  } else {
    state.shopKit=saved('kit',state.shopKit);
  }
  return true;
}

function changeCart(change) {
  const runId=currentRun()?.id??null;
  return purchaseLock(()=>{
    if(reloadKit(runId)&&canOrder()) change();
  });
}

function commitPayment(checkoutParams,reviewed,runId) {
  if(location.hash.slice(1).split('?')[0]!=='/checkout'||!reloadKit(runId)) return;
  const lines=checkoutLines(checkoutParams);
  if(reviewed!==cartSignature(lines)) {
    render();
    toast('결제 금액을 다시 확인해주세요.');
    return;
  }
  const issue=checkoutIssue(lines);
  if(issue) { toast(issue); updateBank(); return; }
  const amount=total(lines);
  const now=Date.now();
  if(!canOrder(now)) { void tickAttack(); return; }
  const order={
    id:crypto.randomUUID(),date:new Date(now).toISOString(),total:String(amount),
    items:lines.map(([p,q])=>[p.id,String(q)]),bank:state.bank,
  };
  state.kit.orders.unshift(order);
  if(!checkoutParams.has('item')&&!directFinish(checkoutParams)) state.kit.cart={};
  const cleared=balance()===0n;
  if(cleared) {
    if(runId) finishRun(state.run,now,0n);
    else state.shopKit.completedBudget=String(purchased());
  }
  saveKit();
  location.hash='/orders';
  receipt(order,cleared);
}

const cartSignature=lines=>lines.map(([product,qty])=>`${product.id}:${qty}`).join('|');

async function pay() {
  if(!canOrder()||state.bankState==='loading'||state.paying) return;
  if(!state.bank && state.bankState==='idle') {
    $('#region')?.focus();
    toast('지역을 선택하거나 내 위치를 사용하세요.');
    return;
  }
  const checkoutParams=params;
  const reviewed=cartSignature(checkoutLines(checkoutParams));
  const runId=currentRun()?.id??null;
  state.paying=true;
  updateBank();
  try {
    await purchaseLock(()=>commitPayment(checkoutParams,reviewed,runId));
  } finally {
    state.paying=false;
    updateBank();
  }
}

function doReset() {
  dialog.innerHTML='<h2 id="dialog-title">게임 초기화</h2><p>주문내역과 장바구니를 비웁니다.</p><form method="dialog" class="cta"><button class="button outline">취소</button><button class="button orange" value="reset">초기화</button></form>';
  dialog.returnValue='';
  dialog.addEventListener('close',()=>{
    if(dialog.returnValue!=='reset') return;
    state.shopKit=emptyKit();
    saveKit();
    location.hash='/';
    toast('게임을 초기화했습니다.');
  },{once:true});
  dialog.showModal();
}

const searchForm=$('#search-form');
const searchInput=$('#search');
const suggestionsList=$('#search-suggestions');
const searchBox=searchForm.parentElement;
const popular=['테슬라 로드스터','백악관','RTX 5090','독도','오레오','슈퍼요트'];
const searchTerms=[...new Set([...popular,...products.map(p=>p.name),...categories.map(([,label])=>label)])];
let suggestions=[];
let selectedSuggestion=-1;

function dismissSuggestions() {
  suggestionsList.hidden=true;
  searchInput.setAttribute('aria-expanded','false');
  searchInput.removeAttribute('aria-activedescendant');
  selectedSuggestion=-1;
}

function showSuggestions() {
  suggestions=searchSuggestions(searchInput.value,searchTerms,popular);
  if(!suggestions.length) { dismissSuggestions(); return; }
  selectedSuggestion=-1;
  searchInput.removeAttribute('aria-activedescendant');
  suggestionsList.innerHTML=suggestions.map((term,i)=>`<li id="search-option-${i}" role="option" aria-selected="false" data-suggestion="${i}">${icon('search')}<span>${escape(term)}</span></li>`).join('');
  suggestionsList.hidden=false;
  searchInput.setAttribute('aria-expanded','true');
}

function searchFor(term) {
  dismissSuggestions();
  const next=routeUrl({q:term.trim(),all:1});
  if(location.hash===next) navigate();
  else location.hash=next;
}

searchInput.addEventListener('focus',showSuggestions);
searchInput.addEventListener('input',showSuggestions);
searchInput.addEventListener('click',()=>{if(suggestionsList.hidden) showSuggestions();});
searchInput.addEventListener('keydown',event=>{
  if(event.isComposing || event.keyCode===229) return;
  if(event.key==='Escape'&&!suggestionsList.hidden) {
    event.preventDefault();
    dismissSuggestions();
  }
  if(event.key==='ArrowDown'||event.key==='ArrowUp') {
    if(suggestionsList.hidden) showSuggestions();
    if(suggestionsList.hidden) return;
    event.preventDefault();
    const direction=event.key==='ArrowDown'?1:-1;
    selectedSuggestion=selectedSuggestion===-1?(direction===1?0:suggestions.length-1):(selectedSuggestion+direction+suggestions.length)%suggestions.length;
    for(const [index,option] of [...suggestionsList.children].entries()) option.setAttribute('aria-selected',String(index===selectedSuggestion));
    searchInput.setAttribute('aria-activedescendant',`search-option-${selectedSuggestion}`);
  }
  if(event.key==='Enter'&&selectedSuggestion>=0&&!suggestionsList.hidden) {
    event.preventDefault();
    searchFor(suggestions[selectedSuggestion]);
  }
});
searchBox.addEventListener('focusout',event=>{if(!searchBox.contains(event.relatedTarget)) dismissSuggestions();});
suggestionsList.addEventListener('pointerdown',event=>event.preventDefault());
suggestionsList.addEventListener('click',event=>{
  const option=event.target.closest('[data-suggestion]');
  if(option) searchFor(suggestions[Number(option.dataset.suggestion)]);
});
document.addEventListener('pointerdown',event=>{if(!searchBox.contains(event.target)) dismissSuggestions();});
searchForm.addEventListener('submit',event=>{
  event.preventDefault();
  searchFor(searchInput.value);
});

const loadingDelay=125;
function navigate() {
  clearTimeout(navigationTimer);
  clearTimeout(moreTimer);
  dismissSuggestions();
  state.limit=24;
  const loader=$('#view-loading');
  const hash=location.hash;
  const [,query]=hash.split('?');
  const message=hash.startsWith('#/product/')?'상품 불러오는 중…':new URLSearchParams(query).has('q')?'검색 중…':'';
  const finish=()=>{
    main.removeAttribute('aria-busy');
    loader.hidden=true;
    navigationTimer=null;
    render({jump:true,focus:!dialog.open});
  };
  if(!message) { finish(); return; }
  main.setAttribute('aria-busy','true');
  loader.textContent=message;
  loader.hidden=false;
  navigationTimer=setTimeout(finish,loadingDelay);
}

function showMore(button,keyboard) {
  const grid=$('.product-grid');
  if(!grid||button.disabled) return;
  const initial=state.limit;
  button.disabled=true;
  button.dataset.loading='';
  button.textContent='상품 불러오는 중…';
  grid.setAttribute('aria-busy','true');
  moreTimer=setTimeout(()=>{
    grid.removeAttribute('aria-busy');
    if(!grid.isConnected) return;
    state.limit+=24;
    grid.insertAdjacentHTML('beforeend',collectionItems.slice(initial,state.limit).map(card).join(''));
    const hasMore=state.limit<collectionItems.length;
    if(!hasMore) button.remove();
    else { button.disabled=false; delete button.dataset.loading; button.textContent='상품 더 보기'; }
    if(keyboard) grid.children[initial]?.querySelector('a').focus({preventScroll:true});
  },loadingDelay);
}

main.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button) return;
  const data=button.dataset;
  if('openAttack' in data) showAttackMenu();
  if(data.add) void changeCart(()=>add(data.add,1n));
  if(data.detailAdd) {
    const qty=quantity();
    void changeCart(()=>add(data.detailAdd,qty));
  }
  if(data.buy) {
    if(!canOrder()) return;
    const qty=quantity();
    if(qty<=0n) { toast('수량은 1개 이상이어야 합니다.'); return; }
    const product=byId.get(data.buy);
    if(qty>available(product)) { toast('이 상품의 구매 한도를 초과했습니다.'); return; }
    const issue=checkoutIssue([[product,qty]]);
    if(issue) { toast(issue); return; }
    location.hash=isRemainder(product)&&qty===remainderQuantity()
      ?'/checkout?finish=1'
      :`/checkout?${new URLSearchParams({item:data.buy,qty:String(qty)})}`;
  }
  if('more' in data) showMore(button,event.detail===0);
  if(data.remove) void changeCart(()=>{
    delete state.kit.cart[data.remove];
    saveKit();
    render();
    toast('장바구니에서 상품을 삭제했습니다.');
  });
  if(data.step || data.max) {
    const product=byId.get(route.split('/')[2]);
    const left=affordable(product);
    const next=data.max?BigInt(data.max):quantity()+BigInt(data.step);
    $('#quantity').value=String(left===0n?0n:next<1n?1n:next>left?left:next);
    detailTotal();
  }
  if('locate' in data) locate();
  if('pay' in data) void pay();
  if('alertPermission' in data) {
    button.disabled=true;
    void enableNotifications().then(status=>{
      const destination=$('#device-notify');
      if(destination) destination.innerHTML=notificationPanel(status);
    });
  }
  if('reset' in data) doReset();
});

main.addEventListener('submit',event=>{
  if(!event.target.matches('[data-line]')) return;
  event.preventDefault();
  const value=event.target.querySelector('input').value;
  if(quantityPattern.test(value)) void changeCart(()=>add(event.target.dataset.line,BigInt(value),true));
});
main.addEventListener('input',event=>{if(event.target.id==='quantity') detailTotal();});
main.addEventListener('error',event=>{
  if(!event.target.matches('[data-photo] img')) return;
  event.target.hidden=true;
  event.target.nextElementSibling.hidden=false;
},true);
main.addEventListener('change',event=>{
  if(event.target.id==='price-mode') {
    const qty=$('#quantity')?.value;
    state.priceMode=event.target.value;
    save('price-mode',state.priceMode);
    render();
    if(qty && $('#quantity')) { $('#quantity').value=qty; detailTotal(); }
    $('#price-mode').focus({preventScroll:true});
  }
  if(event.target.id==='sort') {
    const next=new URLSearchParams(params);
    if(event.target.value) next.set('sort',event.target.value); else next.delete('sort');
    location.hash=`/?${next}`;
  }
  if(event.target.id==='region') {
    locationAttempt++;
    state.region=event.target.value;
    state.bankRequest?.abort();
    if(state.region==='') { setBankState('idle'); return; }
    const [,lat,lon]=regions[Number(state.region)];
    lookupBank(lat,lon);
  }
});

window.addEventListener('hashchange',navigate);
window.addEventListener('storage',event=>{
  if(event.key==='musk-market:kit') {
    state.shopKit=saved('kit',emptyKit());
    if(!currentRun()) render();
  }
  if(event.key==='musk-market:time-attack'&&state.attackMode) {
    state.run=readRun();
    render();
    void tickAttack();
  }
});

function showCurrentWealth() {
  const values={
    '[data-balance]':won(balance()),
    '[data-usd]':usdDisplay(),
    '[data-fx]':rateDisplay(),
  };
  const remaining=$('[data-checkout-balance]');
  if(remaining) {
    const lines=checkoutLines(params);
    const amount=total(lines);
    values['[data-checkout-balance]']=won(balance()-amount);
    if(directFinish(params)) {
      values['[data-checkout-total]']=won(amount);
      $('[data-checkout-lines]').innerHTML=linesMarkup(lines,false);
    }
  }
  const finish=$('[data-finish-balance]');
  if(finish) {
    finish.hidden=!remainderQuantity();
    finish.textContent=remainderLabel();
  }
  for(const [selector,value] of Object.entries(values)) {
    const field=$(selector);
    if(field&&field.textContent!==value) field.textContent=value;
  }
  const progress=$('.progress');
  if(progress) {
    const pct=spentPercent();
    progress.setAttribute('aria-valuenow',String(pct));
    progress.firstElementChild.style.width=`${pct}%`;
  }
  const max=$('[data-max]');
  if(max) {
    const next=affordable(byId.get(route.split('/')[2]));
    max.dataset.max=String(next);
    for(const control of main.querySelectorAll('[data-buy],[data-detail-add],.quantity button,.quantity input')) {
      control.disabled=next===0n;
    }
  }
  const checkoutLink=$('[data-cart-checkout]');
  if(checkoutLink) {
    const issue=checkoutIssue(cartItems());
    checkoutLink.hidden=Boolean(issue);
    const warning=$('[data-cart-warning]');
    warning.hidden=!issue;
    warning.textContent=issue;
  }
  if(remaining) updateBank();
}

let wealthRequest=false;
async function syncWealth() {
  if(document.hidden||wealthRequest) return;
  wealthRequest=true;
  try {
    const res=await fetch('/api/wealth',{cache:'no-store',signal:AbortSignal.timeout(12000)});
    if(!res.ok) return;
    const data=await res.json();
    if(!validWealth(data)) return;
    if(data.wealthSource==='snapshot' && state.wealth.wealthSource!=='snapshot') Object.assign(data,{
      wealthSource:'stale',usd:state.wealth.usd,asOf:state.wealth.asOf,checkedAt:state.wealth.checkedAt,
    });
    if(data.fxSource==='reference' && state.wealth.fxSource!=='reference') Object.assign(data,{
      fxSource:'stale',krwPerUsd:state.wealth.krwPerUsd,fxDate:state.wealth.fxDate,
    });
    if(data.usd!==state.wealth.usd||data.krwPerUsd!==state.wealth.krwPerUsd||data.fxSource!==state.wealth.fxSource) {
      state.wealth=data;
      if(!currentRun()) showCurrentWealth();
      save('wealth',data);
    } else {
      state.wealth=data;
    }
  } catch {
    // Estimates stay visible while the upstream service is unreachable.
  } finally {
    wealthRequest=false;
  }
}

const hud=$('#attack-hud');
let renderedHud='';
let shownFailure='';
let expiring=false;
const purchaseLock = change => navigator.locks?navigator.locks.request('musk-market:purchase',change):Promise.resolve(change());

function renderAttackHud() {
  const run=currentRun();
  const status=runStatus(run);
  const key=run?`${run.id}:${status}`:'';
  if(key===renderedHud) return;
  renderedHud=key;
  hud.hidden=!run;
  if(!run) { hud.replaceChildren(); return; }
  const result=status==='won'?'클리어':status==='lost'?'시간 초과':'';
  hud.innerHTML=`<div class="wrap attack-hud-inner"><span class="attack-tag">타임어택 · ${difficulties[run.difficulty]?.label??'직접 설정'}</span>
    ${result?`<strong role="status">${result}</strong>`:`<strong class="attack-clock" role="timer" aria-label="남은 시간">${timeDisplay(remainingMs(run))}</strong>`}
    ${result?'':`<small class="attack-cap">주문당 ${limitText(threshold())} 미만</small>`}
    <div class="attack-actions">${result?'<button type="button" class="button orange" data-open-attack>다시 도전</button>':''}<button type="button" class="button outline" data-exit-attack>일반 모드</button></div></div>`;
}

function chooseAttackMode(active) {
  state.attackMode=active;
  try { sessionStorage.setItem('musk-market:mode',active?'attack':'shop'); } catch { /* Keep the mode for this tab. */ }
  dismissSuggestions();
  clearTimeout(navigationTimer);
  clearTimeout(moreTimer);
  main.removeAttribute('aria-busy');
  $('#view-loading').hidden=true;
  if(location.hash!=='#/') location.hash='/';
  else { state.limit=24; render({jump:true,focus:true}); }
}

function showAttackMenu() {
  state.run=readRun(state.run);
  delete dialog.dataset.failure;
  delete dialog.dataset.order;
  dialog.innerHTML=`<h2 id="dialog-title">타임어택</h2><p>시간 안에 잔액을 0원으로 만드세요.</p>
    <div class="attack-levels">${Object.entries(difficulties).map(([id,{label,seconds}])=>`<button type="button" class="button outline" data-start-attack="${id}"><strong>${label}</strong><span>${seconds/60}분</span><small>${limitText(orderThreshold(seconds))} 미만</small></button>`).join('')}</div>
    <form id="custom-attack" class="custom-attack">
      <strong>시간 직접 설정</strong>
      <div class="custom-fields">
        <label><input type="number" name="minutes" min="0" max="60" required value="2" inputmode="numeric" aria-label="분">분</label>
        <label><input type="number" name="seconds" min="0" max="59" required value="0" inputmode="numeric" aria-label="초">초</label>
        <button class="button orange" type="submit">시작</button>
      </div>
      <output aria-live="polite"></output>
    </form>
    ${!currentRun()&&state.run?`<button type="button" class="button outline attack-resume" data-resume-attack>${runStatus(state.run)==='running'?'이어서 하기':'지난 결과 보기'}</button>`:''}
    <form method="dialog"><button class="button outline">닫기</button></form>`;
  updateCustomDuration();
  if(!dialog.open) dialog.showModal();
}

function updateCustomDuration() {
  const form=$('#custom-attack');
  if(!form) return null;
  const duration=form.elements.minutes.valueAsNumber*60+form.elements.seconds.valueAsNumber;
  const valid=validDuration(duration)&&form.checkValidity();
  form.querySelector('output').textContent=valid
    ?`주문당 ${limitText(orderThreshold(duration))} 미만`
    :`${customMinSeconds}초~${customMaxSeconds/60}분 사이로 설정하세요.`;
  form.querySelector('button').disabled=!valid;
  return valid?duration:null;
}

async function startAttack(difficulty,duration) {
  if(!isDifficulty(difficulty)&&!(difficulty==='custom'&&validDuration(duration))) return;
  await purchaseLock(()=>{
    state.run=beginRun(crypto.randomUUID(),difficulty,liveBudget(),{...state.wealth},Date.now(),duration);
    save('time-attack',state.run);
    dialog.close();
    chooseAttackMode(true);
    void tickAttack();
  });
}

async function showFailure(run) {
  if(shownFailure===run.id) return;
  shownFailure=run.id;
  delete dialog.dataset.order;
  dialog.dataset.failure=run.id;
  const left=balance();
  dialog.innerHTML=`<h2 id="dialog-title">머스크가 파산하지 못하였습니다</h2><p id="attack-rank" role="status" hidden></p>
    <p>남은 잔액 <strong>${won(left)}</strong></p><div class="cta attack-failure-actions">
    <button type="button" class="button orange" data-open-attack>다시 도전</button>
    <form method="dialog"><button class="button outline">확인</button></form></div>`;
  if(!dialog.open) dialog.showModal();
  try {
    const res=await fetch('/api/ranks',{signal:AbortSignal.timeout(9000)});
    if(!res.ok) return;
    const {worths}=await res.json();
    const rank=worldRank(left,run.wealth.krwPerUsd,worths);
    const line=$('#attack-rank');
    if(!rank||!line||!dialog.open||dialog.dataset.failure!==run.id) return;
    line.textContent=`머스크는 아직도 전세계 부자 ${rank}위입니다`;
    line.hidden=false;
  } catch { /* Rank is shown only when the Forbes list is available. */ }
}

function celebrate() {
  if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const confetti=document.createElement('div');
  const colors=['#f0592a','#ffcf65','#8bded3','#f894b2','#b8a4ff'];
  confetti.className='attack-confetti';
  confetti.setAttribute('aria-hidden','true');
  confetti.innerHTML=Array.from({length:48},(_,i)=>{
    const side=i%2===0?-1:1;
    const travel=side*(20+Math.round(Math.random()*41));
    return `<i style="--travel:${travel}vw;--lift:${-20-Math.round(Math.random()*29)}vh;--turn:${Math.round(Math.random()*900)-450}deg;--delay:${(i%11)*25}ms;--paper:${colors[i%colors.length]}"></i>`;
  }).join('');
  dialog.append(confetti);
  setTimeout(()=>confetti.remove(),2600);
}

async function tickAttack() {
  const run=currentRun();
  if(!run) return;
  const now=Date.now();
  const status=runStatus(run,now);
  if(status==='running') {
    const clock=hud.querySelector('.attack-clock');
    const remaining=remainingMs(run,now);
    const time=timeDisplay(remaining);
    if(clock&&clock.textContent!==time) clock.textContent=time;
    if(clock) clock.toggleAttribute('data-urgent',remaining<=10000);
    return;
  }
  if(status==='lost'&&run.status==='running'&&!expiring) {
    expiring=true;
    try {
      await purchaseLock(()=>{
        if(!reloadKit(run.id)) return;
        if(finishRun(state.run,Date.now(),balance())) saveKit();
        render();
        if(state.run.status==='lost') void showFailure(state.run);
      });
    } finally { expiring=false; }
  } else if(run.status==='lost') {
    renderAttackHud();
    void showFailure(run);
  }
}

hud.addEventListener('click',event=>{
  if(event.target.closest('[data-open-attack]')) showAttackMenu();
  if(event.target.closest('[data-exit-attack]')) chooseAttackMode(false);
});
dialog.addEventListener('input',updateCustomDuration);
dialog.addEventListener('submit',event=>{
  if(event.target.id!=='custom-attack') return;
  event.preventDefault();
  const duration=updateCustomDuration();
  if(duration!==null) void startAttack('custom',duration);
});
dialog.addEventListener('click',event=>{
  const start=event.target.closest('[data-start-attack]');
  if(start) {
    for(const button of dialog.querySelectorAll('[data-start-attack]')) button.disabled=true;
    void startAttack(start.dataset.startAttack);
  }
  if(event.target.closest('[data-open-attack]')) showAttackMenu();
  if(event.target.closest('[data-resume-attack]')) {
    dialog.close();
    shownFailure='';
    chooseAttackMode(true);
    void tickAttack();
  }
});

render({jump:true});
void tickAttack();
setInterval(tickAttack,250);
document.addEventListener('visibilitychange',tickAttack);
prepareNotifications();
void syncWealth();
setInterval(syncWealth,15000);
document.addEventListener('visibilitychange',syncWealth);
window.addEventListener('online',syncWealth);
