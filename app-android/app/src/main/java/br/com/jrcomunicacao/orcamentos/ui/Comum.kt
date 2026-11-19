package br.com.jrcomunicacao.orcamentos.ui

import android.view.HapticFeedbackConstants
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

val CantoCartao = RoundedCornerShape(18.dp)
val CantoControle = RoundedCornerShape(12.dp)

/**
 * Toque "tátil": afunda um pouco com mola enquanto o dedo está em cima, onda (ripple) e um tique leve de vibração.
 * Não muda o tamanho ocupado (só a escala desenhada), então nada ao redor pula.
 */
@Composable
fun Modifier.toque(forma: androidx.compose.ui.graphics.Shape = CantoCartao, afundar: Float = 0.97f, aoTocar: () -> Unit): Modifier {
    val fonte = remember { MutableInteractionSource() }
    return this.afunda(fonte, afundar).clip(forma).clique(fonte, aoTocar)
}

/** Escala de mola enquanto apertado (vem antes da sombra, para a sombra afundar junto). */
@Composable
fun Modifier.afunda(fonte: MutableInteractionSource, afundar: Float = 0.97f): Modifier {
    val apertado by fonte.collectIsPressedAsState()
    val escala by animateFloatAsState(if (apertado) afundar else 1f, spring(dampingRatio = 0.6f, stiffness = Spring.StiffnessMediumLow), label = "toque")
    return graphicsLayer { scaleX = escala; scaleY = escala }
}

/** Clique com onda e tique de vibração. */
@Composable
fun Modifier.clique(fonte: MutableInteractionSource, aoTocar: () -> Unit): Modifier {
    val view = LocalView.current
    return clickable(interactionSource = fonte, indication = ripple()) {
        view.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        aoTocar()
    }
}

/** Cartão branco com a sombra macia do programa. */
@Composable
fun Cartao(modifier: Modifier = Modifier, aoTocar: (() -> Unit)? = null, preenchimento: Dp = 16.dp, conteudo: @Composable () -> Unit) {
    val c = JR.cores
    val fonte = remember { MutableInteractionSource() }
    Box(
        modifier
            .then(if (aoTocar != null) Modifier.afunda(fonte) else Modifier)
            .shadow(if (c.escuro) 0.dp else 6.dp, CantoCartao, ambientColor = Color(0x14000000), spotColor = Color(0x1F1C2230))
            .clip(CantoCartao)
            .background(c.cartao)
            .then(if (aoTocar != null) Modifier.clique(fonte, aoTocar) else Modifier)
            .padding(preenchimento)
    ) { conteudo() }
}

/** Número da OS na etiqueta amarela, igual ao PC. */
@Composable
fun OsTag(os: Int, grande: Boolean = false) {
    Text(
        os.toString().padStart(3, '0'),
        Modifier.clip(RoundedCornerShape(9.dp)).background(JR.cores.amareloSuave)
            .padding(horizontal = if (grande) 12.dp else 9.dp, vertical = if (grande) 6.dp else 4.dp),
        fontWeight = FontWeight.SemiBold, fontSize = if (grande) 16.sp else 13.sp, color = if (JR.cores.escuro) JR.cores.amarelo else Color(0xFF1C2230),
    )
}

@Composable
fun corStatus(status: String): Color = when (status) {
    "aguardando" -> Color(0xFFE0B400)
    "producao" -> JR.cores.ciano
    "entregue" -> JR.cores.ok
    else -> JR.cores.texto3
}

