package app.myme.healthrelay

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.widget.RemoteViews
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.UUID

/**
 * スマホのホーム画面に置く MYME のウィジェット（2026-12-26 本人が「全部入り」を選択）。
 *
 * 調子・ToDo・買い物メモ・残高の線。その場で変えられるのは、調子と ToDo の済みだけ。ほかは押すと MYME が開く。
 * 残高は線だけで、金額は出さない（人に見られることがある場所なので。金額はこの端末にも届かない）。
 */
class HomeWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, manager: AppWidgetManager, ids: IntArray) {
        draw(ctx)
        // 30分おき・置いた直後・スマホの立ち上げ直後に来る。続けて来ることがあるので、間をあける
        val last = WidgetStore.triedAt(ctx)
        if (System.currentTimeMillis() - last !in 0..REST_MS) WidgetWorker.enqueue(ctx)
    }

    override fun onAppWidgetOptionsChanged(ctx: Context, manager: AppWidgetManager, id: Int, options: Bundle) = draw(ctx)

    override fun onReceive(ctx: Context, intent: Intent) {
        val today = LocalDate.now()
        val now = System.currentTimeMillis()
        when (intent.action) {
            RATE -> {
                val n = intent.getIntExtra("n", 0)
                if (n !in 1..3) return
                WidgetStore.change(ctx) { s ->
                    // 付けた段階をもう一度押すと消える（MYME と同じ）
                    s.copy(queue = s.queue + WidgetOp(WidgetOp.RATE, now, today.toString(), rating = if (s.ratingNow(today) == n) 0 else n))
                }
            }
            TODO -> {
                val id = intent.getStringExtra("id") ?: return
                WidgetStore.change(ctx) { s ->
                    val row = WidgetTodos.rows(s.todosNow()).find { it.id == id }
                    when {
                        row == null -> s
                        row.doneAt == null -> s.copy(queue = s.queue + WidgetOp(WidgetOp.DONE, now, today.toString(), id, UUID.randomUUID().toString()), justDone = s.justDone + (id to now))
                        else -> s.copy(queue = s.queue + WidgetOp(WidgetOp.UNDO, now, today.toString(), id), justDone = s.justDone - id)
                    }
                }
            }
            REFRESH -> Unit
            else -> {
                super.onReceive(ctx, intent)
                return
            }
        }
        draw(ctx, busy = intent.action == REFRESH)
        WidgetWorker.enqueue(ctx)
    }

    companion object {
        private const val RATE = "app.myme.healthrelay.RATE"
        private const val TODO = "app.myme.healthrelay.TODO"
        private const val REFRESH = "app.myme.healthrelay.REFRESH"
        private const val HOME = "https://myme-c829c.web.app/"
        private const val REST_MS = 5 * 60_000L

        private const val INK = 0xFFECE6DA.toInt()
        private const val SUB = 0xFFC2BAAB.toInt()
        private const val MUTED = 0xFF9A9183.toInt()
        private const val ACCENT = 0xFFE2C39B.toInt()
        private const val DARK = 0xFF1A160F.toInt()
        private const val RED = 0xFFE5786D.toInt()
        private const val IMPORTANT = 0xFFE8875F.toInt()

        private val FACES = intArrayOf(R.id.face1, R.id.face2, R.id.face3)
        private val LABELS = intArrayOf(R.id.label1, R.id.label2, R.id.label3)
        private val MOODS = intArrayOf(R.id.mood1, R.id.mood2, R.id.mood3)

        /** 置いてあるウィジェット全部を、端末にある中身で描き直す（通信はしない） */
        fun draw(ctx: Context, busy: Boolean = false) {
            val manager = AppWidgetManager.getInstance(ctx)
            for (id in manager.getAppWidgetIds(ComponentName(ctx, HomeWidget::class.java))) {
                manager.updateAppWidget(id, views(ctx, manager.getAppWidgetOptions(id), busy))
            }
        }

        fun refresh(ctx: Context) {
            draw(ctx)
            WidgetWorker.enqueue(ctx)
        }

        private fun views(ctx: Context, options: Bundle, busy: Boolean): RemoteViews {
            val state = WidgetStore.load(ctx)
            val paired = Pairing.load(ctx) != null
            val sizes = if (Build.VERSION.SDK_INT >= 31) options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES) else null
            if (Build.VERSION.SDK_INT >= 31 && !sizes.isNullOrEmpty()) {
                return RemoteViews(sizes.distinct().take(16).associateWith { build(ctx, state, paired, it.width.toInt(), it.height.toInt(), busy) })
            }
            // 縦向きの大きさ（前の Android は、幅は小さいほう、高さは大きいほうが縦向き）
            val w = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 320)
            val h = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 300)
            return build(ctx, state, paired, if (w > 0) w else 320, if (h > 0) h else 300, busy)
        }

        fun build(ctx: Context, state: WidgetState, paired: Boolean, width: Int, height: Int, busy: Boolean = false, now: Long = System.currentTimeMillis(), today: LocalDate = LocalDate.now()): RemoteViews {
            val v = RemoteViews(ctx.packageName, R.layout.widget_home)
            v.setTextViewText(R.id.day, "${today.monthValue}/${today.dayOfMonth}（${"日月火水木金土"[today.dayOfWeek.value % 7]}）")
            v.setOnClickPendingIntent(android.R.id.background, open(ctx, ""))
            v.setOnClickPendingIntent(R.id.diary, open(ctx, "?new=diary#/hibi"))
            v.setOnClickPendingIntent(R.id.refresh, send(ctx, REFRESH, "0"))

            // まだ連携していない・一度も読めていない
            if (!paired || state.fetchedAt == 0L) {
                for (id in intArrayOf(R.id.moods, R.id.todos, R.id.memo, R.id.balance)) v.setViewVisibility(id, View.GONE)
                v.setViewVisibility(R.id.header, if (paired && height >= 110) View.VISIBLE else View.GONE)
                v.setViewVisibility(R.id.message, View.VISIBLE)
                val broken = !paired || state.cut
                v.setTextViewText(R.id.message, if (broken) "ここを押して「MYME 中継」を開き、\n連携コードを入れてください" else "読み込み中…\n電波がつながると出ます")
                v.setOnClickPendingIntent(R.id.message, if (broken) openRelay(ctx) else send(ctx, REFRESH, "0"))
                return v
            }

            val lists = WidgetTodos.lists(WidgetTodos.rows(state.todosNow()), today, state.kept(now))
            val ahead = lists.open == 0
            val rows = if (ahead) lists.now + lists.next.take(3) else lists.now
            val memo = state.memo.split("\n").map { it.trim() }.filter { it.isNotEmpty() }.joinToString("、")
            val plan = WidgetPlan.of(width, height, maxOf(1, rows.size), memo.isNotEmpty(), state.line != null, ctx.resources.configuration.fontScale)

            v.setViewVisibility(R.id.header, if (plan.header) View.VISIBLE else View.GONE)
            v.setViewVisibility(R.id.diary, if (plan.labels) View.VISIBLE else View.GONE)
            header(ctx, v, state, lists, rows.size, plan, busy, now)
            mood(ctx, v, state.ratingNow(today), plan.labels)

            v.removeAllViews(R.id.todos)
            if (rows.isEmpty() && plan.rows > 0) {
                val r = RemoteViews(ctx.packageName, R.layout.widget_todo)
                r.setViewVisibility(R.id.check, View.GONE)
                r.setTextViewText(R.id.title, "ToDoはない")
                r.setTextColor(R.id.title, MUTED)
                r.setOnClickPendingIntent(R.id.row, open(ctx, "#/todo"))
                v.addView(R.id.todos, r)
            }
            for (t in rows.take(plan.rows)) v.addView(R.id.todos, todo(ctx, t, today))

            v.setViewVisibility(R.id.memo, if (plan.memo) View.VISIBLE else View.GONE)
            v.setTextViewText(R.id.memo_text, memo)
            v.setOnClickPendingIntent(R.id.memo, open(ctx, "#/todo"))

            v.setViewVisibility(R.id.balance, if (plan.line) View.VISIBLE else View.GONE)
            state.line?.takeIf { plan.line }?.let {
                v.setTextViewText(R.id.balance_label, it.label)
                v.setImageViewBitmap(R.id.balance_line, lineBitmap(it.points))
                v.setOnClickPendingIntent(R.id.balance, open(ctx, "#/money"))
            }
            return v
        }

        private fun header(ctx: Context, v: RemoteViews, state: WidgetState, lists: WidgetTodos.Lists, count: Int, plan: WidgetPlan, busy: Boolean, now: Long) {
            val old = now - state.fetchedAt > 2 * 60 * 60_000L
            val hidden = if (lists.open > 0) count - plan.rows else 0
            val text = when {
                state.cut -> "連携が切れている。押して入れ直す"
                busy -> "読んでいる…"
                old -> "${stamp(state.fetchedAt, now)}の中身"
                state.queue.isNotEmpty() && now - state.queue.first().at > 60_000L -> "まだ送れていない"
                hidden > 0 -> "ほか${hidden}件"
                lists.open == 0 -> "今日の分はない"
                else -> ""
            }
            v.setTextViewText(R.id.state, text)
            v.setTextColor(R.id.state, if (state.cut) RED else MUTED)
            if (state.cut) v.setOnClickPendingIntent(R.id.state, openRelay(ctx))
        }

        private fun stamp(at: Long, now: Long): String {
            val zone = ZoneId.systemDefault()
            val t = Instant.ofEpochMilli(at).atZone(zone)
            val same = t.toLocalDate() == Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
            return t.format(DateTimeFormatter.ofPattern(if (same) "H:mm" else "M/d H:mm"))
        }

        private fun mood(ctx: Context, v: RemoteViews, rating: Int, labels: Boolean) {
            for (i in 0..2) {
                val on = rating == i + 1
                val color = if (on) DARK else SUB
                v.setInt(MOODS[i], "setBackgroundResource", if (on) R.drawable.w_pill_on else R.drawable.w_pill)
                v.setInt(FACES[i], "setColorFilter", color)
                v.setTextColor(LABELS[i], color)
                v.setViewVisibility(LABELS[i], if (labels) View.VISIBLE else View.GONE)
                v.setContentDescription(MOODS[i], "調子：" + arrayOf("いまいち", "ふつう", "いい")[i] + if (on) "（付けてある）" else "")
                v.setOnClickPendingIntent(MOODS[i], send(ctx, RATE, "${i + 1}") { putExtra("n", i + 1) })
            }
        }

        private fun todo(ctx: Context, t: WidgetTodos.Row, today: LocalDate): RemoteViews {
            val r = RemoteViews(ctx.packageName, R.layout.widget_todo)
            val done = t.doneAt != null
            r.setImageViewResource(R.id.check, if (done) R.drawable.w_done else R.drawable.w_open)
            r.setContentDescription(R.id.check, if (done) "${t.title}をまだにする" else "${t.title}を済みにする")
            r.setTextViewText(R.id.title, if (t.important && !done) "！${t.title}" else t.title)
            r.setTextColor(R.id.title, if (done) MUTED else if (t.important) IMPORTANT else INK)
            r.setInt(R.id.title, "setPaintFlags", Paint.ANTI_ALIAS_FLAG or if (done) Paint.STRIKE_THRU_TEXT_FLAG else 0)
            r.setTextViewText(R.id.due, t.due?.let { WidgetTodos.dueLabel(it, today) } ?: "")
            r.setTextColor(R.id.due, if (!done && t.due != null && t.due < today.toString()) RED else if (!done && t.due == today.toString()) ACCENT else SUB)
            r.setOnClickPendingIntent(R.id.check, send(ctx, TODO, t.id) { putExtra("id", t.id) })
            r.setOnClickPendingIntent(R.id.row, open(ctx, "#/todo"))
            return r
        }

        /** 1年の残高の線。形だけ（目もりも金額も無い） */
        private fun lineBitmap(points: List<Pair<Float, Float>>): Bitmap {
            val (w, h) = 640 to 112
            val pad = 12f
            val bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            fun x(p: Pair<Float, Float>) = pad + p.first / 1000f * (w - pad * 2)
            fun y(p: Pair<Float, Float>) = pad + (1 - p.second / 1000f) * (h - pad * 2)
            val line = Path()
            points.forEachIndexed { i, p -> if (i == 0) line.moveTo(x(p), y(p)) else line.lineTo(x(p), y(p)) }
            val area = Path(line).apply { lineTo(x(points.last()), h.toFloat()); lineTo(x(points.first()), h.toFloat()); close() }
            val paint = Paint(Paint.ANTI_ALIAS_FLAG)
            paint.color = INK
            paint.alpha = 26
            canvas.drawPath(area, paint)
            paint.alpha = 255
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = 5f
            paint.strokeJoin = Paint.Join.ROUND
            paint.strokeCap = Paint.Cap.ROUND
            canvas.drawPath(line, paint)
            paint.style = Paint.Style.FILL
            paint.color = ACCENT
            canvas.drawCircle(x(points.last()), y(points.last()), 10f, paint)
            return bitmap
        }

        private const val FLAGS = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

        /** MYME を開く。入れてあるアプリが、このアドレスを受け取る */
        private fun open(ctx: Context, path: String): PendingIntent =
            PendingIntent.getActivity(ctx, 0, Intent(Intent.ACTION_VIEW, Uri.parse(HOME + path)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FLAGS)

        private fun openRelay(ctx: Context): PendingIntent =
            PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FLAGS)

        /** 自分あての知らせ。key ごとに別のものにする */
        private fun send(ctx: Context, action: String, key: String, more: Intent.() -> Unit = {}): PendingIntent =
            PendingIntent.getBroadcast(ctx, 0, Intent(ctx, HomeWidget::class.java).setAction(action).setData(Uri.fromParts("myme", key, null)).apply(more), FLAGS)
    }
}
