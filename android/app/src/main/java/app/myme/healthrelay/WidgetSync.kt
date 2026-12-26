package app.myme.healthrelay

import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.time.LocalDate

/** クラウドの文書1つ。fields が null なら、まだ無い */
data class RemoteDoc(val fields: JSONObject?, val updateTime: String?)

/** 読み書きの相手（本物は FirestoreClient、確かめるときは作りもの） */
interface WidgetRemote {
    fun read(paths: List<String>): Map<String, RemoteDoc>

    /** 読んだときから変わっていなければ書く（fields が null なら消す）。変わっていたら何も書かずに false */
    fun write(path: String, fields: JSONObject?, seen: RemoteDoc): Boolean
}

/**
 * 押した分を送って、今の中身を読む。
 *
 * ToDo は1つの文書に全部入っているので、読んだときから変わっていないときだけ書く。MYME で直した直後なら、読み直してからもう一度直す。
 * 書くのは調子と ToDo の済みだけ。同じものを2回送っても、結果は変わらない。
 */
object WidgetSync {
    private const val TODOS = "settings/todos"
    private const val MEMO = "settings/shopMemo"
    private const val LINE = "settings/widget"
    private const val TRIES = 6

    private fun ratingPath(date: String) = "bodyRatings/$date"
    private fun int(v: Long) = JSONObject().put("integerValue", v.toString())
    private fun num(v: JSONObject?): Double? = (v?.opt("integerValue") ?: v?.opt("doubleValue"))?.toString()?.toDoubleOrNull()
    private fun value(d: RemoteDoc?): JSONObject? = d?.fields?.optJSONObject("value")
    private fun array(v: JSONObject?): JSONArray? = v?.optJSONObject("arrayValue")?.let { it.optJSONArray("values") ?: JSONArray() }
    private fun map(v: JSONObject?): JSONObject? = v?.optJSONObject("mapValue")?.optJSONObject("fields")

    private fun sendTodos(remote: WidgetRemote, ops: List<WidgetOp>) {
        repeat(TRIES) {
            val doc = remote.read(listOf(TODOS)).getValue(TODOS)
            val now = array(value(doc)) ?: return // ToDo がまだ1つも無い
            var next: JSONArray = now
            for (op in ops) next = WidgetState.applyTodo(next, op) ?: next
            if (next === now) return
            val fields = JSONObject(doc.fields.toString()).put("value", JSONObject().put("arrayValue", JSONObject().put("values", next)))
            if (remote.write(TODOS, fields, doc)) return
        }
        throw IOException("ToDo がほかで書きかわり続けている")
    }

    private fun sendRating(remote: WidgetRemote, op: WidgetOp) {
        val path = ratingPath(op.date)
        repeat(TRIES) {
            val doc = remote.read(listOf(path)).getValue(path)
            // あとから MYME で付け直していたら、そちらを残す
            if ((num(doc.fields?.optJSONObject("updatedAt")) ?: 0.0) > op.at) return
            if (op.rating == 0 && doc.fields == null) return
            val fields = if (op.rating == 0) null else JSONObject().put("rating", int(op.rating.toLong())).put("scale", int(3)).put("updatedAt", int(op.at))
            if (remote.write(path, fields, doc)) return
        }
        throw IOException("調子がほかで書きかわり続けている")
    }

    /** 送った分（queue）と、読めた中身を返す。途中で失敗したら例外（押した分は端末に残ったまま） */
    fun run(remote: WidgetRemote, queue: List<WidgetOp>, today: LocalDate, now: Long): WidgetState {
        val todoOps = queue.filter { it.kind != WidgetOp.RATE }
        if (todoOps.isNotEmpty()) sendTodos(remote, todoOps)
        queue.filter { it.kind == WidgetOp.RATE }.groupBy { it.date }.values.forEach { sendRating(remote, it.last()) }

        val rate = ratingPath(today.toString())
        val docs = remote.read(listOf(TODOS, MEMO, LINE, rate))
        val r = docs[rate]?.fields
        val line = map(value(docs[LINE]))
        val points = array(line?.optJSONObject("points"))?.let { p -> (0 until p.length()).map { num(p.optJSONObject(it)) ?: Double.NaN } }
        return WidgetState(
            todos = array(value(docs[TODOS])) ?: JSONArray(),
            ratingDate = today.toString(),
            rating = if (num(r?.optJSONObject("scale")) == 3.0) (num(r?.optJSONObject("rating"))?.toInt() ?: 0).takeIf { it in 1..3 } ?: 0 else 0,
            memo = map(value(docs[MEMO]))?.optJSONObject("text")?.optString("stringValue") ?: "",
            line = WidgetState.line(line?.optJSONObject("label")?.optString("stringValue") ?: "", points),
            fetchedAt = now,
        )
    }
}
