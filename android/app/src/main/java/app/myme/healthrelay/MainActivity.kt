package app.myme.healthrelay

import android.app.AppOpsManager
import android.content.ActivityNotFoundException
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.lifecycle.lifecycleScope
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import kotlinx.coroutines.launch

/**
 * 画面はほぼ無し。やることは3つだけ。
 *  1. MYME の「からだ」画面で出した連携コードを貼る（最初の1回）
 *  2. ヘルスコネクトの許可を出す
 *  3. あとは自動で同期される（「今すぐ同期」でいつでも手動でも）
 * スマホの使用時間（⑤）は、使いたいときだけ許可する。許可しなくても、ほかはそのまま動く
 */
class MainActivity : ComponentActivity() {

    private lateinit var status: TextView
    private lateinit var codeInput: EditText
    private lateinit var sbToken: EditText
    private lateinit var sbSecret: EditText
    private var syncing = false

    /** 設定の画面で許可された瞬間に知らせが来る。ここに戻ってこなくても送る */
    private val onPermit = AppOpsManager.OnOpChangedListener { _, _ -> if (PhoneSync.allowed(this) && Pairing.load(this) != null) PhoneWorker.now(applicationContext) }

    private val permissionContract = PermissionController.createRequestPermissionResultContract()

    private val corePermissionLauncher = registerForActivityResult(permissionContract) { granted ->
        if (granted.containsAll(HealthReader.CORE_PERMISSIONS)) {
            // 続けて、アプリを開いていない間も読めるようにする許可を頼む（出せない端末では何も起きない）
            try {
                backgroundPermissionLauncher.launch(setOf(HealthReader.BACKGROUND_PERMISSION))
            } catch (e: Exception) {
                refreshStatus()
            }
        } else {
            refreshStatus()
        }
    }

    private val backgroundPermissionLauncher = registerForActivityResult(permissionContract) {
        // 続けて、入れる前の古い記録も読める許可を頼む
        try {
            historyPermissionLauncher.launch(setOf(HealthReader.HISTORY_PERMISSION))
        } catch (e: Exception) {
            refreshStatus()
        }
    }

    private val historyPermissionLauncher = registerForActivityResult(permissionContract) {
        refreshStatus()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        SyncWorker.schedule(this)
        RoomWorker.schedule(this)
        getSystemService(AppOpsManager::class.java).startWatchingMode(AppOpsManager.OPSTR_GET_USAGE_STATS, packageName, onPermit)
        setContentView(buildView())
        refreshStatus()
    }

    override fun onDestroy() {
        getSystemService(AppOpsManager::class.java).stopWatchingMode(onPermit)
        super.onDestroy()
    }

    override fun onResume() {
        super.onResume()
        refreshStatus()
        // 許可してあるのに、まだ送れていない・しばらく送っていないなら、開いただけで送る（前に失敗していても、また試す）
        if (!syncing && Pairing.load(this) != null && PhoneSync.allowed(this) && System.currentTimeMillis() - Pairing.phoneSentAt(this) > 10 * 60_000L) syncNow()
    }

    private suspend fun sendPhone() {
        try {
            PhoneSync.run(this)
        } catch (e: Exception) {
            Pairing.savePhoneSync(this, "失敗（${e.message}）", false)
        }
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()

    private fun label(text: String, sizeSp: Float = 14f, color: Int = Color.DKGRAY): TextView =
        TextView(this).apply {
            this.text = text
            textSize = sizeSp
            setTextColor(color)
            setPadding(0, dp(6), 0, dp(6))
        }

    private fun button(text: String, onClick: () -> Unit): Button =
        Button(this).apply {
            this.text = text
            isAllCaps = false
            setOnClickListener { onClick() }
        }

    private fun buildView(): ScrollView {
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(48), dp(20), dp(32))
        }
        root.addView(label("MYME 中継", 22f, Color.BLACK))
        root.addView(label("バンドの記録を、ヘルスコネクトから MYME に送るアプリです。ホーム画面に置く、日記のウィジェットも入っています。"))

        status = label("")
        root.addView(status)

