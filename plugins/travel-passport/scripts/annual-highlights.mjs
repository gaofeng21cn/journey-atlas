import {greatCircleKm} from './travel-layers.mjs';
import {travelTime} from '../src/transport-time.mjs';

const startOf=r=>r.startDate||String(r.date||'').match(/\d{4}-\d{2}-\d{2}/)?.[0]||'';
const isoDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''));
const dayMs=86400000;
const toUtcDay=d=>isoDate(d)?Date.UTC(Number(d.slice(0,4)),Number(d.slice(5,7))-1,Number(d.slice(8,10))):null;
const daySpan=(a,b)=>{const sa=toUtcDay(a),sb=toUtcDay(b);return sa!==null&&sb!==null?Math.max(1,Math.round((sb-sa)/dayMs)+1):null;};
const fmtShort=d=>isoDate(d)?`${d.slice(5,7)}.${d.slice(8,10)}`:String(d||'').slice(5)||String(d||'');

const REGION_BY_COUNTRY=new Map([
  ...['英国','法国','德国','意大利','西班牙','荷兰','瑞士','奥地利','比利时','葡萄牙','希腊','挪威','瑞典','丹麦','芬兰','冰岛','爱尔兰','捷克','波兰','匈牙利','克罗地亚','土耳其'].map(c=>[c,'欧洲']),
  ...['阿联酋','卡塔尔','沙特阿拉伯','阿曼','约旦','以色列','巴林','科威特'].map(c=>[c,'中东']),
  ...['美国','加拿大','墨西哥'].map(c=>[c,'北美']),
  ...['澳大利亚','新西兰'].map(c=>[c,'大洋洲']),
  ...['巴西','阿根廷','智利','秘鲁','哥伦比亚'].map(c=>[c,'南美']),
  ...['埃及','摩洛哥','南非','肯尼亚','坦桑尼亚'].map(c=>[c,'非洲']),
]);

function regionOf(country){return REGION_BY_COUNTRY.get(country)||'海外';}

function extractMonthlyFlights(routes,plannedSet){
  const months=Array.from({length:12},(_,i)=>({month:i+1,actual:0,planned:0,total:0}));
  for(const r of routes){
    if(r.mode!=='飞机')continue;
    const d=startOf(r);
    if(!/^\d{4}-(0[1-9]|1[0-2])/.test(d))continue;
    const m=months[Number(d.slice(5,7))-1];
    const segs=Math.max(1,(r.points?.length||2)-1);
    if(plannedSet.has(r.id))m.planned+=segs;
    else m.actual+=segs;
    m.total=m.actual+m.planned;
  }
  const peakCount=Math.max(0,...months.map(m=>m.total));
  const peakMonths=peakCount>0?months.filter(m=>m.total===peakCount).map(m=>m.month):[];
  return {months,peakCount,peakMonths};
}

