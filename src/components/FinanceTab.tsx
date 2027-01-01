import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Pencil,
  Plus,
  PlusCircle,
  Receipt,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ExpenseCategory,
  ExpenseRecord,
  HolderType,
  TeamState,
} from '../types/ledger';
import {
  computeHolderSummaries,
  EXPENSE_CATEGORY_META,
  formatCurrency,
  formatShortDate,
} from '../utils/calculations';
import { EmptyIllustration } from './ModernIllustrations';
import { WaveDecor } from './WaveDecor';

interface FinanceTabProps {
  state: TeamState;
  canEdit: boolean;
  onOpenNewExpense: () => void;
  onOpenTransfer: () => void;
  onOpenAddMoney: (holderId: string) => void;
  onAddHolder: (payload: {
    name: string;
    ownerName: string;
    holderType: HolderType;
    note: string;
  }) => void;
  onDeleteHolder: (holderId: string) => void;
  onDeleteDeposit: (depositId: string) => void;
  onDeleteTransfer: (transferId: string) => void;
  onEditExpense: (
    expenseId: string,
    payload: {
      title: string;
      category: ExpenseCategory;
      amount: number;
      paidTo: string;
      paidFromHolderId: string;
      date: string;
    }
  ) => void;
  onDeleteExpense: (expenseId: string) => void;
}

