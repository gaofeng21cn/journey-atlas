import {curvedPath} from './scope-model.mjs';
import {mapFrames,frameProject,frameFor,frameContains} from './map-frames.mjs';
import {sampleMapDots} from './map-dots.mjs';
import {placeLabels} from './map-labels.mjs';
import {cityMapMarkup} from './city-map.mjs';
import {gatewayIdentity} from './city-gateways.mjs';
import {backgroundMarkup} from './map-background.mjs';
import {isStructuralRoute,isRecordedMovement,orderedDisplayRoutes} from './route-semantics.mjs';
import {cityPassportSummary} from './city-passport-summary.mjs';
import {unwrapAntimeridianPolygons} from './geo.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const MAP_STYLE=`.land{fill:#E4DDD0;fill-opacity:.36;stroke:#B5AC9A;stroke-width:.75;stroke-linejoin:round}.land.active{fill:#2D7567;fill-opacity:.17;stroke:#4B8B7E;stroke-width:.9}.dot{fill:#C8BFAD;opacity:.76;pointer-events:none}.dot.active{fill:#2D7567;opacity:.94}.route{fill:none;stroke:#235E6F;stroke-width:1.3;opacity:.74;stroke-linecap:round;pointer-events:none}.route.air{stroke:#C2512F;stroke-width:1.45;opacity:.78}.route.structural{stroke:#9D978A;stroke-width:.85;stroke-dasharray:2 5;opacity:.28}.route.edge{stroke:#A07B5F;stroke-dasharray:4 5;opacity:.52}.stop{fill:#CA4E2E;stroke:#FAF7F0;stroke-width:.8;cursor:pointer}.transfer{fill:#8C9BA5;opacity:.82}.gateway{fill:#FAF7F0;stroke:#C2512F;stroke-width:1.45}.map-label{fill:#1C2B36;font:600 14px 'Manrope','PingFang SC','Helvetica Neue',Arial,sans-serif;paint-order:stroke;stroke:#FAF7F0;stroke-width:3.2;stroke-linejoin:round;pointer-events:none}.edge-label{fill:#6E5740;font-size:12px;font-weight:600}.map-source{fill:#7D7466;font:500 9.5px 'Manrope',Arial,'PingFang SC',sans-serif}.inset-rule{fill:none;stroke:#BFB5A2;stroke-width:1;stroke-dasharray:4 5}.land:hover{stroke:#2D7567;stroke-width:1.5;cursor:pointer}`;
const point=n=>[n.lat,n.lon];
const inBounds=([lat,lon],[w,s,e,n])=>lon>=w&&lon<=e&&lat>=s&&lat<=n;
const caches=new WeakMap();

