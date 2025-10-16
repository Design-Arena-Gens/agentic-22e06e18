import { NextRequest, NextResponse } from 'next/server';

type YahooQuote = {
  symbol: string;
  longName?: string;
  regularMarketPrice?: number;
  regularMarketChange?: number;
  regularMarketChangePercent?: number;
  currency?: string;
};

type Quote = {
  symbol: string;
  price: number | null;
  change: number | null;
  changePercent: number | null;
  currency?: string | null;
  name?: string | null;
};

async function fetchYahoo(symbols: string[]): Promise<Record<string, Quote>> {
  const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(symbols.join(','))}`;
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) throw new Error('Yahoo fetch failed');
  const data = await res.json();
  const result: Record<string, Quote> = {};
  const items: YahooQuote[] = data?.quoteResponse?.result ?? [];
  for (const q of items) {
    result[q.symbol.toUpperCase()] = {
      symbol: q.symbol.toUpperCase(),
      price: q.regularMarketPrice ?? null,
      change: q.regularMarketChange ?? null,
      changePercent: typeof q.regularMarketChangePercent === 'number' ? q.regularMarketChangePercent / 100 : null,
      currency: q.currency ?? null,
      name: q.longName ?? null,
    };
  }
  return result;
}

// Stooq CSV fallback: https://stooq.com/q/l/?s=aapl,msft&i=d
async function fetchStooq(symbols: string[]): Promise<Record<string, Quote>> {
  const mapSym = (s: string) => s.toLowerCase();
  const url = `https://stooq.com/q/l/?s=${encodeURIComponent(symbols.map(mapSym).join(','))}&f=sd2t2ohlcv&h&e=csv`;
  const res = await fetch(url, { next: { revalidate: 60 } });
  if (!res.ok) throw new Error('Stooq fetch failed');
  const text = await res.text();
  const lines = text.split(/\r?\n/).filter(Boolean);
  const header = lines.shift();
  const result: Record<string, Quote> = {};
  for (const line of lines) {
    const cols = line.split(',');
    const symbol = (cols[0] || '').toUpperCase();
    const closeStr = cols[6];
    const price = closeStr ? Number(closeStr) : null;
    result[symbol] = {
      symbol,
      price,
      change: null,
      changePercent: null,
      currency: 'USD',
      name: null,
    };
  }
  return result;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const symbols: string[] = Array.isArray(body?.symbols)
      ? body.symbols.map((s: unknown) => String(s).trim().toUpperCase()).filter(Boolean)
      : [];

    if (!symbols.length) {
      return NextResponse.json({ quotes: {} }, { status: 200 });
    }

    let quotes: Record<string, Quote> = {};
    try {
      quotes = await fetchYahoo(symbols);
    } catch {
      quotes = await fetchStooq(symbols);
    }

    // Ensure all requested symbols are present
    for (const s of symbols) {
      if (!quotes[s]) {
        quotes[s] = { symbol: s, price: null, change: null, changePercent: null, currency: null, name: null };
      }
    }

    return NextResponse.json({ quotes }, { status: 200, headers: { 'Cache-Control': 's-maxage=60, stale-while-revalidate=300' } });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to fetch quotes' }, { status: 500 });
  }
}

export const runtime = 'edge';
