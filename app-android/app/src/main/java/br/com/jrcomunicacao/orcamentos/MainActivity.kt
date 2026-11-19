package br.com.jrcomunicacao.orcamentos

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.People
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import br.com.jrcomunicacao.orcamentos.telas.ClienteTela
import br.com.jrcomunicacao.orcamentos.telas.ClientesTela
import br.com.jrcomunicacao.orcamentos.telas.ConectarTela
import br.com.jrcomunicacao.orcamentos.telas.EditorTela
import br.com.jrcomunicacao.orcamentos.telas.InicioTela
import br.com.jrcomunicacao.orcamentos.telas.MaisTela
import br.com.jrcomunicacao.orcamentos.telas.CadastrosTela
import br.com.jrcomunicacao.orcamentos.telas.ConfiguracoesTela
import br.com.jrcomunicacao.orcamentos.telas.MaterialConsultaTela
import br.com.jrcomunicacao.orcamentos.telas.ProdutoConsultaTela
import br.com.jrcomunicacao.orcamentos.telas.RelatoriosTela
import br.com.jrcomunicacao.orcamentos.telas.SimuladorTela
import br.com.jrcomunicacao.orcamentos.telas.OrcamentoTela
import br.com.jrcomunicacao.orcamentos.telas.OrcamentosTela
import br.com.jrcomunicacao.orcamentos.ui.CoresClaras
import br.com.jrcomunicacao.orcamentos.ui.JR
import br.com.jrcomunicacao.orcamentos.ui.TemaJR
import kotlinx.coroutines.launch

/** Acesso à API e aos avisos (snackbar) em qualquer tela. */
class Contexto(val api: Api, val avisar: (String) -> Unit, val pedirPin: () -> Unit) {
    /** Último dado de cada tela: ao voltar para ela, mostra na hora e atualiza por trás. */
    val memoria = HashMap<String, Any?>()
}
val LocalApp = staticCompositionLocalOf<Contexto> { error("sem app") }

class MainActivity : ComponentActivity() {
    override fun onCreate(salvo: Bundle?) {
        super.onCreate(salvo)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(CoresClaras.fundo.toArgb(), android.graphics.Color.BLACK),
            navigationBarStyle = SystemBarStyle.auto(CoresClaras.cartao.toArgb(), android.graphics.Color.BLACK),
        )
        val api = Api(applicationContext)
        setContent { TemaJR { App(api) } }
    }
}

private enum class Fase { Conectar, Pronto }

@Composable
private fun App(api: Api) {
    var fase by remember { mutableStateOf(if (api.temSessao) Fase.Pronto else Fase.Conectar) }
    val avisos = remember { SnackbarHostState() }
    val escopo = rememberCoroutineScope()
    val ctx = remember { Contexto(api, { m -> escopo.launch { avisos.showSnackbar(m) } }, { fase = Fase.Conectar }) }

    // Começa procurando o PC (o endereço pode ter mudado desde a última vez).
    LaunchedEffect(Unit) { if (fase == Fase.Pronto && api.acharPc() == null) fase = Fase.Conectar }

    CompositionLocalProvider(LocalApp provides ctx) {
        AnimatedContent(fase, transitionSpec = { fadeIn(tween(250)) togetherWith fadeOut(tween(200)) }, label = "fase") { f ->
            when (f) {
                Fase.Conectar -> ConectarTela { fase = Fase.Pronto }
                Fase.Pronto -> Principal(avisos)
            }
        }
    }
}

private val ROTAS_MAIS = setOf("simulador", "relatorios", "cadastros", "configuracoes")

private data class Aba(val rota: String, val nome: String, val icone: androidx.compose.ui.graphics.vector.ImageVector)
private val ABAS = listOf(
    Aba("inicio", "Início", Icons.Outlined.Home),
    Aba("orcamentos", "Orçamentos", Icons.Outlined.Description),
    Aba("clientes", "Clientes", Icons.Outlined.People),
    Aba("mais", "Mais", Icons.Outlined.MoreHoriz),
)

