import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {commitAnnualYearGitHub,withAnnualLock,writeJsonAtomicSync} from '../plugins/travel-passport/scripts/sync-github-annual.mjs';

test('SM-059d: late 2026 GitHub sync re-reads annual-config under lock and preserves concurrent 2025 updates',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'journey-atlas-sm059d-'));
  try{
    const annualPath=join(dir,'annual-config.json');
    const preFetchSnapshot={
      schema:'annual.v1',
      years:{
        2025:{asOf:'2025-12-31',basePlaceId:'TPE',review:{note:'initial-2025'}},
        2026:{asOf:'2026-11-01',basePlaceId:'TPE',review:{headline:'keep-me'}},
      },
    };
    writeJsonAtomicSync(annualPath,preFetchSnapshot);

    const stale2026Curation=structuredClone(preFetchSnapshot.years[2026]);
    await commitAnnualYearGitHub(annualPath,{
      year:2025,
      asOf:'2025-12-31',
      github:{totalContributions:1820,queriedOn:'2026-12-11'},
      fallbackCuration:{basePlaceId:'TPE',review:{note:'updated-2025-concurrently'}},
    });
    const midDisk=JSON.parse(readFileSync(annualPath,'utf8'));
    midDisk.customMeta={owner:'atlas'};
    midDisk.years[2025].review.note='updated-2025-concurrently';
    midDisk.years[2026].review.curatedQuote='concurrent-quote';
    writeJsonAtomicSync(annualPath,midDisk);

    await Promise.all([
      commitAnnualYearGitHub(annualPath,{
        year:2024,
        asOf:'2024-12-31',
        github:{totalContributions:990,queriedOn:'2026-12-11'},
      }),
      commitAnnualYearGitHub(annualPath,{
        year:2026,
        asOf:'2026-12-11',
        github:{totalContributions:2450,queriedOn:'2026-12-11'},
        fallbackCuration:stale2026Curation,
      }),
    ]);

    const finalDoc=JSON.parse(readFileSync(annualPath,'utf8'));
    assert.equal(finalDoc.customMeta.owner,'atlas');
    assert.equal(finalDoc.years[2024].review.github.totalContributions,990);
    assert.equal(finalDoc.years[2025].review.github.totalContributions,1820);
    assert.equal(finalDoc.years[2025].review.note,'updated-2025-concurrently');
    assert.equal(finalDoc.years[2026].review.headline,'keep-me');
    assert.equal(finalDoc.years[2026].review.curatedQuote,'concurrent-quote');
    assert.equal(finalDoc.years[2026].review.github.totalContributions,2450);
    assert.deepEqual(readdirSync(dir),['annual-config.json']);
  }finally{
    rmSync(dir,{recursive:true,force:true});
  }
});

test('SM-059d: stale dead-PID lock is recovered idempotently without leaving temp files',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'journey-atlas-lock-'));
  try{
    const annualPath=join(dir,'annual-config.json');
    const lockPath=`${annualPath}.lock`;
    writeFileSync(lockPath,'999999\n1000\n','utf8');
    let ran=false;
    await withAnnualLock(annualPath,async()=>{ran=true;},{staleMs:0,timeoutMs:500});
    assert.equal(ran,true);
    assert.deepEqual(readdirSync(dir),[]);
  }finally{
    rmSync(dir,{recursive:true,force:true});
  }
});
