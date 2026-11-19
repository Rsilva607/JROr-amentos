package br.com.jrcomunicacao.orcamentos

import android.content.ActivityNotFoundException
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import android.provider.MediaStore
import android.widget.Toast
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.URLDecoder

/** Abre um link fora do app (wa.me abre o WhatsApp). */
fun abrirLink(ctx: Context, url: String) {
    try {
        ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(ctx, "Nenhum app para abrir isto", Toast.LENGTH_LONG).show()
    }
}

/** Baixa do PC (PDF do cliente, interno...) para Downloads/JR Orçamentos e abre no leitor do celular. */
suspend fun baixarEAbrir(ctx: Context, api: Api, caminho: String) {
    val (destino, tipo) = withContext(Dispatchers.IO) {
        val c = api.conexao(caminho)
        if (c.responseCode == 401) { api.sair(); throw PrecisaPin() }
        if (c.responseCode != 200) throw ErroPc("O computador respondeu ${c.responseCode}")
        val tipo = c.contentType?.substringBefore(';')?.trim() ?: "application/octet-stream"
        val nome = c.getHeaderField("Content-Disposition")
            ?.let { Regex("filename\\*=UTF-8''([^;]+)").find(it)?.groupValues?.get(1) }
            ?.let { URLDecoder.decode(it, "UTF-8") } ?: "arquivo.pdf"
        val v = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, nome)
            put(MediaStore.Downloads.MIME_TYPE, tipo)
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/JR Orçamentos")
        }
        val uri = ctx.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: throw ErroPc("Não foi possível salvar em Downloads")
        c.inputStream.use { i -> ctx.contentResolver.openOutputStream(uri)!!.use { o -> i.copyTo(o) } }
        uri to tipo
    }
    try {
        ctx.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(destino, tipo).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
    } catch (e: ActivityNotFoundException) {
        Toast.makeText(ctx, "Salvo em Downloads/JR Orçamentos", Toast.LENGTH_LONG).show()
    }
}
