'use strict';
// Shared 24px stroke grid
const symbols = {
 training:'M2 9l10-5 10 5-10 5zM6 11v5q6 5 12 0v-5M22 9v7',
 home:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 list:'M9 6h12M9 12h12M9 18h12M3 5l1.3 1.5L6.5 4M3 11l1.3 1.5 2.2-2.5M3 17l1.3 1.5 2.2-2.5',
 calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4M16 3v4M8 14h1M12 14h1M8 17h1M16 14h1',
 gantt:'M3 4v16h18M7 6h7M10 11h9M7 16h4',
 folder:'M3 7V5q0-1 1-1h6l2 3h8q1 0 1 2v9q0 2-2 2H5q-2 0-2-2ZM3 10h18',
 chart:'M3 3v18h18M8 16v-5M13 16V5M18 16V9',
 file:'M14 2H6Q4 2 4 4v16q0 2 2 2h12q2 0 2-2V8ZM14 2v6h6M8 12h8M8 16h6',
 db:'M4 6a8 3.2 0 1 0 16 0a8 3.2 0 1 0-16 0M4 6v12c0 4.4 16 4.4 16 0V6M4 12c0 4.4 16 4.4 16 0',
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 clock:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 6v6l4 2',
 target:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5M12 12l6-6M17 7V4l4-3v3h3l-4 3Z',
 bell:'M5 10A7 7 0 0 1 19 10c0 6 3 6 3 8H2c0-2 3-2 3-8M10 21q2 2 4 0',
 search:'M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 filter:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
 edit:'M13.5 6.5l4 4M4 20l4.5-1 11-11a2.8 2.8 0 0 0-4-4l-11 11L4 20z',
 add:'M12 5v14M5 12h14',
 upload:'M12 16V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
 check:'M5 12l5 5L20 7',close:'M6 6l12 12M6 18 18 6',right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6',down:'M6 9l6 6 6-6',
 menu:'M3 5h18M3 12h18M3 19h18',info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7h.01',
 sync:'M21 4v6h-6M3 20v-6h6M21 10A9 9 0 0 0 4 7M3 14a9 9 0 0 0 17 3',
 sheet:'M13 3H5v18h14V8ZM13 3v5h6M9 12l5 6m0-6-5 6',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2q0-5 8-5t8 5v2',
 flag:'M5 22V4q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
 exit:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',
 globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
};
function icon(name,size=19) {
 return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[name]+'"/></svg>';
}
Object.assign(symbols,{
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
 eye:'M2 12Q12 -3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 hidden:'M3 3l18 18M10 5q7-1 12 7l-3 4M5 7l-3 5q6 9 14 6M10 10a3 3 0 0 0 4 4',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
 link:'M10 13a4.5 4.5 0 0 0 6.5 0l4-4a4.5 4.5 0 0 0-6.5-6.2L12 5M14 11a4.5 4.5 0 0 0-6.5 0l-4 4a4.5 4.5 0 0 0 6.5 6.2l2-2.2'
});
