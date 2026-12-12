import { categories, products, byId, featured } from './catalog.js?v=2';
import { heroPhoto } from './photos.js';
import { rates } from './wealth.js';
import { formatWon } from './prices.js';
import { maximumQuantity, stockIssue, stockLeft } from './inventory.js';
import { deliverNotification, enableNotifications, notificationStatus, prepareNotifications } from './notifications.js';

const $ = selector => document.querySelector(selector);
const main = $('#main');
const dialog = $('#dialog');
const format = new Intl.NumberFormat('ko-KR');
const won = value => formatWon(value,state.priceMode);
const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[ch]);
const normalize = value => value.normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/[\s\p{P}]+/gu,'');
const forbes = 'https://www.forbes.com/real-time-billionaires/';
const routeUrl = (params={}) => '#/?'+new URLSearchParams(Object.entries(params).filter(([,v])=>v)).toString();
const categoriesByKey = new Map(categories.map(item=>[item[0],item]));
const availability = {idle:'결제 알림에 표시할 은행을 찾으려면 지역을 선택하세요.', loading:'주변 은행을 조회하는 중…', unavailable:'주변 은행을 확인하지 못했습니다. 다시 시도하거나 다른 지역을 선택하세요.', missing:'선택 위치 근처에서 등록된 은행을 찾지 못했습니다.', blocked:'기기 위치를 확인하지 못했습니다. 아래 목록에서 지역을 선택하세요.'};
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
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3"/>',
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
const state = {
  wealth: saved('wealth',rates),
  priceMode: saved('price-mode','number'),
  kit: saved('kit',{cart:{},orders:[]}),
  bank: null, bankState:'idle', region:'', bankRequest:null, limit:24,
};
if (!validWealth(state.wealth)) state.wealth=rates;
if (!state.kit || !state.kit.cart || !Array.isArray(state.kit.orders)) state.kit={cart:{},orders:[]};
const purchased = () => state.kit.orders.reduce((sum,order)=>sum+BigInt(order.total),0n);
const budget = () => BigInt(state.wealth.usd)*BigInt(Math.round(state.wealth.krwPerUsd*1000))/1000n;
const balance = () => budget()-purchased();
const cartItems = () => Object.entries(state.kit.cart).flatMap(([id,qty])=>byId.has(id)&&/^\d{1,18}$/.test(qty)&&BigInt(qty)>0n?[[byId.get(id),BigInt(qty)]]:[]);
const total = lines => lines.reduce((sum,[product,qty])=>sum+product.price*qty,0n);
const count = () => cartItems().reduce((sum,[,qty])=>sum+qty,0n);
const available = product => stockLeft(product,state.kit.orders);
const affordable = product => maximumQuantity(product,state.kit.orders,balance());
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
function saveKit() { save('kit',state.kit); }
function updateCount() {
  const current=count();
  for(const el of document.querySelectorAll('[data-count]')) {
    el.textContent=current>999n?'999+':format.format(current);
    el.closest('a').setAttribute('aria-label',`장바구니 ${format.format(current)}개`);
  }
}

function wealthStatus() {
  const {wealthSource,asOf,checkedAt}=state.wealth;
  if(wealthSource==='forbes') return `Forbes 연동 · ${dateStr(asOf) || dateStr(checkedAt) || '최근 확인'}`;
  if(wealthSource==='stale') return `Forbes 마지막 수신값 · ${dateStr(asOf||checkedAt)}`;
  return `Forbes 기준값 · ${dateStr(asOf)}`;
}

function financeBand() {
  const {wealthSource,fxSource,krwPerUsd}=state.wealth;
  const used=purchased();
  const pct=Number(used*10000n/budget())/100;
  return `<section class="finances" aria-label="재산 및 잔액"><div class="finance-major">
      <div class="balance-label"><span class="online ${wealthSource==='forbes'?'live':''}"></span> 남은 가상 잔액</div>
      <strong class="balance">${won(balance())}</strong>
      <div class="finance-tools"><a class="data-link" href="${forbes}" target="_blank" rel="noopener">${wealthStatus()} ↗</a>
      <label class="price-setting"><span>가격 표기</span><select id="price-mode"><option value="number" ${state.priceMode==='number'?'selected':''}>숫자</option><option value="units" ${state.priceMode==='units'?'selected':''}>한글 단위</option></select></label></div></div>
    <div class="finance-item"><span class="fin-icon">${icon('wallet')}</span><div><small>포브스 추정 재산</small><strong>US$${Number(BigInt(state.wealth.usd)/1000000n)/1000}B</strong><span class="fx" title="USD 1 기준 원화 환산">${fxSource==='reference'?'예시 환율':fxSource==='stale'?'마지막 환율':'기준 환율'} ₩${format.format(krwPerUsd)}</span></div></div>
    <div class="finance-item"><span class="fin-icon">${icon('spend')}</span><div><small>지금까지 사용</small><strong>${won(used)}</strong><div class="progress" role="progressbar" aria-label="재산 사용률" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100,pct)}"><span style="width:${Math.min(100,pct)}%"></span></div></div></div></section>`;
}

