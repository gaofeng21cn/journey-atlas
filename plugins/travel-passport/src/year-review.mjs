import {storyPageSvg,editorialPalette,fontCss,renderProjectedMap} from './year-review-story.mjs';
import {travelTime} from './transport-time.mjs';
// Shared by the local CLI, offline annual-summary page and OPL entry.
export const reviewThemes=[{id:'life',name:'创造与行走'},{id:'travel',name:'旅行与移动'},{id:'creation',name:'创造与 AI'}];
export const reviewStyles=[
  {id:'atlas',name:'典藏航图志',bg:'#f5f0e4',ink:'#142420',muted:'#5b6e68',accent:'#c8532f',line:'#d6d0c2'},
  {id:'paper',name:'奶油纸色',bg:'#f5f2e9',ink:'#173e35',muted:'#567265',accent:'#c37d5b',line:'#c6d0c4'},
  {id:'night',name:'午夜航线',bg:'#122238',ink:'#f2f1e9',muted:'#a9c3cf',accent:'#f1a269',line:'#345064'},
  {id:'blueprint',name:'蓝色护照',bg:'#eaf0f3',ink:'#183c60',muted:'#526d85',accent:'#ba654a',line:'#b5c8d6'},
];
export const reviewFormats=[{id:'single',name:'单张总览'},{id:'story',name:'九张故事 · 朋友圈九宫格'}];
const defaultTitle=theme=>theme==='travel'?'在路上的这一年':theme==='creation'?'把想法变成作品':'在创造中前进，在旅途中发现';
const fmt=n=>Number(n).toLocaleString('en-US');
const present=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const metric=(value,unit,label)=>({value:String(value),unit,label});
const nonnegative=(v,name)=>{if(v!==undefined&&!present(v))throw new Error(`${name}须为非负数`);return v;};
const themeSections=(sections,theme)=>sections.filter(s=>theme==='life'||theme==='travel'&&s.id==='travel'||theme==='creation'&&s.id!=='travel');
const fmtShort=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))?`${d.slice(5,7)}.${d.slice(8,10)}`:String(d||'').slice(5)||String(d||'');
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;

function hasRichHighlights(h){
  return Boolean(h&&(h.burst||h.slowTrip||h.longHaul||h.sameDay||h.horizons?.newCities?.length));
}

function storyPages(model,{strict=true}={}){
  const candidates=new Map(),g=model.github||{},a=model.ai||{},travel=model.travelMetrics||{},h=model.highlights;
  const add=(id,title,details={})=>candidates.set(id,{id,kind:'story',title,...details});
  const sections=new Map(model.sections.map(s=>[s.id,s]));
  for(const s of model.sections)add(s.id,s.name,{section:s});
  if(sections.has('github')){
    if(g.longestStreakDays>0)add('rhythm','持续创造',{section:{metrics:[metric(fmt(g.longestStreakDays),'天','最长连续活跃')],notes:[]}});
    if(present(g.activeDays))add('active','活跃的日子',{lines:[`${fmt(g.activeDays)} 天有贡献记录`]});
    if(present(g.repositoriesWithCommits))add('repositories','创造的范围',{lines:[`${fmt(g.repositoriesWithCommits)} 个仓库有提交贡献`]});
    if(g.activeDays>0&&present(g.commitContributions))add('cadence','提交的密度',{lines:[`${fmt(g.commitContributions)} 次提交贡献，${fmt(g.activeDays)} 个活跃日，平均每个活跃日 ${(g.commitContributions/g.activeDays).toFixed(1)} 次`]});
  }
  if(sections.has('ai')&&present(a.cacheReadPercent))add('cache','Token 构成',{section:{metrics:[metric(a.cacheReadPercent,'%','缓存读取')],notes:[]}});
  if(sections.has('github')||sections.has('ai'))add('creation-ai','把想法写进现实',{section:sections.get('github')||sections.get('ai')});
  if(model.projects.length&&model.theme!=='travel')add('projects','这一年的作品',{lines:model.projects.slice(0,4).flatMap(p=>[p.name,p.description].filter(Boolean))});
  if(model.theme!=='creation'){
    if(sections.has('travel')){
      add('ledger','年度移动尺度',{section:sections.get('travel')});
      add('hero-atlas','全球航线主图',{section:sections.get('travel')});
    }
    if(h?.burst)add('burst',`${h.burst.dominantMonth||Number(h.burst.from.slice(5,7))} 月高密出行`,{lines:[`${fmt(h.burst.km)} 公里 · ${h.burst.flightCount} 段飞行`]});
    if(h?.slowTrip)add('slow-trip',h.slowTrip.name,{lines:[`${h.slowTrip.days} 天 · ${h.slowTrip.stops.length} 座城市`]});
    if(h?.longHaul)add('long-haul',h.longHaul.title,{lines:[`最远 ${h.longHaul.farthest?.name||''} · ${fmt(h.longHaul.farthest?.km||0)} 公里`]});
    if(h?.sameDay)add('same-day',`${h.sameDay.count} 次极限当日归`,{lines:[`累计 ${fmt(h.sameDay.totalKm)} 公里`]});
    if(h?.horizons?.newCities?.length)add('horizons','新点亮版图',{lines:[`${h.horizons.newCountries.length} 个新国家 · ${h.horizons.newCities.length} 座新城市`]});
    if(model.memory)add('memory',model.memory.title,{lines:model.memory.lines});
    if(model.farthest)add('farthest','走向远方',{section:{metrics:[metric(fmt(model.farthest.km),'公里',`离${model.base.name}的直线距离`)],notes:[model.farthest.name]}});
    if(present(travel.flightKm))add('distance','距离的尺度',{lines:[`${fmt(Math.round(travel.flightKm))} 飞行公里，相当于 ${(travel.flightKm/40075).toFixed(2)} 圈赤道`]});
    if(present(travel.flightHours)&&model.flightDurationKnown)add('duration','在空中的时间',{lines:[`飞行约 ${travel.flightHours} 小时，相当于约 ${(travel.flightHours/24).toFixed(1)} 天`]});
    if(model.flights.length&&model.flights.every(f=>/^\d{4}-(0[1-9]|1[0-2])(?:-|$)/.test(f.date))){
      const months=Array.from({length:12},()=>({actual:0,planned:0}));
      for(const flight of model.flights)months[Number(flight.date.slice(5,7))-1][flight.planned?'planned':'actual']+=Math.max(1,(flight.points?.length||2)-1);
      add('frequency','飞行的节奏',{months,lines:months.flatMap((m,i)=>m.actual+m.planned?[`${i+1} 月 ${m.actual+m.planned} 航段，其中 ${m.planned} 航段待飞`]:[])});
    }
    if(model.destinations.length)add('destinations','行程中的名字',{lines:model.destinations});
    if(present(travel.cities)&&present(travel.countries))add('visits','地面上的足迹',{lines:[`${travel.countries} 个国家与地区，${travel.cities} 个实际地面到访城市`]});
    if(model.flights.length&&model.flights.every(f=>f.cities?.[0])){
      const count=model.flights.filter(f=>f.cities[0]===model.base.name).length;
      add('departures','从这里出发',{count,lines:[`从${model.base.name}出发 ${count} 次`]});
    }
  }

  // Editorial Atlas 9-grid curation when rich annual highlights exist:
  // Slot #5 (index 4) is anchored to the Center Hero Global Flight Atlas.
  if(model.theme!=='creation'&&hasRichHighlights(h)){
    const used=new Set(['cover']);
    const pick=(...ids)=>{for(const id of ids)if(candidates.has(id)&&!used.has(id)){used.add(id);return candidates.get(id);}return null;};
    const fallbackPool=model.theme==='life'
      ?['duration','frequency','visits','destinations','distance','departures','rhythm','github','ai','memory','farthest']
      :['duration','frequency','visits','destinations','distance','departures','memory','farthest'];
    const pickOrFallback=(...ids)=>pick(...ids,...fallbackPool);

    const coverPage={id:'cover',kind:'cover',title:model.title,subtitle:reviewThemes.find(t=>t.id===model.theme).name};
    const slot2=pickOrFallback('ledger','travel');
    const slot3=pickOrFallback('burst','memory','frequency');
    const slot4=pickOrFallback('slow-trip','visits','destinations');
    const slot5=pick('hero-atlas','travel')||pickOrFallback('distance');
    const slot6=pickOrFallback('long-haul','farthest');
    const slot7=pickOrFallback('same-day','duration','distance');
    const slot8=model.theme==='life'?pickOrFallback('creation-ai','github','ai','projects'):pickOrFallback('duration','distance','departures','visits');
    const slot9=pick('horizons')||{id:'closing',kind:'story',title:'这一年的坐标',lines:[model.title]};
    const curated=[coverPage,slot2,slot3,slot4,slot5,slot6,slot7,slot8,slot9].filter(Boolean);
    if(curated.length===9)return curated;
  }

  const order=model.theme==='travel'
    ?['travel','distance','frequency','duration','memory','destinations','farthest','visits','departures']
    :model.theme==='creation'
      ?['github','active','rhythm','projects','ai','cache','repositories','cadence']
      :['github','rhythm','projects','ai','cache','travel','memory','farthest','frequency','duration','distance','destinations','visits','departures','active','repositories','cadence'];
  const middle=order.filter(id=>candidates.has(id)).slice(0,7).map(id=>candidates.get(id));
  if(strict&&middle.length<7)throw new Error('固定九张故事需要更多年度资料：创造主题请补齐 GitHub 活跃、提交、仓库、连续活跃和 Tokscale 构成；旅行主题请补充行程日期、时长或年度片段。');
  return [{id:'cover',kind:'cover',title:model.title,subtitle:reviewThemes.find(t=>t.id===model.theme).name},...middle,
    {id:'closing',kind:'story',title:'这一年的坐标',lines:[model.title]}];
}

