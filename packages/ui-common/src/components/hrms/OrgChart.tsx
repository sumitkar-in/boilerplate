import React from 'react';
import { Card } from "../FeedbackContainers";
import { TreeGrid, type TreeGridNode } from "../TreeGrid";

export interface OrgNodeData {
  name: string;
  title: string;
  department: string;
}

export interface OrgChartProps {
  nodes: TreeGridNode<OrgNodeData>[];
  onSelectEmployee?: (node: TreeGridNode<OrgNodeData>) => void;
}

export const OrgChart: React.FC<OrgChartProps> = ({ nodes, onSelectEmployee }) => {

  return (
    <Card title={'Organization chart'}>
      <TreeGrid
        nodes={nodes}
        onRowClick={onSelectEmployee}
        columns={[
          {
            key: 'name',
            header: 'Name',
            render: (r) => <span className="font-medium">{r.name}</span>,
          },
          {
            key: 'title',
            header: 'Title',
            render: (r) => r.title,
          },
          {
            key: 'department',
            header: 'Department',
            render: (r) => r.department,
          },
        ]}
      />
    </Card>
  );
};
