import 'dart:convert';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:agriculture_field/survey_spec.dart';
import 'package:agriculture_field/survey_export.dart';
import 'package:agriculture_field/statistics_export.dart';
import 'package:agriculture_field/statistics_repository.dart';

void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  late Database db;
  late List<SurveyField> fields;
  setUp(() async {
    sqfliteFfiInit();
    fields=await loadFields();
    final schema=(jsonDecode(await rootBundle.loadString('assets/schema_statements.json')) as List).cast<String>();
    db=await databaseFactoryFfi.openDatabase(inMemoryDatabasePath,options:OpenDatabaseOptions(singleInstance:false,version:1,onConfigure:(d)=>d.execute('PRAGMA foreign_keys=ON'),onCreate:(d,_)async{for(final sql in schema)await d.execute(sql);}));
  });
  tearDown(()async{await db.close();});
  test('all 47 reference fields in B3:B49 order including irrigation',(){
    final spec=referenceFields(fields);
    expect(spec.map((f)=>f.source),List.generate(47,(i)=>'B'+(i+3).toString()));
    expect(spec[17].key,'irrigation');
  });
  test('monthly export includes every farmer in the selected month and preserves all surveys, numeric zero and phone text',()async{
    final loc=await db.insert('locations',{'governorate':'اختبار'});
    final a=await db.insert('farmers',{'full_name':'أول','location_id':loc});
    final b=await db.insert('farmers',{'full_name':'ثان','location_id':loc});
    final c=await db.insert('farmers',{'full_name':'خارج الشهر','location_id':loc});
    Future<int> add(int farmer,String date,String status,String name)=>db.insert('surveys',{'farmer_id':farmer,'location_id':loc,'farmer_name':name,'farmer_phone':'0771234567','holding_area':0,'area_unit':'هكتار','irrigation_source':'بئر سطحي','created_at':date,'status':status});
    final first=await add(a,'2026-12-05 12:00:00','approved','أول');
    final latest=await add(a,'2026-12-15 12:00:00','approved','أول');
    await add(a,'2026-12-20 12:00:00','draft','أول');
    await add(b,'2026-12-15 12:00:00','draft','ثان');
    await add(c,'2026-11-15 12:00:00','approved','خارج الشهر');
    await db.insert('crops',{'survey_id':latest,'slot':1,'crop_name':'قمح','area_current':0,'area_unit':'هكتار'});
    final filter=StatisticsFilter(2026,12);
    final data=await surveyExcelData(db,fields,month:filter);
    expect(data.rows.length,4);
    expect(data.farmers.length,2);
    expect(data.farmers.first['v_1'],latest);
    expect(data.farmers.first['v_5'],'0771234567');
    expect(data.farmers.first['v_8'],0);
    expect(data.farmers.first['v_13'],0);
    expect(data.farmers.first['v_19'],isNull);
    final snap=StatisticsSnapshot(filter,[],[],[],0,0,DateTime(2026,12,31));
    final parts=statisticsWorkbookParts(snap,extraSheets:data.monthlySheets(filter.period));
    expect(parts.length,12);
    expect(parts['xl/workbook.xml'],contains('بيانات مزارعي الشهر'));
    expect(parts['xl/worksheets/sheet5.xml'],contains('0771234567'));
    expect(parts['xl/worksheets/sheet6.xml'],isNot(contains('خارج الشهر')));
    final individual=await surveyExcelData(db,fields,farmerId:a);
    expect(individual.rows.length,3);
    expect(individual.rows.first['v_1'],latest);
    expect(individual.individualParts().length,7);
    final exact=await surveyExcelData(db,fields,surveyId:first);
    expect(exact.rows.single['v_1'],first);
    final empty=await surveyExcelData(db,fields,month:StatisticsFilter(2026,10));
    expect(empty.rows,isEmpty);
    expect(empty.monthlySheets('2026-10')['بيانات مزارعي الشهر']!.length,1);
  });
}
