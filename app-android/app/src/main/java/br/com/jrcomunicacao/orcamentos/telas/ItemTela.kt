package br.com.jrcomunicacao.orcamentos.telas

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Book
import androidx.compose.material.icons.outlined.Bookmark
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.CardGiftcard
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.Checkroom
import androidx.compose.material.icons.outlined.ContactPage
import androidx.compose.material.icons.outlined.ContentCut
import androidx.compose.material.icons.outlined.CropPortrait
import androidx.compose.material.icons.outlined.CropSquare
import androidx.compose.material.icons.outlined.Draw
import androidx.compose.material.icons.outlined.EditNote
import androidx.compose.material.icons.outlined.Flag
import androidx.compose.material.icons.outlined.Handyman
import androidx.compose.material.icons.outlined.Image
import androidx.compose.material.icons.outlined.Inventory
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.Layers
import androidx.compose.material.icons.outlined.LocalShipping
import androidx.compose.material.icons.outlined.Palette
import androidx.compose.material.icons.outlined.Print
import androidx.compose.material.icons.outlined.Sell
import androidx.compose.material.icons.outlined.Signpost
import androidx.compose.material.icons.outlined.Star
import androidx.compose.material.icons.outlined.StickyNote2
import androidx.compose.material.icons.outlined.Store
import androidx.compose.material.icons.outlined.Straighten
import androidx.compose.material.icons.outlined.Work
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.PrecisaPin
import br.com.jrcomunicacao.orcamentos.ui.Botao
import br.com.jrcomunicacao.orcamentos.ui.CampoNumero
import br.com.jrcomunicacao.orcamentos.ui.CampoReais
import br.com.jrcomunicacao.orcamentos.ui.Campo
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.Escolha
import br.com.jrcomunicacao.orcamentos.ui.Esqueleto
import br.com.jrcomunicacao.orcamentos.ui.FalhaTela
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.TipoBotao
import br.com.jrcomunicacao.orcamentos.ui.Vazio
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/** Ícones das categorias: os nomes do lucide que o PC guarda, trocados pelo parecido do Material. */
private val ICONES: Map<String, ImageVector> = mapOf(
    "sticker" to Icons.Outlined.StickyNote2, "flag" to Icons.Outlined.Flag, "rectangle-vertical" to Icons.Outlined.CropPortrait,
    "ribbon" to Icons.Outlined.Bookmark, "square" to Icons.Outlined.CropSquare, "signpost" to Icons.Outlined.Signpost,
    "store" to Icons.Outlined.Store, "printer" to Icons.Outlined.Print, "contact" to Icons.Outlined.ContactPage,
    "notebook" to Icons.Outlined.Book, "shirt" to Icons.Outlined.Checkroom, "gift" to Icons.Outlined.CardGiftcard,
    "pen-tool" to Icons.Outlined.Draw, "wrench" to Icons.Outlined.Build, "package" to Icons.Outlined.Inventory2,
    "box" to Icons.Outlined.Inventory, "layers" to Icons.Outlined.Layers, "scissors" to Icons.Outlined.ContentCut,
    "truck" to Icons.Outlined.LocalShipping, "palette" to Icons.Outlined.Palette, "tag" to Icons.Outlined.Sell,
    "image" to Icons.Outlined.Image, "ruler" to Icons.Outlined.Straighten, "hammer" to Icons.Outlined.Handyman,
    "briefcase" to Icons.Outlined.Work,
)
fun iconeCategoria(nome: String): ImageVector = ICONES[nome] ?: Icons.Outlined.Category

fun JSONObject.copia() = JSONObject(toString())
fun JSONObject.numOu(k: String): Double? = if (isNull(k)) null else optDouble(k)
fun JSONObject.centOu(k: String): Long? = if (isNull(k)) null else optLong(k)
fun JSONObject.poe(k: String, v: Any?): JSONObject = put(k, v ?: JSONObject.NULL)
fun <T> JSONArray.lista(f: (JSONObject) -> T): List<T> = (0 until length()).map { f(getJSONObject(it)) }

