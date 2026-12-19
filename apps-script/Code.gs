// WAVES — public source only. Configure the actual root and code in private Script Properties.
const WAVES_ACTIVITIES = Object.freeze({
  "1:stakeholder": {
    "year": "1",
    "name": "1.1.1 Stakeholder Engagement"
  },
  "1:baseline": {
    "year": "1",
    "name": "1.1.1 Baseline Study"
  },
  "1:tot-gesi": {
    "year": "1",
    "name": "1.1.2 TOT GESI"
  },
  "1:gesi-awareness": {
    "year": "1",
    "name": "1.1.3 Organisation of GESI Awareness"
  },
  "1:nursery": {
    "year": "1",
    "name": "2.1.3 Kebun Bibit"
  },
  "1:tot-seaweed": {
    "year": "1",
    "name": "2.1.3 ToT Seaweed"
  },
  "1:mangrove": {
    "year": "1",
    "name": "2.1.4 Training on Mangrove Conservation"
  },
  "1:market": {
    "year": "1",
    "name": "2.3.1 Market Analysis"
  },
  "1:cso": {
    "year": "1",
    "name": "3.1.1 CSO"
  },
  "2:A1.1.2": {
    "year": "2",
    "name": "1.1.2 Training of Trainers (ToT) of community gender awareness facilitators"
  },
  "2:A1.1.3": {
    "year": "2",
    "name": "1.1.3 Organisation of GESI awareness raising and positive masculinity sessions (for men) in 6 regencies"
  },
  "2:A1.2.1": {
    "year": "2",
    "name": "1.2.1 Family development sessions for fisher families"
  },
  "2:A2.1.1": {
    "year": "2",
    "name": "2.1.1 Implementation of Building Resilience trajectory for CSOs"
  },
  "2:A2.1.2": {
    "year": "2",
    "name": "2.1.2 Supporting CSOs to deliver services on sustainable fishery practices for women fishers"
  },
  "2:A2.1.3": {
    "year": "2",
    "name": "2.1.3 Supporting CSOs to deliver services on sustainable seaweed farming, including processing and value addition"
  },
  "2:A2.1.4": {
    "year": "2",
    "name": "2.1.4 Training on mangrove conservation (protection, restoration, and management)"
  },
  "2:A2.2.2": {
    "year": "2",
    "name": "2.2.2 Financial literacy and management training for women fishers farmers"
  },
  "2:A2.3.1": {
    "year": "2",
    "name": "2.3.1 Market analysis and value chain analysis of priority fishery value chains"
  },
  "2:A2.3.2": {
    "year": "2",
    "name": "2.3.2 Organise training on market linkages and inclusive market access for women fishers"
  },
  "2:A3.1.1": {
    "year": "2",
    "name": "3.1.1 Mapping of CSOs and stakeholders working with women seaweed farmers (dibantu YKDA)"
  },
  "2:fstp": {
    "year": "2",
    "name": "FSTP (Financial Support to Third Parties)"
  },
  "2:A3.2.2": {
    "year": "2",
    "name": "3.2.2 Support CSOs and community members to develop and implement a lobbying agenda for financing environment-friendly and community-led enterprises"
  }
});

const WAVES_HOME = 'https://ekaykda-oss.github.io/Dashboard-WAVES-YKDA/';
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_ENCODED = 4 * Math.ceil(MAX_BYTES / 3);
const MAX_POST = 17 * 1024 * 1024;
const WINDOW_MS = 10 * 60 * 1000;
const MAX_BAD = 12;
const DAILY_FILES = 200;
const DAILY_BYTES = 500 * 1024 * 1024;
const MIME = Object.freeze({
  pdf:'application/pdf', docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx:'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  csv:'text/csv', txt:'text/plain', jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp'
});

