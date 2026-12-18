import type { CSSProperties, RefObject } from 'react'
import type { NetProfitPack } from '../lib/propertyExpenses'

const kes = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 })

function money(value: number): string {
  const rounded = Math.round(value)
  return `KES ${kes.format(Math.abs(rounded))}${rounded < 0 ? ' CR' : ''}`
}

function clean(value: string): string {
  return value.replace(/[\u2013\u2014]/g, '-')
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <tr>
      <td style={{ padding: '4px 0', borderBottom: '1px dotted #777' }}>{label}</td>
      <td
        style={{
          padding: '4px 0',
          borderBottom: '1px dotted #777',
          textAlign: 'right',
          fontFamily: 'monospace',
          whiteSpace: 'nowrap',
        }}
      >
        {value}
      </td>
    </tr>
  )
}

interface NetProfitStatementProps {
  pack: NetProfitPack
  statementRef: RefObject<HTMLDivElement | null>
}

export function NetProfitStatement({ pack, statementRef }: NetProfitStatementProps) {
  const cell: CSSProperties = {
    padding: '4px 6px',
    borderBottom: '1px solid #000',
    verticalAlign: 'top',
    wordBreak: 'break-word',
  }
  const head: CSSProperties = {
    ...cell,
    borderBottom: '2px solid #000',
    textAlign: 'left',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    fontSize: '10px',
  }
  const numeric: CSSProperties = {
    ...cell,
    textAlign: 'right',
    fontFamily: 'monospace',
    whiteSpace: 'nowrap',
  }

  return (
    <div
      ref={statementRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        left: '-10000px',
        top: 0,
        width: '794px',
        backgroundColor: '#FFFFFF',
        color: '#000000',
        padding: '36px',
        fontFamily: 'Inter, Arial, sans-serif',
        fontSize: '12px',
        lineHeight: 1.45,
      }}
    >
      <header style={{ borderBottom: '2px solid #000', paddingBottom: '10px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <tbody>
            <tr>
              <td style={{ verticalAlign: 'top' }}>
                <h1 style={{ margin: 0, fontSize: '20px', letterSpacing: '-0.01em' }}>
                  KodiFlow Net Profit Statement
                </h1>
                <p style={{ margin: '4px 0 0' }}>{clean(pack.ownerName)}</p>
                <p style={{ margin: '2px 0 0' }}>{clean(pack.portfolioName)}</p>
              </td>
              <td style={{ verticalAlign: 'top', textAlign: 'right' }}>
                <p style={{ margin: 0 }}>Property: {clean(pack.propertyLabel)}</p>
                <p style={{ margin: '2px 0 0' }}>Period: {pack.period}</p>
                <p style={{ margin: '2px 0 0' }}>Generated: {clean(pack.generatedAt)}</p>
              </td>
            </tr>
          </tbody>
        </table>
      </header>

      <h2 style={{ margin: '18px 0 6px', fontSize: '13px' }}>1. Period Summary</h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <tbody>
          <SummaryRow label="Gross Rent Collected" value={money(pack.grossRentCollected)} />
          <SummaryRow
            label="Utility / Other Collections"
            value={money(pack.utilityOtherCollected)}
          />
          <SummaryRow label="Total Collected" value={money(pack.totalCollected)} />
          <SummaryRow label="Total Logged Expenses" value={money(pack.totalLoggedExpenses)} />
          <SummaryRow
            label={`Utility Reconciliation Shortfall (${
              pack.includeUtilityShortfall ? 'included' : 'excluded'
            })`}
            value={money(pack.utilityShortfall)}
          />
          <SummaryRow label="True Net Profit" value={money(pack.trueNetProfit)} />
          <SummaryRow label="Net Margin %" value={`${pack.netMarginPercent.toFixed(1)}%`} />
          <SummaryRow
            label="Est. KRA MRI (Gross Rent Basis)"
            value={money(pack.estMri)}
          />
          <SummaryRow label="Net After Est. MRI" value={money(pack.netAfterMri)} />
        </tbody>
      </table>

      <h2 style={{ margin: '18px 0 6px', fontSize: '13px' }}>
        2. Unit Collections Schedule
      </h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={head}>Unit</th>
            <th style={head}>Tenant Name</th>
            <th style={{ ...head, textAlign: 'right' }}>Rent Billed</th>
            <th style={{ ...head, textAlign: 'right' }}>Paid</th>
            <th style={{ ...head, textAlign: 'right' }}>Balance</th>
            <th style={head}>Latest Reference</th>
          </tr>
        </thead>
        <tbody>
          {pack.unitRows.length === 0 ? (
            <tr>
              <td style={cell} colSpan={6}>
                No units in this property and period.
              </td>
            </tr>
          ) : (
            pack.unitRows.map((row, index) => (
              <tr key={`${row.unit}-${index}`}>
                <td style={cell}>{clean(row.unit)}</td>
                <td style={cell}>{clean(row.tenantName)}</td>
                <td style={numeric}>{money(row.rentBilled)}</td>
                <td style={numeric}>{money(row.paid)}</td>
                <td style={numeric}>{money(row.balance)}</td>
                <td style={cell}>{clean(row.latestReference) || 'None'}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <h2 style={{ margin: '18px 0 6px', fontSize: '13px' }}>
        3. Itemized Expenses Schedule
      </h2>
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            <th style={head}>Date</th>
            <th style={head}>Category</th>
            <th style={head}>Unit</th>
            <th style={head}>Vendor</th>
            <th style={head}>Description</th>
            <th style={head}>Payment</th>
            <th style={head}>Reference</th>
            <th style={{ ...head, textAlign: 'right' }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {pack.expenseRows.length === 0 ? (
            <tr>
              <td style={cell} colSpan={8}>
                No property expenses logged for this period.
              </td>
            </tr>
          ) : (
            pack.expenseRows.map((row, index) => (
              <tr key={`${row.date}-${index}`}>
                <td style={cell}>{clean(row.date)}</td>
                <td style={cell}>{clean(row.category)}</td>
                <td style={cell}>{clean(row.unit) || 'Whole property'}</td>
                <td style={cell}>{clean(row.vendor)}</td>
                <td style={cell}>{clean(row.description)}</td>
                <td style={cell}>{clean(row.paymentMethod)}</td>
                <td style={cell}>{clean(row.referenceCode)}</td>
                <td style={numeric}>{money(row.amount)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>

      <div style={{ marginTop: '16px', fontSize: '11px' }}>
        <p style={{ margin: '0 0 4px', fontWeight: 700 }}>Notes</p>
        <p style={{ margin: '0 0 3px' }}>
          - Est. KRA MRI is shown on a gross rent basis, not on net profit. Confirm the
          current KRA rate and filing regime before submitting a return.
        </p>
        <p style={{ margin: '0 0 3px' }}>
          - The Utility Reconciliation shortfall is included only when the landlord
          enables it, so a Master Utilities expense is not subtracted twice.
        </p>
        <p style={{ margin: 0 }}>
          - Figures are a planning aid prepared from KodiFlow records and do not
          replace a certified accountant or KRA assessment.
        </p>
      </div>

      <div style={{ marginTop: '28px' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
          <tbody>
            <tr>
              <td style={{ padding: '10px 0' }}>
                Prepared By: ______________________________
              </td>
              <td style={{ padding: '10px 0' }}>
                Date: ____________________
              </td>
            </tr>
            <tr>
              <td style={{ padding: '10px 0' }}>
                Reviewed By: ______________________________
              </td>
              <td style={{ padding: '10px 0' }}>
                Date: ____________________
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  )
}
