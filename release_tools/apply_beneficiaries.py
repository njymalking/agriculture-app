from pathlib import Path
import json
import shutil
root=Path(__file__).resolve().parent.parent/'source'
tools=Path(__file__).resolve().parent
def edit(path,fn):
    p=root/path
    old=p.read_text(encoding='utf-8')
    new=fn(old)
    if old==new: raise RuntimeError('No change: '+path)
    p.write_text(new,encoding='utf-8')
def rep(s,a,b):
    if s.count(a)!=1: raise RuntimeError('Unexpected anchor: '+a[:120])
    return s.replace(a,b,1)
shutil.copy2(tools/'beneficiaries.dart',root/'lib/beneficiaries.dart')
shutil.copy2(tools/'beneficiaries_test.dart',root/'test/beneficiaries_test.dart')
p=root/'assets/schema_statements.json'
schema=json.loads(p.read_text(encoding='utf-8'))
assert not any('beneficiaries_json' in sql for sql in schema)
schema.append('ALTER TABLE technical_reports ADD COLUMN beneficiaries_json TEXT')
p.write_text(json.dumps(schema,ensure_ascii=False,indent=2),encoding='utf-8')
def database(s):
    s=rep(s,"import 'backup_repository.dart';","import 'backup_repository.dart';\nimport 'beneficiaries.dart';")
    s=rep(s,'        if(a[i].length!=b[i].length ||\n          a[i].entries.any((e)=>!b[i].containsKey(e.key)||!_sameValue(e.value,b[i][e.key]))) {', '''        final left=Map<String,Object?>.of(a[i]);
        if(table=='technical_reports'&&!left.containsKey(beneficiaryColumn))left[beneficiaryColumn]=null;
        if(left.length!=b[i].length ||
          left.entries.any((e)=>!b[i].containsKey(e.key)||!_sameValue(e.value,b[i][e.key]))) {''')
    return rep(s,'    if(old!=null) {\n      await _compare(old,result);','    await ensureBeneficiaryColumn(result);\n    if(old!=null) {\n      await _compare(old,result);')
edit('lib/database.dart',database)
def backup(s):
    s=rep(s,"import 'package:flutter/services.dart';","import 'package:flutter/services.dart';\nimport 'beneficiaries.dart';")
    s=rep(s,"        if(row is! Map||row.length!=fields.length||!fields.keys.every(row.containsKey))throw const FormatException('حقول النسخة غير مطابقة');",'''        if(row is! Map)throw const FormatException('حقول النسخة غير مطابقة');
        final legacy=table=='technical_reports'&&fields.containsKey(beneficiaryColumn)&&!row.containsKey(beneficiaryColumn);
        if(row.length!=fields.length-(legacy?1:0)||!fields.keys.every((k)=>row.containsKey(k)||(legacy&&k==beneficiaryColumn)))throw const FormatException('حقول النسخة غير مطابقة');''')
    return rep(s,'        out[table]!.add(result);',"        if(table=='technical_reports')decodeBeneficiaries(result[beneficiaryColumn]);\n        out[table]!.add(result);")
edit('lib/backup_repository.dart',backup)
def reports(s):
    s=rep(s,"import 'dart:typed_data';","import 'dart:typed_data';\nimport 'beneficiaries.dart';")
    s=rep(s,'{int? id,required bool approved}) async {','{int? id,required bool approved,List<int>? beneficiaryIds}) async {')
    return rep(s,'      final int reportId;','''      if(beneficiaryIds!=null){
        final previous=id==null?<int,String>{}:decodeBeneficiaries((await tx.query('technical_reports',columns:[beneficiaryColumn],where:'id=?',whereArgs:[id])).single[beneficiaryColumn]);
        row[beneficiaryColumn]=encodeBeneficiaries(await resolveBeneficiaries(tx,beneficiaryIds,previous));
      }
      final int reportId;''')