export const FinanceTab: React.FC<FinanceTabProps> = ({
  state,
  canEdit,
  onOpenNewExpense,
  onOpenTransfer,
  onOpenAddMoney,
  onAddHolder,
  onDeleteHolder,
  onDeleteDeposit,
  onDeleteTransfer,
  onEditExpense,
  onDeleteExpense,
}) => {
  const [catFilter, setCatFilter] = useState<'all' | ExpenseCategory>('all');
  const [expenseQuery, setExpenseQuery] = useState('');
  const [expenseSort, setExpenseSort] = useState<'newest' | 'highest'>('newest');
  const [showAddHolder, setShowAddHolder] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);

  const holderSummaries = computeHolderSummaries(state);
  const holderMap = new Map(state.holders.map((h) => [h.id, h]));

  const sortedExpenses = [...state.expenses]
    .filter((e) => (catFilter === 'all' ? true : e.category === catFilter))
    .filter((e) => {
      const q = expenseQuery.trim().toLowerCase();
      if (!q) return true;
      return (
        e.title.toLowerCase().includes(q) ||
        e.paidTo.toLowerCase().includes(q)
      );
    })
    .sort((a, b) =>
      expenseSort === 'highest'
        ? b.amount - a.amount
        : b.date.localeCompare(a.date)
    );

  const sortedTransfers = [...state.transfers].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const totalBalance = holderSummaries.reduce((acc, h) => acc + h.balance, 0);

  return (
    <div className="stack-lg view-enter">
      {/* Hero Wallets Wave Banner */}
      <section className="hero-vault-card stack-sm anim-card stagger-1">
        <WaveDecor variant="hero" />
        <div className="row-between" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <span className="badge badge-green">Cash &amp; Online</span>
            <p className="hero-label" style={{ marginTop: 6 }}>Total Team Balance</p>
            <p
              className="tabular-nums font-display"
              style={{
                fontSize: 'clamp(28px, 7vw, 38px)',
                fontWeight: 800,
                lineHeight: 1.1,
                color: totalBalance >= 0 ? '#ffffff' : 'var(--accent-coral)',
              }}
            >
              {formatCurrency(totalBalance, state.currency)}
            </p>
          </div>
          {canEdit && (
            <div className="row-wrap" style={{ gap: 6 }}>
              <button
                type="button"
                className="wave-cta-pill"
                style={{ minHeight: 36, minWidth: 96, padding: '0 13px', fontSize: 12.5 }}
                onClick={() => setShowAddHolder(true)}
              >
                <Plus size={14} /> Wallet
              </button>
              {totalBalance > 0 && state.holders.length >= 2 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.14)',
                    borderColor: 'rgba(255,255,255,0.22)',
                    color: '#ffffff',
                    minHeight: 36,
                  }}
                  onClick={onOpenTransfer}
                >
                  <ArrowRightLeft size={14} /> Move
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Wallets / Cash Holders Section */}
      <section className="stack-sm anim-card stagger-2">

        {holderSummaries.length === 0 ? (
          <div className="list-surface empty-state">
            <EmptyIllustration kind="wallet" />
            <p style={{ fontSize: 14, fontWeight: 800, marginTop: 6 }}>No Wallets Yet</p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Cash ya online wallet banayein taake team balance track ho sake.
            </p>
            {canEdit && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                style={{ marginTop: 10 }}
                onClick={() => setShowAddHolder(true)}
              >
                <Plus size={15} /> Add Wallet
              </button>
            )}
          </div>
        ) : (
          <div className="grid-cards-3">
            {holderSummaries.map((hs) => {
              const isUnused =
                hs.collected === 0 &&
                hs.deposited === 0 &&
                hs.spent === 0 &&
                hs.transfersIn === 0 &&
                hs.transfersOut === 0;
              return (
                <div key={hs.holder.id} className="card-compact stack-sm">
                  <div className="row-between">
                    <span
                      className="badge"
                      style={{
                        backgroundColor: 'var(--bg-surface-2)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: hs.holder.color,
                        }}
                      />
                      <Wallet size={12} /> {hs.holder.holderType.toUpperCase()}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 700 }}>
                        {hs.holder.ownerName}
                      </span>
                      {canEdit && isUnused && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{
                            minHeight: 28,
                            padding: '0 6px',
                            color: 'var(--accent-coral)',
                          }}
                          aria-label={`Remove ${hs.holder.name}`}
                          onClick={() => onDeleteHolder(hs.holder.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <p style={{ fontSize: 14.5, fontWeight: 800 }}>{hs.holder.name}</p>
                    <p
                      className="tabular-nums"
                      style={{
                        fontSize: 22,
                        fontWeight: 800,
                        marginTop: 2,
                        color: hs.balance >= 0 ? 'var(--accent-green)' : 'var(--accent-coral)',
                      }}
                    >
                      {formatCurrency(hs.balance, state.currency)}
                    </p>
                    <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                      In:{' '}
                      {formatCurrency(
                        hs.collected + hs.deposited + hs.transfersIn,
                        state.currency
                      )}{' '}
                      · Out: {formatCurrency(hs.spent + hs.transfersOut, state.currency)}
                    </p>
                  </div>

                  {canEdit && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ width: '100%' }}
                      onClick={() => onOpenAddMoney(hs.holder.id)}
                    >
                      <PlusCircle size={14} /> Add Money
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {(state.deposits ?? []).length > 0 && (
          <div className="stack-xs">
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', paddingLeft: 2 }}>
              Added Money
            </p>
            <div className="list-surface">
              {[...(state.deposits ?? [])]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 6)
                .map((dep) => (
                  <div key={dep.id} className="list-row">
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontSize: 13.5, fontWeight: 700 }}>
                        {holderMap.get(dep.holderId)?.name || 'Wallet'}
                      </p>
                      <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {dep.note ? `${dep.note} · ` : ''}
                        {formatShortDate(dep.date)}
                      </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className="badge badge-green tabular-nums">
                        +{formatCurrency(dep.amount, state.currency)}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ minHeight: 30, padding: '0 7px', color: 'var(--accent-coral)' }}
                          aria-label="Delete deposit"
                          onClick={() => onDeleteDeposit(dep.id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {sortedTransfers.length > 0 && (
          <div className="stack-xs">
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)', paddingLeft: 2 }}>
              Handovers
            </p>
            <div className="list-surface">
              {sortedTransfers.slice(0, 6).map((tr) => (
                <div key={tr.id} className="list-row">
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13.5, fontWeight: 700 }}>
                      {holderMap.get(tr.fromHolderId)?.name || 'Holder'} →{' '}
                      {holderMap.get(tr.toHolderId)?.name || 'Holder'}
                    </p>
                    <p style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      {formatShortDate(tr.date)}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className="badge badge-sky tabular-nums">
                      {formatCurrency(tr.amount, state.currency)}
                    </span>
                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ minHeight: 30, padding: '0 7px', color: 'var(--accent-coral)' }}
                        aria-label="Delete handover"
                        onClick={() => onDeleteTransfer(tr.id)}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Expenses — Search, Sort & Clean Hairline List */}
      <section className="stack-sm anim-card stagger-2">
        <div className="section-header">
          <h2 className="section-title">Kharcha</h2>
          {canEdit && (
            <button type="button" className="btn btn-coral btn-sm" onClick={onOpenNewExpense}>
              <Receipt size={15} /> Add Kharcha
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <Search
              size={15}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
                pointerEvents: 'none',
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 36 }}
              placeholder="Search kharcha..."
              value={expenseQuery}
              onChange={(e) => setExpenseQuery(e.target.value)}
            />
          </div>
          <select
            className="select"
            style={{ width: 'auto', minWidth: 108, fontSize: 13 }}
            aria-label="Sort expenses"
            value={expenseSort}
            onChange={(e) => setExpenseSort(e.target.value as 'newest' | 'highest')}
          >
            <option value="newest">Newest</option>
            <option value="highest">Highest</option>
          </select>
        </div>

        <div className="chip-bar">
          <button
            type="button"
            className={`chip ${catFilter === 'all' ? 'active' : ''}`}
            onClick={() => setCatFilter('all')}
          >
            All ({state.expenses.length})
          </button>
          {(Object.keys(EXPENSE_CATEGORY_META) as ExpenseCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              className={`chip ${catFilter === cat ? 'active' : ''}`}
              onClick={() => setCatFilter(cat)}
            >
              {EXPENSE_CATEGORY_META[cat].label}
            </button>
          ))}
        </div>

        {sortedExpenses.length === 0 ? (
          <div className="list-surface empty-state">
            <EmptyIllustration kind="activity" />
            <p style={{ fontSize: 13.5, fontWeight: 800, marginTop: 6 }}>
              {expenseQuery.trim() ? 'No matching kharcha' : 'No expenses yet'}
            </p>
            <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              Hardball, ground fee, ya water kharcha yahan add karein.
            </p>
          </div>
        ) : (
          <div className="list-surface">
            {sortedExpenses.map((exp) => {
              const meta = EXPENSE_CATEGORY_META[exp.category];
              const holder = holderMap.get(exp.paidFromHolderId);
              return (
                <div key={exp.id} className="list-row-col">
                  <div className="row-between">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <span
                        style={{
                          width: 9,
                          height: 9,
                          borderRadius: '50%',
                          backgroundColor: meta.color,
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <p style={{ fontSize: 14.5, fontWeight: 800 }}>{exp.title}</p>
                        <p style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          {meta.label} · To: {exp.paidTo} · {holder?.name || 'Cash'} ·{' '}
                          {formatShortDate(exp.date)}
                        </p>
                      </div>
                    </div>
                    <span className="badge badge-coral tabular-nums">
                      -{formatCurrency(exp.amount, state.currency)}
                    </span>
                  </div>

                  {canEdit && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Edit ${exp.title}`}
                        onClick={() => setEditingExpense(exp)}
                      >
                        <Pencil size={13} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--accent-coral)' }}
                        aria-label={`Delete ${exp.title}`}
                        onClick={() => onDeleteExpense(exp.id)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {editingExpense && (
        <EditExpenseModal
          state={state}
          expense={editingExpense}
          onClose={() => setEditingExpense(null)}
          onSave={(payload) => {
            onEditExpense(editingExpense.id, payload);
            setEditingExpense(null);
          }}
        />
      )}

      {showAddHolder && (
        <AddHolderModal
          onClose={() => setShowAddHolder(false)}
          onAdd={(payload) => {
            onAddHolder(payload);
            setShowAddHolder(false);
          }}
        />
      )}
    </div>
  );
};

const EditExpenseModal: React.FC<{
  state: TeamState;
  expense: ExpenseRecord;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    paidTo: string;
    paidFromHolderId: string;
    date: string;
  }) => void;
}> = ({ state, expense, onClose, onSave }) => {
  const holderSummaries = computeHolderSummaries(state);
  const [title, setTitle] = useState(expense.title);
  const [category, setCategory] = useState<ExpenseCategory>(expense.category);
  const [amount, setAmount] = useState(String(expense.amount));
  const [paidTo, setPaidTo] = useState(expense.paidTo);
  const [holderId, setHolderId] = useState(expense.paidFromHolderId);
  const [date, setDate] = useState(expense.date);

  const rawBalance =
    holderSummaries.find((h) => h.holder.id === holderId)?.balance ?? 0;
  // Add back original amount if editing same wallet
  const maxAvailable =
    rawBalance + (holderId === expense.paidFromHolderId ? expense.amount : 0);
  const amountNum = Math.max(0, Math.round(Number(amount) || 0));
  const insufficient = amountNum <= 0 || amountNum > maxAvailable;

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Edit Kharcha</h2>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || insufficient) return;
            onSave({
              title: title.trim(),
              category,
              amount: amountNum,
              paidTo: paidTo.trim() || 'Shop / Ground',
              paidFromHolderId: holderId,
              date,
            });
          }}
        >
          <div className="field-group">
            <label className="field-label">Purpose</label>
            <input
              className="input"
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
                value={paidTo}
                onChange={(e) => setPaidTo(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">
                Wallet (Max: {formatCurrency(maxAvailable, state.currency)})
              </label>
              <select
                className="select"
                value={holderId}
                onChange={(e) => setHolderId(e.target.value)}
              >
                {holderSummaries.map((hs) => (
                  <option key={hs.holder.id} value={hs.holder.id}>
                    {hs.holder.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {amountNum > maxAvailable && (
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
                Max available: {formatCurrency(maxAvailable, state.currency)}
              </p>
            </div>
          )}

          <div className="field-group">
            <label className="field-label">Date</label>
            <input
              className="input"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', opacity: insufficient ? 0.55 : 1 }}
            disabled={insufficient}
          >
            <Check size={17} /> Save Changes
          </button>
        </form>
      </div>
    </div>
  );
};

const AddHolderModal: React.FC<{
  onClose: () => void;
  onAdd: (payload: {
    name: string;
    ownerName: string;
    holderType: HolderType;
    note: string;
  }) => void;
}> = ({ onClose, onAdd }) => {
  const [name, setName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [holderType, setHolderType] = useState<HolderType>('cash');

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet-panel stack-md" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Add Wallet / Banda</h2>
          <button type="button" className="btn btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form
          className="stack-md"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            onAdd({
              name: name.trim(),
              ownerName: ownerName.trim() || 'Teammate',
              holderType,
              note: '',
            });
          }}
        >
          <div className="field-group">
            <label className="field-label">Wallet Name</label>
            <input
              className="input"
              placeholder="e.g. Bilal Cash"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid-cards-2">
            <div className="field-group">
              <label className="field-label">Holder Person</label>
              <input
                className="input"
                placeholder="e.g. Bilal"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                required
              />
            </div>
            <div className="field-group">
              <label className="field-label">Type</label>
              <select
                className="select"
                value={holderType}
                onChange={(e) => setHolderType(e.target.value as HolderType)}
              >
                <option value="cash">Cash</option>
                <option value="easypaisa">Easypaisa</option>
                <option value="jazzcash">JazzCash</option>
                <option value="bank">Bank</option>
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
            <Plus size={18} /> Add Wallet
          </button>
        </form>
      </div>
    </div>
  );
};