@Composable
fun SeloStatus(status: String, rotulo: String) {
    val c = JR.cores
    Row(
        Modifier.clip(CircleShape).background(c.sup).padding(horizontal = 10.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Box(Modifier.size(7.dp).clip(CircleShape).background(corStatus(status)))
        Text(rotulo, style = androidx.compose.material3.MaterialTheme.typography.labelMedium, color = c.texto2)
    }
}

enum class TipoBotao { Principal, Comum, Zap, Perigo }

@Composable
fun Botao(texto: String, modifier: Modifier = Modifier, icone: ImageVector? = null, tipo: TipoBotao = TipoBotao.Comum, ativo: Boolean = true, aoTocar: () -> Unit) {
    val c = JR.cores
    val (fundo, tinta) = when (tipo) {
        TipoBotao.Principal -> c.texto to c.inv
        TipoBotao.Zap -> c.zapFundo to c.zap
        TipoBotao.Comum -> c.cartao to c.texto
        TipoBotao.Perigo -> c.cartao to c.alerta
    }
    val fonte = remember { MutableInteractionSource() }
    Row(
        modifier.heightIn(min = 48.dp)
            .then(if (ativo) Modifier.afunda(fonte, 0.96f) else Modifier.graphicsLayer { alpha = 0.45f })
            .then(if (tipo == TipoBotao.Comum || tipo == TipoBotao.Perigo) Modifier.shadow(2.dp, CantoControle, spotColor = Color(0x1A1C2230)) else Modifier)
            .clip(CantoControle).background(fundo)
            .then(if (ativo) Modifier.clique(fonte, aoTocar) else Modifier)
            .padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center,
    ) {
        if (icone != null) { Icon(icone, null, Modifier.size(18.dp), tint = tinta); Spacer(Modifier.width(8.dp)) }
        Text(texto, color = tinta, style = androidx.compose.material3.MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/** Título da tela com subtítulo discreto. */
@Composable
fun Topo(titulo: String, sub: String? = null, modifier: Modifier = Modifier) {
    Column(modifier.padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 8.dp)) {
        Text(titulo, style = androidx.compose.material3.MaterialTheme.typography.headlineMedium, color = JR.cores.texto)
        if (sub != null) Text(sub, style = androidx.compose.material3.MaterialTheme.typography.bodyMedium, color = JR.cores.texto3)
    }
}

/** Blocos cinza pulsando enquanto os dados chegam (em vez de tela vazia). */
@Composable
fun Esqueleto(linhas: Int = 6, contentPadding: PaddingValues = PaddingValues(16.dp)) {
    val t = rememberInfiniteTransition(label = "esqueleto")
    val a by t.animateFloat(0.45f, 0.9f, infiniteRepeatable(tween(800), RepeatMode.Reverse), label = "a")
    Column(Modifier.fillMaxSize().padding(contentPadding), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        repeat(linhas) {
            Box(Modifier.fillMaxWidth().height(if (it == 0) 96.dp else 64.dp).graphicsLayer { alpha = a }.clip(CantoCartao).background(JR.cores.sup))
        }
    }
}

@Composable
fun Vazio(texto: String, modifier: Modifier = Modifier) {
    Text(texto, modifier.fillMaxWidth().padding(32.dp), color = JR.cores.texto3, textAlign = TextAlign.Center)
}

@Composable
fun FalhaTela(msg: String, tentar: () -> Unit) {
    Column(Modifier.fillMaxSize().padding(32.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
        Text("Não deu para carregar", style = androidx.compose.material3.MaterialTheme.typography.titleMedium, color = JR.cores.texto)
        Spacer(Modifier.height(6.dp))
        Text(msg, color = JR.cores.texto2, textAlign = TextAlign.Center)
        Spacer(Modifier.height(20.dp))
        Botao("Tentar de novo", tipo = TipoBotao.Principal, aoTocar = tentar)
    }
}

/** "2026-11-13" -> "13/11". */
fun diaMes(iso: String): String = iso.take(10).split("-").let { if (it.size == 3) "${it[2]}/${it[1]}" else iso }
fun dataBr(iso: String): String = iso.take(10).split("-").let { if (it.size == 3) "${it[2]}/${it[1]}/${it[0]}" else iso }
fun haDias(d: Int): String = when (d) { 0 -> "hoje"; 1 -> "há 1 dia"; else -> "há $d dias" }
