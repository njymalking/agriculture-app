        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "agriculture_field/docx").setMethodCallHandler { call, result ->
            if(call.method!="saveDocx"){result.notImplemented();return@setMethodCallHandler}
            if(exportResult!=null||backupResult!=null){result.error("BUSY","Operation pending",null);return@setMethodCallHandler}
            try{
                val parts=call.argument<Map<String,ByteArray>>("parts") ?: error("Missing document")
                val required=setOf("[Content_Types].xml","_rels/.rels","word/document.xml","word/_rels/document.xml.rels")
                val allowed=required+"word/styles.xml"
                require(parts.keys.containsAll(required) && parts.keys.any { it.matches(Regex("word/header[0-9]+\\.xml")) })
                require(parts.keys.all {
                    it in allowed ||
                    it.matches(Regex("word/media/image[0-9]+\\.(png|jpg)")) ||
                    it.matches(Regex("word/header[0-9]+\\.xml")) ||
                    it.matches(Regex("word/_rels/header[0-9]+\\.xml\\.rels"))
                })
                require(parts.size<=3000 && parts.values.sumOf{it.size.toLong()}<=20_000_000L)
                val name=call.argument<String>("name") ?: error("Missing name")
                require(name.matches(Regex("agriculture_reports_[0-9]+\\.docx")))
                exportResult=result;docxParts=parts
                startActivityForResult(Intent(Intent.ACTION_CREATE_DOCUMENT).apply{addCategory(Intent.CATEGORY_OPENABLE);type="application/vnd.openxmlformats-officedocument.wordprocessingml.document";putExtra(Intent.EXTRA_TITLE,name)},exportRequest)
            }catch(e:Exception){exportResult=null;docxParts=null;result.error("DOCX_FAILED","Unable to start Word export",null)}
        }
