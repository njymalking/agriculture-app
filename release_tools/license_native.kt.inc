        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "agriculture_field/license").setMethodCallHandler { call, result ->
            if(call.method!="deviceCode"){result.notImplemented();return@setMethodCallHandler}
            try{
                val id=android.provider.Settings.Secure.getString(contentResolver,android.provider.Settings.Secure.ANDROID_ID) ?: error("No device ID")
                require(id.isNotBlank())
                val digest=java.security.MessageDigest.getInstance("SHA-256").digest(("agri-license-v1:"+packageName+":"+id).toByteArray(Charsets.UTF_8))
                result.success(digest.joinToString(""){ "%02x".format(it.toInt() and 255) })
            }catch(e:Exception){result.error("DEVICE_CODE_FAILED","Cannot derive device code",null)}
        }
