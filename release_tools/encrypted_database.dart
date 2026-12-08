import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite_sqlcipher/sqflite.dart';
import 'backup_repository.dart';

Future<String> encryptedPath() async =>
    p.join(await getDatabasesPath(), 'agriculture_v1_encrypted.sqlite');

Future<bool> existingEncryptedDatabase() async =>
    File(await encryptedPath()).exists();

Future<void> _verify(Database db) async {
  if ((await db.rawQuery('PRAGMA cipher_version')).isEmpty) {
    throw StateError('SQLCipher unavailable');
  }
  await BackupRepository(db).checkDb(db);
}

bool _sameValue(Object? a,Object? b) {
  if (a is Uint8List && b is Uint8List) return listEquals(a,b);
  return a==b;
}
String _orderedColumns(String table) {
  if (table=='lookup_values') return 'category,label';
  if (table=='crops') return 'survey_id,slot';
  if (['livestock','beekeeping','fruits','challenges'].contains(table)) return 'survey_id';
  return 'id';
}

// Copy and compare every row, including BLOBs, without holding the whole
// database in memory or depending on the portable backup size limit.
Future<void> _compare(Database source,Database target) async {
  for(final table in backupTables) {
    final order=_orderedColumns(table);
    var offset=0;
    while(true) {
      final a=await source.query(table,orderBy:order,limit:32,offset:offset);
      final b=await target.query(table,orderBy:order,limit:32,offset:offset);
      if(a.length!=b.length) throw StateError('Migration row count mismatch');
      for(var i=0;i<a.length;i++) {
        if(a[i].length!=b[i].length ||
          a[i].entries.any((e)=>!b[i].containsKey(e.key)||!_sameValue(e.value,b[i][e.key]))) {
          throw StateError('Migration content mismatch');
        }
      }
      if(a.isEmpty) break;
      offset+=a.length;
    }
  }
  final a=await source.query('sqlite_sequence',orderBy:'name');
  final b=await target.query('sqlite_sequence',orderBy:'name');
  final sa={for(final r in a) r['name']:r['seq']};
  final sb={for(final r in b) r['name']:r['seq']};
  for(final name in sequenceTables) {
    if((sa[name]??0)!=(sb[name]??0)) throw StateError('Migration sequence mismatch');
  }
}

Future<Database> openAgricultureDatabase(String password, {String? directory}) async {
  if(password.length<12 || password.length>128) {
    throw const FormatException('عبارة المرور من 12 إلى 128 حرفًا');
  }
  final dir=directory??await getDatabasesPath();
  final oldPath=p.join(dir,'agriculture_v1.sqlite');
  final finalPath=p.join(dir,'agriculture_v1_encrypted.sqlite');
  final tempPath=p.join(dir,'agriculture_v1_encrypted.migration.sqlite');
  final statements=(jsonDecode(await rootBundle.loadString('assets/schema_statements.json')) as List).cast<String>();
  Future<Database> openCipher(String path) => openDatabase(path,password:password,
    singleInstance:false,version:1,
    onConfigure:(d) async {
      await d.execute('PRAGMA foreign_keys=ON');
      await d.rawQuery('PRAGMA journal_mode=DELETE');
      await d.rawQuery('PRAGMA busy_timeout=5000');
    },
    onCreate:(d,_) async {for(final sql in statements) await d.execute(sql);},
    onDowngrade:(d,a,b) async {throw StateError('Unsupported downgrade');});
  final legacyExists=await File(oldPath).exists();
  final encryptedExists=await File(finalPath).exists();
  Database? old;
  Database? destination;
  try {
    if(legacyExists) {
      old=await openDatabase(oldPath,readOnly:true,singleInstance:false);
      await BackupRepository(old).checkDb(old);
      if((await old.rawQuery('PRAGMA user_version')).single.values.single!=1) {
        throw StateError('Unsupported legacy schema');
      }
    }
    if(!encryptedExists) {
      if(await File(tempPath).exists()) {
        if(!legacyExists) throw StateError('Incomplete migration; recovery required');
        // Legacy plaintext source is already verified intact above, so any
        // leftover staging file from an interrupted migration is safe to discard
        // even if it was partially written or used a different passphrase.
        await deleteDatabase(tempPath);
      }
      if(old==null) {
        destination=await openCipher(finalPath);
      } else {
        final src=old;
        destination=await openCipher(tempPath);
        await destination.transaction((tx) async {
          for(final table in backupTables.reversed) await tx.delete(table);
          for(final table in backupTables) {
            var offset=0;
            while(true) {
              final rows=await src.query(table,orderBy:_orderedColumns(table),limit:32,offset:offset);
              if(rows.isEmpty) break;
              for(final row in rows) await tx.insert(table,row);
              offset+=rows.length;
            }
          }
          await tx.execute('DELETE FROM sqlite_sequence');
          for(final row in await src.query('sqlite_sequence')) {
            if(!sequenceTables.contains(row['name'])) throw StateError('Unknown sequence');
            await tx.rawInsert('INSERT INTO sqlite_sequence(name,seq) VALUES(?,?)',[row['name'],row['seq']]);
          }
        });
        await _verify(destination);
        await _compare(src,destination);
        await destination.close();
        destination=null;
        await File(tempPath).rename(finalPath);
        destination=await openCipher(finalPath);
      }
    } else {
      final probe=await openDatabase(finalPath,password:password,readOnly:true,singleInstance:false);
      try { await _verify(probe); } finally { await probe.close(); }
      destination=await openCipher(finalPath);
      if(await File(tempPath).exists()) {
        try { await deleteDatabase(tempPath); } catch (_) {}
      }
    }
    final result=destination;
    if(result==null) throw StateError('Database not opened');
    await _verify(result);
    final header=await File(finalPath).openRead(0,16).expand((x)=>x).toList();
    if(header.length!=16 || listEquals(header,ascii.encode('SQLite format 3\u0000'))) {
      throw StateError('Database header not encrypted');
    }
    await result.execute('INSERT OR IGNORE INTO office_settings(id) VALUES(1)');
    if(old!=null) {
      await _compare(old,result);
      await old.close();
      old=null;
      // Only remove plaintext after verification of the final encrypted file.
      await deleteDatabase(oldPath);
      if(await File(oldPath).exists()) throw StateError('Plaintext database cleanup failed');
    }
    destination=null;
    return result;
  } finally {
    if(old!=null) await old.close();
    if(destination!=null) await destination.close();
  }
}
