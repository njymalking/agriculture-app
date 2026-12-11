"""Comprehensive v1.0.4 fixes: multi-report print, encrypted backup/restore, DB timezone/schema, and UI stability."""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "source"


def rep(source, old, new, label):
    count = source.count(old)
    if count != 1:
        raise RuntimeError(f"Unexpected {label} anchor count ({count}): {old[:120]}")
    return source.replace(old, new, 1)


def edit(path, transform):
    target = ROOT / path
    before = target.read_text(encoding="utf-8")
    after = transform(before)
    if before == after:
        raise RuntimeError(f"No change applied to {path}")
    target.write_text(after, encoding="utf-8")


def fix_report_template(s):
    start = s.index("function placePhotos(")
    replacement = r'''function placePhotos(startAfterText=false){
  if(!rows.length){
    const title=el('div','evidence',evidenceTitle),empty=el('div','empty','لا توجد صور مرفقة');
    main.append(title,empty);
    const room=contentRoom(main,title);
    const used=(title.getBoundingClientRect().height+empty.getBoundingClientRect().height+2*mm);
    if(used>room){title.remove();empty.remove();const f=page();f.append(title,empty);}
    return;
  }
  let f=startAfterText?page():main,g=gallery(f),i=0;
  while(i<rows.length){
    const room=contentRoom(f,g);
    const batch=[];
    for(let j=i;j<rows.length;j++){
      const row=rows[j];g.append(row);fitRow(row,46*mm);
      const used=g.getBoundingClientRect().height;
      if(used>room){row.remove();break;}
      batch.push(row);
    }
    if(!batch.length){
      if(f===main){
        g.previousElementSibling.remove();g.remove();
        f=page();g=gallery(f);continue;
      }
      // Gracefully shrink a single tall photo row on continuation pages instead of failing print.
      const row=rows[i];g.append(row);
      let lo=12*mm,hi=46*mm,fitted=false;
      for(let n=0;n<16;n++){
        const mid=(lo+hi)/2;
        fitRow(row,mid);
        if(g.getBoundingClientRect().height<=room){lo=mid;fitted=true;}else{hi=mid;}
      }
      if(!fitted)fitRow(row,10*mm);else fitRow(row,lo);
      batch.push(row);
    }
    let low=Math.min(46*mm,room),high=Math.max(low,room);
    if(g.getBoundingClientRect().height<=room){
      for(let n=0;n<16;n++){
        const mid=(low+high)/2;
        for(const row of batch)fitRow(row,mid);
        if(g.getBoundingClientRect().height<=room)low=mid;else high=mid;
      }
      for(const row of batch)fitRow(row,low);
    }
    i+=batch.length;
    if(i<rows.length){f=page();g=gallery(f);}
  }
}
function appendExtras(items){
  // Pack small continuations from different fields onto the same A4 page.
  // Start a new page only when the current page has no remaining printable room.
  let activeFrame=null;
  for(const extra of items){
    let rest=String(extra.text||'');
    while(rest){
      if(!activeFrame)activeFrame=page();
      const title=el('div','cont-title',extra.label+' — تتمة');
      const box=el('div','continuation');
      activeFrame.append(title,box);
      const room=contentRoom(activeFrame,box);
      const chars=Array.from(rest);
      let lo=1,hi=Math.min(chars.length,2400),best=0;
      while(lo<=hi){
        const mid=(lo+hi)>>1;
        box.textContent=chars.slice(0,mid).join('');
        if(box.getBoundingClientRect().height<=room){best=mid;lo=mid+1;}else{hi=mid-1;}
      }
      if(best===0){
        title.remove();
        box.remove();
        activeFrame=null;
        throw Error('Continuation content cannot fit on an A4 page');
      }
      // Prefer breaking on whitespace instead of splitting a word.
      if(best<chars.length&&best>40){
        const cut=chars.slice(0,best).lastIndexOf(' ');
        if(cut>best*0.7)best=cut+1;
      }
      box.textContent=chars.slice(0,best).join('').trimEnd();
      rest=chars.slice(best).join('').trimStart();
      if(rest)activeFrame=null;
    }
  }
}
    const headerImgs=Array.from(main.querySelectorAll('img'));
    const imgs=[...headerImgs,...rows.flatMap(row=>Array.from(row.querySelectorAll('img')))];
    await Promise.all(imgs.map(img=>img.decode().catch(()=>{})));
    appendExtras(textExtras);
    placePhotos(textExtras.length>0);
    appendExtras(captionExtras);
    if(Array.isArray(people)&&people.length){
      let i=0;
      while(i<people.length){
        const f=page();
        f.append(el('div','cont-title','المزارعون المستفيدون من النشاط — العدد: '+people.length));
        const list=el('div','continuation');f.append(list);
        const room=contentRoom(f,list);
        const start=i;
        while(i<people.length){
          const p=el('div','beneficiary-name',String(i+1)+' — '+String(people[i]));
          p.style.cssText='padding:1.5mm;border-bottom:1px solid #bbb;overflow-wrap:anywhere;white-space:pre-wrap;';
          list.append(p);
          if(list.getBoundingClientRect().height>room){p.remove();break;}
          i++;
        }
        if(i===start)throw Error('Beneficiary row cannot fit');
      }
    }

}
function footers(){for(const f of root.querySelectorAll('.footer'))f.remove();for(const [i,f] of Array.from(root.querySelectorAll('.frame')).entries())f.append(el('div','footer',`الصفحة ${i+1} من ${root.children.length}`));}
function fits(f){const box=f.getBoundingClientRect(),footer=f.querySelector('.footer').getBoundingClientRect();return footer.bottom<=box.bottom-2&&[...f.children].every(c=>c.getBoundingClientRect().bottom<=box.bottom-2)}
window.reportReady=false;
window.reportError=null;
window.addEventListener('load',async()=>{
  try{
    if(document.fonts)await document.fonts.ready;
    const reports=Array.isArray(payload.reports)?payload.reports:[payload];
    const legacyPeople=__BENEFICIARY_NAMES__;
    // Keep the visible heading sequential within the exported selection; never use database IDs.
    for(let index=0;index<reports.length;index++){const p=reports[index];await renderReport(p,Array.isArray(p.beneficiary_names)?p.beneficiary_names:legacyPeople,index+1);}
    footers();
    const imagesOk=[...document.images].every(x=>x.complete&&x.naturalWidth>0);
    const framesOk=[...root.querySelectorAll('.frame')].every(fits);
    const pagesOk=root.children.length>0&&root.querySelectorAll('.frame').length>0;
    window.reportReady=reports.length>0&&pagesOk&&imagesOk&&framesOk;
    if(!window.reportReady){
      window.reportError=!reports.length?'NO_REPORTS':!pagesOk?'NO_REPORTS_RENDERED':!imagesOk?'IMAGE_DECODE_FAILED':'LAYOUT_OVERFLOW';
    }
  }catch(err){
    window.reportReady=false;
    window.reportError=String(err&&err.message?err.message:err);
  }
  if(!window.reportReady)root.prepend(el('div','error','تعذر تجهيز بعض محتوى التقرير للطباعة. راجع طول البيانات أو الصور.'));
});
</script></body></html>
'''
    result = s[:start] + replacement

    # Keep automatic numbering inside the table renderer itself. This is the
    # final writer of the template, after the batch-export patch and before QA.
    signature = "async function renderReport(p,people,reportNumber){"
    if signature not in result:
        result = rep(result, "async function renderReport(p,people){", signature, "ensure final report renderer accepts sequential number")

    # Remove the earlier page-level insertion if the batch patch already added it.
    result = result.replace(
        "main.append(el('div','report-title','التقرير الفني '+String(reportNumber)));",
        "",
        1,
    )

    title_hook = "frame.append(el('div','report-title','التقرير الفني '+String(reportNumber)));"
    if title_hook not in result:
        result = rep(
            result,
            "function table(frame){",
            "function table(frame){" + title_hook,
            "inject title into each report table",
        )

    if ".report-title{" not in result:
        result = rep(
            result,
            ".title{font-weight:bold;text-align:center}",
            ".title{font-weight:bold;text-align:center}.report-title{background:#96ce57;border:1px solid #111;padding:1.2mm;text-align:center;font-size:14px;font-weight:bold;line-height:1.25;direction:rtl;unicode-bidi:plaintext}",
            "ensure report title style",
        )

    required = (signature, title_hook, "legacyPeople,index+1", ".report-title{")
    missing = [item for item in required if item not in result]
    if missing:
        raise RuntimeError("Final PDF report numbering patch incomplete: " + repr(missing))
    return result


