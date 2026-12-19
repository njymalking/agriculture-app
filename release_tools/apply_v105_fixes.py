"""Production v1.0.5 polish: complete Arabic RTL in HTML/PDF/Word reports, Android print progress UX, dark-olive theme, and global Flutter error boundary."""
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


def fix_report_template_rtl(s):
    s = rep(
        s,
        "body{margin:0;background:#ddd;font-family:Calibri,'Noto Sans Arabic','Noto Naskh Arabic',Arial,sans-serif;color:#111}",
        "html,body{direction:rtl;unicode-bidi:embed}body{margin:0;background:#ddd;font-family:Calibri,'Noto Sans Arabic','Noto Naskh Arabic',Arial,sans-serif;color:#111;direction:rtl;unicode-bidi:embed}",
        "html/body rtl CSS",
    )
    s = rep(
        s,
        ".page{width:210mm;height:296mm;padding:5mm;margin:0 auto 5mm;background:white;break-after:page;page-break-after:always}",
        ".page{width:210mm;height:296mm;padding:5mm;margin:0 auto 5mm;background:white;direction:rtl;break-after:page;page-break-after:always}",
        "page rtl CSS",
    )
    s = rep(
        s,
        ".frame{border:3px double #222;height:100%;padding:3mm 4mm;position:relative;display:flex;flex-direction:column;gap:2mm}",
        ".frame{border:3px double #222;height:100%;padding:3mm 4mm;position:relative;display:flex;flex-direction:column;gap:2mm;direction:rtl}",
        "frame rtl CSS",
    )
    s = rep(
        s,
        ".header .headtext{font-size:12px;font-weight:bold;line-height:1.3;white-space:pre-wrap;overflow-wrap:anywhere}",
        ".header .headtext{font-size:12px;font-weight:bold;line-height:1.3;white-space:pre-wrap;overflow-wrap:anywhere;direction:rtl;unicode-bidi:plaintext;text-align:center}",
        "headtext rtl CSS",
    )
    s = rep(
        s,
        "td,th{border:1px solid #111;padding:1mm;text-align:center;vertical-align:middle;white-space:pre-wrap;overflow-wrap:anywhere}",
        "td,th{border:1px solid #111;padding:1mm;text-align:center;vertical-align:middle;white-space:pre-wrap;overflow-wrap:anywhere;direction:rtl;unicode-bidi:plaintext}",
        "td,th rtl CSS",
    )
    s = rep(
        s,
        "td.desc{text-align:right;vertical-align:top}",
        "td.desc{text-align:right;vertical-align:top;direction:rtl;unicode-bidi:plaintext}td.rtl-text{text-align:right;vertical-align:top;direction:rtl;unicode-bidi:plaintext}",
        "td.desc & td.rtl-text CSS",
    )
    s = rep(
        s,
        ".caption{font-size:11px;line-height:1.3;overflow-wrap:anywhere;white-space:pre-wrap}",
        ".caption{font-size:11px;line-height:1.3;overflow-wrap:anywhere;white-space:pre-wrap;direction:rtl;unicode-bidi:plaintext;text-align:center}",
        "caption rtl CSS",
    )
    s = rep(
        s,
        ".footer{margin-top:auto;direction:rtl;text-align:left;font-size:11px;padding-top:2mm}",
        ".footer{margin-top:auto;direction:rtl;unicode-bidi:plaintext;text-align:right;font-size:11px;padding-top:2mm}",
        "footer rtl CSS",
    )
    s = rep(
        s,
        ".continuation{font-size:15px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere; border:1px solid #aaa;padding:3mm}",
        ".continuation{font-size:15px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid #aaa;padding:3mm;direction:rtl;unicode-bidi:plaintext;text-align:right}.beneficiary-name{direction:rtl;unicode-bidi:plaintext;text-align:right}",
        "continuation & beneficiary-name rtl CSS",
    )
    s = rep(
        s,
        "const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};",
        "const el=(tag,cls,text)=>{const e=document.createElement(tag);e.setAttribute('dir','rtl');if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};",
        "el() dir=rtl",
    )
    s = rep(
        s,
        "for(const [k,n] of [['indicator',85],['unit',25],['achieved',32],['executor',80]])cell(a,'td',first(k,n));",
        "for(const [k,n] of [['indicator',85],['unit',25],['achieved',32],['executor',80]])cell(a,'td',first(k,n),1,1,(k==='indicator'||k==='executor')?'rtl-text':'');",
        "indicator/executor rtl-text class",
    )
    s = rep(
        s,
        "for(const [k,n] of [['director_role',65],['coordinator_role',42],['association_role',42],['challenges',60],['outcomes',105]])cell(a,'td',first(k,n));",
        "for(const [k,n] of [['director_role',65],['coordinator_role',42],['association_role',42],['challenges',60],['outcomes',105]])cell(a,'td',first(k,n),1,1,'rtl-text');",
        "roles/challenges/outcomes rtl-text class",
    )
    s = rep(
        s,
        "function first(k,n){const raw=str(v[k]);const [a,b]=split(raw,n,n>200?6:n>70?3:2);if(b)textExtras.push({label:labels[k],text:b});return a+(b?' … (يتبع)':'')}",
        "function first(k,n){const raw=str(v[k]);const [a,b]=split(raw,Math.max(n,90),n>200?6:n>70?3:2);if(b)textExtras.push({label:labels[k],text:b});return a+(b?' … (يتبع)':'')}",
        "preserve normal PDF table cell content before continuation",
    )
    s = rep(
        s,
        "async function renderReport(p,people){",
        "async function renderReport(p,people,reportNumber){",
        "PDF report sequence argument",
    )
    s = rep(
        s,
        "const v=p.values||{}, images=p.images||[], textExtras=[], captionExtras=[];",
        "const v=p.values||{}, images=p.images||[], textExtras=[], captionExtras=[];\\nconst reportTitle='التقرير الفني — '+reportNumber+' • رقم السجل: '+(v.id===undefined||v.id===null?'غير محدد':str(v.id));",
        "PDF report identity",
    )
    s = rep(
        s,
        "function page(withHeader=false){const outer=el('section','page'),f=el('div','frame');outer.append(f);root.append(outer);if(withHeader){const h=el('header','header');for(const k of ['right','center','left']){const c=el('div'),l=el('div','logo');if(validImage(v[k+'_logo']))l.append(image(v[k+'_logo'],'شعار '+k));if(l.children.length)c.append(l);if(k!=='center')c.append(el('div','headtext',heads[k]));h.append(c)}if(h.textContent.trim()||h.querySelector('img'))f.append(h)}else f.append(el('div','title','التقرير الفني — متابعة'));if(v.status!=='approved')f.append(el('div','draft','مسودة — غير معتمدة'));return f}",
        "function page(withHeader=false){const outer=el('section','page'),f=el('div','frame');outer.append(f);root.append(outer);if(withHeader){const h=el('header','header');for(const k of ['right','center','left']){const c=el('div'),l=el('div','logo');if(validImage(v[k+'_logo']))l.append(image(v[k+'_logo'],'شعار '+k));if(l.children.length)c.append(l);if(k==='center')c.append(el('div','headtext','بسم الله الرحمن الرحيم'));else c.append(el('div','headtext',heads[k]));h.append(c)}f.append(h);f.append(el('div','title',reportTitle));}else f.append(el('div','title',reportTitle+' — متابعة'));if(v.status!=='approved')f.append(el('div','draft','مسودة — غير معتمدة'));return f}",
        "PDF standard header and continuation title",
    )
    s = rep(
        s,
        "for(const p of reports)await renderReport(p,Array.isArray(p.beneficiary_names)?p.beneficiary_names:legacyPeople);",
        "for(let i=0;i<reports.length;i++){const p=reports[i];await renderReport(p,Array.isArray(p.beneficiary_names)?p.beneficiary_names:legacyPeople,i+1);}",
        "PDF sequential report numbering",
    )
    return s