function image(product) {
  const photo=product.photo;
  if(!photo) return `<div class="product-image no-photo"><span>등록된 사진 없음</span></div>`;
  if(photo.sheet!==undefined) return `<div class="product-image photo-sheet" role="img" aria-label="${escape(photo.title)}" style="--sheet:url('/images/photos-${photo.sheet}.webp');--tile-x:${photo.x}%;--tile-y:${photo.y}%"></div>`;
  return `<div class="product-image" data-photo><img loading="lazy" alt="${escape(photo.title)}" width="480" height="360" src="${escape(photo.src)}"><span class="photo-error" hidden>사진을 불러오지 못했습니다.</span></div>`;
}

function photoCredit({photo}) {
  if(!photo) return '';
  return `<p class="caption">${photo.match==='reference'?'참고 사진 · ':''}<a href="${escape(photo.href)}" target="_blank" rel="noopener">사진 출처 ↗</a>${photo.artist?' · '+escape(photo.artist):''}${photo.license?` · <a href="${escape(photo.licenseUrl)}" target="_blank" rel="noopener">${escape(photo.license)}</a>`:''}${photo.sheet!==undefined?' · 크롭':''}</p>`;
}

function card(product) {
  const soldOut=available(product)===0n;
  return `<article class="product"><a href="#/product/${product.id}" class="product-link">${image(product)}<div class="product-copy"><span>${product.label}</span><h3>${product.name}</h3><strong>${won(product.price)}</strong>${soldOut?'<small class="sold-out">구매 한도 도달</small>':''}</div></a><button class="quick" type="button" data-add="${product.id}" title="장바구니 담기" aria-label="${product.name} 장바구니 담기" ${soldOut?'disabled':''}>${icon('plus')}</button></article>`;
}

function categoryNav(active) {
  return `<nav class="category-list" aria-label="상품 카테고리">${[['','전체','✦'],...categories].map(([id,label,sign])=>`<a href="${routeUrl(id?{category:id}:{all:1})}" ${active===id?'aria-current="page"':''}><span aria-hidden="true">${sign}</span>${label}</a>`).join('')}</nav>`;
}

function collection(params) {
  const query=(params.get('q')??'').slice(0,100).trim();
  const category=categoriesByKey.has(params.get('category'))?params.get('category'):'';
  const sort=params.get('sort')??'';
  const home=!params.has('all')&&!category&&!query;
  const matches=products.filter(item=>(!category||item.category===category)&&(!query||normalize(`${item.name} ${item.label} ${item.desc} ${item.spec}`).includes(normalize(query))));
  if(sort==='asc'||sort==='desc') matches.sort((a,b)=>(a.price===b.price?0:a.price>b.price?1:-1)*(sort==='asc'?1:-1));
  else matches.sort((a,b)=>(featured.includes(a.id)?featured.indexOf(a.id):999)-(featured.includes(b.id)?featured.indexOf(b.id):999));
  $('#search').value=query;
  return `${home?`<section class="hero"><div class="hero-text"><p class="hero-kicker"><span></span> 일론 머스크 재산 쓰기</p><h1>이 돈을<br>어디에 쓸까요?</h1><p class="hero-desc">전기차부터 무인도까지.<br class="mobile-br"> 머스크의 재산으로 쇼핑해 보세요.</p><a class="button orange" href="#/?all=1">쇼핑 시작 ${icon('arrow')}</a></div>${heroPhoto.href?`<a class="hero-credit" href="${escape(heroPhoto.href)}" target="_blank" rel="noopener" title="${escape(heroPhoto.artist??'')} · ${escape(heroPhoto.license??'')}">로드스터 사진 출처 ↗</a>`:''}</section>`:''}
    ${financeBand()}
    ${categoryNav(category)}
    <section class="market" id="market" aria-label="상품 목록">
      <div class="section-head"><div><h${home?'2':'1'}>${query?`‘${escape(query)}’ 검색 결과`:category?categoriesByKey.get(category)[1]:home?'추천 상품':'전체 상품'}</h${home?'2':'1'}><p>상품 ${matches.length}개</p></div>
        <label class="sort"><span class="sr">정렬</span><select id="sort"><option value="">추천순</option><option value="asc" ${sort==='asc'?'selected':''}>낮은 가격순</option><option value="desc" ${sort==='desc'?'selected':''}>높은 가격순</option></select></label></div>
      ${matches.length?`<div class="product-grid">${matches.slice(0,state.limit).map(card).join('')}</div>`:'<p class="empty">검색 조건에 맞는 상품이 없습니다. 다른 검색어로 검색해 보세요.</p>'}
      ${matches.length>state.limit?'<button class="button outline more" data-more>상품 더 보기</button>':''}
    </section>`;
}

