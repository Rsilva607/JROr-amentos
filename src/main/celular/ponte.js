// No celular não há preload do Electron: este script cria window.api e window.sistema falando com o PC por HTTP.
(function () {
  const erro = (e) => ({ ok: false, erro: e instanceof Error ? e.message : String(e) })
  const so = (texto) => async () => ({ ok: false, erro: texto })

  async function canal(nome, args) {
    const r = await fetch('/api/canal/' + nome, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(args) })
    if (r.status === 401) { location.href = '/entrar'; return { ok: false, erro: 'Digite o PIN de novo' } }
    if (!r.ok) return { ok: false, erro: await mensagem(r) }
    return r.json()
  }
  async function mensagem(r) {
    try { return (await r.json()).erro || 'Erro ' + r.status } catch { return 'Erro ' + r.status }
  }

  // window.api.<método>(...) -> canal repo:<método> (ou motor:calcularItem), igual ao preload
  window.api = new Proxy({}, {
    get: (_, nome) => (typeof nome !== 'string' || nome === 'then') ? undefined
      : (...a) => canal((nome === 'calcularItem' ? 'motor:' : 'repo:') + nome, a).catch(erro),
  })

  /** Baixa o arquivo no celular; devolve o endereço local dele (o "Abrir PDF" do aviso usa). */
  async function baixar(url) {
    // No app Android, quem baixa e abre é o próprio app (o WebView não baixa blob:)
    if (window.JRApp) { window.JRApp.baixar(new URL(url, location.href).href); return { ok: true, valor: url } }
    try {
      const r = await fetch(url)
      if (r.status === 401) { location.href = '/entrar'; return { ok: false, erro: 'Digite o PIN de novo' } }
      if (!r.ok) return { ok: false, erro: await mensagem(r) }
      const m = /filename\*=UTF-8''([^;]+)/.exec(r.headers.get('Content-Disposition') || '')
      const href = URL.createObjectURL(await r.blob())
      const a = document.createElement('a')
      a.href = href; a.download = m ? decodeURIComponent(m[1]) : 'arquivo'
      document.body.appendChild(a); a.click(); a.remove()
      return { ok: true, valor: href }
    } catch (e) { return erro(e) }
  }
  const periodo = (tipo) => (p) => baixar('/api/pdf?tipo=' + tipo + '&de=' + encodeURIComponent(p.de) + '&ate=' + encodeURIComponent(p.ate))

  /** Abre em outra aba; se o navegador bloquear (veio depois de salvar), abre nesta mesma. */
  function abrir(url) {
    if (!window.open(url, '_blank')) location.href = url
    return { ok: true, valor: undefined }
  }

  function escolherAnexo() {
    return new Promise((fim) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.addEventListener('cancel', () => fim({ ok: true, valor: null }))
      input.addEventListener('change', async () => {
        const f = input.files && input.files[0]
        if (!f) { fim({ ok: true, valor: null }); return }
        try {
          const r = await fetch('/api/anexo?nome=' + encodeURIComponent(f.name), { method: 'POST', body: f })
          fim(r.ok ? { ok: true, valor: (await r.json()).caminho } : { ok: false, erro: await mensagem(r) })
        } catch (e) { fim(erro(e)) }
      })
      input.click()
    })
  }

  let sujo = false
  window.addEventListener('beforeunload', (e) => { if (sujo) e.preventDefault() })
  const soNoPc = so('Isto só dá para fazer no computador')

  window.sistema = {
    celular: true,
    salvarPdfCliente: (id) => baixar('/api/pdf?tipo=cliente&id=' + id),
    salvarPdfInterno: (id) => baixar('/api/pdf?tipo=interno&id=' + id),
    salvarPdfMes: periodo('mes'),
    salvarPdfRelatorio: periodo('relatorio'),
    salvarCsv: periodo('csv'),
    abrirWhatsapp: async (url) => (typeof url === 'string' && url.startsWith('https://wa.me/')) ? abrir(url) : { ok: false, erro: 'Endereço do WhatsApp inválido' },
    escolherAnexo,
    abrirArquivo: async (c) => {
      const s = String(c)
      if (window.JRApp) { window.JRApp.baixar(new URL(s.startsWith('/api/') ? s : '/arquivo?c=' + encodeURIComponent(s), location.href).href); return { ok: true, valor: undefined } }
      return abrir(s.startsWith('blob:') ? s : '/arquivo?c=' + encodeURIComponent(s))
    },
    lerAnexoImagem: (c) => canal('sistema:lerAnexoImagem', [c]).catch(erro),
    abrirFicha: async (id) => abrir('/ficha/' + id),
    pdfPronto: () => {},
    definirAlteracoes: (s) => { sujo = s === true },
    definirTema: () => {},
    estadoBanco: async () => ({ ok: true, valor: { aberto: true, caminho: '' } }),
    tentarDeNovo: async () => { location.reload(); return { ok: true, valor: undefined } },
    escolherBanco: soNoPc, criarBanco: soNoPc,
    infoBanco: async () => ({ ok: true, valor: { caminho: '', pastaBackup: '', backupAutomatico: false, ultimoBackup: null } }),
    definirBackup: soNoPc, escolherPastaBackup: soNoPc, fazerBackupAgora: soNoPc, abrirPastaBackup: soNoPc, restaurarBackup: soNoPc,
    infoCelular: soNoPc, definirCelular: soNoPc,
    aoAvisoSistema: () => () => {},
  }
})()
