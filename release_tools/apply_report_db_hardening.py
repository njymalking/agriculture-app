"""Harden technical-report database loading against older SQLite schemas."""
from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent.parent / "source"
TOOLS = Path(__file__).resolve().parent


def rep(source, old, new, label):
    count = source.count(old)
    if count != 1:
        raise RuntimeError(f"Unexpected {label} anchor count ({count}): {old[:120]}")
    return source.replace(old, new, 1)


def edit(path, transform):
    target = ROOT / path
    before = target.read_text(encoding="utf-8")
    after = transform(before)
    if before == after:
        raise RuntimeError(f"No change applied to {path}")
    target.write_text(after, encoding="utf-8")


def repository(source):
    migration = """  ReportRepository(this.db);
  Future<void>? _schemaReady;
  Future<void>? _attachmentsSchemaReady;

  Future<void> ensureSchema({bool attachments = false}) {
    // Serialize all schema work on this repository/database connection.
    // The attachment migration must never race the core report migration.
    final core = _schemaReady ??= _ensureSchemaNow(attachments: false).catchError((Object error, StackTrace stack) {
      _schemaReady = null;
      Error.throwWithStackTrace(error, stack);
    });
    if (!attachments) return core;
    return _attachmentsSchemaReady ??= core.then((_) {
      return _ensureSchemaNow(attachments: true);
    }).catchError((Object error, StackTrace stack) {
      _attachmentsSchemaReady = null;
      Error.throwWithStackTrace(error, stack);
    });
  }

  Future<void> _ensureSchemaNow({required bool attachments}) async {
    await db.transaction((tx) async {
      Future<void> addCompatibleColumns(
        String table,
        Map<String, String> columns, {
        Set<String> identityColumns = const {},
      }) async {
        final exists = await tx.rawQuery(
          "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
          [table],
        );
        if (exists.isEmpty) {
          throw StateError('RPT-SCHEMA-MISSING-$table');
        }
        final existing = {
          for (final c in await tx.rawQuery('PRAGMA table_info($table)'))
            (c['name'] as String): c,
        };
        for (final key in identityColumns) {
          if (!existing.containsKey(key)) {
            throw StateError('RPT-SCHEMA-INVALID-$table-$key');
          }
        }
        for (final entry in columns.entries) {
          if (!existing.containsKey(entry.key)) {
            await tx.execute(
              'ALTER TABLE $table ADD COLUMN ${entry.key} ${entry.value}',
            );
          }
        }
      }

      await addCompatibleColumns(
        'locations',
        const {
          'governorate': "TEXT NOT NULL DEFAULT ''",
          'district': "TEXT NOT NULL DEFAULT ''",
          'isolation': "TEXT NOT NULL DEFAULT ''",
          'village': "TEXT NOT NULL DEFAULT ''",
        },
        identityColumns: {'id'},
      );
      await addCompatibleColumns(
        'technical_reports',
        const {
          'activity_date': 'TEXT',
          // Required by creation-time ordering; legacy rows are backfilled below.
          'created_at': 'TEXT',
          'display_hijri_date': 'TEXT',
          'location_id': 'INTEGER',
          'description': 'TEXT',
          'indicator': 'TEXT',
          'achieved': 'REAL',
          'unit': 'TEXT',
          'executor': 'TEXT',
          'director_role': 'TEXT',
          'coordinator_role': 'TEXT',
          'association_role': 'TEXT',
          'challenges': 'TEXT',
          'outcomes': 'TEXT',
          'left_header': 'TEXT',
          'right_header': 'TEXT',
          'left_logo': 'BLOB',
          'center_logo': 'BLOB',
          'right_logo': 'BLOB',
          'status': "TEXT NOT NULL DEFAULT 'draft'",
          'beneficiaries_json': 'TEXT',
        },
        identityColumns: {'id'},
      );
      // Preserve old records and give them a deterministic legacy timestamp.
      // New records keep their real created_at value.
      await tx.execute(
        "UPDATE technical_reports SET created_at=coalesce(nullif(trim(created_at),''),nullif(activity_date,''),'1970-01-01 00:00:00') WHERE created_at IS NULL OR trim(created_at)=''",
      );
      if (attachments) {
        final exists = await tx.rawQuery(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='report_attachments'",
        );
        if (exists.isEmpty) {
          await tx.execute('''
            CREATE TABLE report_attachments(
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              report_id INTEGER NOT NULL REFERENCES technical_reports(id) ON DELETE CASCADE,
              sort_order INTEGER NOT NULL CHECK(typeof(sort_order)='integer' AND sort_order>=1),
              file_name TEXT NOT NULL,
              mime_type TEXT NOT NULL,
              content BLOB NOT NULL CHECK(typeof(content)='blob' AND length(content)>0),
              caption TEXT,
              UNIQUE(report_id,sort_order)
            )
          ''');
        } else {
          await addCompatibleColumns(
            'report_attachments',
            const {'mime_type': "TEXT NOT NULL DEFAULT 'application/octet-stream'", 'caption': 'TEXT'},
            identityColumns: {
              'id',
              'report_id',
              'sort_order',
              'file_name',
              'content',
            },
          );
        }
      }
    });
  }"""

    source = rep(source, "  ReportRepository(this.db);", migration, "repository constructor")
    source = rep(
        source,
        "  Future<List<Map<String,Object?>>> list({String search='',String? status}) {\n    final q=search.trim();\n    return db.rawQuery(",
        "  Future<List<Map<String,Object?>>> list({String search='',String? status}) async {\n    await ensureSchema();\n    final q=search.trim();\n    return db.rawQuery(",
        "list method",
    )
    source = rep(
        source,
        "  Future<Map<String,Object?>> office() async=>Map.of((await db.query('office_settings',where:'id=1')).single);",
        "  Future<Map<String,Object?>> office() async {\n    await db.execute('INSERT OR IGNORE INTO office_settings(id) VALUES(1)');\n    return Map.of((await db.query('office_settings',where:'id=1')).single);\n  }",
        "office method",
    )
    source = rep(
        source,
        "  Future<ReportData> load(int id)=>db.transaction((tx)async {",
        "  Future<ReportData> load(int id) async {\n    await ensureSchema(attachments: true);\n    return db.transaction((tx)async {",
        "load method",
    )
    source = rep(
        source,
        "    return ReportData(row,[for(final a in images)ReportAttachment(clean(a['file_name']),a['content'] as Uint8List,caption:clean(a['caption']))]);\n  });\n  Future<int> save(",
        "    return ReportData(row,[for(final a in images)ReportAttachment(clean(a['file_name']),a['content'] as Uint8List,caption:clean(a['caption']))]);\n    });\n  }\n  Future<int> save(",
        "load terminator",
    )
    source = rep(
        source,
        "  Future<int> save(Map<String,Object?> data,List<ReportAttachment> images,{int? id,required bool approved,List<int>? beneficiaryIds}) async {\n    final errors=validateReport(data,approved:approved);",
        "  Future<int> save(Map<String,Object?> data,List<ReportAttachment> images,{int? id,required bool approved,List<int>? beneficiaryIds}) async {\n    await ensureSchema(attachments: true);\n    final errors=validateReport(data,approved:approved);",
        "save method",
    )
    source = rep(
        source,
        "        final settings=(await tx.query('office_settings',where:'id=1')).single;",
        "        await tx.execute('INSERT OR IGNORE INTO office_settings(id) VALUES(1)');\n        final settings=(await tx.query('office_settings',where:'id=1')).single;",
        "save office settings lookup",
    )

    source = rep(
        source,
        """  Future<List<Map<String,Object?>>> list({String search='',String? status}) async {
    await ensureSchema();
    final q=search.trim();
    return db.rawQuery('''SELECT r.id,r.activity_date,r.display_hijri_date,r.description,r.indicator,r.achieved,r.unit,r.status,l.governorate,l.district,l.isolation,l.village FROM technical_reports r LEFT JOIN locations l ON l.id=r.location_id WHERE (? IS NULL OR r.status=?) AND (?='' OR instr(CAST(r.id AS TEXT),?)>0 OR instr(coalesce(r.description,''),?)>0 OR instr(coalesce(r.indicator,''),?)>0 OR instr(coalesce(l.governorate,''),?)>0 OR instr(coalesce(l.district,''),?)>0) ORDER BY r.activity_date DESC,r.id DESC''',[status,status,q,q,q,q,q,q]);
  }""",
        """  Future<List<Map<String,Object?>>> list({String search='',String? status}) async {
    await ensureSchema();
    final q=search.trim();
    final where = <String>[];
    final args = <Object?>[];
    if (status != null && status.trim().isNotEmpty) {
      where.add('r.status = ?');
      args.add(status.trim());
    }
    if (q.isNotEmpty) {
      where.add("(instr(CAST(r.id AS TEXT),?)>0 OR instr(coalesce(r.description,''),?)>0 OR instr(coalesce(r.indicator,''),?)>0 OR instr(coalesce(l.governorate,''),?)>0 OR instr(coalesce(l.district,''),?)>0)");
      args.addAll(List<Object?>.filled(5, q));
    }
    final filter = where.isEmpty ? '' : 'WHERE ${where.join(' AND ')}';
    return db.rawQuery(
      'SELECT r.id,r.activity_date,r.display_hijri_date,r.description,r.indicator,r.achieved,r.unit,r.status,l.governorate,l.district,l.isolation,l.village FROM technical_reports r LEFT JOIN locations l ON l.id=r.location_id $filter ORDER BY r.activity_date DESC,r.id DESC',
      args,
    );
  }""",
        "avoid null SQLCipher bindings in report list",
    )

    return source