def fix_backup_crypto(s):
    s = rep(s, "const val MAX_PAYLOAD = 16 * 1024 * 1024", "const val MAX_PAYLOAD = 36 * 1024 * 1024", "MAX_PAYLOAD")
    s = rep(
        s,
        "require(file.size in 85..MAX_FILE && file.copyOfRange(0,8).contentEquals(magic))",
        """if (file.size > MAX_FILE) throw IllegalArgumentException("BACKUP_TOO_LARGE")
        if (file.size < 85 || !file.copyOfRange(0,8).contentEquals(magic)) throw IllegalArgumentException("INVALID_BACKUP")""",
        "decrypt header check",
    )
    return s


def fix_main_activity(s):
    s = rep(
        s,
        "import java.util.zip.ZipEntry",
        """import java.util.zip.ZipEntry
import java.io.IOException
import java.io.OutputStream
import java.security.MessageDigest
import javax.crypto.AEADBadTagException
import javax.crypto.BadPaddingException""",
        "MainActivity imports",
    )
    s = rep(
        s,
        """    private fun readBackupFile(uri: Uri): ByteArray {
        val input=contentResolver.openInputStream(uri) ?: error("No input stream")
        return input.use { stream ->
            val out=ByteArrayOutputStream(); val buf=ByteArray(8192)
            while(true){val n=stream.read(buf); if(n<0)break; if(n==0)continue; require(out.size()+n<=BackupCrypto.MAX_FILE);out.write(buf,0,n)}
            out.toByteArray()
        }
    }""",
        """    private fun openTruncatedOutputStream(uri: Uri): OutputStream {
        return try {
            contentResolver.openOutputStream(uri, "wt")
        } catch (_: Exception) {
            null
        } ?: contentResolver.openOutputStream(uri) ?: throw IOException("No output stream")
    }
    private fun readBackupFile(uri: Uri): ByteArray {
        val input=contentResolver.openInputStream(uri) ?: throw IOException("No input stream")
        return input.use { stream ->
            val out=ByteArrayOutputStream(); val buf=ByteArray(8192)
            while(true){
                val n=stream.read(buf)
                if(n<0)break
                if(n==0)continue
                if(out.size()+n>BackupCrypto.MAX_FILE) throw IllegalArgumentException("BACKUP_TOO_LARGE")
                out.write(buf,0,n)
            }
            out.toByteArray()
        }
    }
    private fun verifyWrittenBackup(uri: Uri, expected: ByteArray): Boolean {
        val expectedHash=MessageDigest.getInstance("SHA-256").digest(expected)
        val input=contentResolver.openInputStream(uri) ?: return false
        return input.use { stream ->
            val digest=MessageDigest.getInstance("SHA-256")
            val buf=ByteArray(8192)
            var total=0L
            while(true){
                val n=stream.read(buf)
                if(n<0)break
                if(n==0)continue
                total+=n
                if(total>expected.size.toLong()) return@use false
                digest.update(buf,0,n)
            }
            total==expected.size.toLong() && MessageDigest.isEqual(expectedHash, digest.digest())
        }
    }
    override fun onDestroy() {
        clearBackup()
        super.onDestroy()
    }""",
        "MainActivity backup helpers",
    )
    s = rep(
        s,
        """            Thread {
                try {
                    val answer: Any = if(saving){
                        val encrypted=BackupCrypto.encrypt(payload ?: error("Missing payload"),password)
                        (contentResolver.openOutputStream(uri,"w") ?: error("No output stream")).use { it.write(encrypted);it.flush() }
                        require(readBackupFile(uri).contentEquals(encrypted))
                        true
                    } else BackupCrypto.decrypt(readBackupFile(uri),password)
                    runOnUiThread {clearBackup();reply.success(answer)}
                }catch(e:Exception){runOnUiThread {clearBackup();reply.error("BACKUP_FAILED","Backup operation failed",null)}}
            }.start()""",
        """            Thread {
                try {
                    val answer: Any = if(saving){
                        val encrypted=BackupCrypto.encrypt(payload ?: error("Missing payload"),password)
                        openTruncatedOutputStream(uri).use { it.write(encrypted); it.flush() }
                        if (!verifyWrittenBackup(uri, encrypted)) throw IOException("Backup readback mismatch")
                        true
                    } else BackupCrypto.decrypt(readBackupFile(uri),password)
                    runOnUiThread {clearBackup();reply.success(answer)}
                }catch(e:Throwable){
                    val code = when {
                        e is AEADBadTagException || e is BadPaddingException -> "WRONG_PASSWORD"
                        e is OutOfMemoryError -> "OUT_OF_MEMORY"
                        e.message == "BACKUP_TOO_LARGE" -> "BACKUP_TOO_LARGE"
                        e.message == "INVALID_BACKUP" -> "INVALID_BACKUP"
                        e is IOException || e is SecurityException -> "STORAGE_ERROR"
                        else -> "BACKUP_FAILED"
                    }
                    runOnUiThread {clearBackup();reply.error(code,"Backup operation failed",null)}
                }
            }.start()""",
        "MainActivity backup thread",
    )
    s = rep(
        s,
        """            try {
                val stream=contentResolver.openOutputStream(uri,"w") ?: error("No output stream")
                ZipOutputStream(stream).use { zip -> if(word!=null){for ((name,bytes) in word){zip.putNextEntry(ZipEntry(name));zip.write(bytes);zip.closeEntry()}}else{for ((name,xml) in parts!!){zip.putNextEntry(ZipEntry(name));zip.write(xml.toByteArray(Charsets.UTF_8));zip.closeEntry()}} }
                runOnUiThread { exportResult=null;exportParts=null;docxParts=null;reply.success(true) }
            } catch(e:Exception){runOnUiThread { exportResult=null;exportParts=null;docxParts=null;reply.error("WRITE_FAILED","Unable to write workbook",null) }}""",
        """            try {
                // Build the complete archive before opening the destination. This avoids
                // provider-specific partial writes and makes the bytes independent of SAF.
                val archive=java.io.ByteArrayOutputStream()
                ZipOutputStream(archive).use { zip ->
                    if(word!=null){
                        val sourceXml=word["word/document.xml"] ?: throw IOException("DOCX document.xml missing")
                        val sourceText=String(sourceXml,Charsets.UTF_8)
                        require(sourceText.contains("<w:t") && Regex("<w:t(?:\\s[^>]*)?>.+?</w:t>").containsMatchIn(sourceText)) { "DOCX has no report text" }
                        for ((name,bytes) in word) {
                            require(bytes.isNotEmpty()) { "Empty DOCX part: $name" }
                            zip.putNextEntry(ZipEntry(name));zip.write(bytes);zip.closeEntry()
                        }
                    } else {
                        for ((name,xml) in parts!!) {
                            require(xml.isNotBlank()) { "Empty export part: $name" }
                            zip.putNextEntry(ZipEntry(name));zip.write(xml.toByteArray(Charsets.UTF_8));zip.closeEntry()
                        }
                    }
                }
                val expected=archive.toByteArray()
                require(expected.isNotEmpty()) { "Empty document archive" }
                openTruncatedOutputStream(uri).use { it.write(expected);it.flush() }
                val persisted=contentResolver.openInputStream(uri)?.use { it.readBytes() }
                    ?: throw IOException("Unable to read back saved document")
                require(persisted.size==expected.size &&
                    MessageDigest.isEqual(
                        MessageDigest.getInstance("SHA-256").digest(expected),
                        MessageDigest.getInstance("SHA-256").digest(persisted)
                    )) { "Saved document differs from exported content" }
                if(word!=null){
                    val restored=HashMap<String,ByteArray>()
                    java.util.zip.ZipInputStream(java.io.ByteArrayInputStream(persisted)).use { input ->
                        while(true){
                            val entry=input.nextEntry ?: break
                            if(!entry.isDirectory) restored[entry.name]=input.readBytes()
                            input.closeEntry()
                        }
                    }
                    val savedXml=restored["word/document.xml"] ?: throw IOException("Saved DOCX document.xml missing")
                    val savedText=String(savedXml,Charsets.UTF_8)
                    require(savedText.contains("<w:t") &&
                        Regex("<w:t(?:\\s[^>]*)?>.+?</w:t>").containsMatchIn(savedText) &&
                        savedXml.contentEquals(word["word/document.xml"])) { "Saved DOCX contains no report text" }
                    require(restored.containsKey("[Content_Types].xml") &&
                        restored.containsKey("_rels/.rels") &&
                        restored.containsKey("word/_rels/document.xml.rels")) { "Saved DOCX package is incomplete" }
                }
                runOnUiThread { exportResult=null;exportParts=null;docxParts=null;reply.success(true) }
            } catch(e:Throwable){
                android.util.Log.e("DocumentExport","Document export/readback verification failed",e)
                runOnUiThread { exportResult=null;exportParts=null;docxParts=null;reply.error("WRITE_VERIFY_FAILED","Saved document failed integrity verification",null) }
            }""",
        "MainActivity export thread",
    )
    s = rep(
        s,
        """            view.settings.apply { javaScriptEnabled=true; allowFileAccess=false; allowContentAccess=false; blockNetworkLoads=true; builtInZoomControls=true; displayZoomControls=false; useWideViewPort=true; loadWithOverviewMode=true; domStorageEnabled=false }
            view.webViewClient=object:WebViewClient(){
                override fun shouldOverrideUrlLoading(v:WebView,request:WebResourceRequest):Boolean=true
                override fun shouldInterceptRequest(v:WebView,request:WebResourceRequest):WebResourceResponse? {
                    val scheme=request.url.scheme
                    return if(scheme=="data" || scheme=="about") null else WebResourceResponse("text/plain","UTF-8",ByteArrayInputStream(ByteArray(0)))
                }
                override fun onPageFinished(v:WebView,url:String){
                    fun check(left:Int){if(!active)return;v.evaluateJavascript("Boolean(window.reportReady)"){ ready ->
                        if(!active)return@evaluateJavascript
                        if(ready=="true")print.isEnabled=true
                        else if(left>0)v.postDelayed({check(left-1)},200)
                        else Toast.makeText(this@ReportPrintActivity,"تعذر تجهيز التقرير أو إحدى الصور",Toast.LENGTH_LONG).show()
                    }}
                    check(30)
                }
            }
            print.setOnClickListener {
                try {
                    val title=intent.getStringExtra("title") ?: "تقرير فني"
                    val manager=getSystemService(PRINT_SERVICE) as PrintManager
                    manager.print(title,view.createPrintDocumentAdapter(title),PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).setMinMargins(PrintAttributes.Margins.NO_MARGINS).setColorMode(PrintAttributes.COLOR_MODE_COLOR).build())
                }catch(e:Exception){Toast.makeText(this,"تعذر فتح الطباعة",Toast.LENGTH_LONG).show()}
            }
            view.loadDataWithBaseURL(null,f.readText(Charsets.UTF_8),"text/html","UTF-8",null)""",
        """            // Render the already-validated local HTML directly. The previous custom HTTPS
            // interception URL could fail during WebView startup on some Android providers.
            view.settings.apply { javaScriptEnabled=true; allowFileAccess=false; allowContentAccess=false; blockNetworkLoads=true; textZoom=100; builtInZoomControls=true; displayZoomControls=false; useWideViewPort=true; loadWithOverviewMode=true; domStorageEnabled=false }
            view.webViewClient=object:WebViewClient(){
                override fun shouldOverrideUrlLoading(v:WebView,request:WebResourceRequest):Boolean=true
                override fun shouldInterceptRequest(v:WebView,request:WebResourceRequest):WebResourceResponse? {
                    val scheme=request.url.scheme
                    return if(scheme=="data" || scheme=="about") null else WebResourceResponse("text/plain","UTF-8",ByteArrayInputStream(ByteArray(0)))
                }
                override fun onPageFinished(v:WebView,url:String){
                    fun check(left:Int){if(!active)return;v.evaluateJavascript("(window.reportReady===true)?'READY':(window.reportError?'ERR:'+window.reportError:'WAIT')"){ state ->
                        if(!active)return@evaluateJavascript
                        val clean=state?.trim('"') ?: "WAIT"
                        if(clean=="READY")print.isEnabled=true
                        else if(clean.startsWith("ERR:") || left<=0) Toast.makeText(this@ReportPrintActivity,"تعذر تجهيز التقرير أو إحدى الصور للطباعة",Toast.LENGTH_LONG).show()
                        else v.postDelayed({check(left-1)},200)
                    }}
                    check(150)
                }
            }
            print.setOnClickListener {
                try {
                    val title=intent.getStringExtra("title") ?: "تقرير فني"
                    val manager=getSystemService(PRINT_SERVICE) as PrintManager
                    manager.print(title,view.createPrintDocumentAdapter(title),PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).setMinMargins(PrintAttributes.Margins.NO_MARGINS).setColorMode(PrintAttributes.COLOR_MODE_COLOR).build())
                }catch(e:Exception){android.util.Log.e("ReportPrintActivity","PrintManager failed",e);Toast.makeText(this,"تعذر فتح الطباعة",Toast.LENGTH_LONG).show()}
            }
            view.loadDataWithBaseURL(null,f.readText(Charsets.UTF_8),"text/html","UTF-8",null)""",
        "ReportPrintActivity streaming loader",
    )
    s = rep(
        s,
        '} catch(e:Exception){Toast.makeText(this,"تعذر فتح التقرير",Toast.LENGTH_LONG).show();finish()}',
        '} catch(e:Exception){android.util.Log.e("ReportPrintActivity","Failed to initialize report preview",e);Toast.makeText(this,"تعذر فتح التقرير ("+e.javaClass.simpleName+")",Toast.LENGTH_LONG).show();finish()}',
        "ReportPrintActivity initialization diagnostics",
    )
    return s


