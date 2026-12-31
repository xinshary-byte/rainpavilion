'use strict';
const KEY='rainpavilion.garden.v2', LEGACY='rainpavilion.lifeDashboard.v1';
const id=()=>Date.now().toString(36)+'x'+Math.random().toString(36).slice(2,10);
const pad=v=>('0'+v).slice(-2);
const day=(d=new Date())=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const asDate=s=>new Date(s+'T12:00:00');
const shift=(s,n)=>{const d=asDate(s);d.setDate(d.getDate()+n);return day(d)};
const monday=s=>shift(s,-((asDate(s).getDay()+6)%7));
const md=s=>Number(s.slice(5,7))+'月'+Number(s.slice(8))+'日';
const unique=a=>[...new Set(a)];
const sum=a=>a.reduce((v,x)=>v+x,0);
const level=xp=>{
  let n=1,rest=xp;
  while(rest>=n*20){rest-=n*20;n++}
  return {n,into:rest,span:20*n,gap:20*n-rest,title:TITLES[n-1]||'自在亭主'};
};
function reward(n){
  if(n<=GIFTS.length)return GIFTS[n-1];
  const names=['春雨','碧湖','月白','暖阳','暮云','落霞','松风','花朝'];
  const i=n-GIFTS.length-1,round=Math.floor(i/(GIFTS.length-1)),base=GIFTS[1+i%(GIFTS.length-1)];
  return [names[round%names.length]+'·'+base[0]+(round>=names.length?' '+(1+Math.floor(round/names.length)):''),...base.slice(1)];
}
function newLine(tpl='',a=null){
  const [name='',mode='light',near='',mid='',far='',hint='',nodes=[],curve='']=a||[];
  return {id:id(),tpl,born:day(),name,mode,goals:[near,mid,far].map(text=>({id:id(),text})),hint,remind:0,
    steps:{},nodes:(Array.isArray(nodes)?nodes:[]).map(text=>({id:id(),text})),notes:[],current:null,target:null,unit:'',
    curveName:typeof nodes==='string'?nodes:curve||'状态变化',points:[]};
}
function newArea(t=-1,choices=[]){
  return {id:id(),name:GARDEN[t]?.[0]||'',born:day(),tpl:t,icon:Math.max(0,t),
    lines:choices.map(i=>newLine(t+'-'+i,GARDEN[t][1][i]))};
}
function initial(){
  const areas=GARDEN.slice(0,5).map((_,t)=>newArea(t,[0,1]));
  return {version:2,rev:0,born:day(),max:1,name:'',cat:'小雨',areas,log:[],weekly:{},wear:{},pin:areas[0].lines[0].id};
}
const visible=d=>d.areas.filter(a=>!a.hidden);
const branches=a=>a.lines.filter(l=>!l.hidden);
const lines=d=>visible(d).flatMap(branches);
const all=d=>d.areas.flatMap(a=>a.lines);
const lookup=(d,key)=>all(d).find(l=>l.id===key);
const parent=(d,key)=>d.areas.find(a=>a.lines.some(l=>l.id===key));
const areaBy=(d,key)=>d.areas.find(a=>a.id===key);
const done=(d,key)=>d.log.some(e=>e.id===key);
const stepId=(l,date=day())=>l.id+'_'+date;
const near=l=>l.goals[0],end=l=>l.goals[2];
const pinned=d=>lines(d).find(l=>l.id===d.pin)||lines(d)[0];
const streak=events=>unique(events.map(e=>e.on)).length;
const last=(events,l)=>events.filter(e=>e.line===l.id).map(e=>e.on).sort().pop()||l.born;
const due=(d,l)=>l.remind>0&&shift(last(d.log,l),l.remind)<=day()&&!done(d,near(l).id);
const targetPct=l=>l.target>0&&l.current!==null?Math.min(100,Math.max(0,Math.round(l.current*1000/l.target)/10)):null;
// 经验只从动作推导。移除完成标记就会撤销相应经验。状态曲线与进度值永远不参与。
function stats(d,until=day()){
  const amounts=new Map(),perDate=new Map(),scored=[];
  let xp=0;
  for(const e of d.log){
    if(e.on>until)continue;
    let add=POINTS[e.kind];
    if(e.kind==='step'){
      const awarded=perDate.get(e.on)||0;
      add=Math.min(add,Math.max(0,DAILY_LIMIT-awarded));
      perDate.set(e.on,awarded+add);
    }
    xp+=add; amounts.set(e.line,(amounts.get(e.line)||0)+add);
    scored.push({...e,add});
  }
  const recent=scored.filter(e=>e.on>=shift(until,-6));
  return {xp,level:level(xp),scored,days:streak(scored),recent:streak(recent),
    asleep:!recent.length&&d.born<shift(until,-6),lineXP:l=>amounts.get(l.id)||0,
    areaXP:a=>sum(a.lines.map(l=>amounts.get(l.id)||0)),todayXP:perDate.get(until)||0};
}
function act(d,l,key,kind,text,on=day()){
  const i=d.log.findIndex(e=>e.id===key);
  if(i>=0)d.log.splice(i,1);
  else d.log.push({id:key,line:l.id,kind,text,on});
}
function advance(d,l,today=day()){
  if(done(d,near(l).id)||l.steps[today])return;
  l.steps[today]=l.hint||near(l).text;
}
function brief(d,w,ref=day()){
  const sun=shift(w,6),until=sun>ref?ref:sun,s=stats(d,until),ev=s.scored.filter(e=>e.on>=w);
  const grouped=new Map();
  for(const e of ev){if(!grouped.has(e.line))grouped.set(e.line,[]);grouped.get(e.line).push(e)}
  const busiest=[...grouped].sort((a,b)=>b[1].length-a[1].length||b[1].at(-1).on.localeCompare(a[1].at(-1).on))[0];
  const active=lines(d).filter(l=>l.born<=until);
  const calm=active.filter(l=>!grouped.has(l.id)&&l.born<=w&&!done(d,end(l).id))
      .sort((a,b)=>last(s.scored,a).localeCompare(last(s.scored,b)))[0];
  const waiting=l=>l&&near(l).text&&!s.scored.some(e=>e.id===near(l).id);
  const pick=active.find(l=>waiting(l)&&l.id===d.pin)||active.find(waiting);
  const best=busiest&&lookup(d,busiest[0]);
  const lastTwo=best?unique(busiest[1].slice().reverse().map(e=>e.text)).slice(0,2):[];
  return {growth:sum(ev.map(e=>e.add)),gap:s.level.gap,lv:s.level.n,
    best:best?{name:best.name,what:lastTwo}:null,quiet:calm?.name||'',
    next:pick?{name:pick.name,text:near(pick).text,id:pick.id}:null};
}
// 周一按当地日历换周。上周的下一步和目标原文随纸条保存，离线跨周也补齐。
function updateWeeks(d,now=day(),rebuildFrom=''){
  const wk=monday(now);
  let w=rebuildFrom?monday(rebuildFrom):Object.keys(d.weekly).sort().at(-1)||monday(d.born);
  if(w> wk)w=wk;
  while(w<=wk){
    if(!d.weekly[w]||w===wk||rebuildFrom){
      const b=brief(d,w,now);
      if(w!==wk&&d.weekly[w]){b.next=d.weekly[w].next;}
      d.weekly[w]=b;
    }
    w=shift(w,7);
  }
}
function addTemplate(d,t,i){
  let a=visible(d).find(x=>x.tpl===t);
  if(!a){a=d.areas.find(x=>x.tpl===t)||newArea(t);delete a.hidden;if(!d.areas.includes(a))d.areas.push(a)}
  const existing=a.lines.find(l=>l.tpl===t+'-'+i);
  if(existing){delete existing.hidden;return existing}
  const l=newLine(t+'-'+i,GARDEN[t][1][i]);a.lines.push(l);return l;
}
function checkData(d){
  const str=x=>typeof x==='string',validKey=k=>str(k)&&/^[a-z0-9_-]+$/i.test(k)&&k.length<100;
  const date=k=>str(k)&&/^(19[7-9]\d|20\d\d|21\d\d)-\d\d-\d\d$/.test(k)&&day(asDate(k))===k;
  const record=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
  const number=x=>x===null||Number.isFinite(x),check=ok=>{if(!ok)throw Error('这份文件看起来不是完整的雨亭存档。')};
  check(record(d)&&d.version===2&&date(d.born)&&str(d.name)&&str(d.cat)&&Array.isArray(d.areas)&&Array.isArray(d.log));
  check(Number.isInteger(d.max)&&d.max>=1&&d.max<5000&&Number.isInteger(d.rev)&&record(d.wear));
  for(const [slot,n] of Object.entries(d.wear))check(Number.isInteger(n)&&n>=2&&n<=d.max&&reward(n)[2]===slot);
  const keys=new Set(),fresh=k=>{check(validKey(k)&&!keys.has(k));keys.add(k)};
  for(const a of d.areas){
    fresh(a.id);check(date(a.born)&&str(a.name)&&Number.isInteger(a.icon)&&a.icon>=0&&a.icon<GARDEN.length&&Array.isArray(a.lines));
    check(Number.isInteger(a.tpl)&&a.tpl>=-1&&a.tpl<GARDEN.length);
    if(a.cash!==undefined){
      check(record(a.cash)&&['CNY','USD','HKD'].includes(a.cash.unit)&&Array.isArray(a.cash.items));
      const ids=new Set(a.lines.map(l=>l.id));
      for(const e of a.cash.items){
        fresh(e.id);check(date(e.on)&&Number.isSafeInteger(e.cents)&&Math.abs(e.cents)<1e14);
        check((e.kind==='worth'&&e.line===''&&!e.add)||(e.kind==='pay'&&e.cents>0&&ids.has(e.line)&&typeof e.add==='boolean'));
      }
    }
    for(const l of a.lines){
      check(l.wallet===undefined||['stock','job','side','other'].includes(l.wallet));
      fresh(l.id);check(str(l.name)&&date(l.born)&&str(l.mode)&&Object.hasOwn(MODES,l.mode)&&str(l.unit)&&str(l.curveName)&&str(l.hint)&&record(l.steps));
      check(Number.isInteger(l.remind)&&l.remind>=0&&l.remind<=3650&&number(l.target)&&number(l.current));
      check(Array.isArray(l.goals)&&l.goals.length===3&&Array.isArray(l.nodes)&&Array.isArray(l.notes)&&Array.isArray(l.points));
      for(const x of [...l.goals,...l.nodes,...l.notes]){fresh(x.id);check(str(x.text))}
      for(const n of l.notes)check(date(n.on)&&(!n.image||/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(n.image)));
      for(const p of l.points)check(Number.isFinite(p.v)&&date(p.on));
      for(const [on,text] of Object.entries(l.steps))check(date(on)&&str(text));
    }
  }
  check(record(d.weekly)&&Object.keys(d.weekly).every(w=>date(w)&&monday(w)===w));
  for(const b of Object.values(d.weekly)){
    check(record(b)&&Number.isInteger(b.lv)&&b.lv>0&&Number.isFinite(b.growth)&&Number.isFinite(b.gap)&&str(b.quiet));
    if(b.best)check(str(b.best.name)&&Array.isArray(b.best.what)&&b.best.what.every(str));
    if(b.next)check(str(b.next.text)&&validKey(b.next.id)&&str(b.next.name));
  }
  const logKeys=new Set(),lineIds=new Set(all(d).map(l=>l.id));
  for(const e of d.log){check(validKey(e.id)&&!logKeys.has(e.id)&&lineIds.has(e.line)&&str(e.kind)&&Object.hasOwn(POINTS,e.kind)&&date(e.on)&&str(e.text));logKeys.add(e.id)}
  return d;
}
