package app.myme.healthrelay

import android.content.Context
import android.os.Build
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.IOException
import java.time.LocalDate
import java.util.concurrent.TimeUnit

/** ウィジェットの中身の置き場所（この端末の中だけ）。連携コードなどの入った relay とは分ける */
object WidgetStore {
    private const val PREFS = "widget"
    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    @Synchronized
    fun load(ctx: Context): WidgetState = WidgetState.of(prefs(ctx).getString("state", null))

    /** 押した分が消えないよう、読んで・直して・残すまでを1回で */
    @Synchronized
    fun change(ctx: Context, fn: (WidgetState) -> WidgetState) {
        prefs(ctx).edit().putString("state", fn(load(ctx)).toJson().toString()).commit()
    }

    fun triedAt(ctx: Context): Long = prefs(ctx).getLong("triedAt", 0)
    fun setTried(ctx: Context, at: Long) = prefs(ctx).edit().putLong("triedAt", at).apply()
}

/** 押した分を送って、今の中身を読んで、描き直す。電波が無ければ、つながったときに動く */
class WidgetWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val ctx = applicationContext
        val now = System.currentTimeMillis()
        WidgetStore.setTried(ctx, now)
        val pairing = Pairing.load(ctx) ?: return@withContext Result.success()
        val sending = WidgetStore.load(ctx).queue
        val result = try {
            val session = FirestoreClient.signIn(pairing)
            if (session.refreshToken != pairing.refreshToken) Pairing.save(ctx, Pairing(pairing.uid, session.refreshToken))
            val fresh = WidgetSync.run(FirestoreClient.widgetRemote(session), sending, LocalDate.now(), now)
            WidgetStore.change(ctx) { s ->
                // 送っている間に押した分は残す。続けて動いて、先に新しいものが読めていたら、中身はそちらを残す
                val left = s.queue.filter { it !in sending }
                if (s.fetchedAt > now) s.copy(queue = left, cut = false) else fresh.copy(queue = left, justDone = s.justDone.filterValues { now - it < WidgetState.KEEP_MS })
            }
            Result.success()
        } catch (e: PairingCutException) {
            WidgetStore.change(ctx) { it.copy(cut = true) }
            Result.success()
        } catch (e: IOException) {
            // 押した分は端末に残っている。少しあけてやり直す（30分おきの見直しでも送る）
            if (runAttemptCount < 5) Result.retry() else Result.success()
        } catch (e: Exception) {
            Result.success()
        }
        HomeWidget.draw(ctx)
        result
    }

    companion object {
        private const val NAME = "myme-widget"

        fun enqueue(ctx: Context) {
            val request = OneTimeWorkRequestBuilder<WidgetWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            // 前の Android では、急ぎの作業に通知が要るので付けない
            if (Build.VERSION.SDK_INT >= 31) request.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            // 続けて押したら、最後の1回でまとめて送る（前のが動いている途中でも、同じ分を2回送って困ることは無い）
            WorkManager.getInstance(ctx).enqueueUniqueWork(NAME, ExistingWorkPolicy.REPLACE, request.build())
        }
    }
}
