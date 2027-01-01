// Ticket clocks constrain order, not a claim of actual airborne time.
export function localEpoch(date,time,zone){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!/^\d{1,2}:\d{2}$/.test(time||'')||!zone)return null;
  const [y,m,d]=date.split('-').map(Number),[h,min]=time.split(':').map(Number);
  if(m<1||m>12||d<1||d>31||h<0||h>23||min<0||min>59)return null;
  const target=Date.UTC(y,m-1,d,h,min);
  const check=new Date(target);
  if(check.getUTCFullYear()!==y||check.getUTCMonth()+1!==m||check.getUTCDate()!==d||check.getUTCHours()!==h||check.getUTCMinutes()!==min)return null;
  let fmt;
  try{fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});}
  catch{return null;}
  let utc=target;
  for(let i=0;i<4;i++){
    const parts=Object.fromEntries(fmt.formatToParts(utc).map(p=>[p.type,p.value]));
    const local=Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute);
    if(local===target)return utc/1000;
    utc+=target-local;
  }
  const finalParts=Object.fromEntries(fmt.formatToParts(utc).map(p=>[p.type,p.value]));
  const finalLocal=Date.UTC(+finalParts.year,+finalParts.month-1,+finalParts.day,+finalParts.hour,+finalParts.minute);
  return finalLocal===target?utc/1000:null;
}
