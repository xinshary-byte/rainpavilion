'use strict';
const $=q=>document.querySelector(q),escapeMap={'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const h=x=>String(x??'').replace(/[&<>"']/g,c=>escapeMap[c]);
const art=(n,c='')=>`<i aria-hidden="true" class="art ${n>=16?'gifts':''} ${c}" style="background-position:${n%4*100/3}% ${Math.floor(n%16/4)*100/3}%"></i>`;
const paths={
 gear:'M9.5 3l.6-1h3.8l.6 2.1 2.25 1.25 2.2-.45 2 3.3-1.5 1.72v3.9l1.5 1.85-2 3.32-2.3-.52-2.1 1.23-.65 2.3h-3.8l-.65-2.3-2.1-1.23-2.3.52-2-3.32 1.5-1.85v-3.9L3.05 8.2l2-3.3 2.2.45L9.5 4.1Z M15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 1 1 7.2 0',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 plus:'M5 12h14M12 5v14',close:'M5 5l14 14M19 5L5 19',next:'M9 5l7 7-7 7',back:'M15 5l-7 7 7 7',check:'M4 12l5 5L20 6',
 edit:'M4 16L16 4q2-2 4 0t0 4L8 20l-5 1Z M14 6l4 4',
 leaf:'M4 20q3-7 11-11M6 16C0 1 17 7 21 3q2 18-13 15',
 bell:'M5 16v-5a7 7 0 0 1 14 0v5l2 2H3l2-2M10 21q2 2 4 0M12 2v2',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 star:'M12 2l3.1 6.55L22 9.5l-5 4.88 1.2 6.9-6.2-3.23-6.2 3.23 1.2-6.9L2 9.5l6.9-.95Z',
 sliders:'M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
 heart:'M12 21S2 15 2 8.5A5.5 5.5 0 0 1 12 5a5.5 5.5 0 0 1 10 3.5C22 15 12 21 12 21Z',
 lock:'M6 10V8a6 6 0 0 1 12 0v2M5 10h14v11H5zM12 14v3',
 play:'M7 4l12 8-12 8z',pause:'M8 4v16m8-16v16',
 photo:'M3 6h5l2-3h4l2 3h5v14H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
};
const ic=(n,size=18)=>`<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[n]}"/></svg>`;
const btn=(op,html,c='',label='')=>`<button type="button" class="${c}" data-do="${h(op)}"${label?` aria-label="${h(label)}"`:''}>${html}</button>`;
const mini=(op,icon,title,c='')=>btn(op,ic(icon),'mini '+c,title);
const hint=t=>`<p class="muted">${t}</p>`;
const field=(title,name,val='',ph='',extra='',type='text')=>`<label class="field"><span>${title}</span><input type="${type}" name="${name}" value="${h(val)}" placeholder="${h(ph)}" ${extra}></label>`;
const submit=t=>`<button class="primary wide" type="submit">${t}</button>`;
const form=(name,body)=>`<form data-form="${name}">${body}</form>`;
const iconPick=(name,val,options)=>`<div class="pick">${options.map(([key,text])=>`<label><input type="radio" name="${name}" value="${key}" ${val===key?'checked':''}><span>${text}</span></label>`).join('')}</div>`;
const panel=$('#panel'),inner=$('#inside'),movie=$('#scene');
let D, S, currentDay=day(),safeMode=false,raw='',page=0,stack=[],toastTime,petTime,paused=false;
const at=()=>stack.at(-1)?.route||[];
const explain=(t)=>{const e=$('#toast');e.textContent=t;if(panel.open)panel.append(e);else document.body.append(e);e.classList.add('seen');clearTimeout(toastTime);toastTime=setTimeout(()=>e.classList.remove('seen'),3200)};
function readData(){
 try{raw=localStorage.getItem(KEY);D=raw?checkData(JSON.parse(raw)):initial()}
 catch{safeMode=true;D=initial()}
 updateWeeks(D);S=stats(D);
 if(!safeMode){
   const updated=JSON.stringify(D);
   try{if(raw!==updated)localStorage.setItem(KEY,updated);raw=updated}catch{safeMode=true}
 }
}
function save(fn,msg='',from=''){
 const before=S,old=D;
 try{
    if(safeMode)throw Error('无法写入本机存档。请先在设置里检查或导出原存档。');
    if(localStorage.getItem(KEY)!==raw){refresh();explain('另一页更新了存档，请重新打开刚才的操作。');return false}
    D=JSON.parse(raw);
    fn(D);
    const s=stats(D);
    D.max=Math.max(s.level.n,D.max);D.rev++;updateWeeks(D,day(),from);
    const next=JSON.stringify(D);
    localStorage.setItem(KEY,next);raw=next;S=s;
 }catch(e){D=old;S=before;explain(e.name==='QuotaExceededError'?'本地空间不足，本次未保存。请先备份，再精简手账照片。':e.message||'保存失败，原记录已保留。');return false}
 home();
 const plus=S.xp-before.xp;
 if(plus>0)celebrate();
 if(D.max>old.max)msg=`+${plus} 经验  ·  Lv.${D.max}  解锁了${reward(D.max)[0]}`;
 else if(plus>0)msg=(msg||'已经记下啦')+'  ·  +'+plus+' 经验';
 else if(plus<0)msg='已撤销，退回 '+(-plus)+' 经验';
 if(msg)explain(msg);
 return true;
}
function refresh(){shut();safeMode=false;readData();home()}
function celebrate(){
 const el=$('#vista');
 for(let i=0;i<12;i++){
  const a=document.createElement('i');a.className='spark';a.textContent='✦';a.style.cssText=`left:${27+Math.random()*45}%;top:${53+Math.random()*22}%;animation-delay:${Math.random()*.36}s`;el.append(a);setTimeout(()=>a.remove(),1850)
 }
}
function sizeWorld(){
 const box=$('#vista'),w=box.clientWidth,hh=box.clientHeight,side=Math.max(w,hh);
 const world=$('#world');world.style.cssText=`width:${side}px;height:${side}px;left:${(w-side)*.5}px;top:${Math.round((hh-side)*.74)}px`;
}
function startMovie(){
 movie.muted=true;movie.defaultMuted=true;
 if(!paused&&document.visibilityState!=='hidden')movie.play().then(()=>{$('#replay').hidden=true}).catch(err=>{if(err.name!=='AbortError')$('#replay').hidden=false});
}
function scene(){
 const url='assets/scene-'+(S.asleep?'nap':'loop')+'.mp4';
 if(movie.getAttribute('src')!==url){movie.src=url;movie.load();if(!paused)startMovie();else movie.pause()}
 let str='';
 for(const n of Object.values(D.wear)){
  const [,idx,slot,x,y,width,turn]=reward(n);
  if(!width)continue;
  str+=`<b class="prop slot-${slot}" style="left:${x}%;top:${y}%;width:${width}%;--turn:${turn}deg;--hue:${35*Math.ceil(Math.max(0,n-GIFTS.length)/(GIFTS.length-1))}deg">${art(idx)}</b>`;
 }
 if(S.asleep)str+='<span class="dream">z ᶻ</span>';
 if($('#scenery').innerHTML!==str)$('#scenery').innerHTML=str;
 const p=pinned(D);
 $('#wish').innerHTML=btn('wishes',art(12)+`<span class="mission"><b>主线心愿 <em></em></b><strong>${p?h(end(p).text):'许下你的心愿'}</strong></span>`+ic('next',16),'wish');
 sizeWorld();
}
const themes=['#3c7160','#9e6229','#ad5450','#855b8c','#347480','#84634a','#a95265','#52739a'];
const actives=()=>lines(D).filter(l=>l.steps[day()]);
function areaCard(a){
 let ls=branches(a),n=a.icon,xp=S.areaXP(a),r=ls.filter(l=>due(D,l)).length;
 const chips=a.tpl===1?btn('area:'+a.id,'总财富','chip')+btn('incomePick:'+a.id,'记收入','chip'):ls.slice(0,2).map(l=>btn('line:'+l.id,h(l.name),'chip')).join('');
 return `<article class="realm area${n}" style="--tone:${themes[n]}">
  <button class="whole" data-do="area:${a.id}" aria-label="打开${h(a.name)}"></button>
  ${art(n,'realm-art')}
  <div class="realm-text"><div class="realm-title"><strong>${h(a.name)}</strong>${r?`<small>${ic('bell',14)} ${r}</small>`:''}${xp?`<small class="xp-tag">${xp} EXP</small>`:''}</div>
   <div class="chips">${chips||btn('addLine:'+a.id,'＋ 新分支','chip')}${ls.length>2&&a.tpl!==1?`<span>+${ls.length-2}</span>`:''}</div>
   <div class="tiny">${ls.length} 条分支</div>
  </div><span class="enter">${ic('next',17)}</span></article>`;
}
function board(){
 const a=visible(D),pages=Math.max(Math.ceil(a.length/5),1);page=Math.max(0,Math.min(pages-1,page));
 const items=a.slice(5*page,5*page+5);
 $('#areas').innerHTML=`<div class="area-title"><h1>${ic('leaf',22)}${D.name?h(D.name)+'的领域':'我的领域'}</h1><div class="grow"></div>
 ${pages>1?mini('prev','back','上一页')+'<small>'+(1+page)+' / '+pages+'</small>'+mini('next','next','下一页'):''}
 ${btn('templates',ic('grid',16)+'模板库','template-btn')}</div>
 <div class="grid">${items.map(areaCard).join('')}${btn('areaForm',ic('plus',22)+'添加领域','new-area')}</div>`;
}
function home(){
 const s=S.level;
 $('#top').innerHTML=`<div class="brand">${art(30)}<div><strong>雨亭</strong><em>Rain Pavilion</em></div></div>
 ${btn('growth',`<div class="xp-row"><strong>Lv.${s.n}</strong><b>${h(s.title)}</b><span>${s.into} / ${s.span} EXP</span></div><div class="gauge"><i style="width:${100*s.into/s.span}%"></i></div>`,'level')}
 ${btn('history',art(31)+`<span>连续推进 <strong>${S.days}</strong> 天</span>`,'streak')}
 <span class="grow"></span>
 <a class="brand-link" href="notes.html" target="_blank" rel="noopener">${ic('book',19)}<span>品牌笔记</span></a>
 ${mini('settings','gear','设置','settings')}`;
 scene();board();
 let ready=actives().filter(l=>!done(D,stepId(l))).length;
 $('#dock').innerHTML=[['today',8,'今日一步'],['week',9,'每周小结'],['dress',10,'家园装扮'],['growth',11,'成长图鉴']].map(([op,i,label])=>btn(op,art(i)+`<span>${label}</span>${op==='today'&&ready?`<b>${ready}</b>`:''}`,'port '+op)).join('');
 if(safeMode)$('#top').insertAdjacentHTML('beforeend',btn('settings','未存档','warn'));
}
function render(scroll=0){
 if(!stack.length){shut();return}
 const [name,key,arg,opt]=at(),out=screens[name](key,arg,opt);
 if(!out){shut();return}
 const [title,body,mode='']=out;
 inner.innerHTML=`<div class="panel-head">${stack.length>1?mini('back','back','返回'):ic('leaf',22)}<h2 id="panel-title">${h(title)}</h2>${mini('close','close','关闭')}</div><div class="panel-body ${mode}">${body}</div>`;
 if(!panel.open)panel.showModal();
 const hidden=inner.querySelectorAll?.('[data-mode][hidden] input, [data-mode][hidden] textarea');
 if(hidden)for(const field of hidden)field.disabled=true;
 $('.panel-body').scrollTop=scroll;
}
const scrollTop=()=>$('.panel-body')?.scrollTop||0;
function go(...route){if(stack.length)stack.at(-1).y=scrollTop();stack.push({route,y:0});render()}
function swap(...route){stack.pop();stack.push({route,y:0});render()}
function back(){stack.pop();render(stack.at(-1)?.y||0)}
function shut(){stack=[];if(panel.open)panel.close();document.body.append($('#toast'));inner.innerHTML=''}
function again(){render(scrollTop())}
function change(fn,msg,from){if(save(fn,msg,from))again()}
function gauge(l){
 const pc=targetPct(l);
 if(pc===null)return '填入目标和当前值';
 return `<span class="small-gauge"><i style="width:${pc}%"></i></span> ${pc}%`;
}
function status(l){
 return l.mode==='track'?gauge(l):l.mode==='diary'?`记录了 ${unique(l.notes.map(n=>n.on)).length} 天`:`点亮 ${l.nodes.filter(n=>done(D,n.id)).length} / ${l.nodes.length}`;
}
function lineRow(l){
 return btn('line:'+l.id,`<div><div class="row-head">${due(D,l)?ic('bell',16):''}<strong>${h(l.name)}</strong><small>${S.lineXP(l)} EXP</small></div><div class="row-mid">${h(near(l).text)}</div><small>${status(l)}</small></div>`+ic('next'),'list-card');
}
const screens={
 courtyard(){
  return ['好友串门','<div class="lead">'+art(9)+'<div><b>邀请朋友来坐坐</b>'+hint('一位好友，一座你们两人的小院。')+'</div></div>'+
    hint('打开账号版，用各自的 ChatGPT 账号登录。点「串门」生成好友码，朋友申请后，你点同意就能互访。')+
    hint('好友能看到昵称、猫名和装扮。财富、手账和目标由你自己保管。')+
    '<a class="primary wide" target="_blank" rel="noopener noreferrer" href="https://rain-pavilion-garden-x7k9.l607.chatgpt.site/">打开雨亭账号版 '+ic('next',16)+'</a>'+
    hint('这里的进度只保存在当前浏览器。想带过去，可以先导出备份，再到账号版的设置里导入。导入会替换账号里的进度。')+
    btn('export','导出本机备份','ghost wide')+btn('close','继续在本机玩','plain wide')]
 },
 area(key){const a=areaBy(D,key);if(a&&!a.hidden)return a.tpl===1?Wallet.view(a):screens.treeArea(key)},
 treeArea(key){
  const a=areaBy(D,key);if(!a||a.hidden)return;
  const ls=branches(a),xp=S.areaXP(a),actions=S.scored.filter(e=>a.lines.some(l=>l.id===e.line));
  return [a.name,`<div class="lead">${art(a.icon)}<div><b>${xp} 经验 · 推进 ${streak(actions)} 天</b>${hint('近期目标已完成 '+ls.filter(l=>done(D,near(l).id)).length+' / '+ls.length+' · '+ls.filter(l=>due(D,l)).length+' 条提醒')}</div>${mini('areaForm:'+key,'edit','编辑领域')}</div>
  <div class="rows">${ls.map(lineRow).join('')||hint('在这里放下你想慢慢做的事。')}</div>
  ${btn('addLine:'+key,ic('plus')+'添加分支','primary wide')}`]
 },
 line(key,tab){
  const l=lookup(D,key);if(!l||l.hidden||parent(D,key).hidden)return;
  if(!tab&&parent(D,key).tpl===1&&Wallet.role(l)==='stock')return Wallet.stock(l);
  tab=tab||'goals';
  const sections={goals:'目标',play:{track:'进度',light:'节点',diary:'手账'}[l.mode],curve:'状态曲线',log:'足迹'};
  return [l.name,`<div class="row-head trail"><span>${h(parent(D,key).name)} · ${S.lineXP(l)} 经验 · 推进 ${streak(S.scored.filter(e=>e.line===key))} 天</span>${mini('lineForm:'+key,'edit','编辑分支')}</div>
    <div class="tabs">${Object.keys(sections).map(k=>btn('tab:'+k,sections[k],tab===k?'on':'')).join('')}</div>
    ${({goals:goalsView,play:playView,curve:curveView,log:logView}[tab])(l)}`]
 },
 wishes(){
  return ['主线心愿',hint('选一条终极目标，挂在亭子里。')+lines(D).map(l=>btn('pin:'+l.id,`<div><small>${h(parent(D,l.id).name)} · ${h(l.name)}</small><strong>${h(end(l).text)}</strong></div>${ic(pinned(D)?.id===l.id?'check':'star')}`,'list-card '+(l.id===pinned(D)?.id?'selected':''))).join('')+btn('templates','挑选分支','ghost wide')]
 },
 today(){
  const ls=lines(D),active=actives(),waiting=ls.filter(l=>!l.steps[day()]&&!done(D,near(l).id)).sort((l,r)=>Number(due(D,r))-Number(due(D,l))||Number(r.id===D.pin)-Number(l.id===D.pin));
  return ['今日一步',`<div class="lead">${art(8)}<div><strong>${md(day())}</strong>${hint(S.todayXP?'今天的行动经验已经收好啦。':'今天完成一小步，收下 2 点经验。')}</div></div>${active.map(stepView).join('')}
    ${waiting.length?'<h3>从近期目标里挑一件</h3>':''}${waiting.map(l=>`<div class="piece row-head"><div><small>${due(D,l)?'小提醒 · ':''}${h(parent(D,l.id).name)} · ${h(l.name)}</small><p>${h(near(l).text)}</p></div>${btn('push:'+l.id,'推进它','jade')}</div>`).join('')}
    ${!waiting.length&&!active.length?hint('今天可以歇一歇，或是为喜欢的分支写个新目标。')+btn('templates','去挑选分支','ghost wide'):''}`]
 },
 step(key){
  const l=lookup(D,key);if(!l)return;
  return ['改改今天这一步',form('step',field('今天想做什么','text',l.steps[day()],'','required maxlength="130"')+submit('就做这个'))+btn('cancelStep:'+key,'今天先放下','ghost wide')]
 },
 history(){return ['推进足迹',hint('每个有行动的日子点亮一枚爪印。休息时只暂停，回来可以接着走。')+historyList(S.scored)]},
 logItem(key){const e=D.log.find(z=>z.id===key);if(!e)return;return ['撤销完成',hint(h(e.on)+' · '+h(lookup(D,e.line).name))+`<p>${h(e.text)}</p>`+hint('只会退回这次得到的经验。已解锁的摆件会保留。')+btn('undo:'+key,'撤销这次完成','primary wide')]},
 nextGoal(key,i){
  return ['开启新的'+GOALS[i],form('nextGoal',hint('完成过的目标会留在足迹里。')+field('接下来想做到什么','text','','','required maxlength="90"')+(i==='0'?field('可以先做什么','hint','','留空就用近期目标','maxlength="130"'):'')+submit('记下来'))]
 }
};

