'use strict';
const STATUS=['Belum diisi','Belum dimulai','Berjalan','Selesai'];
let months,monthNames;
function setMonthLabels(){
 monthNames=(typeof uiLang!=='undefined'&&uiLang==='en'?'January February March April May June July August September October November December':'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember').split(' ');
 months=monthNames.map(m=>m.slice(0,3));
}
setMonthLabels();
const sym=['#056676','#A91F58','#6AA7B2','#85254E','#C45687','#A89FA3'];
const number=(n,dp=1)=>n.toLocaleString(locale(),{maximumFractionDigits:dp});
const percent=x=>x==null?'—':number(100*x,2)+'%';
const unique=a=>[...new Set(a)];
const pad=n=>String(n).padStart(2,'0');
const dateISO=d=>d.toISOString().slice(0,10);
const jakarta=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta'}).format(new Date());
const dateText=x=> x?Number(x.slice(8))+' '+months[Number(x.slice(5,7))-1]+' '+x.slice(0,4):'—';
const monthText=x=>monthNames[+x.slice(5)-1]+' '+x.slice(0,4);
const stamp=x=>x?new Date(x).toLocaleString(locale(),{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})+' WIB':'—';
const status=x=>x==null?0:x===0?1:x>=1?3:2;
const byDue=(a,b)=>(a.end||'z').localeCompare(b.end||'z')||a.row-b.row;
const overdue=(t,today)=>t.end && t.end<today && t.value!==null && t.value<t.target;
const checkDue=(t,today)=>t.end && t.end<today && t.value===null;
const dueMonth=t=>t.end?.slice(0,7)||'';
const addMonth=(m,k)=>dateISO(new Date(Date.UTC(+m.slice(0,4),+m.slice(5)-1+k,1))).slice(0,7);
const spanDays=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const aggregate=rows=>{
 const groups=new Map();
 for(const t of rows){
  if(!groups.has(t.group)) groups.set(t.group,{total:0,sum:0,reports:0});
  const a=groups.get(t.group); a.total++; a.sum+=t.value??0; a.reports+=Number(t.value!=null);
 }
 const items=[...groups.values()];
 const mean=fn=>items.length?items.reduce((v,a)=>v+fn(a),0)/items.length:null;
 return {count:items.length,progress:mean(a=>a.sum/a.total),coverage:mean(a=>a.reports/a.total),
  reported:rows.filter(t=>t.value!=null).length,done:rows.filter(t=>t.value===1).length};
};
function joinData(data) {
 const groups=new Map(data.groups.map(g=>[g.id,g]));
 return data.tasks.map(t=>{
  const act=groups.get(t.group), raw=data.master[t.row];
  return {...t,act,partner:act.partner,output:act.output,outcome:act.outcome,
   search:[t.title,t.code,t.phase,t.pic,t.owner,act.code,act.title,act.partner,raw[data.layout?.roles.reference],raw[data.layout?.roles.note],'K'+t.row].join(' ').toLowerCase()};
 });
}
function matches(t,f,now) {
 const test={past:t.end&&t.end<now&&t.value!==1,late:overdue(t,now),review:checkDue(t,now),planned:t.end,
  missing:!t.end,upcoming:t.end && t.end>=now && t.value!==1,open:t.value!==1};
 return (!f.outcome||t.outcome===f.outcome)&&(!f.output||t.output===f.output)&&
  (!f.group||String(t.group)===f.group)&&(!f.partner||t.partner===f.partner)&&
  (!f.pic||(t.pic||'—')===f.pic)&&(!f.phase||t.phase===f.phase)&&
  (!f.status||String(status(t.value))===f.status)&&
  (!f.from||t.end>=f.from)&&(!f.to||t.end && t.end<=f.to)&&
  (!f.month||dueMonth(t)===f.month)&&(!f.deadline||test[f.deadline])&&
  (!f.q||t.search.includes(f.q.trim().toLowerCase()));
}
if(typeof module!=='undefined')module.exports={matches,aggregate,joinData,checkDue,overdue,status,addMonth,spanDays};
