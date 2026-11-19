package br.com.jrcomunicacao.orcamentos.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/** As mesmas cores do visual "suave" do programa do PC (tokens.css + suave.css). */
@Immutable
data class Cores(
    val fundo: Color, val cartao: Color, val sup: Color, val borda: Color,
    val texto: Color, val texto2: Color, val texto3: Color, val inv: Color,
    val ciano: Color, val magenta: Color, val amarelo: Color, val amareloSuave: Color,
    val ok: Color, val okFundo: Color, val lucro: Color, val alerta: Color,
    val atencaoFundo: Color, val atencaoForte: Color, val zap: Color, val zapFundo: Color, val escuro: Boolean,
)

val CoresClaras = Cores(
    fundo = Color(0xFFF4F3EF), cartao = Color.White, sup = Color(0xFFF1F1EE), borda = Color(0xFFE7E6E2),
    texto = Color(0xFF1C2230), texto2 = Color(0xFF525A69), texto3 = Color(0xFF6B7280), inv = Color.White,
    ciano = Color(0xFF05ACE6), magenta = Color(0xFFFF0A8C), amarelo = Color(0xFFFFE900), amareloSuave = Color(0xFFFFF7A6),
    ok = Color(0xFF1F9D55), okFundo = Color(0xFFE7F6EC), lucro = Color(0xFF1F7A3D), alerta = Color(0xFFA3005A),
    atencaoFundo = Color(0xFFFFF4D6), atencaoForte = Color(0xFF7A5A00), zap = Color(0xFF128C4A), zapFundo = Color(0xFFE6F6EC), escuro = false,
)

val CoresEscuras = Cores(
    fundo = Color(0xFF121419), cartao = Color(0xFF1A1D24), sup = Color(0xFF242833), borda = Color(0xFF2A2F3A),
    texto = Color(0xFFE3E6EC), texto2 = Color(0xFFA6ADBA), texto3 = Color(0xFF8A92A1), inv = Color(0xFF0B0F19),
    ciano = Color(0xFF05ACE6), magenta = Color(0xFFFF3D9E), amarelo = Color(0xFFFFE900), amareloSuave = Color(0xFF4A4520),
    ok = Color(0xFF4FD18A), okFundo = Color(0xFF12301F), lucro = Color(0xFF4FD18A), alerta = Color(0xFFFF6EB4),
    atencaoFundo = Color(0xFF2E2510), atencaoForte = Color(0xFFF3D88A), zap = Color(0xFF4FD18A), zapFundo = Color(0xFF12301F), escuro = true,
)

val LocalCores = staticCompositionLocalOf { CoresClaras }

object JR {
    val cores: Cores @Composable get() = LocalCores.current
}

private val texto = Typography(
    headlineMedium = TextStyle(fontSize = 26.sp, fontWeight = FontWeight.SemiBold, letterSpacing = (-0.3).sp),
    titleLarge = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.SemiBold),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 22.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    bodySmall = TextStyle(fontSize = 13.sp, lineHeight = 18.sp),
    labelLarge = TextStyle(fontSize = 15.sp, fontWeight = FontWeight.SemiBold),
    labelMedium = TextStyle(fontSize = 12.sp, fontWeight = FontWeight.Medium),
)

@Composable
fun TemaJR(conteudo: @Composable () -> Unit) {
    val c = if (isSystemInDarkTheme()) CoresEscuras else CoresClaras
    val esquema = if (c.escuro) darkColorScheme(
        primary = c.texto, onPrimary = c.inv, background = c.fundo, surface = c.cartao, onSurface = c.texto,
        surfaceVariant = c.sup, onSurfaceVariant = c.texto2, outline = c.borda,
    ) else lightColorScheme(
        primary = c.texto, onPrimary = c.inv, background = c.fundo, surface = c.cartao, onSurface = c.texto,
        surfaceVariant = c.sup, onSurfaceVariant = c.texto2, outline = c.borda,
    )
    CompositionLocalProvider(LocalCores provides c) {
        MaterialTheme(colorScheme = esquema, typography = texto, content = conteudo)
    }
}