function normalizeRichGitHub(g){
  if(!g)return null;
  const intKeys=['activeDays','commitContributions','repositoriesWithCommits','longestStreakDays','totalContributions','restrictedContributions','pullRequests','newRepositories'];
  const out=Object.fromEntries(intKeys.filter(k=>present(g[k])).map(k=>[k,g[k]]));
  if(Array.isArray(g.monthlyContributions)&&g.monthlyContributions.length===12&&g.monthlyContributions.every(present)){
    out.monthlyContributions=g.monthlyContributions.map(n=>Math.round(n));
  }
  if(g.peakDay&&present(g.peakDay.contributions)&&g.peakDay.date){
    out.peakDay={date:String(g.peakDay.date),contributions:Math.round(g.peakDay.contributions)};
  }
  if(g.activeSpan&&present(g.activeSpan.spanDays)&&present(g.activeSpan.activeDays)){
    out.activeSpan={
      from:String(g.activeSpan.from||''),
      to:String(g.activeSpan.to||''),
      spanDays:Math.round(g.activeSpan.spanDays),
      activeDays:Math.round(g.activeSpan.activeDays),
      ...(present(g.activeSpan.currentStreakDays)?{currentStreakDays:Math.round(g.activeSpan.currentStreakDays)}:{}),
      ...(g.activeSpan.pauseDate?{pauseDate:String(g.activeSpan.pauseDate)}:{}),
      ...(g.activeSpan.pausePlace?{pausePlace:String(g.activeSpan.pausePlace)}:{}),
    };
  }
  if(g.onRoad&&present(g.onRoad.flightDays)&&present(g.onRoad.activeFlightDays)){
    out.onRoad={
      flightDays:Math.round(g.onRoad.flightDays),
      activeFlightDays:Math.round(g.onRoad.activeFlightDays),
      flightDayContributions:present(g.onRoad.flightDayContributions)?Math.round(g.onRoad.flightDayContributions):0,
      ...(present(g.onRoad.burstDays)?{
        burstFrom:String(g.onRoad.burstFrom||''),
        burstTo:String(g.onRoad.burstTo||''),
        burstDays:Math.round(g.onRoad.burstDays),
        burstActiveDays:present(g.onRoad.burstActiveDays)?Math.round(g.onRoad.burstActiveDays):0,
        burstContributions:present(g.onRoad.burstContributions)?Math.round(g.onRoad.burstContributions):0,
      }:{}),
    };
  }
  if(Array.isArray(g.topRepositories)&&g.topRepositories.length){
    out.topRepositories=g.topRepositories
      .filter(r=>r?.name&&present(r.commits))
      .slice(0,8)
      .map(r=>({name:String(r.name),commits:Math.round(r.commits),language:String(r.language||''),createdAt:String(r.createdAt||'')}));
  }
  if(Array.isArray(g.bornOnRoad)&&g.bornOnRoad.length){
    out.bornOnRoad=g.bornOnRoad
      .filter(r=>r?.name)
      .slice(0,6)
      .map(r=>({date:String(r.date||''),name:String(r.name),context:String(r.context||'')}));
  }
  return out;
}

