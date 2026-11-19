package br.com.jrcomunicacao.orcamentos

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Collections
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/** O PC pediu o PIN de novo (PIN trocado ou acesso desligado e religado). */
class PrecisaPin : Exception("Digite o PIN de novo")

/** Erro com mensagem para mostrar ao usuário (o PC explica o que houve). */
class ErroPc(msg: String) : Exception(msg)

/**
 * Conversa com o JR Orçamentos do computador da loja (servidor do celular, porta 8130).
 * Só os dados vêm do PC: as telas são deste app.
 */
class Api(contexto: Context) {
    private val prefs = contexto.getSharedPreferences("jr", Context.MODE_PRIVATE)
    var endereco: String? = prefs.getString("endereco", null)
        private set
    private var sessao: String? = prefs.getString("sessao", null)
    /** Recebido do PC no 1º PIN: daí em diante só conversa com quem provar que o conhece (PC falso na rede não passa). */
    private var segredo: String? = prefs.getString("segredo", null)

    val temSessao get() = sessao != null

    /** Endereço guardado, se ainda responde; senão procura na rede do Wi-Fi. */
    suspend fun acharPc(): String? = withContext(Dispatchers.IO) {
        endereco?.takeIf { responde(it, 1500, segredo) } ?: procurar(segredo)?.also {
            endereco = it
            prefs.edit().putString("endereco", it).apply()
        }
    }

    suspend fun entrar(pin: String) = withContext(Dispatchers.IO) {
        val c = abrir("/api/entrar", "POST")
        c.setRequestProperty("Content-Type", "application/json")
        c.outputStream.use { it.write(JSONObject().put("pin", pin).toString().toByteArray()) }
        val cod = c.responseCode
        if (cod != 200) throw ErroPc(erroDe(c))
        JSONObject(c.inputStream.bufferedReader().readText()).optString("segredo").takeIf { it.length == 64 }?.let {
            segredo = it; prefs.edit().putString("segredo", it).apply()
        }
        val cookie = c.headerFields["Set-Cookie"]?.firstOrNull { it.startsWith("jr_cel=") }
            ?.substringBefore(';')?.substringAfter('=') ?: throw ErroPc("O computador não liberou o acesso")
        sessao = cookie
        prefs.edit().putString("sessao", cookie).apply()
    }

    /** Trocou de computador: esquece endereço, PIN e segredo, e pareia de novo. */
    fun esquecerPc() {
        sair(); segredo = null; endereco = null
        prefs.edit().remove("segredo").remove("endereco").apply()
    }

    fun sair() {
        sessao = null
        prefs.edit().remove("sessao").apply()
    }

    suspend fun obj(caminho: String): JSONObject = JSONObject(texto(caminho))
    suspend fun lista(caminho: String): JSONArray = JSONArray(texto(caminho))

    /** Rotas de montar orçamento (/api/app/calcular, /api/app/previa): manda JSON, recebe JSON. */
    suspend fun post(caminho: String, corpo: JSONObject): JSONObject = withContext(Dispatchers.IO) {
        val c = abrir(caminho, "POST")
        c.setRequestProperty("Content-Type", "application/json")
        c.outputStream.use { it.write(corpo.toString().toByteArray()) }
        checar(c)
        JSONObject(c.inputStream.bufferedReader().readText())
    }

    /** Mesmos canais do programa do PC: `repo:mudarStatus`, `repo:registrarEnvio`... Lança ErroPc se o PC recusar. */
    suspend fun canal(nome: String, vararg args: Any?): Any? = withContext(Dispatchers.IO) {
        val c = abrir("/api/canal/$nome", "POST")
        c.setRequestProperty("Content-Type", "application/json")
        val corpo = JSONArray().apply { args.forEach { put(it ?: JSONObject.NULL) } }
        c.outputStream.use { it.write(corpo.toString().toByteArray()) }
        checar(c)
        val r = JSONObject(c.inputStream.bufferedReader().readText())
        if (!r.optBoolean("ok")) throw ErroPc(r.optString("erro", "O computador recusou"))
        r.opt("valor")
    }

