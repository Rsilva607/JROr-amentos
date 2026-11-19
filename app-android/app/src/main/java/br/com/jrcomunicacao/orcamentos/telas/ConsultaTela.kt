package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.Escolha
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.Vazio
import org.json.JSONArray

/** Cadastros só para consultar (alterar continua no PC). */
private val ABAS = listOf("produtos" to "Produtos", "materiais" to "Materiais", "acabamentos" to "Acabamentos", "categorias" to "Categorias", "fornecedores" to "Fornecedores")

@Composable
fun CadastrosTela(voltar: () -> Unit, abrir: (String) -> Unit) {
    val carga = rememberCarga("cadastros") { obj("/api/app/cadastros") }
    var aba by rememberSaveable { mutableStateOf("produtos") }
    var busca by rememberSaveable { mutableStateOf("") }
    val c = JR.cores

    Column(Modifier.fillMaxSize()) {
        BarraVoltar("Cadastros", null, voltar)
        ComCarga(carga) { d ->
            val termo = sem(busca.trim())
            val lista = d.getJSONArray(aba).lista { it }.filter { termo.isEmpty() || sem(it.optString("nome")).contains(termo) }
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                item { Text("Só para consultar: para alterar, use o computador.", color = c.texto3, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 20.dp)) }
                item {
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(ABAS) { (id, nome) -> Escolha("$nome  ${d.getJSONArray(id).length()}", aba == id) { aba = id } }
                    }
                }
                item { CampoBusca(busca, { busca = it }, "Buscar", Modifier.padding(horizontal = 16.dp)) }
                if (lista.isEmpty()) item { Vazio("Nada encontrado") }
                items(lista) { x ->
                    val toque: (() -> Unit)? = when (aba) {
                        "produtos" -> { { abrir("cadastro/produto/${x.getInt("id")}") } }
                        "materiais" -> { { abrir("cadastro/material/${x.getInt("id")}") } }
                        else -> null
                    }
                    Cartao(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), aoTocar = toque, preenchimento = 14.dp) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            if (aba == "categorias" || aba == "produtos") {
                                Icon(iconeCategoria(x.optString("icone")), null, Modifier.size(20.dp), tint = c.texto2)
                                Spacer(Modifier.width(12.dp))
                            }
                            Column(Modifier.weight(1f)) {
                                Text(x.optString("nome") + if (x.optBoolean("favorito")) "  ★" else "", style = MaterialTheme.typography.bodyLarge,
                                    color = if (x.optBoolean("ativo", true)) c.texto else c.texto3, maxLines = 2, overflow = TextOverflow.Ellipsis)
                                val sub = when (aba) {
                                    "produtos" -> "${x.optString("categoria")} · ${x.optString("origem")}"
                                    "materiais" -> listOf(x.optString("tipo"), x.optString("fornecedor")).filter { it.isNotBlank() }.joinToString(" · ")
                                    "acabamentos" -> x.optString("cobranca")
                                    else -> ""
                                } + if (!x.optBoolean("ativo", true)) " · inativo" else ""
                                if (sub.isNotBlank()) Text(sub.removePrefix(" · "), style = MaterialTheme.typography.bodySmall, color = c.texto3)
                            }
                            val custo = when (aba) { "materiais", "acabamentos", "produtos" -> x.optString("custo"); else -> "" }
                            if (custo.isNotBlank() && custo != "—") Text(custo, color = c.texto2, style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(start = 10.dp).width(120.dp), maxLines = 3)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ProdutoConsultaTela(id: Int, voltar: () -> Unit) {
    val carga = rememberCarga("cadastro/produto/$id") { obj("/api/app/cadastro/produto/$id") }
    Column(Modifier.fillMaxSize()) {
        BarraVoltar(carga.dados?.optString("nome") ?: "Produto", null, voltar)
        ComCarga(carga) { p ->
            Pagina {
                Bloco2("Produto") {
                    Dado2("Categoria", p.optString("categoria"))
                    Dado2("Origem", p.optString("origem"))
                    Dado2("Medida", p.optString("medida"))
                    Dado2("Mão de obra", p.optString("maoDeObra"))
                    Dado2("Entrada", p.optString("entrada"))
                    Dado2("Prazo", p.optString("prazo"))
                    Dado2("Instalação", if (p.optBoolean("instalacao")) "cobra instalação" else "não tem")
                    if (!p.optBoolean("ativo")) Dado2("Situação", "inativo")
                }
                val faixas = p.getJSONArray("faixas").lista { it }
                if (faixas.isNotEmpty()) Bloco2("Mão de obra por quantidade") { faixas.forEach { Dado2(it.optString("ate"), it.optString("pct")) } }
                Bloco2("Materiais (componentes)") {
                    val comps = p.getJSONArray("componentes").lista { it }
                    if (comps.isEmpty()) Fraco("Sem componentes")
                    comps.forEach { x ->
                        Column {
                            Text(x.optString("material"), color = JR.cores.texto, fontWeight = FontWeight.Medium)
                            Fraco(listOf(x.optString("regra"), x.optString("custo")).filter { it.isNotBlank() }.joinToString(" · "))
                        }
                    }
                }
                val acabs = p.getJSONArray("acabamentos")
                if (acabs.length() > 0) Bloco2("Acabamentos") { Text(textos(acabs).joinToString(", "), color = JR.cores.texto) }
                if (p.optString("descricao").isNotBlank()) Bloco2("Modelo da descrição") { Text(p.optString("descricao"), color = JR.cores.texto) }
            }
        }
    }
}

@Composable
fun MaterialConsultaTela(id: Int, voltar: () -> Unit) {
    val carga = rememberCarga("cadastro/material/$id") { obj("/api/app/cadastro/material/$id") }
    Column(Modifier.fillMaxSize()) {
        BarraVoltar(carga.dados?.optString("nome") ?: "Material", null, voltar)
        ComCarga(carga) { m ->
            Pagina {
                Bloco2("Material") {
                    Dado2("Tipo", m.optString("tipo"))
                    if (m.optString("categoria").isNotBlank()) Dado2("Categoria", m.optString("categoria"))
                    Dado2("Custo", m.optString("custo") + if (m.optBoolean("estimado")) " (estimado)" else "")
                    if (!m.isNull("medida")) Dado2("Medida", m.optString("medida"))
                    if (!m.isNull("perda")) Dado2("Perda", m.optString("perda"))
                    if (!m.optBoolean("ativo")) Dado2("Situação", "inativo")
                }
                val lotes = m.getJSONArray("lotes").lista { it }
                if (lotes.isNotEmpty()) Bloco2("Lotes") {
                    lotes.forEach { l ->
                        Dado2(l.optString("qtd"), "${l.optString("custo")} · ${l.optString("prazo")}" + if (l.isNull("maoDeObra")) "" else " · m.o. ${l.optString("maoDeObra")}")
                    }
                }
                val precos = m.getJSONArray("precos").lista { it }
                if (precos.isNotEmpty()) Bloco2("Preço por fornecedor") {
                    precos.forEach { p -> Dado2(p.optString("fornecedor") + if (p.optBoolean("padrao")) " ★" else "", p.optString("custo")) }
                }
            }
        }
    }
}

/** Configurações do PC, só para ver. PIN, backup e pasta do banco ficam de fora (só no computador). */
@Composable
fun ConfiguracoesTela(voltar: () -> Unit) {
    val carga = rememberCarga("configuracoes") { obj("/api/app/configuracoes") }
    Column(Modifier.fillMaxSize()) {
        BarraVoltar("Configurações", null, voltar)
        ComCarga(carga) { d ->
            Pagina {
                Fraco("Só para consultar: para alterar, use o computador.")
                val e = d.getJSONObject("empresa")
                Bloco2("Empresa") {
                    listOf("Nome" to "nome", "CNPJ" to "cnpj", "WhatsApp" to "whatsapp", "E-mail" to "email", "Endereço" to "endereco", "PIX" to "pix")
                        .forEach { (r, k) -> if (e.optString(k).isNotBlank()) Dado2(r, e.optString(k)) }
                }
                Bloco2("Orçamentos") {
                    Dado2("Valor mínimo", d.optString("valorMinimo"))
                    Dado2("Arredondar de", d.optString("arredondamento"))
                    Dado2("Validade", "${d.optInt("validadeDias")} dias")
                    Dado2("Parado após", "${d.optInt("diasParado")} dias sem resposta")
                    Dado2("Próxima OS", d.optInt("proximaOs").toString().padStart(3, '0'))
                    Dado2("Pagamento", textos(d.getJSONArray("formas")).joinToString(", "))
                    if (d.optString("modeloPrazo").isNotBlank()) Dado2("Prazo", d.optString("modeloPrazo"))
                }
                Bloco2("Equipe") {
                    d.getJSONArray("equipe").lista { it }.forEach { m -> Text(m.optString("nome") + if (m.optBoolean("ativo")) "" else " (inativo)", color = JR.cores.texto) }
                }
                Bloco2("Mensagem do WhatsApp") { Text(d.optString("mensagemWhatsapp"), color = JR.cores.texto) }
                Bloco2("Mensagem de retorno (parados)") { Text(d.optString("mensagemRetorno"), color = JR.cores.texto) }
            }
        }
    }
}

private fun textos(a: JSONArray) = (0 until a.length()).map { a.getString(it) }

@Composable
private fun Pagina(conteudo: @Composable () -> Unit) {
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp)) {
        item { Column(verticalArrangement = Arrangement.spacedBy(12.dp)) { conteudo() } }
    }
}

@Composable
private fun Bloco2(titulo: String, conteudo: @Composable () -> Unit) {
    Cartao(Modifier.fillMaxWidth()) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(titulo, style = MaterialTheme.typography.titleMedium, color = JR.cores.texto)
            conteudo()
        }
    }
}

@Composable
private fun Dado2(rotulo: String, valor: String) {
    Row {
        Text(rotulo, style = MaterialTheme.typography.bodyMedium, color = JR.cores.texto3, modifier = Modifier.width(120.dp))
        Text(valor, style = MaterialTheme.typography.bodyMedium, color = JR.cores.texto)
    }
}

@Composable
private fun Fraco(texto: String) = Text(texto, style = MaterialTheme.typography.bodySmall, color = JR.cores.texto3)