function extractSameDay(atlas,routes,view,plannedSet){
  const baseName=view.base?.name||'';
  if(!baseName)return null;
  const placeIndex=new Map((atlas?.locationLayer?.places||[]).map(p=>[p.id,p]));
  const placeRegion=p=>p?.regionCode||p?.unitId||'';
  const basePlace=placeIndex.get(view.base?.id)||view.base||{};
  const baseRegion=placeRegion(basePlace)||placeRegion(view.base);
  const newCityNames=new Set((view.newCities||[]).map(c=>c.name));

  const cityMetaByPlaceId=new Map();
  const cityMetaByName=new Map();
  for(const p of atlas?.locationLayer?.places||[]){
    if(p.include===false||p.status!=='已到访'||['交通节点','行政区','区域接续'].includes(p.level))continue;
    const meta={placeId:p.id,city:p.name,regionCode:placeRegion(p),country:p.country||''};
    cityMetaByPlaceId.set(p.id,meta);
    if(!cityMetaByName.has(p.name))cityMetaByName.set(p.name,meta);
  }
  for(const c of view.cities||[]){
    const firstPid=(c.placeIds||[])[0]||c.id;
    const p=placeIndex.get(firstPid)||{};
    const meta={placeId:c.id,city:c.name,regionCode:placeRegion(p),country:c.country||p.country||''};
    for(const pid of c.placeIds||[c.id])cityMetaByPlaceId.set(pid,meta);
    cityMetaByName.set(c.name,meta);
  }

  const resolveEndpoint=(r,atEnd)=>{
    const idx=atEnd?-1:0;
    const pid=r.nodePlaceIds?.at(idx)||r.nodeIds?.at(idx)||'';
    if(pid&&placeIndex.has(pid)){
      const p=placeIndex.get(pid);
      if(p.id===view.base?.id||p.name===baseName){
        return {isBase:true,city:baseName,placeId:view.base?.id||p.id,regionCode:baseRegion,country:basePlace.country||''};
      }
      if(p.level==='交通节点'){
        if(p.parentId===view.base?.id||p.name.startsWith(baseName)){
          return {isBase:true,city:baseName,placeId:view.base?.id||'',regionCode:baseRegion,country:basePlace.country||''};
        }
        if(p.parentId&&cityMetaByPlaceId.has(p.parentId)){
          return {isBase:false,...cityMetaByPlaceId.get(p.parentId)};
        }
      }else{
        const meta=cityMetaByPlaceId.get(p.id)||{placeId:p.id,city:p.name,regionCode:placeRegion(p),country:p.country||''};
        return {isBase:meta.city===baseName,...meta};
      }
    }
    const cname=r.cities?.at(idx)||'';
    if(cname){
      if(cname===baseName)return {isBase:true,city:baseName,placeId:view.base?.id||'',regionCode:baseRegion,country:basePlace.country||''};
      const meta=cityMetaByName.get(cname)||{placeId:'',city:cname,regionCode:'',country:''};
      return {isBase:false,...meta};
    }
    const rname=r.names?.at(idx)||'';
    if(rname){
      if(rname===baseName||rname.startsWith(baseName)){
        return {isBase:true,city:baseName,placeId:view.base?.id||'',regionCode:baseRegion,country:basePlace.country||''};
      }
      const stripped=rname.replace(/(?:南站|东站|北站|西站|站)$/u,'');
      if(cityMetaByName.has(stripped))return {isBase:false,...cityMetaByName.get(stripped)};
    }
    return null;
  };

  const yearPrefix=String(view.year||'');
  const maxDate=String(view.asOf||`${yearPrefix}-12-31`);
  const sourcePool=Array.isArray(atlas?.referenceRoutes)&&atlas.referenceRoutes.length?atlas.referenceRoutes:routes;
  const candidateLegs=sourcePool.filter(r=>{
    if(r.include===false||plannedSet.has(r.id))return false;
    if(r.recordType&&r.recordType!=='旅行航段')return false;
    const d=startOf(r);
    if(!isoDate(d)||(yearPrefix&&!d.startsWith(yearPrefix))||d>maxDate)return false;
    return ['飞机','铁路','公路','地面交通','轮渡'].includes(r.mode);
  });

  const byDate=new Map();
  for(const r of candidateLegs){
    const start=resolveEndpoint(r,false),end=resolveEndpoint(r,true);
    if(!start||!end||start.isBase===end.isBase)continue;
    const d=startOf(r);
    if(!byDate.has(d))byDate.set(d,[]);
    byDate.get(d).push({route:r,start,end});
  }

  const trips=[];
  for(const [date,list] of [...byDate.entries()].sort((a,b)=>a[0].localeCompare(b[0]))){
    const out=list.filter(x=>x.start.isBase&&!x.end.isBase);
    const back=list.filter(x=>!x.start.isBase&&x.end.isBase);
    const usedBack=new Set();
    for(const o of out){
      const dest=o.end;
      const matchIdx=back.findIndex((b,idx)=>!usedBack.has(idx)&&b.start.city===dest.city);
      if(matchIdx<0)continue;
      usedBack.add(matchIdx);
      const match=back[matchIdx];
      if(baseRegion&&dest.regionCode&&dest.regionCode===baseRegion)continue;
      const rOut=o.route,rBack=match.route;
      const mode=(rOut.mode==='飞机'||rBack.mode==='飞机')
        ?'航空'
        :(rOut.vehicle==='高铁'||rBack.vehicle==='高铁')
          ?'高铁'
          :(rOut.mode==='铁路'||rBack.mode==='铁路')
            ?'铁路'
            :'地面';
      const km=Math.round((rOut.km||0)+(rBack.km||0));
      trips.push({
        date,
        city:dest.city,
        placeId:dest.placeId||'',
        regionCode:dest.regionCode||'',
        mode,
        km,
        isNewCity:newCityNames.has(dest.city),
        routeIds:[rOut.id,rBack.id],
      });
    }
  }
  if(!trips.length)return null;
  const maxKm=Math.max(...trips.map(t=>t.km));
  const flightCount=trips.filter(t=>t.mode==='航空').length;
  const railCount=trips.filter(t=>t.mode==='高铁'||t.mode==='铁路').length;
  const groundCount=trips.filter(t=>t.mode==='地面').length;
  const crossProvince=Boolean(baseRegion&&trips.every(t=>!t.regionCode||t.regionCode!==baseRegion));
  return {
    count:trips.length,
    flightCount,
    railCount,
    groundCount,
    crossProvince,
    totalKm:trips.reduce((s,t)=>s+t.km,0),
    trips:trips.map(t=>({...t,isLongest:t.km===maxKm})),
  };
}

