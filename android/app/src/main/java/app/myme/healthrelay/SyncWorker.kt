package app.myme.healthrelay

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.io.IOException
import java.util.concurrent.TimeUnit

/** 6時間おきにこっそり同期する */
class SyncWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result {
        val result = health()
        // スマホの使用時間はそのあとに別で送る。許可が無い・送れないときも、からだの結果は変えない（次の回にまた送る）
        try {
            PhoneSync.run(applicationContext)
        } catch (e: Exception) {
            // 次の回に、残っている日の分をまとめて送り直す
        }
        return result
    }

    private suspend fun health(): Result =
        try {
            Syncer.run(applicationContext)
            Result.success()
        } catch (e: IOException) {
            // 電波が悪いなど。あとでやり直す
            Result.retry()
        } catch (e: Exception) {
            // 許可が足りない・連携コードが無いなど。アプリを開いたときに画面に出る
            Pairing.saveLastSync(applicationContext, "自動同期に失敗：${e.message}")
            Result.success()
        }

    companion object {
        private const val NAME = "myme-health-sync"

        fun schedule(ctx: Context) {
            val request = PeriodicWorkRequestBuilder<SyncWorker>(6, TimeUnit.HOURS)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, request)
        }
    }
}

/** 使用状況へのアクセスを許可したときに、使用時間だけをすぐ1回送る（中継アプリに戻らず、ほかのアプリへ行っても届くように） */
class PhoneWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result =
        try {
            PhoneSync.run(applicationContext)
            Result.success()
        } catch (e: IOException) {
            Result.retry()
        } catch (e: Exception) {
            Result.success()
        }

    companion object {
        fun now(ctx: Context) {
            val request = OneTimeWorkRequestBuilder<PhoneWorker>()
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniqueWork("myme-phone-now", ExistingWorkPolicy.KEEP, request)
        }
    }
}

/** 30分おきに、部屋の温湿度（SwitchBot）を貯める */
class RoomWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {

    override suspend fun doWork(): Result =
        try {
            RoomSampler.run(applicationContext)
            Result.success()
        } catch (e: IOException) {
            Result.retry()
        } catch (e: Exception) {
            Result.success()
        }

    companion object {
        private const val NAME = "myme-room-sample"

        fun schedule(ctx: Context) {
            val request = PeriodicWorkRequestBuilder<RoomWorker>(30, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(NAME, ExistingPeriodicWorkPolicy.KEEP, request)
        }
    }
}
