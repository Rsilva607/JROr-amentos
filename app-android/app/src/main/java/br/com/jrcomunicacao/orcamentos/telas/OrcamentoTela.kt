package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Edit
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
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
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.Orcamento
import br.com.jrcomunicacao.orcamentos.PrecisaPin
import br.com.jrcomunicacao.orcamentos.Transicao
import br.com.jrcomunicacao.orcamentos.abrirLink
import br.com.jrcomunicacao.orcamentos.baixarEAbrir
import br.com.jrcomunicacao.orcamentos.orcamento
import br.com.jrcomunicacao.orcamentos.qtdTexto
import br.com.jrcomunicacao.orcamentos.ui.Botao
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.OsTag
import br.com.jrcomunicacao.orcamentos.ui.TipoBotao
import br.com.jrcomunicacao.orcamentos.ui.corStatus
import br.com.jrcomunicacao.orcamentos.ui.dataBr
import br.com.jrcomunicacao.orcamentos.ui.toque
import kotlinx.coroutines.launch

private val ETAPAS = listOf("aguardando" to "Aguardando", "producao" to "Em produção", "entregue" to "Entregue")

/** Rótulo do botão de cada mudança de status, como no PC. */
private fun rotuloAcao(t: Transicao) = when (t.para) {
    "producao" -> "Aprovado — iniciar produção"
    "entregue" -> "Marcar como entregue"
    "cancelado" -> "Cancelar pedido"
    "aguardando" -> "Voltar para aguardando"
    else -> t.rotulo
}

@Composable
fun OrcamentoTela(id: Int, voltar: () -> Unit, editar: () -> Unit) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    val carga = rememberCarga("orcamento/$id") { orcamento(obj("/api/app/orcamento/$id")) }
    var confirmar by remember { mutableStateOf<Transicao?>(null) }
    var baixando by remember { mutableStateOf<String?>(null) }

    fun pdf(tipo: String) {
        if (baixando != null) return
        baixando = tipo
        escopo.launch {
            try { baixarEAbrir(ctx, app.api, "/api/pdf?tipo=$tipo&id=$id") }
            catch (e: PrecisaPin) { app.pedirPin() }
            catch (e: Exception) { app.avisar("Não deu para gerar o PDF: ${e.message}") }
            finally { baixando = null }
        }
    }

    Column(Modifier.fillMaxSize()) {
        val o = carga.dados
        BarraVoltar(if (o?.ehOs == true) "Ordem de Serviço" else "Orçamento", o?.os, voltar)
        ComCarga(carga) { o ->
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                item { Etapas(o) }
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Botao("Enviar pelo WhatsApp", Modifier.fillMaxWidth(), Icons.Outlined.ChatBubbleOutline, TipoBotao.Zap) {
                            val url = o.whatsapp
                            if (url == null) app.avisar("Informe o WhatsApp do cliente com DDD")
                            else escopo.launch {
                                abrirLink(ctx, url)
                                try { app.api.canal("repo:registrarEnvio", id) } catch (_: Exception) { }
                            }
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Botao(if (baixando == "cliente") "Gerando…" else "PDF do cliente", Modifier.weight(1f), Icons.Outlined.Description, ativo = baixando == null) { pdf("cliente") }
                            Botao(if (baixando == "interno") "Gerando…" else "PDF interno", Modifier.weight(1f), Icons.Outlined.Lock, ativo = baixando == null) { pdf("interno") }
                        }
                    }
                }
                item { Botao("Editar orçamento", Modifier.fillMaxWidth(), Icons.Outlined.Edit, aoTocar = editar) }
                item { CartaoCliente(o) }
                item {
                    Cartao(Modifier.fillMaxWidth()) {
                        Column {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("Itens", style = MaterialTheme.typography.titleMedium, color = JR.cores.texto, modifier = Modifier.weight(1f))
                                Text("${o.itens.size} ${if (o.itens.size == 1) "item" else "itens"} · ${o.resumo.subtotal}", style = MaterialTheme.typography.bodySmall, color = JR.cores.texto3)
                            }
                            o.itens.forEachIndexed { i, it ->
                                if (i > 0) HorizontalDivider(color = JR.cores.borda)
                                Row(Modifier.padding(vertical = 12.dp), verticalAlignment = Alignment.Top) {
                                    Column(Modifier.weight(1f)) {
                                        Text(it.descricao, style = MaterialTheme.typography.bodyLarge, color = JR.cores.texto)
                                        Text("${qtdTexto(it.qtd)}×" + (it.unitarioTexto?.let { u -> "  ·  $u / un" } ?: ""), style = MaterialTheme.typography.bodySmall, color = JR.cores.texto3)
                                    }
                                    Spacer(Modifier.width(10.dp))
                                    Text(it.totalTexto, style = MaterialTheme.typography.titleMedium, color = JR.cores.texto)
                                }
                            }
                            if (o.itens.isEmpty()) Text("Sem itens", color = JR.cores.texto3, modifier = Modifier.padding(vertical = 12.dp))
                        }
                    }
                }
                item { CartaoTotal(o) }
                item { CartaoCondicoes(o) }
                // a ação que avança o pedido vem primeiro; cancelar fica por último, em vermelho
                items(o.transicoes.sortedBy { listOf("producao", "entregue", "aguardando", "cancelado").indexOf(it.para) }, key = { it.para }) { t ->
                    Botao(rotuloAcao(t), Modifier.fillMaxWidth(), tipo = when (t.para) { "producao", "entregue" -> TipoBotao.Principal; "cancelado" -> TipoBotao.Perigo; else -> TipoBotao.Comum }) { confirmar = t }
                }
            }
        }
    }

    confirmar?.let { t ->
        AlertDialog(
            onDismissRequest = { confirmar = null },
            title = { Text("${rotuloAcao(t)}?") },
            text = {
                Text(when (t.para) {
                    "entregue" -> "Depois de entregue, não pode mais voltar para produção."
                    "cancelado" -> "O pedido sai das listas de aguardando e produção."
                    "producao" -> "O orçamento vira Ordem de Serviço com o mesmo número."
                    else -> "O pedido volta para aguardando resposta."
                })
            },
            confirmButton = {
                TextButton({
                    confirmar = null
                    val o = carga.dados ?: return@TextButton
                    escopo.launch {
                        try {
                            app.api.canal("repo:mudarStatus", id, t.para, o.versao)
                            app.avisar("Agora: ${t.rotulo}")
                            carga.recarregar()
                        } catch (e: PrecisaPin) { app.pedirPin() }
                        catch (e: Exception) { app.avisar(e.message ?: "Não deu para mudar o status") }
                    }
                }) { Text("Confirmar") }
            },
            dismissButton = { TextButton({ confirmar = null }) { Text("Voltar") } },
        )
    }
}

