import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:path/path.dart' as p;
import 'report_repository.dart';
import 'beneficiaries.dart';
import 'report_docx.dart';
const int maxBatchReports = 500;

bool reportDateMatchesPeriod(Object? raw, String period, DateTime now) {
  if (period == 'all') return true;
  final parsed = DateTime.tryParse(raw?.toString() ?? '');
  if (parsed == null) return false;
  final date = DateTime(parsed.year, parsed.month, parsed.day);
  final today = DateTime(now.year, now.month, now.day);
  if (period == 'week') {
    final start = today.subtract(Duration(days: now.weekday - 1));
    final end = start.add(const Duration(days: 7));
    return !date.isBefore(start) && date.isBefore(end);
  }
  if (period == 'month') {
    final start = DateTime(now.year, now.month, 1);
    final end = DateTime(now.year, now.month + 1, 1);
    return !date.isBefore(start) && date.isBefore(end);
  }
  if (period == 'year') {
    final start = DateTime(now.year, 1, 1);
    final end = DateTime(now.year + 1, 1, 1);
    return !date.isBefore(start) && date.isBefore(end);
  }
  return false;
}
String imageUri(Uint8List bytes){validateImage(bytes);return 'data:'+imageMime(bytes)!+';base64,'+base64Encode(bytes);}
String safeJson(Object? data)=>jsonEncode(data).replaceAll('<',r'\u003c').replaceAll('>',r'\u003e').replaceAll('&',r'\u0026').replaceAll('\u2028',r'\u2028').replaceAll('\u2029',r'\u2029');
Future<String> reportHtml(ReportData report)=>batchReportHtml([report]);
Future<String> batchReportHtml(List<ReportData> reports) async {
  if(reports.isEmpty||reports.length>maxBatchReports)throw FormatException('الحد الأقصى $maxBatchReports تقريرًا في الملف الواحد');
  final template=await rootBundle.loadString('assets/report_template.html');
  final list=<Map<String,Object?>>[];
  for(final report in reports){
    final values=<String,Object?>{for(final k in [...reportFields.keys,...headerKeys,'status','id'])k:report.values[k]};
    for(final k in logoKeys){final b=report.values[k] as Uint8List?;if(b!=null&&b.isNotEmpty)values[k]=imageUri(b);}
    // Display order is independent from database IDs: every exported file starts at 1.
    values['record_id']=values['id'];
    values['id']=list.length+1;
    list.add({'values':values,'images':[for(final a in report.images){'src':imageUri(a.bytes),'caption':a.caption}],'beneficiary_names':decodeBeneficiaries(report.values[beneficiaryColumn]).values.toList()});
  }
  final html=template.replaceFirst('__BENEFICIARY_NAMES__','[]').replaceFirst('__REPORT_JSON__',safeJson({'reports':list}));
  if(utf8.encode(html).length>24000000)throw const FormatException('حجم الصور كبير؛ اختر تقارير أقل');
  return html;
}
Future<void> previewReport(ReportData report)=>previewReports([report]);
Future<void> previewReports(List<ReportData> reports) async {
  if(!Platform.isAndroid)throw UnsupportedError('Android only');
  final temp=await getTemporaryDirectory();
  await for(final item in temp.list()){if(item is File && RegExp(r'^report_[0-9]+_[0-9]+\.html$').hasMatch(p.basename(item.path))){try{if(DateTime.now().difference((await item.stat()).modified).inDays>=1)await item.delete();}catch(_){}}}
  final file=File(p.join(temp.path,'report_'+(reports.length==1?(reports.first.id??0):0).toString()+'_'+DateTime.now().microsecondsSinceEpoch.toString()+'.html'));
  await file.writeAsString(await batchReportHtml(reports),flush:true);
  try{await const MethodChannel('agriculture_field/report_print').invokeMethod<void>('preview',{'path':file.path,'title':reports.length==1?'التقرير الفني 1':'مجموعة تقارير فنية'});}
  catch(_){if(await file.exists())await file.delete();rethrow;}
}
Future<bool> saveReportsDocx(List<ReportData> reports)async{
  final parts=await reportDocxParts(reports);
  return await const MethodChannel('agriculture_field/docx').invokeMethod<bool>('saveDocx',{'name':'agriculture_reports_'+DateTime.now().millisecondsSinceEpoch.toString()+'.docx','parts':parts})??false;
}
