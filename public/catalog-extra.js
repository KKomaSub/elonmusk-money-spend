const nvidia = 'https://www.nvidia.com/ko-kr/geforce/graphics-cards/50-series/';
const airForce = 'https://www.af.mil/About-Us/Fact-Sheets/Display/Article/104482/b-2-spirit/';
const roadster = 'https://ir.tesla.com/_flysystem/s3/sec/000119312512332138/d364775d10q.html';
const geography = {
  'real-16':'https://www.whitehouse.gov/about-the-white-house/',
  'region-1':'https://www.visitjeju.net/',
  'region-2':'https://dokdo.mofa.go.kr/eng/',
  'region-3':'https://www.gohawaii.com/',
};
export const newCategories = [['country','국가','◎'],['region','섬·휴양지','◒']];
export const additions = {
  tech:[
    ['GeForce RTX 5050',389000,'NVIDIA Blackwell · 8GB GDDR6'],
    ['GeForce RTX 5060',469000,'NVIDIA Blackwell · 8GB GDDR7'],
    ['GeForce RTX 5060 Ti',599000,'NVIDIA Blackwell · 8GB 또는 16GB GDDR7'],
    ['GeForce RTX 5070',829000,'NVIDIA Blackwell · 12GB GDDR7'],
    ['GeForce RTX 5070 Ti',1190000,'NVIDIA Blackwell · 16GB GDDR7'],
    ['GeForce RTX 5080',1790000,'NVIDIA Blackwell · 16GB GDDR7'],
    ['GeForce RTX 5090',3890000,'NVIDIA Blackwell · 32GB GDDR7'],
  ].map(([name,price,spec])=>[name,price,undefined,`${name} 데스크톱 그래픽 카드입니다. 가격은 게임 설정입니다.`,spec,{source:nvidia}]),
  car:[
    ['테슬라 로드스터 (1세대)',180000000,undefined,'테슬라가 2008년부터 생산한 2인승 전기 스포츠카입니다. 생산 종료 시점의 생산 대수를 구매 한도로 적용합니다.','2인승 전기 스포츠카',{cap:2500,basis:'총생산 2,500대 · Tesla SEC 공시, 2012년',source:roadster}],
    ['테슬라 로드스터 (차세대 콘셉트)',290000000,undefined,'차세대 로드스터 공개 콘셉트를 바탕으로 한 가상 예약 상품입니다.','공개 콘셉트 · 가상 예약',{cap:1,basis:'가상 콘셉트 예약 1대',source:'https://www.tesla.com/roadster/'}],
  ],
  real:[['미국 백악관',1080000000000,undefined,'미국 워싱턴 D.C.의 대통령 관저와 집무 공간입니다. 게임 안에서 한 번 인수할 수 있습니다.','워싱턴 D.C. · 단일 랜드마크',unique(geography['real-16'])]],
  flight:[
    ['B-2 스피릿 전략폭격기',2850000000000,undefined,'미국 공군의 B-2 스피릿을 게임 전시용 수집품으로 담았습니다. 구매 한도는 미 공군 자료에 실린 보유 대수 기준입니다.','미국 공군 공개 자료 기준',{cap:20,basis:'미 공군 팩트시트 기준 20대 · 시험용 1대 포함',source:airForce}],
  ],
  food:[
    ['츄파춥스 막대사탕',500,undefined,'츄파춥스 막대사탕 1개를 가상으로 구매합니다.','막대사탕 1개'],
    ['오레오 오리지널',2300,undefined,'초콜릿 쿠키 사이에 크림이 든 오레오 한 팩입니다.','쿠키 1팩'],
    ['바삭한 감자칩',1800,undefined,'얇게 썬 감자를 튀긴 감자칩 한 봉입니다.','감자칩 1봉'],
    ['킨더 초콜릿',2900,undefined,'우유 크림을 넣은 개별 포장 초콜릿입니다.','초콜릿 1팩'],
    ['프링글스 감자 스낵',3500,undefined,'원통형 용기에 든 감자 스낵입니다.','감자 스낵 1통'],
    ['하리보 골드베렌',2200,undefined,'과일 맛 곰 모양 젤리입니다.','젤리 1봉'],
    ['코카콜라 330mL',1500,undefined,'탄산음료 한 캔을 가상으로 구매합니다.','330mL · 1캔'],
    ['초코파이',5500,undefined,'초콜릿을 입힌 마시멜로 케이크 간식입니다.','1상자'],
  ],
  business:[
    ['동네 편의점 한 곳 인수',520000000,undefined,'점포 한 곳의 영업권과 설비를 인수하는 게임 상품입니다.','편의점 점포 1곳',{cap:1,basis:'가상 매물 1곳'}],
    ['세븐일레븐 편의점 사업 인수',32000000000000,undefined,'세븐일레븐 편의점 사업을 게임 안에서 한 번 인수할 수 있습니다.','단일 브랜드 사업',unique('https://corp.7-eleven.com/')],
    ['삼성전자 인수',445000000000000,undefined,'삼성전자 한 곳의 지분 전체를 인수하는 가상 시나리오입니다.','가상 지분 100%',unique('https://www.samsung.com/sec/aboutsamsung/company/')],
    ['테슬라 인수',560000000000000,undefined,'테슬라 한 곳의 지분 전체를 인수하는 가상 시나리오입니다.','가상 지분 100%',unique('https://ir.tesla.com/')],
    ['엔비디아 인수',780000000000000,undefined,'엔비디아 한 곳의 지분 전체를 인수하는 가상 시나리오입니다.','가상 지분 100%',unique('https://www.nvidia.com/en-us/about-nvidia/')],
    ['스페이스X 인수',380000000000000,undefined,'스페이스X 한 곳의 지분 전체를 인수하는 가상 시나리오입니다.','가상 지분 100%',unique('https://www.spacex.com/')],
    ['넷플릭스 인수',270000000000000,undefined,'넷플릭스 한 곳의 지분 전체를 인수하는 가상 시나리오입니다.','가상 지분 100%',unique('https://about.netflix.com/')],
    ['마이크로소프트 인수',830000000000000,undefined,'마이크로소프트 한 곳의 지분 전체를 인수하는 가상 시나리오입니다.','가상 지분 100%',unique('https://www.microsoft.com/en-us/about')],
    ['네이버 인수',35000000000000,undefined,'네이버 한 곳의 지분 전체를 인수하는 가상 시나리오입니다.','가상 지분 100%',unique('https://www.navercorp.com/')],
  ],
  country:[
    ['대한민국',105000000000000],['미국',980000000000000],['일본',240000000000000],
    ['프랑스',175000000000000],['영국',195000000000000],['캐나다',192000000000000],
    ['호주',148000000000000],['이탈리아',145000000000000],['스위스',86000000000000],
    ['뉴질랜드',25000000000000],['싱가포르',44000000000000],['몰디브',3400000000000],
  ].map(([name,price])=>[`${name} 가상 인수`,price,undefined,`${name}을 한 개의 게임 목표로 구매하는 가상 시나리오입니다. 가격은 게임 설정입니다.`,'국가 목표 1개',unique('https://www.un.org/en/about-us/member-states')]),
  region:[
    ['제주도 가상 인수',8200000000000],['독도 가상 인수',520000000000],['하와이 가상 인수',24700000000000],
    ['발리 가상 인수',4400000000000],['보라보라 가상 인수',820000000000],['푸껫 가상 인수',2100000000000],
    ['산토리니 가상 인수',920000000000],['오키나와섬 가상 인수',3700000000000],
  ].map(([name,price],i)=>[name,price,undefined,'섬 또는 휴양지 전체를 게임 안에서 한 번 인수할 수 있습니다. 가격은 게임 설정입니다.','단일 섬·지역 목표',unique(geography[`region-${i+1}`])]),
};

function unique(source) {
  return {cap:1,basis:'단일 대상 1개',source};
}

const gameCaps = {
  tech:500000,car:10000,real:25,yacht:50,flight:50,style:200000,home:200000,
  food:10000000,travel:20000,sport:100000,business:20,impact:20000,country:1,region:1,
};
const limited = {
  'real-7':1,'real-11':1,'real-15':1,'flight-11':12,'flight-12':8,'flight-13':4,'flight-14':1,'flight-15':1,
  'business-2':1,'business-3':1,'business-4':1,'business-5':1,'business-10':1,'business-11':1,'business-14':1,'business-15':1,
  'impact-15':1,
};
export function stockFor(id,category,metadata={}) {
  if(id==='impact-16') return {limit:999999999999999999n,basis:'가상 잔액 한도',source:null,known:false};
  return {
    limit:BigInt(metadata.cap??limited[id]??gameCaps[category]),
    basis:metadata.basis??'세계 수량 미확인 · 게임 한도',
    source:metadata.source??null,
    known:Boolean(metadata.cap&&metadata.source),
  };
}
