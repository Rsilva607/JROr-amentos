package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.ChatBubbleOutline
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import br.com.jrcomunicacao.orcamentos.LocalApp
import br.com.jrcomunicacao.orcamentos.abrirLink
import br.com.jrcomunicacao.orcamentos.clienteDetalhe
import br.com.jrcomunicacao.orcamentos.clientes
import br.com.jrcomunicacao.orcamentos.ui.Botao
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.TipoBotao
import br.com.jrcomunicacao.orcamentos.ui.Topo
import br.com.jrcomunicacao.orcamentos.ui.Vazio
import br.com.jrcomunicacao.orcamentos.ui.dataBr
import java.text.Normalizer

private fun sem(s: String) = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase()

@Composable
fun ClientesTela(abrir: (Int) -> Unit) {
    val carga = rememberCarga("clientes") { clientes(lista("/api/app/clientes")) }
    var busca by rememberSaveable { mutableStateOf("") }
    ComCarga(carga) { todos ->
        val t = sem(busca.trim())
        val digitos = busca.filter { it.isDigit() }
        val lista = todos.filter {
            t.isEmpty() || sem(it.nome).contains(t) || (digitos.isNotEmpty() && (it.telefone.filter(Char::isDigit).contains(digitos) || it.documento.filter(Char::isDigit).contains(digitos)))
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item { Topo("Clientes", "${todos.size} cadastrados") }
            item { CampoBusca(busca, { busca = it }, "Nome, telefone ou CPF/CNPJ", Modifier.padding(horizontal = 16.dp, vertical = 4.dp)) }
            if (lista.isEmpty()) item { Vazio("Nenhum cliente encontrado") }
            lista.groupBy { sem(it.nome).firstOrNull()?.uppercaseChar() ?: '#' }.toSortedMap().forEach { (letra, grupo) ->
                item(key = "l$letra") { Text(letra.toString(), style = MaterialTheme.typography.labelMedium, color = JR.cores.texto3, modifier = Modifier.padding(start = 24.dp, top = 8.dp)) }
                items(grupo, key = { "c${it.id}" }) { c ->
                    Cartao(Modifier.animateItem().padding(horizontal = 16.dp).fillMaxWidth(), aoTocar = { c.id?.let(abrir) }, preenchimento = 12.dp) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Avatar(c.nome, 40)
                            Spacer(Modifier.width(12.dp))
                            Column(Modifier.weight(1f)) {
                                Text(c.nome, style = MaterialTheme.typography.titleMedium, color = JR.cores.texto, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                if (c.telefone.isNotBlank()) Text(c.telefone, style = MaterialTheme.typography.bodySmall, color = JR.cores.texto3)
                            }
                            Text("${c.orcamentos}", style = MaterialTheme.typography.labelLarge, color = JR.cores.texto3)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ClienteTela(id: Int, abrir: (Int) -> Unit, voltar: () -> Unit) {
    val app = LocalApp.current
    val ctx = LocalContext.current
    val carga = rememberCarga("cliente/$id") { clienteDetalhe(obj("/api/app/cliente/$id")) }
    Column(Modifier.fillMaxSize()) {
        BarraVoltar("Cliente", null, voltar)
        ComCarga(carga) { d ->
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp, 4.dp, 16.dp, 24.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                item {
                    Cartao(Modifier.fillMaxWidth()) {
                        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Avatar(d.cliente.nome, 56)
                                Spacer(Modifier.width(14.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(d.cliente.nome, style = MaterialTheme.typography.titleLarge, color = JR.cores.texto)
                                    Text(listOf(d.cliente.telefone, d.cliente.documento).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = JR.cores.texto3)
                                }
                            }
                            if (d.cliente.endereco.isNotBlank()) Text(d.cliente.endereco, style = MaterialTheme.typography.bodyMedium, color = JR.cores.texto2)
                            Botao("WhatsApp", Modifier.fillMaxWidth(), Icons.Outlined.ChatBubbleOutline, TipoBotao.Zap) {
                                val url = d.whatsapp
                                if (url == null) app.avisar("Este cliente não tem WhatsApp com DDD") else abrirLink(ctx, url)
                            }
                        }
                    }
                }
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Kpi(Modifier.weight(1f), "Orçado", d.orcado, "em ${d.total} ${if (d.total == 1) "orçamento" else "orçamentos"}")
                            Kpi(Modifier.weight(1f), "Aprovado", d.aprovado, null, verde = true)
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            Kpi(Modifier.weight(1f), "Fechamento", "${d.fechados} de ${d.total}", null)
                            Kpi(Modifier.weight(1f), "Último pedido", d.ultimoPedido?.let { dataBr(it) } ?: "—", null)
                        }
                    }
                }
                item { Secao("Histórico", "${d.orcamentos.size}") }
                if (d.orcamentos.isEmpty()) item { Vazio("Nenhum orçamento") }
                items(d.orcamentos, key = { it.id }) { o ->
                    CartaoOrcamento(o, Modifier.animateItem(), margem = 0.dp) { abrir(o.id) }
                }
            }
        }
    }
}

@Composable
private fun Kpi(modifier: Modifier, rotulo: String, valor: String, sub: String?, verde: Boolean = false) {
    Cartao(modifier, preenchimento = 14.dp) {
        Column {
            Text(rotulo, style = MaterialTheme.typography.labelMedium, color = JR.cores.texto3)
            Text(valor, style = MaterialTheme.typography.titleLarge, color = if (verde) JR.cores.lucro else JR.cores.texto, maxLines = 1)
            if (sub != null) Text(sub, style = MaterialTheme.typography.bodySmall, color = JR.cores.texto3)
        }
    }
}