function extractBurst(routes,view,plannedSet){
  const flights=routes
    .filter(r=>r.mode==='飞机'&&r.countDistance!==false&&isoDate(startOf(r))&&!plannedSet.has(r.id))
    .slice()
    .sort((a,b)=>startOf(a).localeCompare(startOf(b)));
  if(flights.length<4)return null;
  const baseName=view.base.name;
  let best=null;
  for(let i=0;i<flights.length;i++){
    const startDay=toUtcDay(startOf(flights[i]));
    if(startDay===null)continue;
    for(let j=i+2;j<flights.length;j++){
      const endDay=toUtcDay(startOf(flights[j]));
      if(endDay===null)continue;
      const span=Math.round((endDay-startDay)/dayMs)+1;
      if(span>25)break;
      const slice=flights.slice(i,j+1);
      const departures=slice.filter(r=>r.cities?.[0]===baseName).length;
      if(departures<2)continue;
      const km=Math.round(slice.reduce((s,r)=>s+(r.km||0),0));
      const segs=slice.reduce((s,r)=>s+Math.max(1,(r.points?.length||2)-1),0);
      const score=departures*100000+km;
      if(!best||score>best.score){
        best={score,slice,from:startOf(slice[0]),to:startOf(slice.at(-1)),days:span,departures,flightCount:segs,km};
      }
    }
  }
  if(!best)return null;
  const minutes=best.slice.reduce((s,r)=>s+(travelTime(r).minutes||0),0);
  const hours=Math.round(minutes/60);
  const cityByName=new Map(view.cities.map(c=>[c.name,c]));
  // Group destinations per departure leg
  const legGroups=[];
  let current=null;
  for(const r of best.slice){
    if(r.cities?.[0]===baseName||!current){
      current={from:startOf(r),to:startOf(r),km:0,cities:new Set(),points:[]};
      legGroups.push(current);
    }
    current.to=startOf(r);
    current.km+=r.km||0;
    for(const c of r.cities||[])if(c&&c!==baseName)current.cities.add(c);
    for(const pt of r.points||[])if(Array.isArray(pt)&&pt.length===2)current.points.push(pt);
  }
  const stops=[];
  const seenStop=new Set();
  for(const g of legGroups){
    // Pick the farthest non-base point in this departure leg
    let chosen=null,maxDist=-1;
    for(const name of g.cities){
      const c=cityByName.get(name);
      if(!c||!Number.isFinite(c.lat)||!Number.isFinite(c.lon))continue;
      const d=greatCircleKm([view.base.lat,view.base.lon],[c.lat,c.lon]);
      if(d>maxDist){maxDist=d;chosen={name:c.name,country:c.country,lat:c.lat,lon:c.lon};}
    }
    if(!chosen&&g.points.length){
      for(const pt of g.points){
        const d=greatCircleKm([view.base.lat,view.base.lon],pt);
        if(d>maxDist){maxDist=d;chosen={name:[...g.cities][0]||'目的地',country:'',lat:pt[0],lon:pt[1]};}
      }
    }
    if(chosen&&!seenStop.has(chosen.name)){
      seenStop.add(chosen.name);
      stops.push({...chosen,from:g.from,to:g.to,dateLabel:`${fmtShort(g.from)}—${fmtShort(g.to).slice(3)}`,km:Math.round(g.km)});
    }
  }
  const lons=[view.base.lon,...stops.map(s=>s.lon)].filter(Number.isFinite);
  const longitudeSpan=lons.length>=2?Math.round(Math.max(...lons)-Math.min(...lons)):0;
  const timezoneSpan=Math.max(1,Math.round(longitudeSpan/15));
  const totalFlightKm=Math.max(1,view.metrics?.flightKm||1);
  const midMs=Math.round(((toUtcDay(best.from)??0)+(toUtcDay(best.to)??0))/2);
  const dominantMonth=new Date(midMs).getUTCMonth()+1;
  return {
    from:best.from,
    to:best.to,
    dominantMonth,
    days:best.days,
    departures:best.departures,
    flightCount:best.flightCount,
    km:best.km,
    hours,
    shareOfYearKm:Math.round((best.km/totalFlightKm)*100),
    longitudeSpan,
    timezoneSpan,
    stops,
  };
}