// A GET never reads or enumerates Drive; the team starts upload from GitHub Pages.
function doGet() {
  return receipt_(true, 'Portal penerimaan WAVES', 'Pilih aktivitas dan unggah dokumen dari dashboard. Halaman ini tidak menampilkan isi Google Drive.');
}

// Only these form fields are accepted. No file/folder IDs, Drive credentials, or arbitrary destinations.
function doPost(e) {
  let lock;
  let locked = false;
  let writing = false;
  try {
    if (!e || !e.postData || !/^application\/x-www-form-urlencoded(?:;|$)/i.test(e.postData.type || '') ||
        !Number.isFinite(Number(e.contentLength)) || Number(e.contentLength) < 1 || Number(e.contentLength) > MAX_POST) {
      return receipt_(false, 'Permintaan tidak valid', 'Gunakan formulir upload WAVES. Maksimum 10 MiB per berkas.');
    }
    const p = e.parameters || {};
    const fields = ['activity','access','filename','payload'];
    if (Object.keys(p).length !== fields.length || fields.some(k => !Array.isArray(p[k]) || p[k].length !== 1 || typeof p[k][0] !== 'string')) {
      return receipt_(false, 'Permintaan tidak valid', 'Buka kembali formulir WAVES dan coba lagi.');
    }
    const props = PropertiesService.getScriptProperties();
    const expected = props.getProperty('WAVES_UPLOAD_CODE') || '';
    const rootId = props.getProperty('WAVES_MAIN_FOLDER_ID') || '';
    if (!expected || expected.length > 128 || !/^[A-Za-z0-9_-]{6,200}$/.test(rootId) || props.getProperty('WAVES_UPLOAD_ENABLED') !== 'true') {
      return receipt_(false, 'Upload belum aktif', 'Hubungi pengelola WAVES untuk mengaktifkan penyimpanan.');
    }
    lock = LockService.getScriptLock();
    if (!lock.tryLock(3000)) return receipt_(false, 'Server sedang sibuk', 'Tunggu beberapa saat lalu coba kembali.');
    locked = true;
    const now = Date.now();
    const rate = parseState_(props.getProperty('WAVES_RATE_STATE'), {start:now, bad:0});
    if (now - rate.start >= WINDOW_MS || now < rate.start) { rate.start=now; rate.bad=0; }
    if (rate.bad >= MAX_BAD) return receipt_(false, 'Upload dibatasi sementara', 'Terlalu banyak percobaan kode yang salah. Coba lagi setelah 10 menit.');
    if (!equalCode_(p.access[0], expected)) {
      rate.bad++;
      props.setProperty('WAVES_RATE_STATE', JSON.stringify(rate));
      return receipt_(false, 'Kode akses salah', 'Gunakan kode upload dari admin WAVES.');
    }
    const entry = Object.prototype.hasOwnProperty.call(WAVES_ACTIVITIES,p.activity[0]) ? WAVES_ACTIVITIES[p.activity[0]] : null;
    if (!entry) return receipt_(false, 'Aktivitas tidak ditemukan', 'Pilih aktivitas yang terdaftar pada dashboard.');
    const name = p.filename[0];
    const ext = fileExtension_(name);
    const encoded = p.payload[0];
    if (!ext || !validEncoded_(encoded)) return receipt_(false, 'Berkas tidak valid', 'Periksa nama, format dan ukuran berkas (maksimum 10 MiB).');
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
    const size = encoded.length / 4 * 3 - padding;
    if (size < 1 || size > MAX_BYTES) return receipt_(false, 'Ukuran tidak valid', 'Maksimum 10 MiB per berkas.');
    const day = Utilities.formatDate(new Date(now),'Asia/Jakarta','yyyy-MM-dd');
    let daily = parseState_(props.getProperty('WAVES_DAILY_STATE'), {day:day, count:0, bytes:0});
    if (daily.day !== day) daily={day:day,count:0,bytes:0};
    if (daily.count >= DAILY_FILES || daily.bytes + size > DAILY_BYTES) {
      return receipt_(false, 'Batas upload harian tercapai', 'Hubungi admin WAVES atau coba kembali besok.');
    }
    let bytes;
    try { bytes=Utilities.base64DecodeWebSafe(encoded); } catch (_) {
      return receipt_(false, 'Berkas tidak dapat dibaca', 'Pilih kembali berkas asli dan coba lagi.');
    }
    if (bytes.length !== size || !validSignature_(ext, bytes)) {
      return receipt_(false, 'Format berkas tidak sesuai', 'Ekstensi dan isi dasar berkas harus cocok.');
    }
    // Exact immediate-child traversal, never an arbitrary folder ID supplied by the caller.
    const root = DriveApp.getFolderById(rootId);
    const yearFolder = uniqueFolder_(root, ['Tahun '+entry.year, 'Year '+entry.year]);
    const dest = yearFolder && uniqueFolder_(yearFolder,[entry.name]);
    if (!dest) return receipt_(false, 'Folder belum siap', 'Admin perlu menyiapkan satu folder tahun dan satu folder aktivitas dengan nama yang sesuai.');
    if (dest.getFilesByName(name).hasNext()) {
      return receipt_(false, 'Nama berkas sudah ada', 'Tidak ada berkas yang ditimpa. Gunakan nama versi baru jika dokumen berbeda.');
    }
    // Reserve quota before writing. An uncertain Drive result must not bypass the bound.
    daily.count++; daily.bytes+=size;
    props.setProperty('WAVES_DAILY_STATE',JSON.stringify(daily));
    writing = true;
    const saved = dest.createFile(Utilities.newBlob(bytes,MIME[ext],name));
    if (!saved || !saved.getId() || saved.getName()!==name || saved.getSize()!==size) {
      return receipt_(false, 'Hasil belum dapat dipastikan', 'Minta admin memeriksa folder sebelum mengulangi upload.');
    }
    return receipt_(true, 'Dokumen berhasil diunggah', 'Tahun '+entry.year+' · '+entry.name, name + ' · '+size.toLocaleString('id-ID')+' byte');
  } catch (_) {
    // Never log submitted data or expose Google API errors/IDs to anonymous users.
    return receipt_(false, writing ? 'Hasil belum dapat dipastikan' : 'Upload belum berhasil', writing ?
      'Minta admin memeriksa folder sebelum mengulangi upload.' : 'Hubungi admin untuk memeriksa pengaturan, izin Drive, atau batas Google.');
  } finally {
    if (locked) lock.releaseLock();
  }
}

