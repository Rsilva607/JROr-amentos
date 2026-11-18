// Lê a lista bagunçada que o cliente manda no WhatsApp e devolve linhas da ficha.
// lerWhats(texto, mangaPadrao) -> { itens: [{nome, tam, manga, qtd}], ignoradas: [linha] }
(function () {
  const L = "[\\p{L}\\d]"; // letra (com acento) ou número: fronteira de palavra de verdade
  const TAM = new RegExp(`(?<!${L})(XXGG|XXG|XGGG|XGG|XG|EXGG|EXG|GGG|GG|G[1-5]|BL|PP|P|M|G)(?!${L})`, "giu");
  const ANOS = /(\d{1,2})\s*anos?(?![\p{L}])/giu;
  const PALAVRA_TAM = { pequeno: "P", pequena: "P", "médio": "M", medio: "M", "média": "M", media: "M", grande: "G" };
  const PALAVRA_RE = new RegExp(`(?<!${L})(${Object.keys(PALAVRA_TAM).join("|")})(?!${L})`, "giu");
  const LONGA = /manga\s*(longa|comprida)|(?<![\p{L}])ML(?![\p{L}])|(?<![\p{L}])longa(?![\p{L}])/giu;
  const CURTA = /manga\s*curta|(?<![\p{L}])MC(?![\p{L}])|(?<![\p{L}])curta(?![\p{L}])/giu;
  const QTD = /(\d+)\s*(?:x|un|und|unid|unidades?|p[çc]s?|pe[çc]as?|camisetas?|camisas?)(?![\p{L}])|(?<![\p{L}])x\s*(\d+)|\((\d+)\)/iu;

  function limpaPrefixo(l) {
    return l
      .replace(/^\s*\[[^\]]*\]\s*[^:]{1,40}:\s*/, "")                       // [18/11/26 09:12] Fulano: ...
      .replace(/^\s*\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}\s*-\s*[^:]{1,40}:\s*/, "") // 18/11/2026 09:12 - Fulano: ...
      .replace(/^\s*(?:[-•*>]+|\d{1,3}\s*[.)º°-])\s*/u, "")                 // marcador ou numeração da lista
      .replace(/[\p{Extended_Pictographic}️‍]/gu, " ")
      .replace(/(?<![\p{L}])nome\s*[:=-]\s*/giu, " ")
      .replace(/(?<![\p{L}])(tamanho|tam\.?|tm)(?![\p{L}])\s*[:=-]?\s*/giu, " ");
  }

  function temTam(s) {
    return s.search(TAM) >= 0 || s.search(ANOS) >= 0 || s.search(PALAVRA_RE) >= 0; // search ignora lastIndex das regex globais
  }

  function lerTrecho(t, mangaPadrao) {
    let s = " " + t + " ", tam = "", qtd = 1;
    const mangas = [];
    if (s.search(LONGA) >= 0) { mangas.push("Longa"); s = s.replace(LONGA, " "); }
    if (s.search(CURTA) >= 0) { mangas.push("Curta"); s = s.replace(CURTA, " "); }
    const semNome = /sem\s+nome/iu.test(s); s = s.replace(/sem\s+nome/giu, " ");

    const q = s.match(QTD);
    if (q) { qtd = parseInt(q[1] || q[2] || q[3]); s = s.replace(q[0], " "); }

    let m;
    if ((m = [...s.matchAll(ANOS)].pop())) { tam = `${parseInt(m[1])} anos`; s = s.replace(m[0], " "); }
    if (!tam && (m = [...s.matchAll(TAM)].pop())) { tam = m[1].toUpperCase(); s = s.slice(0, m.index) + " " + s.slice(m.index + m[0].length); }
    if (!tam && (m = [...s.matchAll(PALAVRA_RE)].pop())) { tam = PALAVRA_TAM[m[1].toLowerCase()]; s = s.replace(m[0], " "); }

    // número solto: com tamanho achado é quantidade ("2 G"); sem tamanho, fica como tamanho para revisar ("Lolo 10")
    const solto = s.match(/(?<![\p{L}\d])(\d{1,3})(?![\p{L}\d])/u);
    if (solto) { if (tam) { if (!q) qtd = parseInt(solto[1]); } else tam = solto[1]; s = s.replace(solto[0], " "); }

    let nome = s.replace(/\s+/g, " ").replace(/^[\s\-–—:|/()=,.*_+]+|[\s\-–—:|/()=,.*_+]+$/g, "").replace(/\s+[-–—:|/=]+\s+/g, " ").trim();
    if (semNome) nome = "";
    if (!tam && !mangas.length) return null;
    return (mangas.length ? mangas : [mangaPadrao || ""]).map(manga => ({ nome, tam, manga, qtd: qtd || 1 }));
  }

  function lerWhats(texto, mangaPadrao = "") {
    const itens = [], ignoradas = [];
    for (const bruta of String(texto).split(/\r?\n/)) {
      const linha = limpaPrefixo(bruta).trim();
      if (!linha) continue;
      const partes = linha.split(/[;,]/);
      const trechos = partes.filter(temTam).length > 1 ? partes : [linha];
      for (const t of trechos) {
        if (!t.trim()) continue;
        const r = lerTrecho(t, mangaPadrao);
        if (r) itens.push(...r); else ignoradas.push(bruta.trim());
      }
    }
    return { itens, ignoradas };
  }

  if (typeof module !== "undefined") module.exports = lerWhats; else window.lerWhats = lerWhats;
})();
