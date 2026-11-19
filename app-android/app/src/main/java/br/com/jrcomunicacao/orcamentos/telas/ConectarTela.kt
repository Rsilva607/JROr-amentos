package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.Backspace
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.R
import br.com.jrcomunicacao.orcamentos.ui.Botao
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.TipoBotao
import br.com.jrcomunicacao.orcamentos.ui.toque
import kotlinx.coroutines.launch

private enum class Passo { Procurando, NaoAchou, Pin }

/** Acha o PC da loja no Wi-Fi e pede o PIN (uma vez por celular). */
@Composable
fun ConectarTela(pronto: () -> Unit) {
    val app = LocalApp.current
    var passo by remember { mutableStateOf(Passo.Procurando) }
    var tentativa by remember { mutableIntStateOf(0) }
    LaunchedEffect(tentativa) {
        passo = Passo.Procurando
        passo = if (app.api.acharPc() == null) Passo.NaoAchou else if (app.api.temSessao) { pronto(); return@LaunchedEffect } else Passo.Pin
    }
    val c = JR.cores
    Column(
        Modifier.fillMaxSize().background(c.fundo).systemBarsPadding().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(32.dp))
        Image(painterResource(R.mipmap.ic_launcher), null, Modifier.size(88.dp))
        Spacer(Modifier.height(12.dp))
        Text("JR Orçamentos", style = MaterialTheme.typography.titleLarge, color = c.texto)
        Spacer(Modifier.height(24.dp))
        AnimatedContent(passo, transitionSpec = { fadeIn() togetherWith fadeOut() }, label = "passo") { p ->
            when (p) {
                Passo.Procurando -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    CircularProgressIndicator(color = c.texto, strokeWidth = 3.dp, modifier = Modifier.size(32.dp))
                    Spacer(Modifier.height(16.dp))
                    Text("Procurando o computador da loja…", color = c.texto2)
                }
                Passo.NaoAchou -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        "Não achei o computador da loja.\n\nConfira se o celular está no Wi-Fi da loja e se o JR Orçamentos está aberto no PC, com o acesso pelo celular ligado em Configurações.",
                        color = c.texto2, textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(24.dp))
                    Botao("Procurar de novo", tipo = TipoBotao.Principal) { tentativa++ }
                    Spacer(Modifier.height(12.dp))
                    Botao("Usar outro computador") { app.api.esquecerPc(); tentativa++ }
                }
                Passo.Pin -> Pin(pronto)
            }
        }
    }
}

/** Teclado de PIN próprio: teclas grandes que afundam, bolinhas que preenchem e tremem quando o PIN está errado. */
@Composable
private fun Pin(pronto: () -> Unit) {
    val app = LocalApp.current
    val escopo = rememberCoroutineScope()
    var pin by remember { mutableStateOf("") }
    var erro by remember { mutableStateOf<String?>(null) }
    var enviando by remember { mutableStateOf(false) }
    val tremor = remember { Animatable(0f) }
    val c = JR.cores

    fun enviar() {
        if (pin.length < 4 || enviando) return
        enviando = true
        escopo.launch {
            try {
                app.api.entrar(pin); pronto()
            } catch (e: Exception) {
                erro = e.message; pin = ""
                for (x in listOf(18f, -14f, 10f, -6f, 0f)) tremor.animateTo(x, spring(stiffness = 3000f))
            } finally { enviando = false }
        }
    }

    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Text("Digite o PIN do computador da loja", color = c.texto2)
        Spacer(Modifier.height(20.dp))
        Row(Modifier.graphicsLayer { translationX = tremor.value }, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            repeat(maxOf(4, pin.length)) { i ->
                Box(Modifier.size(14.dp).clip(CircleShape).background(if (i < pin.length) c.texto else c.borda))
            }
        }
        Text(erro ?: " ", color = c.alerta, modifier = Modifier.padding(top = 12.dp), style = MaterialTheme.typography.bodySmall)
        Spacer(Modifier.height(12.dp))
        val teclas = listOf("1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "<")
        teclas.chunked(3).forEach { linha ->
            Row(horizontalArrangement = Arrangement.spacedBy(20.dp), modifier = Modifier.padding(vertical = 8.dp)) {
                linha.forEach { t ->
                    Box(
                        Modifier.size(72.dp).then(
                            if (t.isEmpty()) Modifier else Modifier.clip(CircleShape).background(c.cartao).toque(CircleShape, 0.9f) {
                                erro = null
                                if (t == "<") pin = pin.dropLast(1) else if (pin.length < 8) pin += t
                            }
                        ),
                        contentAlignment = Alignment.Center,
                    ) {
                        when (t) {
                            "<" -> Icon(Icons.AutoMirrored.Outlined.Backspace, "Apagar", tint = c.texto2)
                            "" -> {}
                            else -> Text(t, fontSize = 26.sp, color = c.texto)
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(16.dp))
        Botao(if (enviando) "Entrando…" else "Entrar", Modifier.width(240.dp), tipo = TipoBotao.Principal, ativo = pin.length >= 4 && !enviando) { enviar() }
    }
}