/** Lista de produtos para escolher: categorias com ícone, favoritos, busca e o item avulso. */
@Composable
fun EscolherProduto(fechar: () -> Unit, escolher: (Int) -> Unit, avulso: (() -> Unit)? = null, titulo: String = "Adicionar produto") {
    BackHandler(onBack = fechar)
    val carga = rememberCarga("catalogo") { obj("/api/app/catalogo") }
    var busca by rememberSaveable { mutableStateOf("") }
    var categoria by rememberSaveable { mutableStateOf<String?>(null) }
    var favoritos by rememberSaveable { mutableStateOf(false) }
    val c = JR.cores

    Column(Modifier.fillMaxSize().imePadding()) {
        BarraVoltar(titulo, null, fechar)
        ComCarga(carga) { d ->
            val termo = sem(busca.trim())
            val produtos = d.getJSONArray("produtos").lista { it }.filter { p ->
                (categoria == null || p.optString("categoria") == categoria) && (!favoritos || p.optBoolean("favorito")) &&
                    (termo.isEmpty() || sem(p.optString("nome")).contains(termo))
            }
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                item { CampoBusca(busca, { busca = it }, "Buscar produto", Modifier.padding(horizontal = 16.dp)) }
                item {
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        item { Escolha("Favoritos", favoritos, icone = Icons.Outlined.Star) { favoritos = !favoritos } }
                        items(d.getJSONArray("categorias").lista { it }) { cat ->
                            val nome = cat.optString("nome")
                            Escolha(nome, categoria == nome, icone = iconeCategoria(cat.optString("icone"))) { categoria = if (categoria == nome) null else nome }
                        }
                    }
                }
                if (avulso != null) item {
                    Cartao(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), aoTocar = avulso, preenchimento = 14.dp) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Outlined.EditNote, null, tint = c.texto2)
                            Spacer(Modifier.width(12.dp))
                            Column {
                                Text("Item avulso", style = MaterialTheme.typography.titleMedium, color = c.texto)
                                Text("Descrição e preço livres", style = MaterialTheme.typography.bodySmall, color = c.texto3)
                            }
                        }
                    }
                }
                if (produtos.isEmpty()) item { Vazio("Nenhum produto encontrado") }
                items(produtos, key = { it.getInt("id") }) { p ->
                    Cartao(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), aoTocar = { escolher(p.getInt("id")) }, preenchimento = 14.dp) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(p.optString("nome"), style = MaterialTheme.typography.bodyLarge, color = c.texto, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                Text(p.optString("categoria"), style = MaterialTheme.typography.bodySmall, color = c.texto3)
                            }
                            if (p.optBoolean("favorito")) Text("★", color = c.texto2)
                        }
                    }
                }
            }
        }
    }
}

private fun entradaAvulsa() = JSONObject()
    .poe("produtoId", null).put("quantidade", 1).poe("larguraCm", null).poe("alturaCm", null).poe("loteQtd", null)
    .put("acabamentos", JSONArray()).put("instalacao", 0).put("arte", 0).poe("maoDeObraPct", null).poe("precoAlvo", null)
    .poe("precoManual", null).put("cobrarChapaInteira", false).put("descricaoLivre", "")

