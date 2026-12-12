import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  Check,
  Pencil,
  Plus,
  PlusCircle,
  Receipt,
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
  const [showAddHolder, setShowAddHolder] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);

  const holderSummaries = computeHolderSummaries(state);
  const holderMap = new Map(state.holders.map((h) => [h.id, h]));

  const sortedExpenses = [...state.expenses]
    .filter((e) => (catFilter === 'all' ? true : e.category === catFilter))
    .sort((a, b) => b.date.localeCompare(a.date));

  const sortedTransfers = [...state.transfers].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const totalBalance = holderSummaries.reduce((acc, h) => acc + h.balance, 0);

  return (
    <div className="stack-lg">
      {/* Wallets / Cash Holders */}
      <section className="card stack-md anim-card stagger-1">
        <div className="row-between" style={{ flexWrap: 'wrap' }}>
          <div>
            <h1 className="page-title">💰 Wallets</h1>
            <p style={{ fontSize: 12.5, color: 'var(--accent-green)', fontWeight: 700 }}>
              Total: {formatCurrency(totalBalance, state.currency)}
            </p>
          </div>
          {canEdit && (
            <div className="row-wrap">
              {totalBalance > 0 && state.holders.length >= 2 && (
                <button type="button" className="btn btn-sky btn-sm" onClick={onOpenTransfer}>
                  <ArrowRightLeft size={15} /> Move Paisa
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowAddHolder(true)}
              >
                <Plus size={15} /> Wallet
              </button>
            </div>
          )}
        </div>

        {holderSummaries.length === 0 ? (
          <div className="card-nested empty-state">
            <div className="empty-emoji">👛</div>
            <p style={{ fontSize: 14, fontWeight: 800 }}>No Wallets Yet</p>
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
                <div key={hs.holder.id} className="card-nested stack-sm">
                  <div className="row-between">
                    <span
                      className="badge"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-card)',
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: hs.holder.color,
                          boxShadow: '0 0 0 1px rgba(0,0,0,0.12)',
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
          <div className="stack-sm">
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
              Added Money
            </p>
            <div className="grid-cards-2">
              {[...(state.deposits ?? [])]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 6)
                .map((dep) => (
                  <div key={dep.id} className="card-nested row-between">
                    <div style={{ minWidth: 0 }}>
                      <p style={{ fontSize: 13, fontWeight: 700 }}>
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
          <div className="stack-sm">
            <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-secondary)' }}>
              Handovers
            </p>
            <div className="grid-cards-2">
              {sortedTransfers.slice(0, 6).map((tr) => (
                <div key={tr.id} className="card-nested row-between">
                  <div style={{ minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 700 }}>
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

      {/* Expenses */}
      <section className="card stack-md anim-card stagger-2">
        <div className="row-between">
          <h2 className="section-title">🧾 Kharcha</h2>
          {canEdit && (
            <button type="button" className="btn btn-coral btn-sm" onClick={onOpenNewExpense}>
              <Receipt size={15} /> Add Kharcha
            </button>
          )}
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
          <div className="card-nested empty-state">
            <div className="empty-emoji">🧾</div>
            <p style={{ fontSize: 13.5, fontWeight: 800 }}>No expenses yet</p>
          </div>
        ) : (
          <div className="grid-cards-2">
            {sortedExpenses.map((exp) => {
              const meta = EXPENSE_CATEGORY_META[exp.category];
              const holder = holderMap.get(exp.paidFromHolderId);
              return (
                <div key={exp.id} className="card-nested stack-sm">
                  <div className="row-between">
                    <span
                      className="badge"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-card)',
                      }}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          backgroundColor: meta.color,
                          boxShadow: '0 0 0 1px rgba(0,0,0,0.12)',
                        }}
                      />
                      {meta.label}
                    </span>
                    <span className="badge badge-coral tabular-nums">
                      -{formatCurrency(exp.amount, state.currency)}
                    </span>
                  </div>

                  <div>
                    <p style={{ fontSize: 15, fontWeight: 800 }}>{exp.title}</p>
                    <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      To: {exp.paidTo} · {holder?.name || 'Cash'} ·{' '}
                      {formatShortDate(exp.date)}
                    </p>
                  </div>

                  {canEdit && (
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        aria-label={`Edit ${exp.title}`}
                        onClick={() => setEditingExpense(exp)}
                      >
                        <Pencil size={13} />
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
      <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Edit Kharcha</h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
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
      <div className="sheet-panel stack-md" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 style={{ fontSize: 18, fontWeight: 800 }}>Add Wallet / Banda</h2>
          <button type="button" className="btn btn-icon" onClick={onClose}>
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