def fix_backup_repo(s):
    s = rep(s, "const maxBackupPayload = 16*1024*1024;", "const maxBackupPayload = 36*1024*1024;", "maxBackupPayload")
    s = rep(s, "const _maxRawBytes = 10*1024*1024;", "const _maxRawBytes = 24*1024*1024;", "_maxRawBytes")
    s = rep(
        s,
        "    final seq={for(final row in await tx.query('sqlite_sequence'))(row['name'] as String):(row['seq'] as int)};",
        """    final seq={for(final row in await tx.query('sqlite_sequence'))(row['name'] as String):(row['seq'] as int)};
    for(final t in sequenceTables){
      var maxId=seq[t]??0;
      for(final r in data[t]!){
        final id=r['id'];
        if(id is int&&id>maxId)maxId=id;
      }
      if(maxId>0)seq[t]=maxId;
    }""",
        "snapshot sequence floor",
    )
    s = rep(
        s,
        "    final meta=await columns(db);",
        "    await ensureBeneficiaryColumn(db);\n    final meta=await columns(db);",
        "decode ensureBeneficiaryColumn",
    )
    s = rep(
        s,
        """          switch(e.value){
            case 'INTEGER': if(v is! int)throw const FormatException('عدد صحيح غير صالح');rawSize+=utf8.encode(v.toString()).length;result[e.key]=v;break;
            case 'REAL': if(v is! num||!v.isFinite)throw const FormatException('قيمة رقمية غير صالحة');rawSize+=utf8.encode(v.toString()).length;result[e.key]=v;break;
            case 'TEXT': if(v is! String)throw const FormatException('نص غير صالح');rawSize+=utf8.encode(v.toString()).length;result[e.key]=v;break;
            case 'BLOB':
              if(v is! Map||v.length!=1||v['blob'] is! String)throw const FormatException('مرفق غير صالح');
              final b=base64Decode(v['blob'] as String);
              if(b.isEmpty||b.length>_maxBlobBytes)throw const FormatException('حجم المرفق غير مدعوم');
              rawSize+=b.length;result[e.key]=b;break;
            default: throw const FormatException('نوع حقل غير مدعوم');
          }""",
        """          switch(e.value.trim().toUpperCase()){
            case 'INTEGER': if(v is! int)throw const FormatException('عدد صحيح غير صالح');rawSize+=utf8.encode(v.toString()).length;result[e.key]=v;break;
            case 'REAL': if(v is! num||!v.isFinite)throw const FormatException('قيمة رقمية غير صالحة');rawSize+=utf8.encode(v.toString()).length;result[e.key]=v;break;
            case 'TEXT': if(v is! String)throw const FormatException('نص غير صالح');rawSize+=utf8.encode(v.toString()).length;result[e.key]=v;break;
            case 'BLOB':
              if(v is! Map||v.length!=1||v['blob'] is! String)throw const FormatException('مرفق غير صالح');
              final b=base64Decode(v['blob'] as String);
              if(b.isEmpty&&const {'left_logo','center_logo','right_logo'}.contains(e.key)){result[e.key]=null;break;}
              if(b.isEmpty||b.length>_maxBlobBytes)throw const FormatException('حجم المرفق غير مدعوم');
              rawSize+=b.length;result[e.key]=b;break;
            default: throw const FormatException('نوع حقل غير مدعوم');
          }""",
        "decode column types and empty nullable logos",
    )
    s = rep(
        s,
        """    } catch (error) {
      throw FormatException(
        'تعذر استكمال العملية ($stage). '
        'نوع الخطأ: ${error.runtimeType}',
      );
    }""",
        """    } catch (error) {
      final raw=error.toString().toLowerCase();
      final category=raw.contains('foreign key')?'FOREIGN_KEY'
          :raw.contains('constraint')?'CONSTRAINT'
          :raw.contains('locked')||raw.contains('busy')?'LOCKED'
          :raw.contains('no such column')||raw.contains('no such table')?'SCHEMA_MISMATCH'
          :raw.contains('malformed')||raw.contains('corrupt')?'CORRUPT'
          :error.runtimeType.toString();
      throw FormatException(
        'تعذر استكمال العملية ($stage). '
        'التصنيف: $category',
      );
    }""",
        "replace diagnostic category",
    )
    return s


