package app.myme.healthrelay

import org.json.JSONArray
import org.json.JSONObject
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.YearMonth

/**
 * ウィジェットの ToDo。並べ方と「済みにする」決まりは、MYME の src/domain/todos.ts と同じにする（片方を直したら、もう片方も）。
 *
 * Firestore から読んだ形（REST の values の並び）をそのまま直して、そのまま書き戻す。
 * 知らない項目が増えていても落とさないため。
 */
object WidgetTodos {

    data class Row(val id: String, val title: String, val due: String?, val important: Boolean, val doneAt: String?, val createdAt: Long)

    private fun fields(v: JSONObject?): JSONObject? = v?.optJSONObject("mapValue")?.optJSONObject("fields")
    private fun JSONObject.str(key: String): String? = optJSONObject(key)?.let { if (it.has("stringValue")) it.getString("stringValue") else null }?.takeIf { it.isNotEmpty() }
    private fun num(v: JSONObject?): Double? = when {
        v == null -> null
        v.has("integerValue") -> v.get("integerValue").toString().toDoubleOrNull()
        v.has("doubleValue") -> v.get("doubleValue").toString().toDoubleOrNull()
        else -> null
    }

    private val DATE = Regex("^\\d{4}-\\d{2}-\\d{2}$")
    private fun date(s: String?): String? = s?.takeIf { DATE.matches(it) }

    private fun each(values: JSONArray): List<JSONObject> = (0 until values.length()).mapNotNull { fields(values.optJSONObject(it)) }

    fun rows(values: JSONArray): List<Row> = each(values).mapNotNull { f ->
        val id = f.str("id") ?: return@mapNotNull null
        val title = f.str("title") ?: return@mapNotNull null
        Row(id, title, date(f.str("due")), f.optJSONObject("important")?.optBoolean("booleanValue") == true, date(f.str("doneAt")), num(f.optJSONObject("createdAt"))?.toLong() ?: 0L)
    }

    /* ---------------------------------------------------------------- 並べ方 */

    /** 期限を過ぎた・今日・明日・今週・今月・もっと先・いつでも */
    private fun group(due: String?, today: LocalDate): Int {
        if (due == null) return 6
        val t = today.toString()
        val toSunday = if (today.dayOfWeek == DayOfWeek.SUNDAY) 0L else 7L - today.dayOfWeek.value
        return when {
            due < t -> 0
            due == t -> 1
            due == today.plusDays(1).toString() -> 2
            due <= today.plusDays(toSunday).toString() -> 3
            due <= YearMonth.from(today).atEndOfMonth().toString() -> 4
            else -> 5
        }
    }

    private fun sorted(rows: List<Row>, today: LocalDate): List<Row> =
        rows.sortedWith(compareBy<Row> { group(it.due, today) }.thenByDescending { it.important }.thenBy { it.due ?: "" }.thenBy { it.createdAt })

    /** now：期限を過ぎた分と今日の分、next：そのあと。済んだものは、ここで済みにしたばかりのもの（keep）だけ残す */
    data class Lists(val now: List<Row>, val next: List<Row>, val open: Int)

    fun lists(rows: List<Row>, today: LocalDate, keep: Set<String>): Lists {
        val all = sorted(rows.filter { it.doneAt == null || it.id in keep }, today)
        val (now, next) = all.partition { group(it.due, today) <= 1 }
        return Lists(now, next, now.count { it.doneAt == null })
    }

    fun dueLabel(due: String, today: LocalDate): String {
        if (due == today.toString()) return "今日"
        if (due == today.plusDays(1).toString()) return "明日"
        if (due == today.minusDays(1).toString()) return "昨日"
        val d = try { LocalDate.parse(due) } catch (e: Exception) { return due }
        if (d.isAfter(today) && !d.isAfter(today.plusDays(6))) return "日月火水木金土"[d.dayOfWeek.value % 7] + "曜"
        return if (d.year == today.year) "${d.monthValue}/${d.dayOfMonth}" else "${d.year}/${d.monthValue}/${d.dayOfMonth}"
    }

