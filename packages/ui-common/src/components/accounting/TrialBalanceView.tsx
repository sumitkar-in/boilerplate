import React from 'react';
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";
import { TreeGrid, type TreeGridNode } from "../TreeGrid";

export interface TrialBalanceRow {
  code: string;
  name: string;
  debitMinor: string;
  creditMinor: string;
}

export interface TrialBalanceViewProps {
  nodes: TreeGridNode<TrialBalanceRow>[];
  totalDebitMinor: string;
  totalCreditMinor: string;
  currency?: string;
  onSelectAccount?: (node: TreeGridNode<TrialBalanceRow>) => void;
}

export const TrialBalanceView: React.FC<TrialBalanceViewProps> = ({
  nodes,
  totalDebitMinor,
  totalCreditMinor,
  currency = 'INR',
  onSelectAccount,
}) => {

  return (
    <Card
      title={'Trial Balance'}
      actions={
        <div className="flex gap-4 text-xs">
          <MoneyDisplay minorUnits={totalDebitMinor} currency={currency} side="dr" />
          <MoneyDisplay minorUnits={totalCreditMinor} currency={currency} side="cr" />
        </div>
      }
    >
      <TreeGrid
        nodes={nodes}
        onRowClick={onSelectAccount}
        columns={[
          {
            key: 'account',
            header: 'Account',
            render: (r) => (
              <span>
                <span className="font-mono text-xs opacity-65 me-2">{r.code}</span>
                {r.name}
              </span>
            ),
          },
          {
            key: 'debit',
            header: 'Debit',
            align: 'right',
            render: (r) => <MoneyDisplay minorUnits={r.debitMinor} currency={currency} />,
          },
          {
            key: 'credit',
            header: 'Credit',
            align: 'right',
            render: (r) => <MoneyDisplay minorUnits={r.creditMinor} currency={currency} />,
          },
        ]}
      />
    </Card>
  );
};