def fix_backup_page(s):
    s = rep(
        s,
        "on PlatformException catch(e){if(mounted)setState(()=>message=e.code=='UNSUPPORTED'?'النسخ الاحتياطي يتطلب Android 8 أو أحدث.':'تعذرت العملية: تحقق من كلمة المرور وسلامة الملف ومزود التخزين. لم تُنفذ استعادة.');}",
        """on PlatformException catch(e){
      if(mounted){
        final text=switch(e.code){
          'UNSUPPORTED'=>'النسخ الاحتياطي يتطلب Android 8 أو أحدث.',
          'WRONG_PASSWORD'=>'كلمة مرور النسخة الاحتياطية غير صحيحة أو أن الملف تالف. لم تُنفذ أي استعادة.',
          'INVALID_BACKUP'=>'الملف المختار ليس نسخة احتياطية صالحة لهذا التطبيق (.agribak).',
          'BACKUP_TOO_LARGE'=>'حجم ملف النسخة الاحتياطية يتجاوز الحد الأقصى المسموح (36 MiB).',
          'STORAGE_ERROR'=>'تعذرت القراءة أو الكتابة عبر مزود التخزين. جرّب الحفظ في الذاكرة الداخلية (التنزيلات/المستندات).',
          'OUT_OF_MEMORY'=>'ذاكرة الجهاز غير كافية لمعالجة هذا الملف حاليًا. أغلق التطبيقات الأخرى وحاول مرة أخرى.',
          'BUSY'=>'هناك عملية حفظ أو استعادة قيد التنفيذ بالفعل.',
          _=>'تعذرت العملية ($stage): تحقق من كلمة المرور وسلامة الملف ومزود التخزين. لم تُنفذ استعادة.',
        };
        setState(()=>message=text);
      }
    }""",
        "backup platform exception mapping",
    )
    s = rep(
        s,
        "    try{await widget.repo.preflight(await widget.repo.decode(safety));if(!mounted)return;saved=await BackupFiles.save(safety,safetyPassword);}finally{safety.fillRange(0,safety.length,0);}",
        """    try{
      {
        final decodedSafety=await widget.repo.decode(safety);
        await widget.repo.preflight(decodedSafety);
      }
      if(!mounted)return;
      saved=await BackupFiles.save(safety,safetyPassword);
    }finally{safety.fillRange(0,safety.length,0);}""",
        "backup safety memory scope",
    )
    s = rep(
        s,
        "الحد المبدئي 16 MiB للمحتوى المشفر",
        "الحد الأقصى 36 MiB للمحتوى المشفر",
        "backup size UI note",
    )
    s = rep(
        s,
        """class _BackupPasswordDialogState extends State<_BackupPasswordDialog> {
  final first=TextEditingController(), second=TextEditingController();
  String? error;
  @override void dispose(){first.dispose();second.dispose();super.dispose();}
  @override Widget build(BuildContext context)=>AlertDialog(
    title:Text(widget.creating?'كلمة مرور النسخة الجديدة':'كلمة مرور النسخة المختارة'),
    content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
      const Text('استخدم عبارة مرور قوية وفريدة من 12 إلى 128 حرفًا. احتفظ بها في مكان آمن؛ لا توجد آلية لاستعادتها.'),
      const SizedBox(height:12),TextField(controller:first,obscureText:true,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:InputDecoration(labelText:'عبارة المرور',errorText:error)),
      if(widget.creating)TextField(controller:second,obscureText:true,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:const InputDecoration(labelText:'تأكيد عبارة المرور'))])),
    actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('إلغاء')),FilledButton(onPressed:(){final p=first.text;if(p.length<12||p.length>128||(widget.creating&&p!=second.text)){setState(()=>error='تحقق من الطول والتطابق');return;}Navigator.pop(context,p);},child:const Text('متابعة'))]);
}""",
        """class _BackupPasswordDialogState extends State<_BackupPasswordDialog> {
  final first=TextEditingController(), second=TextEditingController();
  bool obscure=true;
  String? error;
  @override void dispose(){first.dispose();second.dispose();super.dispose();}
  @override Widget build(BuildContext context){
    Widget eye()=>IconButton(
      tooltip:obscure?'إظهار عبارة المرور':'إخفاء عبارة المرور',
      onPressed:()=>setState(()=>obscure=!obscure),
      icon:Icon(obscure?Icons.visibility_outlined:Icons.visibility_off_outlined),
    );
    return AlertDialog(
      title:Text(widget.creating?'كلمة مرور النسخة الجديدة':'كلمة مرور النسخة المختارة'),
      content:SingleChildScrollView(child:Column(mainAxisSize:MainAxisSize.min,children:[
        const Text('استخدم عبارة مرور قوية وفريدة من 12 إلى 128 حرفًا. احتفظ بها في مكان آمن؛ لا توجد آلية لاستعادتها.'),
        const SizedBox(height:12),TextField(controller:first,obscureText:obscure,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:InputDecoration(labelText:'عبارة المرور',errorText:error,suffixIcon:eye())),
        if(widget.creating)TextField(controller:second,obscureText:obscure,autocorrect:false,enableSuggestions:false,maxLength:128,decoration:InputDecoration(labelText:'تأكيد عبارة المرور',suffixIcon:eye()))])),
      actions:[TextButton(onPressed:()=>Navigator.pop(context),child:const Text('إلغاء')),FilledButton(onPressed:(){final p=first.text;if(p.length<12||p.length>128||(widget.creating&&p!=second.text)){setState(()=>error='تحقق من الطول والتطابق');return;}Navigator.pop(context,p);},child:const Text('متابعة'))]);
  }
}""",
        "backup password visibility toggle",
    )
    s = rep(
        s,
        """    }catch(e){if(mounted)setState(()=>message='تعذر إتمام العملية ($stage). نوع الخطأ: ${e.runtimeType}.');}finally{if(mounted)setState(()=>busy=false);}""",
        """    }catch(e,stack){
      if(mounted){
        final trace=stack.toString().split('\\n').take(8).join('\\n');
        setState(()=>message='تعذر إتمام العملية ($stage). نوع الخطأ: ${e.runtimeType}.\\nالتفاصيل: $e\\n$trace');
      }
    }finally{if(mounted)setState(()=>busy=false);}""",
        "backup restore stack diagnostics",
    )
    return s


