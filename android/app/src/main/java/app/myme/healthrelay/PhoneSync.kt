package app.myme.healthrelay

import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Process
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

/**
 * スマホの使用時間を users/{uid}/phone/{日付} に送る（1.7〜）。
 * 送るのは、1日の合計・よく使ったアプリの名前と時間・寝る前1時間に使った時間だけ。何を見たか・通知の中身・使った時刻の並びは送らない。
 * からだの記録とは別に動く。許可が無ければ何もしない。
 */
object PhoneSync {
    private const val DAYS = 14
    private const val APPS = 10

    /** 「使用状況へのアクセス」が許可されているか */
    fun allowed(ctx: Context): Boolean {
        val ops = ctx.getSystemService(AppOpsManager::class.java)
        @Suppress("DEPRECATION")
        val mode = ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        if (mode == AppOpsManager.MODE_DEFAULT) {
            return ctx.checkCallingOrSelfPermission(android.Manifest.permission.PACKAGE_USAGE_STATS) == PackageManager.PERMISSION_GRANTED
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    /** 送った日数の短い説明。許可が無い・連携コードが無いときは null */
    suspend fun run(ctx: Context): String? = withContext(Dispatchers.IO) {
        if (!allowed(ctx)) return@withContext null
        val pairing = Pairing.load(ctx) ?: return@withContext null
        val zone = ZoneId.systemDefault()
        val now = System.currentTimeMillis()
        val today = LocalDate.now(zone)
        val days = PhoneUsage.days(read(ctx, PhoneUsage.startOf(today, DAYS + 1, zone), now), now, today, DAYS, zone, homes(ctx), Pairing.sleepStarts(ctx))
        val text = if (days.isEmpty()) {
            "使用時間の記録がまだありません"
        } else {
            val names = names(ctx, days.flatMap { it.byPkg.keys }.toSet())
            val session = FirestoreClient.signIn(pairing)
            if (session.refreshToken != pairing.refreshToken) Pairing.save(ctx, Pairing(pairing.uid, session.refreshToken))
            FirestoreClient.mergeDocs(session, "phone", days.associate { it.date to fields(it, names) })
            "${days.count { it.totalSec != null }}日分を送信"
        }
        Pairing.savePhoneSync(ctx, text, days.isNotEmpty())
        text
    }

    private fun read(ctx: Context, from: Long, to: Long): List<PhoneUsage.Ev> {
        val out = ArrayList<PhoneUsage.Ev>()
        val events: UsageEvents = ctx.getSystemService(UsageStatsManager::class.java).queryEvents(from, to) ?: return out
        val e = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            out.add(PhoneUsage.Ev(e.eventType, e.packageName ?: "", e.className ?: "", e.timeStamp))
        }
        return out
    }

    /** 数えないもの：ホーム画面と、通知の引き出しなどの画面そのもの */
    private fun homes(ctx: Context): Set<String> {
        val home = ctx.packageManager.resolveActivity(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY)
        return setOfNotNull(home?.activityInfo?.packageName, "com.android.systemui")
    }

    /** アプリの名前。消したアプリも前の日の分に出せるよう、一度分かった名前はこの端末の中に控える */
    private fun names(ctx: Context, pkgs: Set<String>): Map<String, String> {
        val kept = ctx.getSharedPreferences("appNames", Context.MODE_PRIVATE)
        val edit = kept.edit()
        val out = HashMap<String, String>()
        for (p in pkgs) {
            val pm = ctx.packageManager
            val name = try {
                // アプリの一覧に出ないもの（許可の画面など、スマホの中の部品）は、合計には入れるが名前は出さない
                if (pm.getLaunchIntentForPackage(p) == null) kept.getString(p, null)
                else pm.getApplicationLabel(pm.getApplicationInfo(p, 0)).toString().trim().takeIf { it.isNotEmpty() && it != p }?.also { edit.putString(p, it) }
            } catch (e: PackageManager.NameNotFoundException) {
                kept.getString(p, null)
            }
            if (name != null) out[p] = name
        }
        edit.apply()
        return out
    }

    /** MYME の src/domain/phone.ts がこれを読む */
    private fun fields(d: PhoneUsage.Day, names: Map<String, String>): JSONObject {
        val f = JSONObject()
        fun int(name: String, v: Long) = f.put(name, JSONObject().put("integerValue", v.toString()))
        if (d.totalSec != null) {
            int("totalSec", d.totalSec)
            int("untilMs", d.untilMs)
            val apps = JSONArray()
            d.byPkg.entries.filter { names.containsKey(it.key) }
                .groupBy({ names.getValue(it.key) }, { it.value })
                .map { (n, s) -> n to s.sum() }
                .filter { it.second >= 60 }
                .sortedByDescending { it.second }
                .take(APPS)
                .forEach { (n, s) -> apps.put(JSONObject().put("n", n).put("s", s)) }
            f.put("apps", JSONObject().put("stringValue", apps.toString()))
        }
        if (d.bedSec != null && d.bedAtMs != null) {
            int("bedSec", d.bedSec)
            int("bedAtMs", d.bedAtMs)
        }
        int("updatedAt", System.currentTimeMillis())
        return f
    }
}
