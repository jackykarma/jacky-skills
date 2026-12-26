import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.test.runTest

data class Home(val user: String, val news: String)
data class Order(val id: Int)
data class Quote(val order: Order, val fee: Int, val coupon: Int)

class Requests(private val now: () -> Long) {
    // 第 1、2 题。先预测，再改这个函数。
    suspend fun loadHome() = coroutineScope {
        val user = async { profile() }.await()
        val news = async { feed() }.await()
        Home(user, news)
    }

    // 第 3 题。运费必须按本次订单的 id 查询。
    suspend fun loadQuote() = coroutineScope {
        val item = order()
        val fee = freight(item.id)
        val discount = coupon()
        Quote(item, fee, discount)
    }

    private val calls = mutableSetOf<String>()

    private suspend fun <T> request(name: String, ms: Long, result: T): T {
        check(calls.add(name)) { "Duplicate call: $name" }
        println("${now()} ms  $name start")
        delay(ms)
        println("${now()} ms  $name end")
        return result
    }

    private suspend fun profile() = request("profile", 300, "Lin")
    private suspend fun feed() = request("feed", 200, "Kotlin")
    private suspend fun order() = request("order", 240, Order(42))
    private suspend fun freight(id: Int): Int {
        check(id == 42)
        return request("freight", 160, 15)
    }
    private suspend fun coupon() = request("coupon", 350, 5)

    fun checkCalls(expected: Set<String>) = check(calls == expected) { "Calls: $calls" }
}

// 只读测试调度器的虚拟时间。每次运行从 0 ms 开始。
@OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
fun main(args: Array<String>) = runTest {
    val api = Requests { testScheduler.currentTime }
    val isQuote = args.firstOrNull() == "quote"
    if (isQuote) {
        val result = api.loadQuote()
        println("${testScheduler.currentTime} ms  $result")
        check(result == Quote(Order(42), 15, 5))
        api.checkCalls(setOf("order", "freight", "coupon"))
    } else {
        val result = api.loadHome()
        println("${testScheduler.currentTime} ms  $result")
        check(result == Home("Lin", "Kotlin"))
        api.checkCalls(setOf("profile", "feed"))
    }
    if ("--check" in args) {
        val target = if (isQuote) maxOf(240L + 160L, 350L) else maxOf(300L, 200L)
        check(testScheduler.currentTime == target) { "Expected $target ms. Check the waits." }
        println("PASS")
    }
}
