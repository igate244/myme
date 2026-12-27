package app.myme.healthrelay

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

/**
 * スマホの使用時間の計算（Android の部品は使わない。確かめやすいように）。
 *
 * 数え方：アプリの画面が前に出ていて、スマホの画面が点いている間。ホーム画面と、画面を消して音だけ流している間は数えない。
 * 2つのアプリを並べて使っている間は、最後に触った（前に出た）方だけに数える。だからアプリごとの時間の合計は、1日の合計を超えない。
 */
object PhoneUsage {
    /** UsageEvents.Event の種類の番号（公開されている値） */
    const val RESUMED = 1
    const val PAUSED = 2
    const val SCREEN_OFF = 16
    const val SHUTDOWN = 26
    const val STARTUP = 27

    data class Ev(val type: Int, val pkg: String, val cls: String, val at: Long)
    data class Use(val pkg: String, val from: Long, val to: Long)

    /** 1日分。totalSec が null の日は、その日の始めからの記録がもうスマホに残っていない */
    data class Day(val date: String, val totalSec: Long?, val byPkg: Map<String, Long>, val untilMs: Long, val bedSec: Long?, val bedAtMs: Long?)

    const val BED_MS = 60 * 60 * 1000L

    /** 出来事の並び（古い順）から、使っていた区間を出す */
    fun uses(events: List<Ev>, now: Long): List<Use> {
        val out = ArrayList<Use>()
        var top: Ev? = null
        fun close(at: Long) {
            top?.let { if (at > it.at) out.add(Use(it.pkg, it.at, at)) }
            top = null
        }
        for (e in events) {
            when (e.type) {
                RESUMED -> {
                    close(e.at)
                    top = e
                }
                // 閉じたのが前に出ている画面のときだけ。次の画面が出たあとに届く、前の画面の「閉じた」では止めない
                PAUSED -> if (top?.pkg == e.pkg && top?.cls == e.cls) close(e.at)
                SCREEN_OFF, SHUTDOWN, STARTUP -> close(e.at)
            }
        }
        close(now)
        return out
    }

    private fun within(uses: List<Use>, from: Long, to: Long): List<Use> =
        uses.mapNotNull { u ->
            val a = maxOf(u.from, from)
            val b = minOf(u.to, to)
            if (b > a) Use(u.pkg, a, b) else null
        }

    private fun sec(list: List<Use>): Long = Math.round(list.sumOf { it.to - it.from } / 1000.0)

    /**
     * today までの days 日分。
     * sleepStarts は「起きた日 → 寝た時刻」。寝る前の1時間は、起きた日の分に入れる（睡眠と同じ）。
     * スマホは古い出来事から消していくので、いちばん古い出来事より前にかかる日は出さない（前に送った正しい分を、欠けた数字で上書きしない）。
     */
    fun days(events: List<Ev>, now: Long, today: LocalDate, days: Int, zone: ZoneId, skip: Set<String>, sleepStarts: Map<String, Long>): List<Day> {
        val first = events.firstOrNull()?.at ?: return emptyList()
        val uses = uses(events, now).filter { it.pkg !in skip }
        val out = ArrayList<Day>()
        for (i in 0 until days) {
            val date = today.minusDays(i.toLong())
            val from = date.atStartOfDay(zone).toInstant().toEpochMilli()
            val to = minOf(now, date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli())
            val whole = first <= from && to > from
            val list = if (whole) within(uses, from, to) else emptyList()
            val bed = sleepStarts[date.toString()]?.takeIf { first <= it - BED_MS && it <= now }
            if (!whole && bed == null) continue
            out.add(
                Day(
                    date = date.toString(),
                    totalSec = if (whole) sec(list) else null,
                    byPkg = list.groupBy { it.pkg }.mapValues { sec(it.value) },
                    untilMs = to,
                    bedSec = bed?.let { sec(within(uses, it - BED_MS, it)) },
                    bedAtMs = bed,
                ),
            )
        }
        return out
    }

    fun startOf(today: LocalDate, days: Int, zone: ZoneId): Long = today.minusDays(days.toLong()).atStartOfDay(zone).toInstant().toEpochMilli()
    fun dateOf(ms: Long, zone: ZoneId): LocalDate = Instant.ofEpochMilli(ms).atZone(zone).toLocalDate()
}
