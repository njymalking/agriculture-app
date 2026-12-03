"""Apply release-candidate fixes after the existing Stage 1 build patches."""
from pathlib import Path
import re
root = Path(__file__).resolve().parent.parent / 'source'

def edit(path, transform):
    p = root / path
    old = p.read_text(encoding='utf-8')
    new = transform(old)
    if new == old:
        raise RuntimeError(f'No changes: {path}')
    p.write_text(new, encoding='utf-8')

def replace(s, old, new):
    if s.count(old) != 1:
        raise RuntimeError(f'Unexpected source anchor: {old[:120]}')
    return s.replace(old, new, 1)

def template(s):
    s = replace(s, 'min-height:29mm', 'min-height:0')
    s = replace(s, '.header .logo{height:22mm;', '.header .logo{min-height:0;')
    start = s.index('.photos{')
    end = s.index('.caption{',start)
    s = s[:start] + '''.photos{display:flex;flex-direction:column;gap:2mm;min-width:0;flex-shrink:0}.photo-row{display:flex;justify-content:center;align-items:center;gap:2mm;break-inside:avoid;flex-shrink:0}.photo{border:1px solid #777;padding:0.7mm;min-width:0;width:calc((100% - 2mm)/2);text-align:center}.photo-row.only-photo .photo{width:100%}.photo img{display:block;width:auto;height:auto;max-width:100%;margin:auto;object-fit:contain}''' + s[end:]
    s = replace(s, 'gap:3mm}.header', 'gap:2mm}.header')
    s = replace(s, "c.append(l);if(k!=='center')", "if(l.children.length)c.append(l);if(k!=='center')")
    s = replace(s, 'f.append(h)}else', "if(h.textContent.trim()||h.querySelector('img'))f.append(h)}else")
    start=s.index('function photos(frame,list)')
    end=s.index('function footers()',start)
    s=s[:start]+'''const main=page(true);table(main);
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
function gallery(f){
  f.append(el('div','evidence',evidenceTitle));
  const g=el('div','photos');f.append(g);return g;
}
function fitRow(row,cap){
  for(const img of row.querySelectorAll('img')){
    const box=img.parentElement, css=getComputedStyle(box);
    const width=Math.max(1,Math.floor(box.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight))-1);
    const ratio=img.naturalWidth/img.naturalHeight;
    if(!(ratio>0))throw Error('Image dimensions unavailable');
    const w=Math.min(width,Math.max(1,cap)*ratio);
    img.style.maxHeight='none';
    img.style.width=w+'px';
    img.style.height=(w/ratio)+'px';
  }
}
function contentRoom(f,g){
  const bottom=f.getBoundingClientRect().bottom;
  const css=getComputedStyle(f);
  const pad=parseFloat(css.paddingBottom)+parseFloat(css.borderBottomWidth);
  // Reserve a footer, one gap, and a rounding allowance.
  return Math.max(0,bottom-pad-g.getBoundingClientRect().top-13*mm);
}
function placePhotos(){
  if(!rows.length){main.append(el('div','evidence',evidenceTitle),el('div','empty','لا توجد صور مرفقة'));return;}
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
      if(f!==main)throw Error('Photo row cannot fit');
      g.previousElementSibling.remove();g.remove();
      f=page();g=gallery(f);continue;
    }
    // Grow every row together until either full natural width or the page limit.
    let low=46*mm,high=room;
    for(let n=0;n<16;n++){
      const mid=(low+high)/2;
      for(const row of batch)fitRow(row,mid);
      if(g.getBoundingClientRect().height<=room)low=mid;else high=mid;
    }
    for(const row of batch)fitRow(row,low);
    i+=batch.length;
    if(i<rows.length){f=page();g=gallery(f);}
  }
}
function appendExtras(){
  for(const extra of extras){let rest=extra.text;while(rest){
    const [a,b]=split(rest,850,20);const f=page();
    f.append(el('div','cont-title',extra.label+' — تتمة'));
    f.append(el('div','continuation',a));rest=b;
  }}
}
''' + s[end:]
    start=s.index("window.reportReady=false;")
    s=s[:start]+'''window.reportReady=false;
window.addEventListener('load',async()=>{
  try{
    if(document.fonts)await document.fonts.ready;
    const imgs=rows.flatMap(row=>Array.from(row.querySelectorAll('img')));
    await Promise.all(imgs.map(img=>img.decode()));
    placePhotos();appendExtras();footers();
    window.reportReady=[...document.images].every(x=>x.complete&&x.naturalWidth>0)&&[...root.querySelectorAll('.frame')].every(fits);
  }catch(_){window.reportReady=false;}
  if(!window.reportReady)root.prepend(el('div','error','تعذر تجهيز بعض محتوى التقرير للطباعة. راجع طول البيانات أو الصور.'));
});
</script></body></html>
'''
    return s

