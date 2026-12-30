import test from 'node:test';
import assert from 'node:assert/strict';
import {annualView} from '../plugins/travel-passport/scripts/annual-data.mjs';
import {createYearReview,selectYearReview,reviewPageSvg} from '../plugins/travel-passport/src/year-review.mjs';

const place=(id,name,country,first,lat,lon,regionCode='')=>({id,name,country,first,lat,lon,regionCode,status:'已到访',include:true,level:'城市/城镇',source:'trip.md'});
const route=(id,date,km,cities,points,extra={})=>({id,date,startDate:date,endDate:date,km,mode:'飞机',minutes:120,cities,points,names:cities,include:true,...extra});
const visit=(id,placeId,startDate,endDate,journeyId)=>({id,placeId,startDate,endDate,activity:'地面到访',include:true,journeyId});

function syntheticYearAtlas(year=2027){
  const places=[
    place('BASE','基地城','中国','2018-01-01',23.1,113.4),
    place('A','东海甲','日本',`${year}-05-01`,35.5,134.2),
    place('B','东海乙','日本',`${year}-05-02`,35.4,133.0),
    place('C','东海丙','日本',`${year}-05-03`,35.1,132.4),
    place('EU1','欧陆甲','法国',`${year}-06-10`,48.85,2.35),
    place('EU2','欧陆乙','意大利',`${year}-09-12`,45.44,10.99),
    place('WEST','西陲城','中国','2022-01-01',39.47,76.01),
    place('SD1','快闪城','中国','2020-01-01',39.9,116.4),
  ];
  const journeys=[
    {id:'J-SLOW',name:'东海三城慢旅',source:'slow.md'},
    {id:'J-WEST',name:'西陲往返',source:'west.md'},
    {id:'J-EU1',name:'欧陆甲会议',source:'eu1.md'},
    {id:'J-EU2',name:'欧陆乙交流',source:'eu2.md'},
    {id:'J-SD1',name:'快闪当日归',source:'sd1.md'},
  ];
  const routes=[
    // Burst window in May: 2 departures within 12 days (Slow trip + West trip)
    route('F1',`${year}-05-01`,2500,['基地城','东海甲'],[[23.1,113.4],[35.5,134.2]],{journeyId:'J-SLOW',minutes:210}),
    route('F2',`${year}-05-05`,2500,['东海丙','基地城'],[[35.1,132.4],[23.1,113.4]],{journeyId:'J-SLOW',minutes:210}),
    route('F3',`${year}-05-09`,4800,['基地城','西陲城'],[[23.1,113.4],[39.47,76.01]],{journeyId:'J-WEST',minutes:360}),
    route('F4',`${year}-05-12`,4800,['西陲城','基地城'],[[39.47,76.01],[23.1,113.4]],{journeyId:'J-WEST',minutes:360}),
    // Two trips to Europe -> continental series
    route('F5',`${year}-06-10`,9400,['基地城','欧陆甲'],[[23.1,113.4],[48.85,2.35]],{journeyId:'J-EU1',minutes:720}),
    route('F6',`${year}-06-14`,9400,['欧陆甲','基地城'],[[48.85,2.35],[23.1,113.4]],{journeyId:'J-EU1',minutes:720}),
    route('F7',`${year}-09-12`,8800,['基地城','欧陆乙'],[[23.1,113.4],[45.44,10.99]],{journeyId:'J-EU2',minutes:660}),
    route('F8',`${year}-09-16`,8800,['欧陆乙','基地城'],[[45.44,10.99],[23.1,113.4]],{journeyId:'J-EU2',minutes:660}),
    // Same-day turnaround
    route('F9',`${year}-11-08`,1900,['基地城','快闪城'],[[23.1,113.4],[39.9,116.4]],{journeyId:'J-SD1',minutes:180}),
    route('F10',`${year}-11-08`,1900,['快闪城','基地城'],[[39.9,116.4],[23.1,113.4]],{journeyId:'J-SD1',minutes:180}),
  ];
  const visitInstances=[
    visit('V0','BASE',`${year}-01-01`,`${year}-01-01`,'J-SLOW'),
    visit('V1','A',`${year}-05-01`,`${year}-05-02`,'J-SLOW'),
    visit('V2','B',`${year}-05-02`,`${year}-05-03`,'J-SLOW'),
    visit('V3','C',`${year}-05-03`,`${year}-05-05`,'J-SLOW'),
    visit('V4','WEST',`${year}-05-09`,`${year}-05-12`,'J-WEST'),
    visit('V5','EU1',`${year}-06-10`,`${year}-06-14`,'J-EU1'),
    visit('V6','EU2',`${year}-09-12`,`${year}-09-16`,'J-EU2'),
    visit('V7','SD1',`${year}-11-08`,`${year}-11-08`,'J-SD1'),
  ];
  return {meta:{earthKm:40075},routes,locationLayer:{places},visitInstances,journeyLayer:{journeys}};
}

