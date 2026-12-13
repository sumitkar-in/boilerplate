import React from 'react';
import { Card } from "../FeedbackContainers";
import { Input } from "../FormControls";
import { MoneyDisplay, MoneyInput } from "../Money";

export interface MediclaimTier {
  id: string;
  tierName: string;
  annualPremiumMinor: string;
  employerSharePct: number;
  months: number;
}

export interface MediclaimPolicyEditorProps {
  tiers: MediclaimTier[];
  currency?: string;
  onChange: (tiers: MediclaimTier[]) => void;
}

export const MediclaimPolicyEditor: React.FC<MediclaimPolicyEditorProps> = ({
  tiers,
  currency = 'INR',
  onChange,
}) => {

  return (
    <Card title={'Mediclaim policy tiers'}>
      <div className="flex flex-col gap-3">
        {tiers.map((tier, idx) => {
          const total = BigInt(tier.annualPremiumMinor || '0');
          const empShare = (total * BigInt(100 - tier.employerSharePct)) / 100n;
          const monthlyAmort = tier.months > 0 ? empShare / BigInt(tier.months) : 0n;

          return (
            <div key={tier.id} className="p-3 rounded border border-[var(--border)] flex flex-col gap-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <Input
                  label="Tier"
                  value={tier.tierName}
                  onChange={(e) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, tierName: e.target.value };
                    onChange(next);
                  }}
                />
                <MoneyInput
                  label={'Annual premium'}
                  value={tier.annualPremiumMinor}
                  currency={currency}
                  onChange={(annualPremiumMinor) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, annualPremiumMinor };
                    onChange(next);
                  }}
                />
                <Input
                  type="number"
                  label={'Employer %'}
                  value={String(tier.employerSharePct)}
                  onChange={(e) => {
                    const next = [...tiers];
                    next[idx] = { ...tier, employerSharePct: Number(e.target.value) };
                    onChange(next);
                  }}
                />
              </div>
              <div className="text-xs opacity-75">
                {'Monthly employee deduction'}:{' '}
                <MoneyDisplay minorUnits={monthlyAmort.toString()} currency={currency} />
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
