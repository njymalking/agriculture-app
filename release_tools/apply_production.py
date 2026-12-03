"""Apply production security changes after the candidate patch."""
from pathlib import Path
import shutil
root=Path(__file__).resolve().parent.parent/'source'
tools=Path(__file__).resolve().parent
def change(path,old,new):
    p=root/path
    s=p.read_text(encoding='utf-8')
    if s.count(old)!=1: raise RuntimeError(f'Unexpected anchor: {path}: {old[:100]}')
    p.write_text(s.replace(old,new,1),encoding='utf-8')
change('pubspec.yaml','  sqflite: ^2.3.3+1','  sqflite_sqlcipher: 3.4.1')
for p in list((root/'lib').rglob('*.dart'))+list((root/'test').rglob('*.dart'))+list((root/'integration_test').rglob('*.dart')):
    s=p.read_text(encoding='utf-8')
    p.write_text(s.replace('package:sqflite/sqflite.dart','package:sqflite_sqlcipher/sqflite.dart'),encoding='utf-8')
shutil.copy2(tools/'encrypted_database.dart',root/'lib/database.dart')
p=root/'lib/main.dart'
s=p.read_text(encoding='utf-8')
a=s.index('class _StartupState extends State<Startup>')
b=s.index('Future<bool> confirm(',a)
s=s[:a]+(tools/'secure_startup.dart.inc').read_text(encoding='utf-8')+'\n'+s[b:]
s=s.replace("'نسخة مرشحة للاختبار — v1.0.0. '","'نسخة ما قبل الاعتماد — v1.0.0. '").replace("'قاعدة البيانات المحلية غير مشفرة.'","'تشفير قاعدة البيانات المحلية قيد اختبارات الاعتماد.'")
p.write_text(s,encoding='utf-8')
change('lib/backup_page.dart','لا توجد مزامنة تلقائية أو تشفير لقاعدة البيانات المحلية في هذا الإصدار.','لا توجد مزامنة تلقائية. قاعدة البيانات المحلية محمية بعبارة مرور مستقلة عن النسخة الاحتياطية.')
shutil.copy2(tools/'encrypted_android_test.dart',root/'integration_test/encrypted_android_test.dart')
# Flutter creates the Android runner later. Apply SQLCipher R8 rules after its generation.
print('Production security patch applied; acceptance and signing still required.')
