package br.com.jrcomunicacao.orcamentos.telas

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.BarChart
import androidx.compose.material.icons.outlined.Calculate
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import br.com.jrcomunicacao.orcamentos.ui.Cartao
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.Topo

/** Aba "Mais": as telas que não cabem na barra de baixo. */
@Composable
fun MaisTela(abrir: (String) -> Unit) {
    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Topo("Mais")
        Entrada(Icons.Outlined.Calculate, "Simulador de preço", "Quanto fica um produto, sem montar orçamento") { abrir("simulador") }
        Entrada(Icons.Outlined.BarChart, "Relatórios", "Faturamento, lucro e pedidos de cada mês") { abrir("relatorios") }
        Entrada(Icons.Outlined.Inventory2, "Cadastros", "Produtos, materiais, acabamentos e fornecedores (consulta)") { abrir("cadastros") }
        Entrada(Icons.Outlined.Settings, "Configurações", "Empresa, valores, equipe e mensagens (consulta)") { abrir("configuracoes") }
    }
}

@Composable
private fun Entrada(icone: ImageVector, titulo: String, sub: String, aoTocar: () -> Unit) {
    val c = JR.cores
    Cartao(Modifier.padding(horizontal = 16.dp).fillMaxWidth(), aoTocar = aoTocar) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(icone, null, tint = c.texto2)
            Spacer(Modifier.width(14.dp))
            Column {
                Text(titulo, style = MaterialTheme.typography.titleMedium, color = c.texto)
                Text(sub, style = MaterialTheme.typography.bodySmall, color = c.texto3)
            }
        }
    }
}

/** Simulador de preço do PC: escolhe o produto e vê o preço e para onde ele vai, sem salvar nada. */
@Composable
fun SimuladorTela(voltar: () -> Unit) {
    var produto by rememberSaveable { mutableStateOf<Int?>(null) }
    val p = produto
    if (p == null) EscolherProduto(fechar = voltar, escolher = { produto = it }, titulo = "Simulador de preço")
    else ItemTela(p, null, fechar = { produto = null }, simular = true)
}