test('任意年份自动抽取高密度爆发窗、深度慢旅、洲际合集、当日往返与新点亮版图',()=>{
  const view=annualView(syntheticYearAtlas(2027),{year:2027,basePlaceId:'BASE'});
  const h=view.highlights;
  assert.ok(h.burst);
  assert.equal(h.burst.departures,2);
  assert.equal(h.burst.flightCount,4);
  assert.ok(h.burst.longitudeSpan>=50);

  assert.ok(h.slowTrip);
  assert.equal(h.slowTrip.name,'东海三城慢旅');
  assert.equal(h.slowTrip.newCitiesCount,3);
  assert.deepEqual(h.slowTrip.stops.map(s=>s.name),['东海甲','东海乙','东海丙']);

  assert.ok(h.longHaul);
  assert.equal(h.longHaul.region,'欧洲');
  assert.equal(h.longHaul.tripCount,2);

  assert.ok(h.sameDay);
  assert.equal(h.sameDay.count,1);
  assert.equal(h.sameDay.totalKm,3800);
  assert.equal(h.sameDay.trips[0].city,'快闪城');

  assert.equal(h.horizons.newCountries.length,3);
  assert.equal(h.horizons.newCities.length,5);
});

test('典藏航图志九宫格将全球航线主图锚定在第5格中心位并合并创造与AI双轨卡',()=>{
  const view=annualView(syntheticYearAtlas(2027),{year:2027,basePlaceId:'BASE'});
  const profile={
    displayName:'TESTER',
    github:{activeDays:200,commitContributions:12000,repositoriesWithCommits:30,longestStreakDays:120},
    tokscale:{totalTokens:500000000000,cacheReadPercent:91.2},
  };
  const story=createYearReview(view,{theme:'life',style:'atlas',format:'story',profile});
  assert.equal(story.pages.length,9);
  assert.equal(story.pages[0].id,'cover');
  assert.equal(story.pages[4].id,'hero-atlas');
  assert.ok(story.pages.some(p=>p.id==='creation-ai'));
  assert.ok(!story.pages.some(p=>p.id==='cache'));
  assert.equal(story.pages[8].id,'horizons');

  for(let i=0;i<9;i++){
    const svg=reviewPageSvg(story,i);
    assert.ok(svg.startsWith('<svg '));
    assert.ok(svg.includes(`0${i+1} / 09`));
  }

  const single=createYearReview(view,{theme:'life',style:'atlas',format:'single',profile});
  const posterSvg=reviewPageSvg(single,0);
  assert.ok(posterSvg.includes('SIGNATURE CHAPTERS'));
  assert.ok(posterSvg.includes('东海三城慢旅'));
  assert.ok(posterSvg.includes('12,000'));
});

