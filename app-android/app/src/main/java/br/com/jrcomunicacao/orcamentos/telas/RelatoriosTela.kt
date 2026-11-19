package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Print
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.PrecisaPin
import br.com.jrcomunicacao.orcamentos.baixarEAbrir
import br.com.jrcomunicacao.orcamentos.ui.Botao
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.OsTag
import br.com.jrcomunicacao.orcamentos.ui.SeloStatus
import br.com.jrcomunicacao.orcamentos.ui.diaMes
import br.com.jrcomunicacao.orcamentos.ui.toque
import kotlinx.coroutines.launch
import org.json.JSONObject

/** Relatórios do PC, mês a mês: números, últimos 6 meses, para onde foi o dinheiro, rankings e pedidos aprovados. */
@Composable
fun RelatoriosTela(voltar: () -> Unit, abrir: (Int) -> Unit) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val escopo = rememberCoroutineScope()
    var mes by rememberSaveable { mutableStateOf("") }
    var baixando by remember { mutableStateOf<String?>(null) }
    val carga = rememberCarga("relatorio/$mes") { obj("/api/app/relatorio" + if (mes.isEmpty()) "" else "?mes=$mes") }
    val c = JR.cores

    fun pdf(tipo: String, d: JSONObject) {
        if (baixando != null) return
        baixando = tipo
        escopo.launch {
            try { baixarEAbrir(ctx, app.api, "/api/pdf?tipo=$tipo&de=${d.getString("de")}&ate=${d.getString("ate")}") }
            catch (e: PrecisaPin) { app.pedirPin() }
            catch (e: Exception) { app.avisar("Não deu para gerar o PDF: ${e.message}") }
            finally { baixando = null }
        }
    }

    Column(Modifier.fillMaxSize()) {
        BarraVoltar("Relatórios", null, voltar)
        ComCarga(carga) { d ->
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                item {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Seta(Icons.AutoMirrored.Outlined.KeyboardArrowLeft, "Mês anterior", true) { mes = d.getString("mesAnterior") }
                        Text(d.getString("rotulo").replaceFirstChar { it.uppercase() }, style = MaterialTheme.typography.titleLarge, color = c.texto,
                            textAlign = TextAlign.Center, modifier = Modifier.weight(1f))
                        Seta(Icons.AutoMirrored.Outlined.KeyboardArrowRight, "Próximo mês", !d.isNull("proximo")) { mes = d.getString("proximo") }
                    }
                }
                item {
                    val ant = d.getString("nomeAnterior")
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Kpi(Modifier.weight(1f), c.ciano, "Faturamento", d.getString("faturamento"), "$ant: ${d.getString("faturamentoAnterior")}", variacao(d, "varFaturamento"))
                            Kpi(Modifier.weight(1f), c.lucro, "Lucro (mão de obra)", d.getString("lucro"), "${d.getInt("lucroPct")}% do faturamento", variacao(d, "varLucro"), d.optBoolean("lucroNegativo"))
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Kpi(Modifier.weight(1f), c.magenta, "Pedidos aprovados", "${d.getInt("aprovados")} de ${d.getInt("orcados")}", "${d.getInt("taxa")}% · $ant ${d.getInt("taxaAnterior")}%", null)
                            Kpi(Modifier.weight(1f), c.amarelo, "Material (estimado)", d.getString("material"), "+ ${d.getString("instalacaoArte")} inst. e arte", null)
                        }
                    }
                }
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Botao(if (baixando == "relatorio") "Gerando…" else "Relatório", Modifier.weight(1f), Icons.Outlined.Print, ativo = baixando == null) { pdf("relatorio", d) }
                        Botao(if (baixando == "mes") "Gerando…" else "PDF do mês", Modifier.weight(1f), Icons.Outlined.Description, ativo = baixando == null) { pdf("mes", d) }
                    }
                }
                item { Bloco("Últimos 6 meses", "a parte verde é o lucro") { Colunas(d) } }
                item {
                    Bloco("Para onde foi o dinheiro") {
                        val ds = d.getJSONArray("dinheiro").lista { it }
                        if (ds.isEmpty()) Nada("Sem faturamento neste mês.")
                        val cores = listOf(c.lucro, c.ciano, c.amarelo)
                        ds.forEachIndexed { i, x -> LinhaValor(x.getString("rotulo"), "${x.getInt("pct")}%", x.getString("valor"), cores[i]) }
                    }
                }
                item {
                    Bloco("Serviços mais vendidos", "por faturamento") {
                        val ss = d.getJSONArray("servicos").lista { it }
                        if (ss.isEmpty()) Nada("Nenhum serviço vendido neste mês.")
                        ss.forEach { s ->
                            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(iconeCategoria(s.optString("icone")), null, Modifier.size(18.dp), tint = c.texto2)
                                    Spacer(Modifier.width(8.dp))
                                    Text(s.getString("categoria"), color = c.texto, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                                    Text(s.getString("valor"), color = c.texto)
                                }
                                Box(Modifier.fillMaxWidth().height(6.dp).clip(CircleShape).background(c.sup)) {
                                    Box(Modifier.fillMaxWidth(s.getDouble("fracao").toFloat()).fillMaxHeight().clip(CircleShape).background(c.texto2))
                                }
                            }
                        }
                    }
                }
                item {
                    Bloco("Material por fornecedor", "estimado pelos pedidos aprovados") {
                        val fs = d.getJSONArray("fornecedores").lista { it }
                        if (fs.isEmpty()) Nada("Sem material nos pedidos deste mês.")
                        fs.forEach { f -> LinhaValor(f.getString("nome"), "${f.getInt("pct")}%", f.getString("valor"), null) }
                    }
                }
                item {
                    Bloco("Clientes que mais compram") {
                        val cs = d.getJSONArray("clientes").lista { it }
                        if (cs.isEmpty()) Nada("Nenhum pedido aprovado neste mês.")
                        cs.forEachIndexed { i, x ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text("${i + 1}º", color = c.texto3, modifier = Modifier.width(30.dp))
                                Avatar(x.getString("nome"), 32)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(x.getString("nome"), color = c.texto, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(plural(x.getInt("pedidos"), "pedido", "pedidos"), color = c.texto3, style = MaterialTheme.typography.bodySmall)
                                }
                                Text(x.getString("valor"), color = c.texto)
                            }
                        }
                    }
                }
                item {
                    Bloco("Por atendente", "quantos orçamentos viraram pedido") {
                        val ats = d.getJSONArray("atendentes").lista { it }
                        if (ats.isEmpty()) Nada("Nenhum orçamento neste mês.")
                        ats.forEach { a ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Avatar(a.getString("nome"), 32)
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(a.getString("nome"), color = c.texto)
                                    Text("${a.getInt("aprovados")} de ${a.getInt("orcados")} aprovados · ${a.getInt("taxa")}%", color = c.texto3, style = MaterialTheme.typography.bodySmall)
                                }
                                Text(a.getString("valor"), color = c.texto)
                            }
                        }
                    }
                }
                val pedidos = d.getJSONArray("pedidos").lista { it }
                item {
                    Text("Pedidos aprovados no mês  ${pedidos.size}", style = MaterialTheme.typography.titleMedium, color = c.texto, modifier = Modifier.padding(top = 8.dp, start = 4.dp))
                }
                if (pedidos.isEmpty()) item { Nada("Nenhum pedido aprovado neste mês.") }
                items(pedidos, key = { it.getInt("id") }) { p ->
                    Cartao(Modifier.fillMaxWidth(), aoTocar = { abrir(p.getInt("id")) }, preenchimento = 14.dp) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            OsTag(p.getInt("os"))
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(p.getString("cliente"), style = MaterialTheme.typography.titleMedium, color = c.texto, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text("${diaMes(p.getString("aprovado"))} · lucro ${p.getString("lucro")}", style = MaterialTheme.typography.bodySmall, color = c.texto3)
                            }
                            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(p.getString("total"), style = MaterialTheme.typography.titleMedium, color = c.texto)
                                SeloStatus(p.getString("status"), p.getString("rotulo"))
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun plural(n: Int, um: String, varios: String) = "$n ${if (n == 1) um else varios}"
private fun variacao(d: JSONObject, k: String): Int? = if (d.isNull(k)) null else d.getInt(k)

@Composable
private fun Seta(icone: androidx.compose.ui.graphics.vector.ImageVector, rotulo: String, ativa: Boolean, aoTocar: () -> Unit) {
    val c = JR.cores
    Icon(icone, rotulo, Modifier.size(48.dp).clip(CircleShape).then(if (ativa) Modifier.toque(CircleShape, 0.9f, aoTocar) else Modifier).padding(10.dp),
        tint = if (ativa) c.texto else c.borda)
}

@Composable
private fun Kpi(modifier: Modifier, faixa: Color, rotulo: String, valor: String, sub: String, variacao: Int?, alerta: Boolean = false) {
    val c = JR.cores
    Cartao(modifier, preenchimento = 0.dp) {
        Column {
            Box(Modifier.fillMaxWidth().padding(horizontal = 14.dp).height(4.dp).clip(RoundedCornerShape(bottomStart = 4.dp, bottomEnd = 4.dp)).background(faixa))
            Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(rotulo, style = MaterialTheme.typography.labelMedium, color = c.texto2)
                Text(valor, fontSize = 20.sp, fontWeight = FontWeight.SemiBold, color = if (alerta) c.alerta else c.texto, maxLines = 1)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(sub, style = MaterialTheme.typography.bodySmall, color = c.texto3, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                    if (variacao != null) Text(
                        (if (variacao > 0) " ▲ " else if (variacao < 0) " ▼ " else " = ") + "${Math.abs(variacao)}%",
                        style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold,
                        color = if (variacao > 0) c.ok else if (variacao < 0) c.alerta else c.texto3,
                    )
                }
            }
        }
    }
}