def integration(source):
    source = rep(
        source,
        "import 'package:agriculture_field/backup_repository.dart';",
        "import 'package:agriculture_field/backup_repository.dart';\nimport 'package:agriculture_field/report_repository.dart';",
        "Android report repository import",
    )
    return rep(
        source,
        "      final encrypted=await openAgricultureDatabase(pass,directory:dir.path);\n      try {",
        """      final encrypted=await openAgricultureDatabase(pass,directory:dir.path);
      final reportRepo = ReportRepository(encrypted);
      final reportResults = await Future.wait([
        reportRepo.list(),
        reportRepo.load(report),
      ]);
      final reportRows = reportResults[0] as List<Map<String, Object?>>;
      final loadedReport = reportResults[1] as ReportData;
      expect(reportRows, hasLength(1));
      expect(reportRows.single['id'], report);
      expect(reportRows.single['description'], 'QA only');
      expect(loadedReport.id, report);
      expect(loadedReport.images, hasLength(1));
      try {""",
        "Android encrypted report list/load concurrency",
    )


def pages(source):
    source = rep(
        source,
        "String errorText(Object e)=>e is FormatException?e.message:'تعذر إتمام العملية. حاول مرة أخرى.';",
        """String errorText(Object e){
  if (e is FormatException) return e.message;
  if (e is StateError && e.message.toString().startsWith('RPT-')) {
    return 'تعذر الوصول لبيانات التقارير (${e.message}).';
  }
  return 'تعذر إتمام العملية. حاول مرة أخرى.';
}
String reportLoadCode(Object? error) {
  if (error is StateError && error.message.toString().startsWith('RPT-')) {
    return error.message.toString();
  }
  final detail = error.toString().toLowerCase();
  if (detail.contains('database is locked') ||
      detail.contains('database table is locked') ||
      detail.contains('sqlite_busy') ||
      detail.contains('sqlite_locked')) {
    return 'RPT-DB-LOCKED';
  }
  if (detail.contains('no such table')) return 'RPT-DB-TABLE-MISSING';
  if (detail.contains('no such column')) return 'RPT-DB-COLUMN-MISSING';
  if (detail.contains('database disk image is malformed') ||
      detail.contains('file is encrypted or is not a database') ||
      detail.contains('not a database')) {
    return 'RPT-DB-FILE-INVALID';
  }
  if (detail.contains('unable to open database file')) {
    return 'RPT-DB-OPEN-FAILED';
  }
  return 'RPT-LOAD-FAILED';
}""",
        "diagnostic helper",
    )
    return rep(
        source,
        "if(s.hasError)return Center(child:TextButton(onPressed:refresh,child:const Text('تعذر التحميل — إعادة المحاولة')));",
        "if(s.hasError)return Center(child:Padding(padding:const EdgeInsets.all(20),child:Column(mainAxisSize:MainAxisSize.min,children:[const Text('تعذر تحميل التقارير الفنية'),const SizedBox(height:8),SelectableText(reportLoadCode(s.error),textDirection:TextDirection.ltr),TextButton(onPressed:refresh,child:const Text('إعادة المحاولة'))])));",
        "loading error UI",
    )


edit("lib/report_repository.dart", repository)
edit("lib/report_pages.dart", pages)
edit("integration_test/encrypted_android_test.dart", integration)
shutil.copy2(TOOLS / "report_schema_migration_test.dart", ROOT / "test" / "report_schema_migration_test.dart")
print("Report database compatibility hardening and regression test installed.")
