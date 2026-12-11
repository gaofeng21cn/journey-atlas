import {frameProject} from './map-frames.mjs';
import {circularBounds,unwrapLongitude} from './geographic-fit.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const fmt=value=>Number(value).toLocaleString('en-US');
const known=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const bodyFont='PingFang SC, Hiragino Sans GB, sans-serif';
const sansFont='Review Sans, PingFang SC, Arial, sans-serif';
const serifFont='Review Serif, Georgia, serif';
const monoFont='SF Mono, Menlo, Review Sans, monospace';
const units=value=>[...String(value)].reduce((n,c)=>n+(/[\u0000-\u00ff]/u.test(c)?/[ ,.]/.test(c)?.3:.6:1),0);
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
const fmtShort=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))?`${d.slice(5,7)}.${d.slice(8,10)}`:String(d||'').slice(5)||String(d||'');

function wrap(value,width=20){
  const rows=[];let row='',used=0;
  for(const ch of String(value)){
    const w=units(ch);
    if(ch==='\n'||used+w>width){rows.push(row);row='';used=0;if(ch==='\n')continue;}
    row+=ch;used+=w;
  }
  if(row)rows.push(row);
  return rows;
}

// Editorial Atlas checkerboard palette:
// Even page indices (0,2,4,6,8 -> cards #1,#3,#5★,#7,#9) are Dark;
// Odd page indices (1,3,5,7 -> cards #2,#4,#6,#8) are Light/Ivory.
export function editorialPalette(style,pageIndex=0){
  const dark=pageIndex%2===0;
  const themes={
    atlas:{
      dark:{bg:'#0E1724',bg2:'#18273B',bg3:'#091019',ink:'#F4EFE6',muted:'#8FA3B5',accent:'#E88556',gold:'#D4AF7A',frame:'rgba(212,175,122,0.22)',panel:'rgba(255,255,255,0.04)',panelStroke:'rgba(212,175,122,0.18)',land:'#182636',landStroke:'#2A3F57',dark:true},
      light:{bg:'#F5F0E4',bg2:'#FAF7F0',bg3:'#ECE6D8',ink:'#142420',muted:'#5B6E68',accent:'#C8532F',gold:'#9A7643',frame:'rgba(20,36,32,0.13)',panel:'#FAF7F0',panelStroke:'rgba(20,36,32,0.12)',land:'#E3DCCD',landStroke:'#BDB39E',dark:false},
    },
    night:{
      dark:{bg:'#0E1724',bg2:'#18273B',bg3:'#091019',ink:'#F4EFE6',muted:'#8FA3B5',accent:'#E88556',gold:'#D4AF7A',frame:'rgba(212,175,122,0.22)',panel:'rgba(255,255,255,0.04)',panelStroke:'rgba(212,175,122,0.18)',land:'#182636',landStroke:'#2A3F57',dark:true},
      light:{bg:'#F3EFE4',bg2:'#FAF7F0',bg3:'#EAE4D5',ink:'#132334',muted:'#4F6472',accent:'#C45430',gold:'#9E7843',frame:'rgba(19,35,52,0.13)',panel:'#FAF7F0',panelStroke:'rgba(19,35,52,0.12)',land:'#E2DCD0',landStroke:'#BEB6A5',dark:false},
    },
    paper:{
      dark:{bg:'#15322B',bg2:'#1D433A',bg3:'#0E241E',ink:'#F5F1E8',muted:'#A9C0B5',accent:'#E68A5C',gold:'#D4B483',frame:'rgba(212,180,131,0.22)',panel:'rgba(255,255,255,0.05)',panelStroke:'rgba(212,180,131,0.18)',land:'#1C3E36',landStroke:'#315B50',dark:true},
      light:{bg:'#F5F1E7',bg2:'#FAF7F0',bg3:'#ECE6D8',ink:'#16372E',muted:'#567265',accent:'#C35A36',gold:'#9A7643',frame:'rgba(22,55,46,0.13)',panel:'#FAF7F0',panelStroke:'rgba(22,55,46,0.12)',land:'#E3DDD0',landStroke:'#BEB7A6',dark:false},
    },
    blueprint:{
      dark:{bg:'#122A44',bg2:'#1B3C5E',bg3:'#0C1E32',ink:'#EEF3F6',muted:'#A6BECE',accent:'#E88A5D',gold:'#D3B282',frame:'rgba(186,210,226,0.22)',panel:'rgba(255,255,255,0.05)',panelStroke:'rgba(186,210,226,0.18)',land:'#1A3856',landStroke:'#2F5478',dark:true},
      light:{bg:'#EBF0F4',bg2:'#F4F7F9',bg3:'#DFE7ED',ink:'#163757',muted:'#506B82',accent:'#BA5435',gold:'#8E6E41',frame:'rgba(22,55,87,0.14)',panel:'#F6F8FA',panelStroke:'rgba(22,55,87,0.12)',land:'#D8E2EA',landStroke:'#B1C2D0',dark:false},
    },
  };
  const pair=themes[style]||themes.atlas;
  const base=dark?pair.dark:pair.light;
  return {...base,number:serifFont,body:bodyFont,sans:sansFont,mono:monoFont,blueprint:style==='blueprint'};
}

export function fontCss(fonts={}){
  return [
    fonts.sans?`@font-face{font-family:'Review Sans';src:url(data:font/ttf;base64,${fonts.sans}) format('truetype');font-weight:200 800;font-style:normal}`:'',
    fonts.serif?`@font-face{font-family:'Review Serif';src:url(data:font/ttf;base64,${fonts.serif}) format('truetype');font-weight:400;font-style:normal}`:'',
  ].join('');
}

function drawing(p){
  const t=(x,y,value,{size=44,color=p.ink,font=p.body,weight=500,anchor='start',width,opacity=1,spacing=0,extra=''}={})=>{
    if(width)size=Math.min(size,width/Math.max(1,units(value)));
    return `<text x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" fill="${color}" font-family="${font}" font-size="${size.toFixed(2)}" font-weight="${weight}" text-anchor="${anchor}" opacity="${opacity}" letter-spacing="${spacing}" ${extra}>${esc(value)}</text>`;
  };
  const line=(d,color=p.ink,width=2,extra='')=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const circle=(x,y,r,color=p.ink,extra='')=>`<circle cx="${Number(x).toFixed(1)}" cy="${Number(y).toFixed(1)}" r="${r}" fill="${color}" ${extra}/>`;
  const rect=(x,y,w,h,color=p.ink,extra='')=>`<rect x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" width="${Number(w).toFixed(1)}" height="${Number(h).toFixed(1)}" fill="${color}" ${extra}/>`;
  const rows=(x,y,values,options={},gap=80)=>values.map((value,i)=>t(x,y+i*gap,value,options)).join('');
  const pill=(x,y,label)=>{
    const w=Math.max(150,units(label)*21+44);
    const fill=p.dark?'rgba(232,133,86,0.14)':'rgba(200,83,47,0.09)';
    const stroke=p.dark?'rgba(232,133,86,0.45)':'rgba(200,83,47,0.35)';
    return rect(x,y,w,40,fill,`rx="20" stroke="${stroke}" stroke-width="1.2"`)+t(x+w/2,y+27,label,{size:19,color:p.accent,weight:600,anchor:'middle',spacing:1.2});
  };
  return {t,line,circle,rect,rows,pill};
}

