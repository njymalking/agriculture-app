"""Add complete survey exports while retaining the existing statistics workbook."""
from pathlib import Path
import shutil
root=Path(__file__).resolve().parent.parent/'source'
tools=Path(__file__).resolve().parent
def edit(path,fn):
    p=root/path
    old=p.read_text(encoding='utf-8')
    new=fn(old)
    assert old!=new,path
    p.write_text(new,encoding='utf-8')
def rep(s,a,b):
    if s.count(a)!=1: raise RuntimeError('Unexpected anchor: '+a[:100])
    return s.replace(a,b,1)
shutil.copy2(tools/'survey_export.dart',root/'lib/survey_export.dart')
shutil.copy2(tools/'survey_export_test.dart',root/'test/survey_export_test.dart')
def workbook(s):
    s=rep(s,'Map<String,String> statisticsWorkbookParts(StatisticsSnapshot s){','Map<String,String> statisticsWorkbookParts(StatisticsSnapshot s,{Map<String,List<List<Object?>>> extraSheets=const {}}){')
    s=rep(s,"  final parts=<String,String>{","  return workbookParts({for(var i=0;i<names.length;i++)names[i]:rows[i],...extraSheets});\n}\nMap<String,String> workbookParts(Map<String,List<List<Object?>>> sheets){\n  final names=sheets.keys.toList();final rows=sheets.values.toList();\n  if(names.isEmpty||names.length>8)throw ArgumentError('Invalid sheet count');\n  final parts=<String,String>{")
    s=rep(s,"Future<bool> saveStatisticsWorkbook(StatisticsSnapshot snapshot)async=>","Future<bool> saveStatisticsWorkbook(StatisticsSnapshot snapshot,{Map<String,List<List<Object?>>> extraSheets=const {}})async=>")
    s=rep(s,"'parts':statisticsWorkbookParts(snapshot)","'parts':statisticsWorkbookParts(snapshot,extraSheets:extraSheets)")
    s=rep(s,'<sheetFormatPr defaultRowHeight="18"/>','<sheetFormatPr defaultRowHeight="30"/>')
    s=rep(s,'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>','<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>')
    s=rep(s,'applyFont="1" applyFill="1"/>','applyFont="1" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="center"/></xf>')
    return s
edit('lib/statistics_export.dart',workbook)
def stats(s):
    s=rep(s,"import 'statistics_export.dart';","import 'statistics_export.dart';\nimport 'survey_export.dart';\nimport 'survey_spec.dart';")
    s=rep(s,'try {final saved=await saveStatisticsWorkbook(data);','try {final fields=await loadFields();final detail=await surveyExcelData(widget.repo.db,fields,month:data.filter);final saved=await saveStatisticsWorkbook(data,extraSheets:detail.monthlySheets(data.filter.period));')
    s=rep(s,"label:const Text('تصدير Excel (.xlsx)')","label:const Text('تصدير التقرير الشهري الكامل (.xlsx)')")
    s=rep(s,"      const SizedBox(height:16),Text('إنجاز الأنشطة الفنية'","      const Text('ملف Excel يشمل بيانات جميع المزارعين ذوي استمارة خلال الشهر، دون تقييد بمرشحات الإحصائيات، ويبيّن حالة المسودة أو الاعتماد. الملف غير مشفر.'),\n      const SizedBox(height:16),Text('إنجاز الأنشطة الفنية'")
    return s
edit('lib/statistics_pages.dart',stats)
def ui(s):
    s=rep(s,"import 'statistics_pages.dart';","import 'statistics_pages.dart';\nimport 'survey_export.dart';")
    s=rep(s,"  Future<void> remove(int id) async {","  Future<void> exportSurvey(int id) async {\n    if(busy)return;setState(()=>busy=true);\n    try{final ok=await saveSurveyExcel(widget.repo.db,widget.repo.fields,surveyId:id);if(mounted)notify(context,ok?'تم حفظ Excel':'تم إلغاء الحفظ');}\n    catch(_){if(mounted)notify(context,'تعذر تصدير الاستمارة إلى Excel');}finally{if(mounted)setState(()=>busy=false);}\n  }\n  Future<void> remove(int id) async {")
    s=rep(s,"if(action=='delete')remove(id);","if(action=='delete')remove(id);if(action=='xlsx')exportSurvey(id);")
    s=rep(s,"const PopupMenuItem(value:'edit',child:Text('تعديل')),","const PopupMenuItem(value:'edit',child:Text('تعديل')),const PopupMenuItem(value:'xlsx',child:Text('تصدير Excel')),")
    start=s.index('class FarmersPage extends StatelessWidget')
    end=s.index('class SurveyForm extends StatefulWidget',start)
    s=s[:start]+'''class FarmersPage extends StatefulWidget {
  final SurveyRepository repo;
  const FarmersPage({super.key,required this.repo});
  @override State<FarmersPage> createState()=>_FarmersPageState();
}
class _FarmersPageState extends State<FarmersPage>{
  bool busy=false;
  late final Future<List<Map<String,Object?>>> rows=widget.repo.farmers();
  Future<void> exportFarmer(int id) async{
    if(busy)return;setState(()=>busy=true);
    try{
      final saved=await saveSurveyExcel(widget.repo.db,widget.repo.fields,farmerId:id);
      if(mounted)notify(context,saved?'تم حفظ تقرير المزارع':'تم إلغاء الحفظ');
    }on FormatException catch(e){if(mounted)notify(context,e.message);}
    catch(_){if(mounted)notify(context,'تعذر تصدير تقرير المزارع');}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('سجل المزارعين')),
    body:FutureBuilder<List<Map<String,Object?>>>(future:rows,builder:(ctx,s){
      if(s.hasError)return const Center(child:Text('تعذر تحميل المزارعين'));
      if(!s.hasData)return const Center(child:CircularProgressIndicator());
      if(s.data!.isEmpty)return const Center(child:Text('لا توجد سجلات'));
      return ListView(children:[
        if(busy)const LinearProgressIndicator(),
        const Padding(padding:EdgeInsets.all(12),child:Text('تصدير Excel يضم أحدث استمارة معتمدة للمزارع (أو أحدث مسودة إذا لم توجد معتمدة)، وسجل استماراته. الملف غير مشفر.')),
        for(final r in s.data!)ListTile(
          leading:const Icon(Icons.person_outline),
          title:Text(r['full_name'].toString()),
          subtitle:Text([r['phone'],r['governorate'],r['district']].where((e)=>e!=null&&e.toString().isNotEmpty).join(' • ')),
          trailing:IconButton(tooltip:'تصدير تقرير المزارع Excel',icon:const Icon(Icons.file_download_outlined),onPressed:busy?null:()=>exportFarmer(r['id'] as int)))
      ]);
    }));
}
'''+s[end:]
    return s
edit('lib/main.dart',ui)
def native(s):
    start=s.index('                val expected = setOf("[Content_Types].xml"')
    end=s.index('\n                require(parts.keys',start)
    s=s[:start]+'''                val count = parts.size - 5
                require(count in 1..8)
                val expected = setOf("[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/styles.xml") + (1..count).map { "xl/worksheets/sheet$it.xml" }'''+s[end:]
    return rep(s,'agriculture_[0-9]{4}-[0-9]{2}', 'agriculture_(?:[0-9]{4}-[0-9]{2}|farmer_[0-9]+|survey_[0-9]+)')
edit('native/android/MainActivity.kt',native)
print('Complete individual and monthly Excel export enabled.')
