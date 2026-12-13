import React from 'react';
import { Mail, MapPin } from 'lucide-react';
import { Card } from "../FeedbackContainers";
import { StatusPill } from "../StatusIndicators";

export interface EmployeeCardProps {
  name: string;
  code: string;
  designation: string;
  department?: string;
  email?: string;
  location?: string;
  statusLabel?: string;
  onClick?: () => void;
}

export const EmployeeCard: React.FC<EmployeeCardProps> = ({
  name,
  code,
  designation,
  department,
  email,
  location,
  statusLabel,
  onClick,
}) => {
  return (
    <Card
      title={name}
      subtitle={`${code} · ${designation}`}
      actions={statusLabel ? <StatusPill label={statusLabel} tone="success" /> : undefined}
      className={onClick ? 'cursor-pointer hover:border-[var(--accent,#0ea5e9)]' : ''}
    >
      <div
        role={onClick ? 'button' : undefined}
        tabIndex={onClick ? 0 : undefined}
        onClick={onClick}
        onKeyDown={(e) => {
          if (onClick && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            onClick();
          }
        }}
        className="flex flex-col gap-1 text-xs opacity-75 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] rounded"
      >
        {department && (
          <span>{`Dept: ${department}`}</span>
        )}
        {email && (
          <div className="flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            <span>{email}</span>
          </div>
        )}
        {location && (
          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5" />
            <span>{location}</span>
          </div>
        )}
      </div>
    </Card>
  );
};
