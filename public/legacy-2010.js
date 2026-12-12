/* Match Wallet — 2010-2013 Legacy Android 2.3-4.3 WebKit Fallback (Pure ES3) */
(function () {
  function bootLegacyIfNeeded() {
    var root = document.getElementById('root');
    if (!root) return;
    if (root.children && root.children.length > 0) return;

    var KEY = 'paisatrack_team_state_v2';
    var state = null;
    try {
      var raw = window.localStorage ? window.localStorage.getItem(KEY) : null;
      if (raw) state = JSON.parse(raw);
    } catch (e) {}

    if (!state || !state.holders) {
      state = {
        teamName: 'My Cricket Team',
        teamCode: 'TEAM-26',
        currency: 'Rs.',
        defaultMatchFee: 100,
        holders: [],
        players: [],
        matches: [],
        expenses: [],
        transfers: [],
        deposits: []
      };
    }

    function save() {
      try {
        if (window.localStorage) {
          window.localStorage.setItem(KEY, JSON.stringify(state));
        }
      } catch (e) {}
      render();
    }

    var activeTab = 'home';

    function calcBalances() {
      var map = {};
      var i, j, h, m, e, d, exp;
      for (i = 0; i < state.holders.length; i++) {
        h = state.holders[i];
        map[h.id] = 0;
      }
      for (i = 0; i < (state.deposits || []).length; i++) {
        d = state.deposits[i];
        if (map[d.holderId] !== undefined) map[d.holderId] += Number(d.amount) || 0;
      }
      for (i = 0; i < state.matches.length; i++) {
        m = state.matches[i];
        for (j = 0; j < m.entries.length; j++) {
          e = m.entries[j];
          if (e.paidAmount > 0 && e.paidToHolderId && map[e.paidToHolderId] !== undefined) {
            map[e.paidToHolderId] += Number(e.paidAmount) || 0;
          }
        }
      }
      for (i = 0; i < state.expenses.length; i++) {
        exp = state.expenses[i];
        if (map[exp.paidFromHolderId] !== undefined) {
          map[exp.paidFromHolderId] -= Number(exp.amount) || 0;
        }
      }
      return map;
    }

    function esc(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function render() {
      var balMap = calcBalances();
      var total = 0;
      var k;
      for (k in balMap) {
        if (balMap.hasOwnProperty(k)) total += balMap[k];
      }

      var html =
        '<div style="background:#34332f;color:#f6f4ee;min-height:100%;font-family:sans-serif;padding:12px 12px 76px;">' +
        '<div style="background:#0f7a49;border-radius:16px;padding:16px;margin-bottom:12px;color:#fff;">' +
        '<div style="font-size:12px;opacity:0.85;">' + esc(state.teamName) + ' · Match Wallet</div>' +
        '<div style="font-size:28px;font-weight:bold;margin-top:4px;">Rs. ' + total + '</div>' +
        '</div>';

      if (activeTab === 'home' || activeTab === 'paisa') {
        html += '<div style="background:#403f3a;border:1px solid #55534c;border-radius:14px;padding:12px;margin-bottom:12px;">';
        html += '<div style="font-weight:bold;margin-bottom:8px;">Wallets (' + state.holders.length + ')</div>';
        for (var i = 0; i < state.holders.length; i++) {
          var wh = state.holders[i];
          html +=
            '<div style="background:#4b4a44;border-radius:10px;padding:10px;margin-bottom:8px;">' +
            '<div style="font-weight:bold;">' + esc(wh.name) + ' (' + esc(wh.ownerName) + ')</div>' +
            '<div style="color:#c2f542;font-size:18px;font-weight:bold;">Rs. ' + (balMap[wh.id] || 0) + '</div>' +
            '<button onclick="window.__mwAddMoney(\'' + wh.id + '\')" style="margin-top:6px;background:#c2f542;color:#10210a;border:none;padding:7px 12px;border-radius:8px;font-weight:bold;">+ Add Money</button>' +
            '</div>';
        }
        html +=
          '<button onclick="window.__mwAddWallet()" style="background:#5dd6f5;color:#06202b;border:none;padding:9px 14px;border-radius:10px;font-weight:bold;margin-right:6px;">+ Wallet</button>' +
          '<button onclick="window.__mwAddExpense()" style="background:#ff7a98;color:#2e0a14;border:none;padding:9px 14px;border-radius:10px;font-weight:bold;">+ Kharcha</button>' +
          '</div>';
      }

      if (activeTab === 'home' || activeTab === 'squad') {
        html += '<div style="background:#403f3a;border:1px solid #55534c;border-radius:14px;padding:12px;margin-bottom:12px;">';
        html += '<div style="font-weight:bold;margin-bottom:8px;">Squad (' + state.players.length + ')</div>';
        for (var p = 0; p < state.players.length; p++) {
          html += '<div style="background:#4b4a44;border-radius:8px;padding:8px 10px;margin-bottom:6px;">' + esc(state.players[p].name) + '</div>';
        }
        html += '<button onclick="window.__mwAddPlayer()" style="background:#c2f542;color:#10210a;border:none;padding:9px 14px;border-radius:10px;font-weight:bold;">+ Add Player</button></div>';
      }

      if (activeTab === 'home' || activeTab === 'matches') {
        html += '<div style="background:#403f3a;border:1px solid #55534c;border-radius:14px;padding:12px;margin-bottom:12px;">';
        html += '<div style="font-weight:bold;margin-bottom:8px;">Matches (' + state.matches.length + ')</div>';
        for (var mIdx = 0; mIdx < state.matches.length; mIdx++) {
          var mm = state.matches[mIdx];
          html += '<div style="background:#4b4a44;border-radius:10px;padding:10px;margin-bottom:8px;"><div style="font-weight:bold;margin-bottom:6px;">' + esc(mm.title) + ' (Fee Rs. ' + mm.defaultFee + ')</div>';
          for (var eIdx = 0; eIdx < mm.entries.length; eIdx++) {
            var en = mm.entries[eIdx];
            var pName = 'Player';
            for (var q = 0; q < state.players.length; q++) {
              if (state.players[q].id === en.playerId) pName = state.players[q].name;
            }
            html +=
              '<div style="padding:6px 0;border-top:1px solid #58564f;">' +
              esc(pName) + ' — Paid: Rs. ' + en.paidAmount + ' / ' + en.feeAmount +
              ' <button onclick="window.__mwPay(\'' + mm.id + '\',\'' + en.playerId + '\',' + en.feeAmount + ')" style="float:right;background:#ffc94d;color:#2a1b02;border:none;padding:4px 10px;border-radius:6px;font-weight:bold;">Pay</button></div>';
          }
          html += '</div>';
        }
        html += '<button onclick="window.__mwNewMatch()" style="background:#c2f542;color:#10210a;border:none;padding:9px 14px;border-radius:10px;font-weight:bold;">+ New Match</button></div>';
      }

      html +=
        '<div style="position:fixed;left:8px;right:8px;bottom:8px;background:#181b20;border-radius:20px;padding:6px;text-align:center;">' +
        '<button onclick="window.__mwTab(\'home\')" style="background:' + (activeTab === 'home' ? '#c2f542' : 'transparent') + ';color:' + (activeTab === 'home' ? '#10210a' : '#fff') + ';border:none;padding:8px 10px;border-radius:14px;font-weight:bold;margin:0 2px;">Home</button>' +
        '<button onclick="window.__mwTab(\'matches\')" style="background:' + (activeTab === 'matches' ? '#c2f542' : 'transparent') + ';color:' + (activeTab === 'matches' ? '#10210a' : '#fff') + ';border:none;padding:8px 10px;border-radius:14px;font-weight:bold;margin:0 2px;">Matches</button>' +
        '<button onclick="window.__mwTab(\'squad\')" style="background:' + (activeTab === 'squad' ? '#c2f542' : 'transparent') + ';color:' + (activeTab === 'squad' ? '#10210a' : '#fff') + ';border:none;padding:8px 10px;border-radius:14px;font-weight:bold;margin:0 2px;">Squad</button>' +
        '<button onclick="window.__mwTab(\'paisa\')" style="background:' + (activeTab === 'paisa' ? '#c2f542' : 'transparent') + ';color:' + (activeTab === 'paisa' ? '#10210a' : '#fff') + ';border:none;padding:8px 10px;border-radius:14px;font-weight:bold;margin:0 2px;">Paisa</button>' +
        '</div></div>';

      root.innerHTML = html;
    }

    window.__mwTab = function (t) { activeTab = t; render(); };
    window.__mwAddWallet = function () {
      var name = prompt('Wallet Name (e.g. Malik Cash):');
      if (!name) return;
      var owner = prompt('Person Name:', 'Me') || 'Me';
      state.holders.push({ id: 'h-' + new Date().getTime(), name: name, ownerName: owner, holderType: 'cash', color: '#C2F542' });
      save();
    };
    window.__mwAddMoney = function (hid) {
      var amt = Number(prompt('Add Money Amount (Rs.):', '2000') || '0');
      if (amt <= 0) return;
      if (!state.deposits) state.deposits = [];
      state.deposits.push({ id: 'd-' + new Date().getTime(), holderId: hid, amount: amt, note: 'Deposit', date: '2026-12-12', createdAt: '' });
      save();
    };
    window.__mwAddExpense = function () {
      if (!state.holders.length) { alert('Pehle Wallet banayein'); return; }
      var balMap = calcBalances();
      var h = state.holders[0];
      var title = prompt('Kharcha Purpose (e.g. Hardball):');
      if (!title) return;
      var amt = Number(prompt('Amount (Rs.) [Avail ' + (balMap[h.id] || 0) + ']:', '300') || '0');
      if (amt <= 0 || amt > (balMap[h.id] || 0)) { alert('Wallet mein balance kam hai'); return; }
      state.expenses.push({ id: 'e-' + new Date().getTime(), title: title, category: 'hardball', amount: amt, paidTo: 'Shop', paidFromHolderId: h.id, date: '2026-12-12', createdAt: '' });
      save();
    };
    window.__mwAddPlayer = function () {
      var name = prompt('Player Name:');
      if (!name) return;
      state.players.push({ id: 'p-' + new Date().getTime(), name: name, type: 'regular', role: 'All-Rounder', avatarColor: '#C2F542', isFriend: true, joinedAt: '2026-12-12' });
      save();
    };
    window.__mwNewMatch = function () {
      if (!state.players.length) { alert('Pehle Squad mein Player add karein'); return; }
      var title = prompt('Match Title:', 'Match #' + (state.matches.length + 1));
      if (!title) return;
      var fee = Number(prompt('Fee per player (Rs.):', String(state.defaultMatchFee || 100)) || '100');
      var entries = [];
      for (var i = 0; i < state.players.length; i++) {
        entries.push({ playerId: state.players[i].id, feeAmount: fee, paidAmount: 0, status: 'unpaid' });
      }
      state.matches.unshift({ id: 'm-' + new Date().getTime(), title: title, date: '2026-12-12', ground: 'Ground', defaultFee: fee, entries: entries, createdAt: '' });
      save();
    };
    window.__mwPay = function (mid, pid, fee) {
      if (!state.holders.length) { alert('Pehle Wallet banayein'); return; }
      var amt = Number(prompt('Paid Amount (Rs. 0 - ' + fee + '):', String(fee)));
      if (isNaN(amt) || amt < 0) return;
      for (var i = 0; i < state.matches.length; i++) {
        if (state.matches[i].id === mid) {
          for (var j = 0; j < state.matches[i].entries.length; j++) {
            if (state.matches[i].entries[j].playerId === pid) {
              state.matches[i].entries[j].paidAmount = amt;
              state.matches[i].entries[j].paidToHolderId = state.holders[0].id;
              state.matches[i].entries[j].status = amt >= fee ? 'paid' : amt > 0 ? 'partial' : 'unpaid';
            }
          }
        }
      }
      save();
    };

    render();
  }

  if (!window.Promise || !window.Symbol || !window.Map) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', bootLegacyIfNeeded);
    } else {
      bootLegacyIfNeeded();
    }
  } else {
    window.setTimeout(bootLegacyIfNeeded, 2200);
  }
})();
