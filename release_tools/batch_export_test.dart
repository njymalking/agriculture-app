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
      ReportData({'id':47,'description':'نشاط أول','status':'approved','activity_date':'2026-12-01','right_header':'ترويسة أولى','left_header':'مكتب أول','right_logo':png,'left_logo':png,beneficiaryColumn:encodeBeneficiaries({1:'مزارع اختبار'})},[ReportAttachment('qa.png',png,caption:'صورة أولى')]),
      ReportData({'id':12,'description':'نشاط ثان','status':'approved','activity_date':'2026-12-02','right_header':'ترويسة ثانية','left_header':'مكتب ثان','right_logo':png,'left_logo':png},[]),
    ];
    final longDocxData=[
      ReportData({...data[0].values,beneficiaryColumn:encodeBeneficiaries({for(var n=1;n<=120;n++) n:'مزارع اختبار $n'})},data[0].images),
      data[1],
    ];
    final parts=await reportDocxParts(longDocxData);
    final doc=utf8.decode(parts['word/document.xml']!);
    expect(doc,contains('نشاط أول'));expect(doc,contains('نشاط ثان'));
    expect(doc,contains('مزارع اختبار'));expect(doc,contains('w:type w:val="nextPage"'));
    expect(doc,contains('w:headerReference'));
    expect(parts.keys,contains('word/header1.xml'));expect(parts.keys,contains('word/header2.xml'));
    expect(parts.keys,contains('word/_rels/header1.xml.rels'));expect(parts.keys,contains('word/_rels/header2.xml.rels'));
    expect(utf8.decode(parts['word/header1.xml']!),contains('التقرير الفني — 1'));
    expect(utf8.decode(parts['word/header2.xml']!),contains('التقرير الفني — 2'));
    expect(parts.keys,contains('word/media/image1.png'));
    final html=await batchReportHtml(data);
    expect(html,contains('نشاط أول'));expect(html,contains('نشاط ثان'));
    expect(html,isNot(contains('__REPORT_JSON__')));
    final out=Directory('build_evidence/document_qa')..createSync(recursive:true);
    File(out.path+'/docx_parts.json').writeAsStringSync(jsonEncode(parts.map((k,v)=>MapEntry(k,base64Encode(v)))));
    File(out.path+'/batch_report.html').writeAsStringSync(html);
  });
}
