package br.com.jrcomunicacao.orcamentos

import org.json.JSONArray
import org.json.JSONObject

/** Dados como o PC manda (rotas /api/app/...): já com totais em texto e rótulos prontos. */
data class ItemLista(
    val id: Int, val os: Int, val data: String, val clienteId: Int?, val cliente: String, val telefone: String,
    val atendente: String, val status: String, val rotulo: String, val totalTexto: String, val resumo: String,
    val diasParado: Int?, val parado: Boolean, val vencido: Boolean, val diasProducao: Int?, val whatsapp: String?,
)

data class Numeros(
    val aguardando: Int, val valorAguardando: String, val parados: Int, val valorParados: String,
    val producao: Int, val aprovadosMes: Int, val taxa: Int,
)
data class Inicio(val numeros: Numeros, val diasParado: Int, val parados: List<ItemLista>, val producao: List<ItemLista>)
data class Orcamentos(val lista: List<ItemLista>, val contagem: Map<String, Int>)

data class Cliente(val id: Int?, val nome: String, val telefone: String, val documento: String, val endereco: String, val orcamentos: Int)
data class ItemOrc(val descricao: String, val qtd: Double, val totalTexto: String, val unitarioTexto: String?)
data class Transicao(val para: String, val rotulo: String)
data class Resumo(
    val subtotal: String, val desconto: String?, val minimo: String?, val total: String, val entrada: String, val entradaPct: Int,
    val restante: String, val lucro: String, val lucroPct: Int?,
)
data class Orcamento(
    val id: Int, val os: Int, val data: String, val status: String, val rotulo: String, val ehOs: Boolean, val versao: Int,
    val cliente: Cliente, val atendente: String, val prazo: String, val validadeDias: Int, val pagamento: List<String>,
    val observacoes: String, val itens: List<ItemOrc>, val resumo: Resumo, val transicoes: List<Transicao>, val whatsapp: String?,
)
data class ClienteDetalhe(val cliente: Cliente, val whatsapp: String?, val orcado: String, val aprovado: String, val fechados: Int, val total: Int, val ultimoPedido: String?, val orcamentos: List<ItemLista>)

private fun JSONObject.str(k: String): String = if (isNull(k)) "" else optString(k)
private fun JSONObject.strOu(k: String): String? = if (isNull(k)) null else optString(k)
private fun JSONObject.intOu(k: String): Int? = if (isNull(k)) null else optInt(k)
private fun <T> JSONArray.mapa(f: (JSONObject) -> T): List<T> = (0 until length()).map { f(getJSONObject(it)) }

fun itemLista(o: JSONObject) = ItemLista(
    o.getInt("id"), o.getInt("os"), o.str("data"), o.intOu("clienteId"), o.str("cliente"), o.str("telefone"), o.str("atendente"),
    o.str("status"), o.str("rotulo"), o.str("totalTexto"), o.str("resumo"), o.intOu("diasParado"), o.optBoolean("parado"),
    o.optBoolean("vencido"), o.intOu("diasProducao"), o.strOu("whatsapp"),
)

fun inicio(o: JSONObject): Inicio {
    val n = o.getJSONObject("numeros")
    return Inicio(
        Numeros(n.getInt("aguardando"), n.str("valorAguardandoTexto"), n.getInt("parados"), n.str("valorParadosTexto"),
            n.getInt("producao"), n.getInt("aprovadosMes"), n.getInt("taxaFechamentoMes")),
        o.getInt("diasParadoConfig"), o.getJSONArray("parados").mapa(::itemLista), o.getJSONArray("producao").mapa(::itemLista),
    )
}

fun orcamentos(o: JSONObject): Orcamentos {
    val c = o.getJSONObject("contagem")
    return Orcamentos(o.getJSONArray("lista").mapa(::itemLista), c.keys().asSequence().associateWith { c.getInt(it) })
}

fun cliente(o: JSONObject) = Cliente(
    o.intOu("id"), o.str("nome"), o.str("telefone"), o.str("documento"),
    listOf(listOf(o.str("rua"), o.str("numero")).filter { it.isNotBlank() }.joinToString(", "), o.str("bairro"), o.str("cidade"))
        .filter { it.isNotBlank() }.joinToString(" · "),
    o.optInt("orcamentos"),
)

fun clientes(a: JSONArray) = a.mapa(::cliente)

fun orcamento(o: JSONObject): Orcamento {
    val r = o.getJSONObject("resumo")
    val pag = o.optJSONArray("pagamento") ?: JSONArray()
    return Orcamento(
        o.getInt("id"), o.getInt("os"), o.str("data"), o.str("status"), o.str("rotulo"), o.optBoolean("ehOs"), o.getInt("versao"),
        cliente(o.getJSONObject("cliente")), o.str("atendente"), o.str("prazo"), o.optInt("validadeDias"),
        (0 until pag.length()).map { pag.getString(it) }, o.str("observacoes"),
        o.getJSONArray("itens").mapa { ItemOrc(it.str("descricao"), it.optDouble("qtd", 1.0), it.str("totalTexto"), it.strOu("unitarioTexto")) },
        Resumo(r.str("subtotal"), r.strOu("desconto"), r.strOu("minimo"), r.str("total"), r.str("entrada"), r.optInt("entradaPct"),
            r.str("restante"), r.str("lucro"), r.intOu("lucroPct")),
        o.getJSONArray("transicoes").mapa { Transicao(it.str("para"), it.str("rotulo")) }, o.strOu("whatsapp"),
    )
}

fun clienteDetalhe(o: JSONObject): ClienteDetalhe {
    val n = o.getJSONObject("numeros")
    return ClienteDetalhe(
        cliente(o.getJSONObject("cliente")), o.strOu("whatsapp"), n.str("orcadoTexto"), n.str("aprovadoTexto"),
        n.getInt("fechados"), n.getInt("total"), n.strOu("ultimoPedido"), o.getJSONArray("orcamentos").mapa(::itemLista),
    )
}

/** Quantidade sem ",0" quando é inteira: 1 -> "1", 2,5 -> "2,5". */
fun qtdTexto(q: Double): String = if (q % 1.0 == 0.0) q.toLong().toString() else q.toString().replace('.', ',')
