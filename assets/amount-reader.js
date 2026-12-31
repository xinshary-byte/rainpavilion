/* 财记浅色长截图的两个常见金额位置。只读数字，在设备上逐字符比对。
   布局、币种或字形拿不准时返回空值，所有结果都需手动确认。 */
'use strict';
const AmountReader=(()=>{
 let bank;
 const cols=15,rows=23;
 const ink=(pixels,i)=>Math.max(pixels[i],pixels[i+1],pixels[i+2])<122&&pixels[i+3]>150;
 function groups(from,to,has){
   const out=[];
   for(let i=from;i<to;i++){
     if(!has(i))continue;
     const x=out.at(-1);if(!x||x[1]<i)out.push([i,i+1]);else x[1]=i+1;
   }
   return out
 }
 function glyph(on,x,y,r,b){
   let bits=new Float32Array(cols*rows);
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
     let v=0;
     for(let dy of [.25,.75])for(let dx of [.25,.75])
       v+=on(x+Math.floor((i+dx)*(r-x)/cols),y+Math.floor((j+dy)*(b-y)/rows)) ? .25 : 0;
     bits[j*cols+i]=v;
   }
   return {bits,ratio:(r-x)/(b-y)}
 }
 function box(on,x,y,r,b){
   let l=r,t=b,a=x,k=y;
   for(let i=x;i<r;i++)for(let j=y;j<b;j++)if(on(i,j)){
     l=Math.min(l,i);t=Math.min(t,j);a=Math.max(a,i+1);k=Math.max(k,j+1)
   }
   if(l>=a||t>=k)return null;
   return {x:l,y:t,w:a-l,h:k-t,value:glyph(on,l,t,a,k)}
 }
 function alphabet(canvas){
   if(bank)return bank;
   const ctx=canvas.getContext('2d',{willReadFrequently:true}),samples=[];
   for(const family of ['Arial','Inter','system-ui','sans-serif','"Helvetica Neue"'])for(const weight of [500,700]){
     ctx.font=weight+' 49px '+family;
     for(const code of '¥0123456789'){
       ctx.fillStyle='white';ctx.fillRect(0,0,88,78);ctx.fillStyle='black';ctx.fillText(code,6,60);
       const pixels=ctx.getImageData(0,0,88,78).data;
       const item=box((x,y)=>ink(pixels,(y*88+x)*4),0,0,88,78);
       if(item)samples.push({...item.value,code})
     }
   }
   return bank=samples
 }
 function match(sample,faces){
   const candidates=new Map();
   for(const f of faces){
     let n=0;for(let j=0;j<sample.bits.length;j++)n+=Math.abs(sample.bits[j]-f.bits[j]);
     const error=n/sample.bits.length+Math.abs(sample.ratio-f.ratio)*.09;
     candidates.set(f.code,Math.min(error,candidates.get(f.code)??2))
   }
   const [[code,v],[,second]]=[...candidates].sort((a,b)=>a[1]-b[1]);
   if(v>.215||second-v<.018)return null;
   return code;
 }
 function read(ctx,w,h,canvas){
   if(h/w<1.7||h/w>2.46||w<550)return null;
   const pixels=ctx.getImageData(0,0,w,h).data,faces=alphabet(canvas);
   const on=(x,y)=>ink(pixels,(y*w+x)*4);
   const pick=[];
   for(const [left,right,top,end,origin,label] of [[.077,.5,.155,.31,.093,'资产总额'],[.646,.96,.56,.74,.66,'总市值']]){
     const x0=Math.floor(w*left),x1=Math.floor(w*right);
     const bands=groups(Math.round(h*top),Math.round(h*end),y=>{
       for(let x=x0;x<x1;x++)if(on(x,y))return true;return false
     });
     for(const [y,b] of bands){
       if((b-y)<w*.02||(b-y)>w*.034)continue;
       if(left>.5){let middle=0;for(let j=y;j<b;j++)for(let x=Math.floor(.365*w);x<w*.62;x++)if(on(x,j))middle++;if(middle<w*w*.001)continue}
       const parts=groups(x0,x1,x=>{for(let j=y;j<b;j++)if(on(x,j))return true;return false});
       if(!parts.length||Math.abs(parts[0][0]-origin*w)>w*.023||parts.at(-1)[1]>=x1)continue;
       let word='',last=0;
       for(const [l,r] of parts){
         const g=box(on,l,y,r,b);
         if(!g||last&&l-last>w*.014){word='';break}
         last=r;
         if(g.h<(b-y)*.44&&g.y>y+(b-y)*.56){word+=g.h>g.w*1.29?',':'.';continue}
         const c=match(g.value,faces);
         if(!c){word='';break}word+=c;
       }
       if(/^¥(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(word))
         pick.push({label,value:word.slice(1).replaceAll(',','')})
     }
   }
   return pick.length===1?pick[0]:null
 }
 async function image(file){
  if(!file||file.size>16*1024*1024)throw Error('请选小于 16 MB 的截图。');
  const src=URL.createObjectURL(file),img=new Image();
  try{
    img.src=src;await img.decode();
    const c=document.createElement('canvas'),a=document.createElement('canvas');
    a.width=88;a.height=78;c.width=Math.min(img.naturalWidth,1440);c.height=Math.round(c.width*img.naturalHeight/img.naturalWidth);
    if(!c.width||c.height>3600)return null;
    const ct=c.getContext('2d',{willReadFrequently:true});ct.drawImage(img,0,0,c.width,c.height);
    return read(ct,c.width,c.height,a)
  }finally{URL.revokeObjectURL(src)}
 }
 return {image,read}
})();
