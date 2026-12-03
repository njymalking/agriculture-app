import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';
import 'package:agriculture_field/backup_repository.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Android SQLite: full restore, attachments, high-water marks and rollback', (tester) async {
    final path = p.join(await getDatabasesPath(), 'agri_rc_restore_test.sqlite');
    await deleteDatabase(path);
    final statements = (jsonDecode(await rootBundle.loadString('assets/schema_statements.json')) as List).cast<String>();
    final db = await openDatabase(path, singleInstance: false, version: 1,
        onConfigure: (d) => d.execute('PRAGMA foreign_keys=ON'),
        onCreate: (d, _) async {
          for (final sql in statements) {
            await d.execute(sql);
          }
        });
    try {
      final repo = BackupRepository(db);
      final loc = await db.insert('locations', {'governorate': 'اختبار', 'district': 'مديرية اختبار'});
      final farmer = await db.insert('farmers', {'full_name': 'سجل اصطناعي', 'location_id': loc});
      await db.insert('surveys', {'id': 3, 'farmer_id': farmer, 'location_id': loc, 'farmer_name': 'سجل اصطناعي', 'status': 'approved'});
      await db.insert('crops', {'survey_id': 3, 'slot': 1, 'crop_name': 'قمح'});
      final report = await db.insert('technical_reports', {'id': 4, 'description': 'تقرير اصطناعي'});
      final blob = Uint8List.fromList([1, 2, 3, 4, 255]);
      await db.insert('report_attachments', {'report_id': report, 'sort_order': 1, 'file_name': 'test.png', 'mime_type': 'image/png', 'content': blob});
      final old = await repo.decode(await repo.snapshot());
      await repo.preflight(old);
      await db.insert('surveys', {'id': 20});
      await db.delete('surveys', where: 'id=?', whereArgs: [20]);
      await db.update('office_settings', {'left_header': 'حالة أحدث'});
      final safety = await repo.decode(await repo.snapshot());
      await repo.preflight(safety);
      await repo.restore(old);
      expect((await db.query('surveys')).single['id'], 3);
      expect((await db.query('report_attachments')).single['content'], orderedEquals(blob));
      expect((await db.query('crops')).single['crop_name'], 'قمح');
      expect((await db.query('office_settings')).single['left_header'], isNull);
      expect(await db.rawInsert('INSERT INTO surveys DEFAULT VALUES'), 21);
      final malformed = await repo.decode(await repo.snapshot());
      malformed.tables['surveys']!.first['farmer_id'] = 999999;
      final before = await db.query('surveys', orderBy: 'id');
      await expectLater(repo.restore(malformed), throwsA(anything));
      expect(await db.query('surveys', orderBy: 'id'), before);
      await repo.checkDb(db);
    } finally {
      await db.close();
      await deleteDatabase(path);
    }
  });
}
