  Future<void> exportBatch({int? onlyId})async{
    if(busy)return;
    setState(()=>busy=true);
    var stage='BATCH-START';
    try{
      final ids=<int>[];
      if(onlyId!=null){ids.add(onlyId);}
      else{
        stage='BATCH-LIST';
        final available=await widget.repo.list();
        if(!mounted)return;
        if(available.isEmpty){message(context,'لا توجد تقارير متاحة للتصدير');return;}
        final chosen=<int>{};
        var query='';
        var period='all';
        bool matchesPeriod(Map<String,Object?> row){
          if(period=='all')return true;
          final parsed=DateTime.tryParse(clean(row['activity_date']));
          if(parsed==null)return false;
          final date=DateTime(parsed.year,parsed.month,parsed.day);
          final now=DateTime.now();
          if(period=='week'){
            final start=DateTime(now.year,now.month,now.day).subtract(Duration(days:now.weekday-1));
            final end=start.add(const Duration(days:7));
            return !date.isBefore(start)&&date.isBefore(end);
          }
          if(period=='month'){
            final start=DateTime(now.year,now.month,1);
            final end=DateTime(now.year,now.month+1,1);
            return !date.isBefore(start)&&date.isBefore(end);
          }
          final start=DateTime(now.year,1,1);
          final end=DateTime(now.year+1,1,1);
          return !date.isBefore(start)&&date.isBefore(end);
        }
        final answer=await showDialog<List<int>>(context:context,builder:(d)=>StatefulBuilder(builder:(d,refresh){
          final visible=available.where((r)=>matchesPeriod(r)&&(query.isEmpty||clean(r['description']).contains(query)||r['id'].toString()==query||clean(r['activity_date']).contains(query)||clean(r['governorate']).contains(query)||clean(r['district']).contains(query)||clean(r['indicator']).contains(query))).toList();
          final maxH=(MediaQuery.of(d).size.height*0.62).clamp(260.0,500.0).toDouble();
          return AlertDialog(
            title:Text('اختيار التقارير ('+chosen.length.toString()+'/'+maxBatchReports.toString()+')'),
            content:SizedBox(width:520,height:maxH,child:Column(children:[
              TextField(decoration:const InputDecoration(labelText:'بحث بالرقم أو النشاط أو التاريخ أو الموقع',prefixIcon:Icon(Icons.search)),onChanged:(v)=>refresh(()=>query=v.trim())),
              const SizedBox(height:6),
              Wrap(spacing:6,runSpacing:4,alignment:WrapAlignment.center,children:[
                ChoiceChip(label:const Text('الكل'),selected:period=='all',onSelected:(_)=>refresh(()=>period='all')),
                ChoiceChip(label:const Text('هذا الأسبوع'),selected:period=='week',onSelected:(_)=>refresh(()=>period='week')),
                ChoiceChip(label:const Text('هذا الشهر'),selected:period=='month',onSelected:(_)=>refresh(()=>period='month')),
                ChoiceChip(label:const Text('هذه السنة'),selected:period=='year',onSelected:(_)=>refresh(()=>period='year')),
              ]),
              Padding(padding:const EdgeInsets.only(top:4,bottom:2),child:Text('المعروض \${visible.length} تقريرًا • المحدد \${chosen.length}',style:Theme.of(d).textTheme.bodySmall)),
              Row(mainAxisAlignment:MainAxisAlignment.spaceBetween,children:[
                TextButton(onPressed:visible.isEmpty?null:()=>refresh((){for(final r in visible){if(chosen.length>=maxBatchReports)break;chosen.add(r['id'] as int);}}),child:const Text('تحديد الظاهر')),
                TextButton(onPressed:chosen.isEmpty?null:()=>refresh(()=>chosen.clear()),child:const Text('مسح التحديد')),
              ]),
              Expanded(child:visible.isEmpty?const Center(child:Text('لا توجد تقارير ضمن الفترة المحددة')):ListView.builder(itemCount:visible.length,itemBuilder:(c,i){
                final r=visible[i],id=r['id'] as int;
                final title=clean(r['description']).isEmpty?'تقرير دون وصف':clean(r['description']);
                return CheckboxListTile(value:chosen.contains(id),title:Text(title,maxLines:2,overflow:TextOverflow.ellipsis),subtitle:Text(id.toString()+' • '+clean(r['activity_date'])+' • '+(r['status']=='approved'?'معتمد':'مسودة')),onChanged:(v)=>refresh((){if(v==true){if(chosen.length<maxBatchReports)chosen.add(id);}else{chosen.remove(id);}}));
              })),
              const Text('يمكن تحديد حتى 500 تقرير في الملف الواحد.',textAlign:TextAlign.center),
            ])),
            actions:[TextButton(onPressed:()=>Navigator.pop(d),child:const Text('إلغاء')),FilledButton(onPressed:chosen.isEmpty?null:()=>Navigator.pop(d,available.map((r)=>r['id'] as int).where(chosen.contains).toList()),child:const Text('متابعة'))],
          );
        }));
        if(answer==null)return;
        ids.addAll(answer);
      }
      if(!mounted)return;
      final format=onlyId!=null?'docx':await showDialog<String>(context:context,builder:(d)=>AlertDialog(title:const Text('صيغة التقرير الموحد'),content:const Text('يبدأ كل تقرير في صفحة مستقلة. تُعرض متابعة النصوص أولًا، وتنتقل الصور إلى صفحات لاحقة عند ازدحام النص.'),actions:[TextButton(onPressed:()=>Navigator.pop(d),child:const Text('إلغاء')),OutlinedButton(onPressed:()=>Navigator.pop(d,'pdf'),child:const Text('PDF')),FilledButton(onPressed:()=>Navigator.pop(d,'docx'),child:const Text('Word (DOCX)'))]));
      if(format==null)return;
      final data=<ReportData>[];
      for(final id in ids){stage='BATCH-LOAD-$id';data.add(await widget.repo.load(id));}
      if(format=='pdf'){stage='BATCH-PDF';await previewReports(data);}
      else{stage='BATCH-DOCX';final saved=await saveReportsDocx(data);if(mounted)message(context,saved?'تم حفظ ملف Word':'تم إلغاء الحفظ');}
    }catch(e,stack){
      debugPrint('RPT-EXPORT-ERROR[$stage]: $e\n$stack');
      if(mounted)message(context,'تعذر التصدير ($stage): \${reportLoadCode(e)}');
    }finally{if(mounted)setState(()=>busy=false);}
  }

