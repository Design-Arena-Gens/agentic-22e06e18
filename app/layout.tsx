import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Stock Portfolio Tracker',
  description: 'Track your stock positions with live quotes',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <div className="container">
          <header className="app-header">
            <h1>Stock Portfolio Tracker</h1>
          </header>
          <main>{children}</main>
          <footer className="app-footer">
            <span>Built with Next.js</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