@Composable
private fun Principal(avisos: SnackbarHostState) {
    val nav = rememberNavController()
    val atual by nav.currentBackStackEntryAsState()
    val rota = atual?.destination?.route
    val c = JR.cores
    val editando = rota == "novo" || rota?.startsWith("editar/") == true
    Scaffold(
        containerColor = c.fundo,
        snackbarHost = { SnackbarHost(avisos) },
        floatingActionButton = {
            if (rota == "inicio" || rota == "orcamentos") ExtendedFloatingActionButton(
                { nav.navigate("novo") }, containerColor = c.texto, contentColor = c.inv,
            ) { Icon(Icons.Outlined.Add, null); Text("  Novo orçamento") }
        },
        bottomBar = {
            if (!editando) NavigationBar(containerColor = c.cartao, tonalElevation = 0.dp) {
                ABAS.forEach { a ->
                    val ativa = rota == a.rota || (a.rota == "orcamentos" && rota?.startsWith("orcamento/") == true) ||
                        (a.rota == "clientes" && rota?.startsWith("cliente/") == true) ||
                        (a.rota == "mais" && (rota in ROTAS_MAIS || rota?.startsWith("cadastro/") == true))
                    NavigationBarItem(
                        selected = ativa,
                        onClick = { irPara(nav, a.rota) },
                        icon = { Icon(a.icone, null) },
                        label = { Text(a.nome) },
                        colors = NavigationBarItemDefaults.colors(
                            selectedIconColor = c.texto, selectedTextColor = c.texto, indicatorColor = c.sup,
                            unselectedIconColor = c.texto3, unselectedTextColor = c.texto3,
                        ),
                    )
                }
            }
        },
    ) { margens ->
        Box(Modifier.fillMaxSize().background(c.fundo).padding(margens).consumeWindowInsets(margens)) {
            NavHost(
                nav, startDestination = "inicio",
                enterTransition = { slideInHorizontally(tween(260)) { it / 6 } + fadeIn(tween(260)) },
                exitTransition = { fadeOut(tween(160)) },
                popEnterTransition = { fadeIn(tween(220)) },
                popExitTransition = { slideOutHorizontally(tween(220)) { it / 6 } + fadeOut(tween(200)) },
            ) {
                composable("inicio") { InicioTela(abrir = { nav.navigate("orcamento/$it") }) }
                composable("orcamentos") { OrcamentosTela(abrir = { nav.navigate("orcamento/$it") }) }
                composable("clientes") { ClientesTela(abrir = { nav.navigate("cliente/$it") }) }
                composable("mais") { MaisTela(abrir = { nav.navigate(it) }) }
                composable("simulador") { SimuladorTela(voltar = { nav.popBackStack() }) }
                composable("cadastros") { CadastrosTela(voltar = { nav.popBackStack() }, abrir = { nav.navigate(it) }) }
                composable("cadastro/produto/{id}", arguments = listOf(navArgument("id") { type = NavType.IntType })) {
                    ProdutoConsultaTela(it.arguments!!.getInt("id"), voltar = { nav.popBackStack() })
                }
                composable("cadastro/material/{id}", arguments = listOf(navArgument("id") { type = NavType.IntType })) {
                    MaterialConsultaTela(it.arguments!!.getInt("id"), voltar = { nav.popBackStack() })
                }
                composable("configuracoes") { ConfiguracoesTela(voltar = { nav.popBackStack() }) }
                composable("relatorios") { RelatoriosTela(voltar = { nav.popBackStack() }, abrir = { nav.navigate("orcamento/$it") }) }
                composable("orcamento/{id}", arguments = listOf(navArgument("id") { type = NavType.IntType })) {
                    val id = it.arguments!!.getInt("id")
                    OrcamentoTela(id, voltar = { nav.popBackStack() }, editar = { nav.navigate("editar/$id") })
                }
                composable("novo") {
                    EditorTela(null, fechar = { nav.popBackStack() }) { id -> nav.navigate("orcamento/$id") { popUpTo("novo") { inclusive = true } } }
                }
                composable("editar/{id}", arguments = listOf(navArgument("id") { type = NavType.IntType })) {
                    EditorTela(it.arguments!!.getInt("id"), fechar = { nav.popBackStack() }) { nav.popBackStack() }
                }
                composable("cliente/{id}", arguments = listOf(navArgument("id") { type = NavType.IntType })) {
                    ClienteTela(it.arguments!!.getInt("id"), abrir = { o -> nav.navigate("orcamento/$o") }, voltar = { nav.popBackStack() })
                }
            }
        }
    }
}

private fun irPara(nav: NavHostController, rota: String) {
    nav.navigate(rota) {
        popUpTo(nav.graph.startDestinationId) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