def fix_stats_queries(s):
    if s.count("date(s.created_at)") != 3 or s.count("date(n.created_at)") != 3:
        raise RuntimeError("Unexpected stats_queries date anchors")
    return s.replace("date(s.created_at)", "date(s.created_at,'localtime')").replace(
        "date(n.created_at)", "date(n.created_at,'localtime')"
    )


def fix_reference_schema(s):
    stmt = "ALTER TABLE technical_reports ADD COLUMN beneficiaries_json TEXT;"
    if stmt in s:
        return s
    return s.rstrip() + "\n" + stmt + "\n"


def fix_statistics_test(s):
    if "test_local_month_cutoff_uses_yemen_local_time" in s:
        return s
    s = rep(s, "import json, sqlite3, unittest", "import json, os, sqlite3, time, unittest", "test_statistics imports")
    s = rep(
        s,
        " def setUp(self):\n",
        " def setUp(self):\n  os.environ['TZ']='Asia/Aden'\n  if hasattr(time,'tzset'): time.tzset()\n",
        "test_statistics setUp",
    )
    s = rep(
        s,
        " def test_farmer_dedup_and_cutoff(self):",
        """ def test_local_month_cutoff_uses_yemen_local_time(self):
  # 22:00 UTC on Nov 30 is 01:00 on Dec 1 in Yemen (UTC+3).
  self.db.execute("INSERT INTO surveys(id,farmer_id,location_id,farmer_name,holding_area,area_unit,status,created_at) VALUES(8,4,1,'د',100,'هكتار','approved','2026-11-30 22:00:00')")
  self.assertEqual(self.query('summary')[0]['farmer_count'],3)
 def test_farmer_dedup_and_cutoff(self):""",
        "test_statistics timezone test",
    )
    return s


