import React from 'react';
import { Tabs } from "../NavigationLayout";

export interface EmployeeProfileTabsProps {
  activeTab: string;
  onTabChange: (tab: string) => void;
  children: React.ReactNode;
}

export const EmployeeProfileTabs: React.FC<EmployeeProfileTabsProps> = ({
  activeTab,
  onTabChange,
  children,
}) => {

  const items = [
    { id: 'overview', label: 'Overview' },
    { id: 'attendance', label: 'Attendance' },
    { id: 'leaves', label: 'Leaves' },
    { id: 'documents', label: 'Documents' },
    { id: 'payroll', label: 'Payroll' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Tabs items={items} activeId={activeTab} onChange={onTabChange} />
      <div>{children}</div>
    </div>
  );
};
