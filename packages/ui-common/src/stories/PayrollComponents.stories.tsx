import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  ArrearsSummaryCard,
  BankPaymentFileCard,
  ComponentFormulaEditor,
  LoanAdvanceCard,
  MediclaimPolicyEditor,
  PayrollRunDashboard,
  PayslipView,
  SalaryStructureEditor,
  SettlementSheet,
  SlabTableEditor,
  StatutoryPresetPanel,
  TaxDeclarationForm,
  type MediclaimTier,
  type SalaryComponentLine,
  type SlabRow,
  type StatutorySetting,
} from '../index';

const meta: Meta = { title: 'Modules/Payroll' };
export default meta;
type Story = StoryObj;

const SalaryStructureEditorDemo: React.FC = () => {
  const [lines, setLines] = React.useState<SalaryComponentLine[]>([
    { id: '1', name: 'Basic', kind: 'basic', amountMinor: '5000000' },
    { id: '2', name: 'HRA', kind: 'allowance', amountMinor: '2500000' },
  ]);
  return <SalaryStructureEditor ctcMinor="10000000" lines={lines} onChange={setLines} onAutoBalance={() => undefined} />;
};

const ComponentFormulaEditorDemo: React.FC = () => {
  const [formula, setFormula] = React.useState('BASIC * 0.12');
  return (
    <ComponentFormulaEditor
      componentName="Employer PF"
      formula={formula}
      variables={['BASIC', 'GROSS', 'CTC']}
      onNameChange={() => undefined}
      onFormulaChange={setFormula}
    />
  );
};

const SlabTableEditorDemo: React.FC = () => {
  const [slabs, setSlabs] = React.useState<SlabRow[]>([
    { id: 's1', fromMinor: '0', toMinor: '1500000', amountMinor: '0' },
    { id: 's2', fromMinor: '1500001', toMinor: '2500000', amountMinor: '20000' },
  ]);
  return <SlabTableEditor slabs={slabs} onChange={setSlabs} />;
};

const StatutoryPresetPanelDemo: React.FC = () => {
  const [statutory, setStatutory] = React.useState<StatutorySetting[]>([
    { code: 'pf', label: 'Provident Fund (PF)', enabled: true, effectiveFrom: '2026-04-01' },
    { code: 'pt', label: 'Professional Tax (PT)', enabled: true, effectiveFrom: '2026-04-01' },
  ]);
  return <StatutoryPresetPanel settings={statutory} onChange={setStatutory} />;
};

const MediclaimPolicyEditorDemo: React.FC = () => {
  const [tiers, setTiers] = React.useState<MediclaimTier[]>([
    { id: 'm1', tierName: 'Family Floater 5L', annualPremiumMinor: '2400000', employerSharePct: 50, months: 12 },
  ]);
  return <MediclaimPolicyEditor tiers={tiers} onChange={setTiers} />;
};

export const SalaryStructureEditorStory: Story = { name: 'SalaryStructureEditor', render: () => <SalaryStructureEditorDemo /> };
export const ComponentFormulaEditorStory: Story = { name: 'ComponentFormulaEditor', render: () => <ComponentFormulaEditorDemo /> };
export const SlabTableEditorStory: Story = { name: 'SlabTableEditor', render: () => <SlabTableEditorDemo /> };
export const StatutoryPresetPanelStory: Story = { name: 'StatutoryPresetPanel', render: () => <StatutoryPresetPanelDemo /> };
export const MediclaimPolicyEditorStory: Story = { name: 'MediclaimPolicyEditor', render: () => <MediclaimPolicyEditorDemo /> };
export const PayrollRunDashboardStory: Story = {
  name: 'PayrollRunDashboard',
  render: () => (
    <PayrollRunDashboard
      runLabel="December 2026 Payroll"
      stages={[{ id: 'calc', label: 'Calculate' }, { id: 'approve', label: 'Approve' }, { id: 'disburse', label: 'Disburse' }]}
      currentStageIndex={1}
      processedCount={120}
      totalCount={150}
      grossTotalMinor="450000000"
      varianceMinor="1250000"
    />
  ),
};
export const PayslipViewStory: Story = {
  name: 'PayslipView',
  render: () => (
    <PayslipView
      employeeName="Asha Nair"
      periodLabel="Dec 2026"
      earnings={[{ label: 'Basic', currentMinor: '5000000', ytdMinor: '45000000' }]}
      deductions={[{ label: 'PF', currentMinor: '180000', ytdMinor: '1620000' }]}
      netPayMinor="4820000"
    />
  ),
};
export const TaxDeclarationFormStory: Story = {
  name: 'TaxDeclarationForm',
  render: () => <TaxDeclarationForm sections={[{ value: '80C', label: 'Section 80C' }]} onSubmit={() => undefined} />,
};
export const SettlementSheetStory: Story = {
  name: 'SettlementSheet',
  render: () => (
    <SettlementSheet
      employeeName="Ravi Kumar"
      lastWorkingDay="2026-12-31"
      lines={[
        { id: '1', label: 'Leave encashment', kind: 'earning', amountMinor: '3500000' },
        { id: '2', label: 'Notice recovery', kind: 'deduction', amountMinor: '1000000' },
      ]}
      netSettlementMinor="2500000"
      onFinalize={() => undefined}
    />
  ),
};
export const LoanAdvanceCardStory: Story = {
  name: 'LoanAdvanceCard',
  render: () => (
    <div className="max-w-md">
      <LoanAdvanceCard
        loanTitle="Salary Advance"
        employeeName="Asha Nair"
        principalMinor="12000000"
        emiMinor="1000000"
        remainingMinor="7000000"
        paidInstallments={5}
        totalInstallments={12}
      />
    </div>
  ),
};
export const ArrearsSummaryCardStory: Story = {
  name: 'ArrearsSummaryCard',
  render: () => (
    <div className="max-w-md">
      <ArrearsSummaryCard
        employeeName="Ravi Kumar"
        effectiveFrom="2026-10-01"
        totalArrearsMinor="1500000"
        lines={[
          { id: 'a1', componentName: 'Basic', months: 3, deltaMinor: '1000000' },
          { id: 'a2', componentName: 'HRA', months: 3, deltaMinor: '500000' },
        ]}
      />
    </div>
  ),
};
export const BankPaymentFileCardStory: Story = {
  name: 'BankPaymentFileCard',
  render: () => (
    <div className="max-w-md">
      <BankPaymentFileCard
        batchName="Dec 2026 Salary Payout"
        bankFormat="HDFC NEFT CSV"
        employeeCount={42}
        totalPayoutMinor="450000000"
        status="generated"
        onDownload={() => undefined}
      />
    </div>
  ),
};