def fix_statistics_pages(s):
    s = rep(
        s,
        """      final g=await widget.repo.governorates();final d=gov.isEmpty?<String>[]:await widget.repo.districts(gov);final i=await widget.repo.indicators();
      final result=await widget.repo.load(StatisticsFilter(year,month,governorate:gov,district:dist,indicator:indicator));
      if(mounted)setState((){governors=g;districts=d;indicators=i;snapshot=result;});""",
        """      final g=await widget.repo.governorates();
      final safeGov=g.contains(gov)?gov:'';
      final d=safeGov.isEmpty?<String>[]:await widget.repo.districts(safeGov);
      final safeDist=d.contains(dist)?dist:'';
      final i=await widget.repo.indicators();
      final safeIndicator=i.contains(indicator)?indicator:'';
      final result=await widget.repo.load(StatisticsFilter(year,month,governorate:safeGov,district:safeDist,indicator:safeIndicator));
      if(mounted)setState((){gov=safeGov;dist=safeDist;indicator=safeIndicator;governors=g;districts=d;indicators=i;snapshot=result;});""",
        "statistics stale filter reset",
    )
    s = rep(
        s,
        "  Widget dropdown(String label,String value,List<String> options,ValueChanged<String> change,{bool enabled=true})=>Padding(padding:const EdgeInsets.only(bottom:10),child:DropdownButtonFormField<String>(key:ValueKey('$label:$value'),value:value,decoration:InputDecoration(labelText:label),isExpanded:true,items:[const DropdownMenuItem(value:'',child:Text('الكل')),for(final s in options.where((x)=>x.isNotEmpty).toSet())DropdownMenuItem(value:s,child:Text(s,overflow:TextOverflow.ellipsis))],onChanged:busy||exporting||!enabled?null:(v){if(v!=null){change(v);reload();}}));",
        """  Widget dropdown(String label,String value,List<String> options,ValueChanged<String> change,{bool enabled=true}){
    final unique=options.where((x)=>x.isNotEmpty).toSet();
    final safeValue=value.isEmpty||unique.contains(value)?value:'';
    return Padding(padding:const EdgeInsets.only(bottom:10),child:DropdownButtonFormField<String>(key:ValueKey('$label:$safeValue:${unique.length}'),value:safeValue,decoration:InputDecoration(labelText:label),isExpanded:true,items:[const DropdownMenuItem(value:'',child:Text('الكل')),for(final s in unique)DropdownMenuItem(value:s,child:Text(s,overflow:TextOverflow.ellipsis))],onChanged:busy||exporting||!enabled?null:(v){if(v!=null){change(v);reload();}}));
  }""",
        "statistics safe dropdown",
    )
    return s


