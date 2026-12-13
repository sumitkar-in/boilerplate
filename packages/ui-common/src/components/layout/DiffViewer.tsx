import React from 'react';
import { Card } from "../FeedbackContainers";

export interface DiffViewerProps {
  title?: string;
  before: string;
  after: string;
}

export const DiffViewer: React.FC<DiffViewerProps> = ({ title, before, after }) => {
  const beforeLines = before.split('\n');
  const afterLines = after.split('\n');
  const maxLen = Math.max(beforeLines.length, afterLines.length);

  return (
    <Card title={title ?? 'Revision diff'}>
      <div className="font-mono text-xs overflow-x-auto flex flex-col gap-0.5">
        {Array.from({ length: maxLen }, (_, idx) => {
          const b = beforeLines[idx];
          const a = afterLines[idx];
          if (b === a) {
            return (
              <div key={idx} className="px-2 py-0.5 opacity-70">
                {'  '}{a ?? ''}
              </div>
            );
          }
          return (
            <React.Fragment key={idx}>
              {b !== undefined && (
                <div className="px-2 py-0.5 bg-rose-500/15 text-rose-400">
                  - {b}
                </div>
              )}
              {a !== undefined && (
                <div className="px-2 py-0.5 bg-emerald-500/15 text-emerald-400">
                  + {a}
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </Card>
  );
};
