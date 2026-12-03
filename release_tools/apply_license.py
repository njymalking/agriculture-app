from pathlib import Path
import base64,os,re,shutil
root=Path(__file__).resolve().parent.parent/'source'
tools=Path(__file__).resolve().parent
def rep(s,a,b):
    if s.count(a)!=1: raise RuntimeError('Unexpected anchor: '+a[:120])
    return s.replace(a,b,1)
def edit(path,fn):
    p=root/path
    s=p.read_text(encoding='utf-8')
    p.write_text(fn(s),encoding='utf-8')
shutil.copy2(tools/'license_gate.dart',root/'lib/license_gate.dart')
shutil.copy2(tools/'license_test.dart',root/'test/license_test.dart')
key=os.environ.get('AGRI_LICENSE_PUBLIC_KEY','').strip()
if key:
    if not re.fullmatch(r'[A-Za-z0-9_-]{43}',key) or len(base64.urlsafe_b64decode(key+'='))!=32: raise RuntimeError('Invalid owner public key')
(root/'assets/license_public_key.txt').write_text(key+'\n',encoding='utf-8')
edit('pubspec.yaml',lambda s:rep(rep(s,'  path: ^1.9.0','  path: ^1.9.0\n  cryptography: 2.9.0'),'    - assets/stats_queries.json','    - assets/stats_queries.json\n    - assets/license_public_key.txt'))
edit('lib/main.dart',lambda s:rep(rep(s,"import 'database.dart';","import 'database.dart';\nimport 'license_gate.dart';"),'home:const Startup()','home:const LicenseGate(child:Startup())'))
marker='        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "agriculture_field/report_print")'
edit('native/android/MainActivity.kt',lambda s:rep(s,marker,(tools/'license_native.kt.inc').read_text(encoding='utf-8')+'\n'+marker))
print('Offline signed license gate configured.' if key else 'Owner public key absent: app remains locked until configured; no fallback key.')
