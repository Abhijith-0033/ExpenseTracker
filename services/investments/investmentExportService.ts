import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import { format } from 'date-fns';
import { TRACKING_DISCLAIMER } from '../../constants/disclaimers';
import { PortfolioSummary } from './investmentEngine';

const inr = (n: number) =>
  `₹${Math.round(n).toLocaleString('en-IN')}`;

/**
 * Generates and shares a CSV snapshot of all active holdings.
 */
export async function exportPortfolioCSV(summary: PortfolioSummary): Promise<void> {
  const header = [
    'Name',
    'Type',
    'Asset Class',
    'Code/Symbol',
    'Units',
    'Avg Buy Price',
    'Invested Amount',
    'Current Price',
    'Current Value',
    'Unrealized Gain',
    'Unrealized %',
    'Tax Section',
  ].join(',');

  const lines = summary.holdings.map((h) =>
    [
      `"${(h.name || '').replace(/"/g, '""')}"`,
      h.type,
      h.asset_class,
      `"${h.symbol_or_code || ''}"`,
      h.total_units,
      h.avg_buy_price,
      h.invested_amount,
      h.current_price,
      h.current_value,
      h.unrealizedGain ?? 0,
      h.unrealizedGainPct ?? 0,
      h.tax_section || '',
    ].join(',')
  );

  const csv = [header, ...lines, '', `"Note: ${TRACKING_DISCLAIMER}"`].join('\n');
  const fileUri = `${(FileSystem as any).cacheDirectory || (FileSystem as any).documentDirectory}gastos-portfolio-${format(new Date(), 'yyyy-MM-dd')}.csv`;
  await FileSystem.writeAsStringAsync(fileUri, csv, { encoding: 'utf8' });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri, { mimeType: 'text/csv', dialogTitle: 'Export Portfolio CSV' });
  }
}

/**
 * Generates and shares a formatted HTML-to-PDF Portfolio Statement.
 */
export async function exportPortfolioPDF(summary: PortfolioSummary): Promise<void> {
  const rowsHtml = summary.holdings
    .map(
      (h) => `
      <tr>
        <td><strong>${h.name}</strong><br/><span style="color:#666;font-size:11px;">${h.type.toUpperCase()} · ${h.asset_class.toUpperCase()}</span></td>
        <td style="text-align:right;">${h.total_units > 0 ? h.total_units.toFixed(3) : '—'}</td>
        <td style="text-align:right;">${inr(h.invested_amount)}</td>
        <td style="text-align:right;">${inr(h.current_value)}</td>
        <td style="text-align:right;color:${(h.unrealizedGain ?? 0) >= 0 ? '#12B76A' : '#F04438'};font-weight:bold;">
          ${(h.unrealizedGain ?? 0) >= 0 ? '+' : ''}${inr(h.unrealizedGain ?? 0)} (${(h.unrealizedGainPct ?? 0).toFixed(1)}%)
        </td>
      </tr>`
    )
    .join('');

  const html = `
    <html>
      <body style="font-family: -apple-system, sans-serif; padding: 28px; color: #1A1A2E;">
        <h1 style="margin:0 0 4px 0;">Gastos Investment Portfolio</h1>
        <p style="color:#666;margin-top:0;">Generated on ${format(new Date(), 'dd MMM yyyy, hh:mm a')}</p>
        <div style="display:flex;gap:16px;margin:20px 0;padding:16px;background:#141522;color:#fff;border-radius:12px;">
          <div style="flex:1;"><div style="font-size:11px;opacity:0.7;">CURRENT VALUE</div><div style="font-size:22px;font-weight:bold;">${inr(summary.totalCurrentValue)}</div></div>
          <div style="flex:1;"><div style="font-size:11px;opacity:0.7;">INVESTED</div><div style="font-size:18px;font-weight:bold;">${inr(summary.totalInvested)}</div></div>
          <div style="flex:1;"><div style="font-size:11px;opacity:0.7;">UNREALIZED P&L</div><div style="font-size:18px;font-weight:bold;">${inr(summary.totalUnrealizedGain)} (${summary.totalUnrealizedPct.toFixed(1)}%)</div></div>
          <div style="flex:1;"><div style="font-size:11px;opacity:0.7;">XIRR</div><div style="font-size:18px;font-weight:bold;">${summary.portfolioXirr !== null ? `${summary.portfolioXirr}%` : 'N/A'}</div></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;">
          <thead>
            <tr style="border-bottom:2px solid #EAEAE7;text-align:left;">
              <th style="padding:10px 4px;">Holding</th>
              <th style="padding:10px 4px;text-align:right;">Units</th>
              <th style="padding:10px 4px;text-align:right;">Invested</th>
              <th style="padding:10px 4px;text-align:right;">Current Value</th>
              <th style="padding:10px 4px;text-align:right;">Return</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p style="margin-top:24px;font-size:11px;color:#737370;border-top:1px solid #EAEAE7;padding-top:12px;">
          ${TRACKING_DISCLAIMER}
        </p>
      </body>
    </html>
  `;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Export Portfolio PDF' });
  }
}
