package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Search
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import br.com.jrcomunicacao.orcamentos.ItemLista
import br.com.jrcomunicacao.orcamentos.orcamentos
import br.com.jrcomunicacao.orcamentos.ui.CantoControle
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.OsTag
import br.com.jrcomunicacao.orcamentos.ui.SeloStatus
import br.com.jrcomunicacao.orcamentos.ui.Topo
import br.com.jrcomunicacao.orcamentos.ui.Vazio
import br.com.jrcomunicacao.orcamentos.ui.corStatus
import br.com.jrcomunicacao.orcamentos.ui.diaMes
import br.com.jrcomunicacao.orcamentos.ui.toque
import java.text.Normalizer

private val FILTROS = listOf(null to "Todos", "aguardando" to "Aguardando", "producao" to "Em produção", "entregue" to "Entregues", "cancelado" to "Cancelados")

internal fun sem(s: String) = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase()

/** Mesma regra do PC (buscaCasaOs): "87" e "087" acham a 87, "8" acha 8, 80–89, 800…; só zeros não acha nada. */
private fun buscaCasaOs(os: Int, q: String): Boolean {
    if (q.isEmpty() || !q.all { it in '0'..'9' } || q.trimStart('0').isEmpty()) return false
    return os.toString().startsWith(q) || os.toString().padStart(3, '0').startsWith(q) || q.trimStart('0') == os.toString()
}

@Composable
fun OrcamentosTela(abrir: (Int) -> Unit) {
    val carga = rememberCarga("orcamentos") { orcamentos(obj("/api/app/orcamentos")) }
    var filtro by rememberSaveable { mutableStateOf<String?>(null) }
    var busca by rememberSaveable { mutableStateOf("") }

    ComCarga(carga) { d ->
        val termo = sem(busca.trim())
        val lista = d.lista.filter { o ->
            (filtro == null || o.status == filtro) &&
                (termo.isEmpty() || sem(o.cliente).contains(termo) || buscaCasaOs(o.os, termo))
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item { Topo("Orçamentos", "${d.lista.size} orçamentos") }
            item { CampoBusca(busca, { busca = it }, "Buscar por cliente ou número da OS", Modifier.padding(horizontal = 16.dp)) }
            item {
                LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(FILTROS) { (id, nome) ->
                        Chip(nome, if (id == null) d.lista.size else d.contagem[id] ?: 0, filtro == id, id) { filtro = id }
                    }
                }
            }
            if (lista.isEmpty()) item { Vazio(if (busca.isBlank()) "Nenhum orçamento aqui" else "Nada encontrado para \"$busca\"") }
            items(lista, key = { it.id }) { o -> CartaoOrcamento(o, Modifier.animateItem()) { abrir(o.id) } }
        }
    }
}

@Composable
fun CartaoOrcamento(o: ItemLista, modifier: Modifier = Modifier, margem: androidx.compose.ui.unit.Dp = 16.dp, aoTocar: () -> Unit) {
    val c = JR.cores
    Cartao(modifier.padding(horizontal = margem).fillMaxWidth(), aoTocar = aoTocar, preenchimento = 14.dp) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            OsTag(o.os)
            Spacer(Modifier.width(12.dp))
            Column(Modifier.weight(1f)) {
                Text(o.cliente, style = MaterialTheme.typography.titleMedium, color = c.texto, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(diaMes(o.data) + (if (o.vencido) " · vencido" else ""), style = MaterialTheme.typography.bodySmall, color = if (o.vencido) c.alerta else c.texto3)
            }
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(o.totalTexto, style = MaterialTheme.typography.titleMedium, color = c.texto)
                SeloStatus(o.status, o.rotulo)
            }
        }
    }
}

@Composable
private fun Chip(nome: String, conta: Int, ativo: Boolean, status: String?, aoTocar: () -> Unit) {
    val c = JR.cores
    val fundo by animateColorAsState(if (ativo) c.texto else c.cartao, label = "chip")
    val tinta by animateColorAsState(if (ativo) c.inv else c.texto2, label = "tinta")
    Row(
        Modifier.heightIn(min = 40.dp).clip(CircleShape).background(fundo).toque(CircleShape, 0.94f, aoTocar).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (status != null) { Box(Modifier.size(7.dp).clip(CircleShape).background(corStatus(status))); Spacer(Modifier.width(6.dp)) }
        Text(nome, color = tinta, style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Medium))
        Text("  $conta", color = tinta.copy(alpha = 0.6f), style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Medium))
    }
}

@Composable
fun CampoBusca(valor: String, mudar: (String) -> Unit, dica: String, modifier: Modifier = Modifier) {
    val c = JR.cores
    Row(
        modifier.fillMaxWidth().heightIn(min = 50.dp).clip(CantoControle).background(c.cartao).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Search, null, Modifier.size(20.dp), tint = c.texto3)
        Spacer(Modifier.width(10.dp))
        Box(Modifier.weight(1f)) {
            if (valor.isEmpty()) Text(dica, color = c.texto3, maxLines = 1, overflow = TextOverflow.Ellipsis)
            BasicTextField(valor, mudar, singleLine = true, textStyle = TextStyle(color = c.texto, fontSize = MaterialTheme.typography.bodyLarge.fontSize), cursorBrush = SolidColor(c.ciano), modifier = Modifier.fillMaxWidth())
        }
        if (valor.isNotEmpty()) Icon(Icons.Outlined.Close, "Limpar", Modifier.size(36.dp).clip(CircleShape).toque(CircleShape, 0.9f) { mudar("") }.padding(8.dp), tint = c.texto3)
    }
}
