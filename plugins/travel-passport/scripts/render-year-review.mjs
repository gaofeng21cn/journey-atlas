import {readFile,writeFile,mkdir,mkdtemp,rename} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {join,resolve,relative,dirname,basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';
import {chromium} from 'playwright';
import {ROOT,WORKSPACE_ROOT} from './data.mjs';
import {loadYearReview} from './year-review.mjs';
import {reviewPageSvg,reviewPageHtml} from '../src/year-review.mjs';
import {loadReviewAssets} from './year-review-assets.mjs';

export async function retirePreviousReviewFiles(root,dir,previous,manifest){
  if(previous?.schema!==manifest.schema||['year','theme','style','format'].some(k=>previous[k]!==manifest[k]))return null;
  const current=new Set(manifest.files.flatMap(f=>[f.html,f.svg,f.png]).filter(ref=>typeof ref==='string').map(ref=>resolve(root,ref)));
  const obsolete=[...new Set((previous.files||[]).flatMap(f=>[f.html,f.svg,f.png]).filter(ref=>typeof ref==='string').map(ref=>resolve(root,ref)))]
    .filter(file=>dirname(file)===dir&&!current.has(file)&&/^\d{2}-[a-z-]+\.(png|svg|html)$/.test(basename(file)));
  if(!obsolete.length)return null;
  const history=join(root,'_previous',String(manifest.year),`${manifest.theme}-${manifest.style}-${manifest.format}`);
  await mkdir(history,{recursive:true});const archive=await mkdtemp(join(history,'replaced-'));
  for(const file of obsolete)await rename(file,join(archive,basename(file))).catch(e=>{if(e.code!=='ENOENT')throw e;});
  await writeFile(join(archive,'previous-manifest.json'),JSON.stringify(previous,null,2)+'\n');
  return archive;
}

export async function buildReviewGallery(output,models,{mapHref='../site/index.html',defaults={}}={}){
  const assets=await loadReviewAssets();
  const [template,css,bundle]=await Promise.all([readFile(join(ROOT,'src/year-review.html'),'utf8'),readFile(join(ROOT,'src/year-review.css'),'utf8'),build({entryPoints:[join(ROOT,'src/year-review-app.mjs')],bundle:true,write:false,format:'iife',target:'es2022',minify:true})]);
  await mkdir(output,{recursive:true});
  const file=join(output,'index.html');
  await writeFile(file,template.replace('__MAP_HREF__',()=>mapHref).replace('__REVIEW_CSS__',()=>css).replace('__REVIEW_DATA__',()=>JSON.stringify(models).replace(/</g,'\\u003c')).replace('__REVIEW_ASSETS__',()=>JSON.stringify(assets).replace(/</g,'\\u003c')).replace('__REVIEW_DEFAULTS__',()=>JSON.stringify(defaults).replace(/</g,'\\u003c')).replace('__REVIEW_JS__',()=>bundle.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')));
  return file;
}

// 6-Gate Mobile-First v3 QA Checker (M1 / O1 / O2 / O3 / F1 / D1)
async function auditMobileReviewPage(page,{format,pageId}){
  return page.evaluate(({fmt,pid})=>{
    const texts=[...document.querySelectorAll('svg text')];
    const rects=[...document.querySelectorAll('svg rect')]
      .map(r=>{
        const b=r.getBBox();
        return {x:b.x,y:b.y,w:b.width,h:b.height,rx:Number(r.getAttribute('rx')||0)};
      })
      // Candidate content panels/pills (exclude full-canvas backgrounds & outer border frame, and small chart bars)
      .filter(r=>r.w>=150&&r.w<=1100&&r.h>=44&&r.h<=1100);

    const violations=[];
    const minFontFloor=fmt==='story'?24.5:18;
    const boxes=[];
    let cognitiveWords=0;
    const countWords=s=>{
      const cjk=(s.match(/[\u4e00-\u9fff]/gu)||[]).length;
      const words=(s.replace(/[\u4e00-\u9fff]/gu,' ').match(/[A-Za-z0-9]+(?:[.,/_+-][A-Za-z0-9]+)*/g)||[]).length;
      return cjk+words;
    };

    for(const el of texts){
      const raw=(el.textContent||'').trim();
      if(!raw)continue;
      const inMap=Boolean(el.closest('g[clip-path]'));
      const b=el.getBBox();
      const isChrome=!inMap&&(b.y<116||b.y>1485);
      if(!inMap&&!isChrome)cognitiveWords+=countWords(raw);

      // Gate M1: Zero raw Markdown or unresolved template tokens
      if(/\*\*|__|\{(?:km|count|hours|departures)\}|\bundefined\b|\bNaN\b/.test(raw)){
        violations.push(`M1(语法泄漏): "${raw}"`);
      }

      // Gate F1: Mobile font floor check on every <text> and <tspan>
      const fs=parseFloat(window.getComputedStyle(el).fontSize||'0');
      if(fs+0.05<minFontFloor){
        violations.push(`F1(字号过小 ${fs.toFixed(1)}px < ${minFontFloor}px): "${raw}"`);
      }
      for(const sp of el.querySelectorAll('tspan')){
        const sfs=parseFloat(window.getComputedStyle(sp).fontSize||'0');
        if(sfs+0.05<minFontFloor){
          violations.push(`F1(子字号过小 ${sfs.toFixed(1)}px < ${minFontFloor}px): "${sp.textContent}"`);
        }
      }

      // Gate O1: Canvas boundary containment
      if(b.width<=0||b.height<=0)continue;
      if(!inMap&&(b.x<28||b.y<28||b.x+b.width>1172||b.y+b.height>1572)){
        violations.push(`O1(画布越界 [${b.x.toFixed(1)},${b.y.toFixed(1)},${(b.x+b.width).toFixed(1)},${(b.y+b.height).toFixed(1)}]): "${raw}"`);
      }

      // Gate O2: Card / pill horizontal containment (center inside card => edges inside card + 8px tolerance)
      if(!inMap){
        const cx=b.x+b.width/2,cy=b.y+b.height/2;
        const host=rects
          .filter(r=>cx>=r.x&&cx<=r.x+r.w&&cy>=r.y&&cy<=r.y+r.h)
          .sort((a,c)=>a.w*a.h-c.w*c.h)[0];
        if(host&&(b.x<host.x-8||b.x+b.width>host.x+host.w+8||b.y<host.y-8||b.y+b.height>host.y+host.h+10)){
          violations.push(`O2(卡片越界): "${raw}"`);
        }
      }

      boxes.push({raw,inMap,x:b.x,y:b.y,w:b.width,h:b.height,fs});
    }

    // Gate O3: Pairwise text-to-text bounding box overlap (inset 3px for glyph ascender/descender metrics)
    for(let i=0;i<boxes.length;i++){
      for(let j=i+1;j<boxes.length;j++){
        const a=boxes[i],b=boxes[j];
        if(a.inMap!==b.inMap)continue;
        const padY=Math.min(a.h,b.h)*0.16,padX=2;
        const ax1=a.x+padX,ay1=a.y+padY,ax2=a.x+a.w-padX,ay2=a.y+a.h-padY;
        const bx1=b.x+padX,by1=b.y+padY,bx2=b.x+b.w-padX,by2=b.y+b.h-padY;
        if(ax1<bx2&&ax2>bx1&&ay1<by2&&ay2>by1){
          violations.push(`O3(文字重叠): "${a.raw}" <-> "${b.raw}"`);
        }
      }
    }

    // Gate D1: Mobile cognitive word cap matching Dr.咩 v3 (Cover <= 95, Interior <= 155)
    if(fmt==='story'){
      const wordCap=pid==='cover'?95:155;
      if(cognitiveWords>wordCap){
        violations.push(`D1(单页字数超限 ${cognitiveWords} > ${wordCap})`);
      }
    }

    return {cognitiveWords,minFontPx:boxes.length?Math.min(...boxes.map(b=>b.fs)):0,violations};
  },{fmt:format,pid:pageId});
}

export async function renderYearReview(options={}){
  const {model,view,config,atlas,curation}=await loadYearReview(options);
  const assets=await loadReviewAssets();
  const root=resolve(options.output||join(config.output||join(WORKSPACE_ROOT,'outputs'),'annual-reviews'));
  const dirSuffix=model.privacy==='share'?'-share':'';
  const dir=join(root,String(model.year),`${model.theme}-${model.style}-${model.format}${dirSuffix}`);await mkdir(dir,{recursive:true});
  const previous=await readFile(join(dir,'manifest.json'),'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
  const browser=await chromium.launch({headless:true,...(process.env.PASSPORT_BROWSER_CHANNEL?{channel:process.env.PASSPORT_BROWSER_CHANNEL}:existsSync('/Applications/Google Chrome.app')?{channel:'chrome'}:{})});
  const files=[];
  let gridPreview=null;
  try{
    const page=await browser.newPage({viewport:{width:1200,height:1600},deviceScaleFactor:2});
    for(let i=0;i<model.pages.length;i++){
      const stem=String(i+1).padStart(2,'0')+'-'+model.pages[i].id;
      const html=reviewPageHtml(model,i,{assets}),svg=reviewPageSvg(model,i,{assets});
      await writeFile(join(dir,stem+'.html'),html);await writeFile(join(dir,stem+'.svg'),svg);
      await page.setContent(html);await page.evaluate(()=>document.fonts.ready);
      const audit=await auditMobileReviewPage(page,{format:model.format,pageId:model.pages[i].id});
      if(audit.violations.length){
        throw new Error(`年度卡片 [${stem}] 未通过手机端六门禁校验：${audit.violations.join('；')}`);
      }
      const png=join(dir,stem+'.png');await page.screenshot({path:png});
      files.push({
        id:model.pages[i].id,
        html:relative(root,join(dir,stem+'.html')),
        svg:relative(root,join(dir,stem+'.svg')),
        png:relative(root,png),
        minFontPx:Number(audit.minFontPx.toFixed(1)),
        cognitiveWords:audit.cognitiveWords,
        sha256:createHash('sha256').update(await readFile(png)).digest('hex'),
      });
    }
    if(model.format==='story'&&files.length===9){
      const imgs=await Promise.all(files.map(async f=>`data:image/png;base64,${(await readFile(join(root,f.png))).toString('base64')}`));
      // Simulate true 390pt x 520pt phone screens in a 3x3 Mobile QA & WeChat Moments preview sheet
      const gridHtml=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0;padding:0}body{width:1320px;height:1800px;background:#EAE6DD;font-family:'PingFang SC',sans-serif;padding:42px;display:flex;flex-direction:column;justify-content:space-between}.grid{display:grid;grid-template-columns:repeat(3,390px);gap:33px;justify-content:center}.cell{width:390px;height:520px;border-radius:14px;overflow:hidden;box-shadow:0 12px 30px rgba(10,18,28,0.16);background:#0E1724}.cell img{display:block;width:390px;height:520px}</style></head><body><div style="display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:18px"><div><div style="font-size:14px;letter-spacing:0.18em;color:#5B6E68;font-weight:700">WECHAT MOMENTS · TRUE 390pt MOBILE-FIRST v3 PREVIEW</div><div style="font-size:34px;font-weight:700;color:#142420;margin-top:4px">${model.year} 年度九宫格 · ${model.title}</div></div><div style="font-size:16px;color:#5B6E68;font-weight:600">手机端 1:1 视口直读 · 6 门禁全绿 (F1/D1/M1/O1/O2/O3)</div></div><div class="grid">${imgs.map(src=>`<div class="cell"><img src="${src}"/></div>`).join('')}</div></body></html>`;
      const gp=await browser.newPage({viewport:{width:1320,height:1800},deviceScaleFactor:1});
      await gp.setContent(gridHtml);await gp.evaluate(()=>document.fonts.ready);
      const gridPng=join(dir,'grid-3x3-preview.png');await gp.screenshot({path:gridPng});await gp.close();
      gridPreview=relative(root,gridPng);
    }
  }finally{await browser.close();}
  const manifest={schema:'journey-atlas.year-review-export.v1',year:model.year,theme:model.theme,style:model.style,format:model.format,privacy:model.privacy||'personal',pageCount:files.length,dimensions:{width:1200,height:1600,scale:2},mobileFirstV3:{gates:['M1','O1','O2','O3','F1','D1'],passed:true},includesPlanned:model.travelPolicy.includePlanned,travelMetrics:view.metrics,files,...(gridPreview?{gridPreview}:{}),model,generatedAt:new Date().toISOString()};
  await writeFile(join(dir,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  await retirePreviousReviewFiles(root,dir,previous,manifest);
  let gallery=join(root,'index.html');
  if(model.privacy!=='share'){
    const indexPath=join(root,'index.json');
    let index=await readFile(indexPath,'utf8').then(JSON.parse).catch(e=>{if(e.code==='ENOENT')return {schema:'journey-atlas.year-reviews.v1',editions:[]};throw e;});
    const entry={year:model.year,theme:model.theme,style:model.style,format:model.format,pageCount:files.length,manifest:relative(root,join(dir,'manifest.json'))};
    index.editions=index.editions.filter(e=>![e.year,e.theme,e.style,e.format].every((v,i)=>v===[entry.year,e.theme,e.style,e.format][i]));index.editions.push(entry);
    await writeFile(indexPath,JSON.stringify(index,null,2)+'\n');
    const years=[...new Set(index.editions.map(e=>e.year))].sort((a,b)=>b-a);const models=[];
    for(const y of years){
      for(const includePlanned of [model.travelPolicy.includePlanned,!model.travelPolicy.includePlanned])models.push((await loadYearReview({atlas,config,year:y,curation:y===model.year?curation:undefined,asOf:y===model.year?options.asOf:undefined,theme:'life',format:'single',includePlanned})).model);
    }
    gallery=await buildReviewGallery(root,models,{defaults:{year:model.year,theme:model.theme,style:model.style,format:model.format,includePlanned:model.travelPolicy.includePlanned}});
  }
  return {year:model.year,theme:model.theme,style:model.style,format:model.format,pageCount:files.length,directory:dir,gallery,files};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values}=parseArgs({options:{year:{type:'string'},'as-of':{type:'string'},output:{type:'string'},theme:{type:'string'},style:{type:'string'},format:{type:'string'},privacy:{type:'string'},'include-planned':{type:'boolean'},'exclude-planned':{type:'boolean'}}});
  if(!values.year)throw new Error('使用 --year 指定年度');if(values['include-planned']&&values['exclude-planned'])throw new Error('待飞统计选项不能同时开启和关闭');
  console.log(JSON.stringify(await renderYearReview({year:Number(values.year),asOf:values['as-of'],output:values.output,theme:values.theme,style:values.style,format:values.format,privacy:values.privacy,includePlanned:values['include-planned']?true:values['exclude-planned']?false:undefined}),null,2));
}
