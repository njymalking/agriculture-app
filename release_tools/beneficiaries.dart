import 'dart:convert';
import 'package:sqflite_sqlcipher/sqflite.dart';
import 'statistics_repository.dart';

const beneficiaryColumn='beneficiaries_json';
const maxBeneficiaries=200;
const addBeneficiaryColumn='ALTER TABLE technical_reports ADD COLUMN beneficiaries_json TEXT';

Map<int,String> decodeBeneficiaries(Object? raw) {
  if(raw==null)return {};
  if(raw is! String || raw.length>150000)throw const FormatException('بيانات المستفيدين غير صالحة');
  if(raw.trim().isEmpty)return {};
  final decoded=jsonDecode(raw);
  if(decoded is! List||decoded.length>maxBeneficiaries)throw const FormatException('قائمة المستفيدين غير صالحة');
  final result=<int,String>{};
  for(final item in decoded){
    if(item is! Map||item.length!=2||item['id'] is! int||item['name'] is! String)throw const FormatException('بيانات مستفيد غير صالحة');
    final id=item['id'] as int;
    final name=item['name'] as String;
    if(id<=0||name.trim().isEmpty||name.length>500||result.containsKey(id))throw const FormatException('بيانات مستفيد غير صالحة');
    result[id]=name;
  }
  return result;
}
String? encodeBeneficiaries(Map<int,String> names){
  if(names.isEmpty)return null;
  final raw=jsonEncode([for(final e in names.entries){'id':e.key,'name':e.value}]);
  decodeBeneficiaries(raw);
  return raw;
}
Future<void> ensureBeneficiaryColumn(Database db) async {
  await db.transaction((tx)async{
    final cols=await tx.rawQuery('PRAGMA table_info(technical_reports)');
    if(!cols.any((c)=>c['name']==beneficiaryColumn))await tx.execute(addBeneficiaryColumn);
  });
}
Future<Map<int,String>> resolveBeneficiaries(DatabaseExecutor tx,List<int> ids,Map<int,String> previous) async {
  if(ids.length>maxBeneficiaries||ids.toSet().length!=ids.length)throw const FormatException('الحد الأقصى 200 مستفيد دون تكرار');
  final result=<int,String>{};
  for(final id in ids){
    if(previous.containsKey(id)){result[id]=previous[id]!;continue;}
    final row=await tx.query('farmers',columns:['full_name'],where:'id=?',whereArgs:[id]);
    if(row.length!=1)throw const FormatException('أحد سجلات المزارعين غير موجود');
    result[id]=row.single['full_name'] as String;
  }
  encodeBeneficiaries(result);
  return result;
}
Future<Map<String,List<List<Object?>>>> monthlyBeneficiarySheets(Database db,StatisticsFilter filter)async{
  final reports=await db.rawQuery('''
    SELECT r.id,r.activity_date,r.description,r.indicator,r.beneficiaries_json,
      l.governorate,l.district,l.isolation,l.village
    FROM technical_reports r LEFT JOIN locations l ON l.id=r.location_id
    WHERE r.status='approved' AND r.activity_date>=? AND r.activity_date<?
    ORDER BY r.activity_date,r.id
  ''',[filter.start,filter.end]);
  final table=<List<Object?>>[
    ['رقم التقرير','تاريخ النشاط','المحافظة','المديرية','العزلة','القرية','وصف النشاط','المؤشر','عدد المستفيدين في النشاط (غير قابل للجمع)','معرف المزارع','اسم المزارع المستفيد']
  ];
  for(final r in reports){
    final names=decodeBeneficiaries(r[beneficiaryColumn]);
    final prefix=<Object?>[for(final k in ['id','activity_date','governorate','district','isolation','village','description','indicator'])r[k],names.length];
    if(names.isEmpty){table.add([...prefix,null,null]);}
    else{for(final e in names.entries)table.add([...prefix,e.key,e.value]);}
  }
  return {'مستفيدو الأنشطة الفنية':table};
}