@Composable
private fun Bloco(titulo: String, dica: String? = null, conteudo: @Composable () -> Unit) {
    val c = JR.cores
    Cartao(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Column {
                Text(titulo, style = MaterialTheme.typography.titleMedium, color = c.texto)
                if (dica != null) Text(dica, style = MaterialTheme.typography.bodySmall, color = c.texto3)
            }
            conteudo()
        }
    }
}

@Composable
private fun Nada(texto: String) = Text(texto, color = JR.cores.texto3, style = MaterialTheme.typography.bodyMedium)

@Composable
private fun LinhaValor(rotulo: String, pct: String, valor: String, cor: Color?) {
    val c = JR.cores
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (cor != null) { Box(Modifier.size(10.dp).clip(CircleShape).background(cor)); Spacer(Modifier.width(8.dp)) }
        Text(rotulo, color = c.texto, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(pct, color = c.texto3, modifier = Modifier.padding(horizontal = 10.dp))
        Text(valor, color = c.texto)
    }
}

/** Colunas do faturamento dos 6 meses; a base verde é o lucro (igual ao gráfico do PC). O mês escolhido fica forte. */
@Composable
private fun Colunas(d: JSONObject) {
    val c = JR.cores
    val h = d.getJSONArray("historico").lista { it }
    val maior = h.maxOf { it.getLong("faturamento") }
    if (maior <= 0) { Nada("Sem faturamento nos últimos 6 meses."); return }
    Column {
        Canvas(Modifier.fillMaxWidth().height(150.dp)) {
            val slot = size.width / h.size
            val bw = slot * 0.5f
            h.forEachIndexed { i, m ->
                val ult = i == h.size - 1
                val x = slot * i + (slot - bw) / 2
                val fat = m.getLong("faturamento") / (maior * 1.05f) * size.height
                val luc = m.getLong("lucro") / (maior * 1.05f) * size.height
                drawRoundRect(c.ciano.copy(alpha = if (ult) 0.9f else 0.35f), Offset(x, size.height - fat), Size(bw, fat), CornerRadius(8f, 8f))
                drawRect(c.lucro.copy(alpha = if (ult) 1f else 0.45f), Offset(x, size.height - luc), Size(bw, luc))
            }
        }
        Row(Modifier.padding(top = 6.dp)) {
            h.forEachIndexed { i, m ->
                Text(m.getString("mes"), Modifier.weight(1f), textAlign = TextAlign.Center, style = MaterialTheme.typography.bodySmall,
                    color = if (i == h.size - 1) c.texto else c.texto3, fontWeight = if (i == h.size - 1) FontWeight.SemiBold else FontWeight.Normal)
            }
        }
    }
}