function greatCirclePath(project,a,b,steps=28){
  const toRad=d=>d*Math.PI/180,toDeg=r=>r*180/Math.PI;
  const lat1=toRad(a[0]),lon1=toRad(a[1]),lat2=toRad(b[0]),lon2=toRad(b[1]);
  const sinD=Math.sqrt(Math.sin((lat2-lat1)/2)**2+Math.cos(lat1)*Math.cos(lat2)*Math.sin((lon2-lon1)/2)**2);
  const d=2*Math.asin(Math.min(1,sinD));
  if(d<0.002){const p1=project(a),p2=project(b);return `M${p1[0].toFixed(1)},${p1[1].toFixed(1)}L${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;}
  const pts=[];
  for(let i=0;i<=steps;i++){
    const f=i/steps,A=Math.sin((1-f)*d)/Math.sin(d),B=Math.sin(f*d)/Math.sin(d);
    const x=A*Math.cos(lat1)*Math.cos(lon1)+B*Math.cos(lat2)*Math.cos(lon2);
    const y=A*Math.cos(lat1)*Math.sin(lon1)+B*Math.cos(lat2)*Math.sin(lon2);
    const z=A*Math.sin(lat1)+B*Math.sin(lat2);
    pts.push(project([toDeg(Math.atan2(z,Math.sqrt(x*x+y*y))),toDeg(Math.atan2(y,x))]));
  }
  return pts.map(([px,py],i)=>`${i?'L':'M'}${px.toFixed(1)},${py.toFixed(1)}`).join('');
}

export function renderProjectedMap({flights=[],markers=[],world,p,x=72,y=440,w=1056,h=540,id='map',boundsOverride=null,darkPlate=null,routeChain=null}){
  const isDark=darkPlate!==null?darkPlate:p.dark;
  const positions=[
    ...flights.flatMap(r=>(r.points||[]).filter(validPoint)),
    ...markers.filter(m=>validPoint([m.lat,m.lon])).map(m=>[m.lat,m.lon]),
  ];
  if(!positions.length&&!boundsOverride)return '';
  let bounds=boundsOverride;
  if(!bounds){
    const b=circularBounds(positions.map(([lat,lon])=>[lon,lat]));
    const lonSpan=Math.max(4,b[2]-b[0]),latSpan=Math.max(3,b[3]-b[1]);
    const padLon=Math.max(1.2,lonSpan*0.14),padLat=Math.max(0.8,latSpan*0.24);
    bounds=[b[0]-padLon,Math.max(-72,b[1]-padLat),b[2]+padLon,Math.min(74,b[3]+padLat)];
  }
  const center=(bounds[0]+bounds[2])/2;
  const rawProject=frameProject({bounds,extent:[x,y,w,h]});
  const project=([lat,lon])=>rawProject([lat,unwrapLongitude(lon,center)]);

  const plateBg=isDark?'#0D1623':'#ECE6D8';
  const landFill=isDark?'#182636':'#E1DACB';
  const landStroke=isDark?'#2A3F57':'#BDB39E';
  const gratStroke=isDark?'rgba(212,175,122,0.12)':'rgba(20,36,32,0.08)';
  const borderStroke=isDark?'rgba(212,175,122,0.24)':'rgba(20,36,32,0.15)';

  // Graticule
  const lonStep=bounds[2]-bounds[0]>40?20:bounds[2]-bounds[0]>12?5:1;
  const latStep=bounds[3]-bounds[1]>25?15:bounds[3]-bounds[1]>8?5:0.5;
  let grat='';
  for(let lon=Math.ceil(bounds[0]/lonStep)*lonStep;lon<=bounds[2];lon+=lonStep){
    const a=rawProject([bounds[1],lon]),b=rawProject([bounds[3],lon]);
    grat+=`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${gratStroke}" stroke-width="0.9" stroke-dasharray="3 5"/>`;
  }
  for(let lat=Math.ceil(bounds[1]/latStep)*latStep;lat<=bounds[3];lat+=latStep){
    const a=rawProject([lat,bounds[0]]),b=rawProject([lat,bounds[2]]);
    grat+=`<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${gratStroke}" stroke-width="0.9" stroke-dasharray="3 5"/>`;
  }

  let land='';
  for(const feature of world?.features||[]){
    const polys=feature.geometry.type==='Polygon'?[feature.geometry.coordinates]:feature.geometry.type==='MultiPolygon'?feature.geometry.coordinates:[];
    for(const polygon of polys)for(const shift of [-360,0,360]){
      let inBox=false;
      for(const ring of polygon){
        for(const [lon,lat] of ring){
          const ul=unwrapLongitude(lon,center)+shift;
          if(ul>=bounds[0]-15&&ul<=bounds[2]+15&&lat>=bounds[1]-15&&lat<=bounds[3]+15){inBox=true;break;}
        }
        if(inBox)break;
      }
      if(!inBox)continue;
      const path=polygon.map(ring=>{
        let prev=center;
        return ring.map(([lon,lat],i)=>{
          const norm=unwrapLongitude(lon,prev);prev=norm;
          const [px,py]=rawProject([lat,norm+shift]);
          return `${i?'L':'M'}${px.toFixed(1)},${py.toFixed(1)}`;
        }).join('')+'Z';
      }).join('');
      land+=`<path d="${path}" fill="${landFill}" stroke="${landStroke}" stroke-width="1.1" fill-rule="evenodd"/>`;
    }
  }

  // Flight arcs (deduplicated for crispness)
  const seenArc=new Set();
  let arcsGlow='',arcsMain='';
  for(const fl of flights){
    for(let i=1;i<(fl.points||[]).length;i++){
      const a=fl.points[i-1],b=fl.points[i];
      if(!validPoint(a)||!validPoint(b))continue;
      const key=[a.map(v=>v.toFixed(1)).join(','),b.map(v=>v.toFixed(1)).join(',')].sort().join('|');
      if(seenArc.has(key))continue;
      seenArc.add(key);
      const d=greatCirclePath(project,a,b,32);
      const longHaul=Math.abs(a[1]-b[1])>20||Math.abs(a[0]-b[0])>18;
      const col=fl.planned?(isDark?'#D4AF7A':'#9A7643'):longHaul?(isDark?'#E88556':'#C8532F'):(isDark?'#D4AF7A':'#2B5248');
      arcsGlow+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="${longHaul?6.5:4.5}" opacity="${isDark?0.17:0.1}" stroke-linecap="round"/>`;
      arcsMain+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="${longHaul?2.5:1.8}" opacity="${longHaul?0.92:0.7}" ${fl.planned?'stroke-dasharray="7 6"':''} stroke-linecap="round"/>`;
    }
  }

  // Optional ordered ground/regional chain (e.g. slowTrip stops)
  let chainSvg='';
  if(Array.isArray(routeChain)&&routeChain.length>=2){
    const pts=routeChain.filter(m=>validPoint([m.lat,m.lon])).map(m=>project([m.lat,m.lon]));
    for(let i=0;i<pts.length-1;i++){
      const [x1,y1]=pts[i],[x2,y2]=pts[i+1];
      const mx=(x1+x2)/2,my=(y1+y2)/2-14;
      chainSvg+=`<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${isDark?'#E88556':'#C8532F'}" stroke-width="3.2" ${i===0?'stroke-dasharray="6 5"':''} opacity="0.9"/>`;
    }
  }

  // Markers & non-overlapping labels (prioritize home base, then accent markers)
  let dotsSvg='';
  const placedLabels=[];
  const orderedMarkers=[...markers].sort((a,b)=>(b.home?2:b.accent?1:0)-(a.home?2:a.accent?1:0));
  for(const m of orderedMarkers){
    if(!validPoint([m.lat,m.lon]))continue;
    const [px,py]=project([m.lat,m.lon]);
    const col=m.home?'#F4EFE6':m.accent?(isDark?'#E88556':'#C8532F'):(isDark?'#D4AF7A':'#142420');
    if(m.home||m.accent){
      dotsSvg+=`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${m.home?11:8.5}" fill="${isDark?'#E88556':'#C8532F'}" opacity="0.22"/>`;
    }
    dotsSvg+=`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${m.home?5.2:m.accent?4.6:3.8}" fill="${col}" stroke="${m.home?'#E88556':plateBg}" stroke-width="2"/>`;
    if(m.name){
      const offsets=[[0,-15,'middle'],[14,6,'start'],[-14,6,'end'],[0,24,'middle'],[14,-14,'start'],[-14,-14,'end'],[14,22,'start'],[-14,22,'end']];
      let chosen=null;
      const lw=units(m.name)*20+16,lh=28;
      for(const cand of offsets){
        const lx=px+cand[0]+(cand[2]==='end'?-lw:cand[2]==='middle'?-lw/2:0);
        const ly=py+cand[1]-lh+4;
        if(lx<x+12||lx+lw>x+w-12||ly<y+12||ly+lh>y+h-12)continue;
        if(!placedLabels.some(b=>!(lx+lw<b.x||lx>b.x+b.w||ly+lh<b.y||ly>b.y+b.h))){
          chosen=cand;placedLabels.push({x:lx,y:ly,w:lw,h:lh});break;
        }
      }
      if(!chosen&&m.home)chosen=offsets[0];
      if(chosen){
        const tx=px+chosen[0],ty=py+chosen[1];
        dotsSvg+=`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${chosen[2]}" font-family="${bodyFont}" font-size="18" font-weight="600" fill="${isDark?'#F4EFE6':'#142420'}" paint-order="stroke" stroke="${plateBg}" stroke-width="4.5" stroke-linejoin="round">${esc(m.name)}</text>`;
      }
    }
  }

  return `<defs><clipPath id="${id}-clip"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/></clipPath></defs>
    <g clip-path="url(#${id}-clip)" aria-hidden="true">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${plateBg}"/>
      ${grat}${land}${arcsGlow}${arcsMain}${chainSvg}${dotsSvg}
    </g>
    <rect x="${x+0.75}" y="${y+0.75}" width="${w-1.5}" height="${h-1.5}" rx="14" fill="none" stroke="${borderStroke}" stroke-width="1.4"/>`;
}

