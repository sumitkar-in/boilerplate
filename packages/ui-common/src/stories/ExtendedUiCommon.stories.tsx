import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AssetCard,
  AssetDepreciationSchedule,
  Avatar,
  CodeBlock,
  ColorPicker,
  DescriptionList,
  GanttChart,
  GlobalBanner,
  MarketingCampaigns,
  MarketingMessaging,
  NumberInput,
  PercentInput,
  PivotTable,
  PlanCard,
  ScanView,
  SignaturePad,
} from '../index';

const meta: Meta = { title: 'Shared/Extended UI Common' };
export default meta;
type Story = StoryObj;

const NumberInputDemo: React.FC = () => {
  const [qty, setQty] = React.useState<number | ''>(12);
  return <NumberInput label="Quantity" value={qty} onChange={setQty} />;
};

const PercentInputDemo: React.FC = () => {
  const [pct, setPct] = React.useState('18.5');
  return <PercentInput label="Tax rate" value={pct} onChange={setPct} />;
};

const ColorPickerDemo: React.FC = () => {
  const [color, setColor] = React.useState('#0891b2');
  return <ColorPicker label="Brand color" value={color} onChange={setColor} />;
};

export const GlobalBannerStory: Story = {
  name: 'GlobalBanner',
  render: () => (
    <GlobalBanner message="Maintenance window scheduled for Sunday 02:00 UTC." tone="info" onDismiss={() => undefined} />
  ),
};
export const NumberInputStory: Story = { name: 'NumberInput', render: () => <NumberInputDemo /> };
export const PercentInputStory: Story = { name: 'PercentInput', render: () => <PercentInputDemo /> };
export const ColorPickerStory: Story = { name: 'ColorPicker', render: () => <ColorPickerDemo /> };
export const SignaturePadStory: Story = { name: 'SignaturePad', render: () => <SignaturePad label="Authorized signature" /> };
export const AvatarStory: Story = {
  name: 'Avatar',
  render: () => (
    <div className="flex items-center gap-3">
      <Avatar name="Asha Nair" status="online" size="sm" />
      <Avatar name="Ravi Kumar" status="busy" size="md" />
      <Avatar name="Meera Iyer" status="offline" size="lg" />
    </div>
  ),
};
export const DescriptionListStory: Story = {
  name: 'DescriptionList',
  render: () => (
    <DescriptionList
      items={[
        { label: 'Tenant', value: 'demo' },
        { label: 'Base currency', value: 'INR' },
      ]}
    />
  ),
};
export const CodeBlockStory: Story = {
  name: 'CodeBlock',
  render: () => <CodeBlock language="json" code={'{\n  "status": "ok"\n}'} />,
};
export const PivotTableStory: Story = {
  name: 'PivotTable',
  render: () => (
    <PivotTable
      title="Department Expense"
      rowHeaders={['Engineering', 'Sales']}
      colHeaders={['Q1', 'Q2']}
      values={{ Engineering: { Q1: 120, Q2: 140 }, Sales: { Q1: 80, Q2: 95 } }}
    />
  ),
};
export const GanttChartStory: Story = {
  name: 'GanttChart',
  render: () => (
    <GanttChart
      title="Roadmap"
      items={[
        { id: '1', label: 'Phase 1', startPct: 0, widthPct: 45 },
        { id: '2', label: 'Phase 2', startPct: 40, widthPct: 50 },
      ]}
    />
  ),
};
export const AssetCardStory: Story = {
  name: 'AssetCard',
  render: () => (
    <AssetCard
      assetTag="AST-1042"
      name="MacBook Pro 16"
      category="Laptop"
      lifecycle="assigned"
      custodian="Asha Nair"
      location="Bengaluru"
      bookValueMinor="18500000"
    />
  ),
};
export const AssetDepreciationScheduleStory: Story = {
  name: 'AssetDepreciationSchedule',
  render: () => (
    <AssetDepreciationSchedule
      rows={[{ period: 'FY 2026-27', depreciationMinor: '4500000', closingMinor: '14000000' }]}
    />
  ),
};
export const ScanViewStory: Story = {
  name: 'ScanView',
  render: () => <ScanView onScan={() => undefined} />,
};
export const MarketingCampaignsStory: Story = {
  name: 'MarketingCampaigns',
  render: () => (
    <MarketingCampaigns
      campaigns={[{ id: '1', name: 'Q4 Renewal', channel: 'WhatsApp', status: 'draft', recipientCount: 250 }]}
      onSend={() => undefined}
    />
  ),
};
export const MarketingMessagingStory: Story = {
  name: 'MarketingMessaging',
  render: () => (
    <MarketingMessaging
      templateName="Invoice Reminder"
      body="Hi {{name}}, your invoice {{inv}} is due."
      variables={{ name: 'Acme', inv: 'INV-101' }}
    />
  ),
};
export const PlanCardStory: Story = {
  name: 'PlanCard',
  render: () => (
    <PlanCard
      name="Growth"
      priceMinor="499900"
      highlighted
      features={['Unlimited users', 'Multi-currency', 'Priority support']}
      onSelect={() => undefined}
    />
  ),
};