function stepView(l){
 const finished=done(D,stepId(l));
 return `<div class="piece step ${finished?'finished':''}">
 <div class="row-head"><small>今日一步 · ${h(l.name)}</small>${finished?btn('toggleStep:'+l.id,'撤销','plain'):mini('step:'+l.id,'edit','修改今天的一步')}</div>
 ${btn('toggleStep:'+l.id,`<i class="box">${finished?ic('check'):''}</i><strong>${h(l.steps[day()])}</strong>`,'step-line',finished?'撤销今天的一步':'完成今天的一步')}</div>`;
}
function goalsView(l){
 let out=l.steps[day()]?stepView(l):'';
 l.goals.forEach((g,i)=>{
  const ok=done(D,g.id);
  out+=`<section class="piece goal ${ok?'finished':''}"><div class="row-head"><small>${i===2?ic('star',15):''}${GOALS[i]}</small><small>${ok?'已完成':'+'+POINTS[KIND[i]]+' 经验'}</small></div>
  <div class="row-head"><strong>${h(g.text)}</strong>${mini('goal:'+l.id+':'+i,'edit','编辑'+GOALS[i])}</div><div class="bar">
  ${i===0&&!ok&&!l.steps[day()]?btn('push:'+l.id,'推进它','jade'):''}
  ${i===2&&pinned(D)?.id!==l.id?btn('pin:'+l.id,'挂到亭子里','ghost'):''}
  ${ok?btn('nextGoal:'+l.id+':'+i,'写下新目标','ghost'):''}
  ${btn('finish:'+l.id+':'+i,ic('check',16)+(ok?'撤销完成':'完成目标'),'plain')}</div></section>`;
 });
 return out+btn('tab:play',MODES[l.mode]+' · '+status(l),'ghost wide');
}
function playView(l){
 let x='';
 if(l.mode==='track'){
  x=`<div class="big-pct">${gauge(l)}</div>`+form('track',`<div class="columns">${field('当前值','current',l.current,'请填写','required step="any"','number')}${field('目标值','target',l.target,'请填写','required step="any" min="0"','number')}</div>`+field('单位（可选）','unit',l.unit,'页、分钟、件…','maxlength="12"')+submit('更新进度'))+hint('修改数字只更新进度条。完成行动后，回到目标页打勾。')
 }else if(l.mode==='light'){
  x=hint('走到哪里，就点亮哪里。轻触亮起的星星可以撤销。')+
   l.nodes.map(n=>btn('light:'+l.id+':'+n.id,`<span class="starbox">${ic('star',22)}</span>${h(n.text)}`,'node '+(done(D,n.id)?'lit':''))).join('')+
   btn('nodes:'+l.id,ic('edit',16)+'编辑节点','ghost wide');
 }else{
  x=`<h3>${status(l)}</h3>`+form('note',`<textarea name="text" maxlength="1800" placeholder="有什么想让以后的自己记得？" aria-label="手账内容"></textarea>
   <div class="bar"><label class="file ghost">${ic('photo')}<span id="photo-caption">选照片</span><input name="photo" type="file" accept="image/*"></label><button class="jade" type="submit">收进手账</button></div>
   <img id="photo-preview" hidden alt="即将保存的照片">`)+hint('同一天记多次也只算一天。照片会压缩保存在这个浏览器。')+
   l.notes.slice().reverse().map(n=>`<div class="piece"><div class="row-head"><small>${h(n.on)}</small>${mini('removeNote:'+l.id+':'+n.id,'trash','删除手账')}</div><p class="pre">${h(n.text)}</p>${n.image?`<img src="${h(n.image)}" alt="手账照片" loading="lazy">`:''}</div>`).join('')
 }
 return x+btn('switch:'+l.id,'更换玩法','plain wide');
}
function chart(l){
 const ps=l.points;if(!ps.length)return '<div class="empty-graph">在这里留下一条属于自己的曲线</div>';
 const vs=ps.map(p=>p.v),min=Math.min(...vs),max=Math.max(...vs),range=max-min;
 const xy=vs.map((v,i)=>[vs.length===1?165:10+310*i/(vs.length-1),range?105-88*(v-min)/range:60]);
 const points=xy.map(p=>p.join(',')).join(' ');
 return `<div class="plot"><div class="row-head"><strong>${h(l.curveName)}</strong><b>${h(vs.at(-1))}</b></div>
 <svg viewBox="0 0 330 120" role="img" aria-label="按日期记录的状态曲线">
 <defs><linearGradient id="lake" x2="0%" y2="100%"><stop stop-color="#6daf95" stop-opacity=".38"/><stop offset="1" stop-color="#6daf95" stop-opacity=".02"/></linearGradient></defs>
 <path d="M10 17H320 M10 61H320 M10 105H320" stroke="#d5ddcf" stroke-dasharray="4 4"/>
 <polygon points="${xy[0][0]},115 ${points} ${xy.at(-1)[0]},115" fill="url(#lake)"/>
 <polyline points="${points}" stroke="#387e6c" stroke-width="2.5" stroke-linejoin="round" fill="none"/>
 ${xy.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i===vs.length-1?4:2.4}" fill="#367362"><title>${h(ps[i].on)} · ${h(vs[i])}</title></circle>`).join('')}</svg>
 <div class="row-head"><small>${md(ps[0].on)}</small><small>${md(ps.at(-1).on)}</small></div></div>`;
}
function curveView(l){
 const existing=l.points.find(v=>v.on===day());
 return chart(l)+hint('资产、收入或其他变化都可以记。只画曲线，涨跌都不影响经验和连续天数。')+
 form('curve',field('曲线名称','name',l.curveName,'例如资产变化','required maxlength="24"')+`<div class="columns">${field('日期','on',day(),'','required min="1970-01-01" max="'+day()+'"','date')}${field('状态值','value',existing?.v,'可以是负数','required step="any"','number')}</div>`+submit('保存这个日期的值'))+
 hint('每个日期只留一个值，重新保存即可修改。')+l.points.slice().reverse().map(p=>`<div class="row-head divided"><span>${h(p.on)}　${h(p.v)}</span>${mini('dropPoint:'+l.id+':'+p.on,'trash','删除状态值')}</div>`).join('');
}
function historyList(events){
 if(!events.length)return hint('小院里很安静，哪天想来就来。');
 return events.slice().reverse().sort((a,b)=>b.on.localeCompare(a.on)).map(e=>`<div class="row-head divided"><div><small>${h(e.on)} · ${h(lookup(D,e.line).name)}${e.add?' · +'+e.add+' 经验':''}</small><p>${h(e.text)}</p></div>${POINTS[e.kind]?btn('logItem:'+e.id,'撤销','plain'):''}</div>`).join('')
}
function logView(l){
 return `<div class="bar">${btn('remind:'+l.id,ic('bell')+(l.remind?'提醒间隔 '+l.remind+' 天':'设置提醒'),'ghost')}</div>`+historyList(S.scored.filter(e=>e.line===l.id));
}
function chooseMode(mode){
 return `<h3>这个分支想怎么玩</h3><div class="modepick">${Object.entries(MODES).map(([k,v],i)=>`<label><input type="radio" value="${k}" name="mode" ${k===mode?'checked':''}><span>${art([0,12,8][i])}<span><strong>${v}</strong><small>${['自己填当前值和目标值','把想走的阶段写成节点','只看留下记录的天数'][i]}</small></span></span></label>`).join('')}</div>`;
}
function setupMode(l,mode){
 return `<div id="mode-settings"><div data-mode="track" ${mode==='track'?'':'hidden'}><div class="columns">${field('当前值','current',l.current,'稍后也能填','step="any"','number')}${field('目标值','target',l.target,'由你决定','step="any" min="0"','number')}</div>${field('单位','unit',l.unit,'例如页','maxlength="12"')}</div>
 <label class="field" data-mode="light" ${mode==='light'?'':'hidden'}>阶段节点，每行写一个<textarea name="nodes" maxlength="2000" placeholder="整理想法&#10;尝试动手&#10;分享成果">${h(l.nodes.map(n=>n.text).join('\n'))}</textarea></label></div>`;
}
function setMode(l,data){
 l.mode=data.get('mode')||l.mode;
 if(l.mode==='track'){
  for(let key of ['current','target'])l[key]=data.get(key)===''?null:finite(data.get(key));
  if(l.target!==null&&l.target<=0)throw Error('目标值要大于零，暂时不确定可以留空。');
  l.unit=clean(data,'unit');
 }
 if(l.mode==='light'){
  const rows=unique(data.get('nodes').split(/\n/).map(s=>s.trim()).filter(Boolean));
  if(!rows.length)throw Error('先写下想点亮的阶段。');
  const old=l.nodes;l.nodes=rows.map(text=>old.find(n=>n.text===text)||{id:id(),text});
 }
}
function goalFields(l,idx=null){
 return GOALS.map((name,i)=>idx!==null&&i!==idx?'':field(name,'goal'+i,l.goals[i].text,['眼下最想做什么','接下来想走到哪里','你最想实现的愿望'][i],'required maxlength="90"')+(i===0?field('今天可以先做什么（可选）','hint',l.hint,'留空就用近期目标','maxlength="130"'):'')).join('')
}
Object.assign(screens,{
 templates(){
  const ls=lines(D);
  return ['挑选自己的领域',form('templates',(!D.custom?'<div class="columns">'+field('你的称呼','name',D.name,'可留空','maxlength="16"')+field('小猫的名字','cat',D.cat,'小雨','maxlength="12"')+'</div>':'')+hint('选你想经营的分支。取消勾选会收起记录，随时可以恢复。')+
    GARDEN.map(([title,rows],t)=>{
      let chosen=rows.filter((r,i)=>ls.some(l=>l.tpl===t+'-'+i)).length;
      return `<details class="tmpl" ${t===0?'open':''}><summary>${art(t)}<strong>${title}</strong><small>${chosen?'已经选了 '+chosen+' 条':'展开挑选'}</small>${ic('next')}</summary>${rows.map((r,i)=>`<label class="checkline"><input type="checkbox" name="tpl" value="${t}-${i}" ${ls.some(l=>l.tpl===t+'-'+i)?'checked':''}><span>${r[0]}<small>${r[4]}</small></span></label>`).join('')}</details>`;
    }).join('')+`<div class="sticky">${btn('clearTemplates','清除选择','plain')}<button type="submit" class="jade">选好了</button></div>`)]
 },
 areaForm(key){
  const a=key?areaBy(D,key):newArea();
  return [key?'编辑领域':'添加领域',form('areaForm',field('领域名字','name',a.name,'想经营生活的哪个部分？','required maxlength="20"')+'<h3>挑个图案</h3>'+iconPick('icon',a.icon,GARDEN.map((r,i)=>[i,art(i)+r[0]]))+submit(key?'保存':'创建并添加分支'))+
   (key?btn('move:'+key,'移到最前面','ghost wide')+btn('hideArea:'+key,'删除领域','plain danger wide'):btn('templates','去模板库挑选','ghost wide'))]
 },
 addLine(key){
  const a=areaBy(D,key);if(!a||a.hidden)return;
  const t=a.tpl>=0?a.tpl:a.icon;
  return ['添加分支',btn('create:'+key+':blank','自己写一条','primary wide')+hint('也可以从模板开始。名字、目标和玩法都能改。')+GARDEN.map(([title,rows],j)=>`<details class="tmpl" ${j===t?'open':''}><summary>${art(j)}<strong>${title}</strong>${ic('next')}</summary>${rows.map((r,i)=>btn('create:'+key+':'+j+'-'+i,`<div><strong>${r[0]}</strong><small>${r[4]}</small></div>${ic('plus')}`,'list-card')).join('')}</details>`).join('')]
 },
 create(key,val){
  const [t,i]=val.split('-'),l=newLine('',val==='blank'?null:GARDEN[t][1][i]);
  return ['新分支',form('create',field('分支名字','name',l.name,'写下想做的事','required maxlength="28"')+chooseMode(l.mode)+setupMode(l,l.mode)+goalFields(l)+submit('加入我的领域'))]
 },
 lineForm(key){
  const l=lookup(D,key);if(!l)return;
  return ['编辑分支',form('lineForm',field('名字','name',l.name,'','required maxlength="28"')+goalFields(l)+submit('保存'))+btn('remind:'+key,ic('bell')+'设置提醒','ghost wide')+btn('switch:'+key,'更换玩法','ghost wide')+btn('hideLine:'+key,'删除分支','danger plain wide')]
 },
 goal(key,i){return [GOALS[i],form('goal',goalFields(lookup(D,key),Number(i))+submit('保存'))]},
 remind(key){
  const l=lookup(D,key);
  return ['分支提醒',form('remind',hint('这条分支安静了多久，才在园里亮起小铃铛？只在打开游戏时提醒。')+field('间隔天数，留空关闭','remind',l.remind||'','','min="1" max="3650" step="1"','number')+submit('保存'))]
 },
 switch(key){
  const l=lookup(D,key);
  return ['更换玩法',form('switch',hint('平时只玩选定的这一种。切换后原有进度和手账仍在，切回来就能看见。')+chooseMode(l.mode)+setupMode(l,l.mode)+submit('确认玩法'))]
 },
 nodes(key){const l=lookup(D,key);return ['编辑节点',form('nodes',setupMode(l,'light')+hint('同名节点保留点亮状态，改名后可重新点亮。')+submit('保存节点'))]},
 removeNote(key,n){return ['删除这篇手账',hint('删除后文字和照片不能恢复，经验不变。')+btn('dropNote:'+key+':'+n,'确认删除','primary wide')]},
 hideArea(key){return ['删除领域',hint('「'+h(areaBy(D,key).name)+'」和里面的分支会从首页移除。记录和经验保留，随时可以去设置里恢复。')+btn('removeArea:'+key,'确认移除','primary wide')]},
 hideLine(key){return ['删除分支',hint('「'+h(lookup(D,key).name)+'」会从领域里移除。记录和经验保留，随时可以去设置里恢复。')+btn('removeLine:'+key,'确认移除','primary wide')]}
});

function earlier(){
 try{return localStorage.getItem(LEGACY)}catch{return null}
}
function legacyNotes(){
 let b;
 try{b=JSON.parse(earlier());if(!Array.isArray(b?.boards))throw Error()}catch{return hint('还有一份旧版存档，可以下载原文件查看。')}
 let notes=(b.notes||[]).map(t=>`<p>${h(t.date)}　${h(t.text)}</p>`).join('');
 const rows=b.boards.map(a=>`<div class="piece"><strong>${h(a.name)}</strong><p>${h(a.goal||'')}</p>
 ${a.type==='numeric'?h(a.current)+' / '+h(a.target)+' '+h(a.unit):''}
 ${(a.items||[]).map(e=>`<p>${e.lit?'✦':'◇'} ${h(e.text)}</p>`).join('')}
 ${(a.entries||[]).map(e=>`<p>${h(e.date)}　${h(e.text)}</p>${e.img&&/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(e.img)?`<img src="${h(e.img)}" alt="旧版照片" loading="lazy">`:''}`).join('')}</div>`).join('');
 return rows+notes+(b.comfort||[]).map(c=>`<p>${h(c)}</p>`).join('')+(b.stocks||[]).map(x=>`<p>${h(x.symbol)}　${h(x.shares)} 股 · ${h(x.cost)} / ${h(x.price)}</p>`).join('')+hint(h(b.dailyGoal?.text||''))
}
function weekScreen(w=monday(day())){
 const b=D.weekly[w]||brief(D,w),prev=shift(w,-7),next=shift(w,7),sun=shift(w,6);
 const words=[
   b.growth?`这周攒下了 <b>${b.growth} 点经验</b>，离 Lv.${b.lv+1} 还差 ${b.gap} 点。`:`这周新增 0 点经验，离 Lv.${b.lv+1} 还差 ${b.gap} 点。`,
   b.best?`这周你走得最多的是「${h(b.best.name)}」。${b.best.what.map(t=>'“'+h(t)+'”').join('、')}，都记在这里了。`:'这周还没有写下新的足迹。亭子里的灯一直亮着。',
   b.quiet?`「${h(b.quiet)}」${day()<sun?'这几天在休息':'安静了一周'}，想起时再去看看吧。`:D.born>w?'小猫还在熟悉新家，先让每条分支自在地住下来。':'这周没有一直睡着的分支。',
   b.next?`下周，或许可以从「${h(b.next.name)}」开始。<strong>${h(b.next.text)}</strong>`:'下周想做什么，等有灵感的时候再写下来吧。'
 ];
 return ['每周小结',`<div class="weeknav">${D.weekly[prev]?mini('weekNav:'+prev,'back','上一周'):'<i></i>'}<b>${w.slice(0,4)} 年 · ${md(w)} 至 ${md(sun)}</b>${w<monday(day())?mini('weekNav:'+next,'next','下一周'):'<i></i>'}</div>
 <article class="letter">${art(9)}<h3>${D.name?'给'+h(D.name):'亭里的一张纸条'}</h3>${words.map((t,i)=>`<p>${i===3&&b.next&&lines(D).some(l=>l.id===b.next.id)?btn('line:'+b.next.id,t,'letter-wish'):t}</p>`).join('')}<em>${h(D.cat)} 留</em></article>`,'note-paper']
}
function collection(dress){
 let cards='';
 for(let i=2;i<=Math.max(GIFTS.length,D.max+1);i++){
  const [name,idx,slot]=reward(i),open=i<=D.max,wearing=D.wear[slot]===i;
  let inside=`${art(idx)}<b>${h(name)}</b><small>${!open?ic('lock',12)+' Lv.'+i:wearing?'已装扮':dress?(slot==='head'||slot==='neck'?'戴上':'摆放'):'Lv.'+i+' · 已解锁'}</small>`;
  cards+=open?btn('wear:'+i,inside,'gift '+(wearing?'selected':'')):`<div class="gift locked">${inside}</div>`;
 }
 return `<div class="collection">${cards}</div>`
}
Object.assign(screens,{
 week:weekScreen,
 growth(){
  const lv=S.level;
  return ['成长图鉴',`<div class="lead">${art(11)}<div><b>Lv.${lv.n} · ${lv.title}</b>${hint('累计 '+S.xp+' 经验 · 距下一级还差 '+lv.gap)}</div></div>
   <details class="piece"><summary>经验怎么算</summary><p>每日一步 +2，整个家园每天最多 +2。完成近期、中期和终极目标，分别 +10、+40、+150。撤销时按原记录重算。</p><p>进度、点亮、手账和状态变化都不加分。休息不扣经验，已经拿到的小物也不会收回。</p></details>${btn('history','查看推进足迹','ghost wide')}<h3>升级礼物</h3>${collection(false)}`]
 },
 dress(){
  const n=reward(D.max+1);
  return ['家园装扮',`<div class="lead">${art(10)}<div><strong>${h(D.cat)}的收藏</strong>${hint('下一件礼物是「'+h(n[0])+'」。')}</div></div>${hint('点一下戴上或摆放，再点一下收起。头饰和领饰各选一件。')}${collection(true)}`]
 },
 settings(){
  return ['我的雨亭',form('profile',`<div class="columns">${field('你的称呼','name',D.name,'可留空','maxlength="16"')}${field('小猫的名字','cat',D.cat,'小雨','required maxlength="12"')}</div>${submit('保存名字')}`)+
   `<div class="two">${btn('templates',ic('grid')+'挑选模板','ghost')}${btn('reclaim','已移除的内容','ghost')}${btn('pause',ic(paused?'play':'pause')+(paused?'播放动画':'暂停动画'),'ghost')}<a class="ghost" href="notes.html" target="_blank" rel="noopener">${ic('book')}品牌笔记</a></div>
   <h3>我的存档</h3>${btn('courtyard','账号版与好友串门','ghost wide')}${hint('文字和照片只保存在这个浏览器，没有云同步。共用这个浏览器的人也能看到。清理网站数据或换设备前，请先备份。')}
   ${safeMode?hint('当前为临时预览，未覆盖原存档。请检查存储权限或下载原文件。'):''}
   <div class="two">${btn('export','导出备份','ghost')}<label class="file ghost">导入备份<input type="file" id="backup" accept=".json,application/json"></label></div>
   ${earlier()?btn('old','查看和下载旧版记录','ghost wide'):''}`]
 },
 old(){return ['旧版记录',hint('这里保留旧版内容。以前的分数不会算进新游戏。')+btn('legacyExport','下载完整旧存档','ghost wide')+legacyNotes()]},
 reclaim(){
  const row=(name,op)=>`<div class="piece row-head"><b>${h(name)}</b>${btn(op,'恢复','ghost')}</div>`;
  return ['已移除的内容',D.areas.map(a=>a.hidden?row(a.name,'restoreArea:'+a.id):a.lines.filter(l=>l.hidden).map(l=>row(a.name+' · '+l.name,'restoreLine:'+l.id)).join('')).join('')||hint('暂时没有移除的领域或分支。')]
 },
 importConfirm(){return ['恢复备份',hint(`这份备份里有 ${visible(incoming).length} 个领域、${lines(incoming).length} 条分支，累计 ${stats(incoming).xp} 经验。`)+hint('恢复会覆盖当前游戏存档。想保留现在的进度，请先导出。')+btn('export','先导出当前存档','ghost wide')+btn('acceptBackup','确认恢复','primary wide')]}
});
let incoming=null;
function download(text,name){
 const el=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:'application/json'}));el.href=url;el.download=name+'-'+day()+'.json';el.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function giftToggle(n){
 if(n<2||n>D.max)return;
 const [name,,slot]=reward(n),worn=D.wear[slot]===n;
 if(save(d=>{if(worn)delete d.wear[slot];else d.wear[slot]=n},(worn?'收好了':'装扮了')+'「'+name+'」'))shut()
}
function profilePet(){
 const el=$('#hello');el.textContent=D.cat+(S.asleep?'睡得正香。':S.recent?'轻轻蹭了蹭你的手。':'在陪你听雨。');el.classList.add('visible');clearTimeout(petTime);petTime=setTimeout(()=>el.classList.remove('visible'),2300)
}
function action(cmd){
 const [op,k,v]=cmd.split(':'),l=lookup(D,k);
 if(Object.hasOwn(screens,op)){go(op,k,v);return}
 switch(op){
  case 'prev':page--;board();break;
  case 'next':page++;board();break;
  case 'close':shut();break;
  case 'back':back();break;
  case 'weekNav':swap('week',k);break;
  case 'tab':swap('line',at()[1],k);break;
  case 'play':paused=false;startMovie();break;
  case 'pause':paused=!paused;if(paused)movie.pause();else startMovie();again();break;
  case 'pet':profilePet();break;
  case 'move':if(save(d=>{const a=areaBy(d,k);d.areas=[a,...d.areas.filter(o=>o!==a)]},'已经移到最前面')){page=0;board();shut()}break;
  case 'pin':if(save(d=>{d.pin=k},'心愿挂好啦'))shut();break;
  case 'push':
   if(save(d=>advance(d,lookup(d,k)),'今天就从这里开始吧')){render(0);if(at()[0]==='today')$('.step-line[data-do="toggleStep:'+k+'"]')?.closest('.piece').scrollIntoView({block:'nearest'})}break;
  case 'toggleStep':change(d=>{const x=lookup(d,k);if(x.steps[day()])act(d,x,stepId(x),'step',x.steps[day()])},done(D,stepId(l))?'已撤销':'这一步走完啦');break;
  case 'cancelStep':if(save(d=>{const x=lookup(d,k);if(!done(d,stepId(x)))delete x.steps[day()]},'等想做的时候再来'))back();break;
  case 'finish':{
    const g=l.goals[v],old=D.log.find(e=>e.id===g.id);
    change(d=>act(d,l,g.id,KIND[v],g.text),'目标完成啦',old?.on);break
  }
  case 'undo':{
    const ev=D.log.find(e=>e.id===k);if(!ev)break;
    if(save(d=>{d.log=d.log.filter(e=>e.id!==k)},'已撤销',ev.on))back();break
  }
  case 'light':{
    const node=l.nodes.find(n=>n.id===v),old=D.log.find(e=>e.id===v);
    change(d=>act(d,l,v,'node','点亮了「'+node.text+'」'),old?'已撤销':'又亮起一颗星',old?.on);break
  }
  case 'wear':giftToggle(Number(k));break;
  case 'dropPoint':change(d=>{const x=lookup(d,k);x.points=x.points.filter(p=>p.on!==v)},'已移除这个值');break;
  case 'dropNote':{
    const old=l.notes.find(n=>n.id===v);
    if(save(d=>{const x=lookup(d,k);x.notes=x.notes.filter(n=>n.id!==v);d.log=d.log.filter(e=>e.id!==v)},'手账已移除',old?.on))back();break
  }
  case 'removeArea':case 'removeLine':
    if(save(d=>{(op==='removeArea'?areaBy(d,k):lookup(d,k)).hidden=true},'记录已收好'))shut();break;
  case 'restoreArea':case 'restoreLine':
    change(d=>{delete (op==='restoreArea'?areaBy(d,k):lookup(d,k)).hidden},'已经恢复');break;
  case 'clearTemplates':
    document.querySelectorAll('input[name="tpl"]').forEach(b=>b.checked=false);
    document.querySelectorAll('.tmpl summary small').forEach(el=>el.textContent='展开挑选');break;
  case 'export':download(raw||JSON.stringify(D),'RainPavilion');break;
  case 'legacyExport':download(earlier(),'RainPavilion-legacy');break;
  case 'acceptBackup':{
    try{if(!incoming)return;if(localStorage.getItem(KEY)!==raw)throw Error();
      incoming.rev=D.rev+1;const next=JSON.stringify(checkData(incoming));localStorage.setItem(KEY,next);incoming=null;refresh();explain('存档已恢复')
    }catch{explain('恢复失败，原存档未改动。请检查浏览器空间。')}break
  }
 }
}
function clean(f,key,required=false){let v=String(f.get(key)||'').trim();if(required&&!v)throw Error('还差一点内容，请把空白的地方填好。');return v}
function finite(v){if(!String(v).trim()||!Number.isFinite(Number(v))||Math.abs(Number(v))>1e15)throw Error('请填可用的数字。');return Number(v)}
async function compress(file){
 if(file.size>30*1024*1024)throw Error('请选一张小于 30 MB 的照片。');
 const im=new Image(),url=URL.createObjectURL(file);
 try{
  im.src=url;await im.decode();const canvas=document.createElement('canvas');
  const scale=Math.min(1,960/Math.max(im.naturalWidth,im.naturalHeight));canvas.width=Math.max(1,Math.round(im.naturalWidth*scale));canvas.height=Math.max(1,Math.round(im.naturalHeight*scale));
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fffee9';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
  let result=canvas.toDataURL('image/jpeg',.76);if(result.length>370000)result=canvas.toDataURL('image/jpeg',.56);return result
 }catch{throw Error('浏览器打不开这张图片，试试 JPG 或 PNG。')}finally{URL.revokeObjectURL(url)}
}

async function submitForm(el){
 const fd=new FormData(el),[,key,opt]=at(),what=el.dataset.form;
 const val=(k,required=false)=>clean(fd,k,required);
 if(Wallet.submit(what,fd))return;
 let image='',newKey='',str='已保存',where='back',from='';
 if(what==='note'){
  let pic=fd.get('photo');if(pic?.size)image=await compress(pic);
  if(!el.isConnected)return;
  if(!image&&!val('text'))throw Error('写句话，或者选张照片吧。');
 }
 const ok=save(d=>{
  let l=lookup(d,key),a=areaBy(d,key);
  switch(what){
   case 'templates':{
     const chosen=new Set(fd.getAll('tpl'));
     if(!chosen.size&&!lines(d).some(l=>!l.tpl))throw Error('选一条喜欢的分支，再开始吧。');
     for(const a of d.areas){
       if(a.tpl<0)continue;
       for(const l of a.lines)if(l.tpl&&!chosen.has(l.tpl))l.hidden=true;
       if(!branches(a).length&&a.lines.some(l=>l.tpl))a.hidden=true;
     }
     for(const k of chosen){const [t,i]=k.split('-').map(Number);addTemplate(d,t,i)}
     if(!lines(d).some(l=>l.id===d.pin))d.pin=pinned(d)?.id||'';
     if(fd.has('name'))d.name=val('name');
     if(fd.has('cat'))d.cat=val('cat')||d.cat;
     d.custom=true;where='home';page=0;break
   }
   case 'areaForm':{
     if(!key){a=newArea();d.areas.push(a);where='newArea';newKey=a.id;page=Math.floor((visible(d).length-1)/5)}
     a.name=val('name',true);a.icon=Number(val('icon'));break
   }
   case 'create':{
     const [t,i]=opt.split('-'),src=opt==='blank'?null:GARDEN[t][1][i];
     l=newLine('',src);l.name=val('name',true);setMode(l,fd);a.lines.push(l);
     if(a.tpl===1&&src&&t==='1')l.wallet=Wallet.role({tpl:opt});
     for(let j=0;j<3;j++)l.goals[j].text=val('goal'+j,true);
     l.hint=val('hint');newKey=l.id;where='created';break
   }
   case 'lineForm':case 'goal':{
     if(what==='lineForm')l.name=val('name',true);
     for(let j=0;j<3;j++)if(fd.has('goal'+j))l.goals[j].text=val('goal'+j,true);
     if(fd.has('hint'))l.hint=val('hint');break
   }
   case 'nextGoal':{
     l.goals[opt]={id:id(),text:val('text',true)};if(opt==='0')l.hint=val('hint');break
   }
   case 'step':l.steps[day()]=val('text',true);break;
   case 'switch':case 'nodes':setMode(l,fd);break;
   case 'track':{
     l.current=finite(val('current'));l.target=finite(val('target'));if(!(l.target>0))throw Error('目标值需要大于零。');
     l.unit=val('unit');where='stay';break
   }
   case 'curve':{
     const on=val('on',true);l.curveName=val('name',true);
     l.points=l.points.filter(p=>p.on!==on);l.points.push({on,v:finite(val('value'))});l.points.sort((a,b)=>a.on.localeCompare(b.on));where='stay';break
   }
   case 'note':{
     const n={id:id(),on:day(),text:val('text'),image};l.notes.push(n);
     act(d,l,n.id,'note',n.text?n.text.slice(0,45):'留下了一张照片');where='stay';break
   }
   case 'remind':l.remind=Number(val('remind'));break;
   case 'profile':d.name=val('name');d.cat=val('cat',true);where='home';break
  }
 },str,from);
 if(!ok)return;
 switch(where){
  case 'stay':again();break;
  case 'home':shut();break;
  case 'created':shut();go('area',key);go('line',newKey);break;
  case 'newArea':shut();go('area',newKey);go('addLine',newKey);break;
  default:back();
 }
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-do]');
 if(el){action(el.dataset.do);return}
 if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)shut()}
});
panel.addEventListener('cancel',e=>{e.preventDefault();back()});
panel.addEventListener('submit',async e=>{
 e.preventDefault();const form=e.target,ok=form.querySelector('[type=submit]');if(ok?.disabled)return;
 if(ok)ok.disabled=true;
 try{await submitForm(form)}catch(err){explain(err.message)}finally{if(ok)ok.disabled=false}
});
panel.addEventListener('change',async e=>{
 const obj=e.target;
 if(obj.name==='mode')document.querySelectorAll('[data-mode]').forEach(o=>{o.hidden=o.dataset.mode!==obj.value;o.querySelectorAll('input,textarea').forEach(i=>i.disabled=o.hidden)});
 if(obj.name==='on'&&at()[0]==='line'){
  const l=lookup(D,at()[1]);obj.form.elements.value.value=l.points.find(p=>p.on===obj.value)?.v??'';
 }
 if(obj.name==='tpl'){
  const box=obj.closest('details');const n=box.querySelectorAll('input:checked').length;box.querySelector('summary small').textContent=n?'已经选了 '+n+' 条':'展开挑选'
 }
 if(obj.name==='photo'){
  const file=obj.files?.[0],preview=$('#photo-preview');if(!file)return;
  try{preview.src=await compress(file);preview.hidden=false;$('#photo-caption').textContent='换照片'}catch(err){obj.value='';explain(err.message)}
 }
 if(obj.id==='backup'&&obj.files.length){
  const file=obj.files[0];obj.value='';
  try{if(file.size>12*1024*1024)throw Error();
    const data=checkData(JSON.parse(await file.text()));if(!obj.isConnected)return;incoming=data;go('importConfirm')
  }catch{explain('无法读取这份存档，请选择雨亭导出的 JSON 文件。')}
 }
});
function midnight(){
 if(currentDay===day())return;
 currentDay=day();refresh();explain('新的一天，慢慢来。')
}
window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue!==raw){refresh();explain('已同步此浏览器中另一页的进度。')}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)movie.pause();else{midnight();startMovie()}});
movie.addEventListener('error',()=>{if(movie.getAttribute('src').includes('nap')){movie.src='assets/scene-loop.mp4';startMovie()}else{$('#replay').hidden=false}});
window.addEventListener('resize',sizeWorld);
new ResizeObserver(sizeWorld).observe($('#vista'));
setInterval(midnight,30000);
Wallet.install();
readData();home();startMovie();

