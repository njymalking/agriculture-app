class _StartupState extends State<Startup> {
  final _password=TextEditingController();
  final _confirm=TextEditingController();
  SurveyRepository? _repo;
  bool _busy=true;
  bool _exists=false;
  String? _error;
  @override void initState(){super.initState();_check();}
  Future<void> _check() async {
    try {
      final exists=await existingEncryptedDatabase();
      if(mounted)setState((){_exists=exists;_busy=false;});
    } catch(_) {
      if(mounted)setState((){_error='تعذر فحص قاعدة البيانات.';_busy=false;});
    }
  }
  Future<void> _unlock() async {
    if(_busy)return;
    final pass=_password.text;
    if(pass.length<12||pass.length>128||(!_exists&&pass!=_confirm.text)){
      setState(()=>_error='تحقق من طول عبارة المرور وتطابقها');return;
    }
    setState((){_busy=true;_error=null;});
    FocusScope.of(context).unfocus();
    try{
      final fields=await loadFields();
      final db=await openAgricultureDatabase(pass);
      if(!mounted){await db.close();return;}
      _password.clear();_confirm.clear();
      setState(()=>_repo=SurveyRepository(db,fields));
    }catch(_){
      if(mounted){
        final exists=await existingEncryptedDatabase().catchError((_)=>_exists);
        if(mounted)setState((){_exists=exists;_error='تعذر فتح قاعدة البيانات أو ترحيلها. تحقق من عبارة المرور. لا تمسح بيانات التطبيق.';});
      }
    }finally{
      if(mounted)setState(()=>_busy=false);
    }
  }
  @override void dispose(){_password.dispose();_confirm.dispose();super.dispose();}
  @override Widget build(BuildContext context){
    if(_repo!=null)return ModuleHome(repo:_repo!);
    return Scaffold(body:SafeArea(child:Center(child:SingleChildScrollView(
      padding:const EdgeInsets.all(24),child:ConstrainedBox(
        constraints:const BoxConstraints(maxWidth:480),
        child:Column(mainAxisSize:MainAxisSize.min,children:[
          Icon(Icons.lock_outline,size:56,color:Theme.of(context).colorScheme.primary),
          const SizedBox(height:16),
          Text(_exists?'فتح النظام الزراعي':'حماية قاعدة البيانات',style:Theme.of(context).textTheme.headlineSmall),
          const SizedBox(height:12),
          Text(_exists?'أدخل عبارة المرور لفتح قاعدة البيانات المشفرة.':'أنشئ عبارة مرور خاصة لحماية البيانات. لا توجد آلية لاستعادة العبارة عند نسيانها. احتفظ بنسخة احتياطية مشفرة منفصلة قبل ترقية التطبيق.'),
          const SizedBox(height:20),
          TextField(controller:_password,enabled:!_busy,obscureText:true,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:const InputDecoration(labelText:'عبارة المرور (12–128 حرفًا)')),
          if(!_exists)TextField(controller:_confirm,enabled:!_busy,obscureText:true,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:const InputDecoration(labelText:'تأكيد عبارة المرور')),
          if(_error!=null)Padding(padding:const EdgeInsets.all(8),child:Text(_error!,style:TextStyle(color:Theme.of(context).colorScheme.error))),
          if(_busy)const LinearProgressIndicator(),
          const SizedBox(height:12),
          FilledButton(onPressed:_busy?null:_unlock,child:Text(_exists?'فتح النظام':'تشفير البيانات وفتح النظام')),
        ]),
      ),
    ))));
  }
}
