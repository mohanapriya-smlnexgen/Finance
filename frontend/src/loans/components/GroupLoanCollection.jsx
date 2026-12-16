import { useCallback, useEffect, useMemo, useState } from "react";
import { loanApi } from "../loanApi";
import {
  Search,
  RefreshCw,
  Wallet,
  Users,
  CalendarDays,
  AlertCircle,
  FileText,
  CheckCircle,
  Receipt,
  IndianRupee,
  ArrowLeft,
  Save,
} from "lucide-react";

const today = new Date().toISOString().slice(0, 10);
const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const numeric = (value) => Math.max(0, Number(value || 0));

function normalizeList(response) {
  if (Array.isArray(response)) return response;
  if (Array.isArray(response?.results)) return response.results;
  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.installments)) return response.installments;
  return [];
}

const applicationIdOf = (app) =>
  app?.id ?? app?.application_id ?? app?.pk ?? app?.loan_application_id ?? null;
const statusOf = (app) =>
  String(app?.status || app?.application_status || app?.loan_status || "")
    .toLowerCase()
    .replaceAll(" ", "_");
const groupIdOf = (app) =>
  typeof app?.group === "object" ? app.group?.id : app?.group ?? app?.group_id;
const groupNameOf = (app) =>
  (typeof app?.group === "object" && app.group?.name) ||
  app?.group_name || app?.group_details?.name || "Group";
const groupCodeOf = (app) =>
  (typeof app?.group === "object" && app.group?.group_code) ||
  app?.group_code || app?.group_details?.group_code || "—";

