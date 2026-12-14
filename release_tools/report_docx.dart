import 'dart:convert';
import 'dart:typed_data';
import 'dart:ui' as ui;
import 'report_repository.dart';
import 'beneficiaries.dart';
import 'statistics_export.dart' show xmlText;

const _decl='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const _w='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const _r='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const _pkg='http://schemas.openxmlformats.org/package/2006/relationships';
String _p(Object? value,{bool bold=false,int size=22,String align='right'}){
  final parts=(value?.toString()??'').split('\n');
  return '<w:p><w:pPr><w:bidi/><w:spacing w:after="40" w:before="40"/><w:jc w:val="'+align+'"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:lang w:val="ar-SA" w:bidi="ar-SA"/><w:sz w:val="'+size.toString()+'"/><w:szCs w:val="'+size.toString()+'"/>'+(bold?'<w:b/><w:bCs/>':'')+'</w:rPr>'+parts.map((t)=>'<w:t xml:space="preserve">'+xmlText(t)+'</w:t>').join('<w:br/>')+'</w:r></w:p>';
}
String _cell(String body,int width,{bool green=false,int span=1,String merge=''})=>'<w:tc><w:tcPr><w:tcW w:w="'+width.toString()+'" w:type="dxa"/>'+(span>1?'<w:gridSpan w:val="'+span.toString()+'"/>':'')+(merge.isNotEmpty?'<w:vMerge'+(merge=='restart'?' w:val="restart"':'')+'/>':'')+(green?'<w:shd w:fill="96CE57"/>':'')+'<w:vAlign w:val="center"/></w:tcPr>'+body+'</w:tc>';
String _row(List<String> cells)=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+cells.join()+'</w:tr>';
String _table(List<int> widths,List<String> rows,{bool borders=true})=>'<w:tbl><w:tblPr><w:bidiVisual/><w:tblW w:w="'+widths.reduce((a,b)=>a+b).toString()+'" w:type="dxa"/><w:jc w:val="center"/>'+(borders?'<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map((s)=>'<w:'+s+' w:val="single" w:sz="4" w:color="222222"/>').join()+'</w:tblBorders>':'')+'<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+widths.map((w)=>'<w:gridCol w:w="'+w.toString()+'"/>').join()+'</w:tblGrid>'+rows.join()+'</w:tbl>';

Future<Map<String,Uint8List>> reportDocxParts(List<ReportData> reports)async{
  if(reports.isEmpty||reports.length>500)throw const FormatException('الحد الأقصى 500 تقرير في ملف Word الواحد');
  final files=<String,Uint8List>{};
  void add(String path,String content)=>files[path]=Uint8List.fromList(utf8.encode(content));
  final relationships=<String>[];
  final mediaCache=<String,({String rel,String name,int w,int h})>{};
  var mediaId=0, drawingId=0, uniqueMediaBytes=0;
  Future<String> picture(Uint8List bytes,String alt,int maxW,int maxH,{List<String>? partRelationships,Map<String,String>? partRelIds})async{
    validateImage(bytes);
    final key=bytes.length.toString()+':'+base64Encode(bytes);
    var entry=mediaCache[key];
    if(entry==null){
      uniqueMediaBytes+=bytes.length;
      if(uniqueMediaBytes>15000000)throw const FormatException('الصور تتجاوز حد التصدير؛ اختر تقارير أقل');
      final codec=await ui.instantiateImageCodec(bytes);
      int w,h;
      try{final f=await codec.getNextFrame();try{w=f.image.width;h=f.image.height;}finally{f.image.dispose();}}finally{codec.dispose();}
      if(w<=0||h<=0)throw const FormatException('أبعاد الصورة غير صالحة');
      final id=++mediaId;
      final name='image'+id.toString()+(imageMime(bytes)=='image/png'?'.png':'.jpg');
      final rel='rId'+id.toString();
      files['word/media/'+name]=bytes;
      relationships.add('<Relationship Id="'+rel+'" Type="'+_r+'/image" Target="media/'+name+'"/>');
      entry=(rel:rel,name:name,w:w,h:h);
      mediaCache[key]=entry;
    }
    var relationship=entry.rel;
    if(partRelationships!=null&&partRelIds!=null){
      relationship=partRelIds[entry.name]??'rId'+(partRelIds.length+1).toString();
      if(!partRelIds.containsKey(entry.name)){
        partRelIds[entry.name]=relationship;
        partRelationships.add('<Relationship Id="'+relationship+'" Type="'+_r+'/image" Target="media/'+entry.name+'"/>');
      }
    }
    final ratio=entry.w/entry.h;
    final width=(maxH*ratio<maxW?maxH*ratio:maxW.toDouble()).round().clamp(1,maxW).toInt();
    final height=(width/ratio).round().clamp(1,maxH).toInt();
    final cx=(width*635).toString(),cy=(height*635).toString(),n=(++drawingId).toString();
    return '<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+n+'" name="Image '+n+'" descr="'+xmlText(alt)+'"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="'+n+'" name="'+entry.name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+relationship+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  }
  final body=StringBuffer();
  final headerOverrides=<String>[];
  final border=['top','left','bottom','right'].map((s)=>'<w:'+s+' w:val="double" w:sz="6" w:space="16" w:color="222222"/>').join();
  String sectionProperties(int index,{bool nextPage=false})=>'<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader'+index.toString()+'"/>'+(nextPage?'<w:type w:val="nextPage"/>':'')+'<w:bidi/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1900" w:right="950" w:bottom="950" w:left="950" w:header="250" w:footer="400"/><w:pgBorders w:offsetFrom="page">'+border+'</w:pgBorders></w:sectPr>';
  var finalSection='';
  const widths=[2300,1200,1200,1900,3400];
  String headers(List<String> labels,List<int> ws)=>_row([for(var j=0;j<labels.length;j++)_cell(_p(labels[j],bold:true,align:'center',size:20),ws[j],green:true)]);
  for(var i=0;i<reports.length;i++){
    final r=reports[i],v=r.values;
    final headerRels=<String>[];
    final headerRelIds=<String,String>{};
    final head=<String>[];
    for(final k in ['right','center','left']){
      final b=v[k+'_logo'] as Uint8List?;
      head.add(_cell((b==null||b.isEmpty?'':await picture(b,'شعار '+k,3000,1200,partRelationships:headerRels,partRelIds:headerRelIds))+_p(k=='center'?'بسم الله الرحمن الرحيم':v[k+'_header'],bold:true,align:'center'),3333));
    }
    final headerName='header'+(i+1).toString()+'.xml';
    add('word/'+headerName,_decl+'<w:hdr xmlns:w="'+_w+'" xmlns:r="'+_r+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'+_table([3333,3333,3333],[_row(head)],borders:false)+_p('التقرير الفني — '+(i+1).toString()+(r.id==null?'':' • رقم السجل: '+r.id.toString()),bold:true,size:26,align:'center')+'</w:hdr>');
    if(headerRels.isNotEmpty)add('word/_rels/'+headerName+'.rels',_decl+'<Relationships xmlns="'+_pkg+'">'+headerRels.join()+'</Relationships>');
    relationships.add('<Relationship Id="rIdHeader'+(i+1).toString()+'" Type="'+_r+'/header" Target="'+headerName+'"/>');
    headerOverrides.add('<Override PartName="/word/'+headerName+'" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>');
    if(!r.approved)body.write(_p('مسودة — غير معتمدة',bold:true,align:'center'));
    final dates=[v['display_hijri_date'],v['activity_date']].where((x)=>x!=null&&x.toString().isNotEmpty).join('\n');
    final place=[v['isolation'],v['village']].where((x)=>x!=null&&x.toString().isNotEmpty).join(' / ');
    body.write(_table(widths,[
      _row([_cell(_p('النشاط:',bold:true,align:'center'),10000,green:true,span:5)]),
      headers(['التاريخ','المحافظة','المديرية','العزلة / قرية','وصف النشاط'],widths),
      _row([for(final e in [dates,v['governorate'],v['district'],place].asMap().entries)_cell(_p(e.value),widths[e.key]),_cell(_p(v['description']),3400,merge:'restart')]),
      _row([for(final e in ['المؤشر','وحدة القياس','المنجز','منفذ النشاط'].asMap().entries)_cell(_p(e.value,bold:true,align:'center',size:20),widths[e.key],green:true),_cell(_p(''),3400,merge:'continue')]),
      _row([for(final e in ['indicator','unit','achieved','executor'].asMap().entries)_cell(_p(v[e.value]),widths[e.key]),_cell(_p(''),3400,merge:'continue')]),
      headers(['دور مدير المديرية','دور المنسق','دور الجمعية','المشاكل والمعوقات','المخرج والنتائج من النشاط المنفذ'],widths),
      _row([for(final e in ['director_role','coordinator_role','association_role','challenges','outcomes'].asMap().entries)_cell(_p(v[e.value]),widths[e.key])]),
    ]));
    body.write(_p('المؤيدات المستندية (صور – مخرجات ومرفقات)',bold:true,align:'center'));
    if(r.images.isEmpty)body.write(_p('لا توجد صور مرفقة',align:'center'));
    for(var j=0;j<r.images.length;j+=2){
      final pair=r.images.skip(j).take(2).toList();
      final maxW=pair.length==1&&r.images.length==1?9700:4700;
      final cells=<String>[];
      for(final img in pair){cells.add(_cell(await picture(img.bytes,'صورة ميدانية',maxW,4200)+_p(img.caption,align:'center',size:18),maxW+200));}
      body.write(_table(List.filled(pair.length,maxW+200),[_row(cells)]));
      body.write(_p(''));
    }
    final names=decodeBeneficiaries(v[beneficiaryColumn]);
    if(names.isNotEmpty){
      body.write(_p('المزارعون المستفيدون من النشاط — العدد: '+names.length.toString(),bold:true,align:'center'));
      var n=0;for(final name in names.values){body.write(_p((++n).toString()+' — '+name));}
    }
    final section=sectionProperties(i+1,nextPage:i<reports.length-1);
    if(i<reports.length-1){
      body.write('<w:p><w:pPr>'+section+'</w:pPr></w:p>');
    }else{
      finalSection=section;
    }
  }
  add('word/document.xml',_decl+'<w:document xmlns:w="'+_w+'" xmlns:r="'+_r+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>'+body.toString()+finalSection+'</w:body></w:document>');
  add('[Content_Types].xml',_decl+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'+headerOverrides.join()+'</Types>');
  add('word/styles.xml',_decl+'<w:styles xmlns:w="'+_w+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:rtl/><w:lang w:val="ar-SA" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr><w:rPr><w:rtl/><w:lang w:val="ar-SA" w:bidi="ar-SA"/></w:rPr></w:style></w:styles>');
  add('_rels/.rels',_decl+'<Relationships xmlns="'+_pkg+'"><Relationship Id="rId1" Type="'+_r+'/officeDocument" Target="word/document.xml"/></Relationships>');
  add('word/_rels/document.xml.rels',_decl+'<Relationships xmlns="'+_pkg+'"><Relationship Id="rIdStyles" Type="'+_r+'/styles" Target="styles.xml"/>'+relationships.join()+'</Relationships>');
  return files;
}
