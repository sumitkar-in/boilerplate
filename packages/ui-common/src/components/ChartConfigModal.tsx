import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from './Button';
import { Checkbox, Input, SearchableSelect, Select } from './FormControls';
import { Modal } from './Modal';

export interface ChartConfigField {
  key: string;
  label: string;
  type: string;
}

export interface ChartConfigTable {
  id: string;
  slug: string;
  name: string;
  fields: ChartConfigField[];
}

export interface ChartWhereClause {
  field: string;
  operator: string;
  value?: string;
}

export interface ChartConfigValue {
  table: string;
  name: string;
  description?: string;
  chartType: string;
  groupByField?: string;
  metricField?: string;
  aggFunction: string;
  where: ChartWhereClause[];
  groupLimit: number;
  color?: string;
  showOnDashboard: boolean;
}

export interface ChartConfigInitial {
  id?: string;
  tableId?: string;
  table?: string;
  name?: string;
  description?: string | null;
  chartType?: string;
  groupByField?: string | null;
  metricField?: string | null;
  aggFunction?: string;
  where?: ChartWhereClause[];
  groupLimit?: number;
  color?: string | null;
  placement?: string;
  showOnDashboard?: boolean;
}

export interface ChartConfigModalProps {
  isOpen: boolean;
  tables: ChartConfigTable[];
  initialChart: ChartConfigInitial | null;
  isSubmitting?: boolean;
  chartTypeOptions?: Array<{ value: string; label: string }>;
  aggFunctionOptions?: Array<{ value: string; label: string }>;
  operatorOptions?: Array<{ value: string; label: string }>;
  onClose: () => void;
  onSave: (value: ChartConfigValue) => Promise<void> | void;
  onValidationError?: (message: string) => void;
}

const DEFAULT_CHART_TYPES = [
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
  { value: 'pie', label: 'Pie' },
  { value: 'number', label: 'Number (KPI)' },
  { value: 'table', label: 'Table' },
];

const DEFAULT_AGG_FUNCTIONS = [
  { value: 'count', label: 'Count' },
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Average' },
  { value: 'min', label: 'Min' },
  { value: 'max', label: 'Max' },
];

const DEFAULT_OPERATORS = [
  { value: 'equals', label: 'Equals' },
  { value: 'notEquals', label: 'Not equals' },
  { value: 'contains', label: 'Contains' },
  { value: 'blank', label: 'Is blank' },
  { value: 'notBlank', label: 'Is not blank' },
  { value: 'greaterThan', label: 'Greater than' },
  { value: 'greaterOrEqual', label: 'Greater or equal' },
  { value: 'lessThan', label: 'Less than' },
  { value: 'lessOrEqual', label: 'Less or equal' },
];

function emptyForm(defaultTable: string): ChartConfigValue {
  return {
    table: defaultTable,
    name: '',
    description: '',
    chartType: 'bar',
    groupByField: '',
    metricField: '',
    aggFunction: 'count',
    where: [],
    groupLimit: 10,
    color: '',
    showOnDashboard: false,
  };
}

