package br.com.jrcomunicacao.orcamentos.telas

import android.content.Context
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.PrecisaPin
import br.com.jrcomunicacao.orcamentos.ui.Botao
import br.com.jrcomunicacao.orcamentos.ui.Campo
import br.com.jrcomunicacao.orcamentos.ui.CampoNumero
import br.com.jrcomunicacao.orcamentos.ui.CampoReais
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.Escolha
import br.com.jrcomunicacao.orcamentos.ui.Esqueleto
import br.com.jrcomunicacao.orcamentos.ui.FalhaTela
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.TipoBotao
import br.com.jrcomunicacao.orcamentos.ui.numeroTexto
import br.com.jrcomunicacao.orcamentos.ui.reais
import br.com.jrcomunicacao.orcamentos.ui.toque
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

private val CAMPOS_CLIENTE = listOf("id", "nome", "documento", "telefone", "rua", "numero", "bairro", "cidade")

/** Item sendo escolhido/editado por cima do editor. */
private sealed interface Janela {
    data object Produtos : Janela
    data class Item(val produtoId: Int?, val indice: Int?) : Janela
}

/**
 * Montar ou editar um orçamento pelo celular, com as mesmas regras do PC: preço de cada item e totais vêm
 * do computador (/api/app/calcular e /api/app/previa) e o salvar é o mesmo `repo:salvarOrcamento`.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EditorTela(id: Int?, fechar: () -> Unit, salvo: (Int) -> Unit) {
    val app = LocalApp.current
    val prefs = LocalContext.current.getSharedPreferences("jr", Context.MODE_PRIVATE)
    val escopo = rememberCoroutineScope()
    val c = JR.cores

    var o by remember { mutableStateOf<JSONObject?>(null) }
    var equipe by remember { mutableStateOf(listOf<String>()) }
    var formas by remember { mutableStateOf(listOf<String>()) }
    var prazoEditado by remember { mutableStateOf(false) }
    var entradaEditada by remember { mutableStateOf(false) }
    var alterado by remember { mutableStateOf(false) }
    var resumo by remember { mutableStateOf<JSONObject?>(null) }
    var erro by remember { mutableStateOf<String?>(null) }
    var vez by remember { mutableStateOf(0) }
    var janela by remember { mutableStateOf<Janela?>(null) }
    var descartar by remember { mutableStateOf(false) }
    var salvando by remember { mutableStateOf(false) }
    var maisDados by remember { mutableStateOf(false) }
    var tipoDesc by remember { mutableStateOf("reais") }
    var termo by remember { mutableStateOf("") }
    var sugestoes by remember { mutableStateOf(listOf<JSONObject>()) }
    var nomeBase by remember { mutableStateOf("") }

    LaunchedEffect(vez) {
        try {
            val d = app.api.obj(if (id == null) "/api/app/novo" else "/api/app/editar/$id")
            val novo = d.getJSONObject("orcamento")
            equipe = d.getJSONArray("equipe").let { a -> (0 until a.length()).map { a.getString(it) } }
            formas = d.getJSONArray("formas").let { a -> (0 until a.length()).map { a.getString(it) } }
            prazoEditado = d.optBoolean("prazoEditado"); entradaEditada = d.optBoolean("entradaEditada")
            if (novo.optString("atendente").isBlank()) {
                val lembrado = prefs.getString("atendente", null)
                novo.put("atendente", lembrado?.takeIf { it in equipe } ?: equipe.firstOrNull() ?: "")
            }
            novo.optJSONObject("desconto")?.let { tipoDesc = it.optString("tipo", "reais") }
            nomeBase = novo.getJSONObject("cliente").optString("nome")
            o = novo; erro = null
        } catch (x: CancellationException) { throw x }
        catch (x: PrecisaPin) { app.pedirPin() }
        catch (x: Exception) { erro = x.message ?: "O computador da loja não respondeu" }
    }

    // totais (e prazo/entrada automáticos enquanto ninguém mexeu neles) calculados pelo PC
    LaunchedEffect(o?.toString(), prazoEditado, entradaEditada) {
        val atual = o ?: return@LaunchedEffect
        delay(300)
        try {
            val r = app.api.post("/api/app/previa", JSONObject().put("orcamento", atual).put("prazoEditado", prazoEditado).put("entradaEditada", entradaEditada))
            resumo = r.getJSONObject("resumo")
            if (atual.optString("prazo") != r.optString("prazo") || atual.optDouble("entradaPct") != r.optDouble("entradaPct"))
                o = o?.copia()?.put("prazo", r.optString("prazo"))?.put("entradaPct", r.get("entradaPct"))
        } catch (x: CancellationException) { throw x }
        catch (x: PrecisaPin) { app.pedirPin() }
        catch (_: Exception) { /* o resumo fica o último; salvar avisa se o PC não responder */ }
    }

    LaunchedEffect(termo) {
        if (termo.isBlank()) { sugestoes = emptyList(); return@LaunchedEffect }
        delay(250)
        try { sugestoes = app.api.lista("/api/app/clientes?q=" + URLEncoder.encode(termo, "UTF-8")).lista { it }.take(5) }
        catch (x: CancellationException) { throw x }
        catch (_: Exception) { /* a busca é só uma ajuda */ }
    }

    /** Toda mudança da pessoa passa aqui (marca "alterado" para perguntar antes de sair sem salvar). */
    fun mudar(f: JSONObject.() -> Unit) { o = o?.copia()?.apply(f); alterado = true }
    fun mudarCliente(k: String, v: Any?) = mudar { getJSONObject("cliente").poe(k, v) }

    fun salvar() {
        val atual = o ?: return
        if (salvando) return
        salvando = true
        escopo.launch {
            try {
                val v = app.api.canal("repo:salvarOrcamento", atual) as JSONObject
                prefs.edit().putString("atendente", atual.optString("atendente")).apply()
                alterado = false
                app.avisar(if (id == null) "Orçamento ${v.getInt("os").toString().padStart(3, '0')} salvo" else "Alterações salvas")
                salvo(v.getInt("id"))
            } catch (x: PrecisaPin) { app.pedirPin() }
            catch (x: Exception) { app.avisar(x.message ?: "Não deu para salvar") }
            finally { salvando = false }
        }
    }

    BackHandler(enabled = alterado && janela == null) { descartar = true }

    val atual = o
    when {
        atual == null && erro != null -> Column { BarraVoltar("Orçamento", null, fechar); FalhaTela(erro!!) { erro = null; vez++ } }
        atual == null -> Column { BarraVoltar(if (id == null) "Novo orçamento" else "Editar orçamento", null, fechar); Esqueleto() }
        janela == Janela.Produtos -> EscolherProduto(fechar = { janela = null }, escolher = { janela = Janela.Item(it, null) }, avulso = { janela = Janela.Item(null, null) })
        janela is Janela.Item -> {
            val j = janela as Janela.Item
            val itens = atual.getJSONArray("itens")
            ItemTela(j.produtoId, j.indice?.let { itens.getJSONObject(it) }, fechar = { janela = null }) { item ->
                mudar {
                    val lista = getJSONArray("itens")
                    if (j.indice == null) lista.put(item) else lista.put(j.indice, item)
                }
                janela = null
            }
        }
        else -> Column(Modifier.fillMaxSize().imePadding()) {
            BarraVoltar(if (id == null) "Novo orçamento" else "Editar orçamento", atual.optInt("os").takeIf { !atual.isNull("os") }) {
                if (alterado) descartar = true else fechar()
            }
            Column(
                Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 4.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                val cli = atual.getJSONObject("cliente")
                Secao("Cliente") {
                    Campo("Nome", cli.optString("nome"), { v ->
                        mudar { getJSONObject("cliente").put("nome", v).apply { if (v != nomeBase) poe("id", null) } }
                        termo = v
                    }, Modifier.fillMaxWidth())
                    sugestoes.filter { s -> !(s.optString("nome") == cli.optString("nome") && !cli.isNull("id")) }.forEach { s ->
                        Row(
                            Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).background(c.sup).toque(RoundedCornerShape(10.dp)) {
                                mudar { put("cliente", JSONObject().apply { CAMPOS_CLIENTE.forEach { k -> poe(k, s.opt(k)?.takeIf { it != JSONObject.NULL }) } }) }
                                nomeBase = s.optString("nome"); termo = ""; sugestoes = emptyList()
                            }.padding(12.dp),
                        ) {
                            Text(s.optString("nome"), color = c.texto, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                            Text(s.optString("telefone"), color = c.texto3)
                        }
                    }
                    Campo("WhatsApp", cli.optString("telefone"), { mudarCliente("telefone", it) }, Modifier.fillMaxWidth(), "(67) 99999-9999", KeyboardType.Phone)
                    Text(if (maisDados) "− CPF/CNPJ e endereço" else "+ CPF/CNPJ e endereço", color = c.ciano,
                        modifier = Modifier.clip(RoundedCornerShape(8.dp)).toque(RoundedCornerShape(8.dp)) { maisDados = !maisDados }.padding(vertical = 6.dp))
                    if (maisDados) {
                        Campo("CPF / CNPJ", cli.optString("documento"), { mudarCliente("documento", it) }, Modifier.fillMaxWidth(), teclado = KeyboardType.Number)
                        Campo("Rua", cli.optString("rua"), { mudarCliente("rua", it) }, Modifier.fillMaxWidth())
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Campo("Número", cli.optString("numero"), { mudarCliente("numero", it) }, Modifier.weight(1f))
                            Campo("Bairro", cli.optString("bairro"), { mudarCliente("bairro", it) }, Modifier.weight(2f))
                        }
                        Campo("Cidade", cli.optString("cidade"), { mudarCliente("cidade", it) }, Modifier.fillMaxWidth())
                    }
                    val atendente = atual.optString("atendente")
                    Text("Atendente", style = MaterialTheme.typography.labelMedium, color = c.texto3)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        (equipe + listOf(atendente).filter { it.isNotBlank() && it !in equipe }).forEach { n ->
                            Escolha(n, n == atendente) { mudar { put("atendente", n) } }
                        }
                    }
                }

                val itens = atual.getJSONArray("itens").lista { it }
                Secao("Itens") {
                    itens.forEachIndexed { i, it ->
                        if (i > 0) HorizontalDivider(color = c.borda)
                        val e = it.getJSONObject("entrada")
                        val qtd = e.numOu("quantidade") ?: e.numOu("loteQtd")
                        val total = it.getJSONObject("calculado").centOu("total")
                        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(10.dp)).toque(RoundedCornerShape(10.dp), 0.98f) {
                            janela = Janela.Item(e.optInt("produtoId").takeIf { _ -> !e.isNull("produtoId") }, i)
                        }.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(it.optString("descricao"), color = c.texto, style = MaterialTheme.typography.bodyLarge)
                                if (qtd != null) Text("${numeroTexto(qtd)}×", color = c.texto3, style = MaterialTheme.typography.bodySmall)
                            }
                            Text(total?.let(::reais) ?: "sem preço", color = c.texto, style = MaterialTheme.typography.titleMedium)
                            Icon(Icons.Outlined.DeleteOutline, "Remover item", Modifier.size(44.dp).clip(CircleShape).toque(CircleShape, 0.9f) {
                                mudar { put("itens", JSONArray(getJSONArray("itens").lista { x -> x }.filterIndexed { n, _ -> n != i })) }
                            }.padding(10.dp), tint = c.texto3)
                        }
                    }
                    Botao("Adicionar produto", Modifier.fillMaxWidth(), Icons.Outlined.Add) { janela = Janela.Produtos }
                }

                Secao("Condições") {
                    Campo("Prazo de entrega", atual.optString("prazo"), { v -> prazoEditado = v.isNotBlank(); mudar { put("prazo", v) } }, Modifier.fillMaxWidth())
                    CampoNumero("Validade", atual.optDouble("validadeDias"), { v -> if (v != null && v >= 0) mudar { put("validadeDias", Math.round(v).toInt()) } }, Modifier.fillMaxWidth(), sufixo = "dias")
                    Text("Forma de pagamento", style = MaterialTheme.typography.labelMedium, color = c.texto3)
                    val pag = atual.getJSONArray("pagamento").let { a -> (0 until a.length()).map { a.getString(it) } }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        (formas + pag.filter { it !in formas }).forEach { f ->
                            Escolha(f, f in pag) { mudar { put("pagamento", JSONArray(if (f in pag) pag - f else pag + f)) } }
                        }
                    }
                    Campo("Observações", atual.optString("observacoes"), { v -> mudar { put("observacoes", v) } }, Modifier.fillMaxWidth(), linhas = 3)
                }

                Secao("Resumo") {
                    val r = resumo
                    Linha("Subtotal (${itens.size} ${if (itens.size == 1) "item" else "itens"})", r?.optString("subtotal") ?: "—")
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Escolha("R$", tipoDesc == "reais") { if (tipoDesc != "reais") { tipoDesc = "reais"; mudar { poe("desconto", null) } } }
                        Escolha("%", tipoDesc == "pct") { if (tipoDesc != "pct") { tipoDesc = "pct"; mudar { poe("desconto", null) } } }
                        val d = atual.optJSONObject("desconto")
                        key(tipoDesc) {
                            if (tipoDesc == "reais") CampoReais("Desconto", d?.centOu("valor"), { v ->
                                mudar { poe("desconto", v?.takeIf { it > 0 }?.let { JSONObject().put("tipo", "reais").put("valor", it) }) }
                            }, Modifier.weight(1f))
                            else CampoNumero("Desconto", d?.numOu("valor"), { v ->
                                mudar { poe("desconto", v?.takeIf { it > 0 }?.let { JSONObject().put("tipo", "pct").put("valor", it) }) }
                            }, Modifier.weight(1f), sufixo = "%")
                        }
                    }
                    if (r != null && (!r.isNull("minimo") || !atual.optBoolean("aplicarMinimo"))) {
                        if (!r.isNull("minimo")) Text("Valor mínimo do pedido aplicado (+${r.optString("minimo")}).", color = c.atencaoForte, style = MaterialTheme.typography.bodySmall)
                        Escolha("Aplicar valor mínimo", atual.optBoolean("aplicarMinimo")) { mudar { put("aplicarMinimo", !optBoolean("aplicarMinimo")) } }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        CampoNumero("Entrada", atual.optDouble("entradaPct"), { v ->
                            if (v != null && v >= 0) { entradaEditada = true; mudar { put("entradaPct", minOf(100.0, v)) } }
                        }, Modifier.weight(1f), sufixo = "%")
                        Column(Modifier.weight(1f)) {
                            Text(r?.optString("entrada") ?: "—", color = c.texto, style = MaterialTheme.typography.titleMedium)
                            Text("na retirada ${r?.optString("restante") ?: "—"}", color = c.texto3, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    if (r != null) Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.okFundo).padding(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Lucro estimado", color = c.texto2, modifier = Modifier.weight(1f))
                        Text(r.optString("lucro") + (if (r.isNull("lucroPct")) "" else " · ${r.optInt("lucroPct")}%"), color = c.lucro, fontWeight = FontWeight.SemiBold)
                    }
                }
                Spacer(Modifier.size(8.dp))
            }
            // total e salvar sempre à vista
            Row(Modifier.fillMaxWidth().background(c.cartao).padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Total", color = c.texto3, style = MaterialTheme.typography.labelMedium)
                    Text(resumo?.optString("total") ?: "—", color = c.texto, fontSize = 24.sp, fontWeight = FontWeight.SemiBold)
                }
                Botao(if (salvando) "Salvando…" else "Salvar", icone = Icons.Outlined.Check, tipo = TipoBotao.Principal, ativo = !salvando) { salvar() }
            }
        }
    }

    if (descartar) AlertDialog(
        onDismissRequest = { descartar = false },
        title = { Text("Sair sem salvar?") },
        text = { Text("As alterações deste orçamento vão se perder.") },
        confirmButton = { TextButton({ descartar = false; alterado = false; fechar() }) { Text("Sair sem salvar", color = c.alerta) } },
        dismissButton = { TextButton({ descartar = false }) { Text("Continuar editando") } },
    )
}

@Composable
private fun Secao(titulo: String, conteudo: @Composable () -> Unit) {
    Cartao(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = JR.cores.texto)
            conteudo()
        }
    }
}

@Composable
private fun Linha(rotulo: String, valor: String) {
    Row { Text(rotulo, color = JR.cores.texto2, modifier = Modifier.weight(1f)); Text(valor, color = JR.cores.texto) }
}

