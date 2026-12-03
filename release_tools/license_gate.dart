import 'dart:convert';
import 'dart:io';
import 'package:cryptography/cryptography.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'package:path/path.dart' as p;

const licenseApp='org.example.agriculture_field';
final _b64=RegExp(r'^[A-Za-z0-9_-]+$');
final _device=RegExp(r'^[a-f0-9]{64}$');
List<int> licenseDecode(String s){
  if(!_b64.hasMatch(s))throw const FormatException('Invalid base64url');
  return base64Url.decode(base64Url.normalize(s));
}
String licenseEncode(List<int> b)=>base64Url.encode(b).replaceAll('=','');

Future<bool> verifyLicense(String token,String publicKey,String device,{DateTime? now})async{
  try{
    if(token.length>8192||!_device.hasMatch(device))return false;
    final parts=token.trim().split('.');
    if(parts.length!=3||parts[0]!='AGRI1')return false;
    final key=licenseDecode(publicKey.trim()),payload=licenseDecode(parts[1]),sig=licenseDecode(parts[2]);
    if(key.length!=32||sig.length!=64)return false;
    if(!await Ed25519().verify(payload,signature:Signature(sig,publicKey:SimplePublicKey(key,type:KeyPairType.ed25519))))return false;
    final data=jsonDecode(utf8.decode(payload));
    if(data is! Map||data.length!=6||data['v']!=1||data['app']!=licenseApp||data['device']!=device)return false;
    if(data['holder'] is! String||(data['holder'] as String).trim().isEmpty||(data['holder'] as String).length>200)return false;
    if(data['id'] is! String||!RegExp(r'^[a-zA-Z0-9-]{16,64}$').hasMatch(data['id'] as String))return false;
    if(!data.containsKey('expires'))return false;
    // Perpetual licenses use an empty expiry. No online clock or revocation service.
    final expiry=data['expires'];
    if(expiry is! String)return false;
    if(expiry.isNotEmpty){
      if(!RegExp(r'^\d{4}-\d{2}-\d{2}T23:59:59Z$').hasMatch(expiry))return false;
      final end=DateTime.tryParse(expiry);
      if(end==null||end.toUtc().toIso8601String().substring(0,19)!=expiry.substring(0,19)||(now??DateTime.now()).toUtc().isAfter(end))return false;
    }
    return true;
  }catch(_){return false;}
}

class LicenseGate extends StatefulWidget{
  final Widget child;
  const LicenseGate({super.key,required this.child});
  @override State<LicenseGate> createState()=>_LicenseGateState();
}
class _LicenseGateState extends State<LicenseGate>{
  final _code=TextEditingController();
  String device='',publicKey='';
  bool loading=true,allowed=false;
  String? error;
  Future<File> _file()async=>File(p.join((await getApplicationSupportDirectory()).path,'agriculture.license'));
  @override void initState(){super.initState();_check();}
  Future<void> _check()async{
    try{
      final d=await const MethodChannel('agriculture_field/license').invokeMethod<String>('deviceCode')??'';
      final key=(await rootBundle.loadString('assets/license_public_key.txt')).trim();
      if(!mounted)return;
      device=d;publicKey=key;
      final f=await _file();
      final token=await f.exists()&&await f.length()<=8192?await f.readAsString():'';
      final valid=await verifyLicense(token,key,d);
      if(mounted)setState((){allowed=valid;loading=false;error=key.isEmpty?'لم يتم إعداد مفتاح الترخيص العام للمالك في هذه الحزمة.':null;});
    }catch(_){if(mounted)setState((){loading=false;error='تعذر التحقق من الترخيص. لا تحذف بيانات التطبيق.';});}
  }
  Future<void> _activate()async{
    if(loading)return;
    setState((){loading=true;error=null;});
    try{
      final token=_code.text.trim();
      if(!await verifyLicense(token,publicKey,device))throw const FormatException('الترخيص غير صالح لهذا الجهاز أو انتهت صلاحيته');
      final file=await _file();
      await file.parent.create(recursive:true);
      final staged=File(file.path+'.tmp');
      await staged.writeAsString(token,flush:true);
      await staged.rename(file.path);
      _code.clear();
      if(mounted)setState(()=>allowed=true);
    }on FormatException catch(e){if(mounted)setState(()=>error=e.message);}
    catch(_){if(mounted)setState(()=>error='تعذر حفظ الترخيص. حاول مرة أخرى.');}
    finally{if(mounted)setState(()=>loading=false);}
  }
  @override void dispose(){_code.dispose();super.dispose();}
  @override Widget build(BuildContext context){
    if(allowed)return widget.child;
    return Scaffold(body:SafeArea(child:Center(child:SingleChildScrollView(padding:const EdgeInsets.all(24),child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:480),child:Column(mainAxisSize:MainAxisSize.min,children:[
      Icon(Icons.verified_user_outlined,size:60,color:Theme.of(context).colorScheme.primary),
      const SizedBox(height:12),
      Text('تفعيل النظام الزراعي',style:Theme.of(context).textTheme.headlineSmall),
      const Text('أرسل رمز الجهاز إلى مالك التطبيق للحصول على ترخيص خاص به. الترخيص مستقل عن عبارة مرور قاعدة البيانات.'),
      const SizedBox(height:12),
      if(device.isNotEmpty)...[
        SelectableText(device,textDirection:TextDirection.ltr,textAlign:TextAlign.center),
        OutlinedButton.icon(onPressed:()=>Clipboard.setData(ClipboardData(text:device)),icon:const Icon(Icons.copy),label:const Text('نسخ رمز الجهاز')),
      ],
      TextField(controller:_code,enabled:!loading&&publicKey.isNotEmpty,maxLines:4,maxLength:8192,autocorrect:false,enableSuggestions:false,textDirection:TextDirection.ltr,decoration:const InputDecoration(labelText:'رمز الترخيص')),
      if(error!=null)Text(error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
      if(loading)const LinearProgressIndicator(),
      FilledButton(onPressed:loading||publicKey.isEmpty?null:_activate,child:const Text('تفعيل التطبيق')),
      const SizedBox(height:18),
      const Text('برمجة وتطوير المهندس نجم الدين الشعبي',textAlign:TextAlign.center),
    ]))))));
  }
}
