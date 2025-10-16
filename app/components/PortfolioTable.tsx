"use client";

import { useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import type { Position, PositionWithQuote } from '../lib/types';
import { loadPositions, savePositions } from '../lib/storage';

const fetcher = async (symbols: string[]): Promise<Record<string, any>> => {
  if (!symbols.length) return {} as any;
  const res = await fetch('/api/quotes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ symbols }),
  });
  if (!res.ok) throw new Error('Failed to load quotes');
  const data = await res.json();
  return data.quotes as Record<string, any>;
};

function formatCurrency(value: number | null | undefined, currency = 'USD') {
  if (value == null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(value);
}

function formatPercent(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return '—';
  return `${(value * 100).toFixed(2)}%`;
}

export default function PortfolioTable() {
  const [positions, setPositions] = useState<Position[]>([]);

  const symbols = useMemo(() => Array.from(new Set(positions.map((p) => p.symbol.toUpperCase()))), [positions]);
  const { data: quotes, isLoading } = useSWR(symbols, fetcher, { refreshInterval: 30000, revalidateOnFocus: false });

  useEffect(() => {
    setPositions(loadPositions());
  }, []);

  useEffect(() => {
    savePositions(positions);
  }, [positions]);

  const [form, setForm] = useState({ symbol: '', shares: '', costBasis: '' });

  const withQuotes: PositionWithQuote[] = useMemo(() => {
    return positions.map((p) => ({ ...p, quote: quotes?.[p.symbol.toUpperCase()] }));
  }, [positions, quotes]);

  const totals = useMemo(() => {
    let invested = 0;
    let market = 0;
    for (const p of withQuotes) {
      invested += p.shares * p.costBasis;
      if (p.quote?.price != null) {
        market += p.shares * p.quote.price;
      }
    }
    const pl = market - invested;
    const plPct = invested > 0 ? pl / invested : 0;
    return { invested, market, pl, plPct };
  }, [withQuotes]);

  function addPosition() {
    const symbol = form.symbol.trim().toUpperCase();
    const shares = Number(form.shares);
    const costBasis = Number(form.costBasis);
    if (!symbol || !Number.isFinite(shares) || !Number.isFinite(costBasis) || shares <= 0 || costBasis <= 0) return;
    setPositions((prev) => [
      ...prev,
      { id: crypto.randomUUID(), symbol, shares, costBasis },
    ]);
    setForm({ symbol: '', shares: '', costBasis: '' });
  }

  function removePosition(id: string) {
    setPositions((prev) => prev.filter((p) => p.id !== id));
  }

  function updatePosition(id: string, patch: Partial<Pick<Position, 'shares' | 'costBasis'>>) {
    setPositions((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  return (
    <div className="panel">
      <div className="controls">
        <div>
          <label className="label">Symbol</label>
          <input className="input" placeholder="AAPL" value={form.symbol}
                 onChange={(e) => setForm((f) => ({ ...f, symbol: e.target.value }))} />
        </div>
        <div>
          <label className="label">Shares</label>
          <input className="input" type="number" min={0} step={1} placeholder="10" value={form.shares}
                 onChange={(e) => setForm((f) => ({ ...f, shares: e.target.value }))} />
        </div>
        <div>
          <label className="label">Cost basis (per share)</label>
          <input className="input" type="number" min={0} step={0.01} placeholder="150" value={form.costBasis}
                 onChange={(e) => setForm((f) => ({ ...f, costBasis: e.target.value }))} />
        </div>
        <button className="button" onClick={addPosition}>Add</button>
      </div>

      <div className="kpis">
        <div className="kpi">
          <div className="label">Invested</div>
          <div className="value">{formatCurrency(totals.invested)}</div>
        </div>
        <div className="kpi">
          <div className="label">Market value</div>
          <div className="value">{formatCurrency(totals.market)}</div>
        </div>
        <div className="kpi">
          <div className="label">P/L</div>
          <div className={`value ${totals.pl >= 0 ? 'positive' : 'negative'}`}>{formatCurrency(totals.pl)}</div>
        </div>
        <div className="kpi">
          <div className="label">P/L %</div>
          <div className={`value ${totals.pl >= 0 ? 'positive' : 'negative'}`}>{formatPercent(totals.plPct)}</div>
        </div>
      </div>

      <div style={{ marginTop: 14, overflowX: 'auto' }}>
        <table className="table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>Name</th>
              <th>Shares</th>
              <th>Cost/Share</th>
              <th>Market Price</th>
              <th>Market Value</th>
              <th>Day Change</th>
              <th>Total P/L</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {withQuotes.map((p) => {
              const price = p.quote?.price ?? null;
              const currency = p.quote?.currency ?? 'USD';
              const marketValue = price != null ? p.shares * price : null;
              const totalPl = price != null ? p.shares * (price - p.costBasis) : null;
              return (
                <tr key={p.id}>
                  <td className="symbol">{p.symbol}</td>
                  <td>{p.quote?.name ?? '—'}</td>
                  <td>
                    <input className="input" type="number" min={0} step={1} value={p.shares}
                           onChange={(e) => updatePosition(p.id, { shares: Number(e.target.value) })}
                           style={{ maxWidth: 110 }} />
                  </td>
                  <td>
                    <input className="input" type="number" min={0} step={0.01} value={p.costBasis}
                           onChange={(e) => updatePosition(p.id, { costBasis: Number(e.target.value) })}
                           style={{ maxWidth: 120 }} />
                  </td>
                  <td>{formatCurrency(price, currency)}</td>
                  <td>{formatCurrency(marketValue, currency)}</td>
                  <td>
                    {p.quote?.change != null && p.quote?.changePercent != null ? (
                      <span className={p.quote.change >= 0 ? 'positive badge' : 'negative badge'}>
                        {formatCurrency(p.quote.change, currency)} ({formatPercent(p.quote.changePercent)})
                      </span>
                    ) : '—'}
                  </td>
                  <td className={totalPl != null && totalPl >= 0 ? 'positive' : 'negative'}>
                    {formatCurrency(totalPl, currency)}
                  </td>
                  <td>
                    <div className="row-actions">
                      <button className="button secondary" onClick={() => removePosition(p.id)}>Remove</button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {withQuotes.length === 0 && (
              <tr>
                <td colSpan={9} style={{ textAlign: 'center', color: 'var(--muted)' }}>
                  No positions yet. Add a symbol to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 10, color: 'var(--muted)', fontSize: 12 }}>
        Quotes update every ~30 seconds. Data provided by Yahoo Finance (fallback: Stooq). Not for trading.
      </div>
    </div>
  );
}
