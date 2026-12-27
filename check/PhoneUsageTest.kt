package app.myme.healthrelay
import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
class PhoneUsageTest {
    private val z = ZoneId.of("Asia/Tokyo")
    private fun t(s: String) = LocalDateTime.parse("2026-12-$s").atZone(z).toInstant().toEpochMilli()
    private fun ev(type: Int, p: String, at: String, c: String = "Main") = PhoneUsage.Ev(type, p, c, t(at))
    private val R = PhoneUsage.RESUMED; private val P = PhoneUsage.PAUSED; private val OFF = PhoneUsage.SCREEN_OFF
    private fun run(e: List<PhoneUsage.Ev>, now: String, today: String, days: Int = 14, sleep: Map<String, Long> = emptyMap()) =
        PhoneUsage.days(e, t(now), LocalDate.parse("2026-12-$today"), days, z, setOf("home"), sleep).associateBy { it.date.takeLast(2) }
    @Test fun midnightAndHome() {
        val d = run(listOf(ev(OFF, "", "24T12:00:00"), ev(R, "a", "25T23:30:00"), ev(P, "a", "26T00:15:00"), ev(R, "home", "26T00:15:00"), ev(P, "home", "26T00:40:00"), ev(R, "b", "26T00:40:00"), ev(OFF, "", "26T00:50:00"), ev(P, "b", "26T00:50:01")), "26T09:00:00", "26")
        assertEquals(setOf("25", "26"), d.keys) // 24日は始めの分が無い
        assertEquals(1800L, d["25"]!!.totalSec); assertEquals(25 * 60L, d["26"]!!.totalSec); assertEquals(mapOf("a" to 900L, "b" to 600L), d["26"]!!.byPkg)
        assertEquals(t("26T00:00:00"), d["25"]!!.untilMs); assertEquals(t("26T09:00:00"), d["26"]!!.untilMs)
    }
    @Test fun sameAppScreensAndLost() {
        // 同じアプリの中で画面が移る。前の画面の「閉じた」が後から届いても止まらない
        val d = run(listOf(ev(OFF, "", "25T00:00:00"), ev(R, "a", "26T10:00:00"), ev(P, "a", "26T10:05:00"), ev(R, "a", "26T10:05:00", "Two"), ev(P, "a", "26T10:05:01"), ev(23, "a", "26T10:05:02"), ev(P, "a", "26T10:10:00", "Two"),
            // 「閉じた」が無いまま次のアプリ、そのまま電源が切れて起動
            ev(R, "b", "26T11:00:00"), ev(R, "c", "26T11:10:00"), ev(PhoneUsage.SHUTDOWN, "android", "26T11:20:00"), ev(PhoneUsage.STARTUP, "android", "26T15:00:00")), "26T16:00:00", "26")["26"]!!
        assertEquals(mapOf("a" to 600L, "b" to 600L, "c" to 600L), d.byPkg); assertEquals(1800L, d.totalSec)
    }
    @Test fun openNow() { assertEquals(600L, run(listOf(ev(OFF, "", "25T00:00:00"), ev(R, "a", "26T10:00:00")), "26T10:10:00", "26")["26"]!!.totalSec) }
    @Test fun beforeBed() {
        val e = listOf(ev(OFF, "", "24T20:00:00"), ev(R, "a", "25T21:30:00"), ev(P, "a", "25T22:10:00"), ev(R, "home", "25T22:10:00"), ev(P, "home", "25T22:15:00"), ev(R, "b", "25T22:35:00"), ev(OFF, "", "25T22:50:00"))
        val s = mapOf("26" to "25T22:40:00", "25" to "24T20:30:00", "24" to "23T22:00:00").mapKeys { "2026-12-${it.key}" }.mapValues { t(it.value) }
        val d = run(e, "26T07:00:00", "26", sleep = s)
        assertEquals((30 + 5) * 60L, d["26"]!!.bedSec); assertEquals(t("25T22:40:00"), d["26"]!!.bedAtMs)
        assertEquals(null, d["25"]!!.bedSec) // 1時間前からの記録がそろっていない
        assertEquals(setOf("25", "26"), d.keys)
        // 合計は出せないが、寝る前だけは出せる日
        val h = run(listOf(ev(OFF, "", "25T01:00:00"), ev(R, "a", "25T02:00:00"), ev(OFF, "", "25T02:20:00")), "25T09:00:00", "25", sleep = mapOf("2026-12-25" to t("25T02:20:00")))["25"]!!
        assertEquals(null, h.totalSec); assertEquals(1200L, h.bedSec)
    }
    @Test fun none() { assertEquals(0, run(emptyList(), "26T07:00:00", "26").size); assertEquals(0L, run(listOf(ev(OFF, "", "20T00:00:00")), "26T07:00:00", "26")["25"]!!.totalSec) }
}
