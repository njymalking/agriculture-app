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
        final answer=await showDialog<List<int>>(context:context,builder:(d)=>StatefulBuilder(builder:(d,refresh){
          final visible=available.where((r)=>query.isEmpty||clean(r['description']).contains(query)||r['id'].toString()==query||clean(r['activity_date']).contains(query)||clean(r['governorate']).contains(query)||clean(r['district']).contains(query)||clean(r['indicator']).contains(query)).toList();
          final maxH=(MediaQuery.of(d).size.height*0.55).clamp(220.0,420.0).toDouble();
          return AlertDialog(title:Text('اختيار التقارير ('+chosen.length.toString()+'/10)'),content:SizedBox(width:480,height:maxH,child:Column(children:[
            TextField(decoration:const InputDecoration(labelText:'بحث بالرقم أو النشاط أو التاريخ أو الموقع',prefixIcon:Icon(Icons.search)),onChanged:(v)=>refresh(()=>query=v.trim())),
            const SizedBox(height:6),
            Row(mainAxisAlignment:MainAxisAlignment.spaceBetween,children:[
              TextButton(onPressed:visible.isEmpty?null:()=>refresh((){for(final r in visible){if(chosen.length>=10)break;chosen.add(r['id'] as int);}}),child:const Text('تحديد الظاهر (حتى 10)')),
              TextButton(onPressed:chosen.isEmpty?null:()=>refresh(()=>chosen.clear()),child:const Text('مسح التحديد')),
            ]),
            Expanded(child:visible.isEmpty?const Center(child:Text('لا توجد تقارير مطابقة')):ListView.builder(itemCount:visible.length,itemBuilder:(c,i){
              final r=visible[i],id=r['id'] as int;
              final title=clean(r['description']).isEmpty?'تقرير دون وصف':clean(r['description']);
              return CheckboxListTile(value:chosen.contains(id),title:Text(title,maxLines:2,overflow:TextOverflow.ellipsis),subtitle:Text(id.toString()+' • '+clean(r['activity_date'])+' • '+(r['status']=='approved'?'معتمد':'مسودة')),onChanged:(v)=>refresh((){if(v==true){if(chosen.length<10)chosen.add(id);}else{chosen.remove(id);}}));
            })),
          ])),actions:[TextButton(onPressed:()=>Navigator.pop(d),child:const Text('إلغاء')),FilledButton(onPressed:chosen.isEmpty?null:()=>Navigator.pop(d,available.map((r)=>r['id'] as int).where(chosen.contains).toList()),child:const Text('متابعة'))]);
        }));
        if(answer==null)return;
        ids.addAll(answer);
      }
      if(!mounted)return;
      final format=onlyId!=null?'docx':await showDialog<String>(context:context,builder:(d)=>AlertDialog(title:const Text('صيغة التقرير الموحد'),content:const Text('يبدأ كل تقرير في صفحة مستقلة، وقد يمتد إلى صفحات متابعة.'),actions:[TextButton(onPressed:()=>Navigator.pop(d),child:const Text('إلغاء')),OutlinedButton(onPressed:()=>Navigator.pop(d,'pdf'),child:const Text('PDF')),FilledButton(onPressed:()=>Navigator.pop(d,'docx'),child:const Text('Word (DOCX)'))]));
      if(format==null)return;
      final data=<ReportData>[];
      for(final id in ids){stage='BATCH-LOAD-$id';data.add(await widget.repo.load(id));}
      if(format=='pdf'){stage='BATCH-PDF';await previewReports(data);}
      else{stage='BATCH-DOCX';final saved=await saveReportsDocx(data);if(mounted)message(context,saved?'تم حفظ ملف Word':'تم إلغاء الحفظ');}
    }catch(e,stack){
      debugPrint('RPT-EXPORT-ERROR[$stage]: $e\\n$stack');
      if(mounted){
        final detail=e is PlatformException && e.code=='DOCX_WRITE_VERIFY_FAILED'
          ? 'تعذر التحقق من ملف Word بعد حفظه؛ لم يُعلن التطبيق نجاح التصدير. اختر مجلدًا محليًا مثل التنزيلات وأعد المحاولة.'
          : e is PlatformException && e.code=='WRITE_FAILED'
            ? 'تعذرت كتابة الملف إلى مزود التخزين المحدد.'
            : e is PlatformException && e.code=='DOCX_FAILED'
              ? 'تعذر بدء إنشاء ملف Word.'
              : reportLoadCode(e);
        message(context,'تعذر التصدير ($stage): $detail');
      }
    }finally{if(mounted)setState(()=>busy=false);}
  }
