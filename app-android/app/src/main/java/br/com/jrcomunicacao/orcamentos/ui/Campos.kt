package br.com.jrcomunicacao.orcamentos.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Check
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import java.text.NumberFormat
import java.util.Locale

private val BR = Locale("pt", "BR")

/** "1.234,5" ou "12.5" -> 1234.5 / 12.5; vazio ou inválido -> null. */
fun lerNumero(t: String): Double? {
    val s = t.trim().replace(" ", "")
    if (s.isEmpty()) return null
    return (if (',' in s) s.replace(".", "").replace(',', '.') else s).toDoubleOrNull()
}

/** 2.5 -> "2,5"; 3.0 -> "3"; null -> "". */
fun numeroTexto(n: Double?): String = when {
    n == null -> ""
    n % 1.0 == 0.0 -> n.toLong().toString()
    else -> NumberFormat.getNumberInstance(BR).apply { maximumFractionDigits = 3; isGroupingUsed = false }.format(n)
}

/** Centavos como o PC mostra: "R$ 1.234,56". */
fun reais(c: Long): String = (if (c < 0) "-" else "") + "R$ " +
    NumberFormat.getNumberInstance(BR).apply { minimumFractionDigits = 2; maximumFractionDigits = 2 }.format(Math.abs(c) / 100.0)

@Composable
private fun cores() = JR.cores.let { c ->
    OutlinedTextFieldDefaults.colors(
        focusedBorderColor = c.ciano, unfocusedBorderColor = c.borda, focusedLabelColor = c.ciano, unfocusedLabelColor = c.texto3,
        focusedContainerColor = c.cartao, unfocusedContainerColor = c.cartao, cursorColor = c.ciano,
        focusedTextColor = c.texto, unfocusedTextColor = c.texto, focusedPlaceholderColor = c.texto3, unfocusedPlaceholderColor = c.texto3,
    )
}

/** Campo de texto com rótulo, no visual do app. */
@Composable
fun Campo(
    rotulo: String, valor: String, mudar: (String) -> Unit, modifier: Modifier = Modifier, dica: String? = null,
    teclado: KeyboardType = KeyboardType.Text, linhas: Int = 1, sufixo: String? = null,
) {
    OutlinedTextField(
        valor, mudar, modifier, label = { Text(rotulo) }, placeholder = dica?.let { { Text(it) } },
        singleLine = linhas == 1, minLines = linhas, shape = CantoControle, colors = cores(),
        suffix = sufixo?.let { { Text(it, color = JR.cores.texto3) } },
        keyboardOptions = KeyboardOptions(
            keyboardType = teclado,
            capitalization = if (teclado == KeyboardType.Text) KeyboardCapitalization.Sentences else KeyboardCapitalization.None,
        ),
    )
}

/**
 * Campo de número: guarda o texto digitado ("12," no meio da digitação) e só entrega o valor lido.
 * Se o valor muda por fora (lote escolhido, "Usar" a sugestão, padrão do PC), o texto acompanha.
 */
@Composable
fun CampoNumero(
    rotulo: String, valor: Double?, mudar: (Double?) -> Unit, modifier: Modifier = Modifier, dica: String? = null, sufixo: String? = null,
) {
    var texto by remember { mutableStateOf(numeroTexto(valor)) }
    LaunchedEffect(valor) { if (lerNumero(texto) != valor) texto = numeroTexto(valor) }
    Campo(rotulo, texto, { texto = it; mudar(lerNumero(it)) }, modifier, dica, KeyboardType.Decimal, sufixo = sufixo)
}

/** Campo de dinheiro em centavos (digita "12,50"). */
@Composable
fun CampoReais(rotulo: String, centavos: Long?, mudar: (Long?) -> Unit, modifier: Modifier = Modifier, dica: String? = null) {
    CampoNumero(rotulo, centavos?.let { it / 100.0 }, { mudar(it?.let { v -> Math.round(v * 100) }) }, modifier, dica, null)
}

/** Pílula de escolha (marca/desmarca), como os chips de pagamento do PC. */
@Composable
fun Escolha(texto: String, ativo: Boolean, modifier: Modifier = Modifier, icone: androidx.compose.ui.graphics.vector.ImageVector? = null, aoTocar: () -> Unit) {
    val c = JR.cores
    val fundo by animateColorAsState(if (ativo) c.texto else c.sup, label = "escolha")
    val tinta by animateColorAsState(if (ativo) c.inv else c.texto2, label = "tinta")
    Row(
        modifier.heightIn(min = 40.dp).clip(CircleShape).background(fundo).toque(CircleShape, 0.94f, aoTocar).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val ic = icone ?: if (ativo) Icons.Outlined.Check else null
        if (ic != null) { Icon(ic, null, Modifier.size(16.dp), tint = tinta); Spacer(Modifier.width(6.dp)) }
        Text(texto, color = tinta, style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Medium))
    }
}