    /* ---------------------------------------------------------------- くり返し */

    /** その日がくり返しの日か（毎月31日なら、31日が無い月は月末）。読めない形なら null */
    private fun matcher(repeat: JSONObject?): ((LocalDate) -> Boolean)? {
        val r = fields(repeat) ?: return null
        return when (r.str("kind")) {
            "week" -> {
                val list = r.optJSONObject("days")?.optJSONObject("arrayValue")?.optJSONArray("values") ?: JSONArray()
                val days = (0 until list.length()).mapNotNull { num(list.optJSONObject(it)) }.filter { it % 1.0 == 0.0 && it in 0.0..6.0 }.map { it.toInt() }.toSet()
                if (days.isEmpty()) null else { d -> d.dayOfWeek.value % 7 in days }
            }
            "month" -> {
                val day = num(r.optJSONObject("day"))?.takeIf { it % 1.0 == 0.0 && it in 1.0..31.0 }?.toInt()
                if (day == null) null else { d -> d.dayOfMonth == minOf(day, d.lengthOfMonth()) }
            }
            "year" -> {
                val md = r.str("md")?.takeIf { Regex("^\\d{2}-\\d{2}$").matches(it) }?.split("-")?.map { it.toInt() }
                if (md == null) null else { d -> d.monthValue == md[0] && d.dayOfMonth == minOf(md[1], d.lengthOfMonth()) }
            }
            else -> null
        }
    }

    /** 次の回：期限と今日の遅いほうより後の、最初のくり返しの日 */
    private fun nextDue(matches: (LocalDate) -> Boolean, due: String?, today: LocalDate): String {
        val base = if (due != null && due > today.toString()) LocalDate.parse(due) else today
        val first = base.plusDays(1)
        var d = first
        repeat(800) {
            if (matches(d)) return d.toString()
            d = d.plusDays(1)
        }
        return first.toString()
    }

    /* ---------------------------------------------------------------- 済みにする・取り消す（直すものが無ければ null） */

    private fun string(s: String) = JSONObject().put("stringValue", s)
    private fun copy(values: JSONArray) = JSONArray(values.toString())
    private fun find(values: JSONArray, id: String): Int = (0 until values.length()).firstOrNull { fields(values.optJSONObject(it))?.str("id") == id } ?: -1

    fun complete(values: JSONArray, id: String, today: LocalDate, nextId: String, now: Long): JSONArray? {
        val out = copy(values)
        val i = find(out, id)
        if (i < 0) return null
        val f = fields(out.getJSONObject(i)) ?: return null
        if (date(f.str("doneAt")) != null) return null
        f.put("doneAt", string(today.toString()))
        val matches = matcher(f.optJSONObject("repeat")) ?: return out
        val next = JSONObject()
            .put("id", string(nextId))
            .put("title", f.getJSONObject("title"))
            .put("due", string(nextDue(matches, date(f.str("due")), today)))
            .put("repeat", f.getJSONObject("repeat"))
            .put("createdAt", JSONObject().put("integerValue", now.toString()))
        if (f.optJSONObject("important")?.optBoolean("booleanValue") == true) next.put("important", f.getJSONObject("important"))
        if (f.str("link") == "coreReview") next.put("link", f.getJSONObject("link"))
        f.put("nextId", string(nextId))
        out.put(JSONObject().put("mapValue", JSONObject().put("fields", next)))
        return copy(out)
    }

    /** くり返しで足した次の回が手つかず（まだ済みでない）なら、いっしょに消す */
    fun uncomplete(values: JSONArray, id: String): JSONArray? {
        val out = copy(values)
        val i = find(out, id)
        if (i < 0) return null
        val f = fields(out.getJSONObject(i)) ?: return null
        if (date(f.str("doneAt")) == null) return null
        val next = f.str("nextId")?.let { find(out, it) } ?: -1
        f.remove("doneAt")
        f.remove("nextId")
        if (next >= 0 && date(fields(out.getJSONObject(next))?.str("doneAt")) == null) out.remove(next)
        return out
    }
}