def fix_farmers_page(s):
    return rep(
        s,
        """class _FarmersPageState extends State<FarmersPage>{
  bool busy=false;
  late final Future<List<Map<String,Object?>>> rows=widget.repo.farmers();
  Future<void> exportFarmer(int id) async{
    if(busy)return;setState(()=>busy=true);
    try{
      final saved=await saveSurveyExcel(widget.repo.db,widget.repo.fields,farmerId:id);
      if(mounted)notify(context,saved?'تم حفظ تقرير المزارع':'تم إلغاء الحفظ');
    }on FormatException catch(e){if(mounted)notify(context,e.message);}
    catch(_){if(mounted)notify(context,'تعذر تصدير تقرير المزارع');}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('سجل المزارعين')),
    body:FutureBuilder<List<Map<String,Object?>>>(future:rows,builder:(ctx,s){
      if(s.hasError)return const Center(child:Text('تعذر تحميل المزارعين'));
      if(!s.hasData)return const Center(child:CircularProgressIndicator());""",
        """class _FarmersPageState extends State<FarmersPage>{
  bool busy=false;
  late Future<List<Map<String,Object?>>> rows=widget.repo.farmers();
  void reload()=>setState(()=>rows=widget.repo.farmers());
  Future<void> exportFarmer(int id) async{
    if(busy)return;setState(()=>busy=true);
    try{
      final saved=await saveSurveyExcel(widget.repo.db,widget.repo.fields,farmerId:id);
      if(mounted)notify(context,saved?'تم حفظ تقرير المزارع':'تم إلغاء الحفظ');
    }on FormatException catch(e){if(mounted)notify(context,e.message);}
    catch(_){if(mounted)notify(context,'تعذر تصدير تقرير المزارع');}
    finally{if(mounted)setState(()=>busy=false);}
  }
  @override Widget build(BuildContext context)=>Scaffold(
    appBar:AppBar(title:const Text('سجل المزارعين'),actions:[IconButton(tooltip:'تحديث',onPressed:busy?null:reload,icon:const Icon(Icons.refresh))]),
    body:FutureBuilder<List<Map<String,Object?>>>(future:rows,builder:(ctx,s){
      if(s.hasError)return Center(child:TextButton(onPressed:reload,child:const Text('تعذر تحميل المزارعين — إعادة المحاولة')));
      if(s.connectionState==ConnectionState.waiting&&!s.hasData)return const Center(child:CircularProgressIndicator());""",
        "FarmersPage refresh and retry",
    )