function StatusBadge({ status }) {
  const value = String(status || "pending").toLowerCase();
  const styles = {
    disbursed: "border-emerald-200 bg-emerald-50 text-emerald-700",
    active: "border-emerald-200 bg-emerald-50 text-emerald-700",
    paid: "border-emerald-200 bg-emerald-50 text-emerald-700",
    partial: "border-amber-200 bg-amber-50 text-amber-700",
    pending: "border-slate-200 bg-slate-100 text-slate-600",
    overdue: "border-red-200 bg-red-50 text-red-700",
    closed: "border-slate-200 bg-slate-100 text-slate-600",
  };
  return (
    <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold capitalize ${styles[value] || styles.pending}`}>
      {value.replaceAll("_", " ")}
    </span>
  );
}

function InfoCard({ label, value, icon: Icon }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
        {Icon ? <Icon size={15} /> : null}{label}
      </div>
      <div className="mt-2 text-lg font-extrabold text-slate-900">{value}</div>
    </div>
  );
}

export default function GroupLoanCollection({ groups = [], selectedGroup = null }) {
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [collectionData, setCollectionData] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [success, setSuccess] = useState("");
  const [selectedInstallment, setSelectedInstallment] = useState("all");
  const [amounts, setAmounts] = useState({});
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paymentDate, setPaymentDate] = useState(today);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");

  const loadApplications = useCallback(async (refresh = false) => {
    try {
      refresh ? setRefreshing(true) : setLoading(true);
      setError("");
      const response = await loanApi.getApplications();
      setApplications(normalizeList(response));
    } catch (err) {
      setError(err?.message || "Unable to load loan applications.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadApplications();
  }, [loadApplications]);

  const eligibleApplications = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return applications.filter((app) => {
      const isDisbursed = statusOf(app) === "disbursed";
      const belongsToGroup = !selectedGroup ||
        String(groupIdOf(app)) === String(selectedGroup.id);
      const searchable = `${applicationIdOf(app) || ""} ${groupNameOf(app)} ${groupCodeOf(app)} ${app.application_number || ""}`.toLowerCase();
      return isDisbursed && belongsToGroup && searchable.includes(needle);
    });
  }, [applications, search, selectedGroup]);

  const openApplication = useCallback(async (application) => {
    const id = applicationIdOf(application);
    if (!id) {
      setError("This loan application does not contain a valid application ID.");
      return;
    }
    setSelectedApplication(application);
    setCollectionData(null);
    setAmounts({});
    setPaymentError("");
    setSuccess("");
    setSelectedInstallment("all");
    setDetailsLoading(true);
    try {
      const response = await loanApi.getCollections(id);
      setCollectionData(response || {});
      const rows = normalizeList(response?.member_installments);
      const outstandingRows = rows
        .filter((row) => numeric(row.balance_due) > 0)
        .sort((a, b) => Number(a.installment_number || 0) - Number(b.installment_number || 0));
      const firstOutstanding = outstandingRows[0];
      const firstInstallmentKey = firstOutstanding
        ? String(firstOutstanding.installment ?? firstOutstanding.installment_number)
        : "all";
      const defaults = {};
      rows.forEach((row) => {
        const rowInstallmentKey = String(row.installment ?? row.installment_number);
        // Start with the earliest unpaid EMI only. Future EMIs are not preselected.
        defaults[row.id] = firstOutstanding && rowInstallmentKey === firstInstallmentKey
          ? numeric(row.balance_due).toFixed(2)
          : "0.00";
      });
      setSelectedInstallment(firstInstallmentKey);
      setAmounts(defaults);
    } catch (err) {
      setPaymentError(err?.message || "Unable to load member-wise EMI details.");
    } finally {
      setDetailsLoading(false);
    }
  }, []);

  // When Collect is clicked on a group, automatically open its only disbursed loan.
  useEffect(() => {
    if (!selectedGroup || loading || selectedApplication) return;
    if (eligibleApplications.length === 1) openApplication(eligibleApplications[0]);
  }, [selectedGroup, loading, eligibleApplications, selectedApplication, openApplication]);

  const memberRows = useMemo(
    () => normalizeList(collectionData?.member_installments),
    [collectionData]
  );
  const installmentOptions = useMemo(() => {
    const map = new Map();
    memberRows.forEach((row) => {
      const key = String(row.installment ?? row.installment_number);
      if (!map.has(key)) {
        map.set(key, {
          value: key,
          label: `EMI ${row.installment_number ?? key}`,
          dueDate: row.due_date,
        });
      }
    });
    return [...map.values()];
  }, [memberRows]);

  const visibleRows = useMemo(() => {
    const rows = memberRows.filter((row) => numeric(row.balance_due) > 0);
    if (selectedInstallment === "all") return rows;
    return rows.filter((row) => String(row.installment ?? row.installment_number) === selectedInstallment);
  }, [memberRows, selectedInstallment]);

  const enteredAllocations = useMemo(() => {
    return visibleRows.map((row) => ({
      member_installment: row.id,
      amount: numeric(amounts[row.id]),
      balance: numeric(row.balance_due),
    })).filter((item) => item.amount > 0);
  }, [visibleRows, amounts]);
  const totalCollection = enteredAllocations.reduce((sum, item) => sum + item.amount, 0);
  const totalOutstanding = visibleRows.reduce((sum, row) => sum + numeric(row.balance_due), 0);
  const totalPaid = memberRows.reduce((sum, row) => sum + numeric(row.paid_amount), 0);
  const totalDue = memberRows.reduce((sum, row) => sum + numeric(row.total_due), 0);

  const updateAmount = (row, value) => {
    const cleaned = value === "" ? "" : value.replace(/[^0-9.]/g, "");
    setAmounts((current) => ({ ...current, [row.id]: cleaned }));
    setPaymentError("");
  };

  const fillFullBalance = () => {
    const next = { ...amounts };
    visibleRows.forEach((row) => { next[row.id] = numeric(row.balance_due).toFixed(2); });
    setAmounts(next);
  };

  const clearAmounts = () => {
    const next = { ...amounts };
    visibleRows.forEach((row) => { next[row.id] = "0.00"; });
    setAmounts(next);
  };

  const submitCollection = async (event) => {
    event.preventDefault();
    setPaymentError("");
    setSuccess("");
    if (!selectedApplication || !applicationIdOf(selectedApplication)) {
      setPaymentError("Select a valid loan application first.");
      return;
    }
    if (!enteredAllocations.length || totalCollection <= 0) {
      setPaymentError("Enter a payment amount for at least one member.");
      return;
    }
    const invalid = enteredAllocations.find((item) => item.amount > item.balance);
    if (invalid) {
      setPaymentError("A member payment cannot be greater than that member's outstanding balance.");
      return;
    }
    const payload = {
      amount: totalCollection.toFixed(2),
      payment_method: paymentMethod,
      payment_date: paymentDate,
      reference: reference.trim(),
      notes: notes.trim(),
      allocations: enteredAllocations.map(({ member_installment, amount }) => ({
        member_installment,
        amount: amount.toFixed(2),
      })),
    };
    try {
      setSaving(true);
      const response = await loanApi.createCollection(applicationIdOf(selectedApplication), payload);
      setSuccess(`${response?.detail || "Collection saved successfully."}${response?.receipt?.receipt_number ? ` Receipt: ${response.receipt.receipt_number}` : ""}`);
      setReference("");
      setNotes("");
      await openApplication(selectedApplication);
      await loadApplications(true);
    } catch (err) {
      setPaymentError(err?.message || "Unable to save collection. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const goBackToApplications = () => {
    setSelectedApplication(null);
    setCollectionData(null);
    setAmounts({});
    setPaymentError("");
    setSuccess("");
  };

  if (loading) {
    return <div className="flex min-h-[280px] items-center justify-center rounded-2xl bg-white"><div className="text-sm font-semibold text-slate-500">Loading disbursed group loans…</div></div>;
  }

  return (
    <div className="space-y-5">
      {!selectedApplication ? (
        <>
          <div className="flex flex-col justify-between gap-3 rounded-2xl bg-gradient-to-r from-slate-950 via-blue-950 to-blue-800 p-5 text-white sm:flex-row sm:items-center sm:p-6">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[.18em] text-blue-200">Group loan repayments</p>
              <h2 className="mt-2 text-xl font-extrabold sm:text-2xl">Select a disbursed loan</h2>
              <p className="mt-1 text-sm text-blue-100">Choose the loan to collect EMI payments member by member.</p>
              {selectedGroup && <p className="mt-2 text-xs font-bold text-white">Group: {selectedGroup.name} · {selectedGroup.group_code || ""}</p>}
            </div>
            <button type="button" onClick={() => loadApplications(true)} disabled={refreshing} className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-bold hover:bg-white/20 disabled:opacity-50">
              <RefreshCw size={16} className={refreshing ? "animate-spin" : ""}/> Refresh loans
            </button>
          </div>
          {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}
          <div className="relative">
            <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by group, code or application ID" className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"/>
          </div>
          {eligibleApplications.length ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Application</th><th className="px-4 py-3">Group</th><th className="px-4 py-3">Members</th><th className="px-4 py-3">Approved loan</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Action</th></tr></thead>
                  <tbody className="divide-y divide-slate-100">{eligibleApplications.map((app) => {
                    const id = applicationIdOf(app);
                    return <tr key={id} className="hover:bg-slate-50"><td className="px-4 py-4 font-extrabold text-blue-700">#{id}</td><td className="px-4 py-4"><div className="font-bold text-slate-800">{groupNameOf(app)}</div><div className="text-xs text-slate-500">{groupCodeOf(app)}</div></td><td className="px-4 py-4">{app.member_count ?? "—"}</td><td className="px-4 py-4 font-bold">{money(app.approved_total ?? app.loan_amount ?? app.amount)}</td><td className="px-4 py-4"><StatusBadge status={statusOf(app)}/></td><td className="px-4 py-4"><button type="button" onClick={() => openApplication(app)} className="rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800">Open collection</button></td></tr>;
                  })}</tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center"><FileText className="mx-auto text-slate-400" size={30}/><h3 className="mt-3 font-bold text-slate-800">No disbursed loans available</h3><p className="mt-1 text-sm text-slate-500">Only loans with Disbursed status can receive collections. Check loan processing and disbursement first.</p></div>
          )}
        </>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button type="button" onClick={goBackToApplications} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"><ArrowLeft size={16}/> Back to loans</button>
            <button type="button" onClick={() => openApplication(selectedApplication)} disabled={detailsLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"><RefreshCw size={15} className={detailsLoading ? "animate-spin" : ""}/> Refresh loan</button>
          </div>
          <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-blue-950 to-blue-800 p-5 text-white sm:p-6">
            <p className="text-[10px] font-bold uppercase tracking-[.18em] text-blue-200">Member-wise EMI collection</p>
            <h2 className="mt-2 text-xl font-extrabold">{collectionData?.group_name || getGroupNameSafe(selectedApplication)}</h2>
            <p className="mt-1 text-xs text-blue-100">Application #{applicationIdOf(selectedApplication)} · {groupCodeOf(selectedApplication)}</p>
            <div className="mt-4"><StatusBadge status={collectionData?.loan_status || statusOf(selectedApplication)}/></div>
          </div>
          {paymentError && <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={17} className="shrink-0"/>{paymentError}</div>}
          {success && <div className="flex gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"><CheckCircle size={17} className="shrink-0"/>{success}</div>}
          {detailsLoading ? <div className="rounded-xl bg-white p-10 text-center text-sm text-slate-500">Loading EMI schedule and member balances…</div> : collectionData ? (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <InfoCard label="Total member EMI due" value={money(totalDue)} icon={Wallet}/>
                <InfoCard label="Total collected" value={money(totalPaid)} icon={CheckCircle}/>
                <InfoCard label="Outstanding balance" value={money(Math.max(0, totalDue - totalPaid))} icon={IndianRupee}/>
              </div>
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div><h3 className="font-extrabold text-slate-900">Member EMI balances</h3><p className="mt-1 text-xs text-slate-500">Enter the amount received from each member. Partial payments are supported.</p></div>
                  <div className="flex flex-wrap gap-2"><select value={selectedInstallment} onChange={(e) => setSelectedInstallment(e.target.value)} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"><option value="all">All outstanding EMIs</option>{installmentOptions.map((item) => <option key={item.value} value={item.value}>{item.label} · {item.dueDate || ""}</option>)}</select><button type="button" onClick={fillFullBalance} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">Fill full balance</button><button type="button" onClick={clearAmounts} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600">Clear</button></div>
                </div>
                {visibleRows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Member</th><th className="px-4 py-3">EMI / Due date</th><th className="px-4 py-3">EMI amount</th><th className="px-4 py-3">Paid</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Collect now</th><th className="px-4 py-3">Status</th></tr></thead><tbody className="divide-y divide-slate-100">{visibleRows.map((row) => <tr key={row.id} className="hover:bg-slate-50"><td className="px-4 py-3"><div className="font-bold text-slate-800">{row.customer_name || `Member #${row.customer_id || row.membership}`}</div><div className="text-xs text-slate-500">{row.mobile_number || "—"} · ID {row.customer_id || "—"}</div></td><td className="px-4 py-3"><div className="font-semibold">EMI {row.installment_number}</div><div className="text-xs text-slate-500">{row.due_date || "—"}</div></td><td className="px-4 py-3">{money(row.total_due)}</td><td className="px-4 py-3">{money(row.paid_amount)}</td><td className="px-4 py-3 font-bold text-amber-700">{money(row.balance_due)}</td><td className="px-4 py-3"><div className="relative max-w-[155px]"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">₹</span><input type="number" min="0" max={row.balance_due} step="0.01" value={amounts[row.id] ?? "0.00"} onChange={(e) => updateAmount(row, e.target.value)} className="w-full rounded-lg border border-slate-200 py-2 pl-7 pr-2 text-sm font-bold outline-none focus:border-blue-500"/></div></td><td className="px-4 py-3"><StatusBadge status={row.status}/></td></tr>)}</tbody></table></div> : <div className="p-8 text-center text-sm text-slate-500">No outstanding member installments for this selection.</div>}
              </section>
              <form onSubmit={submitCollection} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between"><div><h3 className="font-extrabold text-slate-900">Payment details</h3><p className="text-xs text-slate-500">The total amount is calculated from the member-wise allocations.</p></div><div className="rounded-xl bg-blue-50 px-4 py-3 text-right"><p className="text-[10px] font-bold uppercase tracking-wide text-blue-700">Total to collect</p><p className="text-xl font-extrabold text-blue-900">{money(totalCollection)}</p></div></div>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="text-xs font-bold text-slate-600">Payment method<select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="cash">Cash</option><option value="upi">UPI</option><option value="bank">Bank Transfer</option><option value="other">Other</option></select></label>
                  <label className="text-xs font-bold text-slate-600">Payment date<input type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"/></label>
                  <label className="text-xs font-bold text-slate-600">Transaction reference<input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} placeholder="UPI / bank reference" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"/></label>
                  <label className="text-xs font-bold text-slate-600">Notes<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes" className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm"/></label>
                </div>
                <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between"><p className="text-xs text-slate-500">{enteredAllocations.length} member payment(s) · Outstanding in view: {money(totalOutstanding)}</p><button type="submit" disabled={saving || detailsLoading || totalCollection <= 0 || !enteredAllocations.length} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"><Save size={17}/>{saving ? "Saving collection…" : `Save collection · ${money(totalCollection)}`}</button></div>
              </form>
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="border-b border-slate-100 p-4"><h3 className="font-extrabold text-slate-900">Previous collections</h3></div>{normalizeList(collectionData?.collections).length ? <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-slate-50 text-[10px] uppercase text-slate-500"><tr><th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Method</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Member allocations</th></tr></thead><tbody className="divide-y divide-slate-100">{normalizeList(collectionData.collections).map((item) => <tr key={item.id}><td className="px-4 py-3 font-bold text-blue-700">{item.receipt_number || `#${item.id}`}</td><td className="px-4 py-3">{item.payment_date || "—"}</td><td className="px-4 py-3 capitalize">{item.payment_method || "—"}</td><td className="px-4 py-3 font-bold">{money(item.amount)}</td><td className="px-4 py-3">{normalizeList(item.allocations).map((a) => `${a.customer_name || "Member"}: ${money(a.amount)}`).join(" · ") || "—"}</td></tr>)}</tbody></table></div> : <p className="p-6 text-sm text-slate-500">No collection has been recorded for this loan yet.</p>}</section>
            </>
          ) : <div className="rounded-xl bg-white p-8 text-center text-sm text-slate-500">Collection details are not available. Try refreshing the loan.</div>}
        </>
      )}
    </div>
  );
}

function getGroupNameSafe(application) {
  return groupNameOf(application);
}
