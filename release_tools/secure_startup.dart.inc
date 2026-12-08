class _StartupState extends State<Startup> {
  final _password=TextEditingController();
  final _confirm=TextEditingController();
  SurveyRepository? _repo;
  bool _busy=true;
  bool _exists=false;
  bool _obscure=true;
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
  String _classifyUnlockError(Object error) {
    if(error is FormatException) return error.message;
    final detail=error.toString().toLowerCase();
    if(detail.contains('database is locked')||detail.contains('sqlite_busy')||detail.contains('sqlite_locked')) {
      return 'قاعدة البيانات مشغولة مؤقتًا (DB-LOCKED). انتظر لحظة وحاول مرة أخرى.';
    }
    if(detail.contains('incomplete migration')) {
      return 'يوجد ترحيل غير مكتمل لقاعدة البيانات (DB-MIGRATION). لا تمسح بيانات التطبيق وتواصل للدعم.';
    }
    if(detail.contains('sqlcipher unavailable')) {
      return 'تعذر تهيئة محرك التشفير المحلي (DB-CIPHER). أعد تشغيل التطبيق وحاول مجددًا.';
    }
    return 'تعذر فتح قاعدة البيانات أو ترحيلها. تحقق من عبارة المرور (انتبه للغة الأرقام). لا تمسح بيانات التطبيق.';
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
    }catch(e){
      if(mounted){
        final exists=await existingEncryptedDatabase().catchError((_)=>_exists);
        if(mounted)setState((){_exists=exists;_error=_classifyUnlockError(e);});
      }
    }finally{
      if(mounted)setState(()=>_busy=false);
    }
  }
  @override void dispose(){_password.dispose();_confirm.dispose();super.dispose();}
  @override Widget build(BuildContext context){
    if(_repo!=null)return ModuleHome(repo:_repo!);
    Widget eye()=>IconButton(
      tooltip:_obscure?'إظهار عبارة المرور':'إخفاء عبارة المرور',
      onPressed:_busy?null:()=>setState(()=>_obscure=!_obscure),
      icon:Icon(_obscure?Icons.visibility_outlined:Icons.visibility_off_outlined),
    );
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
          TextField(controller:_password,enabled:!_busy,obscureText:_obscure,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:InputDecoration(labelText:'عبارة المرور (12–128 حرفًا)',suffixIcon:eye())),
          if(!_exists)TextField(controller:_confirm,enabled:!_busy,obscureText:_obscure,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:InputDecoration(labelText:'تأكيد عبارة المرور',suffixIcon:eye())),
          if(_error!=null)Padding(padding:const EdgeInsets.all(8),child:Text(_error!,style:TextStyle(color:Theme.of(context).colorScheme.error))),
          if(_busy)const LinearProgressIndicator(),
          const SizedBox(height:12),
          FilledButton(onPressed:_busy?null:_unlock,child:Text(_exists?'فتح النظام':'تشفير البيانات وفتح النظام')),
        ]),
      ),
    ))));
  }
}
