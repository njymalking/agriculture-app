import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:agriculture_field/beneficiaries.dart';
import 'package:agriculture_field/report_repository.dart';
import 'package:agriculture_field/report_export.dart';
import 'package:agriculture_field/backup_repository.dart';
import 'package:agriculture_field/statistics_repository.dart';
import 'package:agriculture_field/statistics_export.dart';

void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  test('legacy schema extension, report selection, monthly rows and old/new backups',()async{
    sqfliteFfiInit();
    final schema=(jsonDecode(await rootBundle.loadString('assets/schema_statements.json')) as List).cast<String>();
    final db=await databaseFactoryFfi.openDatabase(inMemoryDatabasePath,options:OpenDatabaseOptions(singleInstance:false,version:1,onConfigure:(d)=>d.execute('PRAGMA foreign_keys=ON'),onCreate:(d,_)async{for(final sql in schema.where((s)=>s!=addBeneficiaryColumn))await d.execute(sql);}));
    try{
      final repo=ReportRepository(db);
      final oldId=await repo.save({'description':'قديم'},[],approved:false);
      await ensureBeneficiaryColumn(db);
      await ensureBeneficiaryColumn(db);
      expect((await repo.load(oldId)).values['description'],'قديم');
      expect(decodeBeneficiaries((await repo.load(oldId)).values[beneficiaryColumn]),isEmpty);
      final a=await db.insert('farmers',{'full_name':'مزارع اختبار أول'});
      final b=await db.insert('farmers',{'full_name':'مزارع اختبار ثان'});
      final input=<String,Object?>{'activity_date':'2026-12-10','governorate':'اختبار','district':'مديرية اختبار','description':'نشاط اختبار','indicator':'تدريب','unit':'عدد','achieved':'1'};
      final id=await repo.save(input,[],approved:true,beneficiaryIds:[a,b]);
      final report=await repo.load(id);
      expect(decodeBeneficiaries(report.values[beneficiaryColumn]),{a:'مزارع اختبار أول',b:'مزارع اختبار ثان'});
      expect(report.values['description'],'نشاط اختبار');
      expect(await reportHtml(report),contains('مزارع اختبار أول'));
      await expectLater(repo.save(input,[],approved:true,beneficiaryIds:[a,a]),throwsFormatException);
      await expectLater(repo.save(input,[],approved:true,beneficiaryIds:[999999]),throwsFormatException);
      await repo.save({...input,'activity_date':'2026-11-10'},[],approved:true,beneficiaryIds:[a]);
      await repo.save(input,[],approved:false,beneficiaryIds:[b]);
      final monthly=await monthlyBeneficiarySheets(db,StatisticsFilter(2026,12));
      final rows=monthly.values.single;
      expect(rows.length,3);
      expect(rows[1].last,'مزارع اختبار أول');
      expect(rows[2].last,'مزارع اختبار ثان');
      expect(rows[1][8],2);
      final backup=BackupRepository(db,preflightFactory:databaseFactoryFfi);
      final bytes=await backup.snapshot();
      final decoded=await backup.decode(bytes);
      await backup.preflight(decoded);
      await backup.restore(decoded);
      expect(decodeBeneficiaries((await repo.load(id)).values[beneficiaryColumn]).length,2);
      final old=jsonDecode(utf8.decode(bytes)) as Map;
      for(final row in old['tables']['technical_reports'] as List){(row as Map).remove(beneficiaryColumn);}
      final legacy=await backup.decode(Uint8List.fromList(utf8.encode(jsonEncode(old))));
      await backup.preflight(legacy);
      await backup.restore(legacy);
      expect(decodeBeneficiaries((await repo.load(id)).values[beneficiaryColumn]),isEmpty);
      final parts=workbookParts(monthly);
      expect(parts['xl/worksheets/sheet1.xml'],contains('مزارع اختبار أول'));
    }finally{await db.close();}
  });
}
