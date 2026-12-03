import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite_sqlcipher/sqflite.dart';
import 'package:agriculture_field/database.dart';
import 'package:agriculture_field/beneficiaries.dart';
import 'package:agriculture_field/backup_repository.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  testWidgets('Encrypted database: migrate legacy rows, verify file, restore and reject wrong passphrase', (tester) async {
    final dir=await Directory.systemTemp.createTemp('agri_cipher_test_');
    const pass='Synthetic QA passphrase only 123!';
    final statements=(jsonDecode(await rootBundle.loadString('assets/schema_statements.json')) as List).cast<String>();
    final oldPath=p.join(dir.path,'agriculture_v1.sqlite');
    final old=await openDatabase(oldPath,version:1,singleInstance:false,
        onConfigure:(d)=>d.execute('PRAGMA foreign_keys=ON'),
        onCreate:(d,_) async {for(final sql in statements.where((s)=>s!=addBeneficiaryColumn))await d.execute(sql);});
    await old.insert('surveys',{'id':3});
    await old.insert('surveys',{'id':20});
    await old.delete('surveys',where:'id=?',whereArgs:[20]);
    final report=await old.insert('technical_reports',{'description':'QA only'});
    final bytes=Uint8List.fromList([4,5,6,255]);
    await old.insert('report_attachments',{'report_id':report,'sort_order':1,'file_name':'qa.png','mime_type':'image/png','content':bytes});
    await old.close();
    try {
      final encrypted=await openAgricultureDatabase(pass,directory:dir.path);
      try {
        expect(await File(oldPath).exists(),isFalse);
        expect((await encrypted.rawQuery('PRAGMA table_info(technical_reports)')).any((r)=>r['name']==beneficiaryColumn),isTrue);
        expect((await encrypted.query('surveys')).single['id'],3);
        expect((await encrypted.query('report_attachments')).single['content'],orderedEquals(bytes));
        expect(await encrypted.rawInsert('INSERT INTO surveys DEFAULT VALUES'),21);
        final repo=BackupRepository(encrypted);
        final backup=await repo.decode(await repo.snapshot());
        await repo.preflight(backup);
        await encrypted.delete('surveys');
        await repo.restore(backup);
        expect((await encrypted.query('surveys',orderBy:'id')).map((x)=>x['id']),[3,21]);
      } finally {await encrypted.close();}
      final file=File(p.join(dir.path,'agriculture_v1_encrypted.sqlite'));
      final header=await file.openRead(0,16).expand((x)=>x).toList();
      expect(header, isNot(orderedEquals(ascii.encode('SQLite format 3\u0000'))));
      final original=await file.readAsBytes();
      await expectLater(openAgricultureDatabase('incorrect password for test',directory:dir.path),throwsA(anything));
      expect(await file.readAsBytes(),orderedEquals(original));
      final again=await openAgricultureDatabase(pass,directory:dir.path);
      try {expect((await again.query('surveys')).length,2);}finally{await again.close();}
    }finally{await dir.delete(recursive:true);}
  });
}
