from pathlib import Path
import shutil

ROOT = Path(__file__).resolve().parent.parent / "source"
TOOLS = Path(__file__).resolve().parent

def rep(source, old, new, label):
    count = source.count(old)
    if count != 1:
        raise RuntimeError(f"{label}: expected one anchor, found {count}")
    return source.replace(old, new, 1)

def edit(path, transform):
    target = ROOT / path
    original = target.read_text(encoding="utf-8")
    updated = transform(original)
    if updated == original:
        raise RuntimeError("No change produced for " + path)
    target.write_text(updated, encoding="utf-8")

def repository(source):
    migration = r"""
  ReportRepository(this.db);

  // Additive-only migration: never rebuild, drop, or replace user tables.
  Future<void> ensureSchema({bool attachments = false}) async {
    await db.transaction((tx) async {
      Future<Set<String>> tableColumns(String table) async {
        final exists = await tx.rawQuery(
          "SELECT name FROM sqlite_master WHERE type='table' AND name=?",
          [table],
        );
        if (exists.isEmpty) {
          throw StateError('RPT-SCHEMA-TABLE:' + table);
        }
        return {
          for (final row in await tx.rawQuery('PRAGMA table_info("' + table + '")'))
            row['name'] as String,
        };
      }

      Future<void> addCompatibleColumns(
        String table,
        Map<String, String> additions, {
        required Set<String> identityColumns,
      }) async {
        final columns = await tableColumns(table);
        for (final identity in identityColumns) {
          if (!columns.contains(identity)) {
            throw StateError('RPT-SCHEMA-IDENTITY:' + table + '.' + identity);
          }
        }
        for (final entry in additions.entries) {
          if (!columns.contains(entry.key)) {
            await tx.execute(
              'ALTER TABLE "' + table + '" ADD COLUMN "' +
              entry.key + '" ' + entry.value,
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

      if (attachments) {
        final exists = await tx.rawQuery(
          "SELECT name FROM sqlite_master WHERE type='table' AND name='report_attachments'",
        );
        if (exists.isEmpty) {
          // An older database with no attachment table cannot contain
          // attachment records there. Creating the empty child table is safe.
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
  }
"""
    source = rep(source, "  ReportRepository(this.db);", migration, "repository constructor")
    source = rep(
        source,
        "  Future<List<Map<String,Object?>>> list({String search='',String? status}) {\n    final q=search.trim();\n    return db.rawQuery(",
        "  Future<List<Map<String,Object?>>> list({String search='',String? status}) async {\n    await ensureSchema();\n    final q=search.trim();\n    return db.rawQuery(",
        "list method",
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
    return source

def pages(source):
    source = rep(
        source,
        "String errorText(Object e)=>e is FormatException?e.message:'تعذر إتمام العملية. حاول مرة أخرى.';",
        """String errorText(Object e)=>e is FormatException?e.message:'تعذر إتمام العملية. حاول مرة أخرى.';
String reportLoadCode(Object? error) {
  if (error is StateError && error.message.toString().startsWith('RPT-')) {
    return error.message.toString();
  }
  // Expose only a stable diagnostic category, never SQL, file paths, or row data.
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
shutil.copy2(TOOLS / "report_schema_migration_test.dart", ROOT / "test" / "report_schema_migration_test.dart")
print("Report database compatibility hardening and regression test installed.")