edit('lib/report_repository.dart',reports)
def page(s):
    s=rep(s,"import 'report_export.dart';","import 'report_export.dart';\nimport 'beneficiaries.dart';")
    s=rep(s,'images=[...?widget.initial?.images];}','images=[...?widget.initial?.images];selectedBeneficiaries=decodeBeneficiaries(widget.initial?.values[beneficiaryColumn]);}')
    s=rep(s,'  Future<void> add()async{',(tools/'beneficiary_picker.dart.inc').read_text(encoding='utf-8')+'\n  Future<void> add()async{')
    s=rep(s,'id:widget.initial?.id,approved:approved);','id:widget.initial?.id,approved:approved,beneficiaryIds:selectedBeneficiaries.keys.toList());')
    return rep(s,'for(final k in reportFields.keys)field(k),const Divider(),','''for(final k in reportFields.keys)field(k),const Divider(),
      Text('المزارعون المستفيدون (اختياري)',style:Theme.of(c).textTheme.titleMedium),
      OutlinedButton.icon(onPressed:busy?null:chooseBeneficiaries,icon:const Icon(Icons.people_outline),label:Text('اختيار المستفيدين — '+selectedBeneficiaries.length.toString())),
      for(final e in selectedBeneficiaries.entries)ListTile(dense:true,title:Text(e.value),subtitle:Text('رقم السجل: '+e.key.toString()),trailing:IconButton(tooltip:'إزالة المستفيد',onPressed:busy?null:()=>setState((){selectedBeneficiaries.remove(e.key);dirty=true;}),icon:const Icon(Icons.close))),
      const Divider(),''')
edit('lib/report_pages.dart',page)
def export(s):
    s=rep(s,"import 'report_repository.dart';","import 'report_repository.dart';\nimport 'beneficiaries.dart';")
    return rep(s,"  return template.replaceFirst('__REPORT_JSON__',safe);",r"""  final names=jsonEncode(decodeBeneficiaries(report.values[beneficiaryColumn]).values.toList()).replaceAll('<',r'\u003c').replaceAll('>',r'\u003e').replaceAll('&',r'\u0026').replaceAll('\u2028',r'\u2028').replaceAll('\u2029',r'\u2029');
  return template.replaceFirst('__BENEFICIARY_NAMES__',names).replaceFirst('__REPORT_JSON__',safe);""")
edit('lib/report_export.dart',export)
def template(s):
    return rep(s,'placePhotos();appendExtras();footers();','''placePhotos();appendExtras();
    const people=__BENEFICIARY_NAMES__;
    if(Array.isArray(people)&&people.length){
      let i=0;
      while(i<people.length){
        const f=page();
        f.append(el('div','cont-title','المزارعون المستفيدون من النشاط — العدد: '+people.length));
        const list=el('div','continuation');f.append(list);
        const room=contentRoom(f,list);
        const start=i;
        while(i<people.length){
          const p=el('div','beneficiary-name',String(i+1)+' — '+String(people[i]));
          p.style.cssText='padding:1.5mm;border-bottom:1px solid #bbb;overflow-wrap:anywhere;white-space:pre-wrap;';
          list.append(p);
          if(list.getBoundingClientRect().height>room){p.remove();break;}
          i++;
        }
        if(i===start)throw Error('Beneficiary row cannot fit');
      }
    }
    footers();''')
edit('assets/report_template.html',template)
def stats(s):
    s=rep(s,"import 'survey_export.dart';","import 'survey_export.dart';\nimport 'beneficiaries.dart';")
    return rep(s,'extraSheets:detail.monthlySheets(data.filter.period)','extraSheets:{...detail.monthlySheets(data.filter.period),...await monthlyBeneficiarySheets(widget.repo.db,data.filter)}')
edit('lib/statistics_pages.dart',stats)
edit('lib/statistics_export.dart',lambda s:rep(rep(s,'names.length>8','names.length>9'),"'استمارات الشهر','سجل الاستمارات'","'استمارات الشهر','سجل الاستمارات','مستفيدو الأنشطة الفنية'"))
edit('native/android/MainActivity.kt',lambda s:rep(s,'require(count in 1..8)','require(count in 1..9)'))
print('Beneficiary selection, monthly detail and backward-compatible backup extension applied.')