    /** Conexão já com o cookie do PIN (para baixar PDF). */
    fun conexao(caminho: String): HttpURLConnection = abrir(caminho, "GET").also { it.readTimeout = 60000 }

    private suspend fun texto(caminho: String): String = withContext(Dispatchers.IO) {
        val c = abrir(caminho, "GET")
        checar(c)
        c.inputStream.bufferedReader().readText()
    }

    private fun abrir(caminho: String, metodo: String): HttpURLConnection {
        val base = endereco ?: throw ErroPc("Computador da loja não encontrado")
        return (URL(base + caminho).openConnection() as HttpURLConnection).apply {
            requestMethod = metodo
            connectTimeout = 4000
            readTimeout = 20000
            doOutput = metodo == "POST"
            sessao?.let { setRequestProperty("Cookie", "jr_cel=$it") }
        }
    }

    private fun checar(c: HttpURLConnection) {
        val cod = c.responseCode
        if (cod == 401) { sair(); throw PrecisaPin() }
        if (cod != 200) throw ErroPc(erroDe(c))
    }

    private fun erroDe(c: HttpURLConnection): String = try {
        JSONObject(c.errorStream.bufferedReader().readText()).optString("erro", "Erro ${c.responseCode}")
    } catch (e: Exception) { "Erro ${c.responseCode}" }

    companion object {
        const val PORTA = 8130

        /** O PC responde "jr-orcamentos" em /ola; já pareado, também o HMAC do segredo sobre um número aleatório. */
        fun responde(base: String, ms: Int, segredo: String?): Boolean = try {
            val n = ByteArray(16).also { SecureRandom().nextBytes(it) }.joinToString("") { "%02x".format(it) }
            val c = URL("$base/ola?n=$n").openConnection() as HttpURLConnection
            c.connectTimeout = ms; c.readTimeout = ms
            val r = if (c.responseCode == 200) c.inputStream.bufferedReader().readText() else ""
            if (segredo == null) r.startsWith("jr-orcamentos")
            else {
                val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(segredo.toByteArray(), "HmacSHA256")) }
                // o PC assina junto o IP em que recebeu o pedido: só bate se for o mesmo IP a que este celular se conectou
                val esperado = "jr-orcamentos " + mac.doFinal("$n|${URL(base).host}".toByteArray()).joinToString("") { "%02x".format(it) }
                MessageDigest.isEqual(r.toByteArray(), esperado.toByteArray())
            }
        } catch (e: Exception) { false }

        /** Varre a rede do Wi-Fi (x.x.x.1 a 254) atrás do PC. */
        suspend fun procurar(segredo: String?): String? = coroutineScope {
            // só na versão de teste (cabo USB + adb reverse): no app de verdade outro app do celular poderia ouvir nessa porta e pegar o PIN
            if (BuildConfig.USB) "http://127.0.0.1:$PORTA".takeIf { responde(it, 500, segredo) }?.let { return@coroutineScope it }
            val prefixo = prefixoDaRede() ?: return@coroutineScope null
            val limite = Semaphore(48)
            (1..254).map { i ->
                async(Dispatchers.IO) { limite.withPermit { "http://$prefixo$i:$PORTA".takeIf { responde(it, 700, segredo) } } }
            }.awaitAll().firstOrNull { it != null }
        }

        private fun prefixoDaRede(): String? {
            var achado: String? = null
            for (ni in Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp || ni.isLoopback) continue
                for (a in Collections.list(ni.inetAddresses)) {
                    if (a is Inet4Address && a.isSiteLocalAddress) {
                        val ip = a.hostAddress ?: continue
                        val p = ip.substring(0, ip.lastIndexOf('.') + 1)
                        if (ni.name.startsWith("wlan")) return p
                        if (achado == null) achado = p
                    }
                }
            }
            return achado
        }
    }
}
