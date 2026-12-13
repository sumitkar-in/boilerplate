import React, { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  AccountFormModal,
  Button,
  ChartOfAccountsToolbar,
  ChartOfAccountsTree,
  type AccountFormValue,
  type AccountGroupOption,
  type AccountNature,
  type ChartAccountRow,
  type TreeGridNode,
} from '../index';

const meta: Meta = { title: 'Modules/Accounting/Chart of Accounts' };
export default meta;
type Story = StoryObj;

const SAMPLE_NODES: Array<TreeGridNode<ChartAccountRow>> = [
  {
    id: 'grp-assets',
    data: { id: 'grp-assets', kind: 'group', code: '1000', name: 'Assets', nature: 'asset', isSystem: true },
    children: [
      {
        id: 'grp-current-assets',
        data: { id: 'grp-current-assets', kind: 'group', code: '1100', name: 'Current Assets', nature: 'asset' },
        children: [
          {
            id: 'led-cash',
            data: { id: 'led-cash', kind: 'ledger', code: '1110', name: 'Cash in Hand', nature: 'asset', balanceMinor: '125000' },
          },
          {
            id: 'led-bank',
            data: { id: 'led-bank', kind: 'ledger', code: '1120', name: 'HDFC Current Account', nature: 'asset', balanceMinor: '985000' },
          },
        ],
      },
    ],
  },
  {
    id: 'grp-liabilities',
    data: { id: 'grp-liabilities', kind: 'group', code: '2000', name: 'Liabilities', nature: 'liability', isSystem: true },
    children: [
      {
        id: 'led-ap',
        data: { id: 'led-ap', kind: 'ledger', code: '2100', name: 'Accounts Payable', nature: 'liability', balanceMinor: '340000' },
      },
    ],
  },
  {
    id: 'grp-income',
    data: { id: 'grp-income', kind: 'group', code: '4000', name: 'Revenue', nature: 'income', isSystem: true },
    children: [
      {
        id: 'led-sales',
        data: { id: 'led-sales', kind: 'ledger', code: '4100', name: 'Consulting Revenue', nature: 'income', balanceMinor: '1500000' },
      },
    ],
  },
  {
    id: 'grp-expense',
    data: { id: 'grp-expense', kind: 'group', code: '5000', name: 'Operating Expenses', nature: 'expense', isSystem: true },
    children: [
      {
        id: 'led-rent',
        data: { id: 'led-rent', kind: 'ledger', code: '5100', name: 'Office Rent', nature: 'expense', balanceMinor: '85000' },
      },
    ],
  },
];

const PARENT_OPTIONS: AccountGroupOption[] = [
  { value: 'grp-assets', label: '1000 Assets', nature: 'asset' },
  { value: 'grp-current-assets', label: '1100 Current Assets', nature: 'asset' },
  { value: 'grp-liabilities', label: '2000 Liabilities', nature: 'liability' },
  { value: 'grp-income', label: '4000 Revenue', nature: 'income' },
  { value: 'grp-expense', label: '5000 Operating Expenses', nature: 'expense' },
];

const ToolbarDemo: React.FC = () => {
  const [search, setSearch] = useState('');
  const [nature, setNature] = useState<AccountNature | ''>('');
  return (
    <div className="p-4 bg-[var(--surface)] border border-[var(--border)] rounded-lg">
      <ChartOfAccountsToolbar
        search={search}
        onSearchChange={setSearch}
        nature={nature}
        onNatureChange={setNature}
        canConfigure
        onExpandAll={() => undefined}
        onCollapseAll={() => undefined}
        onNewGroup={() => undefined}
        onNewLedger={() => undefined}
      />
    </div>
  );
};

export const Toolbar: Story = {
  render: () => <ToolbarDemo />,
};

export const Tree: Story = {
  render: () => (
    <div className="p-4">
      <ChartOfAccountsTree
        nodes={SAMPLE_NODES}
        currency="INR"
        canConfigure
        onSelectAccount={() => undefined}
        onAddChild={() => undefined}
        onEditAccount={() => undefined}
      />
    </div>
  ),
};

const AccountFormModalDemo: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <div className="p-4">
      <Button variant="primary" onClick={() => setOpen(true)}>
        New Account / Ledger
      </Button>
      <AccountFormModal
        isOpen={open}
        initial={null}
        parentOptions={PARENT_OPTIONS}
        currency="INR"
        onClose={() => setOpen(false)}
        onSubmit={() => setOpen(false)}
      />
    </div>
  );
};

export const AccountModal: Story = {
  render: () => <AccountFormModalDemo />,
};

const InteractiveChartDemo: React.FC = () => {
  const [search, setSearch] = useState('');
  const [nature, setNature] = useState<AccountNature | ''>('');
  const [treeKey, setTreeKey] = useState(0);
  const [defaultExpanded, setDefaultExpanded] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AccountFormValue | null>(null);
  const [defaultKind, setDefaultKind] = useState<'group' | 'ledger'>('ledger');

  return (
    <div className="flex flex-col gap-4 p-4">
      <ChartOfAccountsToolbar
        search={search}
        onSearchChange={setSearch}
        nature={nature}
        onNatureChange={setNature}
        canConfigure
        onExpandAll={() => {
          setDefaultExpanded(true);
          setTreeKey((k) => k + 1);
        }}
        onCollapseAll={() => {
          setDefaultExpanded(false);
          setTreeKey((k) => k + 1);
        }}
        onNewGroup={() => {
          setEditing(null);
          setDefaultKind('group');
          setModalOpen(true);
        }}
        onNewLedger={() => {
          setEditing(null);
          setDefaultKind('ledger');
          setModalOpen(true);
        }}
      />
      <ChartOfAccountsTree
        key={treeKey}
        nodes={SAMPLE_NODES}
        search={search}
        natureFilter={nature}
        currency="INR"
        defaultExpanded={defaultExpanded}
        canConfigure
        onAddChild={(parent) => {
          setDefaultKind('ledger');
          setEditing({
            kind: 'ledger',
            code: '',
            name: '',
            parentId: parent.id,
            nature: parent.nature,
            openingBalanceMinor: '0',
          });
          setModalOpen(true);
        }}
        onEditAccount={(row) => {
          setEditing({
            id: row.id,
            kind: row.kind,
            code: row.code ?? '',
            name: row.name,
            parentId: '',
            nature: row.nature,
            isActive: true,
          });
          setModalOpen(true);
        }}
      />
      <AccountFormModal
        isOpen={modalOpen}
        initial={editing}
        defaultKind={defaultKind}
        parentOptions={PARENT_OPTIONS}
        currency="INR"
        onClose={() => setModalOpen(false)}
        onSubmit={() => setModalOpen(false)}
      />
    </div>
  );
};

export const FullView: Story = {
  render: () => <InteractiveChartDemo />,
};
