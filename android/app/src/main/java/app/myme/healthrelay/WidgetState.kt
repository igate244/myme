package app.myme.healthrelay

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

/** ウィジェットで押したこと。電波が無ければ端末に置いておき、つながったら順に送る */
data class WidgetOp(val kind: String, val at: Long, val date: String, val id: String = "", val nextId: String = "", val rating: Int = 0) {
    fun toJson(): JSONObject = JSONObject().put("kind", kind).put("at", at).put("date", date).put("id", id).put("nextId", nextId).put("rating", rating)

    companion object {
        const val RATE = "rate"
        const val DONE = "done"
        const val UNDO = "undo"
        fun of(j: JSONObject) = WidgetOp(j.getString("kind"), j.getLong("at"), j.getString("date"), j.optString("id"), j.optString("nextId"), j.optInt("rating"))
    }
}

/** 残高の線。金額は入っていない（MYME が、0〜1000 の形だけに直して置く） */
data class WidgetLine(val label: String, val points: List<Pair<Float, Float>>)

/** 前に読めた中身と、まだ送っていない分。端末の中だけに置く */
data class WidgetState(
    val todos: JSONArray = JSONArray(),
    val ratingDate: String = "",
    val rating: Int = 0,
    val memo: String = "",
    val line: WidgetLine? = null,
    /** 最後に読めた時刻（0 は、まだ一度も読めていない） */
    val fetchedAt: Long = 0,
    /** 連携が切れている（連携コードの入れ直しが要る） */
    val cut: Boolean = false,
    val queue: List<WidgetOp> = emptyList(),
    /** ここで済みにしたもの → 時刻。しばらく線を引いて残す（押しまちがえても戻せる） */
    val justDone: Map<String, Long> = emptyMap(),
) {
    /** 読めた中身に、まだ送っていない分を重ねたもの */
    fun todosNow(): JSONArray = queue.fold(todos) { list, op -> applyTodo(list, op) ?: list }

    fun ratingNow(today: LocalDate): Int {
        val t = today.toString()
        return queue.lastOrNull { it.kind == WidgetOp.RATE && it.date == t }?.rating ?: if (ratingDate == t) rating else 0
    }

    fun kept(now: Long): Set<String> = justDone.filterValues { now - it < KEEP_MS }.keys

    fun toJson(): JSONObject = JSONObject()
        .put("todos", todos).put("ratingDate", ratingDate).put("rating", rating).put("memo", memo)
        .put("line", line?.let { l -> JSONObject().put("label", l.label).put("points", JSONArray(l.points.flatMap { listOf(it.first.toDouble(), it.second.toDouble()) })) })
        .put("fetchedAt", fetchedAt).put("cut", cut)
        .put("queue", JSONArray(queue.map { it.toJson() }))
        .put("justDone", JSONObject(justDone))

    companion object {
        const val KEEP_MS = 10 * 60_000L

        fun of(text: String?): WidgetState = try {
            val j = JSONObject(text ?: "{}")
            val q = j.optJSONArray("queue") ?: JSONArray()
            val d = j.optJSONObject("justDone") ?: JSONObject()
            WidgetState(
                j.optJSONArray("todos") ?: JSONArray(), j.optString("ratingDate"), j.optInt("rating"), j.optString("memo"),
                j.optJSONObject("line")?.let { line(it.optString("label"), it.optJSONArray("points")?.let { p -> (0 until p.length()).map { i -> p.getDouble(i) } }) },
                j.optLong("fetchedAt"), j.optBoolean("cut"),
                (0 until q.length()).map { WidgetOp.of(q.getJSONObject(it)) },
                d.keys().asSequence().associateWith { d.getLong(it) },
            )
        } catch (e: Exception) {
            WidgetState()
        }

        fun line(label: String, flat: List<Double>?): WidgetLine? {
            if (flat == null || flat.size < 4 || flat.size % 2 != 0 || flat.any { it.isNaN() }) return null
            return WidgetLine(label, flat.chunked(2).map { it[0].coerceIn(0.0, 1000.0).toFloat() to it[1].coerceIn(0.0, 1000.0).toFloat() })
        }

        fun applyTodo(list: JSONArray, op: WidgetOp): JSONArray? = when (op.kind) {
            WidgetOp.DONE -> WidgetTodos.complete(list, op.id, LocalDate.parse(op.date), op.nextId, op.at)
            WidgetOp.UNDO -> WidgetTodos.uncomplete(list, op.id)
            else -> null
        }
    }
}
