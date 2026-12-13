import React from "react";
import { ErrorState } from "./FeedbackContainers";
import { EmptyState, LoadingSpinner } from "./LoadingEmptyStates";
import {
  PageHeader,
  Tabs,
  type BreadcrumbItem,
  type TabItem,
} from "./NavigationLayout";

export interface PageShellProps {
  /** Optional: omit when the surrounding layout already shows the title. */
  title?: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  tabs?: { items: TabItem[]; activeId: string; onChange: (id: string) => void };
  children: React.ReactNode;
  label?: string;
}

/**
 * The standard module page frame: optional header, optional tabs, and a padded, evenly spaced body. Use it
 * instead of ad-hoc wrapper divs so every module's pages line up.
 */
export const PageShell: React.FC<PageShellProps> = ({
  title,
  subtitle,
  breadcrumbs,
  actions,
  tabs,
  children,
  label,
}) => (
  <section
    className="flex flex-col gap-3"
    aria-label={label ?? title}
  >
    {title && (
      <PageHeader
        title={title}
        subtitle={subtitle}
        breadcrumbs={breadcrumbs}
        actions={actions}
      />
    )}
    {tabs && (
      <Tabs
        items={tabs.items}
        activeId={tabs.activeId}
        onChange={tabs.onChange}
      />
    )}
    {children}
  </section>
);

export interface AsyncBoundaryProps {
  loading: boolean;
  error?: string;
  onRetry?: () => void;
  /** True when the load succeeded but there is nothing to show. */
  empty?: boolean;
  /** All text is passed in so the consumer translates it. */
  errorTitle: string;
  retryLabel?: string;
  loadingLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  children: React.ReactNode;
}

/** Shows the loading, error or empty state, or the content: one consistent treatment for every list and report. */
export const AsyncBoundary: React.FC<AsyncBoundaryProps> = ({
  loading,
  error,
  onRetry,
  empty,
  errorTitle,
  retryLabel,
  loadingLabel,
  emptyTitle,
  emptyDescription,
  emptyAction,
  children,
}) => {
  if (error) {
    return (
      <ErrorState
        title={errorTitle}
        description={error}
        retryLabel={retryLabel}
        onRetry={onRetry}
      />
    );
  }
  if (loading) return <LoadingSpinner label={loadingLabel} />;
  if (empty && emptyTitle) {
    return (
      <EmptyState
        title={emptyTitle}
        description={emptyDescription}
        action={emptyAction}
      />
    );
  }
  return <>{children}</>;
};
