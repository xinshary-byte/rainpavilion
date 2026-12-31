'use strict';
// 所有金额在本机保存。总额是一个时点的快照，只有主动选择的新增收入才改变它。
const Wallet=(()=>{
 const symbols={CNY:'¥',USD:'US$',HKD:'HK$'};
 const base=a=>a.cash||{unit:'CNY',items:[]};
 const role=l=>l.wallet||({'1-0':'stock','1-1':'side','1-3':'job'})[l.tpl]||'other';
 const payLines=a=>branches(a).filter(l=>['side','job'].includes(role(l))).sort((a,b)=>Number(role(b)==='job')-Number(role(a)==='job'));
 const format=(a,n)=>n==null?'未记录':(n<0?'−':'')+symbols[base(a).unit]+(Math.abs(n)/100).toLocaleString('zh-CN',{minimumFractionDigits:n%100?2:0,maximumFractionDigits:2});
 function cents(text){
   const clean=String(text??'').trim().normalize('NFKC').replace(/^(?:¥|US\$|HK\$|\$)\s*/i,'');
   if(!/^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(clean))throw Error('请填一个金额，最多留两位小数。');
   const value=Math.round(Number(clean.replaceAll(',',''))*100);
   if(!Number.isSafeInteger(value)||Math.abs(value)>=1e14)throw Error('金额太大了，请再核对一下。');
   return value
 }
 function summary(a,now=day()){
   const ledger=base(a).items.filter(e=>e.on<=now).sort((a,b)=>a.on.localeCompare(b.on));
   let total=null,earned=0,byLine=new Map(),days=new Map();
   for(const e of ledger){
     if(e.kind==='worth'){total=e.cents;days.set(e.on,total);continue}
     if(e.on.slice(0,7)===now.slice(0,7)){
       earned+=e.cents;byLine.set(e.line,(byLine.get(e.line)||0)+e.cents)
     }
     if(e.add&&total!==null){total+=e.cents;days.set(e.on,total)}
   }
   return {earned,byLine,total,ledger,days:[...days].map(([on,v])=>({on,v}))}
 }
 function curve(a,d){
   if(!d.days.length)return '<p>先记下手里一共有多少钱。<br>以前的不用补。</p>';
   const arr=d.days.slice(-60),last=arr.at(-1),prev=arr.at(-2);
   if(!prev)return '<p>'+md(last.on)+' 已记下。下次更新就能看到变化。</p>';
   const min=Math.min(...arr.map(x=>x.v)),max=Math.max(...arr.map(x=>x.v)),diff=last.v-prev.v;
   const pts=arr.map(({v},i)=>[4+292*i/(arr.length-1),max===min?25:44-38*(v-min)/(max-min)]);
   return '<div class="worth-change">比 '+md(prev.on)+' '+(diff?(diff<0?'少 ':'多 ')+format(a,Math.abs(diff)):'没变化')+'</div>'+
    '<svg class="worth-line" viewBox="0 0 300 53" aria-label="总财富最近的记录"><path stroke="#c1deb577" fill="none" stroke-dasharray="3 4" d="M0 48H300"/><polyline fill="none" stroke="#f8dd99" stroke-width="2.7" stroke-linejoin="round" points="'+pts.map(p=>p.join(',')).join(' ')+'"/><circle r="3.8" cx="296" cy="'+pts.at(-1)[1]+'" fill="#fff5c3"/></svg><div class="row-head"><span>'+md(arr[0].on)+'</span><span>'+md(last.on)+'</span></div>'
 }
 const row=(l,desc,cta,meta='')=>'<div class="source-row">'+btn('line:'+l.id,'<b>'+h(l.name)+'</b><small>'+desc+'</small>','source-link')+meta+cta+'</div>';
 const addSide=a=>btn('pay:'+a.id+':newside',ic('plus',16)+'再添一份副业','plain');
 const addMain=a=>btn('pay:'+a.id+':newjob',ic('plus',16)+'添加主业','ghost');
 function view(a){
   const s=summary(a),p=payLines(a),stocks=branches(a).filter(l=>role(l)==='stock');
   const hero='<section class="wealth-hero"><div class="row-head"><b>我的总财富</b>'+btn('cashHistory:'+a.id,'历史','worth-log')+'</div>'+
   '<div class="worth-value">'+(s.total===null?'还没记过':format(a,s.total))+'</div>'+curve(a,s)+'</section>';
   const earn='<div class="cash-title"><b>本月收入</b><strong>'+format(a,s.earned)+'</strong></div>'+
      '<div class="sources">'+(!p.some(l=>role(l)==='job')?'<div class="source-row"><div class="source-link"><b>主业</b><small>有工作收入时再记</small></div>'+addMain(a)+'</div>':'')+
      p.map(l=>row(l,role(l)==='job'?'主业收入':'副业收入',btn('pay:'+a.id+':'+l.id,'记一笔','plain','记录'+l.name+'收入'),'<b>'+format(a,s.byLine.get(l.id)||0)+'</b>')).join('')+addSide(a)+'</div>';
   const securities=stocks.length?'<div class="sources holdings">'+stocks.map(l=>row(l,'最近市值',btn('line:'+l.id,'更新','plain','更新'+l.name),'<b>'+format(a,l.points.length?Math.round(l.points.at(-1).v*100):null)+'</b>')).join('')+'</div>':'';
   return [a.name,hero+'<div class="two wallet-ctas">'+btn('worth:'+a.id,s.total===null?'记下总额':'更新总额','primary')+btn('incomePick:'+a.id,'记收入','ghost')+'</div>'+earn+securities+
      '<div class="row-head cash-foot">'+btn('treeArea:'+a.id,'目标与分支','plain')+btn('cashSettings:'+a.id,ic('sliders',16)+'管理来源','plain')+'</div>','wallet']
 }
 const amount=(title,value='')=>field(title,'amount',value,'输入金额','required maxlength="22" inputmode="decimal" autocomplete="off"');
 const atDate=(title='日期',on=day())=>field(title,'date',on,'','required min="1970-01-01" max="'+day()+'"','date');
 const units=a=>base(a).items.length||a.lines.some(l=>l.points.length&&role(l)==='stock')?'':iconPick('unit',base(a).unit,[['CNY','人民币'],['USD','美元'],['HKD','港币']]);
 function stock(l){
   const a=parent(D,l.id),last=l.points.at(-1),unit=base(a).unit;
   return [l.name,form('quickStock',
    (last?'<div class="cash-title"><b>'+md(last.on)+' 的市值</b><strong>'+format(a,Math.round(last.v*100))+'</strong></div>':'')+
    (unit==='CNY'?'<label class="file ghost read-ticket">'+ic('photo')+'从财记截图读取金额<input type="file" name="statement" accept="image/png,image/jpeg,image/webp"></label><p class="muted" id="read-message" role="status">支持财记浅色全屏的首页或组合页。截图留在设备上，核对后只存数字。</p>':'')+
    amount('股票总市值（'+symbols[unit]+'）',last?.on===day()?last.v:'')+
    atDate() + hint('股票已包含在总财富里。这里单独留个记录，同一天再填会更新原值。')+submit('确认市值'))+
    '<div class="two">'+btn('tab:curve','市值变化','ghost')+btn('tab:goals','目标与手账','ghost')+'</div>','wallet']
 }
 function history(a){
   const data=summary(a),items=data.ledger.slice().reverse();
   return ['财富记录',hint('有新总额后，之前的收入就不会再往上累加。')+(items.map(e=>{
     const n=a.lines.find(l=>l.id===e.line);
     return '<div class="source-row"><div class="source-link"><b>'+(e.kind==='worth'?'总财富':h(n?.name)+' · 收入')+'</b><small>'+e.on+(e.kind==='pay'?(e.add?' · 当时已加进总额':' · 只记收入'):'')+'</small></div><b>'+format(a,e.cents)+'</b>'+mini('forgetCash:'+a.id+':'+e.id,'trash','移除这条记录')+'</div>'
   }).join('')||hint('有了第一笔，就会出现在这里。'))]
 }
 function pay(a,key){
   const fresh=key==='newside'||key==='newjob',l=fresh?null:a.lines.find(t=>t.id===key);
   if(!fresh&&!l)return;
   return [fresh?(key==='newjob'?'添加主业':'添加副业'):l.name+' · 记收入',form('pay',
    (fresh?field('这份工作叫什么','title',key==='newjob'?'主业':'','比如插画约稿','maxlength="28" required'):'')+
    (fresh?field('这次到账（可留空）','amount','','以后再记也可以','inputmode="decimal" maxlength="22"'):amount('实际到账（'+symbols[base(a).unit]+'）'))+
    units(a)+atDate('到账日期')+
    (summary(a).total!==null?'<label class="checkline"><input type="checkbox" name="add"><span>这笔还没算进总额，同时加进去</span></label>':'')+
    hint('默认只记收入。已经算进银行卡余额的钱，不用再加。')+
    submit(fresh?'加入我的财富':'记下这笔')),'wallet']
 }
 function install(){
   Object.assign(screens,{
    worth(k){const a=areaBy(D,k);return ['我的总财富',form('worth',amount('现在一共还有多少钱（'+symbols[base(a).unit]+'）')+units(a)+hint('填存款、股票等资产合计减去欠款后的数。可以直接填总数，已有的收入和股票不会再加一次。')+atDate()+submit('记下总额')),'wallet']},
    pay(k,i){return pay(areaBy(D,k),i)},
    incomePick(k){const a=areaBy(D,k),ls=payLines(a);
     return ['这笔收入从哪来',ls.map(l=>btn('pay:'+k+':'+l.id,'<div><b>'+h(l.name)+'</b><small>'+(role(l)==='job'?'主业':'副业')+'</small></div>'+ic('plus'),'list-card')).join('')+'<div class="cash-foot">'+(!ls.some(l=>role(l)==='job')?addMain(a):'')+addSide(a)+'</div>']},
    cashHistory(k){return history(areaBy(D,k))},
    forgetCash(k,i){const a=areaBy(D,k),e=base(a).items.find(e=>e.id===i);if(!e)return;
      return ['移除记录',form('forgetCash',hint(e.on+'　'+format(a,e.cents)+'，移除后按剩余记录重新计算。')+submit('确认移除'))]},
    cashSettings(k){const a=areaBy(D,k);return ['管理来源',hint('点名字更改来源或改名。原有目标、手账和经验都会保留。')+
     branches(a).map(l=>btn('cashSource:'+l.id,'<div><b>'+h(l.name)+'</b><small>'+({job:'主业',side:'副业',other:'其他分支',stock:'股票'})[role(l)]+'</small></div>'+ic('edit'),'list-card')).join('')+
     addSide(a)+btn('addLine:'+a.id,'添加其他分支','ghost wide')]},
    cashSource(k){const l=lookup(D,k);return ['编辑来源',form('cashSource',field('名称','title',l.name,'','required maxlength="28"')+iconPick('wallet',role(l),[['job','主业'],['side','副业'],['stock','股票'],['other','其他']])+submit('保存'))+btn('lineForm:'+k,'完整分支设置','plain wide')]}
   });
   panel.addEventListener('change',async e=>{
     const input=e.target;
     if(input.name!=='statement'||!input.files?.length)return;
     const file=input.files[0],out=$('#read-message'),box=input.form.elements.namedItem('amount'),b=input.form.querySelector('[type="submit"]');
     input.value='';input.disabled=true;b.disabled=true;box.value='';box.readOnly=true;
     out.textContent='正在你的设备上读图…';
     try{
       const result=await AmountReader.image(file);if(!input.isConnected)return;
       if(!result)throw Error();
       box.value=result.value;out.textContent='读到「'+result.label+'」。请和原图核对，确认后再保存。'
     }catch{out.textContent='这张图没看清，直接填股票总市值就好。'}
     finally{input.disabled=false;b.disabled=false;box.readOnly=false}
   });
 }
 function submitWallet(what,fd){
   if(!['worth','pay','forgetCash','cashSource','quickStock'].includes(what))return false;
   const [,k,opt]=at(),get=key=>String(fd.get(key)??'').trim();
   const ok=save(d=>{
     const a=['quickStock','cashSource'].includes(what)?parent(d,k):areaBy(d,k);
     if(!a||a.tpl!==1)throw Error('请重新打开财富。');
     if(what==='cashSource'){
       const l=lookup(d,k);
       if(!get('title')||!['side','job','other','stock'].includes(get('wallet')))throw Error('请填好来源名称。');
       l.name=get('title');l.wallet=get('wallet');return
     }
     const cash=a.cash??={unit:'CNY',items:[]};
     if(what==='forgetCash'){cash.items=cash.items.filter(e=>e.id!==opt);return}
     if(fd.has('unit')&&Object.hasOwn(symbols,get('unit')))cash.unit=get('unit');
     const on=get('date');if(!on||day(asDate(on))!==on||on>day()||on<'1970-01-01')throw Error('请选择今天或过去的日期。');
     let l;
     if(what==='pay'){
       if(['newjob','newside'].includes(opt)){
         const title=get('title');if(!title)throw Error('给这份工作起个名字吧。');
         if(branches(a).some(b=>b.name===title))throw Error('已经有同名的分支了，换个名字吧。');
         const main=opt==='newjob';
         const ref=main?'1-3':'1-1',tpl=a.lines.some(x=>x.tpl===ref)?'':ref;
         l=newLine(tpl,GARDEN[1][1][main?3:1]);l.name=title;l.wallet=main?'job':'side';a.lines.push(l);
         if(!get('amount'))return
       }else l=branches(a).find(x=>x.id===opt);
       if(!l||!['job','side'].includes(role(l)))throw Error('请重新选择收入来源。')
     }
     const v=cents(get('amount'));
     if(what==='quickStock'){
       const stock=lookup(d,k);stock.points=stock.points.filter(p=>p.on!==on);stock.points.push({on,v:v/100});stock.points.sort((x,y)=>x.on.localeCompare(y.on));return
     }
     if(what==='pay'&&v<=0)throw Error('请填大于零的到账金额。');
     const add=what==='pay'&&fd.has('add');
     if(add&&summary(a,on).total===null)throw Error('这天还没记过总额，可以只记收入。');
     cash.items.push({id:id(),kind:what,on,cents:v,line:l?.id||'',add});
     const all=summary(a);if(Math.abs(all.total)>=1e14||all.earned>=1e14)throw Error('合计金额太大，请核对金额。')
   },what==='forgetCash'?'记录已移除':'已保存在本机');
   if(ok){
     if(what==='pay'&&stack.at(-2)?.route[0]==='incomePick')stack.pop();
     if(what==='pay'&&stack.length===1)swap('area',k);else back()
   }
   return true
 }
 return {role,summary,cents,format,view,stock,install,submit:submitWallet}
})();
