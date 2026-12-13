import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AgeingBuckets,
  BillAllocationDialog,
  BillSummaryTable,
  Button,
  CustomTaxBuilder,
  EDocumentStatus,
  FXRateTable,
  LedgerTable,
  PartySummaryCard,
  PeriodLockControl,
  ReconciliationMatcher,
  ReturnBoxesView,
  StatementView,
  TaxBreakdown,
  TrialBalanceView,
  VoucherEntryGrid,
  YearEndCloseWizard,
  type CustomTaxRule,
  type VoucherLine,
} from '../index';

const meta: Meta = { title: 'Modules/Accounting' };
export default meta;
type Story = StoryObj;

const VoucherEntryGridDemo: React.FC = () => {
  const [lines, setLines] = React.useState<VoucherLine[]>([
    { id: '1', accountId: 'cash', side: 'dr', amountMinor: '100000', narration: 'Cash receipt' },
    { id: '2', accountId: 'sales', side: 'cr', amountMinor: '100000', narration: 'Invoice #101' },
  ]);
  return (
    <VoucherEntryGrid
      accounts={[{ value: 'cash', label: 'Cash' }, { value: 'sales', label: 'Sales' }]}
      lines={lines}
      onChange={setLines}
    />
  );
};

const PeriodLockControlDemo: React.FC = () => {
  const [locked, setLocked] = React.useState(false);
  return <PeriodLockControl periodName="Nov 2026" locked={locked} onToggleLock={setLocked} />;
};

const BillAllocationDialogDemo: React.FC = () => {
  const [allocOpen, setAllocOpen] = React.useState(false);
  return (
    <>
      <Button onClick={() => setAllocOpen(true)}>Open Bill Allocation</Button>
      <BillAllocationDialog
        isOpen={allocOpen}
        receiptAmountMinor="100000"
        bills={[{ id: 'b1', billNumber: 'INV-101', dueDate: '2026-12-15', outstandingMinor: '100000', allocatedMinor: '100000' }]}
        onClose={() => setAllocOpen(false)}
        onConfirm={() => setAllocOpen(false)}
      />
    </>
  );
};

const CustomTaxBuilderDemo: React.FC = () => {
  const [rules, setRules] = React.useState<CustomTaxRule[]>([
    { id: 't1', name: 'CGST', ratePercent: '9', applyOn: 'subtotal' },
  ]);
  return <CustomTaxBuilder rules={rules} onChange={setRules} />;
};

export const VoucherEntryGridStory: Story = { name: 'VoucherEntryGrid', render: () => <VoucherEntryGridDemo /> };
export const LedgerTableStory: Story = {
  name: 'LedgerTable',
  render: () => (
    <LedgerTable
      accountName="HDFC Bank"
      openingMinor="500000"
      openingSide="dr"
      closingMinor="600000"
      closingSide="dr"
      rows={[
        { id: 'r1', date: '2026-12-01', voucherNo: 'RCP-01', particulars: 'Acme Corp', debitMinor: '100000', creditMinor: '0', balanceMinor: '600000', balanceSide: 'dr' },
      ]}
    />
  ),
};
export const PeriodLockControlStory: Story = { name: 'PeriodLockControl', render: () => <PeriodLockControlDemo /> };
export const BillAllocationDialogStory: Story = { name: 'BillAllocationDialog', render: () => <BillAllocationDialogDemo /> };
export const TrialBalanceViewStory: Story = {
  name: 'TrialBalanceView',
  render: () => (
    <TrialBalanceView
      totalDebitMinor="500000"
      totalCreditMinor="500000"
      nodes={[{ id: 'a1', data: { code: '1000', name: 'Assets', debitMinor: '500000', creditMinor: '0' } }]}
    />
  ),
};
export const StatementViewStory: Story = {
  name: 'StatementView',
  render: () => (
    <StatementView
      title="Profit & Loss"
      sections={[{ id: 'inc', title: 'Income', lines: [{ id: 'rev', label: 'Revenue', amountMinor: '500000', isTotal: true }] }]}
    />
  ),
};
export const TaxBreakdownStory: Story = {
  name: 'TaxBreakdown',
  render: () => (
    <TaxBreakdown
      totalTaxMinor="18000"
      lines={[{ id: 'cgst', name: 'CGST', rateBps: 900, amountMinor: '9000', reason: 'Intra-state supply' }]}
    />
  ),
};
export const CustomTaxBuilderStory: Story = { name: 'CustomTaxBuilder', render: () => <CustomTaxBuilderDemo /> };
export const ReconciliationMatcherStory: Story = {
  name: 'ReconciliationMatcher',
  render: () => (
    <ReconciliationMatcher
      bankLines={[{ id: 'bk1', date: '2026-12-05', description: 'NEFT Acme', amountMinor: '100000', suggestedMatchId: 'bo1' }]}
      bookLines={[{ id: 'bo1', date: '2026-12-05', description: 'INV-101', amountMinor: '100000' }]}
      onMatch={() => undefined}
    />
  ),
};
export const AgeingBucketsStory: Story = {
  name: 'AgeingBuckets',
  render: () => (
    <AgeingBuckets
      mode="receivable"
      rows={[{ partyName: 'Acme Corp', currentMinor: '100000', days30Minor: '50000', days60Minor: '0', days90PlusMinor: '0', totalMinor: '150000' }]}
    />
  ),
};
export const ReturnBoxesViewStory: Story = {
  name: 'ReturnBoxesView',
  render: () => (
    <ReturnBoxesView title="GSTR-3B" boxes={[{ code: '3.1(a)', label: 'Outward taxable supplies', amountMinor: '500000' }]} />
  ),
};
export const EDocumentStatusStory: Story = {
  name: 'EDocumentStatus',
  render: () => <EDocumentStatus documentNo="INV-101" status="accepted" irn="IRN-99887766" />,
};
export const FXRateTableStory: Story = {
  name: 'FXRateTable',
  render: () => (
    <FXRateTable rows={[{ id: 'fx1', effectiveDate: '2026-12-12', baseCurrency: 'USD', quoteCurrency: 'INR', rate: '84.50' }]} />
  ),
};
export const YearEndCloseWizardStory: Story = {
  name: 'YearEndCloseWizard',
  render: () => (
    <YearEndCloseWizard fiscalYearLabel="FY 2025-26" retainedEarningsMinor="2500000" onComplete={() => undefined} />
  ),
};
export const PartySummaryCardStory: Story = {
  name: 'PartySummaryCard',
  render: () => (
    <div className="max-w-md">
      <PartySummaryCard
        name="Acme Industries"
        code="CUST-001"
        partyType="customer"
        taxId="27XYZAB5678G1Z2"
        outstandingMinor="450000"
        creditLimitMinor="2000000"
        onSelect={() => undefined}
      />
    </div>
  ),
};
export const BillSummaryTableStory: Story = {
  name: 'BillSummaryTable',
  render: () => (
    <BillSummaryTable
      bills={[
        { id: 'b1', billNumber: 'INV-101', partyName: 'Acme Industries', billDate: '2026-12-01', dueDate: '2026-12-15', totalMinor: '590000', outstandingMinor: '300000', status: 'partial' },
        { id: 'b2', billNumber: 'INV-099', partyName: 'Globex Corp', billDate: '2026-11-01', dueDate: '2026-11-15', totalMinor: '250000', outstandingMinor: '250000', status: 'overdue' },
      ]}
      onAllocate={() => undefined}
      onAutoAllocate={() => undefined}
    />
  ),
};