export function mapMarkup(data,engine,view){
  if(view.scope.cityId)return cityMapMarkup(data,engine,view);
  if(!caches.has(data))caches.set(data,new Map());const cache=caches.get(data);
  if(cache.has(view.scope.id))return cache.get(view.scope.id);
  const {scope}=view,frames=mapFrames(scope).map(f=>({...f,project:frameProject(f)})),parts=[],reserved=[];
  const ownGeo=data.geometries[scope.geometryParent||scope.id],baseGeo=ownGeo||data.geometries.world;
  const active=new Set(view.units.filter(u=>u.active).flatMap(u=>[u.id,u.mapId].filter(Boolean)));
  const defs=frames.map((f,i)=>{const [x,y,w,h]=f.extent;return `<clipPath id="atlas-frame-${i}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`;}).join('');
  if(baseGeo)for(const f of baseGeo.features){
    if(scope.unitId&&f.id!==scope.unitId)continue;
    if(!ownGeo&&scope.id!=='world'&&!scope.countries.includes(f.id))continue;
    const frame=frameFor(frames,{unitId:f.id}),fi=frames.indexOf(frame);
    const poly=unwrapAntimeridianPolygons(f);
    const path=poly.filter(poly=>poly[0].some(([lon,lat])=>inBounds([lat,lon],frame.bounds))).map(poly=>poly.map(ring=>{
      let previous;return ring.map(([rawLon,lat],i)=>{
        let lon=rawLon;if(scope.id==='world'&&previous!==undefined){while(lon-previous>180)lon-=360;while(lon-previous< -180)lon+=360;}previous=lon;
        const [x,y]=frame.project([lat,lon]);return `${i?'L':'M'}${x.toFixed(1)},${y.toFixed(1)}`;
      }).join('')+'Z';
    }).join('')).join('');
    if(!path)continue;
    const u=scope.units.find(u=>u.id===f.id||u.mapId===f.id);
    parts.push(`<path class="land${active.has(f.id)||(scope.unitId||scope.placeCoverage)&&view.places.length?' active':''}" data-unit="${esc(f.id)}" fill-rule="evenodd" clip-path="url(#atlas-frame-${fi})" d="${path}"><title>${esc(u?.name||scope.placeCoverage&&scope.name||f.id)}</title></path>`);
    if(scope.id==='world')for(const shift of [-1,1]){const width=frame.project([0,180])[0]-frame.project([0,-180])[0];
      parts.push(`<g clip-path="url(#atlas-frame-${fi})"><path class="land${active.has(f.id)?' active':''}" data-unit="${esc(f.id)}" fill-rule="evenodd" transform="translate(${shift*width} 0)" d="${path}"><title>${esc(u?.name||f.id)}</title></path></g>`);}
  }
  const dots=scope.unitId&&ownGeo?sampleMapDots({...scope,step:0},{features:ownGeo.features.filter(f=>f.id===scope.unitId)}):data.mapDots?.[scope.id]||data.dots,visited=new Set(view.places.map(p=>p.country));
  for(const c of scope.coverage||[])visited.add(c);
  for(const [lon,lat,id]of dots){
    if(scope.unitId&&id!==scope.unitId)continue;
    if(!ownGeo&&scope.id!=='world'&&!scope.countries.includes(id))continue;
    const frame=frameFor(frames,{unitId:id});if(!frameContains(frame,[lat,lon]))continue;
    const [x,y]=frame.project([lat,lon]),on=ownGeo?active.has(id)||(scope.unitId||scope.placeCoverage)&&view.places.length:visited.has(id);
    parts.push(`<circle class="dot${on?' active':''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${scope.id==='world'?.75:1.25}"/>`);
  }
  const backdropIndex=parts.length,seen=new Set(),gateways=new Map(),recorded=view.routes.filter(isRecordedMovement),displayRoutes=orderedDisplayRoutes(view.routes).sort((a,b)=>Number(isStructuralRoute(a))-Number(isStructuralRoute(b))||Number(a.mode==='飞机')-Number(b.mode==='飞机'));
  const gatewayCatalog=data.gatewayCatalog||[],gatewayFor=n=>gatewayIdentity(n,{scope,catalog:gatewayCatalog});
  const pair=(a,b)=>[a,b].map(n=>n.lat.toFixed(5)+','+n.lon.toFixed(5)).join('>');
  const recordedPairs=new Set(recorded.flatMap(r=>r.nodes.slice(1).map((n,i)=>pair(r.nodes[i],n))));
  for(const r of displayRoutes)for(let i=1;i<r.nodes.length;i++){
    const from=r.nodes[i-1],to=r.nodes[i],aIn=engine.contains(scope,from),bIn=engine.contains(scope,to);
    if(!aIn&&!bIn)continue;
    const structural=isStructuralRoute(r);
    if(structural&&(!aIn||!bIn||recordedPairs.has(pair(from,to))))continue;
    const key=`${r.mode}|${from.lat},${from.lon}>${to.lat},${to.lon}`;if(seen.has(key))continue;seen.add(key);
    if(aIn&&bIn){
      const af=frameFor(frames,from),bf=frameFor(frames,to);
      const crossing=scope.id==='world'&&Math.abs(to.lon-from.lon)>180;
      const end=crossing?[to.lat,to.lon+(to.lon<from.lon?360:-360)]:point(to);
      const a=af.project(point(from)),b=bf.project(end),d=curvedPath(a,b,r.mode);
      if(d){const title=`<title>${esc(from.name)} → ${esc(to.name)} · ${esc(structural?'必要接续，路径未恢复':r.mode)}</title>`,cls=`route${structural?' structural':r.mode==='飞机'?' air':''}`;
        parts.push(`<path class="${cls}"${structural?' data-structural-link="true"':''} d="${d}" clip-path="url(#atlas-clip)">${title}</path>`);
        if(crossing){const width=af.project([0,180])[0]-af.project([0,-180])[0],shift=to.lon<from.lon?-width:width;
          parts.push(`<path class="${cls}"${structural?' data-structural-link="true"':''} d="${curvedPath([a[0]+shift,a[1]],[b[0]+shift,b[1]],r.mode)}" clip-path="url(#atlas-clip)">${title}</path>`);}
      }
    }else{
      const home=aIn?from:to,away=aIn?to:from,fi=frames.indexOf(frameFor(frames,home)),identity=gatewayFor(away);
      const east=((away.lon-home.lon+540)%360)-180>=0,gkey=`${fi}|${east?'E':'W'}|${identity.key}`;
      if(!gateways.has(gkey))gateways.set(gkey,{away,identity,east,fi,links:[]});
      gateways.get(gkey).links.push({home,mode:r.mode,inbound:!aIn});
    }
  }
  for(const [fi,frame]of frames.entries()){
    if(fi){const [x,y,w,h]=frame.extent;parts.push(`<rect class="inset-rule" x="${x-7}" y="${y-8}" width="${w+14}" height="${h+16}"/><text class="map-label" x="${x}" y="${y-18}">${esc(frame.label)}</text>`);}
    for(const east of [false,true]){
      const side=[...gateways.values()].filter(g=>g.fi===fi&&g.east===east).sort((a,b)=>b.away.lat-a.away.lat);
      const [x,y,w,h]=frame.extent,gap=Math.min(26,(h-35)/Math.max(side.length,1));
      side.forEach((g,i)=>{
        g.x=fi?(east?x+w+7:x-7):(east?900:100);g.y=y+h/2+(i-(side.length-1)/2)*gap;
        for(const l of g.links){const home=frame.project(point(l.home)),edge=[g.x,g.y];
          const label=g.identity?.name||g.away.name;
          parts.push(`<path class="route edge${l.mode==='飞机'?' air':''}" data-gateway-kind="${esc(g.identity?.kind||'city')}" d="${curvedPath(l.inbound?edge:home,l.inbound?home:edge,l.mode)}"><title>${esc(l.inbound?label:l.home.name)} → ${esc(l.inbound?l.home.name:label)}</title></path>`);}
        const label=g.identity?.name||g.away.name,kind=g.identity?.kind||'city',description=g.identity?.description||label;
        parts.push(`<circle class="gateway" data-gateway-kind="${esc(kind)}" cx="${g.x}" cy="${g.y}" r="2.8"/><text class="map-label edge-label" data-gateway-kind="${esc(kind)}" x="${g.x+(east?9:-9)}" y="${g.y+4}" text-anchor="${east?'start':'end'}"><title>${esc(kind==='unknown'?description:label)}</title>${esc(label)}</text>`);
        const width=[...label].length*13;reserved.push({x:east?g.x+6:g.x-9-width,y:g.y-12,w:width+3,h:18});
      });
    }
  }
  const shownNodes=new Set([...displayRoutes.flatMap(r=>r.nodes.map(n=>n.id)),...view.places.map(p=>p.id)]);
  for(const n of view.nodes.filter(n=>shownNodes.has(n.id))){
    const frame=frameFor(frames,n);if(!frameContains(frame,point(n)))continue;
    const [x,y]=frame.project(point(n));
    parts.push(`<circle class="${n.visited?'stop':'transfer'}" data-node="${esc(n.id)}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${n.visited?2.5:1.3}"><title>${esc(n.name)}</title></circle>`);
  }
  const labels=placeLabels({...view,routes:recorded},frames,frameFor,reserved);
  for(const label of labels){
    const {id,name,x,y,anchor,nodeX,nodeY}=label;
    parts.push(`<path d="M${nodeX},${nodeY}L${x+(anchor==='end'?4:-4)},${y-5}" fill="none" stroke="#94a39d" stroke-width=".7" pointer-events="none"/><text class="map-label place-label" data-place-label="${esc(id)}" x="${x}" y="${y}" text-anchor="${anchor}">${esc(name)}</text>`);
  }
  parts.splice(backdropIndex,0,backgroundMarkup(data,view,frames,baseGeo,[...reserved,...labels.map(l=>l.box)]));
  parts.push(`<text class="map-source" x="500" y="628" text-anchor="middle">${esc(scope.source||'')} · ${esc(scope.name)}</text>`);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 640" role="img" aria-label="${esc(scope.name)}旅行地图"><style>${MAP_STYLE}</style><defs>${defs}<clipPath id="atlas-clip"><rect width="1000" height="640"/></clipPath></defs>${parts.join('')}</svg>`;
  cache.set(scope.id,svg);return svg;
}
export function passportLines(view){
  const {scope,stats}=view,slug=scope.english.toUpperCase().replace(/[^A-Z0-9 ]/g,'').replaceAll(' ','<')||scope.id.toUpperCase().replace(/[^A-Z0-9]/g,'<');
  const city=cityPassportSummary(view),content=city?`${stats.firstYear||''}<<${stats.lastYear||''}<<${city.places}PLACES<<${stats.visited}/${stats.total}REG<<${city.activities}ACT`:`${stats.firstYear||''}<<${stats.lastYear||''}<<${stats.km}KM<<${stats.visited}/${stats.total}REG<<${stats.places}PLACES`;
  return [`P<CHN<${slug}<TRAVEL<PASSPORT`,content].map(l=>(l.slice(0,44)+'<'.repeat(44)).slice(0,44));
}
export function passportSvg(data,engine,view){
  const svg=passportMarkup(data,engine,view);
  if(!view.scope.cityId||view.evidence?.retainedTracks===undefined)return svg;
  const fmt=n=>n.toLocaleString('en-US'),caption=fmt(view.tracks.length)+' 段定位轨迹  ·  '+fmt(view.photoPoints.length)+' 张定位照片  ·  '+fmt(view.observationDays.length)+' 个记录日';
  return svg.replace(/<\/g><\/svg>$/,`<text x="64" y="902" font-size="13.5" font-weight="600" letter-spacing="0.6" fill="#8A6B43">◉  ${esc(caption)}</text></g></svg>`);
}
function passportMarkup(data,engine,view){
  const {scope,stats}=view,fmt=n=>n.toLocaleString('en-US');
  const map=mapMarkup(data,engine,view).replace('<svg xmlns=', '<svg x="60" y="110" width="1000" height="640" xmlns=');
  const units=view.units.filter(u=>u.active).map(u=>u.name),lines=[];let line='';
  for(const name of units){if((line+name).length>44){lines.push(line);line='';}line+=(line?' · ':'')+name;}if(line)lines.push(line);
  const simple=scope.id==='world'||scope.placeCoverage||scope.unitId||scope.cityId;
  const city=cityPassportSummary(view);
  const hero=city?fmt(city.places):simple?fmt(Math.round(stats.km)):stats.visited,heroSuffix=city?'地点':simple?'公里':`/ ${stats.total}`;
  const heroLabel=city?'已核到访地点':simple?'累计旅行里程':scope.unitLabel;
  const supporting=city?city.supporting:[{value:simple?stats.visited:stats.km,label:simple?scope.unitLabel:'公里旅程'},{value:stats.places,label:'地点'},{value:stats.travelHours,label:'小时移动'}];
  const colXs=supporting.length===2?[64,568]:[64,432,764];
  const dividers=supporting.length===2?'<path d="M536 1230V1312" stroke="#DDD3C0"/>':'<path d="M402 1230V1312M734 1230V1312" stroke="#DDD3C0"/>';
  const supportingMarkup=supporting.map((m,i)=>{
    const val=typeof m.value==='number'?fmt(m.label.includes('公里')?Math.round(m.value):m.value):m.value;
    return `<text x="${colXs[i]}" y="1286" font-family="'DM Serif Display','Manrope',Georgia,serif" font-size="42" font-weight="400" fill="#101B26">${esc(val)}<tspan font-family="'Manrope','PingFang SC',sans-serif" font-size="16" font-weight="600" fill="#5B5347">  ${esc(m.label)}</tspan></text>`;
  }).join('');
  const isPlaceCount=Boolean(scope.districtId||scope.unitId||scope.placeCoverage);
  const pct=Math.max(0,Math.min(100,Number(stats.percent)||0));
  const rightValue=isPlaceCount?fmt(stats.places):`${pct}%`;
  const rightLabel=isPlaceCount?'旅行地点':'足迹覆盖';
  const progressBar=isPlaceCount?'':`<rect x="832" y="1172" width="164" height="5" rx="2.5" fill="#DFD6C4"/><rect x="832" y="1172" width="${Math.max(6,Math.round(164*pct/100))}" height="5" rx="2.5" fill="#2D7567"/>`;
  const yearText=stats.firstYear&&stats.lastYear?(stats.firstYear===stats.lastYear?String(stats.firstYear):`${stats.firstYear} — ${stats.lastYear}`):(stats.firstYear||stats.lastYear||'');
  const englishUpper=esc((scope.english||scope.id).toUpperCase());
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="1494" viewBox="0 0 1120 1494"><defs><linearGradient id="shellBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#162436"/><stop offset="100%" stop-color="#0E1724"/></linearGradient><linearGradient id="paperBg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#F8F4EA"/><stop offset="100%" stop-color="#F5EFE2"/></linearGradient><pattern id="security" width="220" height="30" patternUnits="userSpaceOnUse"><path d="M-110 15Q-55 -2 0 15T110 15T220 15T330 15" fill="none" stroke="#B5A891" stroke-width=".75" stroke-opacity=".14"/></pattern></defs><rect width="1120" height="1494" rx="42" fill="url(#shellBg)"/><rect x="30" y="12" width="1060" height="44" rx="24" fill="#F6F1E5" fill-opacity=".22"/><rect x="24" y="18" width="1072" height="44" rx="26" fill="#F6F1E5" fill-opacity=".52"/><rect x="18" y="24" width="1084" height="1446" rx="28" fill="url(#paperBg)" stroke="#B5A07A" stroke-opacity=".42"/><rect x="18" y="24" width="1084" height="1446" rx="28" fill="url(#security)"/><g fill="#101B26" font-family="'Manrope','PingFang SC','Helvetica Neue',Arial,sans-serif"><text x="64" y="68" font-size="13.5" font-weight="700" fill="#8A6B43" letter-spacing="2.8">◉  ${englishUpper} JOURNEYS</text><text x="1056" y="68" font-size="13.5" font-weight="700" fill="#8A6B43" text-anchor="end" letter-spacing="2">${esc(yearText)}</text><path d="M64 86H1056" stroke="#DDD3C0" stroke-opacity=".85"/><rect x="52" y="102" width="1016" height="656" rx="18" fill="#EFE9DB" fill-opacity=".56" stroke="#DBD0BC"/>${map}${lines.slice(0,3).map((l,i)=>`<text x="64" y="${794+i*27}" font-size="15.5" font-weight="600" fill="#2A3842">${esc(l)}</text>`).join('')}<path d="M64 924H1056" stroke="#CBBFA9" stroke-width="1.5" stroke-dasharray="6 5"/><text x="64" y="982" font-size="42" font-weight="700" fill="#101B26" letter-spacing="2.5">${esc(scope.name)}旅行护照</text><text x="64" y="1012" font-size="14" font-weight="700" fill="#8A6B43" letter-spacing="4">MY ${englishUpper} TRAVEL PASSPORT</text><g transform="translate(990 950)" stroke="#8A6B43" stroke-width="2.4" fill="none" opacity=".86"><rect x="2" y="8" width="62" height="38" rx="3"/><circle cx="33" cy="27" r="12"/><path d="M2 27H21M45 27H64"/></g><text x="64" y="1062" font-size="17.5" font-weight="600" fill="#5B5347" letter-spacing=".8">${esc(heroLabel)}</text><text x="64" y="1170" font-family="'DM Serif Display','Manrope',Georgia,serif" font-size="112" font-weight="400" letter-spacing="-2" fill="#101B26">${hero}<tspan font-family="'Manrope','PingFang SC',sans-serif" font-size="28" font-weight="600" letter-spacing="1" fill="#5B5347">  ${esc(heroSuffix)}</tspan></text><path d="M802 1054V1184" stroke="#DDD3C0"/><text x="832" y="1122" font-family="'DM Serif Display','Manrope',Georgia,serif" font-size="60" font-weight="400" fill="#C2512F">${esc(rightValue)}</text><text x="832" y="1156" font-size="18" font-weight="600" fill="#3A352D" letter-spacing="1.6">${rightLabel}</text>${progressBar}<path d="M64 1214H1056" stroke="#DDD3C0"/>${dividers}${supportingMarkup}<path d="M64 1330H1056" stroke="#DDD3C0"/>${passportLines(view).map((l,i)=>`<text x="64" y="${1374+i*36}" font-family="'SF Mono',Menlo,Consolas,monospace" fill="#6E675B" font-size="25.5" letter-spacing=".5">${esc(l)}</text>`).join('')}</g></svg>`;
}
