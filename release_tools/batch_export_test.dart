import 'dart:convert';
import 'dart:io';
import 'dart:ui' as ui;
import 'package:flutter_test/flutter_test.dart';
import 'package:agriculture_field/report_repository.dart';
import 'package:agriculture_field/report_export.dart';
import 'package:agriculture_field/report_docx.dart';
import 'package:agriculture_field/beneficiaries.dart';
void main(){
  TestWidgetsFlutterBinding.ensureInitialized();
  test('weekly, monthly and yearly report filters use calendar periods', () {
    final now=DateTime(2026,12,10); // Thursday
    expect(reportDateMatchesPeriod('2026-12-07','week',now),isTrue);
    expect(reportDateMatchesPeriod('2026-12-13','week',now),isTrue);
    expect(reportDateMatchesPeriod('2026-12-06','week',now),isFalse);
    expect(reportDateMatchesPeriod('2026-12-01','month',now),isTrue);
    expect(reportDateMatchesPeriod('2027-01-01','month',now),isFalse);
    expect(reportDateMatchesPeriod('2026-01-01','year',now),isTrue);
    expect(reportDateMatchesPeriod('2027-01-01','year',now),isFalse);
    expect(reportDateMatchesPeriod('invalid','year',now),isFalse);
  });
  test('two independent reports in one editable DOCX and PDF payload',()async{
    final recorder=ui.PictureRecorder();
    final canvas=ui.Canvas(recorder);
    canvas.drawRect(const ui.Rect.fromLTWH(0,0,160,90),ui.Paint()..color=const ui.Color(0xff70a060));
    final picture=recorder.endRecording();
    final image=await picture.toImage(160,90);
    final bytes=(await image.toByteData(format:ui.ImageByteFormat.png))!;
    final png=bytes.buffer.asUint8List(bytes.offsetInBytes,bytes.lengthInBytes);
    image.dispose();picture.dispose();
    final data=[
      ReportData({'id':71,'description':'نشاط أول','status':'approved','activity_date':'2026-12-01',beneficiaryColumn:encodeBeneficiaries({1:'مزارع اختبار'})},[ReportAttachment('qa.png',png,caption:'صورة أولى')]),
      ReportData({'id':99,'description':'نشاط ثان','status':'approved','activity_date':'2026-12-02'},[]),
    ];
    final parts=await reportDocxParts(data);
    final doc=utf8.decode(parts['word/document.xml']!);
    expect(doc,contains('نشاط أول'));expect(doc,contains('نشاط ثان'));
    expect(doc,contains('مزارع اختبار'));expect(doc,contains('التقرير الفني 1'));\n    expect(doc,contains('التقرير الفني 2'));\n    expect(doc,isNot(contains('w:type="page"')));\n    expect(doc,contains('w:after="20"'));
    expect(parts.keys,contains('word/media/image1.png'));
    expect(parts.keys,contains('word/styles.xml'));
    expect(doc,contains('<w:bidi/>'));
    expect(doc,contains('<w:lang w:val="ar-SA" w:bidi="ar-SA"/>'));
    final html=await batchReportHtml(data);
    expect(html,contains('نشاط أول'));expect(html,contains('نشاط ثان'));
    expect(html,isNot(contains('__REPORT_JSON__')));
    expect(html,contains('dir="rtl"'));\n    expect(html,contains('record_id'));\n    expect(html,contains('"id":1'));\n    expect(html,contains('"id":2'));
    final many=List<ReportData>.generate(12,(i)=>ReportData({
      'id':1000+i,'description':'تقرير تجريبي رقم ${i+1}','status':'approved',
      'activity_date':'2026-12-${(i+1).toString().padLeft(2,'0')}',
    },const []));
    final manyHtml=await batchReportHtml(many);
    expect(manyHtml,contains('تقرير تجريبي رقم 12'));
    final manyDocx=await reportDocxParts(many);
    final manyDocument=utf8.decode(manyDocx['word/document.xml']!);
    for(var i=1;i<=12;i++){expect(manyDocument,contains('تقرير تجريبي رقم $i'));expect(manyDocument,contains('التقرير الفني $i'));}\n    expect(manyDocument,isNot(contains('w:type="page"')));
    final out=Directory('build_evidence/document_qa')..createSync(recursive:true);
    File(out.path+'/docx_parts.json').writeAsStringSync(jsonEncode(parts.map((k,v)=>MapEntry(k,base64Encode(v)))));
    File(out.path+'/batch_report.html').writeAsStringSync(html);
  });
}
