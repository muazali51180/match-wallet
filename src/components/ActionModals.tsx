import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  Lock,
  PlusCircle,
  Receipt,
  X,
} from 'lucide-react';
import type { ExpenseCategory, TeamState } from '../types/ledger';
import {
  computeHolderSummaries,
  computePlayerSummaries,
  EXPENSE_CATEGORY_META,
  formatCurrency,
} from '../utils/calculations';

export const NewExpenseModal: React.FC<{
  state: TeamState;
  onClose: () => void;
  onAddExpense: (payload: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    paidTo: string;
    paidFromHolderId: string;
    matchId?: string;
    date: string;
    note: string;
  }) => void;
}> = ({ state, onClose, onAddExpense }) => {
  const holderSummaries = computeHolderSummaries(state);
  const firstFunded =
    holderSummaries.find((h) => h.balance > 0)?.holder.id ||
    state.holders[0]?.id ||
    '';

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('hardball');
  const [amount, setAmount] = useState('');
  const [paidTo, setPaidTo] = useState('');
  const [holderId, setHolderId] = useState(firstFunded);
  const [matchId, setMatchId] = useState(state.matches[0]?.id || '');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const selectedHolderBalance =
    holderSummaries.find((h) => h.holder.id === holderId)?.balance ?? 0;
  const amountNum = Math.max(0, Math.round(Number(amount) || 0));
  const insufficient =
    selectedHolderBalance <= 0 || (amountNum > 0 && amountNum > selectedHolderBalance);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Add Kharcha</h2>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || amountNum <= 0 || !holderId || insufficient) return;
            onAddExpense({
              title: title.trim(),
              category,
              amount: amountNum,
              paidTo: paidTo.trim() || 'Shop / Ground',
              paidFromHolderId: holderId,
              matchId: matchId || undefined,
              date,
              note: '',
            });
          }}
        >
          <div className="field-group">
            <label className="field-label">Purpose</label>
            <input
              className="input"
              placeholder="e.g. Hardball, Ground, Water"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Category</label>
              <select
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              >
                {(Object.keys(EXPENSE_CATEGORY_META) as ExpenseCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label className="field-label">Amount ({state.currency})</label>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="500"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Paid To</label>
              <input
                className="input"
                placeholder="Shop / Person"
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">
                From Wallet (Avail: {formatCurrency(selectedHolderBalance, state.currency)})
              </label>
              <select
                className="select"
                value={holderId}
                onChange={(e) => setHolderId(e.target.value)}
              >
                {holderSummaries.map((hs) => (
                  <option key={hs.holder.id} value={hs.holder.id}>
                    {hs.holder.name} ({formatCurrency(hs.balance, state.currency)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {insufficient && (
            <div
              className="card-nested"
              style={{
                borderColor: 'var(--accent-coral-border)',
                backgroundColor: 'var(--accent-coral-bg)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} style={{ color: 'var(--accent-coral)', flexShrink: 0 }} />
              <p style={{ fontSize: 12.5, color: 'var(--accent-coral)', fontWeight: 700 }}>
                {selectedHolderBalance <= 0
                  ? 'Is wallet mein Rs. 0 hain. Pehle paise collect ya shift karein.'
                  : `Is wallet mein sirf ${formatCurrency(
                      selectedHolderBalance,
                      state.currency
                    )} maujood hain.`}
              </p>
            </div>
          )}

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Date</label>
              <input
                className="input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Match</label>
              <select
                className="select"
                value={matchId}
                onChange={(e) => setMatchId(e.target.value)}
              >
                <option value="">General</option>
                {state.matches.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-coral"
            style={{ width: '100%', opacity: insufficient ? 0.55 : 1 }}
            disabled={insufficient}
          >
            <Receipt size={17} /> Save Kharcha
          </button>
        </form>
      </div>
    </div>
  );
};

export const TransferModal: React.FC<{
  state: TeamState;
  onClose: () => void;
  onTransfer: (payload: {
    fromHolderId: string;
    toHolderId: string;
    amount: number;
    note: string;
    date: string;
  }) => void;
}> = ({ state, onClose, onTransfer }) => {
  const holderSummaries = computeHolderSummaries(state);
  const firstFunded =
    holderSummaries.find((h) => h.balance > 0)?.holder.id ||
    state.holders[0]?.id ||
    '';
  const defaultTo =
    state.holders.find((h) => h.id !== firstFunded)?.id ||
    state.holders[0]?.id ||
    '';

  const [fromId, setFromId] = useState(firstFunded);
  const [toId, setToId] = useState(defaultTo);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const fromBalance =
    holderSummaries.find((h) => h.holder.id === fromId)?.balance ?? 0;
  const amountNum = Math.max(0, Math.round(Number(amount) || 0));
  const insufficient =
    fromBalance <= 0 || (amountNum > 0 && amountNum > fromBalance);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>Move Paisa</h2>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Ek wallet/bande se doosre mein cash shift karein
            </p>
          </div>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (!fromId || !toId || fromId === toId || amountNum <= 0 || insufficient) {
              return;
            }
            onTransfer({
              fromHolderId: fromId,
              toHolderId: toId,
              amount: amountNum,
              note: 'Handover',
              date,
            });
          }}
        >
          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">
                From (Avail: {formatCurrency(fromBalance, state.currency)})
              </label>
              <select
                className="select"
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
              >
                {holderSummaries.map((hs) => (
                  <option key={hs.holder.id} value={hs.holder.id}>
                    {hs.holder.name} ({formatCurrency(hs.balance, state.currency)})
                  </option>
                ))}
              </select>
            </div>
            <div className="field-group">
              <label className="field-label">To</label>
              <select
                className="select"
                value={toId}
                onChange={(e) => setToId(e.target.value)}
              >
                {holderSummaries.map((hs) => (
                  <option key={hs.holder.id} value={hs.holder.id}>
                    {hs.holder.name} ({formatCurrency(hs.balance, state.currency)})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {fromId === toId && (
            <p style={{ fontSize: 12, color: 'var(--accent-amber)', fontWeight: 700 }}>
              From aur To alag wallets select karein
            </p>
          )}

          {insufficient && fromId !== toId && (
            <div
              className="card-nested"
              style={{
                borderColor: 'var(--accent-coral-border)',
                backgroundColor: 'var(--accent-coral-bg)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertCircle size={16} style={{ color: 'var(--accent-coral)', flexShrink: 0 }} />
              <p style={{ fontSize: 12.5, color: 'var(--accent-coral)', fontWeight: 700 }}>
                {fromBalance <= 0
                  ? 'Is wallet mein Rs. 0 hain — shift karne ke liye balance hona zaroori hai.'
                  : `Sirf ${formatCurrency(fromBalance, state.currency)} available hain.`}
              </p>
            </div>
          )}

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Amount ({state.currency})</label>
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={1}
                placeholder="500"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">Date</label>
              <input
                className="input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-sky"
            style={{ width: '100%', opacity: fromId === toId || insufficient ? 0.55 : 1 }}
            disabled={fromId === toId || insufficient}
          >
            <ArrowRightLeft size={17} /> Move Paisa
          </button>
        </form>
      </div>
    </div>
  );
};

export const AddMoneyModal: React.FC<{
  state: TeamState;
  initialHolderId: string;
  onClose: () => void;
  onAddMoney: (payload: {
    holderId: string;
    amount: number;
    note: string;
    date: string;
  }) => void;
}> = ({ state, initialHolderId, onClose, onAddMoney }) => {
  const [holderId, setHolderId] = useState(initialHolderId || state.holders[0]?.id || '');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const amountNum = Math.max(0, Math.round(Number(amount) || 0));
  const quickAmounts = [500, 1000, 2000, 5000];

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Add Money</h2>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (!holderId || amountNum <= 0) return;
            onAddMoney({ holderId, amount: amountNum, note: note.trim(), date });
          }}
        >
          {state.holders.length > 1 && (
            <div className="field-group">
              <label className="field-label">Wallet</label>
              <div className="chip-bar">
                {state.holders.map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className={`chip ${holderId === h.id ? 'active' : ''}`}
                    onClick={() => setHolderId(h.id)}
                  >
                    {h.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="chip-bar">
            {quickAmounts.map((q) => (
              <button
                key={q}
                type="button"
                className={`chip ${amountNum === q ? 'active' : ''}`}
                onClick={() => setAmount(String(q))}
              >
                {formatCurrency(q, state.currency)}
              </button>
            ))}
          </div>

          <div className="field-group">
            <label className="field-label">Amount ({state.currency})</label>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              placeholder="e.g. 2000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
              required
            />
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Note (optional)</label>
              <input
                className="input"
                placeholder="e.g. Advance fund"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label className="field-label">Date</label>
              <input
                className="input"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', opacity: amountNum <= 0 ? 0.55 : 1 }}
            disabled={amountNum <= 0}
          >
            <PlusCircle size={17} /> Add {formatCurrency(amountNum, state.currency)}
          </button>
        </form>
      </div>
    </div>
  );
};

export const PinUnlockModal: React.FC<{
  onVerifyPin: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  onClose: () => void;
  onUnlocked: () => void;
}> = ({ onVerifyPin, onClose, onUnlocked }) => {
  const [pin, setPin] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>
            <Lock size={17} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
            Enter Admin PIN
          </h2>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={async (e) => {
            e.preventDefault();
            if (pin.length < 4 || busy) return;
            setBusy(true);
            setErrorMsg(null);
            try {
              const res = await onVerifyPin(pin.trim());
              if (res.ok) {
                onUnlocked();
              } else {
                setErrorMsg(res.error || 'Incorrect PIN. Try again.');
                setPin('');
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="field-group">
            <label className="field-label">4-Digit PIN</label>
            <input
              className="input tabular-nums"
              type="password"
              inputMode="numeric"
              maxLength={4}
              pattern="[0-9]{4}"
              placeholder="••••"
              style={{ fontSize: 22, letterSpacing: '0.3em', textAlign: 'center' }}
              value={pin}
              onChange={(e) => {
                setErrorMsg(null);
                setPin(e.target.value.replace(/\D/g, '').slice(0, 4));
              }}
              autoFocus
              required
            />
          </div>

          {errorMsg && (
            <p style={{ fontSize: 12.5, color: 'var(--accent-coral)', fontWeight: 700 }}>
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', opacity: pin.length < 4 || busy ? 0.55 : 1 }}
            disabled={pin.length < 4 || busy}
          >
            {busy ? 'Verifying...' : 'Unlock'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const SettlePlayerModal: React.FC<{
  state: TeamState;
  playerId: string;
  onClose: () => void;
  onSettle: (playerId: string, amount: number, holderId: string) => void;
}> = ({ state, playerId, onClose, onSettle }) => {
  const summary = computePlayerSummaries(state).find(
    (s) => s.player.id === playerId
  );
  const [amount, setAmount] = useState(
    String(summary ? summary.pendingAmount : 0)
  );
  const [holderId, setHolderId] = useState(state.holders[0]?.id || '');

  if (!summary) return null;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 800 }}>{summary.player.name}</h2>
            <p style={{ fontSize: 12, color: 'var(--accent-amber)', fontWeight: 700 }}>
              Due: {formatCurrency(summary.pendingAmount, state.currency)}
            </p>
          </div>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            const num = Math.min(
              summary.pendingAmount,
              Math.max(1, Math.round(Number(amount) || 0))
            );
            if (num <= 0 || !holderId) return;
            onSettle(playerId, num, holderId);
          }}
        >
          <div className="field-group">
            <label className="field-label">Amount ({state.currency})</label>
            <input
              className="input"
              type="number"
              inputMode="numeric"
              min={1}
              max={summary.pendingAmount}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          {state.holders.length === 0 ? (
            <div
              className="card-nested"
              style={{
                borderColor: 'var(--accent-amber-border)',
                backgroundColor: 'var(--accent-amber-bg)',
              }}
            >
              <p style={{ fontSize: 12.5, color: 'var(--accent-amber)', fontWeight: 700 }}>
                Pehle Paisa tab mein ja kar apna Wallet banayein.
              </p>
            </div>
          ) : (
            <div className="field-group">
              <label className="field-label">Wallet</label>
              <select
                className="select"
                value={holderId}
                onChange={(e) => setHolderId(e.target.value)}
              >
                {state.holders.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', opacity: state.holders.length === 0 ? 0.55 : 1 }}
            disabled={state.holders.length === 0}
          >
            <CheckCircle2 size={17} /> Confirm Payment
          </button>
        </form>
      </div>
    </div>
  );
};
