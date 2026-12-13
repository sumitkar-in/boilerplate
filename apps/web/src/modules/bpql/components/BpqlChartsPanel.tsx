import { useEffect, useState } from "react";
import { ChartGridPanel, useToast } from "@boilerplate/ui-common";
import {
  createBpqlChart,
  deleteBpqlChart,
  getBpqlChartData,
  listBpqlCharts,
  updateBpqlChart,
  type BpqlAggregateRow,
  type BpqlChart,
  type BpqlTable,
} from "../api";
import { ChartRenderer } from "./ChartRenderer";
import { ChartBuilderModal } from "./ChartBuilderModal";

export type BpqlChartsPanelProps = {
  tables: BpqlTable[];
  placement: "bpql" | "dashboard";
};

export function BpqlChartsPanel({ tables, placement }: BpqlChartsPanelProps) {
  const { showToast } = useToast();
  const manage = placement === "bpql";
  const [charts, setCharts] = useState<BpqlChart[]>([]);
  const [chartData, setChartData] = useState<
    Record<string, BpqlAggregateRow[]>
  >({});
  const [chartErrors, setChartErrors] = useState<Record<string, string>>({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingChart, setEditingChart] = useState<BpqlChart | null>(null);

  async function load() {
    try {
      const data = manage
        ? await listBpqlCharts()
        : await listBpqlCharts({ placement: "dashboard" });
      setCharts(data);
      const entries = await Promise.all(
        data.map(async (chart) => {
          try {
            const result = await getBpqlChartData(chart.id);
            return { id: chart.id, rows: result.rows, error: "" };
          } catch (err) {
            return {
              id: chart.id,
              rows: [],
              error:
                err instanceof Error
                  ? err.message
                  : "Could not load chart data",
            };
          }
        }),
      );
      setChartData(
        Object.fromEntries(entries.map((entry) => [entry.id, entry.rows])),
      );
      setChartErrors(
        Object.fromEntries(
          entries
            .filter((entry) => entry.error)
            .map((entry) => [entry.id, entry.error]),
        ),
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not load BPQL charts",
        "error",
      );
    }
  }

  useEffect(() => {
    let active = true;
    const fetchAll = async () => {
      if (active) await load();
    };
    void fetchAll();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manage]);

  async function toggleDashboardPin(chart: BpqlChart) {
    try {
      await updateBpqlChart(chart.id, {
        placement: chart.placement === "dashboard" ? "bpql" : "dashboard",
      });
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not update chart",
        "error",
      );
    }
  }

  async function handleDelete(chart: BpqlChart) {
    try {
      await deleteBpqlChart(chart.id);
      await load();
      showToast("Chart deleted", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not delete chart",
        "error",
      );
    }
  }

  return (
    <>
      <ChartGridPanel
        charts={charts}
        manage={manage}
        canCreate={tables.length > 0}
        onCreateClick={() => {
          setEditingChart(null);
          setIsModalOpen(true);
        }}
        onTogglePin={(chart) => void toggleDashboardPin(chart)}
        onEditChart={(chart) => {
          setEditingChart(chart);
          setIsModalOpen(true);
        }}
        onDeleteChart={handleDelete}
        renderChart={(chart) => (
          <ChartRenderer
            chartType={chart.chartType}
            rows={chartData[chart.id] ?? []}
            color={chart.color}
            error={chartErrors[chart.id]}
          />
        )}
      />

      {manage && (
        <ChartBuilderModal
          isOpen={isModalOpen}
          tables={tables}
          chart={editingChart}
          onClose={() => setIsModalOpen(false)}
          onSaved={() => {
            setIsModalOpen(false);
            void load();
          }}
          createChart={createBpqlChart}
          updateChart={updateBpqlChart}
        />
      )}
    </>
  );
}