// ============================================================
// EDITORIAL ATLAS STORY CARD RENDERERS (1200 x 1600 SVG)
// ============================================================

function cover(model,p,d){
  const {t,line,circle,pill}=d;
  const title=wrap(model.title.replace('，','\n'),11);
  let body=`<circle cx="600" cy="790" r="420" fill="none" stroke="${p.frame}" stroke-width="1.4"/>`;
  body+=`<circle cx="600" cy="790" r="330" fill="none" stroke="${p.frame}" stroke-width="1" stroke-dasharray="4 9"/>`;
  body+=`<ellipse cx="600" cy="790" rx="420" ry="165" fill="none" stroke="${p.accent}" stroke-opacity="0.28" stroke-width="1.6" transform="rotate(-18 600 790)"/>`;
  body+=circle(995,660,5.5,p.accent)+circle(205,920,4.5,p.gold);
  body+=pill(430,220,`${model.year} 年度移动与创造志`);
  body+=d.rows(600,365,title,{size:78,width:1020,weight:700,anchor:'middle',spacing:4},104);
  body+=t(600,900,String(model.year),{size:310,font:p.number,weight:400,anchor:'middle',width:1040,color:p.ink});
  body+=line('M460 985 H740',p.frame,1.4);
  const stats=[];
  if(known(model.travelMetrics?.flightCount))stats.push(`${fmt(model.travelMetrics.flightCount)} 段飞行`);
  if(known(model.travelMetrics?.totalKm))stats.push(`${fmt(Math.round(model.travelMetrics.totalKm))} 公里`);
  if(known(model.github?.commitContributions))stats.push(`${fmt(model.github.commitContributions)} 次提交`);
  body+=t(600,1070,stats.join('   ·   ')||model.sections.map(s=>s.name).join('   /   '),{size:28,color:p.muted,anchor:'middle',width:1020,spacing:1.5});
  body+=t(600,1150,'这一年，留下了自己的坐标与轨迹。',{size:26,color:p.gold,anchor:'middle',width:960,opacity:0.9});
  return body;
}

function ledger(model,page,p,d){
  const {t,line,rect,pill}=d,tm=model.travelMetrics||{},monthly=model.highlights?.monthly;
  let body=pill(84,180,'年度移动尺度');
  const totalKm=Math.round(tm.totalKm||tm.flightKm||0);
  body+=`<text x="84" y="370" fill="${p.ink}" font-family="${p.number}" font-size="154">${esc(fmt(totalKm))}<tspan dx="18" font-family="${p.body}" font-size="38" font-weight="700" fill="${p.muted}">公里</tspan></text>`;
  const turns=((tm.totalKm||tm.flightKm||0)/40075).toFixed(2);
  body+=t(84,442,`相当于绕地球赤道 ${turns} 圈 · 其中飞行 ${fmt(Math.round(tm.flightKm||0))} 公里`,{size:30,color:p.muted,width:1032});

  // 3-column KPI strip
  body+=line('M84 510 H1116',p.frame,1.4);
  const cols=[
    {val:fmt(tm.flightCount||0),label:'段飞行航程',accent:false},
    {val:fmt(tm.flightHours||0),label:'小时在空中',accent:false},
    {val:fmt(tm.newCities||tm.cities||0),label:tm.newCities?'座首次点亮城市':'座到访城市',accent:true},
  ];
  cols.forEach((c,i)=>{
    const cx=84+i*352;
    if(i>0)body+=line(`M${cx-24} 546 V712`,p.frame,1.2);
    body+=t(cx,645,c.val,{size:94,font:p.number,color:c.accent?p.accent:p.ink,width:310});
    body+=t(cx,702,c.label,{size:27,color:p.muted,weight:600,width:310});
  });
  body+=line('M84 756 H1116',p.frame,1.4);

  // 12-month flight rhythm bar chart
  if(monthly?.months){
    const max=Math.max(1,monthly.peakCount||1);
    const peakText=monthly.peakMonths?.length?`${monthly.peakMonths.map(m=>`${m}月`).join('与')}迎来高峰（${monthly.peakCount}段）`:'按航段出发月份分布';
    body+=t(84,845,'逐月飞行节奏',{size:34,weight:700});
    body+=t(1116,845,peakText,{size:23,color:p.muted,anchor:'end',width:580});
    const baseY=1310,maxH=330;
    body+=line(`M84 ${baseY} H1116`,p.frame,1.4);
    monthly.months.forEach((m,i)=>{
      const bx=98+i*85,h=m.total?Math.max(24,(m.total/max)*maxH):8,by=baseY-h;
      const isPeak=m.total>0&&m.total===monthly.peakCount;
      const fill=isPeak?p.accent:m.total>0?p.ink:p.frame;
      body+=rect(bx,by,52,h,fill,'rx="8"');
      if(m.total>0)body+=t(bx+26,by-14,String(m.total),{size:24,font:p.sans,weight:700,color:isPeak?p.accent:p.ink,anchor:'middle'});
      body+=t(bx+26,baseY+42,`${i+1}月`,{size:22,color:p.muted,weight:600,anchor:'middle'});
    });
  }
  return body;
}

