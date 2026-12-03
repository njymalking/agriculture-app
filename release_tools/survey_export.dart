import 'package:flutter/services.dart';
import 'package:sqflite_sqlcipher/sqflite.dart';
import 'survey_spec.dart';
import 'statistics_export.dart';
import 'statistics_repository.dart';

const _aliases={'surveys':'s','locations':'l','livestock':'a','beekeeping':'b','fruits':'f','challenges':'h'};

List<SurveyField> referenceFields(List<SurveyField> fields) {
  final original=fields.where((f)=>f.key!='other_count').toList();
  int row(SurveyField f)=>int.parse(RegExp(r'\d+$').firstMatch(f.source)!.group(0)!);
  original.sort((a,b)=>row(a).compareTo(row(b)));
  if(original.length!=47||original.map((f)=>f.key).toSet().length!=47)throw StateError('Invalid reference fields');
  return original;
}

class SurveyExcelData {
  final List<SurveyField> fields;
  final List<Map<String,Object?>> rows;
  SurveyExcelData(this.fields,this.rows);
  List<Map<String,Object?>> get farmers {
    final seen=<Object?>{};
    return rows.where((r)=>r['farmer_id']!=null&&seen.add(r['farmer_id'])).toList();
  }
  List<List<Object?>> table(List<Map<String,Object?>> data) => [
    [for(final f in fields) (f.key=='irrigation'?'':f.key+' - ')+f.label,
      'عدد الثروة الحيوانية الأخرى (إضافي)','معرف المزارع','حالة الاستمارة','تاريخ التسجيل (UTC)'],
    for(final r in data) [
      for(final f in fields) r['v_'+f.key],
      r['other_count'],r['farmer_id'],r['status']=='approved'?'معتمدة':'مسودة',r['created_at']],
  ];
  List<List<Object?>> referenceMatrix(List<Map<String,Object?>> data){
    return [
      ['رقم البند','البيان',for(final r in data) (r['v_4']??'مزارع').toString()+' — '+(r['farmer_id']??r['v_1']).toString()],
      for(final f in fields)[f.key=='irrigation'?null:int.parse(f.key),f.label,for(final r in data)r['v_'+f.key]],
      [null,'عدد الثروة الحيوانية الأخرى (إضافي)',for(final r in data)r['other_count']],
      [null,'معرف المزارع',for(final r in data)r['farmer_id']],
      [null,'حالة الاستمارة',for(final r in data)r['status']=='approved'?'معتمدة':'مسودة'],
      [null,'تاريخ التسجيل (UTC)',for(final r in data)r['created_at']],
    ];
  }
  Map<String,List<List<Object?>>> monthlySheets(String period)=> {
    'التقرير الشهري التفصيلي':referenceMatrix(farmers),
    'بيانات مزارعي الشهر':table(farmers),
    'استمارات الشهر':table(rows),
    'نطاق بيانات المزارعين':[
      ['البيان','القيمة'],['الشهر المحلي',period],
      ['عدد المزارعين ذوي استمارة خلال الشهر',farmers.length],
      ['عدد الاستمارات خلال الشهر',rows.length],
      ['آلية الاختيار','صف لكل مزارع: أحدث استمارة معتمدة داخل الشهر، وإلا أحدث مسودة. جميع الاستمارات بما فيها المسودات في الورقة الثانية.'],
      ['النطاق','جميع المحافظات والمديريات؛ مرشحات الإحصائيات لا تؤثر على أوراق بيانات المزارعين.'],
      ['تنسيق التقرير','الورقة الأولى: البنود الأصلية في الصفوف ولكل مزارع عمود مستقل. الورقة الثانية: صف لكل مزارع للفرز والتصفية.'],
      ['التاريخ','الشهر حسب تاريخ تسجيل الاستمارة بالتوقيت المحلي؛ لا يوجد حقل تاريخ زيارة مستقل.'],
      ['الخصوصية','يتضمن الملف أسماء وأرقام هواتف؛ Excel غير مشفر. احفظه في مكان موثوق.'],
    ],
  };
  Map<String,String> individualParts() {
    if(rows.isEmpty)throw StateError('No survey');
    final r=rows.first;
    return workbookParts({
      'بيانات المزارع':[
        ['رقم البند','البيان','القيمة'],
        for(final f in fields)[f.key=='irrigation'?null:int.parse(f.key),f.label,r['v_'+f.key]],
        [null,'عدد الثروة الحيوانية الأخرى (إضافي)',r['other_count']],
        [null,'معرف المزارع',r['farmer_id']],
        [null,'حالة الاستمارة',r['status']=='approved'?'معتمدة':'مسودة'],
        [null,'تاريخ التسجيل (UTC)',r['created_at']],
      ],
      'سجل الاستمارات':table(rows),
    });
  }
}
Future<SurveyExcelData> surveyExcelData(Database db,List<SurveyField> fields,{int? farmerId,int? surveyId,StatisticsFilter? month}) async {
  if([farmerId,surveyId,month].where((x)=>x!=null).length!=1)throw ArgumentError('Select exactly one scope');
  final spec=referenceFields(fields);
  final select=spec.map((f){
    final alias=f.table=='crops'?'c'+f.slot.toString():_aliases[f.table];
    if(alias==null||!RegExp(r'^[a-z_]+$').hasMatch(f.column)||!RegExp(r'^(?:\d+|irrigation)$').hasMatch(f.key))throw StateError('Invalid field mapping');
    return alias+'.'+f.column+' AS v_'+f.key;
  }).join(',');
  final where=farmerId!=null?'s.farmer_id=?':surveyId!=null?'s.id=?':"datetime(s.created_at,'localtime')>=? AND datetime(s.created_at,'localtime')<?";
  final args=<Object?>[if(farmerId!=null)farmerId else if(surveyId!=null)surveyId else ...[month!.start+' 00:00:00',month.end+' 00:00:00']];
  final rows=await db.rawQuery('''
    SELECT $select,s.farmer_id,s.status,s.created_at,a.other_count
    FROM surveys s
    LEFT JOIN locations l ON l.id=s.location_id
    LEFT JOIN crops c1 ON c1.survey_id=s.id AND c1.slot=1
    LEFT JOIN crops c2 ON c2.survey_id=s.id AND c2.slot=2
    LEFT JOIN livestock a ON a.survey_id=s.id
    LEFT JOIN beekeeping b ON b.survey_id=s.id
    LEFT JOIN fruits f ON f.survey_id=s.id
    LEFT JOIN challenges h ON h.survey_id=s.id
    WHERE $where
    ORDER BY CASE WHEN s.status='approved' THEN 0 ELSE 1 END,datetime(s.created_at) DESC,s.id DESC
  ''',args);
  return SurveyExcelData(spec,rows);
}
Future<bool> saveSurveyExcel(Database db,List<SurveyField> fields,{int? farmerId,int? surveyId}) async {
  final data=await surveyExcelData(db,fields,farmerId:farmerId,surveyId:surveyId);
  if(data.rows.isEmpty)throw const FormatException('لا توجد استمارة محفوظة لهذا المزارع');
  return await const MethodChannel('agriculture_field/statistics_export').invokeMethod<bool>('saveXlsx',{
    'name':farmerId!=null?'agriculture_farmer_$farmerId.xlsx':'agriculture_survey_$surveyId.xlsx',
    'parts':data.individualParts(),
  })??false;
}