function normalizeRichAi(t){
  if(!t)return null;
  const keys=['totalTokens','cacheReadPercent','cacheReadTokens','inputTokens','outputTokens','reasoningTokens','sessionCount','activeDays','globalRank'];
  const out=Object.fromEntries(keys.filter(k=>present(t[k])).map(k=>[k,t[k]]));
  return Object.keys(out).length?out:null;
}

export function createYearReview(view,{theme='life',style='atlas',format='single',profile={}}={}){
  if(!reviewThemes.some(t=>t.id===theme)||!reviewStyles.some(s=>s.id===style)||!reviewFormats.some(f=>f.id===format))throw new Error('请选择已有的年度主题、风格与形式');
  if(!Number.isInteger(view?.year))throw new Error('年度总结缺少有效年份');
  const g=profile.github,t=profile.tokscale,availableSections=[];
  for(const [key,v]of Object.entries(g||{}))if(['activeDays','commitContributions','repositoriesWithCommits','longestStreakDays','totalContributions','restrictedContributions','pullRequests','newRepositories'].includes(key)){
    nonnegative(v,`GitHub ${key}`);if(v!==undefined&&!Number.isInteger(v))throw new Error(`GitHub ${key} 须为非负整数`);
  }
  for(const key of ['totalTokens','cacheReadPercent','cacheReadTokens','inputTokens','outputTokens','reasoningTokens','sessionCount','activeDays','globalRank'])nonnegative(t?.[key],`Tokscale ${key}`);
  for(const key of ['sessionCount','activeDays','globalRank'])if(t?.[key]!==undefined&&!Number.isInteger(t[key]))throw new Error(`Tokscale ${key} 须为非负整数`);
  if(present(t?.cacheReadPercent)&&t.cacheReadPercent>100)throw new Error('缓存读取占比须在0—100之间');
  if(g&&present(g.activeDays)&&present(g.commitContributions))availableSections.push({id:'github',name:'创造',eyebrow:'GITHUB',
    metrics:[metric(fmt(g.activeDays),'天','活跃天数'),metric(fmt(g.commitContributions),'次','提交贡献')],
    notes:[present(g.repositoriesWithCommits)?`${fmt(g.repositoriesWithCommits)} 个仓库有提交`:'',present(g.longestStreakDays)?`最长连续活跃 ${fmt(g.longestStreakDays)} 天`:''].filter(Boolean)});
  if(t&&present(t.totalTokens))availableSections.push({id:'ai',name:'协作',eyebrow:'TOKSCALE',
    metrics:[metric(t.totalTokens>=1e8?fmt(Math.round(t.totalTokens/1e8)):fmt(t.totalTokens),t.totalTokens>=1e8?'亿 Token':'Token','AI 协作')],
    notes:present(t.cacheReadPercent)?[`${t.cacheReadPercent}% 来自缓存读取`]:[]});
  availableSections.push({id:'travel',name:'行走',eyebrow:'TRAVEL',
    metrics:[metric(fmt(view.metrics.flightCount),'段','飞行航段'),metric(fmt(Math.round(view.metrics.flightKm)),'公里','飞行里程')],
    notes:(profile.destinations||view.cities?.map(c=>c.name)||[]).slice(0,5),
    mobility:{km:Math.round(view.metrics.totalKm),hours:view.metrics.flightHours,cities:view.metrics.cities,countries:view.metrics.countries},
    includesPlanned:Boolean(view.policy?.includePlanned)});
  const sections=themeSections(availableSections,theme);
  if(!sections.length)throw new Error('该主题暂无数据；请在年度配置中提供 GitHub 或 Tokscale 快照，或选择旅行主题');
  const memory=profile.memory||view.memory;
  const memoryLines=memory?.lines||(memory?[memory.label,memory.title,...(memory.body||[])].filter(Boolean):[]);
  const themeTitles=Object.fromEntries(reviewThemes.map(t=>[t.id,profile.title&&t.id===(profile.theme||'life')?profile.title:defaultTitle(t.id)]));
  const title=themeTitles[theme];
  const model={schema:'journey-atlas.year-review.v1',year:view.year,theme,style,format,title,themeTitles,name:profile.displayName||'',preview:view.asOf<`${view.year}-12-31`,
    asOf:view.asOf,dataThrough:view.dataThrough,sections,availableSections,
    memory:memoryLines.length?{title:memory.titleLabel||'移动的节奏',lines:memoryLines.slice(0,4),metrics:memory.metrics,range:memory.range,timeline:memory.timeline}:null,
    highlights:view.highlights||null,
    countries:view.countries||[],
    newCountries:view.newCountries||[],
    newCities:view.newCities||[],
    github:normalizeRichGitHub(g),
    ai:normalizeRichAi(t),
    base:view.base,farthest:view.farthest,travelMetrics:view.metrics,
    destinations:(profile.destinations||view.cities?.map(c=>c.name)||[]).slice(0,5),
    flightDurationKnown:(view.routes||[]).filter(r=>r.mode==='飞机'&&r.countDuration!==false).every(r=>travelTime(r).minutes!==null),
    flights:(view.routes||[]).filter(r=>r.mode==='飞机').map(r=>({id:r.id,date:r.startDate||r.date||'',points:r.points,cities:r.cities,planned:(view.plannedRouteIds||[]).includes(r.id)})),
    projects:(profile.projects||[]).map(p=>({name:String(p.name||''),description:String(p.description||'')})).filter(p=>p.name),
    sourceRefs:profile.sourceRefs||[],travelPolicy:view.policy,plannedRouteIds:view.plannedRouteIds||[]};
  const pages=storyPages(model,{strict:format==='story'});
  model.storyPages=pages;
  model.pages=format==='single'?[{id:'overview',kind:'overview',title}]:pages;
  return model;
}

export function selectYearReview(base,{theme=base.theme,style=base.style,format=base.format}={}){
  if(!reviewThemes.some(t=>t.id===theme)||!reviewStyles.some(s=>s.id===style)||!reviewFormats.some(f=>f.id===format))throw new Error('请选择已有的主题、风格和形式');
  const sections=themeSections(base.availableSections||base.sections,theme);
  if(!sections.length)throw new Error('这个年度尚无该主题数据，请先补充年度快照。');
  const title=base.themeTitles?.[theme]||defaultTitle(theme);
  const model={...base,theme,style,format,title,sections};
  const story=storyPages(model,{strict:format==='story'});
  return {...model,storyPages:story,pages:format==='single'?[{id:'overview',kind:'overview',title}]:story};
}

export const escapeReview=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));

