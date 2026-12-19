from pathlib import Path
import re

root = Path("source")

def replace(path, old, new, expected=1):
    p = root / path
    source = p.read_text(encoding="utf-8")
    count = source.count(old)
    if count != expected:
        raise SystemExit(f"{path}: expected {expected} occurrence(s), found {count}: {old[:100]!r}")
    p.write_text(source.replace(old, new), encoding="utf-8")

replace(
    "lib/report_repository.dart",
    "SELECT r.id,r.activity_date,r.display_hijri_date,r.description,r.indicator,r.achieved,r.unit,r.status,l.governorate,l.district,l.isolation,l.village FROM technical_reports r",
    "SELECT r.id,r.created_at,r.activity_date,r.display_hijri_date,r.description,r.indicator,r.achieved,r.unit,r.status,l.governorate,l.district,l.isolation,l.village FROM technical_reports r",
)

replace(
    "lib/report_export.dart",
    "const int maxBatchReports = 500;\n",
    """const int maxBatchReports = 500;

List<int> orderedReportIds(
  List<Map<String,Object?>> reports,
  Iterable<int> selectedIds,
) {
  final selected=selectedIds.toSet();
  final rows=reports.where((r)=>selected.contains(r['id'] as int)).toList();
  rows.sort((a,b){
    final byCreated=clean(a['created_at']).compareTo(clean(b['created_at']));
    return byCreated!=0?byCreated:(a['id'] as int).compareTo(b['id'] as int);
  });
  return rows.map((r)=>r['id'] as int).toList();
}

Map<int,int> monthlyActivityNumbers(List<Map<String,Object?>> reports) {
  final rows=[...reports];
  rows.sort((a,b){
    final byCreated=clean(a['created_at']).compareTo(clean(b['created_at']));
    return byCreated!=0?byCreated:(a['id'] as int).compareTo(b['id'] as int);
  });
  final counts=<String,int>{};
  final numbers=<int,int>{};
  for(final row in rows){
    final created=clean(row['created_at']);
    final month=RegExp(r'^\\d{4}-\\d{2}').firstMatch(created)?.group(0)??'unknown';
    final id=row['id'] as int;
    final number=(counts[month]??0)+1;
    counts[month]=number;
    numbers[id]=number;
  }
  return numbers;
}
""",
)
replace(
    "lib/report_export.dart",
    "...reportFields.keys,...headerKeys,'status','id'",
    "...reportFields.keys,...headerKeys,'status','id','activity_number'",
)
replace(
    "lib/report_pages.dart",
    """      final ids=<int>[];
      if(onlyId!=null){ids.add(onlyId);}
      else{
        stage='BATCH-LIST';
        final available=await widget.repo.list();
        if(!mounted)return;
        if(available.isEmpty){message(context,'لا توجد تقارير متاحة للتصدير');return;}
""",
    """      final ids=<int>[];
      stage='BATCH-LIST';
      final available=await widget.repo.list();
      if(!mounted)return;
      if(available.isEmpty){message(context,'لا توجد تقارير متاحة للتصدير');return;}
      final activityNumbers=monthlyActivityNumbers(available);
      if(onlyId!=null){ids.add(onlyId);}
      else{
""",
)
replace("lib/report_pages.dart", "        ids.addAll(answer);", "        ids.addAll(orderedReportIds(available,answer));")
replace(
    "lib/report_pages.dart",
    "      for(final id in ids){stage='BATCH-LOAD-$id';data.add(await widget.repo.load(id));}",
    "      for(final id in ids){stage='BATCH-LOAD-$id';final report=await widget.repo.load(id);report.values['activity_number']=activityNumbers[id]??1;data.add(report);}",
)

# The ordinary single-report PDF path loads one ReportData object from the
# repository. Patch that data immediately after the load; do not assume the
# name of the downstream PDF preview function.
preview_source = (root / "lib/report_pages.dart").read_text(encoding="utf-8")
report_load_pattern = re.compile(
    r"(final\\s+(\\w+)\\s*=\\s*await\\s+widget\\.repo\\.load\\(id\\)\\s*;)"
)
print("=== REPORT_PAGES PREVIEW DIAGNOSTICS ===")
for _line_no, _line in enumerate(preview_source.splitlines(), 1):
    if "preview" in _line.lower() or "repo.load" in _line or "load(" in _line or "Future<void>" in _line:
        print(f"{_line_no}: {_line}")
report_load_matches = list(report_load_pattern.finditer(preview_source))
if len(report_load_matches) != 1:
    raise SystemExit(
        "lib/report_pages.dart: expected one assigned single-report load, "
        f"found {len(report_load_matches)}"
    )
report_load_match = report_load_matches[0]
report_var = report_load_match.group(2)
preview_injection = (
    "\\n      final _activityRows=await widget.repo.list();"
    "\\n      final _activityNumbers=monthlyActivityNumbers(_activityRows);"
    "\\n      " + report_var + ".values['activity_number']=_activityNumbers[id]??1;"
)
insert_at = report_load_match.end(1)
preview_source = preview_source[:insert_at] + preview_injection + preview_source[insert_at:]
(root / "lib/report_pages.dart").write_text(preview_source, encoding="utf-8")
replace(
    "lib/report_docx.dart",
    "_p('التقرير الفني — '+(i+1).toString()+(r.id==null?'':' • رقم السجل: '+r.id.toString()),bold:true,size:26,align:'center')",
    "_p('النشاط: '+(v['activity_number']??(i+1)).toString(),bold:true,size:26,align:'center')",
)
# apply_v105_fixes.py runs before this script. It changes the PDF page
# title from an inline literal to the reportTitle variable and also injects
# reportNumber. Patch that actual post-v1.0.5 structure first; retain a
# fallback for older source-template variants.
import re

