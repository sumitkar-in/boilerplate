import React from 'react';
import { Mail, Phone, User } from 'lucide-react';
import { Card } from "../FeedbackContainers";
import { StatusPill } from "../StatusIndicators";

export interface ContactCardProps {
  name: string;
  role?: string;
  email?: string;
  phone?: string;
  statusLabel?: string;
  onClick?: () => void;
}

export const ContactCard: React.FC<ContactCardProps> = ({
  name,
  role,
  email,
  phone,
  statusLabel,
  onClick,
}) => {
  return (
    <Card
      className={onClick ? 'cursor-pointer hover:border-[var(--accent,#0ea5e9)]' : ''}
      actions={statusLabel ? <StatusPill label={statusLabel} tone="success" /> : undefined}
      title={name}
      subtitle={role ?? 'Contact'}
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
        className="flex flex-col gap-1.5 text-xs opacity-80 focus:outline-none focus:ring-2 focus:ring-[var(--accent)] rounded"
      >
        {email && (
          <div className="flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5" />
            <span>{email}</span>
          </div>
        )}
        {phone && (
          <div className="flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5" />
            <span>{phone}</span>
          </div>
        )}
        {!email && !phone && (
          <div className="flex items-center gap-1.5 opacity-60">
            <User className="w-3.5 h-3.5" />
            <span>{'No contact details'}</span>
          </div>
        )}
      </div>
    </Card>
  );
};