@Composable
fun BarraVoltar(titulo: String, os: Int?, voltar: () -> Unit) {
    val c = JR.cores
    Row(Modifier.fillMaxWidth().padding(start = 8.dp, end = 16.dp, top = 8.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(Icons.AutoMirrored.Outlined.ArrowBack, "Voltar", Modifier.size(48.dp).clip(CircleShape).toque(CircleShape, 0.9f, voltar).padding(12.dp), tint = c.texto)
        Text(titulo, style = MaterialTheme.typography.titleLarge, color = c.texto, modifier = Modifier.padding(end = 10.dp))
        if (os != null) OsTag(os, grande = true)
    }
}

/** As três etapas do pedido, com a atual destacada (cancelado aparece à parte). */
@Composable
private fun Etapas(o: Orcamento) {
    val c = JR.cores
    Cartao(Modifier.fillMaxWidth(), preenchimento = 14.dp) {
        if (o.status == "cancelado") {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(10.dp).clip(CircleShape).background(corStatus("cancelado")))
                Spacer(Modifier.width(8.dp))
                Text("Pedido cancelado", color = c.texto2, style = MaterialTheme.typography.titleMedium)
            }
            return@Cartao
        }
        val atual = ETAPAS.indexOfFirst { it.first == o.status }
        Row(verticalAlignment = Alignment.CenterVertically) {
            ETAPAS.forEachIndexed { i, (_, nome) ->
                val feito = i <= atual
                Box(
                    Modifier.size(26.dp).clip(CircleShape).background(if (i == atual) c.amarelo else if (feito) c.texto else c.sup),
                    contentAlignment = Alignment.Center,
                ) { Text("${i + 1}", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = if (i == atual) Color(0xFF1C2230) else if (feito) c.inv else c.texto3) }
                if (i == atual) Text(" $nome", style = MaterialTheme.typography.labelLarge, color = c.texto, maxLines = 1)
                if (i < ETAPAS.size - 1) Box(Modifier.weight(1f).padding(horizontal = 6.dp).height(2.dp).background(if (i < atual) c.texto else c.borda))
            }
        }
    }
}