def backup(s):
    # PopScope blocks Navigator.pop on some routes; avoid competing back gestures
    # without blocking the dialog's explicit return value. Add diagnostic stages
    # to all async boundaries, not just the database transaction.
    s=replace(s,'  String? message;', "  String? message;\n  String stage='BAK-000';")
    s=replace(s,'busy=true;message=null;', "busy=true;message=null;stage='BAK-001';")
    s=replace(s,"catch(_){if(mounted)setState(()=>message='تعذرت العملية. لم يكتمل الاستبدال؛ تحقق من المساحة وسلامة البيانات.');}", "catch(e){if(mounted)setState(()=>message='تعذر إتمام العملية ($stage). نوع الخطأ: \${e.runtimeType}.');}".replace(r'\$', '$'))
    s=replace(s,'final p=await password(creating:false);', "stage='BAK-201-PASSWORD';final p=await password(creating:false);")
    s=replace(s,'final bytes=await BackupFiles.open(p);',"stage='BAK-202-OPEN';final bytes=await BackupFiles.open(p);")
    s=replace(s,'late BackupSnapshot candidate;', "stage='BAK-203-DECODE';late BackupSnapshot candidate;")
    s=replace(s,'await widget.repo.preflight(candidate);',"stage='BAK-204-PREFLIGHT';await widget.repo.preflight(candidate);")
    s=replace(s,"if(!await confirm('مراجعة النسخة قبل الاستعادة'", "stage='BAK-205-PREVIEW';if(!await confirm('مراجعة النسخة قبل الاستعادة'")
    s=replace(s,'final safetyPassword=await password(creating:true);',"stage='BAK-206-SAFETY-PASSWORD';final safetyPassword=await password(creating:true);")
    s=replace(s,'final safety=await widget.repo.snapshot();',"stage='BAK-207-SAFETY-SNAPSHOT';final safety=await widget.repo.snapshot();")
    s=replace(s,'bool saved;', "stage='BAK-208-SAFETY-SAVE';bool saved;")
    s=replace(s,"if(!await confirm('تأكيد الاستبدال النهائي'", "stage='BAK-209-CONFIRM';if(!await confirm('تأكيد الاستبدال النهائي'")
    s=replace(s,'await widget.repo.restore(candidate);',"stage='BAK-210-REPLACE';await widget.repo.restore(candidate);stage='BAK-211-DONE';")
    return s

def backup_repo(s):
    # Preserve sequence high-water marks without clearing every sequence entry.
    start=s.index("    stage = 'BAK-107-RESET';")
    end=s.index("    for (final table in backupTables) {", start)
    return s[:start]+'''    for (final name in sequenceTables) {
      stage = 'BAK-107-WRITE-$name';
      final saved = snapshot.sequences[name] ?? 0;
      final previous = previousSequences[name] ?? 0;
      final target = saved > previous ? saved : previous;
      final current = await tx.rawQuery(
        'SELECT seq FROM sqlite_sequence WHERE name=?', [name],
      );
      if (current.isEmpty) {
        if (target > 0) {
          await tx.rawInsert(
            'INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)',
            [name,target],
          );
        }
      } else {
        await tx.rawUpdate(
          'UPDATE sqlite_sequence SET seq=? WHERE name=?', [target,name],
        );
      }
    }

''' +s[end:]


def backup_limits(s):
    # Twenty-four accepted 500 KB attachments can exceed the old 10 MB raw cap.
    s=replace(s,'const maxBackupPayload = 16*1024*1024;','const maxBackupPayload = 20*1024*1024;')
    s=replace(s,'const _maxRawBytes = 10*1024*1024;','const _maxRawBytes = 14*1024*1024;')
    return s

def native_backup_limits(s):
    s=replace(s,'const val MAX_PAYLOAD = 16 * 1024 * 1024','const val MAX_PAYLOAD = 20 * 1024 * 1024')
    return s

def backup_page_limit_text(s):
    return replace(s,'الحد المبدئي 16 MiB للمحتوى المشفر','الحد المبدئي 20 MiB للمحتوى المشفر')

