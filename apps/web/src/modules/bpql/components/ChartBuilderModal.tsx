import { useState } from "react";
import {
  ChartConfigModal,
  useToast,
  type ChartConfigValue,
} from "@boilerplate/ui-common";
import type {
  BpqlAggFunction,
  BpqlChart,
  BpqlChartInput,
  BpqlChartType,
  BpqlOperator,
  BpqlTable,
} from "../api";

export type ChartBuilderModalProps = {
  isOpen: boolean;
  tables: BpqlTable[];
  chart: BpqlChart | null;
  onClose: () => void;
  onSaved: () => void;
  createChart: (input: BpqlChartInput) => Promise<BpqlChart>;
  updateChart: (
    id: string,
    input: Partial<BpqlChartInput>,
  ) => Promise<BpqlChart>;
};

export function ChartBuilderModal({
  isOpen,
  tables,
  chart,
  onClose,
  onSaved,
  createChart,
  updateChart,
}: ChartBuilderModalProps) {
  const { showToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function save(value: ChartConfigValue) {
    setIsSubmitting(true);
    try {
      const input: BpqlChartInput = {
        table: value.table,
        name: value.name,
        description: value.description,
        chartType: value.chartType as BpqlChartType,
        groupByField: value.groupByField,
        metricField: value.metricField,
        aggFunction: value.aggFunction as BpqlAggFunction,
        where: value.where.map((clause) => ({
          field: clause.field,
          operator: clause.operator as BpqlOperator,
          value: clause.value,
        })),
        groupLimit: value.groupLimit,
        color: value.color,
        placement: value.showOnDashboard ? "dashboard" : "bpql",
      };
      if (chart) await updateChart(chart.id, input);
      else await createChart(input);
      onSaved();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not save chart",
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <ChartConfigModal
      isOpen={isOpen}
      tables={tables}
      initialChart={chart}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onSave={save}
      onValidationError={(msg) => showToast(msg, "error")}
    />
  );
}