def fix_main_activity_print_ux(s):
    s = rep(
        s,
        "import android.widget.Toast",
        """import android.content.res.ColorStateList
import android.graphics.Color
import android.view.Gravity
import android.view.View
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast""",
        "ReportPrintActivity UI imports",
    )
    old_block = """            val view=WebView(this); web=view
            val print=Button(this).apply { text="طباعة / حفظ PDF"; isEnabled=false }
            val close=Button(this).apply { text="رجوع"; setOnClickListener { finish() } }
            val bar=LinearLayout(this).apply { orientation=LinearLayout.HORIZONTAL; addView(close,LinearLayout.LayoutParams(0,-2,1f)); addView(print,LinearLayout.LayoutParams(0,-2,2f)) }
            setContentView(LinearLayout(this).apply { orientation=LinearLayout.VERTICAL; addView(bar); addView(view,LinearLayout.LayoutParams(-1,0,1f)) })
            // Render the already-validated local HTML directly. The previous custom HTTPS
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
            }"""

    new_block = """            val dp = { v: Int -> (v * resources.displayMetrics.density).toInt() }
            val view=WebView(this); web=view
            val progress=ProgressBar(this,null,android.R.attr.progressBarStyleHorizontal).apply {
                isIndeterminate=true
                indeterminateTintList=ColorStateList.valueOf(Color.parseColor("#478653"))
            }
            val errorBanner=TextView(this).apply {
                visibility=View.GONE
                setBackgroundColor(Color.parseColor("#7F1D1D"))
                setTextColor(Color.WHITE)
                setPadding(dp(12),dp(8),dp(12),dp(8))
                gravity=Gravity.RIGHT
                textDirection=View.TEXT_DIRECTION_RTL
                text="تعذر تجهيز التقرير للطباعة. راجع طول النصوص أو جودة الصور."
            }
            val print=Button(this).apply {
                text="جاري التجهيز..."
                isEnabled=false
                isAllCaps=false
                setBackgroundColor(Color.parseColor("#354A3B"))
                setTextColor(Color.parseColor("#B8C7BA"))
            }
            val close=Button(this).apply {
                text="رجوع"
                isAllCaps=false
                setBackgroundColor(Color.parseColor("#263327"))
                setTextColor(Color.parseColor("#EDF2ED"))
                setOnClickListener { finish() }
            }
            val bar=LinearLayout(this).apply {
                orientation=LinearLayout.HORIZONTAL
                layoutDirection=View.LAYOUT_DIRECTION_RTL
                setBackgroundColor(Color.parseColor("#19241A"))
                setPadding(dp(8),dp(8),dp(8),dp(8))
                addView(close,LinearLayout.LayoutParams(0,-2,1f).apply { marginStart=dp(4); marginEnd=dp(4) })
                addView(print,LinearLayout.LayoutParams(0,-2,2f).apply { marginStart=dp(4); marginEnd=dp(4) })
            }
            setContentView(LinearLayout(this).apply {
                orientation=LinearLayout.VERTICAL
                setBackgroundColor(Color.parseColor("#0E120E"))
                addView(bar)
                addView(progress,LinearLayout.LayoutParams(-1,dp(4)))
                addView(errorBanner,LinearLayout.LayoutParams(-1,-2))
                addView(view,LinearLayout.LayoutParams(-1,0,1f))
            })
            // Render the already-validated local HTML directly.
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
                        if(clean=="READY"){
                            progress.visibility=View.GONE
                            errorBanner.visibility=View.GONE
                            print.isEnabled=true
                            print.text="طباعة / حفظ PDF"
                            print.setBackgroundColor(Color.parseColor("#245B3D"))
                            print.setTextColor(Color.WHITE)
                        }
                        else if(clean.startsWith("ERR:") || left<=0){
                            progress.visibility=View.GONE
                            errorBanner.visibility=View.VISIBLE
                            print.isEnabled=false
                            print.text="تعذر التجهيز"
                            Toast.makeText(this@ReportPrintActivity,"تعذر تجهيز التقرير أو إحدى الصور للطباعة",Toast.LENGTH_LONG).show()
                        }
                        else v.postDelayed({check(left-1)},200)
                    }}
                    check(150)
                }
            }"""
    return rep(s, old_block, new_block, "ReportPrintActivity UX upgrade")


