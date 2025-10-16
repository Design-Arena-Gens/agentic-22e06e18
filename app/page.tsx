import dynamic from 'next/dynamic';

const PortfolioTable = dynamic(() => import('./components/PortfolioTable'), { ssr: false });

export default function Page() {
  return (
    <div>
      <PortfolioTable />
    </div>
  );
}
