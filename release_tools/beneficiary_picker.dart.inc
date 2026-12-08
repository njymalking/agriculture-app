  Map<int,String> selectedBeneficiaries={};
  Future<void> chooseBeneficiaries()async{
    if(busy)return;
    setState(()=>busy=true);
    try{
      final rows=await widget.repo.db.rawQuery('SELECT f.id,f.full_name,l.governorate,l.district FROM farmers f LEFT JOIN locations l ON l.id=f.location_id ORDER BY f.full_name,f.id');
      if(!mounted)return;
      final chosen=Map<int,String>.of(selectedBeneficiaries);
      var query='';
      final result=await showDialog<Map<int,String>>(context:context,builder:(dialog)=>StatefulBuilder(builder:(dialog,refresh){
        final visible=rows.where((r)=>query.isEmpty||clean(r['full_name']).contains(query)||r['id'].toString()==query||clean(r['governorate']).contains(query)||clean(r['district']).contains(query)).toList();
        final maxH=(MediaQuery.of(dialog).size.height*0.55).clamp(220.0,420.0).toDouble();
        return AlertDialog(
          title:Text('اختيار المستفيدين ('+chosen.length.toString()+')'),
          content:SizedBox(width:480,height:maxH,child:Column(children:[
            TextField(decoration:const InputDecoration(labelText:'البحث بالاسم أو رقم السجل أو الموقع',prefixIcon:Icon(Icons.search)),onChanged:(v)=>refresh(()=>query=v.trim())),
            const SizedBox(height:8),
            Expanded(child:visible.isEmpty?const Center(child:Text('لا توجد سجلات مطابقة')):ListView.builder(itemCount:visible.length,itemBuilder:(c,i){
              final r=visible[i],id=r['id'] as int;
              return CheckboxListTile(value:chosen.containsKey(id),title:Text(clean(r['full_name'])),subtitle:Text([id,r['governorate'],r['district']].where((x)=>x!=null&&x.toString().isNotEmpty).join(' • ')),onChanged:(v){
                refresh((){if(v==true){if(chosen.length<maxBeneficiaries)chosen[id]=clean(r['full_name']);}else{chosen.remove(id);}});
              });
            })),
            const Text('الحد الأقصى 200 مستفيد لكل نشاط'),
          ])),
          actions:[TextButton(onPressed:()=>Navigator.pop(dialog),child:const Text('إلغاء')),FilledButton(onPressed:()=>Navigator.pop(dialog,chosen),child:const Text('تأكيد الاختيار'))]);
      }));
      if(mounted&&result!=null)setState((){selectedBeneficiaries=result;dirty=true;});
    }catch(e){if(mounted)message(context,errorText(e));}
    finally{if(mounted)setState(()=>busy=false);}
  }