@Composable
private fun CartaoCliente(o: Orcamento) {
    val c = JR.cores
    Cartao(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Avatar(o.cliente.nome)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(o.cliente.nome.ifBlank { "sem nome" }, style = MaterialTheme.typography.titleMedium, color = c.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    if (o.cliente.telefone.isNotBlank()) Text(o.cliente.telefone, style = MaterialTheme.typography.bodySmall, color = c.texto3)
                }
            }
            Dado("Data", "${dataBr(o.data)} · válido por ${o.validadeDias} dias")
            Dado("Atendente", o.atendente)
            if (o.cliente.documento.isNotBlank()) Dado("CPF/CNPJ", o.cliente.documento)
            if (o.cliente.endereco.isNotBlank()) Dado("Endereço", o.cliente.endereco)
        }
    }
}

@Composable
private fun Dado(rotulo: String, valor: String) {
    Row {
        Text(rotulo, style = MaterialTheme.typography.bodyMedium, color = JR.cores.texto3, modifier = Modifier.width(96.dp))
        Text(valor, style = MaterialTheme.typography.bodyMedium, color = JR.cores.texto)
    }
}

/** Total no cartão escuro, como o resumo do PC, com entrada, restante e lucro. */
@Composable
private fun CartaoTotal(o: Orcamento) {
    val c = JR.cores
    val r = o.resumo
    Cartao(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Linha("Subtotal", r.subtotal)
            r.desconto?.let { Linha("Desconto", "− $it") }
            r.minimo?.let { Linha("Ajuste do valor mínimo", "+ $it") }
            Column(Modifier.fillMaxWidth().clip(androidx.compose.foundation.shape.RoundedCornerShape(14.dp)).background(c.texto).padding(16.dp)) {
                // cor da tinta como fundo: escuro no tema claro, claro no tema escuro (sempre o bloco que mais chama atenção)
                Text("Total", color = c.inv.copy(alpha = 0.7f), style = MaterialTheme.typography.labelMedium)
                Text(r.total, color = c.inv, fontSize = 30.sp, fontWeight = FontWeight.SemiBold)
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Mini(Modifier.weight(1f), "Entrada (${r.entradaPct}%)", r.entrada)
                Mini(Modifier.weight(1f), "Na retirada", r.restante)
            }
            Row(
                Modifier.fillMaxWidth().clip(androidx.compose.foundation.shape.RoundedCornerShape(12.dp)).background(c.okFundo).padding(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text("Lucro estimado", color = c.texto2, modifier = Modifier.weight(1f))
                Text(r.lucro + (r.lucroPct?.let { " · $it%" } ?: ""), color = c.lucro, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun Linha(rotulo: String, valor: String) {
    Row { Text(rotulo, color = JR.cores.texto2, modifier = Modifier.weight(1f)); Text(valor, color = JR.cores.texto) }
}

@Composable
private fun Mini(modifier: Modifier, rotulo: String, valor: String) {
    Column(modifier.clip(androidx.compose.foundation.shape.RoundedCornerShape(12.dp)).background(JR.cores.sup).padding(12.dp)) {
        Text(rotulo, style = MaterialTheme.typography.labelMedium, color = JR.cores.texto3)
        Text(valor, style = MaterialTheme.typography.titleMedium, color = JR.cores.texto)
    }
}

@Composable
private fun CartaoCondicoes(o: Orcamento) {
    if (o.prazo.isBlank() && o.pagamento.isEmpty() && o.observacoes.isBlank()) return
    Cartao(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("Condições", style = MaterialTheme.typography.titleMedium, color = JR.cores.texto)
            if (o.prazo.isNotBlank()) Dado("Prazo", o.prazo)
            if (o.pagamento.isNotEmpty()) Dado("Pagamento", o.pagamento.joinToString(", "))
            if (o.observacoes.isNotBlank()) Dado("Obs.", o.observacoes)
        }
    }
}

/** Iniciais do nome numa bolinha colorida (cores CMY suaves, como os avatares do PC). */
@Composable
fun Avatar(nome: String, tamanho: Int = 44) {
    val c = JR.cores
    val partes = nome.trim().split(Regex("\\s+")).filter { it.isNotBlank() && it.first().isLetterOrDigit() }
    val ini = (partes.firstOrNull()?.take(1).orEmpty() + (if (partes.size > 1) partes.last().take(1) else "")).uppercase()
    val fundos = listOf(Color(0x2905ACE6), Color(0x1FFF0A8C), Color(0x59FFE900), Color(0x241F7A3D))
    Box(Modifier.size(tamanho.dp).clip(CircleShape).background(fundos[(nome.hashCode() and 0x7fffffff) % fundos.size]), contentAlignment = Alignment.Center) {
        Text(ini.ifEmpty { "?" }, fontWeight = FontWeight.SemiBold, color = c.texto, fontSize = (tamanho / 3).sp)
    }
}
