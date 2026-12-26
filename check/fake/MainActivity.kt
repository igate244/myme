package app.myme.healthrelay

import android.app.Activity
import android.os.Bundle
import android.widget.TextView

/** 確かめ用：入れてある MYME のふり。受け取ったアドレスを出すだけ */
class MainActivity : Activity() {
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        setContentView(TextView(this).apply { text = "GOT ${intent.dataString}" })
    }
}