function burst(model,page,p,d){
  const {t,line,circle,pill}=d,b=model.highlights?.burst;
  if(!b)return mobility(model,page,p,d);
  const monthLabel=`${b.dominantMonth||Number(b.from.slice(5,7))} 月`;
  let body=pill(84,180,`全年最密集的 ${b.days} 天`);
  const headline=b.longitudeSpan>=40?`${monthLabel}高密出行：横跨 ${b.longitudeSpan}° 经度`:`${monthLabel}高密出行：${b.departures} 次出发`;
  body+=t(84,312,headline,{size:62,weight:700,width:1032});
  const stopNames=b.stops.map(s=>s.name).join(' · ');
  body+=d.rows(84,395,wrap(`${fmtShort(b.from)} — ${fmtShort(b.to)}，从${model.base?.name||'基地'}出发 ${b.departures} 次，串起 ${stopNames}。`,28),{size:28,color:p.muted,width:1032},44);

  // Longitude arc diagram
  const baseLon=Number.isFinite(model.base?.lon)?model.base.lon:113.4;
  const allLons=[baseLon,...b.stops.map(s=>s.lon)].filter(Number.isFinite);
  const minL=Math.floor((Math.min(...allLons)-12)/15)*15;
  const maxL=Math.ceil((Math.max(...allLons)+12)/15)*15;
  const spanL=Math.max(30,maxL-minL);
  const xOf=lon=>120+((lon-minL)/spanL)*960;
  const axisY=940;
  for(let deg=minL;deg<=maxL;deg+=Math.max(15,Math.round(spanL/5/15)*15)){
    const tx=xOf(deg);
    body+=`<line x1="${tx.toFixed(1)}" y1="560" x2="${tx.toFixed(1)}" y2="${axisY+14}" stroke="${p.frame}" stroke-dasharray="3 6"/>`;
    body+=t(tx,axisY+44,`${Math.abs(deg)}°${deg>=0?'E':'W'}`,{size:18,font:p.mono,color:p.muted,anchor:'middle'});
  }
  body+=line(`M84 ${axisY} H1116`,p.gold,1.6,'opacity="0.5"');

  const xBase=xOf(baseLon);
  const sortedStops=[...b.stops].filter(s=>Number.isFinite(s.lon)).sort((a,c)=>Math.abs(c.lon-baseLon)-Math.abs(a.lon-baseLon));
  sortedStops.forEach((s,i)=>{
    const xs=xOf(s.lon),peakY=570+i*105,mx=(xBase+xs)/2;
    const col=i===0?p.ink:i===1?p.accent:p.gold;
    if(i===0)body+=`<path d="M${xBase.toFixed(1)},${axisY} Q${mx.toFixed(1)},${peakY} ${xs.toFixed(1)},${axisY}" fill="none" stroke="${p.accent}" stroke-width="10" opacity="0.18"/>`;
    body+=`<path d="M${xBase.toFixed(1)},${axisY} Q${mx.toFixed(1)},${peakY} ${xs.toFixed(1)},${axisY}" fill="none" stroke="${col}" stroke-width="3.6"/>`;
    const labelY=peakY+(axisY-peakY)*0.48-16;
    body+=t(mx,labelY,`${s.name} · ${fmt(s.km)} km`,{size:20,color:col,weight:600,anchor:'middle',width:340,extra:`paint-order="stroke" stroke="${p.bg}" stroke-width="5" stroke-linejoin="round"`});
    body+=circle(xs,axisY,11,col,'opacity="0.22"')+circle(xs,axisY,5.5,col,`stroke="${p.bg}" stroke-width="2"`);
    body+=t(xs,axisY+86,s.name,{size:24,weight:700,anchor:'middle',width:180});
    body+=t(xs,axisY+116,`${Math.abs(s.lon).toFixed(1)}°${s.lon>=0?'E':'W'}`,{size:17,font:p.mono,color:p.muted,anchor:'middle'});
  });
  body+=circle(xBase,axisY,12,p.ink,'opacity="0.22"')+circle(xBase,axisY,6,p.ink,`stroke="${p.bg}" stroke-width="2"`);
  body+=t(xBase,axisY+86,model.base?.name||'基地',{size:24,weight:700,anchor:'middle'});
  body+=t(xBase,axisY+116,`${b.departures} 次往返`,{size:17,color:p.muted,anchor:'middle'});

  // Bottom 3 stats
  body+=line('M84 1140 H1116',p.frame,1.4);
  const stats=[
    {val:fmt(b.km),unit:'',sub:`公里 · 占全年 ${b.shareOfYearKm}%`,col:p.ink},
    {val:String(b.flightCount),unit:' 段',sub:`${b.departures} 次往返出发`,col:p.accent},
    {val:String(b.hours),unit:' h',sub:`跨越约 ${b.timezoneSpan} 个时区`,col:p.gold},
  ];
  stats.forEach((s,i)=>{
    const sx=84+i*352;
    if(i>0)body+=line(`M${sx-24} 1180 V1350`,p.frame,1.2);
    body+=t(sx,1295,s.val+s.unit,{size:82,font:p.number,color:s.col,width:320});
    body+=t(sx,1352,s.sub,{size:25,color:p.muted,width:320});
  });
  return body;
}