function parseState_(raw, fallback) {
  if (!raw) return fallback;
  const value=JSON.parse(raw);
  if (!value || typeof value!=='object' || Object.keys(fallback).some(k =>
    typeof value[k] !== typeof fallback[k] || (typeof fallback[k] === 'number' && (!Number.isSafeInteger(value[k]) || value[k]<0)))) throw new Error('state');
  return value;
}
function equalCode_(candidate, expected) {
  if (typeof candidate!=='string' || candidate.length>128) return false;
  let difference=candidate.length ^ expected.length;
  for (let i=0;i<128;i++) difference|=(candidate.charCodeAt(i)||0)^(expected.charCodeAt(i)||0);
  return difference===0;
}
function fileExtension_(name) {
  if (typeof name !== 'string' || name.length<3 || name.length>180 || name!==name.trim() ||
      /[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]/.test(name) || name.startsWith('.') || name.endsWith('.')) return '';
  const ext=name.slice(name.lastIndexOf('.')+1).toLowerCase();
  return name.includes('.') && Object.prototype.hasOwnProperty.call(MIME,ext) ? ext : '';
}
function validEncoded_(s) {
  if (typeof s!=='string' || s.length<4 || s.length>MAX_ENCODED || s.length%4!==0) return false;
  const body=s.endsWith('==')?s.slice(0,-2):s.endsWith('=')?s.slice(0,-1):s;
  return body.length>0 && !/[^A-Za-z0-9_-]/.test(body);
}
function validSignature_(ext,b) {
  const at=(offset,signature)=>signature.every((x,i)=>(b[offset+i]&255)===x);
  if (ext==='pdf') return b.length>=5 && at(0,[37,80,68,70,45]);
  if (['docx','xlsx','pptx'].includes(ext)) return b.length>=4 && at(0,[80,75,3,4]);
  if (ext==='jpg'||ext==='jpeg') return b.length>=3 && at(0,[255,216,255]);
  if (ext==='png') return b.length>=8 && at(0,[137,80,78,71,13,10,26,10]);
  if (ext==='webp') return b.length>=12 && at(0,[82,73,70,70]) && at(8,[87,69,66,80]);
  if (ext==='csv'||ext==='txt') return !b.some(x=>x===0) && !Utilities.newBlob(b).getDataAsString('UTF-8').includes('\uFFFD');
  return false;
}
function uniqueFolder_(parent,names) {
  let found=null;
  for (let i=0;i<names.length;i++) {
    const matches=parent.getFoldersByName(names[i]);
    while(matches.hasNext()) {
      const item=matches.next();
      if(found) return null;
      found=item;
    }
  }
  return found;
}
function html_(value) {
  return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function receipt_(ok,title,message,filename) {
  // No anonymous Drive listing or file URL. User navigates back to public dashboard.
  return HtmlService.createHtmlOutput('<!doctype html><html lang="id"><head><base target="_top"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><style>body{margin:0;background:#f4f7f6;color:#1b3840;font:16px system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:20px;box-sizing:border-box}.card{background:white;border:1px solid #d9e6e3;border-radius:20px;max-width:500px;padding:32px;box-shadow:0 12px 38px #123d4512;width:100%;box-sizing:border-box}.status{font-weight:700;color:'+(ok?'#176c54':'#a04a23')+'}h1{font-size:24px;line-height:1.25}p{line-height:1.5;overflow-wrap:anywhere}.file{background:#eaf3f1;padding:14px;border-radius:10px}a{display:block;text-align:center;background:#174c55;color:white;border-radius:9px;padding:13px;text-decoration:none;font-weight:600;margin-top:24px}</style></head><body><main class="card"><p class="status">WAVES · '+(ok?'Google Drive':'Perlu perhatian')+'</p><h1>'+html_(title)+'</h1><p>'+html_(message)+'</p>'+(filename?'<p class="file">'+html_(filename)+'</p>':'')+'<a href="'+WAVES_HOME+'upload.html">Kembali ke menu upload</a></main></body></html>').setTitle(title).addMetaTag('viewport','width=device-width, initial-scale=1');
}

// OWNER ONLY, run manually in the Apps Script editor. The trailing underscore prevents
// public invocation through google.script.run. Does NOT create year folders or change sharing.
function prepareActivityFolders_() {
  const props=PropertiesService.getScriptProperties();
  const rootId=props.getProperty('WAVES_MAIN_FOLDER_ID')||'';
  if (!/^[A-Za-z0-9_-]{6,200}$/.test(rootId)) throw new Error('Set WAVES_MAIN_FOLDER_ID first.');
  const root=DriveApp.getFolderById(rootId);
  let created=0, skipped=0;
  Object.keys(WAVES_ACTIVITIES).forEach(key=>{
    const entry=WAVES_ACTIVITIES[key];
    const year=uniqueFolder_(root,['Tahun '+entry.year,'Year '+entry.year]);
    if (!year) {skipped++;return;}
    const it=year.getFoldersByName(entry.name);
    if(it.hasNext()){skipped++;return;}
    year.createFolder(entry.name);created++;
  });
  console.log('Folder aktivitas dibuat: '+created+'; dilewati: '+skipped+'. Pastikan tidak ada duplikat nama folder.');
}
