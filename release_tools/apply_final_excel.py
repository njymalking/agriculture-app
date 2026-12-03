"""Finalize monthly report layout and dashboard credit."""
from pathlib import Path
import re
root=Path(__file__).resolve().parent.parent/'source'
def rep(s,a,b):
    if s.count(a)!=1: raise RuntimeError('Unexpected anchor: '+a[:100])
    return s.replace(a,b,1)
p=root/'lib/main.dart'
s=p.read_text(encoding='utf-8')
s,n=re.subn(r"'نسخة ما قبل الاعتماد — v1\.0\.0\. '\s*'تعمل دون إنترنت\. '\s*'استخدم بيانات وهمية فقط؛ '\s*'تشفير قاعدة البيانات المحلية قيد اختبارات الاعتماد\.'", "'برمجة وتطوير المهندس نجم الدين الشعبي',\n                              textAlign: TextAlign.center",s)
assert n==1,'Dashboard footer anchor'
p.write_text(s,encoding='utf-8')
p=root/'lib/statistics_export.dart'
s=p.read_text(encoding='utf-8')
s=rep(s,'return workbookParts({for(var i=0;i<names.length;i++)names[i]:rows[i],...extraSheets});','return workbookParts({...extraSheets,for(var i=0;i<names.length;i++)names[i]:rows[i]});')
start=s.index('  for(var i=0;i<rows.length;i++){parts[')
end=s.index('\n  return parts;',start)
s=s[:start]+'''  for(var i=0;i<rows.length;i++){
    final matrix=names[i]=='التقرير الشهري التفصيلي'||names[i]=='بيانات المزارع';
    final detail=matrix||['بيانات مزارعي الشهر','استمارات الشهر','سجل الاستمارات'].contains(names[i]);
    parts['xl/worksheets/sheet'+(i+1).toString()+'.xml']=detail?formattedSurveySheetXml(rows[i],matrix:matrix):sheetXml(rows[i]);
  }'''+s[end:]
s=rep(s,'<fills count="3">','<fills count="5">')
s=rep(s,'</fills>','<fill><patternFill patternType="solid"><fgColor rgb="FFF0F6EF"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCEBDD"/><bgColor indexed="64"/></patternFill></fill></fills>')
s=rep(s,'<borders count="1">','<borders count="2">')
s=rep(s,'</borders>','<border><left style="thin"><color rgb="FFD0DBD2"/></left><right style="thin"><color rgb="FFD0DBD2"/></right><top style="thin"><color rgb="FFD0DBD2"/></top><bottom style="thin"><color rgb="FFD0DBD2"/></bottom><diagonal/></border></borders>')
s=rep(s,'<cellXfs count="2">','<cellXfs count="5">')
s=rep(s,'</cellXfs>','<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs>')
s+='\n'+(Path(__file__).with_name('formatted_survey_sheet.dart.inc')).read_text(encoding='utf-8')
p.write_text(s,encoding='utf-8')
p=root/'lib/statistics_pages.dart'
s=p.read_text(encoding='utf-8')
s=rep(s,'ملف Excel يشمل بيانات جميع المزارعين ذوي استمارة خلال الشهر، دون تقييد بمرشحات الإحصائيات، ويبيّن حالة المسودة أو الاعتماد. الملف غير مشفر.','الورقة الأولى من تقرير Excel: البنود الأصلية في الصفوف وعمود مستقل لكل مزارع خلال الشهر. توجد أيضًا ورقة للفرز والتصفية. مرشحات الإحصائيات لا تقيد بيانات المزارعين. الملف غير مشفر.')
p.write_text(s,encoding='utf-8')
print('Final Excel layout and requested dashboard credit applied.')