def local_statistics_dates(s):
    # Align cumulative month-end cutoffs with monthly survey exports in device-local time.
    if s.count('date(s.created_at)') != 3 or s.count('date(n.created_at)') != 3:
        raise RuntimeError('Unexpected statistics date-query anchors')
    return s.replace('date(s.created_at)', "date(s.created_at,'localtime')").replace('date(n.created_at)', "date(n.created_at,'localtime')")

def backup_capacity_test(s):
    anchor=" test('unknown schema rejected',()async{"
    if s.count(anchor) != 1:
        raise RuntimeError('Unexpected backup test insertion point')
    test_code=""" test('all 24 maximum-size report attachments fit in a backup',()async{
  final reportId=await db.insert('technical_reports',{'status':'draft'});
  final image=Uint8List(500000);
  for(var i=0;i<24;i++){
   await db.insert('report_attachments',{
    'report_id':reportId,'sort_order':i+1,'file_name':'evidence-\$i.png',
    'mime_type':'image/png','content':image,
   });
  }
  final bytes=await repo.snapshot();
  expect(bytes.length,isLessThanOrEqualTo(maxBackupPayload));
  final decoded=await repo.decode(bytes);
  expect(decoded.tables['report_attachments']!.length,24);
  expect((decoded.tables['report_attachments']!.first['content'] as Uint8List).length,500000);
 });
"""
    return s.replace(anchor,test_code+anchor,1)

def local_timezone_test(s):
    if "test_local_month_cutoff_uses_yemen_local_time" in s:
        raise RuntimeError('Timezone regression test already exists')
    s=s.replace('import sqlite3, unittest','import sqlite3, unittest, os, time')
    anchor=' def test_farmer_dedup_and_cutoff(self):'
    if s.count(anchor)!=1:
        raise RuntimeError('Unexpected statistics test insertion point')
    code=""" def test_local_month_cutoff_uses_yemen_local_time(self):
  # 22:00 UTC on Nov 30 is 01:00 on Dec 1 in Yemen.
  self.db.execute("INSERT INTO surveys(id,farmer_id,location_id,farmer_name,holding_area,area_unit,status,created_at) VALUES(8,4,1,'د',100,'هكتار','approved','2026-11-30 22:00:00')")
  self.assertEqual(self.query('summary')[0]['farmer_count'],3)
"""
    s=s.replace(anchor,code+anchor,1)
    anchor=' def setUp(self):\n'
    if s.count(anchor)!=1:
        raise RuntimeError('Unexpected Python test setup anchor')
    s=s.replace(anchor," def setUp(self):\n  os.environ['TZ']='Asia/Aden'\n  if hasattr(time,'tzset'): time.tzset()\n",1)
    return s


def reference_schema(s):
    old=""" created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CHECK(achieved IS NULL OR coalesce(length(trim(unit)),0)>0),"""
    new=""" created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 beneficiaries_json TEXT,
 CHECK(achieved IS NULL OR coalesce(length(trim(unit)),0)>0),"""
    return replace(s,old,new)


def theme(s):
    # Stage1's dark theme was missing the matching input decoration.
    s=replace(s, 'brightness:Brightness.dark,\n  ),', '''brightness:Brightness.dark,
  ),
  inputDecorationTheme:InputDecorationTheme(
    border:OutlineInputBorder(borderRadius:BorderRadius.circular(14)),
    filled:true,
    contentPadding:const EdgeInsets.symmetric(horizontal:16,vertical:14),
  ),''')
    s=replace(s,'Icons.chevron_left','Icons.chevron_right')
    s=replace(s,"'نسخة تطوير — المرحلة الأولى. '","'نسخة مرشحة للاختبار — v1.0.0. '")
    return s

if __name__=='__main__':
    edit('assets/report_template.html',template)
    edit('lib/backup_page.dart',backup)
    edit('lib/backup_repository.dart',backup_repo)
    edit('lib/backup_repository.dart',backup_limits)
    edit('native/android/BackupCrypto.kt',native_backup_limits)
    edit('lib/backup_page.dart',backup_page_limit_text)
    edit('assets/stats_queries.json',local_statistics_dates)
    edit('test/backup_test.dart',backup_capacity_test)
    edit('tools/test_statistics.py',local_timezone_test)
    edit('reference/schema.sql',reference_schema)
    edit('lib/main.dart',theme)
    edit('pubspec.yaml',lambda s:replace(s,'dev_dependencies:\n','dev_dependencies:\n  integration_test:\n    sdk: flutter\n'))
    import shutil
    (root/'integration_test').mkdir(exist_ok=True)
    shutil.copy2(Path(__file__).with_name('restore_android_test.dart'),root/'integration_test/restore_android_test.dart')
    print('Release-candidate fixes applied; not production approved.')