function slowTrip(model,page,p,d,assets,id){
  const {t,rect,pill}=d,st=model.highlights?.slowTrip;
  if(!st)return visits(model,page,p,d);
  let body=pill(84,180,'年度最深度慢旅行');
  body+=t(84,310,st.name,{size:62,weight:700,width:1032});
  const desc=st.newCitiesCount>0
    ?`${fmtShort(st.from)} — ${fmtShort(st.to)}，${st.days} 天一口气新点亮 ${st.newCitiesCount} 座城市（占全年新城市 ${st.shareOfNewCities}%）。`
    :`${fmtShort(st.from)} — ${fmtShort(st.to)}，${st.days} 天深度串联 ${st.stops.length} 座城市。`;
  body+=d.rows(84,380,wrap(desc,28),{size:28,color:p.muted,width:1032},42);

  const markers=st.stops.map(s=>({name:s.name,lat:s.lat,lon:s.lon,accent:s.isNew}));
  body+=renderProjectedMap({markers,routeChain:st.stops,world:assets.world,p,x:84,y:490,w:1032,h:550,id:id+'-slow',darkPlate:false});

  // Route chain box
  body+=rect(84,1090,1032,270,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.4"`);
  body+=t(120,1145,`${st.days}-DAY JOURNEY LINE · ${st.country}`,{size:18,font:p.mono,color:p.muted,spacing:2});
  const chainText=st.stops.map(s=>s.name).join(' → ');
  body+=d.rows(120,1212,wrap(chainText,28),{size:31,weight:700,width:960},46);
  const foot=st.countryTripsInYear>1?`全年共 ${st.countryTripsInYear} 次前往${st.country}`:`${st.stops.length} 座城市 · 慢节奏串联`;
  body+=t(120,1325,foot,{size:24,color:p.muted,width:960});
  return body;
}

function heroAtlas(model,page,p,d,assets,id){
  const {t,line}=d,tm=model.travelMetrics||{};
  let body=t(600,195,`${model.year} 全球航线主图`,{size:22,font:p.mono,color:p.gold,anchor:'middle',spacing:3});
  body+=t(600,278,`从${model.base?.name||'基地'}出发，连结世界`,{size:58,weight:700,anchor:'middle',width:1040});

  const markers=[];
  if(validPoint([model.base?.lat,model.base?.lon]))markers.push({name:model.base.name,lat:model.base.lat,lon:model.base.lon,home:true});
  if(validPoint([model.farthest?.lat,model.farthest?.lon]))markers.push({name:model.farthest.name,lat:model.farthest.lat,lon:model.farthest.lon,accent:true});
  for(const c of (model.newCities||[]).slice(0,5)){
    if(validPoint([c.lat,c.lon])&&!markers.some(m=>m.name===c.name))markers.push({name:c.name,lat:c.lat,lon:c.lon,accent:true});
  }
  body+=renderProjectedMap({flights:model.flights||[],markers,world:assets.world,p,x:76,y:345,w:1048,h:760,id:id+'-hero',darkPlate:true});

  body+=line('M84 1175 H1116',p.frame,1.4);
  const cols=[
    {val:fmt(tm.countries||0),label:'足迹国家与地区',col:p.gold},
    {val:fmt(tm.flightCount||0),label:'全年飞行航段',col:p.ink},
    {val:fmt(tm.cities||0),label:'地面到访城市',col:p.accent},
  ];
  cols.forEach((c,i)=>{
    const cx=256+i*344;
    if(i>0)body+=line(`M${cx-172} 1210 V1355`,p.frame,1.2);
    body+=t(cx,1295,c.val,{size:78,font:p.number,color:c.col,anchor:'middle'});
    body+=t(cx,1350,c.label,{size:25,color:p.muted,anchor:'middle'});
  });
  return body;
}

function longHaul(model,page,p,d,assets,id){
  const {t,rect,pill}=d,lh=model.highlights?.longHaul;
  if(!lh)return farthest(model,page,p,d,assets,id);
  let body=pill(84,180,`年度最远 · ${fmt(lh.farthest?.km||0)} KM`);
  body+=t(84,308,lh.title,{size:60,weight:700,width:1032});

  const markers=lh.trips.map(tr=>({name:tr.city,lat:tr.lat,lon:tr.lon,accent:tr.city===lh.farthest?.name||tr.isNewCountry}));
  body+=renderProjectedMap({markers,world:assets.world,p,x:84,y:365,w:1032,h:455,id:id+'-lh',darkPlate:false});

  lh.trips.slice(0,3).forEach((tr,i)=>{
    const y=865+i*172;
    const isFar=tr.city===lh.farthest?.name||tr.isNewCountry;
    body+=rect(84,y,1032,148,p.panel,`rx="14" stroke="${isFar?p.accent:p.panelStroke}" stroke-width="${isFar?1.8:1.3}"`);
    const meta=`${fmtShort(tr.from)} — ${fmtShort(tr.to)} · ${fmt(tr.km)} KM${tr.isNewCountry?` · 新点亮${tr.country}`:''}`;
    body+=t(116,y+52,meta,{size:20,font:p.mono,color:isFar?p.accent:p.muted,weight:600,width:760});
    body+=t(116,y+108,tr.name,{size:32,weight:700,width:740});
    body+=t(1080,y+88,tr.city===lh.farthest?.name?'年度最远':`${tr.days} 天`,{size:24,font:p.sans,weight:700,color:isFar?p.accent:p.muted,anchor:'end'});
  });
  return body;
}

function sameDay(model,page,p,d){
  const {t,line,rect,pill}=d,sd=model.highlights?.sameDay;
  if(!sd?.trips?.length)return duration(model,page,p,d);
  let body=pill(84,180,'年度特种兵时刻');
  const cnNum=['','一','二','三','四','五','六','七','八','九','十'][sd.count]||String(sd.count);
  body+=t(84,310,`${cnNum}次极限当日归`,{size:64,weight:700,width:1032});
  body+=t(84,382,`早班机出发、同一天落回${model.base?.name||'基地'}的跨城往返记录。`,{size:28,color:p.muted,width:1032});

  const shown=sd.trips.slice(0,5);
  const rowH=Math.min(165,Math.floor(760/Math.max(1,shown.length)));
  shown.forEach((tr,i)=>{
    const y=455+i*(rowH+18);
    const hi=tr.isLongest;
    const fill=hi?'rgba(232,133,86,0.14)':p.panel;
    const stroke=hi?'rgba(232,133,86,0.52)':p.panelStroke;
    body+=rect(84,y,1032,rowH,fill,`rx="16" stroke="${stroke}" stroke-width="1.4"`);
    body+=t(120,y+rowH*0.56,tr.date.replace(/-/g,'.'),{size:24,font:p.mono,color:hi?p.accent:p.gold,weight:700});
    body+=t(340,y+rowH*0.48,tr.city,{size:38,weight:700,width:380});
    body+=t(340,y+rowH*0.76,hi?'全年最长单日往返':`${model.base?.name||'基地'} ⇄ ${tr.city}`,{size:21,color:p.muted});
    body+=t(1080,y+rowH*0.58,`${fmt(tr.km)} km`,{size:40,font:p.number,color:hi?p.accent:p.ink,anchor:'end'});
  });

  body+=line('M84 1290 H1116',p.frame,1.4);
  body+=t(84,1375,`${sd.count} 次同日往返累计`,{size:28,color:p.muted});
  body+=t(1116,1382,`${fmt(sd.totalKm)} km`,{size:66,font:p.number,color:p.gold,anchor:'end'});
  return body;
}

function creationAi(model,page,p,d){
  const {t,line,rect,pill}=d,g=model.github||{},a=model.ai||{};
  let body=pill(84,180,'落地之外 · 创造的密度');
  body+=t(84,308,'把想法写进现实',{size:62,weight:700,width:1032});

  // Top GitHub card
  body+=rect(84,375,1032,520,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.4"`);
  body+=t(126,435,'GITHUB CONTRIBUTIONS',{size:19,font:p.mono,color:p.muted,spacing:2.4});
  body+=`<text x="126" y="568" fill="${p.ink}" font-family="${p.number}" font-size="124">${esc(fmt(g.commitContributions||0))}<tspan dx="16" font-family="${p.body}" font-size="34" font-weight="600" fill="${p.muted}">次提交</tspan></text>`;
  body+=line('M126 625 H1074',p.frame,1.2);
  const gCols=[
    {val:`${fmt(g.activeDays||0)} 天`,label:'活跃贡献日',col:p.ink},
    {val:`${fmt(g.longestStreakDays||0)} 天`,label:'最长连续活跃',col:p.accent},
    {val:`${fmt(g.repositoriesWithCommits||0)} 个`,label:'仓库持续更新',col:p.ink},
  ];
  gCols.forEach((c,i)=>{
    const cx=126+i*320;
    body+=t(cx,715,c.val,{size:54,font:p.number,color:c.col,width:290});
    body+=t(cx,760,c.label,{size:22,color:p.muted});
  });
  const streakPct=Math.min(100,Math.max(4,((g.longestStreakDays||0)/365)*100));
  body+=t(126,825,`连续活跃进度 · ${Math.floor((g.longestStreakDays||0)/7)} 周${(g.longestStreakDays||0)%7?`又 ${(g.longestStreakDays||0)%7} 天`:''}`,{size:20,color:p.muted});
  body+=t(1074,825,`${g.longestStreakDays||0} / 365 DAYS`,{size:19,font:p.mono,color:p.muted,anchor:'end'});
  body+=rect(126,846,948,14,p.frame,'rx="7"');
  body+=rect(126,846,948*(streakPct/100),14,p.accent,'rx="7"');

  // Bottom AI collaboration dark card
  body+=rect(84,940,1032,425,'#101B29','rx="18"');
  body+=t(126,1005,'TOKSCALE · AI COLLABORATION',{size:19,font:p.mono,color:'#D4AF7A',spacing:2.4});
  body+=t(1074,1005,`${model.year} SNAPSHOT`,{size:18,font:p.mono,color:'#8FA3B5',anchor:'end'});
  const aiSec=model.sections.find(s=>s.id==='ai');
  const aiVal=aiSec?.metrics?.[0]?.value||(a.totalTokens>=1e8?fmt(Math.round(a.totalTokens/1e8)):fmt(a.totalTokens||0));
  const aiUnit=aiSec?.metrics?.[0]?.unit||(a.totalTokens>=1e8?'亿 Token':'Token');
  body+=`<text x="126" y="1155" fill="#F4EFE6" font-family="${p.number}" font-size="120">${esc(aiVal)}<tspan dx="16" font-family="${p.body}" font-size="34" font-weight="600" fill="#D4AF7A">${esc(aiUnit)}</tspan></text>`;
  body+=d.rows(126,1250,wrap(`与 AI 并肩完成 ${fmt(g.repositoriesWithCommits||0)} 个仓库的迭代与交付——让长上下文成为真正的复利。`,28),{size:26,color:'#8FA3B5',width:948},40);
  return body;
}

function horizons(model,page,p,d){
  const {t,line,rect,pill}=d,hz=model.highlights?.horizons||{newCountries:[],newCities:[]};
  const nc=hz.newCountries||[],cities=hz.newCities||[];
  let body=pill(84,180,`${model.year} 新点亮版图`);
  const headline=nc.length?`${nc.length} 个新国家 · ${cities.length} 座新城市`:`${cities.length} 座首次点亮城市`;
  body+=t(84,308,headline,{size:60,weight:700,width:1032});
  body+=t(84,376,cities.length?`从 ${fmtShort(cities[0].date)} 的${cities[0].name}，到 ${fmtShort(cities.at(-1).date)} 的${cities.at(-1).name}`:'把这一年，留在自己的坐标里。',{size:27,color:p.muted,width:1032});

  let gridY=440;
  if(nc.length){
    const shownCountries=nc.slice(0,2);
    const cw=(1032-(shownCountries.length-1)*24)/shownCountries.length;
    shownCountries.forEach((c,i)=>{
      const cx=84+i*(cw+24);
      body+=rect(cx,435,cw,175,'rgba(232,133,86,0.11)',`rx="16" stroke="rgba(232,133,86,0.45)" stroke-width="1.4"`);
      body+=t(cx+28,480,`NEW COUNTRY · ${fmtShort(c.firstDate)}`,{size:18,font:p.mono,color:p.accent,weight:700});
      body+=t(cx+28,538,c.country,{size:44,weight:700,width:cw-56});
      body+=t(cx+28,582,c.cities.slice(0,4).join(' · '),{size:22,color:p.muted,width:cw-56});
    });
    gridY=650;
  }

  // 4-column city stamp matrix (up to 16 cities)
  const shownCities=cities.slice(0,16);
  const cols=4,cellW=(1032-(cols-1)*16)/cols,cellH=112;
  shownCities.forEach((c,i)=>{
    const col=i%cols,row=Math.floor(i/cols);
    const cx=84+col*(cellW+16),cy=gridY+row*(cellH+16);
    body+=rect(cx,cy,cellW,cellH,p.panel,`rx="12" stroke="${p.panelStroke}" stroke-width="1.2"`);
    body+=t(cx+cellW/2,cy+52,c.name,{size:27,weight:600,anchor:'middle',width:cellW-20});
    body+=t(cx+cellW/2,cy+86,fmtShort(c.date),{size:18,font:p.mono,color:p.muted,anchor:'middle'});
  });

  body+=line('M84 1245 H1116',p.frame,1.4);
  const motto=model.theme==='travel'?'继续出发，把世界连在一起。':model.theme==='creation'?'继续创造，让想法继续生长。':'继续创造，也继续出发。';
  body+=t(600,1335,motto,{size:44,weight:700,anchor:'middle',spacing:3});
  body+=t(600,1390,`${model.year}   ·   SEE YOU ON THE NEXT ROUTE`,{size:19,font:p.mono,color:p.gold,anchor:'middle',spacing:3});
  return body;
}

// Legacy/fallback card renderers (kept cohesive with Editorial Atlas palette)
function github(model,page,p,d){
  const {t,line,rect,pill}=d,g=model.github||{},metrics=page.section.metrics;
  let body=pill(84,180,'GITHUB CONTRIBUTIONS');
  body+=d.rows(84,310,['把想法','写进现实。'],{size:82,weight:700},106);
  body+=rect(84,520,1032,370,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.4"`);
  body+=t(600,745,metrics[1].value,{size:210,font:p.number,anchor:'middle',width:920});
  body+=t(600,835,'次提交贡献',{size:42,color:p.muted,anchor:'middle'});
  body+=line('M84 980 H1116',p.frame,1.4);
  body+=t(84,1165,metrics[0].value,{size:148,font:p.number,width:450});
  body+=t(84,1245,'天活跃',{size:38,color:p.muted});
  if(known(g.repositoriesWithCommits)){
    body+=t(680,1165,fmt(g.repositoriesWithCommits),{size:148,font:p.number,color:p.accent,width:430});
    body+=t(680,1245,'个仓库有提交',{size:38,color:p.muted,width:430});
  }
  return body;
}

function rhythm(model,page,p,d){
  const {t,line,rect,pill}=d,days=model.github.longestStreakDays;
  let body=pill(84,180,'CONSISTENCY');
  body+=d.rows(84,310,['把持续','变成习惯。'],{size:82,weight:700},106);
  body+=t(84,820,fmt(days),{size:320,font:p.number,color:p.accent,width:840});
  body+=t(1116,810,'天',{size:68,anchor:'end',color:p.muted});
  body+=t(84,920,'最长连续活跃',{size:44,weight:600});
  const pct=Math.min(100,Math.max(4,(days/365)*100));
  body+=rect(84,1040,1032,24,p.frame,'rx="12"');
  body+=rect(84,1040,1032*(pct/100),24,p.accent,'rx="12"');
  body+=line('M84 1240 H1116',p.frame,1.4);
  body+=t(84,1325,`${Math.floor(days/7)} 周${days%7?`又 ${days%7} 天`:''}`,{size:40,color:p.muted});
  body+=t(1116,1325,`${days} / 365 DAYS`,{size:26,font:p.mono,color:p.muted,anchor:'end'});
  return body;
}

function ai(model,page,p,d){
  const {t,rect,pill}=d,metric=page.section.metrics[0];
  let body=pill(84,180,'TOKSCALE · AI COLLABORATION');
  body+=t(84,465,metric.value,{size:220,font:p.number,width:1032});
  body+=t(84,565,metric.unit,{size:54,color:p.accent,weight:600});
  body+=rect(84,680,1032,240,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.4"`);
  body+=t(126,775,'与 AI 一起',{size:62,weight:700});
  body+=t(126,855,'让想法在长上下文里持续向前。',{size:36,color:p.muted,width:948});
  return body;
}

function cache(model,page,p,d){
  const {t,circle,pill}=d,percent=model.ai.cacheReadPercent,x=600,y=870,r=300,c=2*Math.PI*r;
  let body=pill(84,180,'CONTEXT REUSE');
  body+=t(84,310,'Token 的另一面',{size:72,weight:700,width:1032});
  body+=t(84,390,'上下文，也在一次次被重新调用。',{size:36,color:p.muted,width:1032});
  body+=circle(x,y,r,'none',`stroke="${p.frame}" stroke-width="62"`);
  body+=circle(x,y,r,'none',`stroke="${p.accent}" stroke-width="62" stroke-dasharray="${c*percent/100} ${c}" transform="rotate(-90 ${x} ${y})"`);
  body+=t(x,y+14,`${percent}%`,{size:132,font:p.number,anchor:'middle',width:500});
  body+=t(x,y+88,'缓存读取',{size:42,color:p.muted,anchor:'middle'});
  return body;
}

function active(model,page,p,d){
  const {t,line,pill}=d;
  let body=pill(84,180,'ACTIVE DAYS');
  body+=d.rows(84,320,['有贡献','记录的','日子。'],{size:86,weight:700},116);
  body+=line('M520 260 V1260',p.accent,2.5);
  body+=t(1116,960,fmt(model.github.activeDays),{size:290,font:p.number,anchor:'end',width:550});
  body+=t(1116,1065,'天活跃',{size:54,color:p.muted,anchor:'end'});
  return body;
}

function repositories(model,page,p,d){
  const {t,rect,pill}=d,count=model.github.repositoriesWithCommits;
  let body=pill(84,180,'REPOSITORIES');
  body+=t(84,310,'创造，向不同方向生长。',{size:66,weight:700,width:1032});
  body+=t(600,660,fmt(count),{size:280,font:p.number,anchor:'middle',width:1000});
  body+=t(600,760,'个仓库有提交贡献',{size:44,color:p.muted,anchor:'middle'});
  const columns=Math.max(1,Math.ceil(Math.sqrt(Math.min(count,100))*1.6)),step=Math.min(62,1020/columns);
  for(let i=0;i<Math.min(count,100);i++)body+=rect(90+i%columns*step,890+Math.floor(i/columns)*58,step-14,40,i%4===0?p.accent:p.ink,'rx="6" opacity="0.85"');
  return body;
}

function cadence(model,page,p,d){
  const {t,line,pill}=d,g=model.github,average=(g.commitContributions/g.activeDays).toFixed(1);
  let body=pill(84,180,'COMMIT CADENCE');
  body+=t(84,310,'提交的密度',{size:72,weight:700});
  body+=t(600,560,fmt(g.commitContributions),{size:142,font:p.number,anchor:'middle',width:900});
  body+=line('M220 640 H980',p.frame,2);
  body+=t(600,820,fmt(g.activeDays),{size:142,font:p.number,anchor:'middle',width:900});
  body+=t(600,895,'个活跃日',{size:36,color:p.muted,anchor:'middle'});
  body+=t(84,1210,average,{size:200,font:p.number,color:p.accent,width:840});
  body+=t(84,1305,'次提交贡献 / 活跃日',{size:44,color:p.muted});
  return body;
}

function distance(model,page,p,d){
  const {t,circle,pill}=d,km=model.travelMetrics.flightKm,turns=km/40075;
  let body=pill(84,180,'EARTH SCALE');
  body+=t(84,310,'把距离，放回地球的尺度。',{size:64,weight:700,width:1032});
  body+=t(84,485,turns.toFixed(2),{size:190,font:p.number,color:p.accent,width:875});
  body+=t(84,570,'圈赤道',{size:52,color:p.muted});
  const full=Math.floor(turns),step=Math.min(40,150/Math.max(1,full));
  for(let i=0;i<=full;i++){
    const r=180+i*step,c=2*Math.PI*r,part=i<full?1:Math.min(1,turns-full);
    body+=circle(600,985,r,'none',`stroke="${p.frame}" stroke-width="8"`);
    if(part>0)body+=circle(600,985,r,'none',`stroke="${i===full?p.accent:p.ink}" stroke-width="8" stroke-dasharray="${c*part} ${c}" transform="rotate(-90 600 985)"`);
  }
  body+=t(600,1010,fmt(Math.round(km)),{size:100,font:p.number,anchor:'middle',width:420});
  body+=t(600,1072,'飞行公里',{size:34,color:p.muted,anchor:'middle'});
  return body;
}

function duration(model,page,p,d){
  const {t,rect,line,pill}=d,hours=model.travelMetrics.flightHours,days=hours/24;
  let body=pill(84,180,'AIRBORNE TIME');
  body+=t(84,310,'在空中的时间',{size:72,weight:700});
  body+=t(84,615,fmt(hours),{size:270,font:p.number,width:840});
  body+=t(1116,605,'小时',{size:58,color:p.muted,anchor:'end'});
  body+=t(84,715,`相当于整整 ${days.toFixed(1)} 天留在云端之上`,{size:36,color:p.muted,width:1032});
  const cells=Math.min(30,Math.ceil(days)),columns=Math.max(1,Math.ceil(Math.sqrt(cells*2))),rows=Math.max(1,Math.ceil(cells/columns));
  const cellW=Math.min(136,1032/columns-18),cellH=Math.min(54,320/rows-14);
  for(let i=0;i<cells;i++){
    const x=84+i%columns*(1032/columns),y=850+Math.floor(i/columns)*(320/rows);
    body+=rect(x,y,cellW,cellH,p.frame,'rx="8"');
    body+=rect(x,y,cellW*Math.min(1,Math.max(0,days-i)),cellH,p.accent,'rx="8"');
  }
  body+=line('M84 1270 H1116',p.frame,1.4);
  body+=t(84,1360,`平均每段飞行 ${(hours/Math.max(1,model.travelMetrics.flightCount||1)).toFixed(1)} 小时`,{size:36,color:p.muted});
  return body;
}

function frequency(model,page,p,d){
  const {t,rect,pill}=d,months=page.months;
  const totals=months.map(m=>m.actual+m.planned),max=Math.max(1,...totals),peak=totals.indexOf(max);
  let body=pill(84,180,'MONTHLY RHYTHM');
  body+=t(84,310,'飞行，也有自己的节奏。',{size:66,weight:700,width:1032});
  body+=t(84,485,`${peak+1} 月`,{size:132,font:p.number});
  body+=t(1116,485,`${max} 段`,{size:132,font:p.number,color:p.accent,anchor:'end'});
  for(let i=0;i<12;i++){
    const x=92+i*86,scale=460/max;
    body+=rect(x,1160-months[i].actual*scale,50,months[i].actual*scale,p.ink,'rx="7"');
    body+=rect(x,1160-totals[i]*scale,50,months[i].planned*scale,p.accent,'rx="7"');
    body+=t(x+25,1220,`${i+1}月`,{size:24,color:p.muted,anchor:'middle'});
    if(totals[i])body+=t(x+25,1138-totals[i]*scale,String(totals[i]),{size:26,font:p.sans,weight:700,anchor:'middle'});
  }
  return body;
}

function destinations(model,page,p,d){
  const {t,line,pill}=d,names=model.destinations;
  let body=pill(84,180,'DESTINATIONS');
  body+=t(84,310,'行程中的名字',{size:72,weight:700});
  names.forEach((name,i)=>{
    const y=510+i*185,x=i%2?1116:84;
    body+=t(x,y,name,{size:92,anchor:i%2?'end':'start',width:1032,weight:700});
    if(i<names.length-1)body+=line(`M${i%2?1020:160} ${y+45} L${i%2?160:1020} ${y+120}`,p.frame,1.5);
  });
  return body;
}

function visits(model,page,p,d){
  const {t,pill}=d;
  let body=pill(84,180,'GROUND FOOTPRINT');
  body+=t(84,310,'地面上的足迹',{size:72,weight:700});
  body+=t(84,680,fmt(model.travelMetrics.countries),{size:230,font:p.number,width:950});
  body+=t(84,775,'个国家与地区',{size:48,color:p.muted});
  body+=t(1116,1140,fmt(model.travelMetrics.cities),{size:230,font:p.number,color:p.accent,anchor:'end',width:950});
  body+=t(1116,1235,'个城市',{size:48,color:p.muted,anchor:'end'});
  return body;
}

function departures(model,page,p,d){
  const {t,pill}=d;
  return pill(84,180,'HOME BASE')+t(84,310,`从${model.base.name}出发`,{size:76,weight:700,width:1032})+t(600,910,fmt(page.count),{size:380,font:p.number,anchor:'middle',width:1000})+t(600,1045,'次出发',{size:54,color:p.muted,anchor:'middle'});
}

function travel(model,page,p,d,assets,id){
  return heroAtlas(model,page,p,d,assets,id);
}

function mobility(model,page,p,d){
  const {t,line,rect,pill}=d,memory=model.memory,m=memory?.metrics;
  if(!m||!known(m.departures)||!known(m.count)||!known(m.km))return letter(page,p,d);
  let body=pill(84,180,'PEAK MOBILITY');
  const title=memory.range?.from?`${Number(memory.range.from.slice(5,7))} 月，移动的密度`:page.title;
  body+=t(84,310,title,{size:68,weight:700,width:1032});
  body+=d.rows(84,395,wrap(memory.lines[0],25),{size:34,color:p.muted,width:1032},52);
  body+=rect(84,540,490,340,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.4"`);
  body+=t(126,740,fmt(m.departures),{size:168,font:p.number,color:p.accent});
  body+=t(126,820,'次出发',{size:38,color:p.muted});
  body+=rect(626,540,490,340,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.4"`);
  body+=t(668,740,fmt(m.count),{size:168,font:p.number});
  body+=t(668,820,'段飞行',{size:38,color:p.muted});
  body+=line('M84 1020 H1116',p.frame,1.4);
  body+=t(84,1215,fmt(m.km),{size:168,font:p.number,width:780});
  body+=t(1116,1208,'公里',{size:48,color:p.muted,anchor:'end'});
  if(known(m.hours))body+=t(84,1320,`飞行约 ${fmt(m.hours)} 小时`,{size:42,color:p.gold});
  return body;
}

function farthest(model,page,p,d,assets,id){
  const {t,line,pill}=d,place=model.farthest||{},base=model.base||{};
  let body=pill(84,180,'FARTHEST COORDINATE');
  body+=t(84,318,place.name||page.section.notes[0],{size:112,weight:700,width:1032});
  body+=t(84,400,`${place.country?place.country+' · ':''}这一年，最远的到访地`,{size:34,color:p.muted});
  const points=[[base.lat,base.lon],[place.lat,place.lon]];
  if(points.every(validPoint)){
    body+=renderProjectedMap({flights:[{id:'base-to-farthest',points}],markers:[{name:base.name,lat:base.lat,lon:base.lon,home:true},{name:place.name,lat:place.lat,lon:place.lon,accent:true}],world:assets.world,p,x:84,y:460,w:1032,h:540,id:id+'-dist',darkPlate:p.dark});
  }
  body+=line('M84 1090 H1116',p.frame,1.4);
  body+=t(84,1175,`离${base.name||place.from||'基地'}直线距离`,{size:32,color:p.muted});
  body+=t(84,1340,page.section.metrics[0].value,{size:148,font:p.number,color:p.accent,width:760});
  body+=t(1116,1332,'公里',{size:48,color:p.muted,anchor:'end'});
  return body;
}

function projects(model,page,p,d){
  const {t,rect,pill}=d;
  let body=pill(84,180,'PROJECTS');
  body+=t(84,310,'这一年的作品',{size:72,weight:700});
  const items=model.projects.slice(0,4),gap=960/Math.max(1,items.length);
  items.forEach((project,i)=>{
    const y=410+i*gap,rows=wrap(project.description,24);
    if(rows.length>Math.floor((gap-160)/48))throw new Error('这一页内容过长；请缩短年度片段或作品说明');
    body+=rect(84,y,1032,gap-24,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.4"`);
    body+=t(120,y+64,project.name,{size:items.length>2?46:58,weight:700,width:960});
    body+=d.rows(120,y+128,rows,{size:32,color:p.muted,width:960},46);
  });
  return body;
}

function closing(model,page,p,d){
  if(model.highlights?.horizons?.newCities?.length)return horizons(model,page,p,d);
  const {t,line,rect,pill}=d;
  const title=model.theme==='creation'?['继续创造，','让想法继续生长。']:model.theme==='travel'?['继续出发，','把世界连在一起。']:['继续创造，','也继续出发。'];
  let body=pill(84,180,'ANNUAL COORDINATES');
  body+=d.rows(84,315,title,{size:78,weight:700,width:1032},112);
  const cols=model.sections;
  const w=(1032-(cols.length-1)*24)/Math.max(1,cols.length);
  cols.forEach((s,i)=>{
    const cx=84+i*(w+24),m=s.id==='github'?s.metrics[1]||s.metrics[0]:s.id==='travel'?s.metrics[1]||s.metrics[0]:s.metrics[0];
    body+=rect(cx,690,w,320,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.4"`);
    body+=t(cx+w/2,765,s.name,{size:32,color:p.gold,weight:700,anchor:'middle'});
    body+=t(cx+w/2,885,m.value,{size:74,font:p.number,anchor:'middle',width:w-40});
    body+=t(cx+w/2,950,m.unit,{size:28,color:p.muted,anchor:'middle'});
  });
  body+=line('M84 1190 H1116',p.frame,1.4);
  body+=t(84,1325,String(model.year),{size:96,font:p.number});
  body+=t(1116,1325,'我的年度坐标',{size:42,color:p.muted,anchor:'end'});
  return body;
}

function letter(page,p,d){
  const {t,line,pill}=d;
  const rows=page.lines.flatMap(value=>wrap(value,20));
  if(rows.length>12)throw new Error('这一页内容过长；请缩短年度片段或作品说明');
  let body=pill(84,180,'NOTE');
  body+=t(84,310,page.title,{size:72,weight:700,width:1032});
  body+=line('M84 395 H420',p.accent,3);
  body+=d.rows(84,530,rows,{size:rows.length>8?40:50,width:1032},Math.min(132,780/Math.max(1,rows.length-1)));
  return body;
}

const PAGE_TAGS={
  cover:'ANNUAL EDITION',ledger:'MOBILITY LEDGER',burst:'PEAK SPRINT','slow-trip':'DEEP JOURNEY',
  'hero-atlas':'WORLD FLIGHT ATLAS','long-haul':'LONG-HAUL CHAPTER','same-day':'SAME-DAY RETURNS',
  'creation-ai':'CREATION × AI',horizons:'NEW HORIZONS',github:'GITHUB',rhythm:'CONSISTENCY',
  ai:'AI COLLABORATION',cache:'CONTEXT REUSE',travel:'WORLD FLIGHT ATLAS',memory:'PEAK MOBILITY',
  farthest:'FARTHEST',closing:'ANNUAL COORDINATES',
};

export function storyPageSvg(model,index,{assets={}}){
  const page=model.pages[index],p=editorialPalette(model.style,index),d=drawing(p);
  const id=`review-${model.year}-${model.theme}-${model.style}-${index}`;
  let body;
  switch(page.id){
    case 'cover':body=cover(model,p,d);break;
    case 'ledger':body=ledger(model,page,p,d);break;
    case 'burst':body=burst(model,page,p,d);break;
    case 'slow-trip':body=slowTrip(model,page,p,d,assets,id);break;
    case 'hero-atlas':body=heroAtlas(model,page,p,d,assets,id);break;
    case 'long-haul':body=longHaul(model,page,p,d,assets,id);break;
    case 'same-day':body=sameDay(model,page,p,d);break;
    case 'creation-ai':body=creationAi(model,page,p,d);break;
    case 'horizons':body=horizons(model,page,p,d);break;
    case 'github':body=github(model,page,p,d);break;
    case 'rhythm':body=rhythm(model,page,p,d);break;
    case 'ai':body=ai(model,page,p,d);break;
    case 'cache':body=cache(model,page,p,d);break;
    case 'active':body=active(model,page,p,d);break;
    case 'repositories':body=repositories(model,page,p,d);break;
    case 'cadence':body=cadence(model,page,p,d);break;
    case 'distance':body=distance(model,page,p,d);break;
    case 'duration':body=duration(model,page,p,d);break;
    case 'frequency':body=frequency(model,page,p,d);break;
    case 'destinations':body=destinations(model,page,p,d);break;
    case 'visits':body=visits(model,page,p,d);break;
    case 'departures':body=departures(model,page,p,d);break;
    case 'travel':body=travel(model,page,p,d,assets,id);break;
    case 'memory':body=mobility(model,page,p,d);break;
    case 'farthest':body=farthest(model,page,p,d,assets,id);break;
    case 'projects':body=projects(model,page,p,d);break;
    case 'closing':body=closing(model,page,p,d);break;
    default:body=letter(page,p,d);
  }
  const name=(model.name||'YEAR IN REVIEW').toUpperCase();
  const tag=PAGE_TAGS[page.id]||String(model.year);
  const bgDef=`<radialGradient id="${id}-bg" cx="${p.dark?'80%':'20%'}" cy="15%" r="85%"><stop offset="0%" stop-color="${p.bg2}"/><stop offset="65%" stop-color="${p.bg}"/><stop offset="100%" stop-color="${p.bg3}"/></radialGradient>`;
  const frame=`<rect x="34" y="34" width="1132" height="1532" rx="18" fill="none" stroke="${page.id==='hero-atlas'?p.accent:p.frame}" stroke-opacity="${page.id==='hero-atlas'?0.45:1}" stroke-width="1.4"/>`;
  const header=d.t(84,104,`${name}  ·  ${model.year}`,{size:21,font:p.mono,color:p.muted,spacing:2.4,width:620})+
    d.t(1116,104,tag,{size:20,font:p.mono,anchor:'end',color:p.muted,spacing:2.2,width:420});
  const footer=d.t(84,1524,`JOURNEY ATLAS · ${model.year}`,{size:19,font:p.mono,color:p.muted,spacing:2.2})+
    d.t(1116,1524,`${String(index+1).padStart(2,'0')} / ${String(model.pages.length).padStart(2,'0')}`,{size:20,font:p.mono,anchor:'end',color:p.muted,spacing:2});
  const details=page.section?page.section.metrics.map(m=>`${m.value} ${m.unit} ${m.label}`).concat(page.section.notes||[]):page.lines||[model.title];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600" role="img" aria-labelledby="${id}-title" aria-describedby="${id}-description" data-story-layout="${page.id}"><title id="${id}-title">${esc(`${model.year} ${page.title}`)}</title><desc id="${id}-description">${esc(details.join('；'))}</desc><defs>${bgDef}</defs><style>${fontCss(assets.fonts)}</style><rect width="1200" height="1600" fill="url(#${id}-bg)"/>${frame}${header}${body}${footer}</svg>`;
}
