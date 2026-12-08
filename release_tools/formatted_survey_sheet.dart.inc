
String formattedSurveySheetXml(List<List<Object?>> rows,{required bool matrix}){
  if(rows.isEmpty||rows.length>1048576||rows.first.isEmpty||rows.first.length>16384||rows.any((r)=>r.length!=rows.first.length))throw ArgumentError('Invalid survey workbook dimensions');
  final cols=rows.first.length;
  final freeze=(matrix?2:4).clamp(1,cols).toInt();
  final widths=List<int>.generate(cols,(j){
    if(matrix)return j==0?12:j==1?54:30;
    if(j==0)return 13;
    if(j==3)return 30;
    final h=rows.first[j].toString();
    return h.length>36?36:h.length>22?28:20;
  });
  final b=StringBuffer(_decl+'<worksheet xmlns="'+_ns+'"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane xSplit="'+freeze.toString()+'" ySplit="1" topLeftCell="'+colName(freeze)+'2" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="24"/><cols>');
  for(var j=0;j<cols;j++){
    final c=(j+1).toString();
    b.write('<col min="'+c+'" max="'+c+'" width="'+widths[j].toString()+'" customWidth="1"/>');
  }
  b.write('</cols><sheetData>');
  for(var i=0;i<rows.length;i++){
    var lines=1;
    for(var j=0;j<cols;j++){
      final str=rows[i][j]?.toString()??'';
      var n=0;
      final available=(widths[j]*0.85).floor();
      for(final line in str.split('\n')) {
        n+=line.isEmpty?1:(line.runes.length/available).ceil();
      }
      if(n>lines)lines=n;
    }
    final height=(lines*17+8).clamp(i==0?42:24,409);
    b.write('<row r="'+(i+1).toString()+'" ht="'+height.toString()+'" customHeight="1">');
    for(var j=0;j<cols;j++){
      final v=rows[i][j];
      final ref=colName(j)+(i+1).toString();
      final style=i==0?1:matrix&&j<2?4:i.isEven?3:2;
      final prefix='<c r="'+ref+'" s="'+style.toString()+'"';
      if(v==null){b.write(prefix+'/>');}
      else if(v is num&&v.isFinite){b.write(prefix+'><v>'+v.toString()+'</v></c>');}
      else{
        final str=v.toString();
        if(str.length>32767)throw ArgumentError('Cell text too long');
        b.write(prefix+' t="inlineStr"><is><t xml:space="preserve">'+xmlText(str)+'</t></is></c>');
      }
    }
    b.write('</row>');
  }
  b.write('</sheetData>');
  if(!matrix)b.write('<autoFilter ref="A1:'+colName(cols-1)+rows.length.toString()+'"/>');
  b.write('<pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="'+(matrix&&cols<=3?'portrait':'landscape')+'"/></worksheet>');
  return b.toString();
}