template_path = root / "assets/report_template.html"
template_source = template_path.read_text(encoding="utf-8")

report_title_pattern = re.compile(
    r"const v=p\.values\|\|\{\}, images=p\.images\|\|\[\], "
    r"textExtras=\[\], captionExtras=\[\];const reportTitle=.*?;"
)
report_title_matches = list(report_title_pattern.finditer(template_source))

if len(report_title_matches) == 1:
    template_source = report_title_pattern.sub(
        "const v=p.values||{}, images=p.images||[], textExtras=[], captionExtras=[];"
        "const reportTitle='النشاط: '+String(v.activity_number||reportNumber||'');",
        template_source,
        count=1,
    )
elif len(report_title_matches) > 1:
    raise SystemExit(
        "assets/report_template.html: multiple v1.0.5 reportTitle declarations "
        f"found ({len(report_title_matches)})"
    )
elif "const reportTitle='النشاط: '" not in template_source:
    # Older templates have a literal title directly in page().
    title_pattern = re.compile(
        r"f\.append\(el\('div','title','[^']*'\)\)"
    )
    title_matches = list(title_pattern.finditer(template_source))
    if len(title_matches) != 1:
        raise SystemExit(
            "assets/report_template.html: could not identify one supported PDF "
            "title structure (v1.0.5 reportTitle or legacy page title); "
            f"legacy matches={len(title_matches)}, reportTitle declarations={len(report_title_matches)}"
        )
    template_source = title_pattern.sub(
        "f.append(el('div','title','النشاط: '+String(v.activity_number||'')+' — متابعة'))",
        template_source,
        count=1,
    )

# The activity title already appears in the report's repeating header.
# Remove the redundant full-width table row so it is shown only once.
table_row_pattern = re.compile(
    r"let a=r\(\);cell\(a,'th','[^']*',5\);a=r\(\);for"
)
table_row_matches = list(table_row_pattern.finditer(template_source))
if len(table_row_matches) != 1:
    raise SystemExit(
        "assets/report_template.html: expected exactly one duplicate activity "
        f"title row, found {len(table_row_matches)}"
    )
template_source = table_row_pattern.sub("let a=r();for", template_source, count=1)

if "reportTitle='النشاط: '" in template_source:
    assert "String(v.activity_number||reportNumber||'')" in template_source
else:
    assert "النشاط: '+String(v.activity_number||'')" in template_source
assert not re.search(r"cell\(a,'th','النشاط:[^']*',5\)", template_source)
template_path.write_text(template_source, encoding="utf-8")
assert "النشاط:" in template_source

replace(
    "test/batch_export_test.dart",
    "  test('two independent reports in one editable DOCX and PDF payload',()async{",
    """  test('activity exports sort by creation time and restart numbering each month', () {
    final rows=<Map<String,Object?>>[
      {'id':30,'created_at':'2027-01-02 08:00:00'},
      {'id':20,'created_at':'2026-12-02 08:00:00'},
      {'id':10,'created_at':'2026-12-01 08:00:00'},
      {'id':40,'created_at':'2027-01-01 08:00:00'},
    ];
    expect(orderedReportIds(rows,[30,20,10,40]),[10,20,40,30]);
    expect(monthlyActivityNumbers(rows),{10:1,20:2,40:1,30:2});
  });
  test('two independent reports in one editable DOCX and PDF payload',()async{""",
)
replace(
    "test/batch_export_test.dart",
    "ReportData({'id':47,'description':'نشاط أول','status':'approved','activity_date':'2026-12-01','right_logo':png,'left_logo':png,beneficiaryColumn:encodeBeneficiaries({1:'مزارع اختبار'})},[ReportAttachment('qa.png',png,caption:'صورة أولى')]),\n      ReportData({'id':12,'description':'نشاط ثان','status':'approved','activity_date':'2026-12-02','right_logo':png,'left_logo':png},[]),",
    "ReportData({'id':47,'activity_number':1,'description':'نشاط أول','status':'approved','activity_date':'2026-12-01','right_logo':png,'left_logo':png,beneficiaryColumn:encodeBeneficiaries({1:'مزارع اختبار'})},[ReportAttachment('qa.png',png,caption:'صورة أولى')]),\n      ReportData({'id':12,'activity_number':2,'description':'نشاط ثان','status':'approved','activity_date':'2026-12-02','right_logo':png,'left_logo':png},[]),",
)
replace("test/batch_export_test.dart", "contains('التقرير الفني — 1')", "contains('النشاط: 1')")
replace("test/batch_export_test.dart", "contains('التقرير الفني — 2')", "contains('النشاط: 2')")
replace(
    "test/batch_export_test.dart",
    "    expect(html,contains('dir=\"rtl\"'));",
    "    expect(html,contains('dir=\"rtl\"'));\n    // Activity labels are generated by JavaScript from the JSON payload.\n    expect(html,contains('\"activity_number\":1'));\n    expect(html,contains('\"activity_number\":2'));",
)

print("Applied oldest-first activity ordering and monthly activity numbering to PDF and DOCX exports.")