function selectQuantity(qty,limit,remaining) {
  return `<div class="quantity"><button type="button" data-step="-1" aria-label="수량 줄이기" ${remaining?'':'disabled'}>−</button><input id="quantity" aria-label="수량" inputmode="numeric" pattern="[0-9]*" maxlength="18" value="${qty}" ${remaining?'':'disabled'}><button type="button" data-step="1" aria-label="수량 늘리기" ${remaining?'':'disabled'}>+</button><button type="button" class="allqty" data-max="${limit}" ${limit?'':'disabled'}>최대</button></div>`;
}

function detail(product) {
  if(!product) return '<p class="empty">이 상품을 찾을 수 없습니다. <a href="#/?all=1">전체 상품 보기</a></p>';
  const others=products.filter(item=>item.id!==product.id&&item.category===product.category).slice(0,4);
  const left=available(product);
  const maximum=affordable(product);
  const stockDetails=product.id==='impact-16'?'가상 잔액만큼 선택':`최대 ${format.format(product.stock.limit)}개 · 남은 ${format.format(left)}개`;
  return `${financeBand()}<nav class="crumb"><a href="#/">홈</a><span>›</span><a href="${routeUrl({category:product.category})}">${product.label}</a><span>›</span><span>${product.name}</span></nav>
    <div class="detail">
      <div>${image(product)}${photoCredit(product)}</div>
      <div class="detail-copy"><span class="overline">${product.label}</span><h1>${product.name}</h1><strong class="detail-price">${won(product.price)}</strong><p>${product.desc}</p>
      <dl><dt>상품 구성</dt><dd>${product.spec}</dd><dt>구매 한도</dt><dd>${stockDetails}<br><span class="stock-note">${product.stock.basis}</span>${product.stock.source?` · <a href="${escape(product.stock.source)}" target="_blank" rel="noopener">자료 ↗</a>`:''}</dd><dt>구매 유형</dt><dd>가상 결제</dd></dl>
      <div class="detail-controls">${selectQuantity(left?1n:0n,maximum,left)}<b id="line-total">${won(left?product.price:0n)}</b></div>
      <div class="cta"><button class="button outline" type="button" data-detail-add="${product.id}" ${left?'':'disabled'}>${icon('cart')} 장바구니 담기</button><button class="button orange" type="button" data-buy="${product.id}" ${maximum?'':'disabled'}>${left?'바로 구매':'구매 한도 도달'} ${icon('arrow')}</button></div></div>
    </div><section class="market related"><div class="section-head"><h2>함께 둘러보기</h2></div><div class="product-grid">${others.map(card).join('')}</div></section>`;
}

function linesMarkup(lines,editable) {
  return lines.map(([product,qty])=>`<li class="line">${image(product)}<div class="line-copy"><a href="#/product/${product.id}">${product.name}</a><small>${won(product.price)} / 개</small>
    ${editable?`<form class="line-qty" data-line="${product.id}"><label class="sr" for="qty-${product.id}">수량</label><input id="qty-${product.id}" inputmode="numeric" pattern="[0-9]+" maxlength="18" required value="${qty}"><button type="submit">변경</button></form>`:`<small>수량 ${format.format(qty)}개</small>`}</div>
    <div class="line-amount"><strong>${won(product.price*qty)}</strong>${editable?`<button type="button" data-remove="${product.id}">삭제</button>`:''}</div></li>`).join('');
}

