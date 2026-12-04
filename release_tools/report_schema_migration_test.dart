import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'package:agriculture_field/report_pages.dart';
import 'package:agriculture_field/report_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late Database db;

  setUpAll(sqfliteFfiInit);

  setUp(() async {
    db = await databaseFactoryFfi.openDatabase(
      inMemoryDatabasePath,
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

  testWidgets('batch picker opens after legacy schema migration', (tester) async {
    await tester.pumpWidget(
      MaterialApp(home: ReportsPage(repo: ReportRepository(db))),
    );
    // ReportsPage intentionally shows an indeterminate progress indicator
    // while the asynchronous SQLite query runs. pumpAndSettle waits for every
    // animation to stop, so it can never settle while that indicator is on
    // screen. Pump bounded frames instead and assert that the real row appears.
    var reportLoaded = false;
    for (var frame = 0; frame < 40; frame++) {
      await tester.pump(const Duration(milliseconds: 100));
      if (find.text('تقرير محفوظ قبل التحديث').evaluate().isNotEmpty) {
        reportLoaded = true;
        break;
      }
    }
    expect(reportLoaded, isTrue,
        reason: 'Legacy report did not finish loading within 4 seconds.');
    expect(find.text('تقرير محفوظ قبل التحديث'), findsOneWidget);
    await tester.tap(find.byTooltip('تصدير عدة تقارير'));
    await tester.pumpAndSettle();
    expect(find.textContaining('اختيار التقارير'), findsOneWidget);
  });

  test('creates a missing attachment table without changing report rows', () async {
    final loaded = await ReportRepository(db).load(41);
    expect(loaded.id, 41);
    expect(loaded.images, isEmpty);
    final tables = await db.rawQuery(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='report_attachments'",
    );
    expect(tables, hasLength(1));
    expect((await db.query('technical_reports')).single['description'],
        'تقرير محفوظ قبل التحديث');
  });

  test('missing core table does not delete unrelated user data', () async {
    final isolated = await databaseFactoryFfi.openDatabase(
      inMemoryDatabasePath,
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
    }
  });
}