/**
 * Formulário de um item (produto ou avulso), igual ao do PC: mostra só o que o produto usa e o preço vem do PC
 * a cada mudança (/api/app/calcular), então o número é sempre o mesmo do computador.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ItemTela(produtoId: Int?, existente: JSONObject?, fechar: () -> Unit, simular: Boolean = false, pronto: (JSONObject) -> Unit = {}) {
    BackHandler(onBack = fechar)
    val app = LocalApp.current
    val escopo = rememberCoroutineScope()
    val c = JR.cores
    var p by remember { mutableStateOf<JSONObject?>(null) }
    var erro by remember { mutableStateOf<String?>(null) }
    var vez by remember { mutableStateOf(0) }
    var entrada by remember { mutableStateOf(existente?.getJSONObject("entrada")?.copia() ?: if (produtoId == null) entradaAvulsa() else null) }
    var res by remember { mutableStateOf<JSONObject?>(null) }
    var modoAlvo by remember { mutableStateOf(existente?.getJSONObject("entrada")?.isNull("precoAlvo") == false) }
    var enviando by remember { mutableStateOf(false) }

    if (produtoId != null) LaunchedEffect(vez) {
        try {
            val d = app.api.obj("/api/app/produto/$produtoId")
            val e = entrada ?: d.getJSONObject("entrada")
            // produto de lote: garante um lote escolhido (o primeiro), como o PC
            val lotes = d.getJSONArray("lotes").lista { it.getDouble("qtd") }
            if (d.optBoolean("ehLote") && lotes.isNotEmpty() && e.numOu("loteQtd") !in lotes) e.put("loteQtd", lotes[0]).put("quantidade", lotes[0])
            entrada = e.copia(); p = d; erro = null
        } catch (x: CancellationException) { throw x }
        catch (x: PrecisaPin) { app.pedirPin() }
        catch (x: Exception) { erro = x.message ?: "O computador da loja não respondeu" }
    }

    val chave = entrada?.toString()
    LaunchedEffect(chave) {
        val e = entrada ?: return@LaunchedEffect
        delay(250)
        try { res = app.api.post("/api/app/calcular", JSONObject().put("entrada", e)) }
        catch (x: CancellationException) { throw x }
        catch (x: PrecisaPin) { app.pedirPin() }
        catch (_: Exception) { /* o preço só fica sem atualizar; o Adicionar confere de novo */ }
    }

    fun muda(f: JSONObject.() -> Unit) { entrada = entrada?.copia()?.apply(f) }

    fun confirmar() {
        val e = entrada ?: return
        if (produtoId == null && e.optString("descricaoLivre").isBlank()) { app.avisar("Informe a descrição"); return }
        enviando = true
        escopo.launch {
            try {
                // calcula de novo na hora: o preço mostrado pode ser de antes da última tecla
                val r = app.api.post("/api/app/calcular", JSONObject().put("entrada", e))
                val item = r.optJSONObject("item")
                if (item == null) { res = r; app.avisar(r.optJSONArray("avisos")?.optString(0)?.ifBlank { null } ?: "Preencha os dados do item"); return@launch }
                if (existente != null) {
                    // editar: mesma chave e "ocultar unitário"; descrição trocada à mão continua a da pessoa
                    item.put("chave", existente.getString("chave")).put("ocultarUnitario", existente.optBoolean("ocultarUnitario"))
                    if (existente.optString("descricao") != existente.getJSONObject("calculado").optString("descricao")) item.put("descricao", existente.optString("descricao"))
                }
                pronto(item)
            } catch (x: PrecisaPin) { app.pedirPin() }
            catch (x: Exception) { app.avisar(x.message ?: "O computador da loja não respondeu") }
            finally { enviando = false }
        }
    }

    Column(Modifier.fillMaxSize().imePadding()) {
        BarraVoltar(if (produtoId == null) "Item avulso" else p?.optString("nome") ?: "Produto", null, fechar)
        val e = entrada
        when {
            erro != null && p == null -> FalhaTela(erro!!) { erro = null; vez++ }
            e == null || (produtoId != null && p == null) -> Box(Modifier.fillMaxSize()) { Esqueleto(4) }
            else -> {
                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                    val prod = p
                    if (prod == null) {
                        Campo("Descrição", e.optString("descricaoLivre"), { v -> muda { put("descricaoLivre", v) } }, Modifier.fillMaxWidth(), "Ex.: Arte do logotipo")
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            CampoNumero("Quantidade", e.numOu("quantidade"), { v -> muda { poe("quantidade", v) } }, Modifier.weight(1f))
                            CampoReais("Valor total", e.centOu("precoManual"), { v -> muda { poe("precoManual", v) } }, Modifier.weight(1f))
                        }
                    } else FormularioProduto(prod, e, res, modoAlvo, { modoAlvo = it; muda { poe("maoDeObraPct", null).poe("precoAlvo", null) } }, ::muda)
                    if (simular) res?.optJSONObject("divisao")?.let { Divisao(it, res?.optString("descricao").orEmpty()) }
                }
                // preço sempre à vista, com o botão de adicionar
                Column(Modifier.fillMaxWidth().background(c.cartao).padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    val r = res
                    val total = r?.optString("totalTexto")?.takeIf { !r.isNull("totalTexto") }
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text(total ?: "—", fontSize = 28.sp, fontWeight = FontWeight.SemiBold, color = c.texto, modifier = Modifier.weight(1f))
                        Column(horizontalAlignment = Alignment.End) {
                            if (r != null && !r.isNull("unitarioTexto")) Text("${r.optString("unitarioTexto")} / un", color = c.texto3)
                            if (simular && r != null && !r.isNull("porM2Texto")) Text("${r.optString("porM2Texto")} / m²", color = c.texto3)
                        }
                    }
                    if (r != null && total == null) r.optJSONArray("avisos")?.optString(0)?.takeIf { it.isNotBlank() }?.let { Text(it, color = c.alerta, style = MaterialTheme.typography.bodySmall) }
                    if (!simular) Botao(if (enviando) "Calculando…" else if (existente != null) "Salvar alterações" else "Adicionar ao orçamento", Modifier.fillMaxWidth(), tipo = TipoBotao.Principal, ativo = !enviando && total != null) { confirmar() }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun FormularioProduto(p: JSONObject, e: JSONObject, res: JSONObject?, modoAlvo: Boolean, trocarModo: (Boolean) -> Unit, muda: (JSONObject.() -> Unit) -> Unit) {
    val c = JR.cores
    Etapa(if (p.optBoolean("ehLote") || !p.optBoolean("pedeMedida")) "Quantidade" else "Medidas") {
        if (p.optBoolean("ehLote")) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                p.getJSONArray("lotes").lista { it }.forEach { l ->
                    val q = l.getDouble("qtd")
                    Escolha(l.optString("texto"), e.numOu("loteQtd") == q) { muda { put("loteQtd", q).put("quantidade", q) } }
                }
            }
        } else Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            CampoNumero("Quantidade", e.numOu("quantidade"), { v -> muda { poe("quantidade", v) } }, Modifier.weight(1f), sufixo = "un")
            if (p.optBoolean("pedeMedida")) {
                CampoNumero("Largura", e.numOu("larguraCm"), { v -> muda { poe("larguraCm", v) } }, Modifier.weight(1f), sufixo = "cm")
                CampoNumero("Altura", e.numOu("alturaCm"), { v -> muda { poe("alturaCm", v) } }, Modifier.weight(1f), sufixo = "cm")
            }
        }
    }

    val acabs = p.getJSONArray("acabamentos").lista { it }
    val escolhidos = e.getJSONArray("acabamentos").lista { it }
    val chapa = res?.optBoolean("chapa") == true || e.optBoolean("cobrarChapaInteira")
    val barra = p.optBoolean("barra") || e.optBoolean("cobrarBarraInteira")
    if (acabs.isNotEmpty() || chapa || barra) Etapa("Acabamentos") {
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            acabs.forEach { a ->
                val id = a.getInt("id")
                Escolha(a.optString("nome"), escolhidos.any { it.getInt("acabamentoId") == id }) {
                    muda {
                        val atual = getJSONArray("acabamentos").lista { it }
                        put("acabamentos", JSONArray(
                            if (atual.any { it.getInt("acabamentoId") == id }) atual.filter { it.getInt("acabamentoId") != id }
                            else atual + JSONObject().put("acabamentoId", id).poe("quantidade", null)
                        ))
                    }
                }
            }
            if (chapa) Escolha("Cobrar chapa inteira", e.optBoolean("cobrarChapaInteira")) { muda { put("cobrarChapaInteira", !optBoolean("cobrarChapaInteira")) } }
            if (barra) Escolha("Cobrar barra inteira", e.optBoolean("cobrarBarraInteira")) { muda { put("cobrarBarraInteira", !optBoolean("cobrarBarraInteira")) } }
        }
        acabs.filter { a -> a.optBoolean("pedeQtd") && escolhidos.any { it.getInt("acabamentoId") == a.getInt("id") } }.forEach { a ->
            val id = a.getInt("id")
            CampoNumero(
                "${a.optString("nome")}: " + (if (a.optBoolean("porLado")) "lados" else "quantidade") + " (vazio = sugerido)",
                escolhidos.first { it.getInt("acabamentoId") == id }.numOu("quantidade"),
                { v ->
                    muda {
                        put("acabamentos", JSONArray(getJSONArray("acabamentos").lista { if (it.getInt("acabamentoId") == id) it.poe("quantidade", v) else it }))
                    }
                },
                Modifier.fillMaxWidth(),
            )
        }
    }

    Etapa("Extras e preço") {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            CampoReais("Arte", e.centOu("arte")?.takeIf { it > 0 }, { v -> muda { put("arte", v ?: 0L) } }, Modifier.weight(1f))
            if (p.optBoolean("temInstalacao")) CampoReais("Instalação", e.centOu("instalacao")?.takeIf { it > 0 }, { v -> muda { put("instalacao", v ?: 0L) } }, Modifier.weight(1f))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Escolha("Mão de obra %", !modoAlvo) { if (modoAlvo) trocarModo(false) }
            Escolha("Preço alvo", modoAlvo) { if (!modoAlvo) trocarModo(true) }
        }
        if (modoAlvo) {
            CampoReais("Preço alvo (R$)", e.centOu("precoAlvo"), { v -> muda { poe("precoAlvo", v) } }, Modifier.fillMaxWidth())
            if (res != null && !res.isNull("totalTexto")) Text("Equivale a ${res.optString("maoDeObraPct")}% de mão de obra.", color = c.texto3, style = MaterialTheme.typography.bodySmall)
        } else {
            val auto = res?.takeIf { !it.isNull("totalTexto") }?.optString("maoDeObraPct") ?: p.optString("maoDeObraPct")
            CampoNumero("Mão de obra (vazio = automático $auto%)", e.numOu("maoDeObraPct"), { v -> muda { poe("maoDeObraPct", v) } }, Modifier.fillMaxWidth(), sufixo = "%")
        }
    }

    if (res != null && !res.isNull("sugestaoQtd") && !res.isNull("folhas")) {
        val folhas = res.getInt("folhas")
        val sug = res.getDouble("sugestaoQtd")
        Row(
            Modifier.fillMaxWidth().clip(CircleShape).background(c.atencaoFundo).padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("${if (folhas == 1) "Com a mesma folha" else "Com as mesmas $folhas folhas"} saem ${br.com.jrcomunicacao.orcamentos.ui.numeroTexto(sug)}", color = c.atencaoForte, modifier = Modifier.weight(1f))
            Botao("Usar") { muda { put("quantidade", sug) } }
        }
    }
}