function extractSlowTrip(atlas,view,inYearVisits){
  const newCityIds=new Set(view.newCities.map(c=>c.id));
  const journeys=new Map((atlas.journeyLayer?.journeys||[]).map(j=>[j.id,j]));
  const cityByPlaceId=new Map();
  for(const c of view.cities)for(const pid of c.placeIds||[c.id])cityByPlaceId.set(pid,c);

  const byJourney=new Map();
  for(const v of inYearVisits){
    const c=cityByPlaceId.get(v.placeId);
    if(!c||c.id===view.base.id)continue;
    const j=journeys.get(v.journeyId);
    const key=j?.closureGroup||v.journeyId;
    if(!key)continue;
    if(!byJourney.has(key))byJourney.set(key,{key,journey:j,cities:new Map(),dates:[]});
    const bucket=byJourney.get(key);
    const prev=bucket.cities.get(c.id);
    const d=v.startDate||'';
    if(!prev||(d&&(!prev.date||d<prev.date))){
      bucket.cities.set(c.id,{id:c.id,name:c.name,country:c.country,lat:c.lat,lon:c.lon,date:d,isNew:newCityIds.has(c.id)});
    }
    if(isoDate(v.startDate))bucket.dates.push(v.startDate);
    if(isoDate(v.endDate))bucket.dates.push(v.endDate);
  }
  let best=null;
  for(const b of byJourney.values()){
    const list=[...b.cities.values()].sort((a,c)=>(a.date||'9999').localeCompare(c.date||'9999'));
    const newCount=list.filter(c=>c.isNew).length;
    if(list.length<3&&newCount<2)continue;
    const sortedDates=b.dates.sort();
    const from=sortedDates[0]||'',to=sortedDates.at(-1)||from;
    const days=daySpan(from,to)||list.length;
    const countries=[...new Set(list.map(c=>c.country))];
    const mainCountry=countries[0]||'';
    const score=newCount*100+list.length*10+days;
    if(!best||score>best.score){
      best={score,name:b.journey?.name||`${mainCountry}深度行`,from,to,days,country:mainCountry,newCitiesCount:newCount,stops:list};
    }
  }
  if(!best)return null;
  const revisitEntry=(view.revisits||[]).find(r=>r.country===best.country);
  return {
    name:best.name,
    from:best.from,
    to:best.to,
    days:best.days,
    country:best.country,
    newCitiesCount:best.newCitiesCount,
    shareOfNewCities:view.newCities.length?Number(((best.newCitiesCount/view.newCities.length)*100).toFixed(1)):0,
    countryTripsInYear:revisitEntry?.trips||1,
    stops:best.stops,
  };
}

