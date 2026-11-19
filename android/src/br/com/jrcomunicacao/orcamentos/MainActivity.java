package br.com.jrcomunicacao.orcamentos;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.net.URLDecoder;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Abre o JR Orçamentos do computador da loja. Procura o PC no Wi-Fi (porta 8130, rota /ola),
 * guarda o endereço e mostra as telas num WebView. PDF baixa para Downloads e abre;
 * WhatsApp abre o app; anexo vem da galeria ou dos arquivos.
 */
public class MainActivity extends Activity {
    private static final int PORTA = 8130;
    private static final int ESCOLHER_ARQUIVO = 1;

    private WebView web;
    private SharedPreferences prefs;
    private String endereco; // ex.: http://192.168.0.7:8130
    private ValueCallback<Uri[]> arquivoPendente;
    private final Handler principal = new Handler(Looper.getMainLooper());
    private final ExecutorService fundo = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);
        prefs = getSharedPreferences("jr", MODE_PRIVATE);
        getWindow().setStatusBarColor(Color.rgb(0xf4, 0xf3, 0xf0));
        getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);

        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setSupportMultipleWindows(false); // window.open abre na mesma tela (voltar com o botão do celular)
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Ponte(), "JRApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (doPc(u)) return false;
                if ("about".equals(u.getScheme()) || "data".equals(u.getScheme())) return false;
                abrirFora(u); // wa.me e outros: abre no app certo (WhatsApp)
                return true;
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                if (endereco != null && url.equals(endereco + "/")) v.clearHistory(); // "voltar" não cai na tela de procura
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) mostrarAviso("O computador da loja não respondeu.<br><br>Confira o Wi-Fi e se o JR Orçamentos está aberto no PC.", true);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (arquivoPendente != null) arquivoPendente.onReceiveValue(null);
                arquivoPendente = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/pdf", "application/octet-stream"});
                try {
                    startActivityForResult(Intent.createChooser(i, "Escolher anexo"), ESCOLHER_ARQUIVO);
                } catch (ActivityNotFoundException e) {
                    arquivoPendente = null;
                    return false;
                }
                return true;
            }
        });

        conectar(prefs.getString("endereco", null));
    }

    /** Tenta o endereço guardado; se não responder, procura o PC na rede. */
    private void conectar(String guardado) {
        mostrarAviso("Procurando o computador da loja…", false);
        fundo.execute(() -> {
            String achado = (guardado != null && responde(guardado, 1500)) ? guardado : procurar();
            principal.post(() -> {
                if (achado == null) {
                    mostrarAviso("Não achei o computador da loja.<br><br>Confira se o celular está no <b>Wi-Fi da loja</b> e se o JR Orçamentos está <b>aberto no PC</b>, com o acesso pelo celular ligado em Configurações.", true);
                    return;
                }
                endereco = achado;
                prefs.edit().putString("endereco", achado).apply();
                web.loadUrl(achado + "/");
            });
        });
    }

    /** O servidor do PC responde "jr-orcamentos" em /ola. */
    private static boolean responde(String base, int ms) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(base + "/ola").openConnection();
            c.setConnectTimeout(ms);
            c.setReadTimeout(ms);
            if (c.getResponseCode() != 200) return false;
            byte[] b = new byte[32];
            int n = c.getInputStream().read(b);
            return n > 0 && new String(b, 0, n, "UTF-8").startsWith("jr-orcamentos");
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Varre a rede do Wi-Fi (x.x.x.1 a 254) atrás do PC na porta 8130. */
    private static String procurar() {
        String prefixo = null;
        try {
            for (NetworkInterface ni : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InetAddress a : Collections.list(ni.getInetAddresses())) {
                    if (a instanceof Inet4Address && a.isSiteLocalAddress()) {
                        String ip = a.getHostAddress();
                        prefixo = ip.substring(0, ip.lastIndexOf('.') + 1);
                        if (ni.getName().startsWith("wlan")) break;
                    }
                }
                if (prefixo != null && ni.getName().startsWith("wlan")) break;
            }
        } catch (Exception ignorado) { /* sem rede */ }
        if (prefixo == null) return null;
        AtomicReference<String> achado = new AtomicReference<>();
        ExecutorService pool = Executors.newFixedThreadPool(48);
        for (int i = 1; i < 255; i++) {
            String base = "http://" + prefixo + i + ":" + PORTA;
            pool.execute(() -> { if (achado.get() == null && responde(base, 700)) achado.compareAndSet(null, base); });
        }
        pool.shutdown();
        try { pool.awaitTermination(15, TimeUnit.SECONDS); } catch (InterruptedException ignorado) { /* segue com o que achou */ }
        return achado.get();
    }

    /** Tela simples do próprio app (procurando / não achei, com "Tentar de novo"). */
    private void mostrarAviso(String texto, boolean comBotao) {
        String botao = comBotao ? "<button onclick='JRApp.tentarDeNovo()'>Tentar de novo</button>" : "<div class='gira'></div>";
        String html = "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'><style>"
            + "body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f3f0;color:#1d1d1f;font:16px/1.5 system-ui,sans-serif;padding:24px;box-sizing:border-box;text-align:center}"
            + "h1{font-size:20px;font-weight:500;margin:0 0 12px}p{color:#555;margin:0 0 24px}"
            + "button{min-height:48px;padding:0 28px;border:0;border-radius:10px;background:#1d1d1f;color:#fff;font:inherit;font-weight:500}"
            + ".gira{width:28px;height:28px;margin:0 auto;border:3px solid #ddd;border-top-color:#1d1d1f;border-radius:50%;animation:g 1s linear infinite}@keyframes g{to{transform:rotate(360deg)}}"
            + "</style></head><body><div><h1>JR Orçamentos</h1><p>" + texto + "</p>" + botao + "</div></body></html>";
        web.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

/** Mesmo esquema, host e porta do PC guardado (comparar o texto do começo deixaria passar "http://pc:8130@outro"). */
    private boolean doPc(Uri u) {
        if (endereco == null || u == null || u.getUserInfo() != null) return false;
        Uri pc = Uri.parse(endereco);
        return "http".equals(u.getScheme()) && pc.getHost() != null && pc.getHost().equals(u.getHost()) && pc.getPort() == u.getPort();
    }

    private void abrirFora(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Nenhum app para abrir isto", Toast.LENGTH_LONG).show();
        }
    }

    /** Chamado pelo ponte.js (window.JRApp). */
    private class Ponte {
        @JavascriptInterface
        public void tentarDeNovo() {
            principal.post(() -> conectar(prefs.getString("endereco", null)));
        }

        @JavascriptInterface
        public void baixar(String url) {
            if (!doPc(Uri.parse(url))) return; // só arquivos do PC da loja
            principal.post(() -> Toast.makeText(MainActivity.this, "Baixando…", Toast.LENGTH_SHORT).show());
            fundo.execute(() -> baixarEAbrir(url));
        }
    }

    /** Baixa com o cookie do PIN, grava em Downloads e abre no app do celular (leitor de PDF, galeria…). */
    private void baixarEAbrir(String url) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(url).openConnection();
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie != null) c.setRequestProperty("Cookie", cookie);
            c.setConnectTimeout(5000);
            c.setReadTimeout(60000);
            if (c.getResponseCode() != 200) throw new Exception("O computador respondeu " + c.getResponseCode());
            String tipo = c.getContentType() == null ? "application/octet-stream" : c.getContentType().split(";")[0].trim();
            String nome = nomeDoArquivo(c.getHeaderField("Content-Disposition"), url, tipo);

            ContentValues v = new ContentValues();
            v.put(MediaStore.Downloads.DISPLAY_NAME, nome);
            v.put(MediaStore.Downloads.MIME_TYPE, tipo);
            v.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/JR Orçamentos");
            Uri destino = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (destino == null) throw new Exception("Não foi possível salvar em Downloads");
            try (InputStream in = c.getInputStream(); OutputStream out = getContentResolver().openOutputStream(destino)) {
                byte[] b = new byte[64 * 1024];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
            }
            principal.post(() -> {
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(destino, tipo);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivity(i);
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(this, "Salvo em Downloads/JR Orçamentos: " + nome, Toast.LENGTH_LONG).show();
                }
            });
        } catch (Exception e) {
            String msg = e.getMessage();
            principal.post(() -> Toast.makeText(this, "Não foi possível baixar: " + msg, Toast.LENGTH_LONG).show());
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static String nomeDoArquivo(String disp, String url, String tipo) {
        if (disp != null) {
            Matcher m = Pattern.compile("filename\\*=UTF-8''([^;]+)").matcher(disp);
            if (m.find()) {
                try { return URLDecoder.decode(m.group(1), "UTF-8"); } catch (Exception ignorado) { /* usa o padrão */ }
            }
        }
        String fim = Uri.parse(url).getLastPathSegment();
        if ("application/pdf".equals(tipo)) return (fim == null ? "arquivo" : fim) + ".pdf";
        return fim == null ? "arquivo" : fim;
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        if (pedido == ESCOLHER_ARQUIVO && arquivoPendente != null) {
            arquivoPendente.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultado, dados));
            arquivoPendente = null;
            return;
        }
        super.onActivityResult(pedido, resultado, dados);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush(); // o PIN fica lembrado mesmo se o Android fechar o app
    }
}
