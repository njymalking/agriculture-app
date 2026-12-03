import 'dart:convert';
import 'package:cryptography/cryptography.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:agriculture_field/license_gate.dart';
void main(){
  test('signed license: valid, tampered, wrong device, wrong key, missing key and expiry',()async{
    final alg=Ed25519(), key=await Ed25519().newKeyPair();
    final public=licenseEncode((await key.extractPublicKey()).bytes);
    final device=List.filled(64,'a').join(), other=List.filled(64,'b').join();
    Future<String> issue(String expiry)async{
      final bytes=utf8.encode(jsonEncode({'v':1,'app':licenseApp,'device':device,'holder':'Synthetic QA','id':'synthetic-license-01','expires':expiry}));
      final sig=await alg.sign(bytes,keyPair:key);
      return 'AGRI1.'+licenseEncode(bytes)+'.'+licenseEncode(sig.bytes);
    }
    final valid=await issue('');
    expect(await verifyLicense(valid,public,device),isTrue);
    expect(await verifyLicense(valid,public,other),isFalse);
    expect(await verifyLicense(valid,'',device),isFalse);
    final wrong=licenseEncode((await (await alg.newKeyPair()).extractPublicKey()).bytes);
    expect(await verifyLicense(valid,wrong,device),isFalse);
    final pieces=valid.split('.');
    final sig=licenseDecode(pieces[2]);sig[0]^=1;
    expect(await verifyLicense(pieces[0]+'.'+pieces[1]+'.'+licenseEncode(sig),public,device),isFalse);
    expect(await verifyLicense(await issue('2026-12-31T23:59:59Z'),public,device,now:DateTime.utc(2026,12,1)),isTrue);
    expect(await verifyLicense(await issue('2026-12-31T23:59:59Z'),public,device,now:DateTime.utc(2027,1,1)),isFalse);
    expect(await verifyLicense('invalid',public,device),isFalse);
  });
}