const textUnits=s=>[...String(s??'')].reduce((n,c)=>n+(/[\u0000-\u00ff]/u.test(c)?0.56:1),0);
const cleanBreak=s=>s.replace(/[\s·]+$/u,'');
function linesFor(text,maxUnits=22){
  const lines=[];let line='',width=0;
  const tokens=String(text??'').match(/\n|[^\s·，。；]+\([0-9,.\sA-Za-z%]+\)|\([0-9,.\sA-Za-z%]+\)|[A-Za-z0-9_./+-]+(?:,[0-9]{3})*(?:\s*\([0-9,.\sA-Za-z%]+\))?|\s+|./gu)||[];
  for(const tok of tokens){
    if(tok==='\n'){lines.push(cleanBreak(line));line='';width=0;continue;}
    if(width===0&&/^[\s·]+$/u.test(tok))continue;
    const tw=textUnits(tok);
    if(width+tw<=maxUnits){line+=tok;width+=tw;}
    else if(tw<=maxUnits){
      if(line)lines.push(cleanBreak(line));
      const tr=tok.replace(/^[\s·]+/u,'');line=tr;width=textUnits(tr);
    }else{
      for(const ch of tok){
        const cw=textUnits(ch);
        if(width+cw>maxUnits&&line){lines.push(cleanBreak(line));line='';width=0;}
        line+=ch;width+=cw;
      }
    }
  }
  if(line)lines.push(cleanBreak(line));
  return lines;
}

function buildOverviewChapters(model){
  const h=model.highlights,chapters=[];
  if(h?.burst){
    chapters.push({
      tag:`01 / ${fmtShort(h.burst.from)}—${fmtShort(h.burst.to)}`,
      right:`${fmt(h.burst.km)} km · ${h.burst.hours} h`,
      title:`${h.burst.dominantMonth||Number(h.burst.from.slice(5,7))} 月高密出行：${h.burst.days} 天跨 ${h.burst.longitudeSpan}° 经度`,
      desc:`${h.burst.departures} 次出发、${h.burst.flightCount} 段飞行，串起 ${h.burst.stops.map(s=>s.name).join(' · ')}。`,
    });
  }
  if(h?.slowTrip){
    chapters.push({
      tag:`02 / ${fmtShort(h.slowTrip.from)}—${fmtShort(h.slowTrip.to)}`,
      right:`${h.slowTrip.days} 天 · ${h.slowTrip.newCitiesCount||h.slowTrip.stops.length} 城`,
      title:h.slowTrip.name,
      desc:`${h.slowTrip.stops.map(s=>s.name).slice(0,7).join(' → ')}，占全年新城市 ${h.slowTrip.shareOfNewCities}%。`,
    });
  }
  if(h?.longHaul){
    chapters.push({
      tag:`03 / LONG-HAUL`,
      right:`最远 ${fmt(h.longHaul.farthest?.km||0)} km`,
      title:h.longHaul.title,
      desc:h.longHaul.trips.map(t=>`${t.city}(${fmt(t.km)}km)`).join(' · '),
    });
  }
  if(h?.sameDay){
    chapters.push({
      tag:`04 / SAME-DAY RETURNS`,
      right:`${h.sameDay.count} 次 · ${fmt(h.sameDay.totalKm)} km`,
      title:`${h.sameDay.count} 次极限当日归`,
      desc:`${h.sameDay.trips.map(t=>`${fmtShort(t.date)} ${t.city}`).slice(0,4).join(' · ')}，同一天回到${model.base?.name||'基地'}。`,
    });
  }
  return chapters.slice(0,4);
}

