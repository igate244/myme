package app.myme.healthrelay

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews

/**
 * ホーム画面に置く、日記だけの小さいウィジェット（2026-12-26 本人「日記だけの省スペースのやつにして」）。
 *
 * 高さ1段。押すと MYME の今日の日記を書く画面が開く。横に「話す」と「写真」。狭くすると「書く」だけになる。
 * ただの入口なので、記録は読まないし、日記の中身も出さない（通信も連携コードも要らない）。
 */
class DiaryWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) manager.updateAppWidget(id, views(ctx, manager.getAppWidgetOptions(id)))
    }

    override fun onAppWidgetOptionsChanged(ctx: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
        manager.updateAppWidget(id, views(ctx, options))

    private fun views(ctx: Context, options: Bundle): RemoteViews {
        val app = mymeApp(ctx)
        if (Build.VERSION.SDK_INT >= 31) {
            @Suppress("DEPRECATION")
            val sizes = options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES)
            if (!sizes.isNullOrEmpty()) return RemoteViews(sizes.distinct().take(16).associateWith { build(ctx, it.width, app) })
        }
        val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
        return build(ctx, if (width > 0) width.toFloat() else 180f, app)
    }

    private fun build(ctx: Context, width: Float, app: ComponentName?): RemoteViews {
        val font = maxOf(1f, ctx.resources.configuration.fontScale)
        val three = width >= 135 + 29 * font // 「書く・話す・写真」が並ぶ幅
        val room = width - 10 - if (three) 94 else 0 // 「書く」のボタンの幅
        val v = RemoteViews(ctx.packageName, R.layout.widget_diary)
        v.setViewVisibility(R.id.voice, if (three) View.VISIBLE else View.GONE)
        v.setViewVisibility(R.id.photo, if (three) View.VISIBLE else View.GONE)
        v.setTextViewText(R.id.label, if (room >= 45 + 72 * font) "日記を書く" else "書く")
        v.setViewVisibility(R.id.label, if (room >= 31 + 29 * font) View.VISIBLE else View.GONE)
        v.setOnClickPendingIntent(android.R.id.background, open(ctx, "diary", app))
        v.setOnClickPendingIntent(R.id.write, open(ctx, "diary", app))
        v.setOnClickPendingIntent(R.id.voice, open(ctx, "voice", app))
        v.setOnClickPendingIntent(R.id.photo, open(ctx, "photo", app))
        return v
    }

    private fun page(what: String): Uri = Uri.parse("https://myme-c829c.web.app/?new=$what#/hibi")

    /** スマホに入れてある MYME（Chrome が作ったアプリ）。無ければ null で、ブラウザで開く */
    private fun mymeApp(ctx: Context): ComponentName? =
        ctx.packageManager.queryIntentActivities(Intent(Intent.ACTION_VIEW, page("diary")).addCategory(Intent.CATEGORY_BROWSABLE), PackageManager.MATCH_ALL)
            .map { it.activityInfo }
            .firstOrNull { it.packageName.startsWith("org.chromium.webapk.") && it.exported }
            ?.let { ComponentName(it.packageName, it.name) }

    private fun open(ctx: Context, what: String, app: ComponentName?): PendingIntent =
        PendingIntent.getActivity(
            ctx,
            0,
            Intent(Intent.ACTION_VIEW, page(what)).addCategory(Intent.CATEGORY_BROWSABLE)
                .setComponent(app)
                // 2回目からも、前に見ていた画面に戻るだけにせず、必ず書く画面から始める
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or if (app != null) Intent.FLAG_ACTIVITY_CLEAR_TASK else 0),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
}
