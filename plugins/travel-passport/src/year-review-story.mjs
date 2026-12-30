import {frameProject} from './map-frames.mjs';
import {circularBounds,unwrapLongitude} from './geographic-fit.mjs';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const fmt=value=>Number(value).toLocaleString('en-US');
const known=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0;
const bodyFont='PingFang SC, Hiragino Sans GB, sans-serif';
const sansFont='Review Sans, PingFang SC, Arial, sans-serif';
const serifFont='Review Serif, Georgia, serif';
const monoFont='SF Mono, Menlo, Review Sans, monospace';
const units=value=>[...String(value)].reduce((n,c)=>n+(/[\u0000-\u00ff]/u.test(c)?/[ ,.]/.test(c)?.32:.6:1),0);
const validPoint=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180;
const fmtShort=d=>/^\d{4}-\d{2}-\d{2}$/.test(String(d||''))?`${d.slice(5,7)}.${d.slice(8,10)}`:/^\d{4}-\d{2}$/.test(String(d||''))?`${d.slice(5,7)}月`:String(d||'').slice(5)||String(d||'');

// Token-aware line wrapper: keeps ASCII identifiers & parenthesized counts intact across line breaks
const cleanBreak=s=>s.replace(/[\s·]+$/u,'');
function wrap(value,width=20){
  const rows=[];let row='',used=0;
  const tokens=String(value??'').match(/\n|[^\s·，。；]+\([0-9,.\sA-Za-z%]+\)|\([0-9,.\sA-Za-z%]+\)|[A-Za-z0-9_./+-]+(?:,[0-9]{3})*(?:\s*\([0-9,.\sA-Za-z%]+\))?|\s+|./gu)||[];
  for(const tok of tokens){
    if(tok==='\n'){rows.push(cleanBreak(row));row='';used=0;continue;}
    if(used===0&&/^[\s·]+$/u.test(tok))continue;
    const tw=units(tok);
    if(used+tw<=width){
      row+=tok;used+=tw;
    }else if(tw<=width){
      if(row)rows.push(cleanBreak(row));
      const trimmed=tok.replace(/^[\s·]+/u,'');
      row=trimmed;used=units(trimmed);
    }else{
      for(const ch of tok){
        const cw=units(ch);
        if(used+cw>width&&row){rows.push(cleanBreak(row));row='';used=0;}
        row+=ch;used+=cw;
      }
    }
  }
  if(row)rows.push(cleanBreak(row));
  return rows;
}