function extractLongHaul(atlas,view,inYearVisits=[]){
  const base=view.base;
  const newCountrySet=new Set(view.newCountries||[]);
  const journeys=new Map((atlas.journeyLayer?.journeys||[]).map(j=>[j.id,j]));
  const cityByName=new Map(view.cities.map(c=>[c.name,c]));
  const cityByPlaceId=new Map();
  for(const c of view.cities)for(const pid of c.placeIds||[c.id])cityByPlaceId.set(pid,c);

  const visitedCitiesByKey=new Map();
  for(const v of inYearVisits){
    const c=cityByPlaceId.get(v.placeId);
    if(!c||c.id===base.id||c.country===base.country)continue;
    const j=journeys.get(v.journeyId);
    const key=j?.closureGroup||v.journeyId;
    if(!key)continue;
    if(!visitedCitiesByKey.has(key))visitedCitiesByKey.set(key,[]);
    const list=visitedCitiesByKey.get(key);
    if(!list.some(x=>x.id===c.id))list.push(c);
  }

  const byJourney=new Map();
  for(const r of view.routes){
    if(r.mode!=='飞机')continue;
    const j=journeys.get(r.journeyId);
    const key=j?.closureGroup||r.journeyId||r.id;
    if(!byJourney.has(key))byJourney.set(key,{key,name:j?.name||'',routes:[]});
    byJourney.get(key).routes.push(r);
  }
  const candidates=[];
  for(const g of byJourney.values()){
    const dates=g.routes.map(startOf).filter(isoDate).sort();
    if(!dates.length)continue;
    const km=Math.round(g.routes.reduce((s,r)=>s+(r.km||0),0));
    let farPt=null,farDist=-1,farCity='',farCountry='';

    const groundCities=(visitedCitiesByKey.get(g.key)||[])
      .filter(c=>Number.isFinite(c.lat)&&Number.isFinite(c.lon));
    for(const c of groundCities){
      const d=greatCircleKm([base.lat,base.lon],[c.lat,c.lon]);
      if(d>farDist){
        farDist=d;
        farPt=[c.lat,c.lon];
        farCity=c.name;
        farCountry=c.country;
      }
    }

    if(!farPt||farDist<2500){
      farPt=null;farDist=-1;farCity='';farCountry='';
      for(const r of g.routes){
        for(let i=0;i<(r.points||[]).length;i++){
          const pt=r.points[i];
          if(!Array.isArray(pt)||pt.length!==2)continue;
          const d=greatCircleKm([base.lat,base.lon],pt);
          if(d>farDist){
            farDist=d;farPt=pt;
            farCity=r.cities?.[i]||r.names?.[i]||'';
            const cObj=cityByName.get(farCity);
            const routeCountries=Array.isArray(r.countries)?r.countries:[];
            farCountry=cObj?.country||routeCountries[i]||routeCountries.find(c=>c&&c!==base.country)||r.country||'';
          }
        }
      }
      if(!farPt||farDist<2500)continue;
      let bestCity=cityByName.get(farCity);
      if(!bestCity){
        for(const c of view.cities){
          if(greatCircleKm([c.lat,c.lon],farPt)<120){bestCity=c;break;}
        }
      }
      if(bestCity){farCity=bestCity.name;farCountry=bestCity.country;}
    }
    if(!farCountry||farCountry===base.country)continue;
    const region=regionOf(farCountry);
    candidates.push({
      key:g.key,
      name:g.name||`${farCity}往返`,
      from:dates[0],
      to:dates.at(-1),
      days:daySpan(dates[0],dates.at(-1))||1,
      km,
      straightKm:Math.round(farDist),
      city:farCity,
      country:farCountry,
      region,
      lat:farPt[0],
      lon:farPt[1],
      isNewCountry:newCountrySet.has(farCountry),
    });
  }
  if(!candidates.length)return null;
  const byRegion=new Map();
  for(const c of candidates){
    if(!byRegion.has(c.region))byRegion.set(c.region,[]);
    byRegion.get(c.region).push(c);
  }
  let chosenRegion=null,chosenTrips=null;
  for(const [reg,list] of byRegion.entries()){
    if(reg!=='海外'&&list.length>=2&&(!chosenTrips||list.length>chosenTrips.length)){
      chosenRegion=reg;chosenTrips=list.slice().sort((a,b)=>a.from.localeCompare(b.from));
    }
  }
  const trips=(chosenTrips||candidates.slice().sort((a,b)=>b.straightKm-a.straightKm).slice(0,3)).slice(0,3);
  const farthest=view.farthest||trips.slice().sort((a,b)=>b.straightKm-a.straightKm)[0];
  return {
    region:chosenRegion,
    tripCount:trips.length,
    title:chosenRegion&&trips.length>=2?`${trips.length===2?'两':trips.length===3?'三':trips.length}赴${chosenRegion}的切片`:'远方与洲际航程',
    farthest:{name:farthest.name||farthest.city,country:farthest.country||'',km:farthest.km||farthest.straightKm,lat:farthest.lat,lon:farthest.lon},
    trips,
  };
}

function extractHorizons(view){
  const newCities=[...(view.newCities||[])]
    .sort((a,b)=>(a.first||'9999').localeCompare(b.first||'9999'))
    .map(c=>({name:c.name,country:c.country,date:c.first||''}));
  const newCountries=(view.newCountries||[]).map(country=>{
    const cities=newCities.filter(c=>c.country===country);
    return {country,firstDate:cities[0]?.date||'',cities:cities.map(c=>c.name)};
  }).sort((a,b)=>(a.firstDate||'9999').localeCompare(b.firstDate||'9999'));
  return {newCountries,newCities};
}

export function extractAnnualHighlights(atlas,view,inYearVisits=[]){
  const plannedSet=new Set(view.plannedRouteIds||[]);
  const routes=view.routes||[];
  const monthly=extractMonthlyFlights(routes,plannedSet);
  const burst=extractBurst(routes,view,plannedSet);
  const slowTrip=extractSlowTrip(atlas,view,inYearVisits);
  const longHaul=extractLongHaul(atlas,view,inYearVisits);
  const sameDay=extractSameDay(atlas,routes,view,plannedSet);
  const horizons=extractHorizons(view);
  return {monthly,burst,slowTrip,longHaul,sameDay,horizons};
}
