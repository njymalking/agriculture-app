from pathlib import Path
import shutil
root=Path(__file__).resolve().parent.parent/'source'
tools=Path(__file__).resolve().parent
def rep(s,a,b):
    if s.count(a)!=1: raise RuntimeError('Unexpected anchor: '+a[:120])
    return s.replace(a,b,1)
def edit(path,fn):
    p=root/path
    s=p.read_text(encoding='utf-8')
    p.write_text(fn(s),encoding='utf-8')
for name in ('report_docx.dart','report_export.dart'):
    shutil.copy2(tools/name,root/'lib'/name)
shutil.copy2(tools/'batch_export_test.dart',root/'test/batch_export_test.dart')
def template(s):
    s=rep(s,"const p=JSON.parse(document.getElementById('payload').textContent),v=p.values||{}, images=p.images||[], extras=[];","const payload=JSON.parse(document.getElementById('payload').textContent);\nasync function renderReport(p,people,reportNumber){\nconst v=p.values||{}, images=p.images||[], textExtras=[], captionExtras=[];")
    s=rep(s,"if(b)extras.push({label:labels[k],text:b});","if(b)textExtras.push({label:labels[k],text:b});")
    s=rep(s,"function first(k,n){const raw=str(v[k]);const [a,b]=split(raw,n,n>200?6:n>70?3:2);if(b)textExtras.push({label:labels[k],text:b});return a+(b?' … (يتبع)':'')}","function first(k,n){const raw=str(v[k]);const inlineLimit=Math.max(n,600);const maxLines=Math.max(20,n>200?6:n>70?3:2);const [a,b]=split(raw,inlineLimit,maxLines);if(b)textExtras.push({label:labels[k],text:b});return a+(b?' … (يتبع)':'')}")
    s=rep(s,".title{font-weight:bold;text-align:center}",".title{font-weight:bold;text-align:center}.report-title{background:#96ce57;border:1px solid #111;padding:1.2mm;text-align:center;font-size:14px;font-weight:bold;line-height:1.25;direction:rtl;unicode-bidi:plaintext}")
    s=rep(s,"const main=page(true);table(main);","const main=page(true);main.append(el('div','report-title','التقرير الفني '+String(reportNumber)));table(main);")
    s=rep(s,"function placePhotos(){","function placePhotos(startAfterText=false){")
    s=rep(s,"  let f=main,g=gallery(f),i=0;","  let f=startAfterText?page():main,g=gallery(f),i=0;")
    s=rep(s,"function appendExtras(){\n  for(const extra of extras){","function appendExtras(items){\n  for(const extra of items){")
    s=rep(s,"if(rest)extras.push({label:'وصف الصورة '+(j+1),text:rest});","if(rest)captionExtras.push({label:'وصف الصورة '+(j+1),text:rest});")
    s=rep(s,".photo-row{display:flex;justify-content:center;align-items:center;gap:2mm;break-inside:avoid;flex-shrink:0}",".photo-row{display:flex;justify-content:center;align-items:center;gap:2mm;break-inside:avoid;page-break-inside:avoid;flex-shrink:0}")
    a=s.index('function footers()')
    b=s.index('window.reportReady=false;',a)
    tail=s[b:]
    start=tail.index('    const imgs=')
    end=tail.index('    footers();',start)
    render=tail[start:end]
    render=rep(render,'    const people=__BENEFICIARY_NAMES__;\n','')
    render=rep(render,'    placePhotos();appendExtras();','    appendExtras(textExtras);'+chr(10)+'    placePhotos(textExtras.length>0);'+chr(10)+'    appendExtras(captionExtras);')
    return s[:a]+render+'\n}\n'+s[a:b]+'''window.reportReady=false;
window.addEventListener('load',async()=>{
  try{
    if(document.fonts)await document.fonts.ready;
    const reports=Array.isArray(payload.reports)?payload.reports:[payload];
    const legacyPeople=__BENEFICIARY_NAMES__;
    for(let index=0;index<reports.length;index++){const p=reports[index];await renderReport(p,Array.isArray(p.beneficiary_names)?p.beneficiary_names:legacyPeople,index+1);}
    footers();
    window.reportReady=[...document.images].every(x=>x.complete&&x.naturalWidth>0)&&[...root.querySelectorAll('.frame')].every(fits);
  }catch(_){window.reportReady=false;}
  if(!window.reportReady)root.prepend(el('div','error','تعذر تجهيز بعض محتوى التقرير للطباعة. راجع طول البيانات أو الصور.'));
});
</script></body></html>
'''
edit('assets/report_template.html',template)
def pages(s):
    s=rep(s,'  Future<void> preview(int id) async {',(tools/'batch_picker.dart.inc').read_text(encoding='utf-8')+'\n  Future<void> preview(int id) async {')
    s=rep(s,"appBar:AppBar(title:const Text('التقارير الفنية')),","appBar:AppBar(title:const Text('التقارير الفنية'),actions:[IconButton(tooltip:'تصدير عدة تقارير',onPressed:busy?null:()=>exportBatch(),icon:const Icon(Icons.library_books_outlined))]),")
    s=rep(s,"if(a=='preview')preview(id);","if(a=='preview')preview(id);if(a=='docx')exportBatch(onlyId:id);")
    return rep(s,"const PopupMenuItem(value:'preview',child:Text('معاينة / حفظ PDF')),","const PopupMenuItem(value:'preview',child:Text('معاينة / حفظ PDF')),const PopupMenuItem(value:'docx',child:Text('تصدير Word (DOCX)')),")
edit('lib/report_pages.dart',pages)
def native(s):
    s=rep(s,'    private var exportParts: Map<String,String>? = null','    private var exportParts: Map<String,String>? = null\n    private var docxParts: Map<String,ByteArray>? = null')
    marker='        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "agriculture_field/report_print")'
    s=rep(s,marker,(tools/'docx_native.kt.inc').read_text(encoding='utf-8')+'\n'+marker)
    s=rep(s,'        val parts=exportParts\n','        val parts=exportParts\n        val word=docxParts\n')
    s=rep(s,'if(resultCode!=Activity.RESULT_OK || uri==null || parts==null){exportResult=null;exportParts=null;reply.success(false);return}','if(resultCode!=Activity.RESULT_OK || uri==null || (parts==null && word==null)){exportResult=null;exportParts=null;docxParts=null;reply.success(false);return}')
    s=rep(s,'ZipOutputStream(stream).use { zip -> for ((name,xml) in parts) { zip.putNextEntry(ZipEntry(name)); zip.write(xml.toByteArray(Charsets.UTF_8)); zip.closeEntry() } }','ZipOutputStream(stream).use { zip -> if(word!=null){for ((name,bytes) in word){zip.putNextEntry(ZipEntry(name));zip.write(bytes);zip.closeEntry()}}else{for ((name,xml) in parts!!){zip.putNextEntry(ZipEntry(name));zip.write(xml.toByteArray(Charsets.UTF_8));zip.closeEntry()}} }')
    return s.replace('exportResult=null;exportParts=null;reply.', 'exportResult=null;exportParts=null;docxParts=null;reply.')
edit('native/android/MainActivity.kt',native)
print('Editable DOCX and multi-report PDF/DOCX export added.')
