import type { ReportFullData } from '../types/agri';
import { decodeBeneficiaries, imageDataUri } from '../data/fieldSpec';

function safeJsonForHtml(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

export function buildBatchReportHtml(reports: ReportFullData[]): string {
  if (reports.length === 0 || reports.length > 10) {
    throw new Error('اختر من تقرير واحد إلى 10 تقارير');
  }

  const list = reports.map((report) => {
    const v = report.values;
    const values: Record<string, unknown> = {
      id: report.id,
      status: v.status,
      activity_date: v.activity_date,
      display_hijri_date: v.display_hijri_date,
      governorate: v.governorate,
      district: v.district,
      isolation: v.isolation,
      village: v.village,
      description: v.description,
      indicator: v.indicator,
      unit: v.unit,
      achieved: v.achieved,
      executor: v.executor,
      director_role: v.director_role,
      coordinator_role: v.coordinator_role,
      association_role: v.association_role,
      challenges: v.challenges,
      outcomes: v.outcomes,
      left_header: v.left_header,
      right_header: v.right_header,
    };
    for (const k of ['left_logo', 'center_logo', 'right_logo'] as const) {
      const b = v[k];
      if (b && b.length > 0) values[k] = imageDataUri(b);
    }
    return {
      values,
      images: report.images.map((a) => ({
        src: imageDataUri(a.bytes),
        caption: a.caption,
      })),
      beneficiary_names: Object.values(decodeBeneficiaries(v.beneficiaries_json)),
    };
  });

  const payloadJson = safeJsonForHtml({ reports: list });

  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>التقرير الفني</title><style>
*{box-sizing:border-box}html,body{direction:rtl;unicode-bidi:embed}body{margin:0;background:#e5e7eb;font-family:'IBM Plex Sans Arabic',Calibri,'Noto Sans Arabic',Arial,sans-serif;color:#111;padding:12px 0;text-align:right}.page{width:210mm;height:296mm;padding:5mm;margin:0 auto 8mm;background:white;break-after:page;page-break-after:always;box-shadow:0 2px 10px rgba(0,0,0,0.08);direction:rtl}.page:last-child{break-after:auto;page-break-after:auto}.frame{border:3px double #222;height:100%;padding:3mm 4mm;position:relative;display:flex;flex-direction:column;gap:2mm;direction:rtl;text-align:right}.header{display:grid;grid-template-columns:1fr 1fr 1fr;align-items:start;text-align:center;border-bottom:2px solid #111;padding-bottom:2mm;gap:2mm;min-height:0;direction:rtl}.header img{height:22mm;max-width:100%;object-fit:contain}.header .logo{min-height:0;display:flex;align-items:center;justify-content:center}.header .headtext{font-size:12px;font-weight:bold;line-height:1.4;white-space:pre-wrap;overflow-wrap:anywhere;direction:rtl;unicode-bidi:plaintext;text-align:center}.title{font-weight:bold;text-align:center;direction:rtl}.body{font-size:13.5px;font-weight:bold;line-height:1.45;direction:rtl}table{border-collapse:collapse;table-layout:fixed;width:100%;direction:rtl}td,th{border:1px solid #111;padding:1.2mm;vertical-align:middle;white-space:pre-wrap;overflow-wrap:anywhere;direction:rtl;unicode-bidi:plaintext}th{background:#96ce57;font-weight:bold;text-align:center}td{text-align:center}td.desc,td.rtl-text{text-align:right;vertical-align:top;direction:rtl;unicode-bidi:plaintext}.evidence{border:1px solid #111;text-align:center;font-weight:bold;font-size:13px;padding:1mm;direction:rtl}.photos{display:flex;flex-direction:column;gap:2mm;min-width:0;flex-shrink:0;direction:rtl}.photo-row{display:flex;justify-content:center;align-items:center;gap:2mm;break-inside:avoid;flex-shrink:0;direction:rtl}.photo{border:1px solid #777;padding:0.7mm;min-width:0;width:calc((100% - 2mm)/2);text-align:center;direction:rtl}.photo-row.only-photo .photo{width:100%}.photo img{display:block;width:auto;height:auto;max-width:100%;margin:auto;object-fit:contain}.caption{font-size:11px;line-height:1.35;overflow-wrap:anywhere;white-space:pre-wrap;direction:rtl;unicode-bidi:plaintext;text-align:center}.empty{padding:4mm;text-align:center;border:1px solid #111;font-size:13px;direction:rtl}.footer{margin-top:auto;direction:rtl;text-align:right;font-size:11px;padding-top:2mm}.continuation{font-size:15px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid #aaa;padding:3mm;direction:rtl;unicode-bidi:plaintext;text-align:right}.beneficiary-name{direction:rtl;unicode-bidi:plaintext;text-align:right}.cont-title{background:#96ce57;padding:2mm;font-weight:bold;text-align:center;direction:rtl}.draft{text-align:center;font-size:12px;direction:rtl}.error{padding:20px;color:#900;direction:rtl;text-align:right}@page{size:A4;margin:0}@media print{body{background:white;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.page{margin:0;box-shadow:none}}
</style></head><body><main id="pages" dir="rtl"></main><script type="application/json" id="payload">${payloadJson}</script><script>
'use strict';
const root=document.getElementById('pages');const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;e.setAttribute('dir','rtl');if(text!==undefined)e.textContent=text;return e};
const str=x=>x===null||x===undefined?'':String(x);const validImage=x=>typeof x==='string'&&/^data:image\\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(x);
const split=(s,n,maxLines=6)=>{const a=Array.from(str(s));let end=Math.min(n,a.length),lines=1;for(let i=0;i<end;i++){if(a[i]==='\\n'&&++lines>maxLines){end=i+1;break}}return [a.slice(0,end).join(''),a.slice(end).join('')]};
const payload=JSON.parse(document.getElementById('payload').textContent);
async function renderReport(p,people){
const v=p.values||{},images=p.images||[],extras=[];
const labels={activity_date:'التاريخ الميلادي',display_hijri_date:'التاريخ الهجري',governorate:'المحافظة',district:'المديرية',isolation:'العزلة',village:'القرية',description:'وصف النشاط',indicator:'المؤشر',unit:'وحدة القياس',achieved:'المنجز',executor:'منفذ النشاط',director_role:'دور مدير المديرية',coordinator_role:'دور المنسق',association_role:'دور الجمعية',challenges:'المشاكل والمعوقات',outcomes:'المخرج والنتائج من النشاط المنفذ',left_header:'الترويسة اليسرى',right_header:'الترويسة اليمنى'};
function first(k,n){const raw=str(v[k]);const [a,b]=split(raw,n,n>200?6:n>70?3:2);if(b)extras.push({label:labels[k],text:b});return a+(b?' … (يتبع)':'')}
function image(src,alt){const im=el('img');im.alt=alt;if(validImage(src))im.src=src;return im}
const heads={right:first('right_header',95),left:first('left_header',95)};
function page(withHeader=false){const outer=el('section','page'),f=el('div','frame');outer.append(f);root.append(outer);if(withHeader){const h=el('header','header');for(const k of ['right','center','left']){const c=el('div'),l=el('div','logo');if(validImage(v[k+'_logo']))l.append(image(v[k+'_logo'],'شعار '+k));if(l.children.length)c.append(l);if(k!=='center')c.append(el('div','headtext',heads[k]));h.append(c)}if(h.textContent.trim()||h.querySelector('img'))f.append(h)}else f.append(el('div','title','التقرير الفني — متابعة'));if(v.status!=='approved')f.append(el('div','draft','مسودة — غير معتمدة'));return f}
function cell(row,tag,text,span=1,rs=1,cls=''){const c=el(tag,cls,text);c.colSpan=span;c.rowSpan=rs;row.append(c);return c}
function table(frame){const t=el('table','body'),cg=el('colgroup');for(const w of [23,12,12,19,34]){const c=el('col');c.style.width=w+'%';cg.append(c)}t.append(cg);const r=()=>{const e=el('tr');e.setAttribute('dir','rtl');t.append(e);return e};let a=r();cell(a,'th','النشاط:',5);a=r();for(const s of ['التاريخ','المحافظة','المديرية','العزلة / قرية','وصف النشاط'])cell(a,'th',s);a=r();const g=first('activity_date',30),h=first('display_hijri_date',40);for(const s of [[h,g].filter(Boolean).join("\\n"),first('governorate',30),first('district',30),[first('isolation',28),first('village',28)].filter(Boolean).join(' / ')])cell(a,'td',s);cell(a,'td',first('description',300),1,3,'desc');a=r();for(const s of ['المؤشر','وحدة القياس','المنجز','منفذ النشاط'])cell(a,'th',s);a=r();for(const [k,n] of [['indicator',85],['unit',25],['achieved',32],['executor',80]])cell(a,'td',first(k,n),1,1,k==='indicator'||k==='executor'?'rtl-text':'');a=r();for(const k of ['director_role','coordinator_role','association_role','challenges','outcomes'])cell(a,'th',labels[k]);a=r();for(const [k,n] of [['director_role',65],['coordinator_role',42],['association_role',42],['challenges',60],['outcomes',105]])cell(a,'td',first(k,n),1,1,'rtl-text');frame.append(t)}
const main=page(true);table(main);
const evidenceTitle='المؤيدات المستندية (صور – مخرجات ومرفقات)';
const rows=[];
for(let i=0;i<images.length;i+=2){
  const row=el('div','photo-row'+(images.length===1?' only-photo':''));
  for(let j=i;j<Math.min(i+2,images.length);j++){
    const a=images[j],c=el('div','photo');
    if(!validImage(a.src))throw Error('Invalid image');
    c.append(image(a.src,'صورة ميدانية '+(j+1)));
    const [cap,rest]=split(a.caption,45,2);
    if(cap)c.append(el('div','caption',cap+(rest?' … (يتبع)':'')));
    if(rest)extras.push({label:'وصف الصورة '+(j+1),text:rest});
    row.append(c);
  }
  rows.push(row);
}
const mm=96/25.4;
function gallery(f){f.append(el('div','evidence',evidenceTitle));const g=el('div','photos');f.append(g);return g}
function fitRow(row,cap){
  for(const img of row.querySelectorAll('img')){
    const box=img.parentElement,css=getComputedStyle(box);
    const width=Math.max(1,Math.floor(box.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight))-1);
    const ratio=img.naturalWidth/img.naturalHeight;
    if(!(ratio>0))throw Error('Image dimensions unavailable');
    const w=Math.min(width,Math.max(1,cap)*ratio);
    img.style.maxHeight='none';img.style.width=w+'px';img.style.height=(w/ratio)+'px';
  }
}
function contentRoom(f,g){
  const bottom=f.getBoundingClientRect().bottom;
  const css=getComputedStyle(f);
  const pad=parseFloat(css.paddingBottom)+parseFloat(css.borderBottomWidth);
  return Math.max(0,bottom-pad-g.getBoundingClientRect().top-13*mm);
}
function placePhotos(){
  if(!rows.length){
    const title=el('div','evidence',evidenceTitle),empty=el('div','empty','لا توجد صور مرفقة');
    main.append(title,empty);
    const room=contentRoom(main,title);
    const used=(title.getBoundingClientRect().height+empty.getBoundingClientRect().height+2*mm);
    if(used>room){title.remove();empty.remove();const f=page();f.append(title,empty);}
    return;
  }
  let f=main,g=gallery(f),i=0;
  while(i<rows.length){
    const room=contentRoom(f,g);
    const batch=[];
    for(let j=i;j<rows.length;j++){
      const row=rows[j];g.append(row);fitRow(row,46*mm);
      const used=g.getBoundingClientRect().height;
      if(used>room){row.remove();break;}
      batch.push(row);
    }
    if(!batch.length){
      if(f===main){g.previousElementSibling.remove();g.remove();f=page();g=gallery(f);continue;}
      const row=rows[i];g.append(row);
      let lo=12*mm,hi=46*mm,fitted=false;
      for(let n=0;n<16;n++){const mid=(lo+hi)/2;fitRow(row,mid);if(g.getBoundingClientRect().height<=room){lo=mid;fitted=true;}else{hi=mid;}}
      if(!fitted)fitRow(row,10*mm);else fitRow(row,lo);
      batch.push(row);
    }
    let low=Math.min(46*mm,room),high=Math.max(low,room);
    if(g.getBoundingClientRect().height<=room){
      for(let n=0;n<16;n++){const mid=(low+high)/2;for(const row of batch)fitRow(row,mid);if(g.getBoundingClientRect().height<=room)low=mid;else high=mid;}
      for(const row of batch)fitRow(row,low);
    }
    i+=batch.length;
    if(i<rows.length){f=page();g=gallery(f);}
  }
}
function appendExtras(){
  for(const extra of extras){
    let rest=extra.text;
    while(rest){
      const f=page();
      f.append(el('div','cont-title',extra.label+' — تتمة'));
      const box=el('div','continuation');f.append(box);
      const room=contentRoom(f,box);
      const chars=Array.from(rest);
      let lo=1,hi=Math.min(chars.length,1200),best=1;
      box.textContent=chars.slice(0,hi).join('');
      if(box.getBoundingClientRect().height<=room){best=hi;}else{
        while(lo<=hi){const mid=(lo+hi)>>1;box.textContent=chars.slice(0,mid).join('');if(box.getBoundingClientRect().height<=room){best=mid;lo=mid+1;}else{hi=mid-1;}}
      }
      if(best<chars.length&&best>40){const cut=chars.slice(0,best).lastIndexOf(' ');if(cut>best*0.7)best=cut+1;}
      box.textContent=chars.slice(0,best).join('').trimEnd();
      rest=chars.slice(best).join('').trimStart();
    }
  }
}
const headerImgs=Array.from(main.querySelectorAll('img'));
const imgs=[...headerImgs,...rows.flatMap(row=>Array.from(row.querySelectorAll('img')))];
await Promise.all(imgs.map(img=>img.decode().catch(()=>{})));
placePhotos();appendExtras();
if(Array.isArray(people)&&people.length){
  let i=0;
  while(i<people.length){
    const f=page();
    f.append(el('div','cont-title','المزارعون المستفيدون من النشاط — العدد: '+people.length));
    const list=el('div','continuation');f.append(list);
    const room=contentRoom(f,list);const start=i;
    while(i<people.length){
      const p=el('div','beneficiary-name',String(i+1)+' — '+String(people[i]));
      p.style.cssText='padding:1.5mm;border-bottom:1px solid #bbb;overflow-wrap:anywhere;white-space:pre-wrap;direction:rtl;text-align:right;unicode-bidi:plaintext;';
      list.append(p);
      if(list.getBoundingClientRect().height>room){p.remove();break;}
      i++;
    }
    if(i===start)throw Error('Beneficiary row cannot fit');
  }
}
}
function footers(){for(const f of root.querySelectorAll('.footer'))f.remove();for(const [i,f] of Array.from(root.querySelectorAll('.frame')).entries())f.append(el('div','footer','الصفحة '+(i+1)+' من '+root.children.length));}
function fits(f){const box=f.getBoundingClientRect(),footer=f.querySelector('.footer').getBoundingClientRect();return footer.bottom<=box.bottom-2&&[...f.children].every(c=>c.getBoundingClientRect().bottom<=box.bottom-2)}
window.reportReady=false;window.reportError=null;
async function run(){
  try{
    if(document.fonts)await document.fonts.ready;
    const reports=Array.isArray(payload.reports)?payload.reports:[payload];
    for(const p of reports)await renderReport(p,Array.isArray(p.beneficiary_names)?p.beneficiary_names:[]);
    footers();
    const imagesOk=[...document.images].every(x=>x.complete&&x.naturalWidth>0);
    const framesOk=[...root.querySelectorAll('.frame')].every(fits);
    window.reportReady=imagesOk&&framesOk;
    if(!window.reportReady)window.reportError=!imagesOk?'IMAGE_DECODE_FAILED':'LAYOUT_OVERFLOW';
    if(window.parent&&window.parent!==window){window.parent.postMessage({type:'AGRI_PRINT_READY',ready:window.reportReady,error:window.reportError,pages:root.children.length},'*');}
  }catch(err){
    window.reportReady=false;window.reportError=String(err&&err.message?err.message:err);
    if(window.parent&&window.parent!==window){window.parent.postMessage({type:'AGRI_PRINT_READY',ready:false,error:window.reportError,pages:0},'*');}
  }
  if(!window.reportReady)root.prepend(el('div','error','تعذر تجهيز بعض محتوى التقرير للطباعة. راجع طول البيانات أو الصور.'));
}
if(document.readyState==='complete')run();else window.addEventListener('load',run);
</script></body></html>`;
}