        root.addView(label("① 連携コード", 16f, Color.BLACK))
        root.addView(label("MYME の「からだ」→「連携コードを出す」でコピーして、ここに貼ります。"))
        codeInput = EditText(this).apply {
            hint = "ここに貼り付け"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
            minLines = 3
            gravity = Gravity.TOP
            textSize = 12f
        }
        root.addView(codeInput, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        root.addView(button("コードを保存") { saveCode() })

        root.addView(label("② ヘルスコネクトの許可", 16f, Color.BLACK))
        root.addView(button("許可する") { requestPermissions() })

        root.addView(label("③ 同期", 16f, Color.BLACK))
        root.addView(label("普段は6時間おきに自動で送ります。すぐ送りたいときはこちら。"))
        root.addView(button("今すぐ同期") { syncNow() })

        root.addView(label("④ 部屋の温湿度（SwitchBot）", 16f, Color.BLACK))
        root.addView(label("SwitchBot アプリの開発者向けオプションにあるトークンとシークレットを貼ります。30分おきに温湿度を貯めて、MYME の睡眠に出します。"))
        sbToken = EditText(this).apply { hint = "トークン"; setSingleLine(true); textSize = 12f }
        sbSecret = EditText(this).apply { hint = "シークレット"; setSingleLine(true); textSize = 12f }
        root.addView(sbToken, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        root.addView(sbSecret, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        root.addView(button("SwitchBot を保存して試す") { saveSwitchBot() })

        root.addView(label("⑤ スマホの使用時間", 16f, Color.BLACK))
        root.addView(label("下のボタンで開いた画面のスイッチを入れると、1日の合計・よく使ったアプリの名前と時間・寝る前1時間に使った時間を、いっしょに送ります。見た内容や通知は読みません。"))
        root.addView(button("使用状況へのアクセスを開く") { openSettings(Settings.ACTION_USAGE_ACCESS_SETTINGS) })
        root.addView(label("スイッチが灰色のときは、一度そこを押して、出てきた断りを閉じます。そのあと下のボタンで開いた画面の右上「︙」→「制限付き設定を許可」を押して、もう一度上のボタンから。"))
        root.addView(button("アプリ情報を開く") { openSettings(Settings.ACTION_APPLICATION_DETAILS_SETTINGS) })

        return ScrollView(this).apply { addView(root) }
    }

    /** 設定の、このアプリのページを開く。開けない端末では一覧を開く。別の画面として開く（あとで中継アプリを開き直したとき設定が上に残らず、2つのボタンを順に押しても前のページが出ないように） */
    private fun openSettings(action: String) {
        try {
            startActivity(Intent(action, Uri.parse("package:$packageName")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
        } catch (e: ActivityNotFoundException) {
            try {
                startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK))
            } catch (e: ActivityNotFoundException) {
                status.text = "設定を開けませんでした。スマホの設定から開いてください。"
            }
        }
    }

    private fun saveSwitchBot() {
        val token = sbToken.text.toString().trim()
        val secret = sbSecret.text.toString().trim()
        if (token.isEmpty() || secret.isEmpty()) {
            status.text = "トークンとシークレットの両方を貼ってください。"
            return
        }
        Pairing.saveSwitchBot(this, token, secret)
        sbToken.setText("")
        sbSecret.setText("")
        status.text = "温湿度を読んでいます…"
        lifecycleScope.launch {
            val message = try {
                "部屋の温湿度：" + (RoomSampler.run(this@MainActivity) ?: "鍵が入っていません")
            } catch (e: Exception) {
                "SwitchBot：失敗（${e.message}）"
            }
            Pairing.saveLastSync(this@MainActivity, message)
            refreshStatus()
        }
    }

    private fun saveCode() {
        val pairing = Pairing.decode(codeInput.text.toString())
        if (pairing == null) {
            status.text = "コードの形が違います。MYME で出し直して、全部コピーして貼ってください。"
            return
        }
        Pairing.save(this, pairing)
        codeInput.setText("")
        refreshStatus()
    }

    private fun requestPermissions() {
        if (HealthConnectClient.getSdkStatus(this) != HealthConnectClient.SDK_AVAILABLE) {
            status.text = "ヘルスコネクトが使えない状態です（Playストアで更新してください）。"
            return
        }
        corePermissionLauncher.launch(HealthReader.CORE_PERMISSIONS + HealthReader.CALORIE_PERMISSIONS)
    }

    private fun syncNow() {
        status.text = "同期中…"
        syncing = true
        lifecycleScope.launch {
            // 使用時間はすぐ終わるので先に送る。からだを送って寝た時刻が新しくなったら、寝る前の分のためにもう一度
            val nights = Pairing.sleepStarts(this@MainActivity)
            sendPhone()
            refreshStatus()
            status.append("\nからだを同期中…")
            val message = try {
                val health = Syncer.run(this@MainActivity)
                val room = try { RoomSampler.run(this@MainActivity) } catch (e: Exception) { "失敗（${e.message}）" }
                if (room == null) health else "$health／部屋 $room"
            } catch (e: Exception) {
                "失敗：${e.message}"
            }
            Pairing.saveLastSync(this@MainActivity, message)
            if (Pairing.sleepStarts(this@MainActivity) != nights) sendPhone()
            syncing = false
            refreshStatus()
        }
    }

    private fun refreshStatus() {
        val paired = Pairing.load(this) != null
        val lines = ArrayList<String>()
        lines.add(if (paired) "連携コード：入っています" else "連携コード：まだです（①）")
        lines.add(if (Pairing.loadSwitchBot(this) != null) "SwitchBot：入っています" else "SwitchBot：まだです（④・なくても使えます）")
        lines.add(
            when (HealthConnectClient.getSdkStatus(this)) {
                HealthConnectClient.SDK_AVAILABLE -> "ヘルスコネクト：使えます"
                else -> "ヘルスコネクト：使えません"
            },
        )
        lines.add(
            if (PhoneSync.allowed(this)) "スマホの使用時間：" + (Pairing.phoneSync(this) ?: "許可済み。「今すぐ同期」で送ります") else "スマホの使用時間：まだです（⑤・なくても使えます）",
        )
        Pairing.lastSync(this)?.let { lines.add("前回：$it") }
        status.text = lines.joinToString("\n")
    }
}
