'use strict';
// Generated illustrative data. It does not read an actual workbook, account, or network.
function createDemoData(today) {
  const base = today.slice(0, 7) + '-01';
  const date = (offset, day) => {
    const d = new Date(base + 'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() + offset);
    d.setUTCDate(day);
    return d.toISOString().slice(0, 10);
  };
  const groups = [], tasks = [], master = {}, dashboard = {};
  const partners = {'Tim contoh A': [], 'Tim contoh B': [], 'Tim contoh C': []};
  const outcomes = ['Perencanaan contoh', 'Pelaksanaan contoh', 'Evaluasi contoh'];
  const titles = ['Rencana awal', 'Persiapan kegiatan', 'Koordinasi kegiatan', 'Pelaksanaan tugas', 'Evaluasi hasil', 'Tinjauan laporan'];
  const phases = ['Persiapan', 'Pelaksanaan', 'Evaluasi', 'Pelaporan'];
  const offsets = [-3, -2, -1, 0, 1, 2];
  const values = [1, 1, 0.5, null, 1, 0.75, 0.3, 0, null, 1, 0.6, 0, 1, 0.25, null, null, 0.4, 0, 1, 0, null, 0.2, 0.9, 0];
  const issues = [];
  let row = 10;
  for (let i=0; i<6; i++) {
    const outcome = String(Math.floor(i/2)+1);
    const output = outcome+'.'+String(i%2+1);
    const code = output+'.1';
    const partner = Object.keys(partners)[i%3];
    const id = i+1, parent = row++;
    const g = {id, parent, title:'Contoh '+titles[i], label:'Aktivitas '+code,
      code, outcome, output, partner, refs:[], reported:0, target:1, progress:0, completed:0};
    master[parent] = {kind:'Activity', code, title:g.title, indicator:'Indikator ilustratif', pic:'PIC contoh '+(i+1)};
    for(let j=0;j<4;j++) {
      const value=values[i*4+j], start=date(offsets[i], 2+j*3),
        end=date(offsets[i], 10+j*4);
      const t={row:row++,group:id,code:code+'.'+(j+1),title:'Contoh '+phases[j].toLowerCase()+' '+titles[i].toLowerCase(),
        phase:phases[j],pic:'PIC contoh '+(i+1),owner:partner,start,end,value,target:1};
      const raw={kind:'Task',code:t.code,title:t.title,start,end,pic:t.pic,note:'Data ilustratif untuk pratinjau',reference:'Demo lokal'};
      master[t.row]=raw;
      partners[partner].push({row:t.row,source:t.row,mixed:[],hidden:false,fields:raw,changes:[]});
      tasks.push(t);g.refs.push(t.row);g.progress+=(value??0)/4;g.reported+=Number(value!==null);g.completed+=Number(value===1);
      if(value===null)issues.push([t.row,'Contoh realisasi belum diisi']);
    }
    groups.push(g);
    dashboard[id]={code:g.code,title:g.title,partner,taskCount:4,target:1,progress:g.progress,reported:g.reported};
  }
  const headers={code:'Kode',kind:'Jenis',title:'Uraian',start:'Mulai',end:'Tenggat',pic:'PIC',note:'Catatan',reference:'Sumber',indicator:'Indikator'};
  const roles={code:'code',title:'title',kind:'kind',start:'start',end:'end',pic:'pic',note:'note',reference:'reference'};
  const y=Number(today.slice(0,4));
  const years=Object.fromEntries([1,2,3,4].map((n)=>[n,[`${y+n-2}-01-01`,`${y+n-2}-12-31`]]));
  return {mode:'demo',filename:'Data contoh yang dibuat di browser',digest:'Tidak berlaku (simulasi)',synced:null,interval:0,
    changes:'Pratinjau publik tidak terhubung ke Google Drive atau workbook.',groups,tasks,master,dashboard,partners,years,issues,links:[],documents:{},
    layout:{roles,headers:{master:headers,dash:{code:'Kode',title:'Uraian',partner:'Mitra',taskCount:'Tugas',target:'Target',progress:'Capaian',reported:'Dilaporkan'}},
      names:{master:'Kalender ilustratif',dash:'Ringkasan ilustratif'},dataStart:1,titleFields:['title'],indicatorFields:['indicator'],activityFields:['pic','indicator','title']},
    summary:{progress:groups.reduce((v,g)=>v+g.progress,0)/groups.length,
      reporting:groups.reduce((v,g)=>v+g.reported/g.refs.length,0)/groups.length,count:groups.length,target:1}};
}
if(typeof module!=='undefined')module.exports={createDemoData};