export const ChartConfigModal: React.FC<ChartConfigModalProps> = ({
  isOpen,
  tables,
  initialChart,
  isSubmitting = false,
  chartTypeOptions = DEFAULT_CHART_TYPES,
  aggFunctionOptions = DEFAULT_AGG_FUNCTIONS,
  operatorOptions = DEFAULT_OPERATORS,
  onClose,
  onSave,
  onValidationError,
}) => {
  const [form, setForm] = useState<ChartConfigValue>(() => emptyForm(tables[0]?.slug ?? ''));
  const formKey = isOpen ? (initialChart?.id ?? 'new') : null;
  const [seededKey, setSeededKey] = useState(formKey);

  if (formKey !== seededKey) {
    setSeededKey(formKey);
    if (formKey !== null) {
      if (initialChart) {
        const table = tables.find((item) => item.id === initialChart.tableId);
        setForm({
          table: initialChart.table ?? table?.slug ?? tables[0]?.slug ?? '',
          name: initialChart.name ?? '',
          description: initialChart.description ?? '',
          chartType: initialChart.chartType ?? 'bar',
          groupByField: initialChart.groupByField ?? '',
          metricField: initialChart.metricField ?? '',
          aggFunction: initialChart.aggFunction ?? 'count',
          where: initialChart.where ?? [],
          groupLimit: initialChart.groupLimit ?? 10,
          color: initialChart.color ?? '',
          showOnDashboard: initialChart.showOnDashboard ?? initialChart.placement === 'dashboard',
        });
      } else {
        setForm(emptyForm(tables[0]?.slug ?? ''));
      }
    }
  }

  const selectedTable = tables.find((item) => item.slug === form.table) ?? null;
  const fieldOptions = (selectedTable?.fields ?? []).map((f) => ({ value: f.key, label: f.label }));
  const numberFieldOptions = (selectedTable?.fields ?? [])
    .filter((f) => f.type === 'number')
    .map((f) => ({ value: f.key, label: f.label }));

  const updateWhere = (index: number, patch: Partial<ChartWhereClause>) =>
    setForm((cur) => ({
      ...cur,
      where: cur.where.map((clause, i) => (i === index ? { ...clause, ...patch } : clause)),
    }));

  const handleSave = () => {
    if (!form.name.trim() || !form.table) return;
    if (form.aggFunction !== 'count' && !form.metricField) {
      onValidationError?.('Pick a metric field, or switch the aggregation to Count');
      return;
    }
    void onSave({
      ...form,
      name: form.name.trim(),
      description: form.description?.trim() || undefined,
      groupByField: form.groupByField || undefined,
      metricField: form.metricField || undefined,
      where: form.where.filter((c) => c.field),
      color: form.color?.trim() || undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={initialChart ? 'Edit chart' : 'New chart'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave} disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Save chart'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SearchableSelect
            label="Table"
            value={form.table}
            options={tables.map((t) => ({ value: t.slug, label: t.name }))}
            onValueChange={(value) => setForm((c) => ({ ...c, table: value, groupByField: '', metricField: '' }))}
          />
          <Select
            label="Chart type"
            value={form.chartType}
            options={chartTypeOptions}
            onChange={(e) => setForm((c) => ({ ...c, chartType: e.target.value }))}
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Name"
            value={form.name}
            onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
            placeholder="Deals by region"
          />
          <Input
            label="Color"
            value={form.color ?? ''}
            onChange={(e) => setForm((c) => ({ ...c, color: e.target.value }))}
            placeholder="#3b82f6"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SearchableSelect
            label="Group by (optional for a single KPI number)"
            value={form.groupByField ?? ''}
            options={[{ value: '', label: 'None' }, ...fieldOptions]}
            onValueChange={(value) => setForm((c) => ({ ...c, groupByField: value }))}
          />
          <Select
            label="Aggregation"
            value={form.aggFunction}
            options={aggFunctionOptions}
            onChange={(e) => setForm((c) => ({ ...c, aggFunction: e.target.value }))}
          />
        </div>
        {form.aggFunction !== 'count' && (
          <SearchableSelect
            label="Metric field (numeric)"
            value={form.metricField ?? ''}
            options={[{ value: '', label: 'Select a field' }, ...numberFieldOptions]}
            onValueChange={(value) => setForm((c) => ({ ...c, metricField: value }))}
          />
        )}
        <div className="flex flex-col gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-3">
          <span className="text-xs font-semibold text-[var(--text-h)]">Filters</span>
          {form.where.map((clause, index) => (
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-end" key={index}>
              <SearchableSelect
                label="Field"
                value={clause.field}
                options={[{ value: '', label: 'Select field' }, ...fieldOptions]}
                onValueChange={(value) => updateWhere(index, { field: value })}
              />
              <Select
                label="Operator"
                value={clause.operator}
                options={operatorOptions}
                onChange={(e) => updateWhere(index, { operator: e.target.value })}
              />
              {clause.operator !== 'blank' && clause.operator !== 'notBlank' && (
                <Input
                  label="Value"
                  value={clause.value ?? ''}
                  onChange={(e) => updateWhere(index, { value: e.target.value })}
                />
              )}
              <Button
                variant="ghost"
                size="sm"
                aria-label="Remove filter"
                onClick={() => setForm((c) => ({ ...c, where: c.where.filter((_, i) => i !== index) }))}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setForm((c) => ({
                  ...c,
                  where: [...c.where, { field: '', operator: 'equals', value: '' }],
                }))
              }
            >
              <Plus size={16} aria-hidden="true" /> Add filter
            </Button>
          </div>
        </div>
        <Checkbox
          label="Show on main dashboard"
          checked={form.showOnDashboard}
          onChange={(e) => setForm((c) => ({ ...c, showOnDashboard: e.target.checked }))}
        />
      </div>
    </Modal>
  );
};
