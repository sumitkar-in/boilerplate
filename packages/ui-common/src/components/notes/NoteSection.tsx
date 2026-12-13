import React, { type ReactNode } from 'react';

export interface NoteSectionProps {
  title: string;
  viewMode?: 'grid' | 'list';
  isEmpty?: boolean;
  children: ReactNode;
  className?: string;
}

export const NoteSection: React.FC<NoteSectionProps> = ({
  title,
  viewMode = 'grid',
  isEmpty = false,
  children,
  className = '',
}) => {
  if (isEmpty) return null;
  return (
    <section className={`notes-section ${className}`.trim()} aria-label={title}>
      <h2>{title}</h2>
      <div className={`notes-card-board notes-card-board--${viewMode}`}>
        {children}
      </div>
    </section>
  );
};
