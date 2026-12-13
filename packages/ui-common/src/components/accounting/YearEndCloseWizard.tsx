import React from 'react';
import { Button } from "../Button";
import { Card } from "../FeedbackContainers";
import { MoneyDisplay } from "../Money";
import { Wizard } from "../NavigationLayout";

export interface YearEndCloseWizardProps {
  fiscalYearLabel: string;
  retainedEarningsMinor: string;
  currency?: string;
  onComplete: () => void;
}

export const YearEndCloseWizard: React.FC<YearEndCloseWizardProps> = ({
  fiscalYearLabel,
  retainedEarningsMinor,
  currency = 'INR',
  onComplete,
}) => {
  const [step, setStep] = React.useState(0);

  return (
    <Card title={`Year-end close: ${fiscalYearLabel}`}>
      <Wizard
        currentIndex={step}
        onStepChange={setStep}
        steps={[
          {
            id: 'check',
            label: 'Verify periods',
            content: (
              <p className="text-sm opacity-80">
                {'Ensure all sub-periods are reconciled and locked.'}
              </p>
            ),
          },
          {
            id: 'transfer',
            label: 'Retained earnings',
            content: (
              <div className="text-sm flex items-center justify-between">
                <span>{'Net transfer to retained earnings'}</span>
                <MoneyDisplay minorUnits={retainedEarningsMinor} currency={currency} />
              </div>
            ),
          },
          {
            id: 'confirm',
            label: 'Close year',
            content: (
              <p className="text-sm opacity-80">
                {'Post closing entries and open the next fiscal year.'}
              </p>
            ),
          },
        ]}
        footer={
          <div className="flex justify-between pt-2">
            <Button size="sm" variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
              {'Back'}
            </Button>
            {step < 2 ? (
              <Button size="sm" onClick={() => setStep((s) => s + 1)}>
                {'Next'}
              </Button>
            ) : (
              <Button size="sm" onClick={onComplete}>
                {'Close fiscal year'}
              </Button>
            )}
          </div>
        }
      />
    </Card>
  );
};