/** Simulador: para onde vai o preço (mesma divisão do PC: mão de obra é o que sobra). */
@Composable
private fun Divisao(d: JSONObject, descricao: String) {
    val c = JR.cores
    Etapa("Para onde vai o preço") {
        if (descricao.isNotBlank()) Text(descricao, color = c.texto2, style = MaterialTheme.typography.bodySmall)
        Row(
            Modifier.fillMaxWidth().clip(androidx.compose.foundation.shape.RoundedCornerShape(12.dp)).background(c.okFundo).padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Mão de obra", color = c.texto2, modifier = Modifier.weight(1f))
            Text("${d.optString("maoDeObra")} · ${d.optInt("maoDeObraPct")}%", color = if (d.optBoolean("abaixoDoCusto")) c.alerta else c.lucro, fontWeight = FontWeight.SemiBold)
        }
        if (d.optBoolean("abaixoDoCusto")) Text("abaixo do custo", color = c.alerta, style = MaterialTheme.typography.bodySmall)
        listOf("Material" to d.optString("material"), "Arte" to d.optString("arte").takeIf { !d.isNull("arte") }, "Instalação" to d.optString("instalacao").takeIf { !d.isNull("instalacao") })
            .forEach { (rotulo, valor) -> if (valor != null) Row { Text(rotulo, color = c.texto2, modifier = Modifier.weight(1f)); Text(valor, color = c.texto) } }
    }
}

@Composable
private fun Etapa(titulo: String, conteudo: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(titulo, style = MaterialTheme.typography.titleMedium, color = JR.cores.texto)
        conteudo()
    }
}

