package app.myme.healthrelay

/** ウィジェットの大きさ（dp）に、何を何行入れるか */
data class WidgetPlan(val header: Boolean, val labels: Boolean, val rows: Int, val memo: Boolean, val line: Boolean) {
    companion object {
        const val PAD = 20
        const val HEADER = 36
        const val MOOD = 46
        const val ROW = 34
        const val LINE = 48

        /** rows：出したい行の数（ToDo が0件なら「ない」の1行）。大事な順に、ToDo2行 → 買い物メモ → 残高の線 → 残りの ToDo */
        fun of(width: Int, height: Int, wanted: Int, hasMemo: Boolean, hasLine: Boolean, fontScale: Float): WidgetPlan {
            val row = (ROW * maxOf(1f, fontScale)).toInt()
            val labels = width >= 230 * maxOf(1f, fontScale)
            var left = height - PAD - MOOD
            val header = left >= HEADER
            if (!header) return WidgetPlan(false, labels, 0, memo = false, line = false)
            left -= HEADER
            var rows = minOf(2, wanted, maxOf(0, left / row))
            left -= rows * row
            val memo = hasMemo && left >= row
            if (memo) left -= row
            val line = hasLine && left >= LINE
            if (line) left -= LINE
            rows += minOf(wanted - rows, maxOf(0, left / row))
            return WidgetPlan(true, labels, rows, memo, line)
        }
    }
}
