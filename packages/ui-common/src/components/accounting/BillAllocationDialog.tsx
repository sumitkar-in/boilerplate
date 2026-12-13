import React from 'react';
import { Button } from "../Button";
import { Modal } from "../Modal";
import { MoneyDisplay, MoneyInput } from "../Money";

export interface OpenBillItem {
  id: string;
  billNumber: string;
  dueDate: string;
  outstandingMinor: string;
  allocatedMinor: string;
}

export interface BillAllocationDialogProps {
  isOpen: boolean;
  receiptAmountMinor: string;
  bills: OpenBillItem[];
  currency?: string;
  onClose: () => void;
  onConfirm: (allocations: Array<{ billId: string; allocatedMinor: string }>) => void;
}

export const BillAllocationDialog: React.FC<BillAllocationDialogProps> = ({
  isOpen,
  receiptAmountMinor,
  bills,
  currency = 'INR',
  onClose,
  onConfirm,
}) => {
  const [allocations, setAllocations] = React.useState<Record<string, string>>({});

  const items = bills.map((b) => ({
    ...b,
    allocatedMinor: allocations[b.id] ?? b.allocatedMinor,
  }));

  const totalAllocated = items.reduce(
    (acc, b) => acc + BigInt(b.allocatedMinor || '0'),
    0n,
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={'Allocate bills'}
      footer={
        <div className="flex items-center justify-between w-full">
          <span className="text-xs">
            {'Allocated'}:{' '}
            <MoneyDisplay minorUnits={totalAllocated.toString()} currency={currency} /> /{' '}
            <MoneyDisplay minorUnits={receiptAmountMinor} currency={currency} />
          </span>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>
              {'Cancel'}
            </Button>
            <Button
              onClick={() =>
                onConfirm(items.map((b) => ({ billId: b.id, allocatedMinor: b.allocatedMinor })))
              }
            >
              {'Apply'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {items.map((bill) => (
          <div key={bill.id} className="grid grid-cols-3 gap-2 items-center text-sm">
            <div>
              <div className="font-medium">{bill.billNumber}</div>
              <div className="text-xs opacity-65">{bill.dueDate}</div>
            </div>
            <MoneyDisplay minorUnits={bill.outstandingMinor} currency={currency} />
            <MoneyInput
              value={bill.allocatedMinor}
              currency={currency}
              onChange={(allocatedMinor) =>
                setAllocations((prev) => ({ ...prev, [bill.id]: allocatedMinor }))
              }
            />
          </div>
        ))}
      </div>
    </Modal>
  );
};
