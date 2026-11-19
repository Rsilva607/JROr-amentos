package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.Schedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrcomunicacao.orcamentos.ItemLista
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.abrirLink
import br.com.jrcomunicacao.orcamentos.inicio
import br.com.jrcomunicacao.orcamentos.ui.Botao
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.OsTag
import br.com.jrcomunicacao.orcamentos.ui.TipoBotao
import br.com.jrcomunicacao.orcamentos.ui.Topo
import br.com.jrcomunicacao.orcamentos.ui.Vazio
import br.com.jrcomunicacao.orcamentos.ui.haDias
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

@Composable
fun InicioTela(abrir: (Int) -> Unit) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    val carga = rememberCarga("inicio") { inicio(obj("/api/app/inicio")) }
    var entregando by remember { mutableStateOf<ItemLista?>(null) }
    val hoje = remember { LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE, d 'de' MMMM", Locale("pt", "BR"))).replaceFirstChar { it.uppercase() } }

    ComCarga(carga) { d ->
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item { Topo("Início", hoje) }
            item {
                val n = d.numeros
                Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Numero(Modifier.weight(1f), JR.cores.ciano, "Aguardando resposta", n.aguardando.toString(), n.valorAguardando)
                        Numero(Modifier.weight(1f), JR.cores.magenta, "Parados há mais de ${d.diasParado} dias", n.parados.toString(), n.valorParados, alerta = n.parados > 0)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        Numero(Modifier.weight(1f), JR.cores.amarelo, "Em produção", n.producao.toString(), "aguardando entrega")
                        Numero(Modifier.weight(1f), JR.cores.texto, "Aprovados no mês", n.aprovadosMes.toString(), "${n.taxa}% fechados", progresso = n.taxa / 100f)
                    }
                }
            }
            item { Secao("Para chamar hoje", if (d.parados.isEmpty()) null else "${d.parados.size}") }
            if (d.parados.isEmpty()) item { Vazio("Nenhum orçamento parado") }
            items(d.parados, key = { "p${it.id}" }) { o ->
                Linha(o, Modifier.animateItem(), abrir) {
                    Botao("Chamar", icone = Icons.Outlined.ChatBubbleOutline, tipo = TipoBotao.Zap) {
                        val url = o.whatsapp
                        if (url == null) app.avisar("Informe o WhatsApp do cliente com DDD")
                        else escopo.launch {
                            abrirLink(ctx, url)
                            try { app.api.canal("repo:registrarEnvio", o.id) } catch (_: Exception) { /* o contato já aconteceu */ }
                            carga.recarregar()
                        }
                    }
                }
            }
            item { Secao("Em produção", if (d.producao.isEmpty()) null else "${d.producao.size}") }
            if (d.producao.isEmpty()) item { Vazio("Nada em produção") }
            items(d.producao, key = { "e${it.id}" }) { o ->
                Linha(o, Modifier.animateItem(), abrir) {
                    Botao("Entregue", icone = Icons.Outlined.Check) { entregando = o }
                }
            }
        }
    }

    entregando?.let { o ->
        AlertDialog(
            onDismissRequest = { entregando = null },
            title = { Text("Marcar como entregue?") },
            text = { Text("Pedido ${o.os.toString().padStart(3, '0')} de ${o.cliente}. Depois de entregue, não pode mais voltar para produção.") },
            confirmButton = {
                TextButton({
                    entregando = null
                    escopo.launch {
                        try {
                            val versao = (app.api.canal("repo:lerOrcamento", o.id) as JSONObject).getInt("versao")
                            app.api.canal("repo:mudarStatus", o.id, "entregue", versao)
                            app.avisar("Pedido ${o.os.toString().padStart(3, '0')} entregue")
                            carga.recarregar()
                        } catch (e: Exception) { app.avisar(e.message ?: "Não deu para marcar") }
                    }
                }) { Text("Entregue") }
            },
            dismissButton = { TextButton({ entregando = null }) { Text("Cancelar") } },
        )
    }
}

/** Cartão de número com a faixa de cor no topo (ciano, magenta, amarelo, preto), como no PC. */
@Composable
private fun Numero(modifier: Modifier, faixa: Color, rotulo: String, valor: String, sub: String, alerta: Boolean = false, progresso: Float? = null) {
    val c = JR.cores
    Cartao(modifier.height(118.dp), preenchimento = 0.dp) {
        Column(Modifier.fillMaxSize()) {
            Box(Modifier.fillMaxWidth().padding(horizontal = 14.dp).height(4.dp).clip(RoundedCornerShape(bottomStart = 4.dp, bottomEnd = 4.dp)).background(faixa))
            Column(Modifier.padding(14.dp).fillMaxHeight(), verticalArrangement = Arrangement.SpaceBetween) {
                Text(rotulo, style = MaterialTheme.typography.labelMedium, color = c.texto2, maxLines = 2)
                Column {
                    Text(valor, fontSize = 30.sp, fontWeight = FontWeight.SemiBold, color = if (alerta) c.alerta else c.texto)
                    if (progresso != null) {
                        val p by animateFloatAsState(progresso, tween(900), label = "p")
                        Box(Modifier.padding(vertical = 4.dp).fillMaxWidth().height(5.dp).clip(CircleShape).background(c.sup)) {
                            Box(Modifier.fillMaxWidth(p).fillMaxHeight().clip(CircleShape).background(c.ok))
                        }
                    }
                    Text(sub, style = MaterialTheme.typography.bodySmall, color = c.texto3, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    }
}

@Composable
fun Secao(titulo: String, conta: String? = null) {
    Row(Modifier.padding(start = 20.dp, end = 20.dp, top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(titulo, style = MaterialTheme.typography.titleMedium, color = JR.cores.texto)
        if (conta != null) Text("  $conta", style = MaterialTheme.typography.titleMedium, color = JR.cores.texto3)
    }
}

/** Linha de orçamento da tela Início: OS, cliente, resumo, há quantos dias, valor e uma ação. */
@Composable
private fun Linha(o: ItemLista, modifier: Modifier, abrir: (Int) -> Unit, acao: @Composable () -> Unit) {
    val c = JR.cores
    Cartao(modifier.padding(horizontal = 16.dp).fillMaxWidth(), aoTocar = { abrir(o.id) }) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.Top) {
                OsTag(o.os)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(o.cliente, style = MaterialTheme.typography.titleMedium, color = c.texto, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(o.resumo, style = MaterialTheme.typography.bodySmall, color = c.texto3, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Spacer(Modifier.width(8.dp))
                Text(o.totalTexto, style = MaterialTheme.typography.titleMedium, color = c.texto)
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                val dias = o.diasParado ?: o.diasProducao
                if (dias != null) {
                    Row(
                        Modifier.clip(CircleShape).background(c.atencaoFundo).padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Icon(Icons.Outlined.Schedule, null, Modifier.size(14.dp), tint = c.atencaoForte)
                        Spacer(Modifier.width(5.dp))
                        Text(if (o.diasParado != null) "$dias dias" else haDias(dias), style = MaterialTheme.typography.labelMedium, color = c.atencaoForte)
                    }
                }
                Spacer(Modifier.weight(1f))
                acao()
            }
        }
    }
}