function cart() {
  const lines=cartItems();
  const amount=total(lines);
  const unavailable=stockIssue(lines,state.kit.orders);
  return `${financeBand()}<div class="section-head page-title"><h1>장바구니</h1><span>${lines.length}종</span></div>
    ${lines.length?`<div class="order-layout"><ul class="lines">${linesMarkup(lines,true)}</ul><section class="summary"><h2>주문 예상 금액</h2>
      <p><span>상품 합계</span><strong>${won(amount)}</strong></p><p><span>배송비</span><strong>0원</strong></p><p class="grand"><span>가상 결제 금액</span><strong>${won(amount)}</strong></p>
      ${unavailable?`<p class="error">${unavailable.name} 상품이 구매 한도를 초과했습니다.</p>`:amount>balance()?'<p class="error">잔액이 부족합니다. 장바구니 수량을 줄여주세요.</p>':'<a class="button orange" href="#/checkout">가상 결제하기</a>'}
      <a class="continue" href="#/?all=1">상품 더 둘러보기</a></section></div>`:'<div class="empty"><span>장바구니에 담긴 상품이 없습니다.</span><a class="button orange" href="#/?all=1">상품 둘러보기</a></div>'}`;
}

function checkoutLines(params) {
  const product=byId.get(params.get('item'));
  if(!product) return params.has('item')?[]:cartItems();
  const qty=params.get('qty')??'';
  return /^\d{1,18}$/.test(qty)&&BigInt(qty)>0n?[[product,BigInt(qty)]]:[];
}

function checkout(params) {
  const lines=checkoutLines(params);
  if(!lines.length) return cart();
  const amount=total(lines);
  return `${financeBand()}<div class="section-head page-title"><h1>가상 결제</h1></div><div class="order-layout">
    <div><ul class="lines">${linesMarkup(lines,false)}</ul><section class="bank-panel">
      <h2>${icon('pin')} 지역 은행 안내</h2><p>선택한 지역의 중심점이나 내 위치를 기준으로 가까운 은행을 찾습니다.</p>
      <div class="bank-input"><label class="sr" for="region">지역 선택</label><select id="region"><option value="">지역 선택</option>${regions.map(([name],i)=>`<option value="${i}" ${state.region===String(i)?'selected':''}>${name}</option>`).join('')}</select><button class="button outline" data-locate>${icon('pin')} 내 위치 사용</button></div>
      <p id="bank-status" class="bank-status" aria-live="polite"></p><small>기기 위치는 은행 조회에만 사용됩니다. © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a></small>
    </section></div>
    <section class="summary"><h2>결제 금액</h2><p class="grand"><span>가상 결제</span><strong>${won(amount)}</strong></p><p><span>결제 후 잔액</span><strong>${won(balance()-amount)}</strong></p>
      <div class="checkout-note">${icon('lock')} 가상 잔액에서만 차감됩니다.</div>
      <div class="device-notify" id="device-notify">${notificationPanel()}</div>
      <button class="button orange" data-pay ${amount>balance()?'disabled':''}>${amount>balance()?'잔액 부족':'가상 결제 확정'}</button><a class="continue" href="#/cart">장바구니 가기</a></section></div>`;
}

function orders() {
  return `${financeBand()}<div class="section-head page-title"><h1>주문내역</h1>${state.kit.orders.length?'<button class="button outline" data-reset>게임 초기화</button>':''}</div>
    ${state.kit.orders.length?`<div class="orders">${state.kit.orders.map(order=>`<article><div class="order-title"><div><strong>${dateStr(order.date)}</strong><small>가상 결제 완료${order.bank?' · '+escape(order.bank.name):''}</small></div><strong>${won(BigInt(order.total))}</strong></div><ul class="lines">${linesMarkup(order.items.flatMap(([id,qty])=>byId.has(id)?[[byId.get(id),BigInt(qty)]]:[]),false)}</ul></article>`).join('')}</div>`:'<div class="empty"><span>가상 주문내역이 없습니다.</span><a class="button orange" href="#/?all=1">상품 둘러보기</a></div>'}`;
}

let route;
let params;
function render({jump=false,focus=false}={}) {
  const [path,query='']=location.hash.slice(1).split('?');
  params=new URLSearchParams(query);
  route=path??'/';
  const [page,id]=route.split('/').slice(1);
  main.innerHTML=page==='product'?detail(byId.get(id)):page==='cart'?cart():page==='checkout'?checkout(params):page==='orders'?orders():collection(params);
  updateCount();
  updateBank();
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
    const lines=checkoutLines(params);
    const tooMany=stockIssue(lines,state.kit.orders);
    const canPay=total(lines)<=balance();
    button.disabled=!canPay||Boolean(tooMany)||state.bankState==='loading'||state.paying;
    button.textContent=tooMany?'구매 한도 초과':canPay?'가상 결제 확정':'잔액 부족';
  }
}

