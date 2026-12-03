import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter_test/flutter_test.dart';
import 'package:agriculture_field/report_repository.dart';
import 'package:agriculture_field/report_export.dart';
import 'package:agriculture_field/report_docx.dart';
import 'package:agriculture_field/beneficiaries.dart';
void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  test('two independent reports in one editable DOCX and PDF payload',()async{
    final png=Uint8List.fromList(base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF1sAAAAASUVORK5CYII='));
    final data=[
      ReportData({'id':1,'description':'نشاط أول','status':'approved','activity_date':'2026-12-01',beneficiaryColumn:encodeBeneficiaries({1:'مزارع اختبار'})},[ReportAttachment('qa.png',png,caption:'صورة أولى')]),
      ReportData({'id':2,'description':'نشاط ثان','status':'approved','activity_date':'2026-12-02'},[]),
    ];
    final parts=await reportDocxParts(data);
    final doc=utf8.decode(parts['word/document.xml']!);
    expect(doc,contains('نشاط أول'));expect(doc,contains('نشاط ثان'));
    expect(doc,contains('مزارع اختبار'));expect(doc,contains('w:type="page"'));
    expect(parts.keys,contains('word/media/image1.png'));
    final html=await batchReportHtml(data);
    expect(html,contains('نشاط أول'));expect(html,contains('نشاط ثان'));
    expect(html,isNot(contains('__REPORT_JSON__')));
    final out=Directory('build_evidence/document_qa')..createSync(recursive:true);
    File(out.path+'/docx_parts.json').writeAsStringSync(jsonEncode(parts.map((k,v)=>MapEntry(k,base64Encode(v)))));
    File(out.path+'/batch_report.html').writeAsStringSync(html);
  });
}
