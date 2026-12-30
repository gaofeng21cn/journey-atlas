import test from 'node:test';
import assert from 'node:assert/strict';
import {createYearReview,selectYearReview,reviewPageSvg,reviewPageHtml} from '../plugins/travel-passport/src/year-review.mjs';
const view={year:2026,asOf:'2026-10-01',dataThrough:'2026-09-30',base:{name:'示例基地',lat:23.1,lon:113.3},metrics:{flightCount:12,flightKm:12345.6,totalKm:14000,flightHours:24,countries:2,cities:4},cities:[{name:'示例城市'}],policy:{includePlanned:true},plannedRouteIds:['PLANNED'],farthest:{name:'远方',km:5000}};
const profile={title:'在创造中前进，在旅途中发现',github:{activeDays:180,commitContributions:2400,repositoriesWithCommits:6,longestStreakDays:42},tokscale:{totalTokens:1200000000,cacheReadPercent:80},memory:{lines:['十月，12 天内 2 次出发、4 段飞行','12,345 公里 · 飞行约 24 小时']}};
test('同一年度快照生成单卡及固定九页故事，切换主题不混入未提供的数据',()=>{
 const before=structuredClone({view,profile});const base=createYearReview(view,{profile,format:'story'});
 assert.equal(base.pages.length,9);assert.equal(base.sections[2].metrics[1].value,'12,346');
 const travel=selectYearReview(base,{theme:'travel',format:'single'});assert.equal(travel.pages.length,1);assert.deepEqual(travel.sections.map(s=>s.id),['travel']);
 const creation=selectYearReview(base,{theme:'creation',format:'story'});assert.ok(!creation.pages.some(p=>p.id==='memory'||p.id==='travel'));assert.deepEqual({view,profile},before);
 assert.equal(creation.pages.length,9);
 const bare=createYearReview(view,{theme:'travel'});assert.throws(()=>selectYearReview(bare,{theme:'creation'}),/主题数据/);
});
test('九张规则由所有调用共用，单卡允许较少资料，故事不以零填补缺失来源',()=>{
 const partial=createYearReview(view,{theme:'creation',profile:{github:{activeDays:20,commitContributions:50}}});
 assert.equal(partial.pages.length,1);
 assert.throws(()=>selectYearReview(partial,{format:'story'}),/固定九张/);
 const full=createYearReview(view,{profile,format:'story'});
 for(const theme of ['life','travel','creation'])assert.equal(selectYearReview(full,{theme,format:'story'}).pages.length,9);
 assert.deepEqual(full.pages.map(p=>p.id),['cover','github','rhythm','ai','cache','travel','memory','farthest','closing']);
});
test('不接受未知主题、超范围比例或伪造缺失的GitHub数字；文本在SVG与HTML均转义',()=>{
 assert.throws(()=>createYearReview(view,{theme:'injected'}),/请选择/);
 assert.throws(()=>createYearReview(view,{profile:{tokscale:{totalTokens:4,cacheReadPercent:101}}}),/0—100/);
 assert.throws(()=>createYearReview(view,{profile:{tokscale:{totalTokens:4,sessionCount:1.5}}}),/整数/);
 assert.throws(()=>createYearReview(view,{profile:{github:{activeDays:-1,commitContributions:4}}}),/非负/);
 assert.throws(()=>createYearReview(view,{profile:{github:{activeDays:1.5,commitContributions:4}}}),/整数/);
 const m=createYearReview(view,{profile:{title:'<script>alert(1)</script>',destinations:['<foreignObject onload="x">']}});
 for(const html of [reviewPageSvg(m),reviewPageHtml(m)]){assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<foreignObject'));assert.ok(html.includes('&lt;script&gt;'));}
});
test('过长故事说明明确报错，不静默裁去事实',()=>{
 const model=createYearReview(view,{profile:{projects:[{name:'作品',description:'内容'.repeat(200)}]},format:'story'});
 const i=model.pages.findIndex(p=>p.id==='projects');assert.throws(()=>reviewPageSvg(model,i),/内容过长/);
});
test('主题切换同时更新封面，并与直接生成相同主题保持一致',()=>{
 const p={...profile,projects:[{name:'示例作品',description:'这一年完成的作品'}]};
 const base=createYearReview(view,{profile:p,format:'story'});
 for(const theme of ['travel','creation']){
  const switched=selectYearReview(base,{theme,format:'story'});
  const direct=createYearReview(view,{theme,profile:p,format:'story'});
  assert.equal(switched.title,direct.title);
  assert.deepEqual(switched.pages,direct.pages);
 }
 const creation=selectYearReview(base,{theme:'creation',format:'story'});
 assert.equal(creation.pages[0].subtitle,'创造与 AI');
 assert.ok(!creation.pages.some(p=>['travel','farthest','memory'].includes(p.id)));
 assert.ok(!createYearReview(view,{theme:'travel',profile:p,format:'story'}).pages.some(p=>p.id==='projects'));
});
test('GitHub 与旅行双节律故事字段可驱动单卡总览、九宫格创造卡与纯创造主题零旅行泄漏',async()=>{
 const {extractGitHubAnnualStory}=await import('../plugins/travel-passport/scripts/sync-github-annual.mjs');
 const days=[];
 for(let d=1;d<=30;d++){
  const dt=`2026-10-${String(d).padStart(2,'0')}`;
  days.push({date:dt,contributionCount:d===20?0:10});
 }
 const story=extractGitHubAnnualStory({
  graphqlData:{data:{viewer:{contributionsCollection:{
   totalCommitContributions:290,restrictedContributionsCount:10,totalPullRequestContributions:5,totalRepositoryContributions:3,
   contributionCalendar:{totalContributions:300,weeks:[{contributionDays:days}]},
   commitContributionsByRepository:[{repository:{nameWithOwner:'u/alpha',createdAt:'2026-10-05T00:00:00Z',primaryLanguage:{name:'Python'}},contributions:{totalCount:200}}],
  }}}},
  year:2026,asOf:'2026-10-30',
  view:{base:{id:'B'},places:[{id:'P1',name:'三星堆',first:'2026-10-20',last:'2026-10-20'}],routes:[{mode:'飞机',startDate:'2026-10-05'},{mode:'飞机',startDate:'2026-10-12'}],memory:{range:{from:'2026-10-01',to:'2026-10-15'}}},
 });
 assert.equal(story.activeDays,29);
 assert.equal(story.longestStreakDays,19);
 assert.equal(story.activeSpan.pauseDate,'2026-10-20');
 assert.equal(story.activeSpan.pausePlace,'三星堆');
 assert.equal(story.onRoad.activeFlightDays,2);
 const richView={
  ...view,
  highlights:{
   burst:{from:'2026-10-01',to:'2026-10-15',dominantMonth:10,days:15,departures:2,flightCount:4,km:8000,hours:12,shareOfYearKm:50,longitudeSpan:60,timezoneSpan:4,stops:[{name:'大阪',lon:135.5,km:2500}]},
   horizons:{newCountries:[{country:'西班牙',firstDate:'2026-10-17',cities:['巴塞罗那']}],newCities:[{name:'巴塞罗那',date:'2026-10-17'}]},
   monthly:{months:Array.from({length:12},(_,i)=>({month:i+1,actual:i===9?4:0,planned:0,total:i===9?4:0})),peakCount:4,peakMonths:[10]},
  },
 };
 const richProfile={
  ...profile,
  github:{...story,bornOnRoad:[{date:'2026-10-07',name:'japan-iptv',context:'旅途返程建仓 '}]},
  tokscale:{
   totalTokens:864848767096,cacheReadPercent:93.8,cacheReadTokens:811380049954,
   inputTokens:49252671170,outputTokens:2963549258,reasoningTokens:1252258386,
   sessionCount:54408,activeDays:318,globalRank:30,
  },
  projects:[
   {name:'One Person Lab',description:'one-person-lab (7,555) · app (5,235) · studio (1,200) · cloud (1,115)'},
   {name:'MedOPL',description:'med-autoscience (6,791) · med-autogrant (1,311) · med-autopractice'},
   {name:'Edge Fleet',description:'opl-netfleet (1,238) · opl-fleet-cockpit · opl-link'},
   {name:'Content Forge',description:'opl-slideforge (1,873) · opl-bookforge · photo-steward'},
  ],
 };
 const singleSvg=reviewPageSvg(createYearReview(richView,{profile:richProfile,format:'single'}));
 assert.ok(singleSvg.includes('29/30 天在线'));
 assert.ok(singleSvg.includes('japan-iptv'));
 const lifeStory=createYearReview(richView,{profile:richProfile,format:'story'});
 const idx8=lifeStory.pages.findIndex(p=>p.id==='creation-ai');
 const card8=reviewPageSvg(lifeStory,idx8);
 assert.ok(card8.includes('创造 × 飞行逐月双节律'));
 assert.ok(card8.includes('japan-iptv'));

 // Pure creation theme: zero travel leakage across all 9 story cards and single overview
 const creationStory=selectYearReview(lifeStory,{theme:'creation',format:'story'});
 for(let i=0;i<creationStory.pages.length;i++){
  const svg=reviewPageSvg(creationStory,i);
  assert.ok(svg.startsWith('<svg'));
  for(const leaked of ['段飞行','座新城市','新国家','三星堆','巴塞罗那','FLIGHT-DAY RESILIENCE','FLIGHTS<']){
   assert.ok(!svg.includes(leaked),`creation story page ${i} (${creationStory.pages[i].id}) should not leak "${leaked}"`);
  }
 }
 const projIdx=creationStory.pages.findIndex(p=>p.id==='projects');
 const projSvg=reviewPageSvg(creationStory,projIdx);
 assert.ok(projSvg.includes('cloud (1,115)'));
 assert.ok(projSvg.includes('med-autopractice'));

 const creationSingle=selectYearReview(lifeStory,{theme:'creation',format:'single'});
 const creationSingleSvg=reviewPageSvg(creationSingle,0);
 assert.ok(creationSingleSvg.includes('ANNUAL CREATION TELEMETRY'));
 assert.ok(creationSingleSvg.includes('54,408 次会话'));
 for(const leaked of ['段飞行','三星堆','巴塞罗那','FLIGHTS<','示例基地']){
  assert.ok(!creationSingleSvg.includes(leaked),`creation single overview should not leak "${leaked}"`);
 }

 // Gate F1: Mobile-First v3 hard font-size floor across all story cards (>= 25px) & single broadsheet (>= 18px)
 const extractFontSizes=svg=>[...svg.matchAll(/font-size="([0-9.]+)"/g)].map(m=>Number(m[1]));
 for(const storyModel of [lifeStory,creationStory]){
  for(let i=0;i<storyModel.pages.length;i++){
   const sizes=extractFontSizes(reviewPageSvg(storyModel,i));
   assert.ok(sizes.length>0);
   assert.ok(Math.min(...sizes)>=24.5,`story page ${storyModel.theme}#${i+1} (${storyModel.pages[i].id}) min font ${Math.min(...sizes)}px < 24.5px`);
  }
 }
 for(const singleSvgDoc of [singleSvg,creationSingleSvg]){
  const sizes=extractFontSizes(singleSvgDoc);
  assert.ok(Math.min(...sizes)>=18,`single broadsheet min font ${Math.min(...sizes)}px < 18px`);
 }
});

test('year review share privacy strips real name, exact repo slugs, org MRZ, and snaps home coordinates', () => {
  const view = {
    year: 2026,
    asOf: '2026-12-30',
    dataThrough: '2026-12-30',
    base: { id: 'LOC-base', name: '广州', country: '中国', lat: 23.116708, lon: 113.397245 },
    farthest: { id: 'LOC-bcn', name: '巴塞罗那', country: '西班牙', km: 9950, lat: 41.3874, lon: 2.1686 },
    metrics: { totalKm: 169866, flightKm: 142039, flightCount: 51, countries: 7, cities: 41, newCountries: 2, newCities: 19 },
    countries: ['中国', '西班牙'],
    newCountries: ['西班牙'],
    newCities: [{ name: '巴塞罗那', lat: 41.3874, lon: 2.1686 }],
    routes: [],
    plannedRouteIds: [],
    policy: { includePlanned: false },
  };
  const profile = {
    displayName: 'FENG GAO',
    publicBaseCoords: { lat: 23.1291, lon: 113.2644 },
    github: {
      activeDays: 281,
      commitContributions: 41195,
      repositoriesWithCommits: 100,
      bornOnRoad: [{ date: '2026-06-24', name: 'med-scholar-skills', publicName: '医学文献工具', context: '欧洲会议途中' }],
      topRepositories: [{ name: 'one-person-lab', commits: 7562, language: 'TypeScript', createdAt: '2026-04-02' }],
    },
    tokscale: { totalTokens: 894180136371, cacheReadPercent: 93.7, sessionCount: 63393 },
    energy: { totalKwh: 12820.47, displayWanDu: '1.28' },
  };
  const model = createYearReview(view, { theme: 'life', style: 'atlas', format: 'single', privacy: 'share', profile });
  assert.equal(model.name, '');
  assert.equal(model.base.lon, 113.2644);
  assert.equal(model.github.bornOnRoad[0].name, '医学文献工具');
  assert.equal(model.github.topRepositories[0].name, '主力项目 #01');
  const svg = reviewPageSvg(model, 0);
  assert.ok(!svg.includes('FENG'));
  assert.ok(!svg.includes('GAO'));
  assert.ok(!svg.includes('med-scholar-skills'));
  assert.ok(!svg.includes('one-person-lab'));
  assert.ok(!svg.includes('JOURNEY ATLAS'));
  assert.ok(svg.includes('YEAR IN REVIEW'));
  assert.ok(svg.includes('113.26°E'));
});
