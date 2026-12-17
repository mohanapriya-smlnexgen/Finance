
import { useCallback, useEffect, useState } from "react";
import { formatINR } from "./GroupLoanStats";
import { loanApi } from "../loanApi";

const initialSummary = {
  total_groups: 0,
  active_groups: 0,
  forming_groups: 0,
  total_members: 0,
  total_disbursed: 0,
  total_due: 0,
  total_collection: 0,
  period_collection: 0,
  outstanding: 0,
  overdue: 0,
  repayment_rate: 0,
  collection_count: 0,
};

const money = (value) => formatINR(Number(value || 0));

const formatDate = (value) => {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN");
};

export default function GroupLoanReports({ groups = [], plans = [] }) {
  const [period, setPeriod] = useState("overall");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [summary, setSummary] = useState(initialSummary);
  const [groupReports, setGroupReports] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const params =
        period === "custom"
          ? {
              start_date: startDate,
              end_date: endDate,
            }
          : { period };

      const response = await loanApi.getGroupLoanReports(params);

      setSummary({
        ...initialSummary,
        ...(response?.summary || {}),
      });

      setGroupReports(
        Array.isArray(response?.groups) ? response.groups : []
      );
    } catch (err) {
      setError(err.message || "Unable to load group loan report.");
      setSummary(initialSummary);
      setGroupReports([]);
    } finally {
      setLoading(false);
    }
  }, [period, startDate, endDate]);

  useEffect(() => {
    if (period === "custom" && (!startDate || !endDate)) {
      return;
    }

    loadReport();
  }, [loadReport, period, startDate, endDate]);

  const exportCSV = () => {
    const rows = [
      ["Group Loan Report"],
      ["Report Period", period],
      ["Start Date", startDate || "All"],
      ["End Date", endDate || "All"],
      [],
      ["Metric", "Value"],
      ["Total Groups", summary.total_groups],
      ["Active Groups", summary.active_groups],
      ["Forming / Pending Groups", summary.forming_groups],
      ["Total Members", summary.total_members],
      ["Total Loan Disbursed", summary.total_disbursed],
      ["Total Amount Due", summary.total_due],
      ["Total Collection (All Time)", summary.total_collection],
      ["Collection (Selected Period)", summary.period_collection],
      ["Outstanding", summary.outstanding],
      ["Overdue", summary.overdue],
      ["Repayment Rate (%)", summary.repayment_rate],
      ["Collection Transactions", summary.collection_count],
      [],
      [
        "Group Name",
        "Group Code",
        "Status",
        "Members",
        "Total Due",
        "Total Collection",
        "Outstanding",
        "Overdue",
      ],
      ...groupReports.map((group) => [
        group.group_name,
        group.group_code,
        group.status,
        group.member_count,
        group.total_due,
        group.total_collection,
        group.outstanding,
        group.overdue,
      ]),
    ];

    const csv = rows
      .map((row) =>
        row
          .map((cell) => {
            const value = String(cell ?? "");
            return `"${value.replace(/"/g, '""')}"`;
          })
          .join(",")
      )
      .join("\n");

    const blob = new Blob(["\uFEFF" + csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `group-loan-report-${period}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);
  };

  const cards = [
    {
      label: "Total Groups",
      value: summary.total_groups,
      icon: "👥",
      color: "bg-blue-50 text-blue-700",
    },
    {
      label: "Active Groups",
      value: summary.active_groups,
      icon: "✓",
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Total Members",
      value: summary.total_members,
      icon: "🧑‍🤝‍🧑",
      color: "bg-indigo-50 text-indigo-700",
    },
    {
      label: "Loan Disbursed",
      value: money(summary.total_disbursed),
      icon: "💰",
      color: "bg-violet-50 text-violet-700",
    },
    {
      label: "Total Collection",
      value: money(summary.total_collection),
      icon: "📥",
      color: "bg-emerald-50 text-emerald-700",
    },
    {
      label: "Period Collection",
      value: money(summary.period_collection),
      icon: "📅",
      color: "bg-cyan-50 text-cyan-700",
    },
    {
      label: "Outstanding",
      value: money(summary.outstanding),
      icon: "📊",
      color: "bg-amber-50 text-amber-700",
    },
    {
      label: "Overdue",
      value: money(summary.overdue),
      icon: "⚠️",
      color: "bg-rose-50 text-rose-700",
    },
    {
      label: "Repayment Rate",
      value: `${Number(summary.repayment_rate || 0).toFixed(2)}%`,
      icon: "📈",
      color: "bg-teal-50 text-teal-700",
    },
  ];

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
            Group Loan Management
          </p>

          <h2 className="mt-1 text-2xl font-bold text-slate-900">
            Group Loan Reports
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Loan disbursement, collections, repayment and outstanding.
          </p>
        </div>

        <button
          type="button"
          onClick={exportCSV}
          disabled={loading}
          className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
        >
          ↓ Download CSV
        </button>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="font-bold text-slate-900">Report Period</h3>
            <p className="mt-1 text-xs text-slate-500">
              Select a period to view collection transactions.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              ["overall", "Overall"],
              ["monthly", "This Month"],
              ["weekly", "This Week"],
              ["custom", "Custom Date"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setPeriod(value)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                  period === value
                    ? "bg-blue-700 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {period === "custom" && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  From Date
                </label>
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  To Date
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex items-end">
                <button
                  type="button"
                  onClick={loadReport}
                  disabled={!startDate || !endDate || loading}
                  className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Apply Date Filter
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Summary Cards */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Financial Overview</h3>
            <p className="mt-1 text-xs text-slate-500">
              {period === "overall"
                ? "All-time loan and repayment figures"
                : period === "monthly"
                  ? "Current month collection figures"
                  : period === "weekly"
                    ? "Current week collection figures"
                    : "Selected date range figures"}
            </p>
          </div>

          {loading && (
            <span className="text-xs font-semibold text-blue-700">
              Loading...
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card) => (
            <div
              key={card.label}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">
                    {card.label}
                  </p>
                  <p className="mt-3 text-2xl font-bold text-slate-900">
                    {card.value}
                  </p>
                </div>

                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl text-xl ${card.color}`}
                >
                  {card.icon}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Group Summary */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-2 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Group-wise Report</h3>
            <p className="mt-1 text-xs text-slate-500">
              Member count, total due, collection and pending balances.
            </p>
          </div>

          <span className="w-fit rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
            {groupReports.length} Groups
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Loading group report...
          </div>
        ) : groupReports.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No group report data available.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-4">Group</th>
                  <th className="px-5 py-4">Members</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Total Due</th>
                  <th className="px-5 py-4">Collection</th>
                  <th className="px-5 py-4">Outstanding</th>
                  <th className="px-5 py-4">Overdue</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100">
                {groupReports.map((group) => (
                  <tr key={group.group_id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-800">
                        {group.group_name}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {group.group_code || `Group #${group.group_id}`}
                      </p>
                    </td>

                    <td className="px-5 py-4 font-semibold text-slate-700">
                      {group.member_count}
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold capitalize text-slate-700">
                        {group.status}
                      </span>
                    </td>

                    <td className="px-5 py-4 font-medium text-slate-700">
                      {money(group.total_due)}
                    </td>

                    <td className="px-5 py-4 font-semibold text-emerald-700">
                      {money(group.total_collection)}
                    </td>

                    <td className="px-5 py-4 font-semibold text-amber-700">
                      {money(group.outstanding)}
                    </td>

                    <td className="px-5 py-4 font-semibold text-rose-700">
                      {money(group.overdue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Configured Plans */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5">
          <h3 className="font-bold text-slate-900">Configured Plans</h3>
          <p className="mt-1 text-xs text-slate-500">
            Loan limits and repayment configuration.
          </p>
        </div>

        <div className="space-y-3 p-4">
          {plans.map((plan) => (
            <div
              key={plan.id}
              className="flex flex-col gap-3 rounded-xl border border-slate-100 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-slate-900">{plan.name}</p>

                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                      plan.is_active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {plan.is_active ? "Active" : "Inactive"}
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  {plan.min_members}–{plan.max_members} members
                  {" · "}
                  {plan.annual_interest_rate}% annual interest
                  {" · "}
                  {plan.tenure_months} months
                </p>
              </div>

              <div className="sm:text-right">
                <p className="text-lg font-bold text-slate-900">
                  {money(plan.max_group_loan_amount)}
                </p>
                <p className="text-xs text-slate-500">
                  Maximum group limit
                </p>
              </div>
            </div>
          ))}

          {plans.length === 0 && (
            <p className="py-6 text-center text-sm text-slate-500">
              No configured plans available.
            </p>
          )}
        </div>
      </section>

      {/* Calculation note */}
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
        <h4 className="text-sm font-bold text-blue-900">
          Report Calculation
        </h4>
        <p className="mt-1 text-sm leading-6 text-blue-800">
          Total Collection and Repayment Rate are calculated from member
          installment payments. Period Collection is calculated from
          collection transactions within the selected date range.
          Outstanding is the unpaid installment balance. Overdue is the
          unpaid balance of installments whose due date has passed.
        </p>
      </div>
    </div>
  );
}
