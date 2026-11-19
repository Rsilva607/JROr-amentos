package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import br.com.jrcomunicacao.orcamentos.Api
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.PrecisaPin
import br.com.jrcomunicacao.orcamentos.ui.Esqueleto
import br.com.jrcomunicacao.orcamentos.ui.FalhaTela
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Estado de uma tela que busca dados no PC: carregando, erro ou pronto (e recarregando ao puxar para baixo). */
class Carga<T> {
    var dados by mutableStateOf<T?>(null)
    var erro by mutableStateOf<String?>(null)
    var atualizando by mutableStateOf(false)
    internal var vez by mutableIntStateOf(0)
    fun recarregar() { atualizando = true; vez++ }
}

@Suppress("UNCHECKED_CAST")
@Composable
fun <T> rememberCarga(chave: String, busca: suspend Api.() -> T): Carga<T> {
    val app = LocalApp.current
    val c = remember(chave) { Carga<T>().apply { dados = app.memoria[chave] as T? } }
    LaunchedEffect(c.vez, chave) {
        try {
            // ler o JSON e montar os dados fora da linha que desenha a tela (senão a tela engasga ao chegar a resposta)
            c.dados = withContext(Dispatchers.Default) { app.api.busca() }.also { app.memoria[chave] = it }
            c.erro = null
        } catch (e: CancellationException) {
            throw e // saiu da tela ou trocou de mês no meio: não é erro
        } catch (e: PrecisaPin) {
            app.pedirPin()
        } catch (e: Exception) {
            if (c.dados == null) c.erro = e.message ?: "O computador da loja não respondeu"
            else app.avisar("Não deu para atualizar: ${e.message ?: "sem resposta do computador"}")
        } finally {
            c.atualizando = false
        }
    }
    return c
}

/** Puxar para baixo atualiza; enquanto carrega mostra blocos pulsando; erro mostra "Tentar de novo". */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun <T> ComCarga(carga: Carga<T>, conteudo: @Composable (T) -> Unit) {
    val d = carga.dados
    when {
        d != null -> PullToRefreshBox(isRefreshing = carga.atualizando, onRefresh = { carga.recarregar() }, modifier = Modifier.fillMaxSize()) {
            conteudo(d)
        }
        carga.erro != null -> FalhaTela(carga.erro!!) { carga.erro = null; carga.recarregar() }
        else -> Box(Modifier.fillMaxSize()) { Esqueleto() }
    }
}
