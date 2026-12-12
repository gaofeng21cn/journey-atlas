import {closeSync,fsyncSync,mkdirSync,openSync,readFileSync,renameSync,statSync,unlinkSync,writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {dirname,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {WORKSPACE_ROOT,readJson} from './data.mjs';

const execFileAsync=promisify(execFile);

const GRAPHQL_QUERY=`query($from: DateTime!, $to: DateTime!) {
  viewer {
    login
    contributionsCollection(from: $from, to: $to) {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalPullRequestReviewContributions
      totalIssueContributions
      totalRepositoryContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
          }
        }
      }
      commitContributionsByRepository(maxRepositories: 100) {
        repository {
          nameWithOwner
          isPrivate
          createdAt
          description
          primaryLanguage { name }
        }
        contributions { totalCount }
      }
    }
  }
}`;

async function fetchLiveGitHub(year,asOf){
  const env={...process.env,PATH:`/opt/homebrew/bin:/usr/local/bin:${process.env.PATH||''}`};
  const {stdout:gqlOut}=await execFileAsync('gh',[
    'api','graphql',
    '-f',`query=${GRAPHQL_QUERY}`,
    '-F',`from=${year}-01-01T00:00:00Z`,
    '-F',`to=${asOf}T23:59:59Z`,
  ],{env,maxBuffer:16*1024*1024});
  const graphqlData=JSON.parse(gqlOut);
  const login=graphqlData?.data?.viewer?.login;
  let allReposData=[];
  if(login){
    try{
      const {stdout:reposOut}=await execFileAsync('gh',[
        'repo','list',login,'--limit','200',
        '--json','name,isPrivate,isArchived,createdAt,pushedAt,description,primaryLanguage',
      ],{env,maxBuffer:16*1024*1024});
      allReposData=JSON.parse(reposOut);
    }catch{
      allReposData=[];
    }
  }
  return {graphqlData,allReposData};
}

function computeStreaks(sortedDays){
  const streaks=[];
  let cur=null;
  for(const d of sortedDays){
    if(d.count>0){
      if(!cur)cur={from:d.date,to:d.date,days:1,contributions:d.count};
      else{cur.to=d.date;cur.days+=1;cur.contributions+=d.count;}
    }else if(cur){
      streaks.push(cur);cur=null;
    }
  }
  if(cur)streaks.push(cur);
  return streaks;
}

function dayDiffInclusive(from,to){
  const a=Date.parse(`${from}T00:00:00Z`),b=Date.parse(`${to}T00:00:00Z`);
  return Math.round((b-a)/86400000)+1;
}

function resolvePausePlace(view,atlas,pauseDate){
  if(!view||!pauseDate)return '';
  const placeIndex=new Map((atlas?.locationLayer?.places||view.places||[]).map(p=>[p.id,p]));
  const baseId=view.base?.id;
  const matchedNames=[];
  for(const v of atlas?.visitInstances||[]){
    if(v.include===false||v.activity!=='地面到访')continue;
    const s=String(v.startDate||'').slice(0,10),e=String(v.endDate||v.startDate||'').slice(0,10);
    if(s&&e&&s<=pauseDate&&pauseDate<=e){
      const pl=placeIndex.get(v.placeId);
      if(pl&&pl.id!==baseId&&!matchedNames.includes(pl.name))matchedNames.push(pl.name);
    }
  }
  if(!matchedNames.length){
    for(const p of view.places||[]){
      if(p.id===baseId)continue;
      if(p.first<=pauseDate&&pauseDate<=p.last&&!matchedNames.includes(p.name))matchedNames.push(p.name);
    }
  }
  return matchedNames.slice(0,3).join(' · ');
}

export function extractGitHubAnnualStory({graphqlData,allReposData=[],year,asOf,view=null,atlas=null,previousGithub={}}){
  const cc=graphqlData?.data?.viewer?.contributionsCollection;
  if(!cc)throw new Error('GitHub GraphQL 响应缺少 viewer.contributionsCollection');
  const yearPrefix=`${year}-`;
  const sortedDays=(cc.contributionCalendar?.weeks||[])
    .flatMap(w=>w.contributionDays||[])
    .filter(d=>d.date?.startsWith(yearPrefix)&&d.date<=asOf)
    .map(d=>({date:d.date,count:Number(d.contributionCount||0)}))
    .sort((a,b)=>a.date.localeCompare(b.date));
  const dayMap=new Map(sortedDays.map(d=>[d.date,d.count]));

  const activeDays=sortedDays.filter(d=>d.count>0).length;
  const streaks=computeStreaks(sortedDays);
  const longest=streaks.slice().sort((a,b)=>b.days-a.days||b.contributions-a.contributions)[0]||{days:0,from:'',to:''};
  const currentStreak=streaks.at(-1)?.to===sortedDays.at(-1)?.date?streaks.at(-1):{days:0,from:'',to:''};

  const monthlyContributions=Array.from({length:12},()=>0);
  for(const d of sortedDays){
    const m=Number(d.date.slice(5,7));
    if(m>=1&&m<=12)monthlyContributions[m-1]+=d.count;
  }
  const peakEntry=sortedDays.slice().sort((a,b)=>b.count-a.count)[0]||{date:'',count:0};

  // Active creative span (from start of main streak >=14d to asOf)
  let activeSpan=null;
  const majorStart=streaks.find(s=>s.days>=14)?.from||longest.from;
  if(majorStart){
    const spanSlice=sortedDays.filter(d=>d.date>=majorStart);
    const zeroDays=spanSlice.filter(d=>d.count===0).map(d=>d.date);
    const pauseDate=zeroDays.length===1?zeroDays[0]:'';
    const pausePlace=pauseDate?resolvePausePlace(view,atlas,pauseDate):'';
    activeSpan={
      from:majorStart,
      to:sortedDays.at(-1)?.date||asOf,
      spanDays:spanSlice.length,
      activeDays:spanSlice.length-zeroDays.length,
      currentStreakDays:currentStreak.days,
      ...(pauseDate?{pauseDate}:{}),
      ...(pausePlace?{pausePlace}:{}),
    };
  }

  // Cross-correlate with travel routes & peak travel window
  let onRoad=null;
  if(view){
    const spanFrom=activeSpan?.from||`${year}-01-01`;
    const flightDates=[...new Set(
      (view.routes||[])
        .filter(r=>r.mode==='飞机')
        .map(r=>String(r.startDate||r.date||'').slice(0,10))
        .filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=spanFrom&&d<=asOf)
    )].sort();
    const activeFlightDays=flightDates.filter(d=>(dayMap.get(d)||0)>0).length;
    const flightDayContributions=flightDates.reduce((s,d)=>s+(dayMap.get(d)||0),0);

    const burstFrom=view.memory?.range?.from||view.highlights?.burst?.from||'';
    const burstTo=view.memory?.range?.to||view.highlights?.burst?.to||'';
    let burstDays=0,burstActiveDays=0,burstContributions=0;
    if(burstFrom&&burstTo){
      const bSlice=sortedDays.filter(d=>d.date>=burstFrom&&d.date<=burstTo);
      burstDays=bSlice.length||dayDiffInclusive(burstFrom,burstTo);
      burstActiveDays=bSlice.filter(d=>d.count>0).length;
      burstContributions=bSlice.reduce((s,d)=>s+d.count,0);
    }
    onRoad={
      flightDays:flightDates.length,
      activeFlightDays,
      flightDayContributions,
      ...(burstDays>0?{burstFrom,burstTo,burstDays,burstActiveDays,burstContributions}:{}),
    };
  }

  const repos=(cc.commitContributionsByRepository||[]);
  const topRepositories=repos
    .slice()
    .sort((a,b)=>(b.contributions?.totalCount||0)-(a.contributions?.totalCount||0))
    .slice(0,8)
    .map(r=>({
      name:String(r.repository?.nameWithOwner||'').split('/').pop(),
      commits:Number(r.contributions?.totalCount||0),
      language:r.repository?.primaryLanguage?.name||'',
      createdAt:String(r.repository?.createdAt||'').slice(0,10),
    }))
    .filter(r=>r.name&&r.commits>0);

  const createdInYearCount=Array.isArray(allReposData)&&allReposData.length
    ?allReposData.filter(r=>String(r.createdAt||'').startsWith(yearPrefix)).length
    :Number(cc.totalRepositoryContributions||0);

  // Auto-detect repos born during non-base trips if not explicitly curated
  let bornOnRoad=Array.isArray(previousGithub.bornOnRoad)&&previousGithub.bornOnRoad.length
    ?previousGithub.bornOnRoad
    :[];
  if(!bornOnRoad.length&&atlas&&Array.isArray(allReposData)&&allReposData.length){
    const trips=(atlas.journeyLayer?.journeys||[])
      .filter(j=>String(j.date||'').includes(String(year)))
      .map(j=>{
        const m=[...String(j.date||'').matchAll(/\d{4}-\d{2}-\d{2}/g)].map(x=>x[0]);
        return m.length?{name:j.name,from:m[0],to:m[1]||m[0]}:null;
      })
      .filter(Boolean);
    const hits=[];
    for(const r of allReposData.filter(x=>!x.isPrivate&&String(x.createdAt||'').startsWith(yearPrefix))){
      const cdt=String(r.createdAt).slice(0,10);
      const hit=trips.find(tr=>tr.from<=cdt&&cdt<=tr.to);
      if(hit)hits.push({date:cdt,name:r.name,context:hit.name});
    }
    bornOnRoad=hits.slice(0,6);
  }

  return {
    activeDays,
    commitContributions:Number(cc.totalCommitContributions||0),
    repositoriesWithCommits:repos.length,
    longestStreakDays:longest.days,
    totalContributions:Number(cc.contributionCalendar?.totalContributions||0),
    restrictedContributions:Number(cc.restrictedContributionsCount||0),
    pullRequests:Number(cc.totalPullRequestContributions||0),
    newRepositories:createdInYearCount,
    monthlyContributions,
    ...(peakEntry.count>0?{peakDay:{date:peakEntry.date,contributions:peakEntry.count}}:{}),
    ...(activeSpan?{activeSpan}:{}),
    ...(onRoad?{onRoad}:{}),
    ...(topRepositories.length?{topRepositories}:{}),
    ...(bornOnRoad.length?{bornOnRoad}:{}),
    queriedOn:asOf,
  };
}

export function writeJsonAtomicSync(filePath,value){
  const dir=dirname(filePath);
  mkdirSync(dir,{recursive:true});
  const tmpPath=`${filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2,8)}.tmp`;
  let fd=null;
  try{
    fd=openSync(tmpPath,'w',0o644);
    writeFileSync(fd,`${JSON.stringify(value,null,2)}\n`,'utf8');
    fsyncSync(fd);
    closeSync(fd);
    fd=null;
    renameSync(tmpPath,filePath);
  }catch(err){
    if(fd!==null){try{closeSync(fd);}catch{}}
    try{unlinkSync(tmpPath);}catch{}
    throw err;
  }
}

export async function withAnnualLock(annualPath,fn,{timeoutMs=15000,retryMs=15,staleMs=120000}={}){
  const lockPath=`${annualPath}.lock`;
  mkdirSync(dirname(lockPath),{recursive:true});
  const deadline=Date.now()+timeoutMs;
  let lockFd=null;
  while(lockFd===null){
    try{
      lockFd=openSync(lockPath,'wx',0o644);
      writeFileSync(lockFd,`${process.pid}\n${Date.now()}\n`,'utf8');
      fsyncSync(lockFd);
    }catch(err){
      if(err?.code!=='EEXIST')throw err;
      try{
        const st=statSync(lockPath);
        if(Date.now()-st.mtimeMs>staleMs){
          const raw=readFileSync(lockPath,'utf8').trim().split(/\s+/);
          const ownerPid=Number(raw[0]);
          let alive=false;
          if(Number.isInteger(ownerPid)&&ownerPid>0){
            try{process.kill(ownerPid,0);alive=true;}catch(e){alive=e?.code==='EPERM';}
          }
          if(!alive){try{unlinkSync(lockPath);}catch{}}
        }
      }catch{}
      if(Date.now()>=deadline)throw new Error(`Timed out acquiring annual lock: ${lockPath}`);
      await new Promise(r=>setTimeout(r,retryMs));
    }
  }
  try{
    return await fn();
  }finally{
    try{closeSync(lockFd);}catch{}
    try{unlinkSync(lockPath);}catch{}
  }
}

export async function commitAnnualYearGitHub(annualPath,{year,asOf,github,fallbackCuration={}},lockOpts={}){
  return withAnnualLock(annualPath,async()=>{
    let latest={years:{}};
    try{
      latest=JSON.parse(readFileSync(annualPath,'utf8'));
    }catch(err){
      if(err?.code!=='ENOENT')throw err;
    }
    if(!latest||typeof latest!=='object'||Array.isArray(latest))latest={years:{}};
    if(!latest.years||typeof latest.years!=='object'||Array.isArray(latest.years))latest.years={};
    const diskYear=latest.years[year]&&typeof latest.years[year]==='object'?latest.years[year]:null;
    const baseYear=diskYear?{...fallbackCuration,...diskYear}:{...fallbackCuration};
    const baseReview={...(fallbackCuration.review||{}),...(diskYear?.review||{})};
    latest.years[year]={
      ...baseYear,
      asOf,
      review:{
        ...baseReview,
        github,
      },
    };
    writeJsonAtomicSync(annualPath,latest);
    const readback=JSON.parse(readFileSync(annualPath,'utf8'));
    if(!readback?.years?.[year]?.review?.github){
      throw new Error(`Atomic readback verification failed for year ${year}`);
    }
    return readback;
  },lockOpts);
}

export async function syncGitHubAnnual({year,asOf,input,reposInput,write=true}={}){
  if(!Number.isInteger(year))throw new Error('请使用 --year 指定有效年份');
  const annualPath=join(WORKSPACE_ROOT,'data/annual-config.json');
  const annual=await readJson(annualPath).catch(e=>{if(e.code==='ENOENT')return {years:{}};throw e;});
  const curation=annual.years?.[year]||{};
  const targetAsOf=asOf||new Date().toISOString().slice(0,10);

  const [{readAtlasConfig,resolveSource},{annualView,resolveAnnualMemory}]=await Promise.all([
    import('./source-data.mjs'),
    import('./annual-data.mjs'),
  ]);
  const config=await readAtlasConfig();
  const source=await resolveSource({config});
  const {loadAtlas}=await import('./atlas-data.mjs');
  const {atlas}=await loadAtlas(undefined,{},{source});
  const basePlaceId=curation.basePlaceId||atlas.journeyLayer.journeys.find(j=>j.date?.startsWith(String(year))&&j.baseId)?.baseId;
  const view=annualView(atlas,{year,asOf:targetAsOf,basePlaceId,placeGroups:curation.placeGroups||[],includePlanned:curation.review?.includePlanned??false});
  const actual=annualView(atlas,{year,asOf:targetAsOf,basePlaceId,placeGroups:curation.placeGroups||[]});
  if(curation.memory)view.memory=resolveAnnualMemory(actual,curation.memory);

  const {graphqlData,allReposData}=input
    ?{
        graphqlData:JSON.parse(await readFile(resolve(input),'utf8')),
        allReposData:reposInput?JSON.parse(await readFile(resolve(reposInput),'utf8')):[],
      }
    :await fetchLiveGitHub(year,targetAsOf);

  const github=extractGitHubAnnualStory({
    graphqlData,
    allReposData,
    year,
    asOf:targetAsOf,
    view,
    atlas,
    previousGithub:curation.review?.github||{},
  });

  if(write){
    await commitAnnualYearGitHub(annualPath,{
      year,
      asOf:targetAsOf,
      github,
      fallbackCuration:curation,
    });
  }
  return {year,asOf:targetAsOf,annualPath,github};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const {values}=parseArgs({
    options:{
      year:{type:'string'},
      'as-of':{type:'string'},
      input:{type:'string'},
      'repos-input':{type:'string'},
      'dry-run':{type:'boolean'},
    },
  });
  if(!values.year)throw new Error('使用 --year 指定年度');
  const result=await syncGitHubAnnual({
    year:Number(values.year),
    asOf:values['as-of'],
    input:values.input,
    reposInput:values['repos-input'],
    write:!values['dry-run'],
  });
  console.log(JSON.stringify(result,null,2));
}
