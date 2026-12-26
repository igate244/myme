package app.myme.healthrelay

import android.app.Activity
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.Gravity
import android.widget.FrameLayout

/** 確かめ用：本物のウィジェットの置き場（公開するアプリには入らない） */
class HostActivity : Activity() {
    private lateinit var host: AppWidgetHost
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        host = AppWidgetHost(this, 7)
        val m = AppWidgetManager.getInstance(this)
        val p = getSharedPreferences("check", 0)
        var id = p.getInt("id", 0)
        if (id == 0 || m.getAppWidgetInfo(id) == null) {
            id = host.allocateAppWidgetId()
            android.util.Log.i("CHECK", "bind " + m.bindAppWidgetIdIfAllowed(id, ComponentName(this, DiaryWidget::class.java)))
            p.edit().putInt("id", id).commit()
        }
        val w = intent.getIntExtra("w", 360)
        val h = intent.getIntExtra("h", 380)
        val root = FrameLayout(this)
        root.background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(0xFF4A6070.toInt(), 0xFFB08A6A.toInt()))
        val v = host.createView(applicationContext, id, m.getAppWidgetInfo(id))
        v.setPadding(0, 0, 0, 0)
        val d = resources.displayMetrics.density
        root.addView(v, FrameLayout.LayoutParams((w * d).toInt(), (h * d).toInt(), Gravity.CENTER))
        setContentView(root)
        if (Build.VERSION.SDK_INT >= 31) v.updateAppWidgetSize(Bundle(), listOf(SizeF(w.toFloat(), h.toFloat())))
        else @Suppress("DEPRECATION") v.updateAppWidgetSize(null, w, h, w, h)
    }
    override fun onStart() { super.onStart(); host.startListening() }
    override fun onStop() { super.onStop(); host.stopListening() }
}
