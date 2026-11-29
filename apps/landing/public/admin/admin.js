(function () {
  var API = 'https://servipagos-api-372527136105.us-east1.run.app';
  var KEY = 'sp-admin-token';
  var $ = function (id) { return document.getElementById(id); };
  var cop = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
  var num = new Intl.NumberFormat('es-CO');
  var when = new Intl.DateTimeFormat('es-CO', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Bogota' });
  var KIND = { income: 'Ingreso', tax: 'Impuestos', swap: 'Cambio', pay: 'Pago', blocked: 'Bloqueo', rules: 'Reglas', pause: 'Pausa' };

  function getToken() { try { return sessionStorage.getItem(KEY) || ''; } catch (e) { return ''; } }
  function setToken(t) { try { if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function msg(t) { $('msg').textContent = t || ''; }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function show(loggedIn) { $('login').hidden = loggedIn; $('panel').hidden = !loggedIn; }

  function kpi(label, value, sub) {
    var c = el('div', 'adm-card adm-kpi');
    c.appendChild(el('div', 'k', label));
    c.appendChild(el('div', 'v', value));
    if (sub) c.appendChild(el('div', 's', sub));
    return c;
  }

  function render(d) {
    var v = d.proposals.byVerdict, a = d.proposals.asked;
    var k = $('kpis'); k.textContent = '';
    k.appendChild(kpi('Personas registradas', num.format(d.people.registered), num.format(d.people.logins) + ' ingresos con Google'));
    k.appendChild(kpi('Onboardings completados', num.format(d.people.onboardingsCompleted)));
    k.appendChild(kpi('Chats', num.format(d.chats.userMessages), d.chats.activeAgents + ' de ' + d.chats.agents + ' agentes activos'));
    k.appendChild(kpi('Propuestas', num.format(d.proposals.total), 'Permite ' + v.PERMITE + ' · Pregunta ' + v.PREGUNTA + ' · Bloquea ' + v.BLOQUEA));
    k.appendChild(kpi('Aprobaciones con huella', num.format(d.approvalsWithBiometric), 'Preguntadas: ' + a.approved + ' aprobadas · ' + a.rejected + ' rechazadas · ' + a.expired + ' vencidas'));
    k.appendChild(kpi('Pagos ejecutados', num.format(d.payments.executed), cop.format(d.payments.totalCop)));
    k.appendChild(kpi('Total ejecutado', cop.format(d.executed.totalCop), d.executed.count + ' operaciones'));
    k.appendChild(kpi('Bloqueos', num.format(d.blocks)));

    var tb = $('events'); tb.textContent = '';
    if (!d.events.length) {
      var tr0 = el('tr'); var td0 = el('td', 'muted', 'Aún no hay eventos.'); td0.colSpan = 5; tr0.appendChild(td0); tb.appendChild(tr0);
    }
    d.events.forEach(function (e) {
      var tr = el('tr');
      tr.appendChild(el('td', 'num', when.format(new Date(e.at))));
      tr.appendChild(el('td', null, KIND[e.kind] || e.kind));
      var tv = el('td');
      if (e.verdict) tv.appendChild(el('span', 'adm-v v-' + e.verdict, e.verdict));
      tr.appendChild(tv);
      tr.appendChild(el('td', null, e.title));
      tr.appendChild(el('td', 'r', e.amountCop == null ? '' : cop.format(e.amountCop)));
      tb.appendChild(tr);
    });
    $('stamp').textContent = 'Actualizado ' + when.format(new Date(d.generatedAt));
  }

  function load() {
    var t = getToken();
    if (!t) { show(false); return; }
    msg('Cargando…');
    fetch(API + '/admin/metrics', { headers: { 'x-admin-token': t }, cache: 'no-store' })
      .then(function (r) {
        if (r.status === 401) { setToken(''); show(false); throw new Error('Token inválido.'); }
        if (r.status === 503) throw new Error('El portal admin no está configurado en la API.');
        if (!r.ok) throw new Error('La API respondió ' + r.status + '.');
        return r.json();
      })
      .then(function (d) { show(true); render(d); msg(''); })
      .catch(function (e) { msg(e.message || 'No pude conectar con la API.'); });
  }

  $('login').addEventListener('submit', function (ev) {
    ev.preventDefault();
    setToken($('token').value.trim());
    $('token').value = '';
    load();
  });
  $('refresh').addEventListener('click', load);
  $('logout').addEventListener('click', function () { setToken(''); show(false); msg(''); });
  load();
})();