test('洲际合集优先采用地面到访城市而非转机枢纽，且九宫格完整容纳18座新城市与5站高密冲刺',()=>{
  const year=2027;
  const baseAtlas=syntheticYearAtlas(year);
  baseAtlas.routes.push(
    route('F5-TRANSIT',`${year}-06-11`,1200,['欧陆甲','转机枢纽'],[[48.85,2.35],[40.49,-3.56]],{journeyId:'J-EU1',minutes:120})
  );
  for(let k=1;k<=13;k++){
    const pid=`NEW-${k}`,cid=`新点亮${String(k).padStart(2,'0')}`;
    baseAtlas.locationLayer.places.push(place(pid,cid,'中国',`${year}-12-${String(k).padStart(2,'0')}`,24+k*0.4,112+k*0.5));
    baseAtlas.visitInstances.push(visit(`VN-${k}`,pid,`${year}-12-${String(k).padStart(2,'0')}`,`${year}-12-${String(k).padStart(2,'0')}`,'J-SLOW'));
  }
  for(let d=0;d<3;d++){
    const day=14+d*2,stopPlace=baseAtlas.locationLayer.places.find(p=>p.id===`NEW-${d+1}`);
    baseAtlas.routes.push(
      route(`FB-OUT-${d}`,`${year}-05-${day}`,1500+d*300,['基地城',stopPlace.name],[[23.1,113.4],[stopPlace.lat,stopPlace.lon]],{minutes:150}),
      route(`FB-IN-${d}`,`${year}-05-${day+1}`,1500+d*300,[stopPlace.name,'基地城'],[[stopPlace.lat,stopPlace.lon],[23.1,113.4]],{minutes:150})
    );
  }

  const view=annualView(baseAtlas,{year,basePlaceId:'BASE'});
  const eu1Trip=view.highlights.longHaul.trips.find(t=>t.key==='J-EU1');
  assert.equal(eu1Trip.city,'欧陆甲');
  assert.equal(view.highlights.horizons.newCities.length,18);
  assert.equal(view.highlights.burst.departures,5);

  const story=createYearReview(view,{theme:'life',style:'atlas',format:'story',profile:{displayName:'TESTER'}});
  const burstIdx=story.pages.findIndex(p=>p.id==='burst');
  const slowIdx=story.pages.findIndex(p=>p.id==='slow-trip');
  const horizonsIdx=story.pages.findIndex(p=>p.id==='horizons');
  const burstSvg=reviewPageSvg(story,burstIdx);
  const slowSvg=reviewPageSvg(story,slowIdx);
  const horizonsSvg=reviewPageSvg(story,horizonsIdx);
  assert.ok(burstSvg.includes('05 ·'));
  assert.ok(!slowSvg.includes('stroke-dasharray="6 5"'),'confirmed slow-trip ground route chain must not dash the first leg');
  assert.ok(horizonsSvg.includes('18 座新城市'));
  assert.ok(horizonsSvg.includes('新点亮13'));
});

