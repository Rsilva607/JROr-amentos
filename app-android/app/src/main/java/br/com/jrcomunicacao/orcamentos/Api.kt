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
import java.util.Collections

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

    val temSessao get() = sessao != null

    /** Endereço guardado, se ainda responde; senão procura na rede do Wi-Fi. */
    suspend fun acharPc(): String? = withContext(Dispatchers.IO) {
        endereco?.takeIf { responde(it, 1500) } ?: procurar()?.also {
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
        val cookie = c.headerFields["Set-Cookie"]?.firstOrNull { it.startsWith("jr_cel=") }
            ?.substringBefore(';')?.substringAfter('=') ?: throw ErroPc("O computador não liberou o acesso")
        sessao = cookie
        prefs.edit().putString("sessao", cookie).apply()
    }

    fun sair() {
        sessao = null
        prefs.edit().remove("sessao").apply()
    }

    suspend fun obj(caminho: String): JSONObject = JSONObject(texto(caminho))
    suspend fun lista(caminho: String): JSONArray = JSONArray(texto(caminho))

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

        /** O servidor do PC responde "jr-orcamentos" em /ola. */
        fun responde(base: String, ms: Int): Boolean = try {
            val c = URL("$base/ola").openConnection() as HttpURLConnection
            c.connectTimeout = ms; c.readTimeout = ms
            c.responseCode == 200 && c.inputStream.bufferedReader().readText().startsWith("jr-orcamentos")
        } catch (e: Exception) { false }

        /** Varre a rede do Wi-Fi (x.x.x.1 a 254) atrás do PC. */
        suspend fun procurar(): String? = coroutineScope {
            val prefixo = prefixoDaRede() ?: return@coroutineScope null
            val limite = Semaphore(48)
            (1..254).map { i ->
                async(Dispatchers.IO) { limite.withPermit { "http://$prefixo$i:$PORTA".takeIf { responde(it, 700) } } }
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