function renderCreationOverviewBody({model,p,t,serifFont,monoFont}){
  const g=model.github||{},a=model.ai||{},span=g.activeSpan;
  const fit=(val,maxPx,baseSize)=>{
    const u=[...String(val)].reduce((n,c)=>n+(/[\u0000-\u00ff]/u.test(c)?0.58:1.03),0);
    return Number(Math.min(baseSize,maxPx/Math.max(1,u)).toFixed(2));
  };
  let svg='';
  let yCursor=268;

  // 1. Dark Telemetry Hero Plate (y=268..678, h=410) when 12-month data exists
  if(Array.isArray(g.monthlyContributions)&&g.monthlyContributions.length===12){
    const py=yCursor,ph=410;
    svg+=`<rect x="68" y="${py}" width="1064" height="${ph}" rx="14" fill="#0D1623" stroke="rgba(212,175,122,0.26)" stroke-width="1.4"/>`;
    svg+=t(102,py+42,`ANNUAL CREATION TELEMETRY  ·  JAN — DEC ${model.year}`,{size:14.5,fill:'#D4AF7A',font:monoFont,weight:700,spacing:2});
    const peakRight=g.peakDay
      ?`SINGLE-DAY PEAK ${fmtShort(g.peakDay.date)}  ·  ${fmt(g.peakDay.contributions)} CONTRIBUTIONS`
      :`TOTAL ${fmt(g.totalContributions||g.commitContributions||0)} CONTRIBUTIONS`;
    svg+=t(1098,py+42,peakRight,{size:13.5,fill:'#8FA3B5',font:monoFont,anchor:'end',spacing:1.4});

    const months=g.monthlyContributions,maxM=Math.max(1,...months),peakIdx=months.indexOf(maxM);
    const baseY=py+302,maxH=204;
    for(const frac of [0.25,0.5,0.75,1]){
      const gy=(baseY-maxH*frac).toFixed(1);
      svg+=`<path d="M102 ${gy} H1098" stroke="rgba(212,175,122,0.11)" stroke-width="1" stroke-dasharray="3 6"/>`;
    }
    svg+=`<path d="M102 ${baseY} H1098" stroke="rgba(212,175,122,0.28)" stroke-width="1.3"/>`;
    months.forEach((v,i)=>{
      const bx=116+i*82,cx=bx+24;
      const bh=v>0?Math.max(10,Math.round((v/maxM)*maxH)):4,by=baseY-bh;
      const isPeak=v>0&&i===peakIdx;
      const fill=isPeak?'#E88556':v>0?'#D4AF7A':'rgba(143,163,181,0.22)';
      svg+=`<rect x="${bx}" y="${by}" width="48" height="${bh}" rx="6" fill="${fill}"/>`;
      if(v>0){
        const lbl=v>=1000?`${(v/1000).toFixed(1)}k`:String(v);
        svg+=t(cx,by-10,lbl,{size:15,fill:isPeak?'#E88556':'#F4EFE6',font:monoFont,weight:700,anchor:'middle'});
      }
      svg+=t(cx,baseY+28,`${i+1}月`,{size:15,fill:isPeak?'#E88556':'#8FA3B5',weight:600,anchor:'middle'});
    });

    if(span){
      const pct=((span.activeDays/Math.max(1,span.spanDays))*100).toFixed(1);
      const streakLine=`${fmtShort(span.from)} 点燃引擎  ·  最长连击 ${fmt(g.longestStreakDays||0)} 天${span.pauseDate?`  ·  仅 ${fmtShort(span.pauseDate)} 休整 1 天`:''}${span.currentStreakDays?`  ·  续接 ${span.currentStreakDays} 天连击`:''}（区间在线率 ${pct}%）`;
      svg+=`<path d="M102 ${py+352} H1098" stroke="rgba(212,175,122,0.16)" stroke-width="1"/>`;
      svg+=t(102,py+384,streakLine,{size:fit(streakLine,996,15.5),fill:'#D4AF7A'});
    }
    const langs=[...new Set((g.topRepositories||[]).map(r=>r.language).filter(Boolean))];
    const capParts=[
      langs.length?`核心技术栈 · ${langs.join(' · ')}`:'',
      present(g.newRepositories)?`年内新建 ${fmt(g.newRepositories)} 个仓库`:'',
      present(g.pullRequests)?`合并与发起 ${fmt(g.pullRequests)} 个 PR`:'',
    ].filter(Boolean).join('  ·  ');
    if(capParts)svg+=t(68,py+436,capParts,{size:16,fill:p.muted});
    yCursor+=462;
  }

  // 2. 4-Column Creation KPI Strip
  svg+=`<path d="M68 ${yCursor} H1132" stroke="${p.frame}" stroke-width="1.3"/>`;
  const kpis=[
    {eyebrow:'GITHUB COMMITS',val:fmt(g.commitContributions||0),unit:' 次',sub:present(g.totalContributions)?`全口径 ${fmt(g.totalContributions)} 次贡献`:`${fmt(g.activeDays||0)} 个活跃贡献日`,accent:false},
    {eyebrow:'CONSISTENCY',val:fmt(g.longestStreakDays||g.activeDays||0),unit:' 天',sub:g.longestStreakDays?`最长连击 · ${fmt(g.activeDays||0)} 活跃日`:'全年活跃贡献日',accent:false},
    {eyebrow:'ECOSYSTEM',val:fmt(g.repositoriesWithCommits||0),unit:' 仓',sub:present(g.newRepositories)?`年内新建 ${fmt(g.newRepositories)} 个仓库`:`日均 ${((g.commitContributions||0)/Math.max(1,g.activeDays||1)).toFixed(1)} 次提交`,accent:false},
    {eyebrow:'AI TOKENS',val:a.totalTokens>=1e8?fmt(Math.round(a.totalTokens/1e8)):fmt(a.totalTokens||0),unit:a.totalTokens>=1e8?' 亿':'',sub:present(a.cacheReadPercent)?`${a.cacheReadPercent}% 上下文缓存复用`:'Tokscale 协同计量',accent:true},
  ];
  const colXs=[68,360,618,868];
  kpis.forEach((k,i)=>{
    const cx=colXs[i];
    if(i>0)svg+=`<path d="M${cx-20} ${yCursor+18} V${yCursor+124}" stroke="${p.frame}" stroke-width="1.1"/>`;
    svg+=t(cx,yCursor+34,k.eyebrow,{size:13,fill:p.muted,font:monoFont,weight:600,spacing:1.8});
    svg+=t(cx,yCursor+90,k.val+k.unit,{size:44,fill:k.accent?p.accent:p.ink,font:serifFont});
    svg+=t(cx,yCursor+122,k.sub,{size:15.5,fill:p.muted});
  });
  yCursor+=142;
  svg+=`<path d="M68 ${yCursor} H1132" stroke="${p.frame}" stroke-width="1.3"/>`;
  yCursor+=26;

  // 3. Flagship Systems 2x2 Grid
  const pillars=model.projects.length
    ?model.projects.slice(0,4).map((pr,i)=>({
        tag:`0${i+1} / FLAGSHIP SYSTEM`,
        right:'CORE ARCHITECTURE',
        title:pr.name,
        desc:pr.description,
      }))
    :(g.topRepositories||[]).slice(0,4).map((r,i)=>({
        tag:`0${i+1} / ${r.language||'REPOSITORY'}`,
        right:`${fmt(r.commits)} COMMITS`,
        title:r.name,
        desc:r.createdAt?`创建于 ${r.createdAt} · 持续演进的主力代码仓库`:'年度主力活跃代码仓库',
      }));
  if(pillars.length){
    svg+=t(68,yCursor+16,'FLAGSHIP SYSTEMS  ·  年度核心作品矩阵',{size:15,fill:p.accent,font:monoFont,weight:700,spacing:2});
    yCursor+=34;
    pillars.forEach((ch,i)=>{
      const col=i%2,row=Math.floor(i/2);
      const cx=68+col*542,cy=yCursor+row*162;
      svg+=`<rect x="${cx}" y="${cy}" width="522" height="146" rx="12" fill="${p.panel}" stroke="${p.panelStroke}" stroke-width="1.2"/>`;
      svg+=t(cx+22,cy+34,ch.tag,{size:13.5,fill:p.accent,font:monoFont,weight:700});
      svg+=t(cx+500,cy+34,ch.right,{size:12.5,fill:p.muted,font:monoFont,anchor:'end'});
      svg+=t(cx+22,cy+72,ch.title,{size:fit(ch.title,476,23),weight:700});
      linesFor(ch.desc,29).slice(0,2).forEach((ln,j)=>svg+=t(cx+22,cy+104+j*24,ln,{size:15.5,fill:p.muted}));
    });
    yCursor+=Math.ceil(pillars.length/2)*162+14;
  }

  // 4. Dark Footer Strip: Tokscale Breakdown × Top Repositories
  const boxH=196,fy=Math.min(1504-boxH,Math.max(yCursor,1282));
  svg+=`<rect x="68" y="${fy}" width="1064" height="${boxH}" rx="14" fill="#101B29"/>`;
  if(model.ai){
    svg+=t(98,fy+38,'AI COLLABORATION  ·  TOKSCALE',{size:13.5,fill:'#D4AF7A',font:monoFont,weight:700,spacing:1.8});
    if(present(a.globalRank))svg+=t(596,fy+38,`GLOBAL #${a.globalRank}`,{size:12.5,fill:'#E88556',font:monoFont,weight:700,anchor:'end',spacing:1.2});
    const aiVal=a.totalTokens>=1e8?`${fmt(Math.round(a.totalTokens/1e8))} 亿 Token`:`${fmt(a.totalTokens)} Token`;
    const aiHead=present(a.sessionCount)?`${aiVal}   ·   ${fmt(a.sessionCount)} 次会话`:aiVal;
    svg+=t(98,fy+90,aiHead,{size:fit(aiHead,498,32),fill:'#F4EFE6',font:serifFont});
    const outReason=(a.outputTokens||0)+(a.reasoningTokens||0);
    const breakdownParts=[
      present(a.cacheReadTokens)?`缓存命中 ${(a.cacheReadTokens/1e8).toFixed(0)} 亿`:'',
      present(a.inputTokens)?`新增输入 ${(a.inputTokens/1e8).toFixed(0)} 亿`:'',
      outReason>0?`输出与推理 ${(outReason/1e8).toFixed(1)} 亿`:'',
    ].filter(Boolean).join(' · ');
    svg+=t(98,fy+128,breakdownParts||`${a.cacheReadPercent||0}% 上下文缓存读取复利`,{size:fit(breakdownParts||'x',498,15.5),fill:'#8FA3B5'});
    const avgPerSession=present(a.sessionCount)&&a.sessionCount>0?`单次会话平均调动 ${fmt(Math.round(a.totalTokens/a.sessionCount/1e4))} 万 Token 长上下文`:'让架构规范与跨仓记忆成为持续复利';
    svg+=t(98,fy+162,avgPerSession,{size:fit(avgPerSession,498,15.5),fill:'#D4AF7A'});
  }
  if(model.github){
    const rx=model.ai?650:98,maxRight=model.ai?452:960;
    if(model.ai)svg+=`<path d="M622 ${fy+26} V${fy+boxH-26}" stroke="rgba(212,175,122,0.24)" stroke-width="1.2"/>`;
    svg+=t(rx,fy+38,'TOP REPOSITORY ENGINES  ·  GITHUB',{size:13.5,fill:'#D4AF7A',font:monoFont,weight:700,spacing:1.8});
    const avgCommit=`${((g.commitContributions||0)/Math.max(1,g.activeDays||1)).toFixed(1)} / 活跃日`;
    svg+=t(1102,fy+38,avgCommit,{size:12.5,fill:'#8FA3B5',font:monoFont,anchor:'end'});
    const tops=(g.topRepositories||[]).slice(0,4);
    if(tops.length){
      const r1=tops.slice(0,2).map(r=>`${r.name} (${fmt(r.commits)})`).join('  ·  ');
      const r2=tops.slice(2,4).map(r=>`${r.name} (${fmt(r.commits)})`).join('  ·  ');
      svg+=t(rx,fy+88,`${fmt(g.repositoriesWithCommits||tops.length)} 个活跃仓库协同演进`,{size:fit(`${fmt(g.repositoriesWithCommits||tops.length)} 个活跃仓库协同演进`,maxRight,28),fill:'#F4EFE6',font:serifFont});
      svg+=t(rx,fy+128,r1,{size:fit(r1,maxRight,15.5),fill:'#8FA3B5',font:monoFont});
      if(r2)svg+=t(rx,fy+162,r2,{size:fit(r2,maxRight,15.5),fill:'#D4AF7A',font:monoFont});
    }else{
      svg+=t(rx,fy+90,`${fmt(g.commitContributions||0)} 次归属提交`,{size:32,fill:'#F4EFE6',font:serifFont});
      svg+=t(rx,fy+132,`${fmt(g.activeDays||0)} 个活跃日持续交付`,{size:16,fill:'#8FA3B5'});
    }
  }
  return svg;
}