def fix_main_dart(s):
    s = rep(
        s,
        "import 'package:flutter/material.dart';",
        "import 'dart:ui';\nimport 'package:flutter/material.dart';",
        "main.dart dart:ui import",
    )
    s = rep(
        s,
        "void main() { WidgetsFlutterBinding.ensureInitialized(); runApp(const AgricultureApp()); }",
        """void main() {
  WidgetsFlutterBinding.ensureInitialized();
  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    debugPrint('FlutterError: ${details.exceptionAsString()}');
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    debugPrint('UncaughtPlatformError: $error');
    return true;
  };
  ErrorWidget.builder = (details) => Material(
    color: const Color(0xff0e120e),
    child: Directionality(
      textDirection: TextDirection.rtl,
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              color: const Color(0xff171b17),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: const Color(0xff2c3a2d)),
            ),
            child: const Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.error_outline, color: Color(0xffef9a9a), size: 42),
                SizedBox(height: 12),
                Text(
                  'حدث خطأ غير متوقع في هذه الشاشة',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.bold),
                ),
                SizedBox(height: 8),
                Text(
                  'يرجى الرجوع أو تحديث الصفحة. بياناتك المحفوظة آمنة.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white70, fontSize: 13),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
  runApp(const AgricultureApp());
}""",
        "main() global error boundary",
    )
    old_theme = """themeMode:ThemeMode.system,
darkTheme:ThemeData(
  useMaterial3:true,
  colorScheme:ColorScheme.fromSeed(
    seedColor:const Color(0xff478653),
    brightness:Brightness.dark,
  ),
  inputDecorationTheme:InputDecorationTheme(
    border:OutlineInputBorder(borderRadius:BorderRadius.circular(14)),
    filled:true,
    contentPadding:const EdgeInsets.symmetric(horizontal:16,vertical:14),
  ),
),"""

    new_theme = """themeMode:ThemeMode.dark,
darkTheme:ThemeData(
  useMaterial3:true,
  brightness:Brightness.dark,
  scaffoldBackgroundColor:const Color(0xff0e120e),
  cardColor:const Color(0xff171b17),
  colorScheme:ColorScheme.fromSeed(
    seedColor:const Color(0xff245b3d),
    brightness:Brightness.dark,
    surface:const Color(0xff171b17),
    primary:const Color(0xff2e7d4f),
    onPrimary:Colors.white,
    primaryContainer:const Color(0xff19241a),
    onPrimaryContainer:const Color(0xffc9e4cd),
  ),
  appBarTheme:const AppBarTheme(
    backgroundColor:Color(0xff121712),
    foregroundColor:Color(0xffedf2ed),
    elevation:0,
    scrolledUnderElevation:0,
  ),
  cardTheme:CardThemeData(
    color:const Color(0xff171b17),
    elevation:0,
    shape:RoundedRectangleBorder(
      borderRadius:BorderRadius.circular(18),
      side:const BorderSide(color:Color(0xff242e25)),
    ),
  ),
  filledButtonTheme:FilledButtonThemeData(
    style:FilledButton.styleFrom(
      backgroundColor:const Color(0xff245b3d),
      foregroundColor:Colors.white,
      shape:RoundedRectangleBorder(borderRadius:BorderRadius.circular(14)),
      padding:const EdgeInsets.symmetric(horizontal:20,vertical:14),
    ),
  ),
  inputDecorationTheme:InputDecorationTheme(
    border:OutlineInputBorder(
      borderRadius:BorderRadius.circular(14),
      borderSide:const BorderSide(color:Color(0xff2b382c)),
    ),
    enabledBorder:OutlineInputBorder(
      borderRadius:BorderRadius.circular(14),
      borderSide:const BorderSide(color:Color(0xff2b382c)),
    ),
    focusedBorder:OutlineInputBorder(
      borderRadius:BorderRadius.circular(14),
      borderSide:const BorderSide(color:Color(0xff478653),width:1.5),
    ),
    filled:true,
    fillColor:const Color(0xff171b17),
    contentPadding:const EdgeInsets.symmetric(horizontal:16,vertical:14),
  ),
),"""
    s = rep(s, old_theme, new_theme, "main.dart dark forest olive theme")
    return s


def fix_backup_restore_bytes(s):
    old = """  static Future<Uint8List?> open(String password)=>channel.invokeMethod<Uint8List>('open',{'password':password});"""
    new = """  static Future<Uint8List?> open(String password) async {
    final bytes = await channel.invokeMethod<Uint8List>('open', {'password': password});
    // StandardMessageCodec may return an unmodifiable typed-data view.
    // Restore wipes this buffer after decoding, so always return owned mutable bytes.
    return bytes == null ? null : Uint8List.fromList(bytes);
  }"""
    return rep(s, old, new, "mutable decrypted backup bytes")


if __name__ == "__main__":
    edit("assets/report_template.html", fix_report_template_rtl)
    edit("native/android/MainActivity.kt", fix_main_activity_print_ux)
    edit("lib/main.dart", fix_main_dart)
    edit("lib/backup_repository.dart", fix_backup_restore_bytes)
    print("v1.0.5 RTL, print UX, dark olive theme, error boundary, and mutable backup restore bytes fixes applied cleanly.")