function quantity() {
  const value=$('#quantity')?.value??'';
  return /^\d{1,18}$/.test(value)?BigInt(value):0n;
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
  if(status==='enabled') return '<span>기기 알림 켜짐</span><button type="button" class="button outline" data-test-alert>테스트 알림</button>';
  if(status==='denied') return '<span>브라우저의 이 사이트 알림 권한을 허용하면 기기 알림을 받을 수 있습니다.</span>';
  if(status==='unsupported') return '<span>이 브라우저에서는 기기 알림을 사용할 수 없습니다. iPhone은 홈 화면에 추가한 뒤 다시 열어주세요.</span>';
  return `<span>${status==='error'?'기기 알림을 준비하지 못했습니다. 다시 시도해주세요.':'결제 완료 메시지를 기기 알림창에서도 받으세요.'}</span><button type="button" class="button outline" data-alert-permission>기기 알림 켜기</button>`;
}

async function sendReceipt(order) {
  const sent=await deliverNotification({
    title:order.bank?`머스크 마켓 · ${order.bank.name}`:'머스크 마켓 · 가상 결제 완료',
    body:`가상 결제 완료 · ${won(BigInt(order.total))} 사용`,
    tag:`musk-order-${order.id}`,
  });
  if(dialog.open && dialog.dataset.order===order.id) {
    const slot=$('#receipt-alert');
    slot.textContent=sent?'기기 알림도 전송했습니다.':'기기 알림을 전송하지 못했습니다. 브라우저 알림 설정을 확인해주세요.';
  }
}

function receipt(order) {
  dialog.innerHTML=`<div class="dialog-icon">${icon('check')}</div><h2 id="dialog-title">가상 결제 완료</h2><p>가상 잔액에서 <strong>${won(BigInt(order.total))}</strong>을 사용했습니다.</p>
  <div class="bank-note">${icon('pin')} <span>${order.bank?`가까운 은행 · <strong>${escape(order.bank.name)}</strong><br><small>선택 위치에서 약 ${format.format(order.bank.meters)}m</small>`:'지역 은행 정보 없음'}<br><small>머스크 마켓에서 생성한 가상 결제 알림입니다.</small></span></div>
  <p id="receipt-alert" class="notify-status" role="status">${notificationStatus()==='enabled'?'기기 알림을 보내는 중…':'기기 알림은 결제 화면에서 설정할 수 있습니다.'}</p><form method="dialog"><button class="button orange">확인</button></form>`;
  dialog.dataset.order=order.id;
  dialog.showModal();
  if(notificationStatus()==='enabled') void sendReceipt(order);
}

function commitPayment(checkoutParams,reviewed) {
  if(location.hash.slice(1).split('?')[0]!=='/checkout') return;
  state.kit=saved('kit',state.kit);
  const lines=checkoutLines(checkoutParams);
  if(reviewed!==cartSignature(lines)) {
    render();
    toast('장바구니가 변경되었습니다. 결제 상품을 다시 확인해주세요.');
    return;
  }
  const amount=total(lines);
  const unavailable=stockIssue(lines,state.kit.orders);
  if(unavailable) { toast(`${unavailable.name} 상품이 구매 한도를 초과했습니다.`); updateBank(); return; }
  if(!amount||amount>balance()) { toast('가상 잔액이 부족합니다.'); return; }
  const order={
    id:crypto.randomUUID(),date:new Date().toISOString(),total:String(amount),
    items:lines.map(([p,q])=>[p.id,String(q)]),bank:state.bank,
  };
  state.kit.orders.unshift(order);
  if(!checkoutParams.has('item')) state.kit.cart={};
  saveKit();
  location.hash='/orders';
  receipt(order);
}

const cartSignature=lines=>lines.map(([product,qty])=>`${product.id}:${qty}`).join('|');

async function pay() {
  if(state.bankState==='loading'||state.paying) return;
  if(!state.bank && state.bankState==='idle') {
    $('#region')?.focus();
    toast('지역을 선택하거나 내 위치를 사용하세요.');
    return;
  }
  const checkoutParams=params;
  const reviewed=cartSignature(checkoutLines(checkoutParams));
  state.paying=true;
  updateBank();
  try {
    if(navigator.locks) await navigator.locks.request('musk-market:purchase',()=>commitPayment(checkoutParams,reviewed));
    else commitPayment(checkoutParams,reviewed);
  } finally {
    state.paying=false;
    updateBank();
  }
}