test('跨省全模式当日归同时识别航空与高铁并剔除省内当日往返，且能量守恒模式排布Plan A九宫格',()=>{
  const year=2027;
  const atlas=syntheticYearAtlas(year);
  atlas.locationLayer.places[0].regionCode='CN-44';
  atlas.locationLayer.places.find(p=>p.id==='SD1').regionCode='CN-11';
  atlas.locationLayer.places.push(
    {id:'TN-BASE-SOUTH',name:'基地城南站',country:'中国',lat:22.99,lon:113.26,status:'途经/机场',include:true,level:'交通节点'},
    place('HSR-1','湘江城','中国','2021-06-01',28.2,112.97,'CN-43'),
    place('HSR-2','邕江城','中国','2019-05-01',22.82,108.36,'CN-45'),
    place('HSR-3','苍梧城','中国',`${year}-12-25`,23.47,111.28,'CN-45'),
    place('INTRA-1','省内湾城','中国','2018-03-01',22.55,114.05,'CN-44'),
  );
  atlas.routes.push(
    route('G1-IN',`${year}-03-07`,681,[],[[22.99,113.26],[28.2,112.97]],{mode:'铁路',vehicle:'高铁',names:['基地城南站','湘江城'],nodeIds:['TN-BASE-SOUTH','HSR-1'],nodePlaceIds:['','HSR-1']}),
    route('G1-OUT',`${year}-03-07`,681,[],[[28.2,112.97],[22.99,113.26]],{mode:'铁路',vehicle:'高铁',names:['湘江城','基地城南站'],nodeIds:['HSR-1','TN-BASE-SOUTH'],nodePlaceIds:['HSR-1','']}),
    route('G2-IN',`${year}-12-09`,575,[],[[22.99,113.26],[22.82,108.36]],{mode:'铁路',vehicle:'高铁',names:['基地城南站','邕江城'],nodeIds:['TN-BASE-SOUTH','HSR-2'],nodePlaceIds:['','HSR-2']}),
    route('G2-OUT',`${year}-12-09`,575,[],[[22.82,108.36],[22.99,113.26]],{mode:'铁路',vehicle:'高铁',names:['邕江城','基地城南站'],nodeIds:['HSR-2','TN-BASE-SOUTH'],nodePlaceIds:['HSR-2','']}),
    route('G3-IN',`${year}-12-25`,260,[],[[22.99,113.26],[23.47,111.28]],{mode:'铁路',vehicle:'高铁',names:['基地城南站','苍梧城'],nodeIds:['TN-BASE-SOUTH','HSR-3'],nodePlaceIds:['','HSR-3']}),
    route('G3-OUT',`${year}-12-25`,257,[],[[23.47,111.28],[22.99,113.26]],{mode:'铁路',vehicle:'高铁',names:['苍梧城','基地城南站'],nodeIds:['HSR-3','TN-BASE-SOUTH'],nodePlaceIds:['HSR-3','']}),
    route('INTRA-IN',`${year}-12-23`,103,[],[[22.99,113.26],[22.55,114.05]],{mode:'地面交通',names:['基地城南站','省内湾城'],nodeIds:['TN-BASE-SOUTH','INTRA-1'],nodePlaceIds:['','INTRA-1']}),
    route('INTRA-OUT',`${year}-12-23`,102,[],[[22.55,114.05],[22.99,113.26]],{mode:'地面交通',names:['省内湾城','基地城南站'],nodeIds:['INTRA-1','TN-BASE-SOUTH'],nodePlaceIds:['INTRA-1','']}),
  );
  atlas.visitInstances.push(
    visit('VH1','HSR-1',`${year}-03-07`,`${year}-03-07`,'J-SD1'),
    visit('VH2','HSR-2',`${year}-12-09`,`${year}-12-09`,'J-SD1'),
    visit('VH3','HSR-3',`${year}-12-25`,`${year}-12-25`,'J-SD1'),
    visit('VI1','INTRA-1',`${year}-12-23`,`${year}-12-23`,'J-SD1'),
  );

  const view=annualView(atlas,{year,basePlaceId:'BASE'});
  const sd=view.highlights.sameDay;
  assert.equal(sd.count,4);
  assert.equal(sd.flightCount,1);
  assert.equal(sd.railCount,3);
  assert.equal(sd.crossProvince,true);
  assert.deepEqual(sd.trips.map(t=>t.city),['湘江城','快闪城','邕江城','苍梧城']);
  assert.equal(sd.trips.at(-1).isNewCity,true);

  const profile={
    displayName:'TESTER',
    github:{
      activeDays:281,commitContributions:41195,repositoriesWithCommits:100,longestStreakDays:216,
      totalContributions:45933,newRepositories:89,
      monthlyContributions:[0,3,146,3015,6036,5793,8585,3608,2070,1216,4741,10720],
      peakDay:{date:`${year}-12-22`,contributions:1061},
      activeSpan:{from:`${year}-03-29`,to:`${year}-12-30`,spanDays:277,activeDays:276,currentStreakDays:60,pauseDate:`${year}-10-31`,pausePlace:'熊猫基地与三星堆'},
      onRoad:{flightDays:32,activeFlightDays:32,flightDayContributions:3238},
      bornOnRoad:[{date:`${year}-11-09`,name:'journey-atlas',context:'旅途沉淀航图'}],
    },
    tokscale:{totalTokens:894180136371,cacheReadPercent:93.7,sessionCount:63393,activeDays:335},
    energy:{
      displayWanDu:'1.28',
      totalKwh:12820.47,
      yoyPercent:18.2,
      decemberDaily:[23,32,34,33,38,44,35,37,33,25,18,17,19,16,16,16,16,17,19,73,88.5,61,40,38,49,58,48,55,41],
      awayWindow:{from:`${year}-12-11`,to:`${year}-12-19`,days:9,avgKwh:17.0},
      peakDay:{date:`${year}-12-21`,kwh:88.5,nextDayCommits:1061},
    },
  };
  const story=createYearReview(view,{theme:'life',style:'atlas',format:'story',profile});
  assert.deepEqual(story.pages.map(p=>p.id),['cover','ledger','burst','slow-trip','hero-atlas','github-road','same-day','energy-ai','horizons']);

  const extractFontSizes=svg=>[...svg.matchAll(/font-size="([0-9.]+)"/g)].map(m=>Number(m[1]));
  for(let i=0;i<9;i++){
    const svg=reviewPageSvg(story,i);
    assert.ok(Math.min(...extractFontSizes(svg))>=24.5);
    assert.ok(!/[¥$]/.test(svg),'story card must not display currency symbols');
  }
  assert.ok(reviewPageSvg(story,0).includes('1.28 万度电'));
  assert.ok(reviewPageSvg(story,1).includes('四维年度总账'));
  assert.ok(reviewPageSvg(story,4).includes('年度最远'));
  assert.ok(reviewPageSvg(story,5).includes('32/32'));
  assert.ok(reviewPageSvg(story,6).includes('1 次航空 + 3 次高铁'));
  assert.ok(reviewPageSvg(story,7).includes('8,942'));
  assert.ok(reviewPageSvg(story,7).includes('17.0 度/日'));

  const creation=selectYearReview(story,{theme:'creation',format:'story'});
  for(let i=0;i<9;i++){
    const svg=reviewPageSvg(creation,i);
    assert.ok(!svg.includes('万度'),'creation theme must not leak household electricity');
  }
});
