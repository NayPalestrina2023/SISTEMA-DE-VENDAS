// MercadoPDV · Painel de gestão (só aparece para gerente e proprietário). Carregado pelo index.html.
(function () {
  var G = { sec: "rev", k: null };
  var _tela = tela, _setTab = setTab;
  function ger() { return S.u && (S.u.papel === "gerente" || S.u.papel === "proprietario"); }

  tela = function () {
    _tela();
    if (ger() && S.sess && $("t_c") && !$("t_g")) {
      var b = document.createElement("button");
      b.id = "t_g"; b.textContent = "Gestão"; b.setAttribute("onclick", "setTab('g')");
      $("t_c").parentNode.appendChild(b);
      if (S.tab === "g") setTab("g");
    }
  };
  setTab = function (t) {
    if (t !== "g") { _setTab(t); var g = $("t_g"); if (g) g.className = ""; return; }
    S.tab = "g";
    ["v", "c", "e", "n", "g"].forEach(function (k) { var b = $("t_" + k); if (b) b.className = k === "g" ? "on" : ""; });
    msg(""); seguro(gestao);
  };

  async function gestao() {
    $("corpo").innerHTML = '<div class="row" style="margin:10px">'
      + '<button class="w" onclick="gSec(\'rev\')">Revisar</button><button class="w" onclick="gSec(\'ven\')">Vendedores</button>'
      + '<button class="w" onclick="gSec(\'est\')">Estoque</button><button class="w" onclick="gSec(\'fec\')">Fechamentos</button></div><div id="gc"></div>';
    await window.gSec(G.sec);
  }
  window.gSec = async function (s) {
    G.sec = s; $("gc").innerHTML = '<div class="card">Carregando…</div>';
    try { await ({ rev: gRev, ven: gVen, est: gEst, fec: gFec })[s](); }
    catch (e) { if (e && e.auth) { telaLogin(); msg(e.message); } else $("gc").innerHTML = '<div class="card er">' + esc((e && e.message) || "Erro") + '</div>'; }
  };
  var dt = function (x) { return new Date(x).toLocaleString("pt-BR"); };
  function nomes(u) { var n = {}; u.forEach(function (x) { n[x.id] = x.nome; }); return n; }

  async function gRev() {
    var v = await sel("vendas?select=id,numero,total_centavos,origem,ocorrido_em,criado_em,motivo_revisao&revisar=eq.true&order=numero.desc&limit=30");
    $("gc").innerHTML = '<div class="card"><b>Vendas para revisar (' + v.length + ')</b><p><small>Vendas offline sem estoque, ou com total diferente do servidor.</small></p>'
      + (v.length ? v.map(function (x) {
        return '<div class="l"><span>Nº ' + x.numero + ' · ' + (x.origem === "offline" ? "offline" : "online") + '<br><small>' + dt(x.ocorrido_em || x.criado_em) + '<br>' + esc(x.motivo_revisao || "") + '</small></span>'
          + '<span style="text-align:right"><b>' + R(x.total_centavos) + '</b><br><button class="w" onclick="gRevisada(\'' + esc(x.id) + '\')">Marcar revisada</button></span></div>';
      }).join("") : '<p>Nenhuma venda para revisar. ✅</p>') + '</div>';
  }
  window.gRevisada = function (id) {
    var o = prompt("Observação da revisão (ex.: estoque conferido):"); if (o === null) return;
    seguro(async function () { await rpc("marcar_venda_revisada", { p_venda: id, p_obs: o || null }); await window.gSec("rev"); msg("Venda marcada como revisada.", 1); });
  };

  async function gVen() {
    var v = await sel("vendas?select=id,operador_id,total_centavos,criado_em&status=eq.concluida&order=criado_em.desc&limit=100");
    var nm = nomes(await sel("usuarios?select=id,nome"));
    var pg = v.length ? await sel("pagamentos?select=venda_id,forma,valor_centavos&venda_id=in.(" + v.map(function (x) { return x.id; }).join(",") + ")") : [];
    var dono = {}; v.forEach(function (x) { dono[x.id] = x.operador_id; });
    var g = {}, tot = 0;
    v.forEach(function (x) { var a = g[x.operador_id] = g[x.operador_id] || { n: 0, t: 0, f: {} }; a.n++; a.t += x.total_centavos; tot += x.total_centavos; });
    pg.forEach(function (p) { var a = g[dono[p.venda_id]]; if (a) a.f[p.forma] = (a.f[p.forma] || 0) + p.valor_centavos; });
    var FN = { dinheiro: "Dinheiro", pix: "Pix", debito: "Débito", credito: "Crédito", crediario: "Crediário" };
    $("gc").innerHTML = '<div class="card"><b>Vendas por vendedor</b><p><small>Últimas ' + v.length + ' vendas · total ' + R(tot) + '. Em "Dinheiro" entra o valor recebido, antes do troco.</small></p>'
      + (Object.keys(g).length ? Object.keys(g).map(function (k) {
        var a = g[k];
        return '<div class="l"><span><b>' + esc(nm[k] || "Usuário") + '</b><br><small>' + a.n + ' venda(s) · ticket médio ' + R(Math.round(a.t / a.n)) + '<br>'
          + Object.keys(a.f).map(function (f) { return esc(FN[f] || f) + " " + R(a.f[f]); }).join(" · ") + '</small></span><b>' + R(a.t) + '</b></div>';
      }).join("") : '<p>Nenhuma venda ainda.</p>') + '</div>';
  }

  async function gEst() {
    var e = await sel("estoque_loja?select=produto_id,quantidade,estoque_minimo&order=quantidade.asc&limit=100");
    var nm = {}; S.cat.forEach(function (p) { nm[p.id] = p.nome; });
    $("gc").innerHTML = '<div class="card"><b>Estoque (menores saldos primeiro)</b>'
      + (e.length ? e.map(function (x) {
        var lo = Number(x.quantidade) <= Number(x.estoque_minimo);
        return '<div class="l"><span>' + esc(nm[x.produto_id] || "Produto") + '</span><b class="' + (lo ? "er" : "ok") + '">' + Number(x.quantidade) + (lo ? " ⚠" : "") + '</b></div>';
      }).join("") : '<p>Sem estoque cadastrado.</p>') + '</div>'
      + '<div class="card"><b>Registrar movimentação</b><input id="gcod" inputmode="numeric" placeholder="Código de barras do produto">'
      + '<select id="gtp"><option value="compra">Entrada por compra</option><option value="devolucao">Devolução de cliente</option><option value="perda">Perda / avaria</option><option value="ajuste">Ajuste (use + ou −)</option></select>'
      + '<input id="gqt" inputmode="decimal" placeholder="Quantidade"><input id="gmo" placeholder="Motivo"><button class="g" onclick="gMov()">Registrar</button></div>';
  }
  window.gMov = function () {
    seguro(async function () {
      var p = await acharCod($("gcod").value.replace(/\D/g, "")); if (!p) { msg("Produto não encontrado."); return; }
      var qs = $("gqt").value.trim().replace(",", "."), q = Number(qs), t = $("gtp").value, m = $("gmo").value.trim();
      if (qs === "" || !isFinite(q) || q === 0) { msg("Quantidade inválida."); return; }
      if (m.length < 3) { msg("Informe o motivo."); return; }
      var sig = p.id + "|" + t + "|" + q + "|" + m; if (!G.k || G.k.sig !== sig) G.k = { sig: sig, k: "es-" + uuid() };
      await rpc("movimentar_estoque", { p_loja: S.terms.find(function (x) { return x.id === S.term; }).loja_id, p_produto: p.id, p_tipo: t, p_quantidade: q, p_motivo: m, p_chave: G.k.k });
      G.k = null; await window.gSec("est"); msg("Estoque atualizado: " + p.nome + ".", 1);
    });
  };

  async function gFec() {
    var s = await sel("caixa_sessoes?select=id,aberta_por,fechada_por,aberta_em,fechada_em,status,dinheiro_esperado_centavos,dinheiro_contado_centavos,diferenca_centavos&order=aberta_em.desc&limit=20");
    var nm = nomes(await sel("usuarios?select=id,nome"));
    $("gc").innerHTML = '<div class="card"><b>Caixas (últimos 20)</b>'
      + (s.length ? s.map(function (x) {
        var fe = x.status === "fechada";
        return '<div class="l"><span>' + (fe ? "Fechado" : "🟢 Aberto") + ' · aberto por ' + esc(nm[x.aberta_por] || "?") + (fe ? ' · fechado por ' + esc(nm[x.fechada_por] || "?") : "")
          + '<br><small>' + dt(x.aberta_em) + (fe ? '<br>esperado ' + R(x.dinheiro_esperado_centavos) + ' · contado ' + R(x.dinheiro_contado_centavos) : "") + '</small></span>'
          + (fe ? '<b class="' + (x.diferenca_centavos ? "er" : "ok") + '">' + (x.diferenca_centavos ? "Dif. " + R(x.diferenca_centavos) : "Sem diferença") + '</b>' : "") + '</div>';
      }).join("") : '<p>Nenhum caixa ainda.</p>') + '</div>';
  }
})();