function doReset() {
  dialog.innerHTML='<h2 id="dialog-title">게임 초기화</h2><p>이 브라우저의 주문내역과 장바구니를 비우고 가상 예산으로 다시 시작합니다.</p><form method="dialog" class="cta"><button class="button outline">취소</button><button class="button orange" value="reset">초기화</button></form>';
  dialog.returnValue='';
  dialog.addEventListener('close',()=>{
    if(dialog.returnValue!=='reset') return;
    state.kit={orders:[],cart:{}};
    saveKit();
    location.hash='/';
    toast('게임을 초기화했습니다.');
  },{once:true});
  dialog.showModal();
}

$('#search-form').addEventListener('submit',event=>{
  event.preventDefault();
  const next=routeUrl({q:$('#search').value.trim(),all:1});
  if(location.hash===next) render({jump:true}); else location.hash=next;
});

main.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button) return;
  const data=button.dataset;
  if(data.add) add(data.add,1n);
  if(data.detailAdd) add(data.detailAdd,quantity());
  if(data.buy) {
    const qty=quantity();
    if(qty<=0n) { toast('수량은 1개 이상이어야 합니다.'); return; }
    const product=byId.get(data.buy);
    if(qty>available(product)) { toast('이 상품의 구매 한도를 초과했습니다.'); return; }
    if(product.price*qty>balance()) { toast('결제에 필요한 가상 잔액이 부족합니다.'); return; }
    location.hash=`/checkout?${new URLSearchParams({item:data.buy,qty:String(qty)})}`;
  }
  if('more' in data) {
    const prior=state.limit;
    state.limit+=24;
    render();
    $('.product-grid').children[prior]?.querySelector('a').focus({preventScroll:true});
  }
  if(data.remove) {
    delete state.kit.cart[data.remove];
    saveKit();
    render();
    toast('장바구니에서 상품을 삭제했습니다.');
  }
  if(data.step || data.max) {
    const product=byId.get(route.split('/')[2]);
    const left=available(product);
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
  if('testAlert' in data) void deliverNotification({title:'머스크 마켓 · 테스트 알림',body:'가상 결제 완료 알림을 이 기기에서 받을 수 있습니다.',tag:'musk-test'}).then(sent=>toast(sent?'기기 알림을 전송했습니다.':'기기 알림을 보내지 못했습니다.'));
  if('reset' in data) doReset();
});

main.addEventListener('submit',event=>{
  if(!event.target.matches('[data-line]')) return;
  event.preventDefault();
  const value=event.target.querySelector('input').value;
  if(/^\d{1,18}$/.test(value)) add(event.target.dataset.line,BigInt(value),true);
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

window.addEventListener('hashchange',()=>{
  state.limit=24;
  render({jump:true,focus:!dialog.open});
});
window.addEventListener('storage',event=>{
  if(event.key==='musk-market:kit') {
    state.kit=saved('kit',{cart:{},orders:[]});
    render();
  }
});

async function syncWealth() {
  try {
    const res=await fetch('/api/wealth',{cache:'no-store'});
    if(!res.ok) return;
    const data=await res.json();
    if(!validWealth(data)) return;
    if(data.wealthSource==='snapshot' && state.wealth.wealthSource!=='snapshot') Object.assign(data,{
      wealthSource:'stale',usd:state.wealth.usd,asOf:state.wealth.asOf,checkedAt:state.wealth.checkedAt,
    });
    if(data.fxSource==='reference' && state.wealth.fxSource!=='reference') Object.assign(data,{
      fxSource:'stale',krwPerUsd:state.wealth.krwPerUsd,fxDate:state.wealth.fxDate,
    });
    state.wealth=data;
    save('wealth',data);
    $('.finances')?.insertAdjacentHTML('afterend',financeBand());
    const bands=main.querySelectorAll('.finances');
    if(bands.length>1) bands[0].remove();
    const max=$('[data-max]');
    if(max) {
      const next=affordable(byId.get(route.split('/')[2]));
      max.dataset.max=String(next);
      max.disabled=next===0n;
      $('[data-buy]').disabled=next===0n;
    }
    if(route==='/cart'||route==='/checkout') render();
  } catch { /* Keep the last valid wealth and clearly labeled reference values. */ }
}
render();
prepareNotifications();
syncWealth();
setInterval(syncWealth,5*60*1000);