def fix_backup_tests(s):
    anchor = " test('unknown schema rejected',()async{"
    extra = """ test('all 24 maximum-size report attachments fit in a backup',()async{
  final reportId=await db.insert('technical_reports',{'status':'draft'});
  final image=Uint8List(500000);
  for(var i=0;i<24;i++){
   await db.insert('report_attachments',{
    'report_id':reportId,'sort_order':i+1,'file_name':'evidence-\$i.png',
    'mime_type':'image/png','content':image,
   });
  }
  final bytes=await repo.snapshot();
  expect(bytes.length,isLessThanOrEqualTo(maxBackupPayload));
  final decoded=await repo.decode(bytes);
  expect(decoded.tables['report_attachments']!.length,24);
  expect((decoded.tables['report_attachments']!.first['content'] as Uint8List).length,500000);
 });
 test('empty nullable office logo decodes cleanly as null',()async{
  await db.update('office_settings',{'left_logo':Uint8List(0)});
  final decoded=await repo.decode(await repo.snapshot());
  expect(decoded.tables['office_settings']!.single['left_logo'],isNull);
  await repo.preflight(decoded);
  await repo.restore(decoded);
  expect((await db.query('office_settings')).single['left_logo'],isNull);
 });
""".replace(r"\$", "$")
    return rep(s, anchor, extra + anchor, "backup_test capacity insertion")


if __name__ == "__main__":
    edit("assets/report_template.html", fix_report_template)
    edit("native/android/BackupCrypto.kt", fix_backup_crypto)
    edit("native/android/MainActivity.kt", fix_main_activity)
    edit("lib/backup_repository.dart", fix_backup_repo)
    edit("lib/backup_page.dart", fix_backup_page)
    edit("assets/stats_queries.json", fix_stats_queries)
    edit("reference/schema.sql", fix_reference_schema)
    edit("tools/test_statistics.py", fix_statistics_test)
    edit("lib/statistics_pages.dart", fix_statistics_pages)
    edit("lib/main.dart", fix_farmers_page)
    edit("test/backup_test.dart", fix_backup_tests)
    print("v1.0.4 comprehensive fixes applied successfully.")