// Editorial Atlas checkerboard palette:
// Even page indices (0,2,4,6,8 -> cards #1,#3,#5★,#7,#9) are Dark;
// Odd page indices (1,3,5,7 -> cards #2,#4,#6,#8) are Light/Ivory.
export function editorialPalette(style,pageIndex=0){
  const dark=pageIndex%2===0;
  const themes={
    atlas:{
      dark:{bg:'#0E1724',bg2:'#18273B',bg3:'#091019',ink:'#F4EFE6',muted:'#9AB0C2',accent:'#E88556',gold:'#D4AF7A',frame:'rgba(212,175,122,0.24)',panel:'rgba(255,255,255,0.045)',panelStroke:'rgba(212,175,122,0.2)',land:'#182636',landStroke:'#2A3F57',dark:true},
      light:{bg:'#F5F0E4',bg2:'#FAF7F0',bg3:'#ECE6D8',ink:'#142420',muted:'#536761',accent:'#C8532F',gold:'#9A7643',frame:'rgba(20,36,32,0.14)',panel:'#FAF7F0',panelStroke:'rgba(20,36,32,0.13)',land:'#E3DCCD',landStroke:'#BDB39E',dark:false},
    },
    night:{
      dark:{bg:'#0E1724',bg2:'#18273B',bg3:'#091019',ink:'#F4EFE6',muted:'#9AB0C2',accent:'#E88556',gold:'#D4AF7A',frame:'rgba(212,175,122,0.24)',panel:'rgba(255,255,255,0.045)',panelStroke:'rgba(212,175,122,0.2)',land:'#182636',landStroke:'#2A3F57',dark:true},
      light:{bg:'#F3EFE4',bg2:'#FAF7F0',bg3:'#EAE4D5',ink:'#132334',muted:'#4A5F6D',accent:'#C45430',gold:'#9E7843',frame:'rgba(19,35,52,0.14)',panel:'#FAF7F0',panelStroke:'rgba(19,35,52,0.13)',land:'#E2DCD0',landStroke:'#BEB6A5',dark:false},
    },
    paper:{
      dark:{bg:'#15322B',bg2:'#1D433A',bg3:'#0E241E',ink:'#F5F1E8',muted:'#A9C0B5',accent:'#E68A5C',gold:'#D4B483',frame:'rgba(212,180,131,0.24)',panel:'rgba(255,255,255,0.05)',panelStroke:'rgba(212,180,131,0.2)',land:'#1C3E36',landStroke:'#315B50',dark:true},
      light:{bg:'#F5F1E7',bg2:'#FAF7F0',bg3:'#ECE6D8',ink:'#16372E',muted:'#506B5E',accent:'#C35A36',gold:'#9A7643',frame:'rgba(22,55,46,0.14)',panel:'#FAF7F0',panelStroke:'rgba(22,55,46,0.13)',land:'#E3DDD0',landStroke:'#BEB7A6',dark:false},
    },
    blueprint:{
      dark:{bg:'#122A44',bg2:'#1B3C5E',bg3:'#0C1E32',ink:'#EEF3F6',muted:'#A6BECE',accent:'#E88A5D',gold:'#D3B282',frame:'rgba(186,210,226,0.24)',panel:'rgba(255,255,255,0.05)',panelStroke:'rgba(186,210,226,0.2)',land:'#1A3856',landStroke:'#2F5478',dark:true},
      light:{bg:'#EBF0F4',bg2:'#F4F7F9',bg3:'#DFE7ED',ink:'#163757',muted:'#4A657B',accent:'#BA5435',gold:'#8E6E41',frame:'rgba(22,55,87,0.15)',panel:'#F6F8FA',panelStroke:'rgba(22,55,87,0.13)',land:'#D8E2EA',landStroke:'#B1C2D0',dark:false},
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

// Mobile-First v3 Drawing Primitives (1200 x 1600 canvas -> 390pt mobile screen at 0.325x):
// Enforces Gate F1 hard floor >= 25px on badges/ticks/headers and >= 31px on body prose.
function drawing(p){
  const t=(x,y,value,{size=44,minSize=25,color=p.ink,font=p.body,weight=500,anchor='start',width,opacity=1,spacing=0,extra=''}={})=>{
    if(width)size=Math.max(minSize,Math.min(size,width/Math.max(1,units(value))));
    return `<text x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" fill="${color}" font-family="${font}" font-size="${size.toFixed(2)}" font-weight="${weight}" text-anchor="${anchor}" opacity="${opacity}" letter-spacing="${spacing}" ${extra}>${esc(value)}</text>`;
  };
  const line=(d,color=p.ink,width=2,extra='')=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
  const circle=(x,y,r,color=p.ink,extra='')=>`<circle cx="${Number(x).toFixed(1)}" cy="${Number(y).toFixed(1)}" r="${r}" fill="${color}" ${extra}/>`;
  const rect=(x,y,w,h,color=p.ink,extra='')=>`<rect x="${Number(x).toFixed(1)}" y="${Number(y).toFixed(1)}" width="${Number(w).toFixed(1)}" height="${Number(h).toFixed(1)}" fill="${color}" ${extra}/>`;
  const rows=(x,y,values,options={},gap=80)=>values.map((value,i)=>t(x,y+i*gap,value,options)).join('');
  const pill=(x,y,label,{align='start'}={})=>{
    const w=Math.max(190,units(label)*28.5+58);
    const px=align==='middle'?x-w/2:align==='end'?x-w:x;
    const fill=p.dark?'rgba(232,133,86,0.15)':'rgba(200,83,47,0.1)';
    const stroke=p.dark?'rgba(232,133,86,0.48)':'rgba(200,83,47,0.38)';
    return rect(px,y,w,52,fill,`rx="26" stroke="${stroke}" stroke-width="1.4"`)+t(px+w/2,y+35,label,{size:26,minSize:25,color:p.accent,weight:700,anchor:'middle',spacing:1});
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

export function renderProjectedMap({flights=[],markers=[],world,p,x=72,y=440,w=1056,h=540,id='map',boundsOverride=null,darkPlate=null,routeChain=null,labelSize=27}){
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
    const padLon=Math.max(1.2,lonSpan*0.15),padLat=Math.max(0.8,latSpan*0.26);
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
      arcsGlow+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="${longHaul?7:5}" opacity="${isDark?0.18:0.11}" stroke-linecap="round"/>`;
      arcsMain+=`<path d="${d}" fill="none" stroke="${col}" stroke-width="${longHaul?2.8:2}" opacity="${longHaul?0.94:0.74}" ${fl.planned?'stroke-dasharray="7 6"':''} stroke-linecap="round"/>`;
    }
  }

  // Optional ordered ground/regional chain (e.g. slowTrip stops)
  let chainSvg='';
  if(Array.isArray(routeChain)&&routeChain.length>=2){
    const validStops=routeChain.filter(m=>validPoint([m.lat,m.lon]));
    const pts=validStops.map(m=>project([m.lat,m.lon]));
    for(let i=0;i<pts.length-1;i++){
      const [x1,y1]=pts[i],[x2,y2]=pts[i+1];
      const mx=(x1+x2)/2,my=(y1+y2)/2-14;
      const dash=validStops[i]?.dashed?'stroke-dasharray="6 5"':'';
      chainSvg+=`<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${mx.toFixed(1)},${my.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" fill="none" stroke="${isDark?'#E88556':'#C8532F'}" stroke-width="3.6" stroke-linecap="round" ${dash} opacity="0.92"/>`;
    }
  }

  // Markers & non-overlapping mobile-readable labels (prioritize home base, then accent markers)
  let dotsSvg='';
  const placedLabels=[];
  const orderedMarkers=[...markers].sort((a,b)=>(b.home?2:b.accent?1:0)-(a.home?2:a.accent?1:0));
  for(const m of orderedMarkers){
    if(!validPoint([m.lat,m.lon]))continue;
    const [px,py]=project([m.lat,m.lon]);
    const col=m.home?'#F4EFE6':m.accent?(isDark?'#E88556':'#C8532F'):(isDark?'#D4AF7A':'#142420');
    if(m.home||m.accent){
      dotsSvg+=`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${m.home?13:10}" fill="${isDark?'#E88556':'#C8532F'}" opacity="0.24"/>`;
    }
    dotsSvg+=`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${m.home?6.2:m.accent?5.4:4.5}" fill="${col}" stroke="${m.home?'#E88556':plateBg}" stroke-width="2.2"/>`;
    if(m.name){
      const offsets=[[0,-18,'middle'],[16,9,'start'],[-16,9,'end'],[0,32,'middle'],[16,-16,'start'],[-16,-16,'end'],[16,28,'start'],[-16,28,'end']];
      let chosen=null;
      const lw=units(m.name)*(labelSize+1.5)+18,lh=labelSize+10;
      for(const cand of offsets){
        const lx=px+cand[0]+(cand[2]==='end'?-lw:cand[2]==='middle'?-lw/2:0);
        const ly=py+cand[1]-lh+5;
        if(lx<x+12||lx+lw>x+w-12||ly<y+12||ly+lh>y+h-12)continue;
        if(!placedLabels.some(b=>!(lx+lw<b.x||lx>b.x+b.w||ly+lh<b.y||ly>b.y+b.h))){
          chosen=cand;placedLabels.push({x:lx,y:ly,w:lw,h:lh});break;
        }
      }
      if(!chosen&&m.home){
        chosen=offsets[0];
        const lx=px+chosen[0]-lw/2,ly=py+chosen[1]-lh+5;
        placedLabels.push({x:lx,y:ly,w:lw,h:lh});
      }
      if(chosen){
        const tx=px+chosen[0],ty=py+chosen[1];
        dotsSvg+=`<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${chosen[2]}" font-family="${bodyFont}" font-size="${labelSize}" font-weight="700" fill="${isDark?'#F4EFE6':'#142420'}" paint-order="stroke" stroke="${plateBg}" stroke-width="6" stroke-linejoin="round">${esc(m.name)}</text>`;
      }
    }
  }

  return `<defs><clipPath id="${id}-clip"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16"/></clipPath></defs>
    <g clip-path="url(#${id}-clip)" aria-hidden="true">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${plateBg}"/>
      ${grat}${land}${arcsGlow}${arcsMain}${chainSvg}${dotsSvg}
    </g>
    <rect x="${x+0.75}" y="${y+0.75}" width="${w-1.5}" height="${h-1.5}" rx="16" fill="none" stroke="${borderStroke}" stroke-width="1.5"/>`;
}

// ============================================================
// MOBILE-FIRST v3 STORY CARD RENDERERS (1200 x 1600 SVG)
// Body >= 32px, Titles 42px/64px (Cover 84px), Floor >= 25px
// ============================================================

function cover(model,p,d){
  const {t,line,circle,pill}=d;
  const title=wrap(model.title.replace('，','\n'),11);
  let body=`<circle cx="600" cy="795" r="425" fill="none" stroke="${p.frame}" stroke-width="1.5"/>`;
  body+=`<circle cx="600" cy="795" r="332" fill="none" stroke="${p.frame}" stroke-width="1.1" stroke-dasharray="4 9"/>`;
  body+=`<ellipse cx="600" cy="795" rx="425" ry="168" fill="none" stroke="${p.accent}" stroke-opacity="0.3" stroke-width="1.8" transform="rotate(-18 600 795)"/>`;
  body+=circle(998,664,6,p.accent)+circle(202,926,5,p.gold);

  const pillLabel=model.theme==='creation'
    ?`${model.year} 年度创造与 AI 志`
    :model.theme==='travel'
      ?`${model.year} 年度旅行与航图志`
      :model.energy
        ?`${model.year} 年度移动 · 创造 · 能量志`
        :`${model.year} 年度移动与创造志`;
  body+=pill(600,196,pillLabel,{align:'middle'});
  body+=d.rows(600,356,title,{size:84,minSize:64,width:1040,weight:700,anchor:'middle',spacing:4},112);
  body+=t(600,896,String(model.year),{size:306,font:p.number,weight:400,anchor:'middle',width:1040,color:p.ink});
  body+=line('M440 982 H760',p.frame,1.5);

  const stats=[];
  if(model.theme==='creation'){
    if(known(model.github?.commitContributions))stats.push(`${fmt(model.github.commitContributions)} 次提交`);
    if(known(model.github?.repositoriesWithCommits))stats.push(`${fmt(model.github.repositoriesWithCommits)} 活跃仓`);
    if(known(model.ai?.totalTokens)){
      const tok=model.ai.totalTokens>=1e8?`${fmt(Math.round(model.ai.totalTokens/1e8))} 亿 Token`:`${fmt(model.ai.totalTokens)} Token`;
      stats.push(tok);
    }else if(known(model.github?.longestStreakDays)){
      stats.push(`${fmt(model.github.longestStreakDays)} 天连击`);
    }
  }else if(model.theme==='travel'){
    if(known(model.travelMetrics?.flightCount))stats.push(`${fmt(model.travelMetrics.flightCount)} 段飞行`);
    if(known(model.travelMetrics?.totalKm))stats.push(`${fmt(Math.round(model.travelMetrics.totalKm))} 公里`);
    if(known(model.travelMetrics?.cities))stats.push(`${fmt(model.travelMetrics.cities)} 座城市`);
  }else if(model.energy){
    if(known(model.travelMetrics?.totalKm))stats.push(`${fmt(Math.round(model.travelMetrics.totalKm))} 公里`);
    if(known(model.github?.commitContributions))stats.push(`${fmt(model.github.commitContributions)} 次提交`);
    stats.push(`${model.energy.displayWanDu} 万度电`);
  }else{
    if(known(model.travelMetrics?.flightCount))stats.push(`${fmt(model.travelMetrics.flightCount)} 段飞行`);
    if(known(model.travelMetrics?.totalKm))stats.push(`${fmt(Math.round(model.travelMetrics.totalKm))} 公里`);
    if(known(model.github?.commitContributions))stats.push(`${fmt(model.github.commitContributions)} 次提交`);
  }
  body+=t(600,1076,stats.join('  ·  ')||model.sections.map(s=>s.name).join('  /  '),{size:35,minSize:31,color:p.ink,weight:600,anchor:'middle',width:1040,spacing:1});
  const motto=model.theme==='creation'
    ?'用代码与长上下文，把构想铸成系统。'
    :model.energy
      ?'碳基脚步、硅基算力与物理瓦特的能量守恒。'
      :'这一年，留下了自己的坐标与轨迹。';
  body+=t(600,1164,motto,{size:33,minSize:30,color:p.gold,anchor:'middle',width:1000,opacity:0.95});
  return body;
}

function fmtCompactCount(n){
  if(n>=1000)return `${(n/1000).toFixed(1)}k`;
  return String(n);
}

function monthlyFlightsForModel(model){
  if(model.highlights?.monthly?.months?.length===12){
    return model.highlights.monthly.months.map(m=>Number(m.total||0));
  }
  const counts=Array.from({length:12},()=>0);
  for(const fl of model.flights||[]){
    if(/^\d{4}-(0[1-9]|1[0-2])/.test(fl.date||'')){
      counts[Number(fl.date.slice(5,7))-1]+=Math.max(1,(fl.points?.length||2)-1);
    }
  }
  return counts;
}

function ledger(model,page,p,d){
  const {t,line,rect,pill}=d,tm=model.travelMetrics||{},monthly=model.highlights?.monthly;

  // Plan A Four-Dimensional Annual Ledger ("能量守恒的 2026") when life theme carries energy
  if(model.theme==='life'&&model.energy){
    const g=model.github||{},a=model.ai||{},e=model.energy;
    const totalKm=Math.round(tm.totalKm||tm.flightKm||0);
    const turns=((tm.totalKm||tm.flightKm||0)/40075).toFixed(2);
    const aiVal=a.totalTokens>=1e8?fmt(Math.round(a.totalTokens/1e8)):fmt(a.totalTokens||0);
    const aiUnit=a.totalTokens>=1e8?'亿 Token':'Token';
    let body=pill(84,154,'四维年度总账');
    body+=t(84,286,'行走、创造与算力的同频共振',{size:62,minSize:50,weight:700,width:1032});

    const cards=[
      {
        tag:'TRAVEL',
        val:fmt(totalKm),
        unit:'km',
        sub:`${fmt(tm.flightCount||0)} 段飞行 · 绕赤道 ${turns} 圈`,
        col:p.ink,
      },
      {
        tag:'GITHUB',
        val:fmt(g.commitContributions||0),
        unit:'次提交',
        sub:`${fmt(g.repositoriesWithCommits||0)} 活跃仓 · ${fmt(g.activeDays||0)} 天在线`,
        col:p.accent,
      },
      {
        tag:'TOKSCALE',
        val:aiVal,
        unit:aiUnit,
        sub:known(a.sessionCount)?`${fmt(a.sessionCount)} 次会话 · ${a.cacheReadPercent||0}% 缓存`:`${a.cacheReadPercent||0}% 缓存复用`,
        col:p.gold,
      },
      {
        tag:'GRID POWER',
        val:e.displayWanDu,
        unit:'万度',
        sub:'南网累计 · 一人实验室',
        col:p.ink,
      },
    ];
    const cw=504,ch=212,gapX=24,gapY=20;
    cards.forEach((c,i)=>{
      const col=i%2,row=Math.floor(i/2);
      const cx=84+col*(cw+gapX),cy=332+row*(ch+gapY);
      const hi=i===1||i===3;
      body+=rect(cx,cy,cw,ch,p.panel,`rx="16" stroke="${hi?p.accent:p.panelStroke}" stroke-opacity="${hi?0.45:1}" stroke-width="1.5"`);
      body+=t(cx+26,cy+46,c.tag,{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,spacing:1.2,width:cw-52});
      body+=t(cx+26,cy+130,`${c.val} ${c.unit}`,{size:58,minSize:40,font:p.number,color:c.col,width:cw-52});
      body+=t(cx+26,cy+182,c.sub,{size:28,minSize:26,color:p.muted,weight:600,width:cw-52});
    });

    // Bottom 12-Month Dual-Rhythm Bar Chart (y=808..1416)
    const ghMonths=Array.isArray(g.monthlyContributions)&&g.monthlyContributions.length===12?g.monthlyContributions:null;
    const flMonths=monthlyFlightsForModel(model);
    body+=line('M84 804 H1116',p.frame,1.5);
    if(ghMonths){
      const maxGh=Math.max(1,...ghMonths),peakGhIdx=ghMonths.indexOf(maxGh);
      const maxFl=Math.max(0,...flMonths),peakFlIdx=flMonths.indexOf(maxFl);
      const rightTag=[`${peakGhIdx+1}月 ${fmtCompactCount(maxGh)}`,maxFl>0?`${peakFlIdx+1}月 ${maxFl}飞`:''].filter(Boolean).join(' · ');
      body+=t(84,866,'逐月创造 × 飞行节律',{size:38,minSize:32,weight:700});
      body+=t(1116,866,rightTag,{size:28,minSize:25,color:p.accent,weight:700,anchor:'end'});
      const baseY=1234,maxH=286;
      body+=line(`M84 ${baseY} H1116`,p.frame,1.5);
      ghMonths.forEach((v,i)=>{
        const bx=96+i*85,cx=bx+26;
        const bh=v>0?Math.max(18,Math.round((v/maxGh)*maxH)):6,by=baseY-bh;
        const isPeak=v>0&&v===maxGh;
        body+=rect(bx,by,52,bh,isPeak?p.accent:v>0?p.ink:p.frame,'rx="8"');
        if(v>0)body+=t(cx,by-12,fmtCompactCount(v),{size:25,minSize:25,font:p.sans,weight:700,color:isPeak?p.accent:p.ink,anchor:'middle'});
        const fl=flMonths[i]||0;
        body+=t(cx,baseY+44,fl>0?`${fl}飞`:'·',{size:25,minSize:25,font:p.sans,weight:700,color:fl===maxFl&&maxFl>0?p.accent:fl>0?p.gold:p.muted,anchor:'middle',opacity:fl>0?1:0.5});
        body+=t(cx,baseY+88,String(i+1).padStart(2,'0'),{size:25,minSize:25,color:isPeak?p.accent:p.muted,weight:700,anchor:'middle'});
      });
      body+=t(84,1396,`${fmt(tm.countries||0)} 国 ${fmt(tm.cities||0)} 城 · 新点亮 ${fmt(tm.newCities||0)} 城`,{size:29,minSize:26,color:p.muted,weight:600,width:1032});
    }else if(monthly?.months){
      const max=Math.max(1,monthly.peakCount||1);
      body+=t(84,866,'逐月飞行节奏',{size:38,weight:700});
      const baseY=1286,maxH=320;
      body+=line(`M84 ${baseY} H1116`,p.frame,1.5);
      monthly.months.forEach((m,i)=>{
        const bx=96+i*85,h=m.total?Math.max(24,(m.total/max)*maxH):8,by=baseY-h;
        const isPeak=m.total>0&&m.total===monthly.peakCount;
        body+=rect(bx,by,54,h,isPeak?p.accent:m.total>0?p.ink:p.frame,'rx="8"');
        if(m.total>0)body+=t(bx+27,by-14,String(m.total),{size:26,minSize:25,font:p.sans,weight:700,color:isPeak?p.accent:p.ink,anchor:'middle'});
        body+=t(bx+27,baseY+48,`${i+1}月`,{size:26,minSize:25,color:isPeak?p.accent:p.muted,weight:700,anchor:'middle'});
      });
    }
    return body;
  }

  let body=pill(84,154,'年度移动尺度');
  const totalKm=Math.round(tm.totalKm||tm.flightKm||0);
  body+=`<text x="84" y="362" fill="${p.ink}" font-family="${p.number}" font-size="158">${esc(fmt(totalKm))}<tspan dx="18" font-family="${p.body}" font-size="44" font-weight="700" fill="${p.muted}">公里</tspan></text>`;
  const turns=((tm.totalKm||tm.flightKm||0)/40075).toFixed(2);
  body+=t(84,438,`绕地球赤道 ${turns} 圈 · 飞行 ${fmt(Math.round(tm.flightKm||0))} 公里`,{size:34,minSize:31,color:p.muted,width:1032});

  // 3-column KPI strip
  body+=line('M84 498 H1116',p.frame,1.5);
  const cols=[
    {val:fmt(tm.flightCount||0),label:'段飞行航程',accent:false},
    {val:fmt(tm.flightHours||0),label:'小时在空中',accent:false},
    {val:fmt(tm.newCities||tm.cities||0),label:tm.newCities?'座新点亮城市':'座到访城市',accent:true},
  ];
  cols.forEach((c,i)=>{
    const cx=84+i*352;
    if(i>0)body+=line(`M${cx-24} 534 V718`,p.frame,1.3);
    body+=t(cx,634,c.val,{size:98,font:p.number,color:c.accent?p.accent:p.ink,width:316});
    body+=t(cx,702,c.label,{size:33,minSize:30,color:p.muted,weight:600,width:316});
  });
  body+=line('M84 756 H1116',p.frame,1.5);

  // 12-month flight rhythm bar chart
  if(monthly?.months){
    const max=Math.max(1,monthly.peakCount||1);
    const peakText=monthly.peakMonths?.length?`${monthly.peakMonths.map(m=>`${m}月`).join('与')}峰值 ${monthly.peakCount} 段`:'按航段月份分布';
    body+=t(84,844,'逐月飞行节奏',{size:42,weight:700});
    body+=t(1116,844,peakText,{size:32,minSize:28,color:p.accent,weight:700,anchor:'end',width:520});
    const baseY=1316,maxH=340;
    body+=line(`M84 ${baseY} H1116`,p.frame,1.5);
    monthly.months.forEach((m,i)=>{
      const bx=96+i*85,h=m.total?Math.max(26,(m.total/max)*maxH):8,by=baseY-h;
      const isPeak=m.total>0&&m.total===monthly.peakCount;
      const fill=isPeak?p.accent:m.total>0?p.ink:p.frame;
      body+=rect(bx,by,54,h,fill,'rx="8"');
      if(m.total>0)body+=t(bx+27,by-16,String(m.total),{size:28,minSize:25,font:p.sans,weight:700,color:isPeak?p.accent:p.ink,anchor:'middle'});
      body+=t(bx+27,baseY+52,`${i+1}月`,{size:26,minSize:25,color:isPeak?p.accent:p.muted,weight:700,anchor:'middle'});
    });
  }
  return body;
}

function burst(model,page,p,d){
  const {t,line,circle,rect,pill}=d,b=model.highlights?.burst;
  if(!b)return mobility(model,page,p,d);
  const monthLabel=`${b.dominantMonth||Number(b.from.slice(5,7))} 月`;
  let body=pill(84,154,`全年最密集的 ${b.days} 天`);
  const headline=b.longitudeSpan>=40?`${monthLabel}高密出行：横跨 ${b.longitudeSpan}° 经度`:`${monthLabel}高密出行：${b.departures} 次出发`;
  body+=t(84,294,headline,{size:64,minSize:50,weight:700,width:1032});
  body+=t(84,366,`${fmtShort(b.from)} — ${fmtShort(b.to)} · 从${model.base?.name||'基地'} ${b.departures} 次出发、${b.flightCount} 段连飞`,{size:34,minSize:30,color:p.muted,width:1032});

  // Longitude arc diagram (upward quadratic arcs with spacious 30-degree meridian grid)
  const baseLon=Number.isFinite(model.base?.lon)?model.base.lon:113.4;
  const allLons=[baseLon,...b.stops.map(s=>s.lon)].filter(Number.isFinite);
  const minL=Math.floor((Math.min(...allLons)-12)/15)*15;
  const maxL=Math.ceil((Math.max(...allLons)+12)/15)*15;
  const spanL=Math.max(30,maxL-minL);
  const xOf=lon=>120+((lon-minL)/spanL)*960;
  const axisY=748;
  const tickStep=spanL>90?30:15;
  for(let deg=minL;deg<=maxL;deg+=tickStep){
    const tx=xOf(deg);
    body+=`<line x1="${tx.toFixed(1)}" y1="436" x2="${tx.toFixed(1)}" y2="${axisY+12}" stroke="${p.frame}" stroke-dasharray="3 6"/>`;
    body+=t(tx,axisY+46,`${Math.abs(deg)}°${deg>=0?'E':'W'}`,{size:25,minSize:25,font:p.mono,color:p.muted,anchor:'middle'});
  }
  body+=line(`M84 ${axisY} H1116`,p.gold,1.8,'opacity="0.55"');

  const xBase=xOf(baseLon);
  const sortedStops=[...b.stops].filter(s=>Number.isFinite(s.lon)).sort((a,c)=>Math.abs(c.lon-baseLon)-Math.abs(a.lon-baseLon)||c.km-a.km);
  const placedArcLabels=[];
  sortedStops.forEach((s,i)=>{
    const xs=xOf(s.lon),mx=(xBase+xs)/2;
    const frac=sortedStops.length>1?i/(sortedStops.length-1):0;
    const apexY=Math.round(484+frac*192);
    const ctrlY=2*apexY-axisY;
    const col=i===0?p.accent:i===1?p.gold:p.ink;
    if(i===0)body+=`<path d="M${xBase.toFixed(1)},${axisY} Q${mx.toFixed(1)},${ctrlY} ${xs.toFixed(1)},${axisY}" fill="none" stroke="${p.accent}" stroke-width="12" opacity="0.2"/>`;
    body+=`<path d="M${xBase.toFixed(1)},${axisY} Q${mx.toFixed(1)},${ctrlY} ${xs.toFixed(1)},${axisY}" fill="none" stroke="${col}" stroke-width="${i===0?4:3}" opacity="${i<=1?0.96:0.8}"/>`;
    if(Math.abs(xs-xBase)>=160){
      const labelText=`${s.name} · ${fmt(s.km)} km`;
      const lw=units(labelText)*28+24,lh=34,lx=mx-lw/2,ly=apexY-38;
      if(!placedArcLabels.some(box=>!(lx+lw<box.x||lx>box.x+box.w||ly+lh<box.y||ly>box.y+box.h))){
        placedArcLabels.push({x:lx,y:ly,w:lw,h:lh});
        body+=t(mx,apexY-12,labelText,{size:28,minSize:26,color:col,weight:700,anchor:'middle',width:420,extra:`paint-order="stroke" stroke="${p.bg}" stroke-width="6" stroke-linejoin="round"`});
      }
    }
    body+=circle(xs,axisY,i===0?12:9,col,'opacity="0.24"')+circle(xs,axisY,i===0?6:5,col,`stroke="${p.bg}" stroke-width="2"`);
  });
  body+=circle(xBase,axisY,13,p.ink,'opacity="0.28"')+circle(xBase,axisY,6.5,p.ink,`stroke="${p.accent}" stroke-width="2.4"`);
  const baseTagX=xBase>=600?1116:84;
  const baseAnchor=xBase>=600?'end':'start';
  body+=t(baseTagX,440,`${model.base?.name||'基地'}原点 · ${Math.abs(baseLon).toFixed(1)}°${baseLon>=0?'E':'W'}`,{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,anchor:baseAnchor});

  // Spacious Bento Stop Grid
  const shownStops=b.stops.slice(0,6);
  if(shownStops.length){
    const n=shownStops.length,maxStopKm=Math.max(1,...shownStops.map(s=>s.km||0));
    const topCount=n<=3?n:Math.ceil(n/2);
    const botCount=n-topCount;
    const renderRow=(items,offsetIdx,rowY,rowH)=>{
      const gap=18,cw=(1032-(items.length-1)*gap)/items.length;
      items.forEach((s,idx)=>{
        const i=offsetIdx+idx,cx=84+idx*(cw+gap),isFar=(s.km||0)===maxStopKm;
        const stroke=isFar?p.accent:p.panelStroke;
        body+=rect(cx,rowY,cw,rowH,p.panel,`rx="16" stroke="${stroke}" stroke-opacity="${isFar?0.65:1}" stroke-width="1.4"`);
        body+=t(cx+24,rowY+54,s.name,{size:40,minSize:32,weight:700,color:p.ink,width:cw*0.52});
        body+=t(cx+cw-22,rowY+50,`0${i+1} · ${fmtShort(s.from)}`,{size:25,minSize:25,font:p.mono,color:isFar?p.accent:p.gold,weight:700,anchor:'end'});
        body+=t(cx+24,rowY+110,`${fmt(s.km)} km`,{size:32,minSize:27,font:p.number,color:isFar?p.accent:p.ink});
        const lonText=Number.isFinite(s.lon)?`${Math.abs(s.lon).toFixed(1)}°${s.lon>=0?'E':'W'}`:(s.country||'');
        body+=t(cx+cw-22,rowY+108,lonText,{size:25,minSize:25,font:p.mono,color:p.muted,anchor:'end'});
      });
    };
    if(botCount===0){
      renderRow(shownStops,0,842,168);
    }else{
      renderRow(shownStops.slice(0,topCount),0,828,142);
      renderRow(shownStops.slice(topCount),topCount,986,142);
    }
  }

  // Bottom 3 KPIs
  body+=line('M84 1170 H1116',p.frame,1.5);
  const stats=[
    {val:fmt(b.km),unit:'',sub:`公里 · 占全年 ${b.shareOfYearKm}%`,col:p.ink},
    {val:String(b.flightCount),unit:' 段',sub:`${b.departures} 次往返出发`,col:p.accent},
    {val:String(b.hours),unit:' h',sub:`跨越约 ${b.timezoneSpan} 个时区`,col:p.gold},
  ];
  stats.forEach((s,i)=>{
    const sx=84+i*352;
    if(i>0)body+=line(`M${sx-24} 1204 V1382`,p.frame,1.3);
    body+=t(sx,1306,s.val+s.unit,{size:84,font:p.number,color:s.col,width:320});
    body+=t(sx,1372,s.sub,{size:32,minSize:29,color:p.muted,weight:600,width:320});
  });
  return body;
}

function slowTrip(model,page,p,d,assets,id){
  const {t,rect,pill}=d,st=model.highlights?.slowTrip;
  if(!st)return visits(model,page,p,d);
  let body=pill(84,154,'年度最深度慢旅行');
  body+=t(84,294,st.name,{size:62,minSize:48,weight:700,width:1032});
  const desc=st.newCitiesCount>0
    ?`${fmtShort(st.from)} — ${fmtShort(st.to)} · ${st.days} 天新点亮 ${st.newCitiesCount} 城（占全年 ${st.shareOfNewCities}%）`
    :`${fmtShort(st.from)} — ${fmtShort(st.to)} · ${st.days} 天深度串联 ${st.stops.length} 座城市`;
  body+=t(84,366,desc,{size:34,minSize:30,color:p.muted,width:1032});

  const markers=st.stops.map(s=>({name:s.name,lat:s.lat,lon:s.lon,accent:s.isNew}));
  body+=renderProjectedMap({markers,routeChain:st.stops,world:assets.world,p,x:84,y:416,w:1032,h:572,id:id+'-slow',darkPlate:false,labelSize:27});

  // Spacious Route Chain Card
  body+=rect(84,1024,1032,384,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
  body+=t(124,1086,`${st.days}-DAY ROUTE  ·  ${st.country}`,{size:26,minSize:25,font:p.mono,color:p.gold,weight:700,spacing:1.8});
  const chainText=st.stops.map(s=>s.name).join(' → ');
  body+=d.rows(124,1172,wrap(chainText,22).slice(0,3),{size:40,minSize:33,weight:700,width:952},62);
  const foot=st.countryTripsInYear>1?`全年共 ${st.countryTripsInYear} 次前往${st.country} · 串联 ${st.stops.length} 座城市`:`${st.stops.length} 座城市 · 慢节奏深度串联`;
  body+=t(124,1358,foot,{size:32,minSize:30,color:p.muted,width:952});
  return body;
}

function heroAtlas(model,page,p,d,assets,id){
  const {t,line,rect}=d,tm=model.travelMetrics||{};
  let body=t(600,188,`${model.year} 全球航线主图`,{size:26,minSize:25,font:p.mono,color:p.gold,weight:700,anchor:'middle',spacing:2.5});
  body+=t(600,276,`从${model.base?.name||'基地'}出发，连结世界`,{size:64,minSize:50,weight:700,anchor:'middle',width:1040});

  const markers=[];
  if(validPoint([model.base?.lat,model.base?.lon]))markers.push({name:model.base.name,lat:model.base.lat,lon:model.base.lon,home:true});
  if(validPoint([model.farthest?.lat,model.farthest?.lon]))markers.push({name:model.farthest.name,lat:model.farthest.lat,lon:model.farthest.lon,accent:true});
  for(const c of (model.newCities||[]).slice(0,5)){
    if(validPoint([c.lat,c.lon])&&!markers.some(m=>m.name===c.name))markers.push({name:c.name,lat:c.lat,lon:c.lon,accent:true});
  }
  const hasFarthestBanner=Boolean(model.farthest?.name&&known(model.farthest?.km));
  const mapH=hasFarthestBanner?724:800;
  body+=renderProjectedMap({flights:model.flights||[],markers,world:assets.world,p,x:76,y:332,w:1048,h:mapH,id:id+'-hero',darkPlate:true,labelSize:28});

  if(hasFarthestBanner){
    body+=rect(76,1078,1048,80,'rgba(232,133,86,0.12)',`rx="14" stroke="rgba(232,133,86,0.45)" stroke-width="1.4"`);
    const leftText=`年度最远 · ${model.farthest.name} ${fmt(model.farthest.km)} km`;
    body+=t(110,1129,leftText,{size:31,minSize:26,weight:700,color:p.ink,width:580});
    const rightText=model.newCountries?.length
      ?`新点亮 · ${model.newCountries.join(' · ')}`
      :`绕赤道 ${((tm.totalKm||tm.flightKm||0)/40075).toFixed(2)} 圈`;
    body+=t(1090,1128,rightText,{size:28,minSize:25,weight:700,color:p.accent,anchor:'end',width:400});
  }

  body+=line('M84 1188 H1116',p.frame,1.5);
  const cols=[
    {val:fmt(tm.countries||0),label:'足迹国家与地区',col:p.gold},
    {val:fmt(tm.flightCount||0),label:'全年飞行航段',col:p.ink},
    {val:fmt(tm.cities||0),label:'地面到访城市',col:p.accent},
  ];
  cols.forEach((c,i)=>{
    const cx=256+i*344;
    if(i>0)body+=line(`M${cx-172} 1222 V1390`,p.frame,1.3);
    body+=t(cx,1314,c.val,{size:92,font:p.number,color:c.col,anchor:'middle'});
    body+=t(cx,1380,c.label,{size:33,minSize:30,color:p.muted,weight:600,anchor:'middle'});
  });
  return body;
}

function longHaul(model,page,p,d,assets,id){
  const {t,rect,pill}=d,lh=model.highlights?.longHaul;
  if(!lh)return farthest(model,page,p,d,assets,id);
  let body=pill(84,154,`年度最远 · ${fmt(lh.farthest?.km||0)} KM`);
  body+=t(84,294,lh.title,{size:64,minSize:50,weight:700,width:1032});

  const markers=lh.trips.map(tr=>({name:tr.city,lat:tr.lat,lon:tr.lon,accent:tr.city===lh.farthest?.name||tr.isNewCountry}));
  body+=renderProjectedMap({markers,world:assets.world,p,x:84,y:342,w:1032,h:422,id:id+'-lh',darkPlate:false,labelSize:28});

  lh.trips.slice(0,3).forEach((tr,i)=>{
    const y=798+i*206;
    const isFar=tr.city===lh.farthest?.name||tr.isNewCountry;
    body+=rect(84,y,1032,184,p.panel,`rx="16" stroke="${isFar?p.accent:p.panelStroke}" stroke-width="${isFar?2:1.4}"`);
    const meta=`${fmtShort(tr.from)} — ${fmtShort(tr.to)}  ·  ${fmt(tr.km)} KM${tr.isNewCountry?`  ·  新点亮${tr.country}`:''}`;
    body+=t(120,y+62,meta,{size:27,minSize:25,font:p.mono,color:isFar?p.accent:p.muted,weight:700,width:760});
    body+=t(120,y+134,tr.name,{size:42,minSize:33,weight:700,width:740});
    body+=t(1080,y+128,tr.city===lh.farthest?.name?'年度最远':`${tr.days} 天`,{size:34,minSize:30,font:p.sans,weight:700,color:isFar?p.accent:p.muted,anchor:'end'});
  });
  return body;
}

// Plan A Slot #6 (Light): Dedicated Cloud & On-Road GitHub Synergy Card
function githubRoad(model,page,p,d){
  const {t,line,rect,pill}=d,g=model.github||{},span=g.activeSpan,road=g.onRoad;
  const pillLabel=road?.flightDays?`云端与在途 · ${road.activeFlightDays}/${road.flightDays} 飞行日在线`:'云端与在途同频';
  let body=pill(84,154,pillLabel);
  body+=t(84,288,'万里航程之上，代码从未断火',{size:62,minSize:50,weight:700,width:1032});

  // Card 1: Annual Commits + On-Road Telemetry Strip (y=332..736, h=404)
  body+=rect(84,332,1032,404,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
  body+=`<text x="122" y="460" fill="${p.ink}" font-family="${p.number}" font-size="108">${esc(fmt(g.commitContributions||0))}<tspan dx="14" font-family="${p.body}" font-size="34" font-weight="700" fill="${p.muted}">次提交</tspan></text>`;
  body+=line('M664 368 V474',p.frame,1.3);
  body+=t(692,420,`${fmt(g.repositoriesWithCommits||0)} 活跃仓`,{size:48,minSize:34,font:p.number,color:p.accent,width:386});
  const repoSub=known(g.newRepositories)?`年内新建 ${fmt(g.newRepositories)} 仓 · 全口径 ${fmt(g.totalContributions||g.commitContributions||0)}`:`全口径 ${fmt(g.totalContributions||g.commitContributions||0)} 次贡献`;
  body+=t(692,468,repoSub,{size:27,minSize:25,color:p.muted,weight:600,width:386});
  body+=line('M122 504 H1078',p.frame,1.3);

  const rCols=[
    road?.flightDays
      ?{val:`${road.activeFlightDays}/${road.flightDays}`,label:'飞行日 100% 在线',col:p.accent}
      :{val:`${fmt(g.activeDays||0)} 天`,label:'活跃贡献日',col:p.accent},
    span
      ?{val:`${span.activeDays}/${span.spanDays}`,label:`自 ${fmtShort(span.from)} 在线天数`,col:p.ink}
      :{val:`${fmt(g.longestStreakDays||0)} 天`,label:'最长连续活跃',col:p.ink},
    g.peakDay
      ?{val:fmt(g.peakDay.contributions),label:`${fmtShort(g.peakDay.date)} 单日最高峰`,col:p.gold}
      :{val:fmt(g.pullRequests||0),label:'Pull Requests',col:p.gold},
  ];
  rCols.forEach((c,i)=>{
    const cx=122+i*326;
    if(i>0)body+=line(`M${cx-24} 540 V696`,p.frame,1.2);
    body+=t(cx,624,c.val,{size:66,minSize:44,font:p.number,color:c.col,width:288});
    body+=t(cx,684,c.label,{size:29,minSize:26,color:p.muted,weight:600,width:288});
  });

  // Card 2: The Single Pause Day Callout (y=760..1030, h=270)
  if(span?.pauseDate){
    body+=rect(84,760,1032,270,'rgba(200,83,47,0.08)',`rx="18" stroke="rgba(200,83,47,0.38)" stroke-width="1.5"`);
    body+=t(124,818,`THE ONLY PAUSE  ·  ${span.pauseDate}`,{size:25,minSize:25,font:p.mono,color:p.accent,weight:700,spacing:1.6});
    const pauseTitle=span.pausePlace?`在${span.pausePlace}合上电脑的一天`:'全年远征里唯一合上电脑的一天';
    body+=t(124,892,pauseTitle,{size:40,minSize:33,weight:700,color:p.ink,width:952});
    const pauseDesc=`${fmt(g.longestStreakDays||216)} 天连击唯一留白，次日续接 ${fmt(span.currentStreakDays||60)} 天冲刺。`;
    body+=t(124,964,pauseDesc,{size:31,minSize:27,color:p.muted,weight:600,width:952});
  }

  // Card 3: Dark Travel-Born Repositories Card (y=1054..1426, h=372)
  const card3Y=span?.pauseDate?1054:768;
  const card3H=1426-card3Y;
  body+=rect(84,card3Y,1032,card3H,'#101B29','rx="18"');
  const bornTitle=model.privacy==='share'?'旅途催生项目':'BORN ON THE ROAD  ·  旅途催生仓库';
  body+=t(124,card3Y+60,bornTitle,{size:25,minSize:25,font:/[\u4e00-\u9fff]/.test(bornTitle)&&model.privacy==='share'?p.sans:p.mono,color:'#D4AF7A',weight:700,spacing:1.6});
  const born=(g.bornOnRoad?.length?g.bornOnRoad:(g.topRepositories||[]).map(r=>({date:r.createdAt,name:r.name,context:`${fmt(r.commits)} 次提交`})))
    .slice(0,3);
  born.forEach((r,i)=>{
    const ry=card3Y+142+i*80;
    const isCjkName=/[\u4e00-\u9fff]/.test(r.name);
    body+=t(124,ry,fmtShort(r.date),{size:28,minSize:25,font:p.mono,color:'#E88556',weight:700});
    body+=t(244,ry,r.name,{size:32,minSize:27,font:isCjkName?p.sans:p.mono,color:'#F4EFE6',weight:700,width:410});
    body+=t(1076,ry,r.context,{size:30,minSize:26,color:'#9AB0C2',anchor:'end',width:390});
  });
  return body;
}

function sameDay(model,page,p,d){
  const {t,line,rect,pill}=d,sd=model.highlights?.sameDay;
  if(!sd?.trips?.length)return duration(model,page,p,d);
  const cross=Boolean(sd.crossProvince);
  const dualMode=sd.flightCount>0&&sd.railCount>0;
  let body=pill(84,154,dualMode?'跨省特种兵时刻 · 航空 × 高铁':'年度特种兵时刻');
  const cnNum=['','一','二','三','四','五','六','七','八','九','十'][sd.count]||String(sd.count);
  body+=t(84,290,`${cnNum}次${cross?'跨省':''}极限当日归`,{size:64,minSize:50,weight:700,width:1032});
  const subText=dualMode
    ?`${sd.flightCount} 次航空 + ${sd.railCount} 次高铁 · 清晨出发、同夜落回${model.base?.name||'基地'}`
    :`清晨出发、同一天落回${model.base?.name||'基地'}的跨城往返`;
  body+=t(84,358,subText,{size:33,minSize:29,color:p.muted,width:1032});

  const shown=sd.trips.slice(0,8);
  const compact=shown.length>=6;
  const gap=compact?12:18;
  const availH=850;
  const rowH=Math.min(184,Math.floor((availH-(shown.length-1)*gap)/Math.max(1,shown.length)));
  shown.forEach((tr,i)=>{
    const y=400+i*(rowH+gap);
    const hi=tr.isLongest;
    const fill=hi?'rgba(232,133,86,0.16)':p.panel;
    const stroke=hi?'rgba(232,133,86,0.58)':p.panelStroke;
    body+=rect(84,y,1032,rowH,fill,`rx="15" stroke="${stroke}" stroke-width="1.5"`);
    if(compact){
      const midY=y+rowH*0.62;
      body+=t(118,midY,fmtShort(tr.date),{size:30,minSize:26,font:p.mono,color:hi?p.accent:p.gold,weight:700});
      body+=t(252,midY,tr.city,{size:39,minSize:32,weight:700,width:170});
      const modeBadge=[
        tr.mode||'航空',
        hi?'单日最远':(tr.isNewCity?'新点亮':''),
      ].filter(Boolean).join(' · ');
      body+=t(448,midY,modeBadge,{size:28,minSize:25,color:hi?p.accent:tr.isNewCity?p.gold:p.muted,weight:700,width:380});
      body+=t(1082,midY,`${fmt(tr.km)} km`,{size:40,minSize:32,font:p.number,color:hi?p.accent:p.ink,anchor:'end'});
    }else{
      body+=t(120,y+rowH*0.58,tr.date.replace(/-/g,'.'),{size:30,minSize:26,font:p.mono,color:hi?p.accent:p.gold,weight:700});
      body+=t(368,y+rowH*0.46,tr.city,{size:44,minSize:36,weight:700,width:380});
      const tagText=hi?'全年最长单日往返':`${tr.mode||'航空'} · ${model.base?.name||'基地'} ⇄ ${tr.city}`;
      body+=t(368,y+rowH*0.78,tagText,{size:30,minSize:27,color:p.muted,width:430});
      body+=t(1080,y+rowH*0.58,`${fmt(tr.km)} km`,{size:48,minSize:36,font:p.number,color:hi?p.accent:p.ink,anchor:'end'});
    }
  });

  body+=line('M84 1284 H1116',p.frame,1.5);
  body+=t(84,1380,`${sd.count} 次${cross?'跨省':''}当日往返累计`,{size:35,minSize:31,color:p.muted,weight:600});
  body+=t(1116,1388,`${fmt(sd.totalKm)} km`,{size:76,font:p.number,color:p.gold,anchor:'end'});
  return body;
}

// Plan A Slot #8 (Light): One-Person Lab Energy Pulse (Grid kWh × Silicon Tokens, ZERO currency)
function energyAi(model,page,p,d){
  const {t,line,rect,pill}=d,e=model.energy,a=model.ai||{},g=model.github||{};
  if(!e)return creationAi(model,page,p,d);

  let body=pill(84,154,'物理瓦特 × 硅基比特');
  body+=t(84,288,'一人实验室的能量脉搏',{size:62,minSize:50,weight:700,width:1032});

  // Top Dual-Hero Telemetry Plate (y=332..648, h=316, Dark #101B29)
  body+=rect(84,332,1032,316,'#101B29','rx="18"');
  body+=t(124,388,'GRID POWER · 南网年度电量',{size:25,minSize:25,font:p.mono,color:'#D4AF7A',weight:700,spacing:1.2,width:440});
  body+=`<text x="124" y="514" fill="#F4EFE6" font-family="${p.number}" font-size="104">${esc(e.displayWanDu)}<tspan dx="14" font-family="${p.body}" font-size="34" font-weight="700" fill="#D4AF7A">万度</tspan></text>`;
  const pwrSub=[
    `全年 ${fmt(Math.round(e.totalKwh))} 度`,
    typeof e.yoyPercent==='number'?`同比 ${e.yoyPercent>=0?'+':''}${e.yoyPercent.toFixed(1)}%`:'',
  ].filter(Boolean).join(' · ');
  body+=t(124,592,pwrSub,{size:28,minSize:25,color:'#9AB0C2',weight:600,width:440});

  body+=line('M596 372 V608','rgba(212,175,122,0.24)',1.4);

  body+=t(632,388,'TOKSCALE · 全栈智能体协同',{size:25,minSize:25,font:p.mono,color:'#D4AF7A',weight:700,spacing:1.2,width:448});
  const aiVal=a.totalTokens>=1e8?fmt(Math.round(a.totalTokens/1e8)):fmt(a.totalTokens||0);
  const aiUnit=a.totalTokens>=1e8?'亿':'Token';
  body+=`<text x="632" y="514" fill="#E88556" font-family="${p.number}" font-size="104">${esc(aiVal)}<tspan dx="14" font-family="${p.body}" font-size="34" font-weight="700" fill="#D4AF7A">${esc(aiUnit)}</tspan></text>`;
  const tokSub=[
    known(a.sessionCount)?`${fmt(a.sessionCount)} 次会话`:'',
    known(a.cacheReadPercent)?`${a.cacheReadPercent}% 缓存复用`:'',
  ].filter(Boolean).join(' · ')||'多节点全栈智能体会话';
  body+=t(632,592,tokSub,{size:28,minSize:25,color:'#9AB0C2',weight:600,width:448});

  // Bottom December Daily Power & Commit Pulse Card (y=676..1424, h=748)
  body+=rect(84,676,1032,748,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
  const daily=Array.isArray(e.decemberDaily)&&e.decemberDaily.length>=7?e.decemberDaily:null;
  if(daily){
    body+=t(124,738,'12 月日用电与算力冲刺曲线',{size:38,minSize:32,weight:700,width:640});
    body+=t(1076,736,'单位：度/日 (kWh)',{size:25,minSize:25,font:p.mono,color:p.muted,weight:600,anchor:'end'});

    const n=daily.length;
    const maxV=Math.max(90,...daily);
    const plotX=128,plotW=944,baseY=1132,maxH=268;
    const step=plotW/n,barW=Math.max(12,Math.min(24,Math.floor(step*0.68)));
    const peakVal=Math.max(...daily),peakIdx=daily.indexOf(peakVal);

    // Away window indices (default 12.11..12.19 -> indices 10..18)
    const awayStart=e.awayWindow?.from&&/^\d{4}-12-(\d{2})$/.test(e.awayWindow.from)?Number(e.awayWindow.from.slice(8,10))-1:10;
    const awayEnd=e.awayWindow?.to&&/^\d{4}-12-(\d{2})$/.test(e.awayWindow.to)?Number(e.awayWindow.to.slice(8,10))-1:18;

    body+=line(`M124 ${baseY} H1076`,p.frame,1.4);
    daily.forEach((v,i)=>{
      const bx=plotX+i*step+(step-barW)/2;
      const bh=v>0?Math.max(10,Math.round((v/maxV)*maxH)):4,by=baseY-bh;
      const isAway=i>=awayStart&&i<=awayEnd;
      const isSprint=i===peakIdx||v>=60;
      const col=isSprint?p.accent:isAway?'rgba(154,118,67,0.42)':p.ink;
      body+=rect(bx,by,barW,bh,col,`rx="5" opacity="${isSprint||isAway?1:0.82}"`);
    });

    // Heartbeat dashed line across away window
    if(e.awayWindow&&awayEnd>=awayStart&&awayEnd<n){
      const hbY=baseY-Math.round((e.awayWindow.avgKwh/maxV)*maxH);
      const ax1=plotX+awayStart*step,ax2=plotX+(awayEnd+1)*step;
      body+=line(`M${ax1.toFixed(1)} ${hbY} H${ax2.toFixed(1)}`,p.gold,2,'stroke-dasharray="5 5"');
      const midAwayX=(ax1+ax2)/2;
      body+=t(midAwayX,982,`${fmtShort(e.awayWindow.from)}—${e.awayWindow.to.slice(8,10)} 离家差旅`,{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,anchor:'middle'});
      body+=t(midAwayX,1022,`${e.awayWindow.avgKwh.toFixed(1)} 度/日 数字心跳`,{size:27,minSize:25,color:p.gold,weight:700,anchor:'middle'});
    }

    // Peak callout above peak bar
    const peakCx=Math.min(930,Math.max(270,plotX+peakIdx*step+step/2));
    const peakDateStr=e.peakDay?.date?fmtShort(e.peakDay.date):`12.${String(peakIdx+1).padStart(2,'0')}`;
    const peakKwhStr=(e.peakDay?.kwh??peakVal).toFixed(1);
    body+=t(peakCx,824,`${peakDateStr} 返穗峰值 ${peakKwhStr} 度`,{size:27,minSize:25,color:p.accent,weight:700,anchor:'middle'});

    // Well-spaced X-axis ticks (>= 240px apart)
    const tickIndices=[0,awayStart>=4?awayStart:9,peakIdx,n-1]
      .filter((idx,pos,arr)=>idx>=0&&idx<n&&arr.indexOf(idx)===pos);
    let lastTickX=-999;
    for(const idx of tickIndices){
      const tx=plotX+idx*step+step/2;
      if(tx-lastTickX<140)continue;
      lastTickX=tx;
      const isPk=idx===peakIdx;
      body+=t(tx,baseY+44,`12.${String(idx+1).padStart(2,'0')}`,{size:25,minSize:25,font:p.mono,color:isPk?p.accent:p.muted,weight:isPk?700:600,anchor:'middle'});
    }

    body+=line('M124 1214 H1076',p.frame,1.3);
    const awayAvg=e.awayWindow?e.awayWindow.avgKwh.toFixed(1):'17.0';
    const nextCommits=e.peakDay?.nextDayCommits||g.peakDay?.contributions||1061;
    body+=t(124,1282,`离家 9 天维持 ${awayAvg} 度/日无人值守底座心跳；返穗即算力全开`,{size:31,minSize:27,color:p.ink,weight:600,width:952});
    body+=t(124,1354,`${peakDateStr} 冲上 ${peakKwhStr} 度冬日峰值 → 次日爆发 ${fmt(nextCommits)} 次提交全年最高峰`,{size:31,minSize:27,color:p.accent,weight:700,width:952});
  }else if(Array.isArray(e.monthlyKwh)&&e.monthlyKwh.length===12){
    body+=t(124,742,'逐月算力与家庭用电节律',{size:38,weight:700});
    const maxM=Math.max(1,...e.monthlyKwh),peakM=e.monthlyKwh.indexOf(maxM);
    const baseY=1246,maxH=380;
    body+=line(`M124 ${baseY} H1076`,p.frame,1.4);
    e.monthlyKwh.forEach((v,i)=>{
      const bx=134+i*79,bh=Math.max(16,Math.round((v/maxM)*maxH)),by=baseY-bh;
      const isPk=i===peakM;
      body+=rect(bx,by,48,bh,isPk?p.accent:p.ink,'rx="7"');
      body+=t(bx+24,baseY+48,`${i+1}月`,{size:25,minSize:25,color:isPk?p.accent:p.muted,weight:700,anchor:'middle'});
    });
    body+=t(124,1362,`全年累计用电 ${e.displayWanDu} 万度，持续驱动本地集群与多智能体研发闭环。`,{size:31,minSize:27,color:p.muted,weight:600,width:952});
  }
  return body;
}

function creationAi(model,page,p,d){
  const {t,line,rect,pill}=d,g=model.github||{},a=model.ai||{},span=g.activeSpan,road=g.onRoad;
  const hasMonthly=Array.isArray(g.monthlyContributions)&&g.monthlyContributions.length===12;
  const hasStories=Boolean(span||road||g.bornOnRoad?.length);

  if(!hasMonthly&&!hasStories){
    let body=pill(84,154,'落地之外 · 创造的密度');
    body+=t(84,294,'把想法写进现实',{size:64,weight:700,width:1032});
    body+=rect(84,356,1032,530,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(126,422,'GITHUB CONTRIBUTIONS',{size:25,minSize:25,font:p.mono,color:p.muted,weight:700,spacing:2});
    body+=`<text x="126" y="566" fill="${p.ink}" font-family="${p.number}" font-size="128">${esc(fmt(g.commitContributions||0))}<tspan dx="18" font-family="${p.body}" font-size="38" font-weight="700" fill="${p.muted}">次提交</tspan></text>`;
    body+=line('M126 626 H1074',p.frame,1.3);
    const gCols=[
      {val:`${fmt(g.activeDays||0)} 天`,label:'活跃贡献日',col:p.ink},
      {val:`${fmt(g.longestStreakDays||0)} 天`,label:'最长连击',col:p.accent},
      {val:`${fmt(g.repositoriesWithCommits||0)} 仓`,label:'持续演进',col:p.ink},
    ];
    gCols.forEach((c,i)=>{
      const cx=126+i*320;
      body+=t(cx,726,c.val,{size:62,font:p.number,color:c.col,width:290});
      body+=t(cx,786,c.label,{size:31,minSize:29,color:p.muted,weight:600});
    });
    const streakPct=Math.min(100,Math.max(4,((g.longestStreakDays||0)/365)*100));
    body+=rect(126,834,948,18,p.frame,'rx="9"');
    body+=rect(126,834,948*(streakPct/100),18,p.accent,'rx="9"');
    body+=rect(84,926,1032,486,'#101B29','rx="18"');
    body+=t(126,998,'TOKSCALE · AI 协同',{size:26,minSize:25,font:p.mono,color:'#D4AF7A',weight:700,spacing:2});
    const aiSec=model.sections.find(s=>s.id==='ai');
    const aiVal=aiSec?.metrics?.[0]?.value||(a.totalTokens>=1e8?fmt(Math.round(a.totalTokens/1e8)):fmt(a.totalTokens||0));
    const aiUnit=aiSec?.metrics?.[0]?.unit||(a.totalTokens>=1e8?'亿 Token':'Token');
    body+=`<text x="126" y="1162" fill="#F4EFE6" font-family="${p.number}" font-size="126">${esc(aiVal)}<tspan dx="18" font-family="${p.body}" font-size="38" font-weight="700" fill="#D4AF7A">${esc(aiUnit)}</tspan></text>`;
    body+=d.rows(126,1268,wrap(`与 AI 并肩完成 ${fmt(g.repositoriesWithCommits||0)} 个仓库的迭代交付，让长上下文成为真正的复利。`,25),{size:33,minSize:30,color:'#9AB0C2',width:948},50);
    return body;
  }

  // Mobile-First v3 Two-Card Creation × Flight Dual-Rhythm Layout
  const pillText=road?.flightDays?`边走边造 · ${road.activeFlightDays}/${road.flightDays} 飞行日在线`:(span?.pauseDate?`边走边造 · ${span.spanDays} 天仅 1 天留白`:'边走边造 · 创造与飞行双节律');
  let body=pill(84,154,pillText);
  body+=t(84,288,'把想法写进现实',{size:64,minSize:52,weight:700,width:1032});

  // Card 1: GitHub Headline + 12-Month Dual-Rhythm Chart (y=330..954, h=624)
  body+=rect(84,330,1032,624,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
  body+=`<text x="122" y="454" fill="${p.ink}" font-family="${p.number}" font-size="108">${esc(fmt(g.commitContributions||0))}<tspan dx="14" font-family="${p.body}" font-size="34" font-weight="700" fill="${p.muted}">次提交</tspan></text>`;
  const miniCols=[
    {val:`${fmt(g.longestStreakDays||0)} 天`,label:'最长连击',col:p.accent},
    {val:`${fmt(g.repositoriesWithCommits||0)} 仓`,label:'活跃演进',col:p.gold},
  ];
  miniCols.forEach((mc,i)=>{
    const mx=690+i*204;
    body+=line(`M${mx-22} 370 V470`,p.frame,1.3);
    body+=t(mx,422,mc.val,{size:48,font:p.number,color:mc.col,width:176});
    body+=t(mx,466,mc.label,{size:28,minSize:26,color:p.muted,weight:600,width:176});
  });
  body+=line('M122 496 H1078',p.frame,1.3);

  if(hasMonthly){
    const ghMonths=g.monthlyContributions;
    const flMonths=monthlyFlightsForModel(model);
    const maxGh=Math.max(1,...ghMonths),peakGhIdx=ghMonths.indexOf(maxGh);
    const maxFl=Math.max(0,...flMonths),peakFlIdx=flMonths.indexOf(maxFl);
    const subtitleParts=[
      `${peakGhIdx+1}月 ${fmtCompactCount(maxGh)}`,
      maxFl>0?`${peakFlIdx+1}月 ${maxFl}飞`:'',
    ].filter(Boolean).join(' · ');
    body+=t(122,550,'创造 × 飞行逐月双节律',{size:34,minSize:30,weight:700});
    body+=t(1078,550,subtitleParts,{size:27,minSize:25,color:p.accent,weight:700,anchor:'end'});

    const baseY=748,maxH=146;
    body+=line(`M122 ${baseY} H1078`,p.frame,1.4);
    ghMonths.forEach((v,i)=>{
      const bx=130+i*80,cx=bx+23;
      const bh=v>0?Math.max(14,Math.round((v/maxGh)*maxH)):5,by=baseY-bh;
      const isPeak=v>0&&v===maxGh;
      body+=rect(bx,by,46,bh,isPeak?p.accent:v>0?p.ink:p.frame,'rx="7"');
      if(v>0)body+=t(cx,by-10,fmtCompactCount(v),{size:25,minSize:25,font:p.sans,weight:700,color:isPeak?p.accent:p.ink,anchor:'middle'});
      const fl=flMonths[i]||0;
      if(fl>0){
        const isFlPeak=fl===maxFl&&maxFl>0;
        body+=t(cx,baseY+40,`${fl}飞`,{size:25,minSize:25,font:p.sans,weight:700,color:isFlPeak?p.accent:p.gold,anchor:'middle'});
      }else{
        body+=t(cx,baseY+40,'·',{size:26,minSize:25,color:p.muted,anchor:'middle',opacity:0.5});
      }
      body+=t(cx,baseY+82,`${i+1}月`,{size:25,minSize:25,color:p.muted,weight:600,anchor:'middle'});
    });
  }

  const shortPause=span?.pausePlace?span.pausePlace.replace(/^成都熊猫基地与/,'').split(' · ')[0]:'';
  const spanSummary=span
    ?(span.pauseDate
      ?`${fmtShort(span.from)} 起 ${span.activeDays}/${span.spanDays} 天在线 · 仅 ${fmtShort(span.pauseDate)} ${shortPause||'旅途'}留白 1 天`
      :`${fmtShort(span.from)} 起 ${span.activeDays}/${span.spanDays} 天连续在线 · 全口径 ${fmt(g.totalContributions||g.commitContributions||0)} 贡献`)
    :`全年 ${fmt(g.activeDays||0)} 个活跃日 · 全口径 ${fmt(g.totalContributions||g.commitContributions||0)} 次贡献`;
  body+=line('M122 864 H1078',p.frame,1.2);
  body+=t(122,918,spanSummary,{size:31,minSize:29,color:p.muted,weight:600,width:956});

  // Card 2: Dark AI Collaboration & Travel-Born Repositories Card (y=982..1438, h=456)
  body+=rect(84,982,1032,456,'#101B29','rx="18"');
  const aiEyebrow=known(a.cacheReadPercent)?`TOKSCALE · ${a.cacheReadPercent}% 缓存复利`:'TOKSCALE · AI 协同';
  body+=t(124,1048,aiEyebrow,{size:26,minSize:25,font:p.mono,color:'#D4AF7A',weight:700,spacing:1.8});
  const aiSec=model.sections.find(s=>s.id==='ai');
  const aiVal=aiSec?.metrics?.[0]?.value||(a.totalTokens>=1e8?fmt(Math.round(a.totalTokens/1e8)):fmt(a.totalTokens||0));
  const aiUnit=aiSec?.metrics?.[0]?.unit||(a.totalTokens>=1e8?'亿 Token':'Token');
  body+=`<text x="124" y="1182" fill="#F4EFE6" font-family="${p.number}" font-size="118">${esc(aiVal)}<tspan dx="18" font-family="${p.body}" font-size="38" font-weight="700" fill="#D4AF7A">${esc(aiUnit)}</tspan></text>`;
  body+=line('M124 1228 H1076','rgba(212,175,122,0.22)',1.3);

  const line1=known(a.sessionCount)
    ?`${fmt(a.sessionCount)} 次会话 · 并肩驱动 ${fmt(g.repositoriesWithCommits||0)} 个活跃仓库交付`
    :`与 AI 并肩驱动 ${fmt(g.repositoriesWithCommits||0)} 个活跃仓库高频演进`;
  body+=t(124,1298,line1,{size:33,minSize:30,color:'#D4AF7A',weight:600,width:952});

  const line2=g.bornOnRoad?.length
    ?`旅途催生：${g.bornOnRoad.slice(0,3).map(r=>r.name).join(' · ')}`
    :g.topRepositories?.length
      ?`主力引擎：${g.topRepositories.slice(0,3).map(r=>r.name).join(' · ')}`
      :'把旅途灵感与实验室构想全部写进现实。';
  body+=t(124,1372,line2,{size:31,minSize:28,color:'#9AB0C2',width:952});
  return body;
}

function horizons(model,page,p,d){
  const {t,line,rect,pill}=d,hz=model.highlights?.horizons||{newCountries:[],newCities:[]};
  const nc=hz.newCountries||[],cities=hz.newCities||[];
  let body=pill(84,154,`${model.year} 新点亮版图`);
  const headline=nc.length?`${nc.length} 个新国家 · ${cities.length} 座新城市`:`${cities.length} 座首次点亮城市`;
  body+=t(84,292,headline,{size:64,minSize:50,weight:700,width:1032});
  body+=t(84,362,cities.length?`从 ${fmtShort(cities[0].date)} 的${cities[0].name}，到 ${fmtShort(cities.at(-1).date)} 的${cities.at(-1).name}`:'把这一年，留在自己的坐标里。',{size:34,minSize:30,color:p.muted,width:1032});

  let gridY=410;
  if(nc.length){
    const shownCountries=nc.slice(0,2);
    const cw=(1032-(shownCountries.length-1)*24)/shownCountries.length;
    shownCountries.forEach((c,i)=>{
      const cx=84+i*(cw+24);
      body+=rect(cx,406,cw,180,'rgba(232,133,86,0.12)',`rx="16" stroke="rgba(232,133,86,0.48)" stroke-width="1.5"`);
      body+=t(cx+28,454,`NEW COUNTRY · ${fmtShort(c.firstDate)}`,{size:25,minSize:25,font:p.mono,color:p.accent,weight:700});
      body+=t(cx+28,518,c.country,{size:46,minSize:38,weight:700,width:cw-56});
      body+=t(cx+28,564,c.cities.slice(0,3).join(' · '),{size:30,minSize:27,color:p.muted,width:cw-56});
    });
    gridY=614;
  }

  // Mobile-First Horizontal City Stamp Pills:
  // 3x6 spacious horizontal stamps for <=18 cities; collision-safe 4x5 stamps for 19..24 cities
  const shownCities=cities.slice(0,24);
  const nCities=shownCities.length;
  const cols=nCities<=18?3:4;
  const rowsCount=Math.max(1,Math.ceil(nCities/cols));
  const gapX=cols===3?18:14,gapY=rowsCount<=4?16:12;
  const availH=1210-gridY;
  const cellW=(1032-(cols-1)*gapX)/cols;
  const cellH=Math.min(116,Math.floor((availH-(rowsCount-1)*gapY)/rowsCount));
  const padL=cols===3?26:18,padR=cols===3?24:16;
  const nameMaxW=cols===3?cellW*0.56:cellW*0.47;
  shownCities.forEach((c,i)=>{
    const col=i%cols,row=Math.floor(i/cols);
    const cx=84+col*(cellW+gapX),cy=gridY+row*(cellH+gapY);
    const isLast=i===nCities-1&&nCities>=12;
    const stroke=isLast?p.accent:p.panelStroke;
    body+=rect(cx,cy,cellW,cellH,p.panel,`rx="14" stroke="${stroke}" stroke-opacity="${isLast?0.6:1}" stroke-width="1.3"`);
    body+=t(cx+padL,cy+cellH*0.62,c.name,{size:cols===3?36:30,minSize:26,weight:700,width:nameMaxW});
    body+=t(cx+cellW-padR,cy+cellH*0.61,fmtShort(c.date),{size:cols===3?27:25,minSize:25,font:p.mono,color:isLast?p.accent:p.muted,weight:600,anchor:'end'});
  });

  body+=line('M84 1250 H1116',p.frame,1.5);
  const motto=model.theme==='travel'?'继续出发，把世界连在一起。':model.theme==='creation'?'继续创造，让想法继续生长。':'继续创造，也继续出发。';
  body+=t(600,1342,motto,{size:48,minSize:38,weight:700,anchor:'middle',spacing:3});
  body+=t(600,1404,`${model.year}   ·   SEE YOU ON THE NEXT ROUTE`,{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,anchor:'middle',spacing:2.5});
  return body;
}

// Creation-theme & fallback card renderers (Mobile-First v3)
function github(model,page,p,d){
  const {t,line,rect,pill}=d,g=model.github||{},metrics=page.section.metrics;
  const hasMonthly=Array.isArray(g.monthlyContributions)&&g.monthlyContributions.length===12;
  let body=pill(84,154,'GITHUB CONTRIBUTIONS');
  if(!hasMonthly){
    body+=d.rows(84,300,['把想法','写进现实。'],{size:82,weight:700},108);
    body+=rect(84,510,1032,370,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(600,735,metrics[1].value,{size:210,font:p.number,anchor:'middle',width:920});
    body+=t(600,828,'次提交贡献',{size:42,color:p.muted,anchor:'middle'});
    body+=line('M84 975 H1116',p.frame,1.5);
    body+=t(84,1165,metrics[0].value,{size:148,font:p.number,width:450});
    body+=t(84,1245,'天活跃',{size:38,color:p.muted});
    if(known(g.repositoriesWithCommits)){
      body+=t(680,1165,fmt(g.repositoriesWithCommits),{size:148,font:p.number,color:p.accent,width:430});
      body+=t(680,1245,'个仓库有提交',{size:38,color:p.muted,width:430});
    }
    return body;
  }
  body+=t(84,294,'从破土到爆发的创造曲线',{size:64,minSize:50,weight:700,width:1032});
  body+=`<text x="84" y="472" fill="${p.ink}" font-family="${p.number}" font-size="152">${esc(metrics[1].value)}<tspan dx="18" font-family="${p.body}" font-size="42" font-weight="700" fill="${p.muted}">次提交</tspan></text>`;
  const subParts=[
    known(g.totalContributions)?`全口径 ${fmt(g.totalContributions)} 次贡献`:'',
    g.peakDay?`单日峰值 ${fmt(g.peakDay.contributions)} 次 (${fmtShort(g.peakDay.date)})`:(known(g.pullRequests)?`${fmt(g.pullRequests)} 个 PR`:''),
  ].filter(Boolean).join(' · ');
  if(subParts)body+=t(84,548,subParts,{size:34,minSize:30,color:p.muted,width:1032});
  body+=line('M84 610 H1116',p.frame,1.5);

  const ghMonths=g.monthlyContributions,maxGh=Math.max(1,...ghMonths),peakIdx=ghMonths.indexOf(maxGh);
  body+=t(84,694,'逐月 GitHub 贡献轨迹',{size:40,weight:700});
  body+=t(1116,694,`${peakIdx+1}月峰值 ${fmt(maxGh)}`,{size:32,minSize:28,color:p.accent,weight:700,anchor:'end'});
  const baseY=1268,maxH=450;
  body+=line(`M84 ${baseY} H1116`,p.frame,1.5);
  ghMonths.forEach((v,i)=>{
    const bx=96+i*85,bh=v>0?Math.max(22,Math.round((v/maxGh)*maxH)):8,by=baseY-bh;
    const isPeak=v>0&&v===maxGh;
    body+=rect(bx,by,54,bh,isPeak?p.accent:v>0?p.ink:p.frame,'rx="8"');
    if(v>0)body+=t(bx+27,by-16,fmtCompactCount(v),{size:25,minSize:25,font:p.sans,weight:700,color:isPeak?p.accent:p.ink,anchor:'middle'});
    body+=t(bx+27,baseY+50,`${i+1}月`,{size:26,minSize:25,color:isPeak?p.accent:p.muted,weight:700,anchor:'middle'});
  });
  const activeMonths=ghMonths.filter(v=>v>=1000).length;
  const footNote=activeMonths>=4
    ?`全年 ${activeMonths} 个月贡献破千 · ${fmt(g.activeDays||0)} 个活跃日高频演进`
    :`全年 ${fmt(g.activeDays||0)} 个活跃日 · ${fmt(g.repositoriesWithCommits||0)} 个活跃仓库协同演进`;
  body+=t(84,1398,footNote,{size:32,minSize:30,color:p.muted,weight:600,width:1032});
  return body;
}

function rhythm(model,page,p,d){
  const {t,line,rect,pill}=d,days=model.github.longestStreakDays,span=model.github.activeSpan;
  const pureCreation=model.theme==='creation';
  let body=pill(84,154,'CONSISTENCY');
  if(!span){
    body+=d.rows(84,300,['把持续','变成习惯。'],{size:82,weight:700},108);
    body+=t(84,820,fmt(days),{size:310,font:p.number,color:p.accent,width:840});
    body+=t(1116,810,'天',{size:68,anchor:'end',color:p.muted});
    body+=t(84,920,'最长连续活跃',{size:44,weight:600});
    const pct=Math.min(100,Math.max(4,(days/365)*100));
    body+=rect(84,1040,1032,26,p.frame,'rx="13"');
    body+=rect(84,1040,1032*(pct/100),26,p.accent,'rx="13"');
    body+=line('M84 1240 H1116',p.frame,1.5);
    body+=t(84,1330,`${Math.floor(days/7)} 周${days%7?`又 ${days%7} 天`:''}`,{size:40,color:p.muted});
    body+=t(1116,1330,`${days} / 365 DAYS`,{size:28,minSize:25,font:p.mono,color:p.muted,anchor:'end'});
    return body;
  }
  const ratePct=((span.activeDays/Math.max(1,span.spanDays))*100).toFixed(1);
  body+=t(84,294,`${span.spanDays} 天里，只留白了 ${Math.max(0,span.spanDays-span.activeDays)} 天`,{size:64,minSize:50,weight:700,width:1032});
  body+=t(84,368,`自 ${fmtShort(span.from)} 至 ${fmtShort(span.to)}，区间在线率达 ${ratePct}%`,{size:34,minSize:31,color:p.muted,width:1032});
  body+=t(84,634,fmt(days),{size:240,font:p.number,color:p.accent,width:760});
  const streakSub=pureCreation
    ?`天最长连续构建（逾 ${Math.floor(days/30)} 个月零中断交付）`
    :'天最长连续活跃（横跨春夏秋与跨洲远行）';
  body+=t(84,764,streakSub,{size:36,minSize:32,weight:700,width:1032});

  const barX=84,barY=858,barW=1032,barH=34;
  const s1W=Math.round(barW*(days/Math.max(1,span.spanDays)));
  const gapW=18;
  const s2W=Math.max(28,barW-s1W-gapW);
  body+=rect(barX,barY,s1W,barH,p.accent,'rx="11"');
  body+=rect(barX+s1W+5,barY-6,8,barH+12,p.gold,'rx="4"');
  body+=rect(barX+s1W+gapW,barY,s2W,barH,p.ink,'rx="11"');
  body+=t(barX,barY+76,`${days} 天连击`,{size:30,minSize:27,color:p.accent,weight:700});
  if(span.pauseDate)body+=t(Math.min(980,Math.max(220,barX+s1W+9)),barY-22,`唯一休整 ${fmtShort(span.pauseDate)}`,{size:27,minSize:25,color:p.gold,weight:700,anchor:'middle'});
  if(span.currentStreakDays)body+=t(1116,barY+76,`续接 ${span.currentStreakDays} 天`,{size:30,minSize:27,color:p.ink,weight:700,anchor:'end'});

  if(span.pauseDate){
    body+=rect(84,1004,1032,356,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(124,1072,`THE SINGLE PAUSE DAY  ·  ${span.pauseDate}`,{size:26,minSize:25,font:p.mono,color:p.gold,weight:700,spacing:1.8});
    const pauseHeadline=pureCreation
      ?'唯一合上电脑休整的一天'
      :(span.pausePlace?`在 ${span.pausePlace} 合上电脑的一天`:'唯一合上电脑的一天');
    body+=t(124,1152,pauseHeadline,{size:42,minSize:35,weight:700,width:952});
    const pauseBody=pureCreation
      ?`连续 ${days} 天交付后仅休整 1 天，次日即续接 ${span.currentStreakDays||0} 天连击。`
      :'跨洲时差与万里连飞都未曾断火，唯独把这一天留给了现场。';
    body+=d.rows(124,1228,wrap(pauseBody,27).slice(0,2),{size:33,minSize:30,color:p.muted,width:952},50);
  }
  return body;
}

function ai(model,page,p,d){
  const {t,line,rect,pill}=d,metric=page.section.metrics[0],a=model.ai||{};
  const hasDetail=known(a.sessionCount)||known(a.outputTokens)||known(a.globalRank);
  let body=pill(84,154,'TOKSCALE · AI COLLABORATION');
  if(!hasDetail){
    body+=t(84,455,metric.value,{size:220,font:p.number,width:1032});
    body+=t(84,558,metric.unit,{size:54,color:p.accent,weight:600});
    body+=rect(84,680,1032,250,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(126,778,'与 AI 一起',{size:62,weight:700});
    body+=t(126,862,'让想法在长上下文里持续向前。',{size:36,color:p.muted,width:948});
    return body;
  }
  body+=t(84,294,'与长上下文并肩构建',{size:64,minSize:50,weight:700,width:1032});
  body+=`<text x="84" y="478" fill="${p.ink}" font-family="${p.number}" font-size="172">${esc(metric.value)}<tspan dx="20" font-family="${p.body}" font-size="46" font-weight="700" fill="${p.accent}">${esc(metric.unit)}</tspan></text>`;
  const subParts=[
    known(a.activeDays)?`全年 ${fmt(a.activeDays)} 天协同`:'',
    known(a.sessionCount)&&a.sessionCount>0?`场均调动 ${fmt(Math.round(a.totalTokens/a.sessionCount/1e4))} 万 Token`:'',
  ].filter(Boolean).join(' · ');
  if(subParts)body+=t(84,578,subParts,{size:34,minSize:31,color:p.muted,width:1032});

  // 3-Column Tokscale KPI strip
  body+=line('M84 632 H1116',p.frame,1.5);
  const outReason=(a.outputTokens||0)+(a.reasoningTokens||0);
  const kpiCols=[
    known(a.sessionCount)?{val:fmt(a.sessionCount),label:'次协作会话',col:p.ink}:{val:fmt(a.activeDays||0),label:'天协同在线',col:p.ink},
    outReason>0?{val:`${(outReason/1e8).toFixed(1)} 亿`,label:'输出与推理',col:p.ink}:{val:`${a.cacheReadPercent||0}%`,label:'缓存复用率',col:p.ink},
    known(a.globalRank)?{val:`#${a.globalRank}`,label:'全球排名',col:p.accent}:{val:`${a.cacheReadPercent||0}%`,label:'缓存命中率',col:p.accent},
  ];
  kpiCols.forEach((c,i)=>{
    const cx=84+i*352;
    if(i>0)body+=line(`M${cx-24} 668 V842`,p.frame,1.3);
    body+=t(cx,768,c.val,{size:84,font:p.number,color:c.col,width:316});
    body+=t(cx,834,c.label,{size:33,minSize:30,color:p.muted,weight:600,width:316});
  });
  body+=line('M84 880 H1116',p.frame,1.5);

  // Dark Long-Context Engineering Card
  body+=rect(84,932,1032,468,'#101B29','rx="18"');
  body+=t(126,1002,'LONG-CONTEXT  ·  人机协同范式',{size:26,minSize:25,font:p.mono,color:'#D4AF7A',weight:700,spacing:1.8});
  body+=t(126,1084,'把代码库、规范与记忆变成复利',{size:44,minSize:36,color:'#F4EFE6',weight:700,width:948});

  const total=Math.max(1,a.totalTokens||1);
  const cPct=Math.min(96,Math.max(10,((a.cacheReadTokens||total*(a.cacheReadPercent||90)/100)/total)*100));
  const iPct=Math.max(2.5,((a.inputTokens||0)/total)*100);
  const barW=948,w1=Math.round(barW*(cPct/100)),w2=Math.max(16,Math.round(barW*(iPct/100))),w3=Math.max(10,barW-w1-w2-8);
  body+=rect(126,1136,w1,26,'#E88556','rx="7"');
  body+=rect(126+w1+4,1136,w2,26,'#D4AF7A','rx="6"');
  body+=rect(126+w1+w2+8,1136,w3,26,'#8FA3B5','rx="6"');

  const legend=[
    known(a.cacheReadTokens)?`缓存 ${fmt(Math.round(a.cacheReadTokens/1e8))} 亿`:'',
    known(a.inputTokens)?`输入 ${fmt(Math.round(a.inputTokens/1e8))} 亿`:'',
    outReason>0?`输出推理 ${(outReason/1e8).toFixed(1)} 亿`:'',
  ].filter(Boolean).join('  ·  ');
  if(legend)body+=t(126,1218,legend,{size:32,minSize:29,color:'#D4AF7A',weight:600,width:948});
  body+=d.rows(126,1298,wrap('架构基线与跨仓记忆在数万次会话间复用，直达完整工程现场。',28).slice(0,2),{size:32,minSize:29,color:'#9AB0C2',width:948},48);
  return body;
}

function cache(model,page,p,d){
  const {t,line,circle,pill}=d,a=model.ai||{},percent=a.cacheReadPercent;
  const hasBreakdown=known(a.cacheReadTokens)||known(a.inputTokens)||known(a.outputTokens);
  const x=600,y=hasBreakdown?775:865,r=hasBreakdown?248:296,c=2*Math.PI*r;
  let body=pill(84,154,'CONTEXT COMPOUNDING');
  body+=t(84,294,hasBreakdown?`${percent}% 的上下文复利`:'Token 的另一面',{size:66,minSize:52,weight:700,width:1032});
  body+=t(84,368,'把代码库、测试契约与架构记忆常驻上下文',{size:34,minSize:31,color:p.muted,width:1032});
  body+=circle(x,y,r,'none',`stroke="${p.frame}" stroke-width="${hasBreakdown?54:62}"`);
  body+=circle(x,y,r,'none',`stroke="${p.accent}" stroke-width="${hasBreakdown?54:62}" stroke-dasharray="${c*percent/100} ${c}" transform="rotate(-90 ${x} ${y})"`);
  body+=t(x,y+14,`${percent}%`,{size:hasBreakdown?118:132,font:p.number,anchor:'middle',width:420});
  body+=t(x,y+84,'缓存读取占比',{size:36,minSize:32,color:p.muted,weight:600,anchor:'middle'});

  if(hasBreakdown){
    body+=line('M84 1136 H1116',p.frame,1.5);
    const outReason=(a.outputTokens||0)+(a.reasoningTokens||0);
    const cols=[
      {val:known(a.cacheReadTokens)?`${fmt(Math.round(a.cacheReadTokens/1e8))} 亿`:`${percent}%`,label:'缓存命中读取',col:p.accent},
      {val:known(a.inputTokens)?`${(a.inputTokens/1e8).toFixed(1)} 亿`:'—',label:'新增提示输入',col:p.ink},
      {val:outReason>0?`${(outReason/1e8).toFixed(1)} 亿`:'—',label:'代码输出与推理',col:p.gold},
    ];
    cols.forEach((col,i)=>{
      const cx=84+i*352;
      if(i>0)body+=line(`M${cx-24} 1172 V1376`,p.frame,1.3);
      body+=t(cx,1286,col.val,{size:74,font:p.number,color:col.col,width:316});
      body+=t(cx,1358,col.label,{size:32,minSize:29,color:p.muted,weight:600,width:316});
    });
  }
  return body;
}

function active(model,page,p,d){
  const {t,line,rect,pill}=d,g=model.github||{},road=g.onRoad;
  const pureCreation=model.theme==='creation';

  // Pure creation velocity layout (zero flight/travel leakage)
  if(pureCreation&&(known(g.totalContributions)||known(g.pullRequests)||g.peakDay||known(g.newRepositories))){
    let body=pill(84,154,'CREATION VELOCITY');
    body+=t(84,294,'高密度交付的日常节律',{size:64,minSize:50,weight:700,width:1032});
    body+=`<text x="84" y="502" fill="${p.ink}" font-family="${p.number}" font-size="176">${esc(fmt(g.activeDays))}<tspan dx="20" font-family="${p.body}" font-size="42" font-weight="700" fill="${p.muted}">个活跃贡献日</tspan></text>`;
    body+=line('M84 576 H1116',p.frame,1.5);

    const avgCommits=(g.commitContributions/Math.max(1,g.activeDays)).toFixed(1);
    body+=rect(84,626,496,330,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(124,694,'COMMIT DENSITY',{size:25,minSize:25,font:p.mono,color:p.accent,weight:700,spacing:1.6});
    body+=t(124,826,avgCommits,{size:108,font:p.number,color:p.accent,width:420});
    body+=t(124,908,'次提交 / 活跃贡献日',{size:32,minSize:29,color:p.muted,weight:600,width:420});

    body+=rect(620,626,496,330,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    if(g.peakDay){
      body+=t(660,694,`PEAK DAY · ${fmtShort(g.peakDay.date)}`,{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,spacing:1.6});
      body+=t(660,826,fmt(g.peakDay.contributions),{size:108,font:p.number,color:p.ink,width:420});
      body+=t(660,908,'单日最高贡献峰值',{size:32,minSize:29,color:p.muted,weight:600,width:420});
    }else{
      body+=t(660,694,'PULL REQUESTS',{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,spacing:1.6});
      body+=t(660,826,fmt(g.pullRequests||0),{size:108,font:p.number,color:p.ink,width:420});
      body+=t(660,908,'全年合并与发起 PR',{size:32,minSize:29,color:p.muted,weight:600,width:420});
    }

    body+=rect(84,996,1032,404,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(124,1064,'THROUGHPUT  ·  年度交付结构',{size:26,minSize:25,font:p.mono,color:p.muted,weight:700,spacing:1.8});
    const tCols=[
      {val:fmt(g.totalContributions||g.commitContributions||0),label:'全口径总贡献',col:p.ink},
      {val:fmt(g.pullRequests||0),label:'Pull Requests',col:p.gold},
      {val:fmt(known(g.newRepositories)?g.newRepositories:g.repositoriesWithCommits||0),label:known(g.newRepositories)?'年内新建仓库':'活跃贡献仓库',col:p.accent},
    ];
    tCols.forEach((tc,i)=>{
      const cx=124+i*326;
      if(i>0)body+=line(`M${cx-24} 1112 V1268`,p.frame,1.2);
      body+=t(cx,1202,tc.val,{size:72,font:p.number,color:tc.col,width:288});
      body+=t(cx,1264,tc.label,{size:31,minSize:28,color:p.muted,weight:600,width:288});
    });
    body+=line('M124 1304 H1076',p.frame,1.2);
    body+=t(124,1362,'从底层协议、科研智能体到多端宿主，保持每日闭环交付。',{size:31,minSize:28,color:p.muted,width:952});
    return body;
  }

  let body=pill(84,154,road&&!pureCreation?'ACTIVE ON THE MOVE':'ACTIVE DAYS');
  if(!road||pureCreation){
    body+=d.rows(84,310,['有贡献','记录的','日子。'],{size:86,weight:700},116);
    body+=line('M520 260 V1260',p.accent,2.5);
    body+=t(1116,960,fmt(g.activeDays),{size:290,font:p.number,anchor:'end',width:550});
    body+=t(1116,1065,'天活跃',{size:54,color:p.muted,anchor:'end'});
    return body;
  }
  body+=t(84,294,'云端与在途，从未掉线',{size:64,minSize:50,weight:700,width:1032});
  body+=`<text x="84" y="504" fill="${p.ink}" font-family="${p.number}" font-size="176">${esc(fmt(g.activeDays))}<tspan dx="20" font-family="${p.body}" font-size="42" font-weight="700" fill="${p.muted}">个活跃贡献日</tspan></text>`;
  body+=line('M84 580 H1116',p.frame,1.5);

  body+=rect(84,634,496,336,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
  body+=t(124,704,'FLIGHT-DAY ONLINE',{size:25,minSize:25,font:p.mono,color:p.accent,weight:700,spacing:1.6});
  body+=t(124,834,`${road.activeFlightDays} / ${road.flightDays}`,{size:106,font:p.number,color:p.accent,width:420});
  body+=t(124,916,`航班日保持提交 (${fmt(road.flightDayContributions)} 次)`,{size:31,minSize:28,color:p.muted,weight:600,width:420});

  if(road.burstDays){
    body+=rect(620,634,496,336,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(660,704,'PEAK SPRINT',{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,spacing:1.6});
    body+=t(660,834,`${road.burstActiveDays} / ${road.burstDays}`,{size:106,font:p.number,color:p.ink,width:420});
    body+=t(660,916,`远行窗口全勤 (${fmt(road.burstContributions)} 次)`,{size:31,minSize:28,color:p.muted,weight:600,width:420});
  }
  if(g.bornOnRoad?.length){
    body+=rect(84,1010,1032,374,p.panel,`rx="18" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(124,1076,'BORN FROM TRAVEL  ·  旅途催生仓库',{size:25,minSize:25,font:p.mono,color:p.muted,weight:700,spacing:1.8});
    g.bornOnRoad.slice(0,3).forEach((r,i)=>{
      const ry=1156+i*70;
      body+=t(124,ry,fmtShort(r.date),{size:28,minSize:25,font:p.mono,color:p.accent,weight:700});
      body+=t(246,ry,r.name,{size:32,minSize:27,font:p.mono,weight:700,width:380});
      body+=t(650,ry,r.context,{size:31,minSize:27,color:p.muted,width:426});
    });
  }
  return body;
}

function repositories(model,page,p,d){
  const {t,rect,pill}=d,count=model.github.repositoriesWithCommits,tops=model.github.topRepositories;
  let body=pill(84,154,'ECOSYSTEM ATLAS');
  if(!tops?.length){
    body+=t(84,300,'创造，向不同方向生长。',{size:66,weight:700,width:1032});
    body+=t(600,660,fmt(count),{size:280,font:p.number,anchor:'middle',width:1000});
    body+=t(600,760,'个仓库有提交贡献',{size:44,color:p.muted,anchor:'middle'});
    const columns=Math.max(1,Math.ceil(Math.sqrt(Math.min(count,100))*1.6)),step=Math.min(62,1020/columns);
    for(let i=0;i<Math.min(count,100);i++)body+=rect(90+i%columns*step,890+Math.floor(i/columns)*58,step-14,40,i%4===0?p.accent:p.ink,'rx="6" opacity="0.85"');
    return body;
  }
  body+=t(84,294,`${fmt(count)} 个活跃仓库的生态版图`,{size:62,minSize:48,weight:700,width:1032});
  const newNote=known(model.github.newRepositories)?`年内新建 ${fmt(model.github.newRepositories)} 仓 · 前 ${Math.min(8,tops.length)} 大主力仓库提交排行`:'主力仓库提交贡献排行';
  body+=t(84,366,newNote,{size:33,minSize:30,color:p.muted,width:1032});
  const shown=tops.slice(0,8),maxC=Math.max(1,shown[0]?.commits||1);
  shown.forEach((r,i)=>{
    const y=422+i*126;
    body+=rect(84,y,1032,108,p.panel,`rx="15" stroke="${p.panelStroke}" stroke-width="1.3"`);
    body+=t(120,y+48,r.name,{size:32,minSize:27,font:p.mono,weight:700,width:450});
    if(r.language)body+=t(120,y+88,`${r.language}${r.createdAt?` · ${r.createdAt.slice(0,7)}`:''}`,{size:25,minSize:25,font:p.mono,color:p.muted});
    const barMaxW=310,bw=Math.max(18,Math.round((r.commits/maxC)*barMaxW));
    body+=rect(600,y+42,bw,24,i<3?p.accent:p.gold,'rx="7"');
    body+=t(1082,y+66,fmt(r.commits),{size:40,minSize:32,font:p.number,color:i<3?p.accent:p.ink,anchor:'end'});
  });
  return body;
}

function cadence(model,page,p,d){
  const {t,line,pill}=d,g=model.github,average=(g.commitContributions/g.activeDays).toFixed(1);
  let body=pill(84,154,'COMMIT CADENCE');
  body+=t(84,298,'提交的密度',{size:72,weight:700});
  body+=t(600,560,fmt(g.commitContributions),{size:148,font:p.number,anchor:'middle',width:900});
  body+=line('M220 640 H980',p.frame,2);
  body+=t(600,820,fmt(g.activeDays),{size:148,font:p.number,anchor:'middle',width:900});
  body+=t(600,900,'个活跃日',{size:40,color:p.muted,anchor:'middle'});
  body+=t(84,1210,average,{size:200,font:p.number,color:p.accent,width:840});
  body+=t(84,1308,'次提交贡献 / 活跃日',{size:44,color:p.muted});
  return body;
}

function distance(model,page,p,d){
  const {t,circle,pill}=d,km=model.travelMetrics.flightKm,turns=km/40075;
  let body=pill(84,154,'EARTH SCALE');
  body+=t(84,298,'把距离，放回地球的尺度。',{size:64,weight:700,width:1032});
  body+=t(84,485,turns.toFixed(2),{size:190,font:p.number,color:p.accent,width:875});
  body+=t(84,570,'圈赤道',{size:52,color:p.muted});
  const full=Math.floor(turns),step=Math.min(40,150/Math.max(1,full));
  for(let i=0;i<=full;i++){
    const r=180+i*step,c=2*Math.PI*r,part=i<full?1:Math.min(1,turns-full);
    body+=circle(600,985,r,'none',`stroke="${p.frame}" stroke-width="8"`);
    if(part>0)body+=circle(600,985,r,'none',`stroke="${i===full?p.accent:p.ink}" stroke-width="8" stroke-dasharray="${c*part} ${c}" transform="rotate(-90 600 985)"`);
  }
  body+=t(600,1010,fmt(Math.round(km)),{size:100,font:p.number,anchor:'middle',width:420});
  body+=t(600,1074,'飞行公里',{size:36,color:p.muted,anchor:'middle'});
  return body;
}

function duration(model,page,p,d){
  const {t,rect,line,pill}=d,hours=model.travelMetrics.flightHours,days=hours/24;
  let body=pill(84,154,'AIRBORNE TIME');
  body+=t(84,298,'在空中的时间',{size:72,weight:700});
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
  body+=line('M84 1270 H1116',p.frame,1.5);
  body+=t(84,1360,`平均每段飞行 ${(hours/Math.max(1,model.travelMetrics.flightCount||1)).toFixed(1)} 小时`,{size:36,color:p.muted});
  return body;
}

function frequency(model,page,p,d){
  const {t,rect,pill}=d,months=page.months;
  const totals=months.map(m=>m.actual+m.planned),max=Math.max(1,...totals),peak=totals.indexOf(max);
  let body=pill(84,154,'MONTHLY RHYTHM');
  body+=t(84,298,'飞行，也有自己的节奏。',{size:66,weight:700,width:1032});
  body+=t(84,485,`${peak+1} 月`,{size:132,font:p.number});
  body+=t(1116,485,`${max} 段`,{size:132,font:p.number,color:p.accent,anchor:'end'});
  for(let i=0;i<12;i++){
    const x=92+i*86,scale=460/max;
    body+=rect(x,1160-months[i].actual*scale,50,months[i].actual*scale,p.ink,'rx="7"');
    body+=rect(x,1160-totals[i]*scale,50,months[i].planned*scale,p.accent,'rx="7"');
    body+=t(x+25,1224,`${i+1}月`,{size:26,minSize:25,color:p.muted,weight:600,anchor:'middle'});
    if(totals[i])body+=t(x+25,1138-totals[i]*scale,String(totals[i]),{size:28,minSize:25,font:p.sans,weight:700,anchor:'middle'});
  }
  return body;
}

function destinations(model,page,p,d){
  const {t,line,pill}=d,names=model.destinations;
  let body=pill(84,154,'DESTINATIONS');
  body+=t(84,298,'行程中的名字',{size:72,weight:700});
  names.forEach((name,i)=>{
    const y=510+i*185,x=i%2?1116:84;
    body+=t(x,y,name,{size:92,anchor:i%2?'end':'start',width:1032,weight:700});
    if(i<names.length-1)body+=line(`M${i%2?1020:160} ${y+45} L${i%2?160:1020} ${y+120}`,p.frame,1.5);
  });
  return body;
}

function visits(model,page,p,d){
  const {t,pill}=d;
  let body=pill(84,154,'GROUND FOOTPRINT');
  body+=t(84,298,'地面上的足迹',{size:72,weight:700});
  body+=t(84,680,fmt(model.travelMetrics.countries),{size:230,font:p.number,width:950});
  body+=t(84,775,'个国家与地区',{size:48,color:p.muted});
  body+=t(1116,1140,fmt(model.travelMetrics.cities),{size:230,font:p.number,color:p.accent,anchor:'end',width:950});
  body+=t(1116,1235,'个城市',{size:48,color:p.muted,anchor:'end'});
  return body;
}

function departures(model,page,p,d){
  const {t,pill}=d;
  return pill(84,154,'HOME BASE')+t(84,298,`从${model.base.name}出发`,{size:76,weight:700,width:1032})+t(600,910,fmt(page.count),{size:380,font:p.number,anchor:'middle',width:1000})+t(600,1045,'次出发',{size:54,color:p.muted,anchor:'middle'});
}

function travel(model,page,p,d,assets,id){
  return heroAtlas(model,page,p,d,assets,id);
}

function mobility(model,page,p,d){
  const {t,line,rect,pill}=d,memory=model.memory,m=memory?.metrics;
  if(!m||!known(m.departures)||!known(m.count)||!known(m.km))return letter(page,p,d);
  let body=pill(84,154,'PEAK MOBILITY');
  const title=memory.range?.from?`${Number(memory.range.from.slice(5,7))} 月，移动的密度`:page.title;
  body+=t(84,298,title,{size:68,weight:700,width:1032});
  body+=d.rows(84,386,wrap(memory.lines[0],25),{size:35,minSize:31,color:p.muted,width:1032},52);
  body+=rect(84,540,490,340,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.5"`);
  body+=t(126,740,fmt(m.departures),{size:168,font:p.number,color:p.accent});
  body+=t(126,822,'次出发',{size:38,color:p.muted});
  body+=rect(626,540,490,340,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.5"`);
  body+=t(668,740,fmt(m.count),{size:168,font:p.number});
  body+=t(668,822,'段飞行',{size:38,color:p.muted});
  body+=line('M84 1020 H1116',p.frame,1.5);
  body+=t(84,1215,fmt(m.km),{size:168,font:p.number,width:780});
  body+=t(1116,1208,'公里',{size:48,color:p.muted,anchor:'end'});
  if(known(m.hours))body+=t(84,1320,`飞行约 ${fmt(m.hours)} 小时`,{size:42,color:p.gold});
  return body;
}

function farthest(model,page,p,d,assets,id){
  const {t,line,pill}=d,place=model.farthest||{},base=model.base||{};
  let body=pill(84,154,'FARTHEST COORDINATE');
  body+=t(84,308,place.name||page.section.notes[0],{size:108,weight:700,width:1032});
  body+=t(84,392,`${place.country?place.country+' · ':''}这一年，最远的到访地`,{size:36,minSize:32,color:p.muted});
  const points=[[base.lat,base.lon],[place.lat,place.lon]];
  if(points.every(validPoint)){
    body+=renderProjectedMap({flights:[{id:'base-to-farthest',points}],markers:[{name:base.name,lat:base.lat,lon:base.lon,home:true},{name:place.name,lat:place.lat,lon:place.lon,accent:true}],world:assets.world,p,x:84,y:452,w:1032,h:544,id:id+'-dist',darkPlate:p.dark,labelSize:28});
  }
  body+=line('M84 1090 H1116',p.frame,1.5);
  body+=t(84,1175,`离${base.name||place.from||'基地'}直线距离`,{size:35,minSize:31,color:p.muted});
  body+=t(84,1340,page.section.metrics[0].value,{size:148,font:p.number,color:p.accent,width:760});
  body+=t(1116,1332,'公里',{size:48,color:p.muted,anchor:'end'});
  return body;
}

function projects(model,page,p,d){
  const {t,rect,pill}=d;
  const items=model.projects.slice(0,4);
  const dense=items.length>2;
  let body=pill(84,154,dense?'FLAGSHIP SYSTEMS':'PROJECTS');
  body+=t(84,294,'这一年的作品',{size:66,minSize:52,weight:700,width:1032});
  if(dense&&known(model.github?.repositoriesWithCommits)){
    body+=t(84,364,`从 ${fmt(model.github.repositoriesWithCommits)} 个活跃仓库中生长出的核心系统矩阵`,{size:33,minSize:30,color:p.muted,width:1032});
  }
  const startY=dense&&known(model.github?.repositoriesWithCommits)?418:404;
  const availH=dense?1424-startY:970;
  const gap=availH/Math.max(1,items.length);
  const maxRows=Math.max(2,Math.floor((gap-(dense?120:160))/(dense?42:52)));
  items.forEach((project,i)=>{
    const y=startY+i*gap,rows=wrap(project.description,dense?30:24);
    if(rows.length>maxRows)throw new Error('这一页内容过长；请缩短年度片段或作品说明');
    const isLead=i===0&&dense;
    body+=rect(84,y,1032,gap-20,p.panel,`rx="16" stroke="${isLead?p.accent:p.panelStroke}" stroke-opacity="${isLead?0.55:1}" stroke-width="1.5"`);
    if(dense){
      body+=t(120,y+46,`0${i+1} / SYSTEM`,{size:25,minSize:25,font:p.mono,color:isLead?p.accent:p.gold,weight:700,spacing:1.6});
      body+=t(120,y+102,project.name,{size:42,minSize:34,weight:700,width:952});
      body+=d.rows(120,y+154,rows,{size:31,minSize:28,color:p.muted,width:952},42);
    }else{
      body+=t(120,y+72,project.name,{size:58,weight:700,width:952});
      body+=d.rows(120,y+138,rows,{size:35,minSize:31,color:p.muted,width:952},48);
    }
  });
  return body;
}

function creationClosing(model,p,d){
  const {t,line,rect,pill}=d,g=model.github||{},a=model.ai||{};
  let body=pill(84,154,`${model.year} 年度创造坐标`);
  body+=t(84,294,'用代码与智能体构筑的一年',{size:62,minSize:48,weight:700,width:1032});
  body+=t(84,364,'从单点工具、科研工作流到自洽的数字实验室',{size:33,minSize:30,color:p.muted,width:1032});

  // 3-Pillar Creation Summary Cards
  const pillars=[
    {tag:'COMMITS',val:fmt(g.commitContributions||0),unit:'次归属提交',sub:known(g.totalContributions)?`全口径 ${fmt(g.totalContributions)}`:`日均 ${((g.commitContributions||0)/Math.max(1,g.activeDays||1)).toFixed(1)}`,col:p.ink},
    {tag:'STREAK',val:fmt(g.longestStreakDays||g.activeDays||0),unit:g.longestStreakDays?'天最长连击':'个活跃贡献日',sub:`${fmt(g.activeDays||0)} 个活跃日`,col:p.accent},
    {tag:'TOKENS',val:a.totalTokens>=1e8?fmt(Math.round(a.totalTokens/1e8)):fmt(a.totalTokens||0),unit:a.totalTokens>=1e8?'亿协同 Token':'协同 Token',sub:known(a.cacheReadPercent)?`${a.cacheReadPercent}% 缓存复用`:'Tokscale 快照',col:p.gold},
  ];
  const pw=(1032-44)/3;
  pillars.forEach((pl,i)=>{
    const cx=84+i*(pw+22);
    body+=rect(cx,416,pw,262,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(cx+26,466,pl.tag,{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,spacing:1.4});
    body+=t(cx+26,558,pl.val,{size:70,font:p.number,color:pl.col,width:pw-52});
    body+=t(cx+26,612,pl.unit,{size:30,minSize:27,weight:700,color:p.ink,width:pw-52});
    body+=t(cx+26,656,pl.sub,{size:26,minSize:25,color:p.muted,width:pw-52});
  });

  // Spacious 2x3 Flagship Repository Stamps (every text >= 25px-34px)
  const tops=(g.topRepositories||[]).slice(0,6);
  if(tops.length){
    const langs=[...new Set((g.topRepositories||[]).map(r=>r.language).filter(Boolean))];
    body+=t(84,742,'CORE REPOS · 主力印记',{size:25,minSize:25,font:p.mono,color:p.muted,weight:700,spacing:1.4});
    if(langs.length)body+=t(1116,742,langs.join(' · '),{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,anchor:'end'});
    const cols=2,gapX=22,gapY=16,cellW=(1032-gapX)/cols,cellH=134;
    tops.forEach((r,i)=>{
      const col=i%cols,row=Math.floor(i/cols);
      const cx=84+col*(cellW+gapX),cy=774+row*(cellH+gapY);
      const hi=i<2;
      body+=rect(cx,cy,cellW,cellH,p.panel,`rx="15" stroke="${hi?p.accent:p.panelStroke}" stroke-opacity="${hi?0.5:1}" stroke-width="1.4"`);
      body+=t(cx+26,cy+48,`#0${i+1} · ${r.language||'REPO'}`,{size:25,minSize:25,font:p.mono,color:hi?p.accent:p.muted,weight:700});
      body+=t(cx+cellW-26,cy+52,`${fmt(r.commits)} 次`,{size:32,minSize:28,font:p.number,color:p.gold,anchor:'end'});
      body+=t(cx+26,cy+104,r.name,{size:33,minSize:28,font:p.mono,weight:700,width:cellW-52});
    });
  }

  body+=line('M84 1250 H1116',p.frame,1.5);
  body+=t(600,1342,'继续创造，让想法继续生长。',{size:48,minSize:38,weight:700,anchor:'middle',spacing:3});
  body+=t(600,1404,`${model.year}   ·   SHIPPING IDEAS INTO REALITY`,{size:25,minSize:25,font:p.mono,color:p.gold,weight:700,anchor:'middle',spacing:2.5});
  return body;
}

function closing(model,page,p,d){
  if(model.theme!=='creation'&&model.highlights?.horizons?.newCities?.length)return horizons(model,page,p,d);
  if(model.theme==='creation'&&(model.github?.topRepositories?.length||known(model.github?.totalContributions)))return creationClosing(model,p,d);
  const {t,line,rect,pill}=d;
  const title=model.theme==='creation'?['继续创造，','让想法继续生长。']:model.theme==='travel'?['继续出发，','把世界连在一起。']:['继续创造，','也继续出发。'];
  let body=pill(84,154,'ANNUAL COORDINATES');
  body+=d.rows(84,305,title,{size:78,weight:700,width:1032},112);
  const cols=model.sections;
  const w=(1032-(cols.length-1)*24)/Math.max(1,cols.length);
  cols.forEach((s,i)=>{
    const cx=84+i*(w+24),m=s.id==='github'?s.metrics[1]||s.metrics[0]:s.id==='travel'?s.metrics[1]||s.metrics[0]:s.metrics[0];
    body+=rect(cx,690,w,320,p.panel,`rx="16" stroke="${p.panelStroke}" stroke-width="1.5"`);
    body+=t(cx+w/2,768,s.name,{size:34,color:p.gold,weight:700,anchor:'middle'});
    body+=t(cx+w/2,885,m.value,{size:76,font:p.number,anchor:'middle',width:w-40});
    body+=t(cx+w/2,952,m.unit,{size:32,color:p.muted,anchor:'middle'});
  });
  body+=line('M84 1190 H1116',p.frame,1.5);
  body+=t(84,1325,String(model.year),{size:96,font:p.number});
  body+=t(1116,1325,'我的年度坐标',{size:42,color:p.muted,anchor:'end'});
  return body;
}

function letter(page,p,d){
  const {t,line,pill}=d;
  const rows=page.lines.flatMap(value=>wrap(value,20));
  if(rows.length>12)throw new Error('这一页内容过长；请缩短年度片段或作品说明');
  let body=pill(84,154,'NOTE');
  body+=t(84,298,page.title,{size:72,weight:700,width:1032});
  body+=line('M84 388 H420',p.accent,3);
  body+=d.rows(84,524,rows,{size:rows.length>8?40:50,width:1032},Math.min(132,780/Math.max(1,rows.length-1)));
  return body;
}

const PAGE_TAGS={
  cover:'ANNUAL EDITION',ledger:'ANNUAL LEDGER',burst:'PEAK SPRINT','slow-trip':'DEEP JOURNEY',
  'hero-atlas':'WORLD FLIGHT ATLAS','long-haul':'LONG-HAUL CHAPTER','github-road':'CLOUD × ON ROAD',
  'same-day':'SAME-DAY RETURNS','energy-ai':'WATTS × TOKENS','creation-ai':'CREATION × AI',
  horizons:'NEW HORIZONS',github:'GITHUB CONTRIBUTIONS',
  active:'CREATION VELOCITY',rhythm:'CONSISTENCY',projects:'FLAGSHIP SYSTEMS',
  ai:'AI COLLABORATION',cache:'CONTEXT COMPOUNDING',repositories:'ECOSYSTEM ATLAS',
  cadence:'COMMIT CADENCE',travel:'WORLD FLIGHT ATLAS',memory:'PEAK MOBILITY',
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
    case 'github-road':body=githubRoad(model,page,p,d);break;
    case 'same-day':body=sameDay(model,page,p,d);break;
    case 'energy-ai':body=energyAi(model,page,p,d);break;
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
  const isCenterHero=page.id==='hero-atlas'||(model.theme==='creation'&&index===4);
  const footerBrand=model.theme==='creation'?`CREATION ATLAS · ${model.year}`:(model.privacy==='share'?`ANNUAL ATLAS · ${model.year}`:`JOURNEY ATLAS · ${model.year}`);
  const bgDef=`<radialGradient id="${id}-bg" cx="${p.dark?'80%':'20%'}" cy="15%" r="85%"><stop offset="0%" stop-color="${p.bg2}"/><stop offset="65%" stop-color="${p.bg}"/><stop offset="100%" stop-color="${p.bg3}"/></radialGradient>`;
  const frame=`<rect x="34" y="34" width="1132" height="1532" rx="18" fill="none" stroke="${isCenterHero?p.accent:p.frame}" stroke-opacity="${isCenterHero?0.5:1}" stroke-width="${isCenterHero?1.8:1.5}"/>`;
  const header=d.t(84,104,`${name}  ·  ${model.year}`,{size:26,minSize:25,font:p.mono,color:p.muted,weight:600,spacing:2,width:600})+
    d.t(1116,104,tag,{size:26,minSize:25,font:p.mono,anchor:'end',color:p.muted,weight:600,spacing:1.8,width:420});
  const footer=d.t(84,1524,footerBrand,{size:26,minSize:25,font:p.mono,color:p.muted,weight:600,spacing:1.8})+
    d.t(1116,1524,`${String(index+1).padStart(2,'0')} / ${String(model.pages.length).padStart(2,'0')}`,{size:26,minSize:25,font:p.mono,anchor:'end',color:p.muted,weight:600,spacing:1.8});
  const details=page.section?page.section.metrics.map(m=>`${m.value} ${m.unit} ${m.label}`).concat(page.section.notes||[]):page.lines||[model.title];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1600" viewBox="0 0 1200 1600" role="img" aria-labelledby="${id}-title" aria-describedby="${id}-description" data-story-layout="${page.id}"><title id="${id}-title">${esc(`${model.year} ${page.title}`)}</title><desc id="${id}-description">${esc(details.join('；'))}</desc><defs>${bgDef}</defs><style>${fontCss(assets.fonts)}</style><rect width="1200" height="1600" fill="url(#${id}-bg)"/>${frame}${header}${body}${footer}</svg>`;
}