export function reviewPageSvg(model,pageIndex=0,{assets={}}={}){
  const page=model.pages[pageIndex];if(!page)throw new Error('年度总结页码不存在');
  const styleDef=reviewStyles.find(s=>s.id===model.style);if(!styleDef)throw new Error('年度总结风格不存在');
  if(page.kind!=='overview')return storyPageSvg(model,pageIndex,{colors:styleDef,assets});

  // Editorial Atlas Single Broadsheet (1200 x 1600 pure SVG)
  const p=editorialPalette(model.style,1); // Archival ivory/paper base for broadsheet readability
  const id=`overview-${model.year}-${model.theme}-${model.style}`;
  const bodyFont='PingFang SC, Hiragino Sans GB, sans-serif';
  const serifFont='Review Serif, Georgia, serif';
  const monoFont='SF Mono, Menlo, Review Sans, monospace';
  const t=(x,y,v,{size=32,fill=p.ink,font=bodyFont,weight=500,anchor='start',spacing=0}={})=>
    `<text x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" fill="${fill}" font-family="${font}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" letter-spacing="${spacing}">${escapeReview(v)}</text>`;

  const bgDef=`<radialGradient id="${id}-bg" cx="18%" cy="10%" r="85%"><stop offset="0%" stop-color="${p.bg2}"/><stop offset="68%" stop-color="${p.bg}"/><stop offset="100%" stop-color="${p.bg3}"/></radialGradient>`;
  let svg=`<rect width="1200" height="1600" fill="url(#${id}-bg)"/>`;
  svg+=`<rect x="28" y="28" width="1144" height="1544" rx="16" fill="none" stroke="${p.frame}" stroke-width="1.3"/>`;

  // Masthead
  const mastLeft=model.name?`ATLAS OF ${model.year}  ·  ${model.name.toUpperCase()}`:`ATLAS OF ${model.year}  ·  YEAR IN REVIEW`;
  const coordRight=model.theme==='creation'
    ?`CREATION & AI EDITION  ·  ${model.preview?'年内预览':String(model.year)}`
    :validPoint([model.base?.lat,model.base?.lon])
      ?`${Math.abs(model.base.lat).toFixed(2)}°${model.base.lat>=0?'N':'S'} ${Math.abs(model.base.lon).toFixed(2)}°${model.base.lon>=0?'E':'W'}  ·  ${model.base.name}`
      :(model.preview?'年内预览':String(model.year));
  svg+=t(68,84,mastLeft,{size:17,fill:p.muted,font:monoFont,weight:600,spacing:2.4});
  svg+=t(1132,84,coordRight,{size:16,fill:p.muted,font:monoFont,anchor:'end',spacing:1.6});
  svg+=`<path d="M68 106 H1132" stroke="${p.frame}" stroke-width="1.2"/>`;

  // Year & Title
  svg+=t(68,236,String(model.year),{size:132,font:serifFont,weight:400});
  const titleLines=linesFor(model.title,15);
  titleLines.slice(0,2).forEach((ln,i)=>svg+=t(1132,174+i*46,ln,{size:36,weight:700,anchor:'end'}));
  const dossierLabel=model.theme==='creation'?'年度创造与 AI 档案':model.theme==='travel'?'年度旅行与航图档案':'年度移动与创造档案';
  const dossierDate=model.theme==='creation'?(model.asOf||model.dataThrough):(model.dataThrough||model.asOf);
  svg+=t(1132,232,`${dossierLabel}  ·  ${dossierDate}`,{size:18,fill:p.muted,anchor:'end'});

  const richCreation=model.theme==='creation'&&(model.github?.monthlyContributions?.length===12||model.projects.length>0);
  if(richCreation){
    svg+=renderCreationOverviewBody({model,p,t,serifFont,monoFont});
  }else{
    const hasMap=model.theme!=='creation'&&model.flights.length>0&&assets.world;
    let yCursor=268;

    if(hasMap){
      const markers=[];
      if(validPoint([model.base?.lat,model.base?.lon]))markers.push({name:model.base.name,lat:model.base.lat,lon:model.base.lon,home:true});
      if(validPoint([model.farthest?.lat,model.farthest?.lon]))markers.push({name:model.farthest.name,lat:model.farthest.lat,lon:model.farthest.lon,accent:true});
      for(const c of (model.newCities||[]).slice(0,4)){
        if(validPoint([c.lat,c.lon])&&!markers.some(m=>m.name===c.name))markers.push({name:c.name,lat:c.lat,lon:c.lon,accent:true});
      }
      svg+=renderProjectedMap({flights:model.flights,markers,world:assets.world,p,x:68,y:yCursor,w:1064,h:410,id:id+'-map',darkPlate:true});
      const countryLine=(model.countries||[]).length?`足迹国家与地区 · ${model.countries.join(' · ')}`:`航线全景 · ${model.destinations.join(' · ')}`;
      svg+=t(68,yCursor+436,countryLine,{size:16,fill:p.muted});
      yCursor+=462;
    }

    // Mobility KPI strip (when not creation-only)
    if(model.theme!=='creation'){
      const tm=model.travelMetrics||{};
      svg+=`<path d="M68 ${yCursor} H1132" stroke="${p.frame}" stroke-width="1.3"/>`;
      const kpis=[
        {eyebrow:'TOTAL MOBILITY',val:fmt(Math.round(tm.totalKm||tm.flightKm||0)),unit:' km',sub:`绕赤道 ${((tm.totalKm||tm.flightKm||0)/40075).toFixed(2)} 圈`,accent:false},
        {eyebrow:'FLIGHTS',val:fmt(tm.flightCount||0),unit:' 段',sub:`飞行 ${fmt(Math.round(tm.flightKm||0))} km`,accent:false},
        {eyebrow:'AIRBORNE',val:fmt(tm.flightHours||0),unit:' h',sub:`空中累计 ${((tm.flightHours||0)/24).toFixed(1)} 天`,accent:false},
        {eyebrow:'NEW PLACES',val:fmt(tm.newCities||tm.cities||0),unit:tm.newCities?' 新城':' 城',sub:model.newCountries?.length?`新点亮 ${model.newCountries.join('·')}`:`${tm.countries||0} 个国家与地区`,accent:true},
      ];
      const colXs=[68,368,618,868];
      kpis.forEach((k,i)=>{
        const cx=colXs[i];
        if(i>0)svg+=`<path d="M${cx-20} ${yCursor+18} V${yCursor+124}" stroke="${p.frame}" stroke-width="1.1"/>`;
        svg+=t(cx,yCursor+34,k.eyebrow,{size:13,fill:p.muted,font:monoFont,weight:600,spacing:1.8});
        svg+=t(cx,yCursor+90,k.val+k.unit,{size:46,fill:k.accent?p.accent:p.ink,font:serifFont});
        svg+=t(cx,yCursor+122,k.sub,{size:16,fill:p.muted});
      });
      yCursor+=142;
      svg+=`<path d="M68 ${yCursor} H1132" stroke="${p.frame}" stroke-width="1.3"/>`;
      yCursor+=26;
    }

    // Signature Chapters 2x2 Grid OR Section Cards
    const chapters=model.theme!=='creation'?buildOverviewChapters(model):[];
    if(chapters.length){
      svg+=t(68,yCursor+16,'SIGNATURE CHAPTERS  ·  年度高光篇章',{size:15,fill:p.accent,font:monoFont,weight:700,spacing:2});
      yCursor+=34;
      chapters.forEach((ch,i)=>{
        const col=i%2,row=Math.floor(i/2);
        const cx=68+col*542,cy=yCursor+row*162;
        svg+=`<rect x="${cx}" y="${cy}" width="522" height="146" rx="12" fill="${p.panel}" stroke="${p.panelStroke}" stroke-width="1.2"/>`;
        svg+=t(cx+22,cy+34,ch.tag,{size:14,fill:p.accent,font:monoFont,weight:700});
        svg+=t(cx+500,cy+34,ch.right,{size:14,fill:p.muted,font:monoFont,anchor:'end'});
        svg+=t(cx+22,cy+72,ch.title,{size:23,weight:700});
        linesFor(ch.desc,28).slice(0,2).forEach((ln,j)=>svg+=t(cx+22,cy+104+j*24,ln,{size:16,fill:p.muted}));
      });
      yCursor+=Math.ceil(chapters.length/2)*162+14;
    }else{
      // Clean editorial cards for minimal views
      const cardH=Math.min(260,Math.floor(880/Math.max(1,model.sections.length)));
      model.sections.forEach((s,i)=>{
        const cy=yCursor+i*(cardH+22);
        svg+=`<rect x="68" y="${cy}" width="1064" height="${cardH}" rx="14" fill="${p.panel}" stroke="${p.panelStroke}" stroke-width="1.2"/>`;
        svg+=t(102,cy+48,`${s.name}  ·  ${s.eyebrow}`,{size:18,fill:p.accent,font:monoFont,weight:700,spacing:2});
        s.metrics.slice(0,2).forEach((m,j)=>{
          const mx=102+j*500;
          svg+=t(mx,cy+136,`${m.value} ${m.unit}`,{size:66,font:serifFont});
          svg+=t(mx,cy+178,m.label,{size:24,fill:p.muted});
        });
        if(s.notes.length)svg+=t(102,cy+cardH-28,s.notes.join(' · '),{size:22,fill:p.muted});
      });
      yCursor+=model.sections.length*(cardH+22)+16;
    }

    // Dual-Track Creation x AI dark footer strip
    if(chapters.length&&(model.github||model.ai)){
      const g=model.github||{},a=model.ai||{},span=g.activeSpan,road=g.onRoad;
      const hasRichStory=Boolean(span||road||g.bornOnRoad?.length||g.monthlyContributions?.length);
      const boxH=hasRichStory?196:164;
      const fy=Math.min(1504-boxH,Math.max(yCursor,hasRichStory?1282:1290));
      const fit=(val,maxPx,baseSize)=>{
        const u=[...String(val)].reduce((n,c)=>n+(/[\u0000-\u00ff]/u.test(c)?0.58:1.03),0);
        return Number(Math.min(baseSize,maxPx/Math.max(1,u)).toFixed(2));
      };
      svg+=`<rect x="68" y="${fy}" width="1064" height="${boxH}" rx="14" fill="#101B29"/>`;
      if(model.github){
        svg+=t(98,fy+38,road?'CREATION × FLIGHT  ·  GITHUB':'CREATION  ·  GITHUB',{size:13.5,fill:'#D4AF7A',font:monoFont,weight:700,spacing:1.8});
        if(Array.isArray(g.monthlyContributions)&&g.monthlyContributions.length===12){
          const maxM=Math.max(1,...g.monthlyContributions);
          g.monthlyContributions.forEach((v,mi)=>{
            const bh=v>0?Math.max(3,Math.round((v/maxM)*22)):2;
            const bx=456+mi*12,by=fy+41-bh;
            const bCol=v===maxM?'#E88556':v>0?'#D4AF7A':'rgba(143,163,181,0.25)';
            svg+=`<rect x="${bx}" y="${by}" width="8" height="${bh}" rx="2" fill="${bCol}"/>`;
          });
        }
        const ghTitle=`${fmt(g.commitContributions||0)} 次提交   ·   ${fmt(g.longestStreakDays||0)} 天连击`;
        svg+=t(98,fy+90,ghTitle,{size:fit(ghTitle,502,33),fill:'#F4EFE6',font:serifFont});
        const baseMeta=`${fmt(g.activeDays||0)} 活跃日 · ${fmt(g.repositoriesWithCommits||0)} 仓生长${present(g.totalContributions)?` · 全口径 ${fmt(g.totalContributions)} 贡献`:''}`;
        svg+=t(98,fy+128,baseMeta,{size:fit(baseMeta,502,16),fill:'#8FA3B5'});
        if(hasRichStory){
          const shortPlace=span?.pausePlace?span.pausePlace.replace(/^成都熊猫基地与/,'').split(' · ')[0].slice(0,4):'';
          const pauseNote=span?.pauseDate?`（仅 ${fmtShort(span.pauseDate)}${shortPlace?` ${shortPlace}`:''}留白）`:'';
          const line2=[
            span?`${fmtShort(span.from)} 起 ${span.activeDays}/${span.spanDays} 天在线${pauseNote}`:'',
            road?`${road.activeFlightDays}/${road.flightDays} 飞行日在线`:'',
          ].filter(Boolean).join(' · ');
          if(line2)svg+=t(98,fy+162,line2,{size:fit(line2,502,15.5),fill:'#D4AF7A'});
        }
      }
      if(model.ai){
        const ax=model.github?654:98,maxRight=model.github?448:950;
        if(model.github)svg+=`<path d="M624 ${fy+26} V${fy+boxH-26}" stroke="rgba(212,175,122,0.24)" stroke-width="1.2"/>`;
        svg+=t(ax,fy+38,'AI COLLABORATION  ·  TOKSCALE',{size:13.5,fill:'#D4AF7A',font:monoFont,weight:700,spacing:1.8});
        if(present(a.cacheReadPercent))svg+=t(1102,fy+38,`${a.cacheReadPercent}% CACHE`,{size:12.5,fill:'#8FA3B5',font:monoFont,anchor:'end',spacing:1.2});
        const aiVal=a.totalTokens>=1e8?`${fmt(Math.round(a.totalTokens/1e8))} 亿 Token`:`${fmt(a.totalTokens)} Token`;
        svg+=t(ax,fy+90,aiVal,{size:36,fill:'#F4EFE6',font:serifFont});
        const aiLine1=road?.burstDays
          ?`高密出行 ${road.burstActiveDays}/${road.burstDays} 天全程在线（${fmt(road.burstContributions)} 次贡献）`
          :`与 AI 协同把想法写进现实 · ${model.year} 年度快照`;
        svg+=t(ax,fy+128,aiLine1,{size:fit(aiLine1,maxRight,16),fill:'#8FA3B5'});
        if(hasRichStory){
          const bornList=g.bornOnRoad?.length
            ?`旅途催生 ${g.bornOnRoad.slice(0,3).map(r=>r.name).join(' · ')}`
            :g.topRepositories?.length
              ?`主力引擎 ${g.topRepositories.slice(0,2).map(r=>r.name).join(' · ')}`
              :'';
          if(bornList)svg+=t(ax,fy+162,bornList,{size:fit(bornList,maxRight,15.5),fill:'#D4AF7A'});
        }
      }
    }
  }

  // Passport / Creation MRZ colophon (theme-scoped so creation theme has zero travel leakage)
  const cleanName=(model.name||(model.theme==='creation'?'CREATOR':'TRAVELER')).toUpperCase().replace(/[^A-Z0-9]+/g,'<');
  const mrz=model.theme==='creation'
    ?`P<OPL<${cleanName}<CREATION<${model.year}<${model.github?.commitContributions||0}COMMITS<${model.github?.repositoriesWithCommits||0}REPOS<<<<`
    :`P<CHN<${cleanName}<ATLAS<${model.year}<${model.travelMetrics?.flightCount||0}FLIGHTS<${Math.round(model.travelMetrics?.totalKm||0)}KM<<<<`;
  svg+=t(68,1540,mrz,{size:13,fill:p.muted,font:monoFont,spacing:1.8});
  svg+=t(1132,1540,model.theme==='creation'?'CREATION ATLAS  ·  EDITORIAL EDITION':'JOURNEY ATLAS  ·  EDITORIAL EDITION',{size:13,fill:p.muted,font:monoFont,anchor:'end',spacing:1.6});

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600" role="img" aria-labelledby="${id}-title"><title id="${id}-title">${escapeReview(`${model.year} ${page.title}`)}</title><defs>${bgDef}</defs><style>${fontCss(assets.fonts)}</style>${svg}</svg>`;
}

export function reviewPageHtml(model,index=0,options={}){return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeReview(model.year+' '+model.pages[index].title)}</title><style>html,body{margin:0}svg{display:block;max-width:100%;height:auto}body{background:${reviewStyles.find(s=>s.id===model.style).bg}}</style><body>${reviewPageSvg(model,index,options)}</body></html>`;}
