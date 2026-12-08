import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:agriculture_field/report_pages.dart';
import 'package:agriculture_field/report_repository.dart';

class _CachedReportRepository extends ReportRepository {
  final List<Map<String, Object?>> cachedRows;
  _CachedReportRepository(super.db, this.cachedRows);

  @override
  Future<List<Map<String, Object?>>> list({
    String search = '',
    String? status,
  }) async {
    return cachedRows.where((row) {
      final matchesStatus = status == null || row['status'] == status;
      final q = search.trim();
      final matchesQuery = q.isEmpty ||
          row['id'].toString().contains(q) ||
          row['description'].toString().contains(q) ||
          row['activity_date'].toString().contains(q);
      return matchesStatus && matchesQuery;
    }).toList();
  }
}

Future<void> pumpUntilFound(
  WidgetTester tester,
  Finder finder, {
  int maxPumps = 100,
}) async {
  for (var i = 0; i < maxPumps; i++) {
    if (finder.evaluate().isNotEmpty) return;
    await tester.pump(const Duration(milliseconds: 100));
  }
  fail('Widget did not appear after ${maxPumps * 100} ms: $finder');
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Database db;
  late Directory tempDir;

  setUpAll(sqfliteFfiInit);

  setUp(() async {
    tempDir = await Directory.systemTemp.createTemp('agri_report_migration_');
    db = await databaseFactoryFfi.openDatabase(
      '${tempDir.path}/reports.sqlite',
      options: OpenDatabaseOptions(
        singleInstance: false,
        version: 1,
        onConfigure: (database) async {
          await database.execute('PRAGMA foreign_keys=ON');
        },
      ),
    );
    await db.execute('''
      CREATE TABLE locations(
        id INTEGER PRIMARY KEY,
        governorate TEXT,
        district TEXT
      )
    ''');
    await db.execute('''
      CREATE TABLE technical_reports(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        activity_date TEXT,
        location_id INTEGER,
        description TEXT,
        indicator TEXT,
        achieved REAL,
        unit TEXT
      )
    ''');
    await db.insert('locations', {
      'id': 7,
      'governorate': 'محافظة الاختبار',
      'district': 'مديرية الاختبار',
    });
    await db.insert('technical_reports', {
      'id': 41,
      'activity_date': '2026-12-01',
      'location_id': 7,
      'description': 'تقرير محفوظ قبل التحديث',
      'indicator': 'عدد الأنشطة',
      'achieved': 3,
      'unit': 'عدد',
    });
  });

  tearDown(() async {
    await db.close();
    await tempDir.delete(recursive: true);
  });

  test('adds compatible columns and preserves existing report rows', () async {
    final rows = await ReportRepository(db).list();
    expect(rows, hasLength(1));
    expect(rows.single['id'], 41);
    expect(rows.single['description'], 'تقرير محفوظ قبل التحديث');
    expect(rows.single['governorate'], 'محافظة الاختبار');
    expect(rows.single['isolation'], '');
    expect(rows.single['village'], '');
    expect(rows.single['status'], 'draft');

    final stored = await db.rawQuery(
      'SELECT id,description,location_id FROM technical_reports WHERE id=41',
    );
    expect(stored.single['description'], 'تقرير محفوظ قبل التحديث');
    expect(stored.single['location_id'], 7);
  });

  testWidgets(
    'batch picker opens after legacy schema migration',
    (tester) async {
      final migratedRows = await tester.runAsync(
        () => ReportRepository(db).list(),
      );
      expect(migratedRows, isNotNull);
      final rows = migratedRows!;
      expect(rows, hasLength(1));
      expect(rows.single['id'], 41);

      await tester.pumpWidget(
        MaterialApp(
          home: ReportsPage(
            repo: _CachedReportRepository(db, rows),
          ),
        ),
      );

      final reportFinder = find.text('تقرير محفوظ قبل التحديث');
      await pumpUntilFound(tester, reportFinder);
      expect(reportFinder, findsOneWidget);

      await tester.tap(find.byTooltip('تصدير عدة تقارير'));
      final pickerFinder = find.textContaining('اختيار التقارير');
      await pumpUntilFound(tester, pickerFinder);
      expect(pickerFinder, findsOneWidget);
    },
    timeout: const Timeout(Duration(seconds: 45)),
  );

  test('serializes simultaneous list and attachment schema initialization', () async {
    final repo = ReportRepository(db);
    final results = await Future.wait([
      repo.list(),
      repo.load(41),
    ]);
    final rows = results[0] as List<Map<String, Object?>>;
    final loaded = results[1] as ReportData;
    expect(rows, hasLength(1));
    expect(rows.single['id'], 41);
    expect(loaded.id, 41);
    expect(loaded.images, isEmpty);
  });

  test('creates a missing attachment table without changing report rows', () async {
    final loaded = await ReportRepository(db).load(41);
    expect(loaded.id, 41);
    expect(loaded.images, isEmpty);

    final tables = await db.rawQuery(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='report_attachments'",
    );
    expect(tables, hasLength(1));
    expect(
      (await db.query('technical_reports')).single['description'],
      'تقرير محفوظ قبل التحديث',
    );
  });

  test('missing core table does not delete unrelated user data', () async {
    final isolatedDir =
        await Directory.systemTemp.createTemp('agri_report_missing_table_');
    final isolated = await databaseFactoryFfi.openDatabase(
      '${isolatedDir.path}/isolated.sqlite',
      options: OpenDatabaseOptions(singleInstance: false),
    );
    try {
      await isolated.execute(
        'CREATE TABLE user_notes(id INTEGER PRIMARY KEY, note TEXT)',
      );
      await isolated.insert('user_notes', {'id': 1, 'note': 'keep'});
      await expectLater(
        ReportRepository(isolated).list(),
        throwsA(isA<StateError>()),
      );
      expect((await isolated.query('user_notes')).single['note'], 'keep');
    } finally {
      await isolated.close();
      await isolatedDir.delete(recursive: true);
    }
  });
}
