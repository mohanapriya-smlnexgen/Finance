import { useCallback, useEffect, useRef, useState } from "react";
import { loanApi } from "../loanApi";

import GroupLoanStats from "../components/GroupLoanStats";
import GroupLoanPlanForm from "../components/GroupLoanPlanForm";
import GroupLoanPlanList from "../components/GroupLoanPlanList";
import GroupCreateForm from "../components/GroupCreateForm";
import GroupMemberManager from "../components/GroupMemberManager";
import GroupLoanReports from "../components/GroupLoanReports";
import GroupLoanCollection from "../components/GroupLoanCollection";
import KYCVerification from "../../customer/components/KYCVerification";
import GroupKYCVerification from "../../customer/components/GroupKYCVerification";
import GroupLoanWorkflow from "../components/GroupLoanWorkflow";

/* =========================================================
   HELPERS
========================================================= */

function normalizeList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function getGroupName(application) {
  const group =
    application?.group && typeof application.group === "object"
      ? application.group
      : null;

  return (
    application?.group_name ||
    group?.name ||
    (typeof application?.group === "string" ||
    typeof application?.group === "number"
      ? application.group
      : null) ||
    "—"
  );
}

function formatMoney(value) {
  const amount = Number(value);
  return `₹${(Number.isFinite(amount) ? amount : 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN");
}

function getLoanStatus(item) {
  return (
    item?.loan_process_status ||
    item?.process_status ||
    item?.loan_status ||
    item?.status ||
    "not_started"
  );
}

/* =========================================================
   SHARED UI
========================================================= */

function LoadingState() {
  return (
    <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 py-12 shadow-sm">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-700" />
      <h3 className="mt-4 text-sm font-bold text-slate-800">
        Loading group loan data
      </h3>
      <p className="mt-2 text-center text-xs text-slate-500">
        Fetching plans, groups and applications.
      </p>
    </div>
  );
}

function ErrorState({ error, onRetry }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm sm:p-7">
      <h3 className="font-bold text-slate-900">
        Some dashboard data could not be loaded
      </h3>
      <p className="mt-2 whitespace-pre-line break-words text-sm text-red-600">
        {error}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800"
      >
        Try Again
      </button>
    </div>
  );
}

function StatusBadge({ status, type = "loan" }) {
  const normalized = String(status || (type === "group" ? "forming" : "not_started"))
    .toLowerCase()
    .replaceAll(" ", "_");

  const groupStyles = {
    active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    forming: "bg-amber-50 text-amber-700 ring-amber-200",
    pending: "bg-blue-50 text-blue-700 ring-blue-200",
    closed: "bg-slate-100 text-slate-600 ring-slate-200",
    inactive: "bg-slate-100 text-slate-600 ring-slate-200",
  };

  const loanStyles = {
    not_started: "bg-slate-100 text-slate-600 ring-slate-200",
    applied: "bg-blue-50 text-blue-700 ring-blue-200",
    submitted: "bg-blue-50 text-blue-700 ring-blue-200",
    under_review: "bg-amber-50 text-amber-700 ring-amber-200",
    pending: "bg-amber-50 text-amber-700 ring-amber-200",
    approved: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    disbursed: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    closed: "bg-slate-100 text-slate-600 ring-slate-200",
    rejected: "bg-red-50 text-red-700 ring-red-200",
  };

  const styles = type === "group" ? groupStyles : loanStyles;

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-extrabold tracking-wide ring-1 ring-inset ${
        styles[normalized] || "bg-slate-100 text-slate-600 ring-slate-200"
      }`}
    >
      {normalized.replaceAll("_", " ").toUpperCase()}
    </span>
  );
}

/* =========================================================
   MAIN COMPONENT
========================================================= */

export default function GroupLoanManagement() {
  const [activeModal, setActiveModal] = useState(null);
  const [selectedCollectionGroup, setSelectedCollectionGroup] = useState(null);

  const [plans, setPlans] = useState([]);
  const [groups, setGroups] = useState([]);
  const [applications, setApplications] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [applicationsError, setApplicationsError] = useState("");

  const [editingPlan, setEditingPlan] = useState(null);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [showGroupForm, setShowGroupForm] = useState(false);

  const [viewingGroup, setViewingGroup] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState("");

  const requestIdRef = useRef(0);
  const memberRequestIdRef = useRef(0);

  /* =======================================================
     PARALLEL DASHBOARD LOADING
     Existing content remains visible during refresh.
  ======================================================= */

  const loadData = useCallback(async (showInitialLoader = false) => {
    const requestId = ++requestIdRef.current;

    if (showInitialLoader) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    setError("");
    setApplicationsError("");

    const [planResult, groupResult, applicationResult] =
      await Promise.allSettled([
        loanApi.getPlans(),
        loanApi.getGroups(),
        loanApi.getApplications(),
      ]);

    if (requestId !== requestIdRef.current) return;

    const dashboardErrors = [];

    if (planResult.status === "fulfilled") {
      setPlans(normalizeList(planResult.value));
    } else {
      dashboardErrors.push(
        `Plans: ${planResult.reason?.message || "Unable to load plans."}`
      );
    }

    if (groupResult.status === "fulfilled") {
      setGroups(normalizeList(groupResult.value));
    } else {
      dashboardErrors.push(
        `Groups: ${groupResult.reason?.message || "Unable to load groups."}`
      );
    }

    if (applicationResult.status === "fulfilled") {
      setApplications(normalizeList(applicationResult.value));
    } else {
      setApplicationsError(
        applicationResult.reason?.message ||
          "Unable to load loan applications."
      );
    }

    setError(dashboardErrors.join("\n"));
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadData(true);
    return () => {
      requestIdRef.current += 1;
      memberRequestIdRef.current += 1;
    };
  }, [loadData]);

  /* =======================================================
     MODAL AND SAVE HANDLERS
  ======================================================= */

  const closeActiveModal = () => {
    setActiveModal(null);
    setShowPlanForm(false);
    setEditingPlan(null);
    setShowGroupForm(false);
    setSelectedCollectionGroup(null);
  };

  const savedPlan = async () => {
    setShowPlanForm(false);
    setEditingPlan(null);
    await loadData(false);
  };

  const savedGroup = async () => {
    setShowGroupForm(false);
    await loadData(false);
  };

  const openPlanCreate = () => {
    setEditingPlan(null);
    setShowPlanForm(true);
    setActiveModal("plans");
  };

  const openPlanEdit = (plan) => {
    setEditingPlan(plan);
    setShowPlanForm(true);
    setActiveModal("plans");
  };

  /* =======================================================
     GROUP DETAILS
  ======================================================= */

  const openGroupView = async (group) => {
    const requestId = ++memberRequestIdRef.current;

    setViewingGroup(group);
    setGroupMembers([]);
    setMembersError("");
    setMembersLoading(true);

    try {
      const response = await loanApi.getMembers(group.id);
      if (requestId === memberRequestIdRef.current) {
        setGroupMembers(normalizeList(response));
      }
    } catch (err) {
      if (requestId === memberRequestIdRef.current) {
        setMembersError(
          err.message || "Unable to load members for this group."
        );
      }
    } finally {
      if (requestId === memberRequestIdRef.current) {
        setMembersLoading(false);
      }
    }
  };

  const closeGroupView = () => {
    memberRequestIdRef.current += 1;
    setViewingGroup(null);
    setGroupMembers([]);
    setMembersError("");
    setMembersLoading(false);
  };

  const goToCollectPayments = (group) => {
    closeGroupView();
    setSelectedCollectionGroup(group || null);
    setActiveModal("loan-collections");
  };

  const renderGroupDetail = () => {
    if (!viewingGroup) return null;

    const group = viewingGroup;
    const planName =
      group.plan_name ||
      (typeof group.plan === "object" ? group.plan?.name : group.plan) ||
      "—";

    const details = [
      ["Group Name", group.name],
      ["Group Code", group.group_code],
      [
        "Contact Number",
        group.contact_number || group.phone || group.mobile,
      ],
      ["Loan Plan", planName],
      [
        "Active Members",
        group.active_member_count ??
          group.member_count ??
          groupMembers.length,
      ],
      ["Group Leader", group.leader_name || group.leader?.name],
      ["Created Date", formatDate(group.created_at)],
    ];

    return (
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-5"
        onClick={closeGroupView}
        role="presentation"
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-labelledby="group-details-title"
          className="flex h-[94dvh] max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
                Group Information
              </p>
              <h2
                id="group-details-title"
                className="mt-1 truncate text-lg font-extrabold text-slate-900 sm:text-xl"
              >
                {group.name || "Unnamed Group"}
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Code: {group.group_code || "—"} · ID: #{group.id}
              </p>
            </div>
            <button
              type="button"
              onClick={closeGroupView}
              aria-label="Close group details"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-2xl text-slate-600 hover:bg-slate-100"
            >
              ×
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <section>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Group Details
                </h3>
                <StatusBadge status={group.status} type="group" />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {details.map(([label, value]) => (
                  <div
                    key={label}
                    className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      {label}
                    </p>
                    <p className="mt-2 break-words text-sm font-bold text-slate-900">
                      {value === null || value === undefined || value === ""
                        ? "—"
                        : String(value)}
                    </p>
                  </div>
                ))}
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:col-span-2 sm:p-4 lg:col-span-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    Loan Process Status
                  </p>
                  <div className="mt-2">
                    <StatusBadge status={getLoanStatus(group)} />
                  </div>
                </div>
              </div>
            </section>

            <section className="mt-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Group Members
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Members associated with this borrower group.
                  </p>
                </div>
                <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                  {groupMembers.length} loaded
                </span>
              </div>

              {membersLoading ? (
                <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-200 py-10">
                  <div className="h-7 w-7 animate-spin rounded-full border-4 border-blue-100 border-t-blue-700" />
                  <span className="text-sm text-slate-500">
                    Loading members...
                  </span>
                </div>
              ) : membersError ? (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                  <p>{membersError}</p>
                  <button
                    type="button"
                    onClick={() => openGroupView(group)}
                    className="mt-3 font-bold underline"
                  >
                    Retry
                  </button>
                </div>
              ) : groupMembers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center">
                  <p className="text-sm font-bold text-slate-700">
                    No members found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    No member records were returned for this group.
                  </p>
                </div>
              ) : (
                <div className="w-full overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-slate-50">
                      <tr>
                        {[
                          "S.No",
                          "Member",
                          "Mobile",
                          "Customer ID",
                          "Role",
                          "Status",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="whitespace-nowrap px-3 py-3 text-[10px] font-extrabold uppercase tracking-wide text-slate-500 sm:px-4"
                          >
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {groupMembers.map((member, index) => {
                        const customer =
                          member.customer &&
                          typeof member.customer === "object"
                            ? member.customer
                            : null;
                        const customerId =
                          customer?.id ??
                          member.customer_id ??
                          member.customer ??
                          "—";
                        const name =
                          member.customer_name ||
                          member.name ||
                          customer?.name ||
                          customer?.full_name ||
                          "—";
                        const mobile =
                          member.mobile_number ||
                          customer?.mobile_number ||
                          customer?.phone_number ||
                          "—";

                        return (
                          <tr key={member.id || customerId || index}>
                            <td className="px-3 py-3 text-xs text-slate-500 sm:px-4">
                              {index + 1}
                            </td>
                            <td className="px-3 py-3 sm:px-4">
                              <p className="font-bold text-slate-900">
                                {name}
                              </p>
                              {(member.email || customer?.email) && (
                                <p className="mt-1 text-xs text-slate-500">
                                  {member.email || customer.email}
                                </p>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 text-slate-600 sm:px-4">
                              {mobile}
                            </td>
                            <td className="px-3 py-3 text-slate-600 sm:px-4">
                              {customerId}
                            </td>
                            <td className="px-3 py-3 sm:px-4">
                              {member.is_leader ? (
                                <span className="whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-extrabold text-blue-700">
                                  GROUP LEADER
                                </span>
                              ) : (
                                <span className="text-xs text-slate-600">
                                  Member
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-3 sm:px-4">
                              <span
                                className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
                                  member.is_active
                                    ? "bg-emerald-50 text-emerald-700"
                                    : "bg-red-50 text-red-700"
                                }`}
                              >
                                {member.is_active ? "ACTIVE" : "INACTIVE"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          <footer className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-6">
            <button
              type="button"
              onClick={closeGroupView}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => goToCollectPayments(group)}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Collect Payments
            </button>
          </footer>
        </section>
      </div>
    );
  };

  /* =======================================================
     RESPONSIVE GROUP TABLE
     Table remains a table at mobile, tablet and desktop sizes.
  ======================================================= */

  const renderGroups = () => (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
            Group Management
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-slate-900 sm:text-xl">
            Registered Groups
          </h2>
          <p className="mt-1 text-xs leading-5 text-slate-500 sm:text-sm">
            Review borrower groups, membership and loan progress.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setShowGroupForm(true);
            setActiveModal("groups");
          }}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800 sm:w-auto"
        >
          <span className="text-xl leading-none">+</span>
          Create Group
        </button>
      </div>

      {groups.length === 0 ? (
        <div className="px-5 py-14 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-2xl text-blue-700">
            ♧
          </div>
          <h3 className="mt-4 font-bold text-slate-800">No groups found</h3>
          <p className="mt-1 text-sm text-slate-500">
            Create your first borrower group to get started.
          </p>
        </div>
      ) : (
        <>
          <div className="px-4 py-2 sm:hidden">
            <p className="text-[10px] text-slate-400">
              Swipe left or right to view all table columns →
            </p>
          </div>
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    "Group",
                    "Group Code",
                    "Contact",
                    "Loan Plan",
                    "Members",
                    "Group Status",
                    "Loan Status",
                    "Actions",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap border-b border-slate-200 px-4 py-4 text-[10px] font-extrabold uppercase tracking-wider text-slate-500"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groups.map((group) => (
                  <tr
                    key={group.id}
                    className="transition hover:bg-blue-50/40"
                  >
                    <td className="px-4 py-4">
                      <p className="whitespace-nowrap font-bold text-slate-900">
                        {group.name || "Unnamed Group"}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        ID: #{group.id}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                      {group.group_code || "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                      {group.contact_number ||
                        group.phone ||
                        group.mobile ||
                        "—"}
                    </td>
                    <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                      {group.plan_name ||
                        (typeof group.plan === "object"
                          ? group.plan?.name
                          : group.plan) ||
                        "—"}
                    </td>
                    <td className="px-4 py-4">
                      <span className="rounded-lg bg-blue-50 px-3 py-1.5 font-bold text-blue-700">
                        {group.active_member_count ??
                          group.member_count ??
                          0}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={group.status} type="group" />
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={getLoanStatus(group)} />
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openGroupView(group)}
                          className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          View
                        </button>
                        <button
                          type="button"
                          onClick={() => goToCollectPayments(group)}
                          className="whitespace-nowrap rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 hover:bg-emerald-100"
                        >
                          Collect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-6">
        <span className="text-xs font-medium text-slate-500">
          Total registered groups
        </span>
        <span className="rounded-lg bg-white px-3 py-1.5 text-sm font-extrabold text-slate-800 shadow-sm">
          {groups.length}
        </span>
      </div>

      {renderGroupDetail()}
    </section>
  );

  /* =======================================================
     RESPONSIVE LOAN APPLICATIONS TABLE
  ======================================================= */

  const renderApplications = () => (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-2 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
            Loan Management
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-slate-900 sm:text-xl">
            Group Loan Applications
          </h2>
          <p className="mt-1 text-xs text-slate-500 sm:text-sm">
            Track submitted applications, requested amounts and approval status.
          </p>
        </div>
        <span className="w-fit rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
          {applications.length} Applications
        </span>
      </div>

      {applicationsError ? (
        <div className="m-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <p>{applicationsError}</p>
          <button
            type="button"
            onClick={() => loadData(false)}
            className="mt-2 font-bold underline"
          >
            Retry loading applications
          </button>
        </div>
      ) : applications.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="font-bold text-slate-700">
            No loan applications found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Submitted group loan applications will appear here.
          </p>
        </div>
      ) : (
        <>
          <div className="px-4 py-2 sm:hidden">
            <p className="text-[10px] text-slate-400">
              Swipe left or right to view all table columns →
            </p>
          </div>
          <div className="w-full overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[920px] text-left text-sm">
              <thead className="bg-slate-50">
                <tr>
                  {[
                    "Application",
                    "Group",
                    "Requested Amount",
                    "Approved Amount",
                    "Application Date",
                    "Status",
                    "Action",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap border-b border-slate-200 px-4 py-4 text-[10px] font-extrabold uppercase tracking-wider text-slate-500"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {applications.map((application) => {
                  const requestedAmount =
                    application.requested_amount ??
                    application.loan_amount ??
                    application.amount ??
                    0;
                  const approvedAmount =
                    application.approved_amount ??
                    application.sanctioned_amount ??
                    0;
                  const status =
                    application.status ||
                    application.application_status ||
                    "applied";

                  return (
                    <tr
                      key={application.id}
                      className="transition hover:bg-blue-50/40"
                    >
                      <td className="whitespace-nowrap px-4 py-4">
                        <p className="font-bold text-slate-900">
                          {application.application_number ||
                            application.application_code ||
                            `APP-${application.id}`}
                        </p>
                        <p className="mt-1 text-xs text-slate-400">
                          ID: #{application.id}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-medium text-slate-700">
                        {getGroupName(application)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-bold text-slate-800">
                        {formatMoney(requestedAmount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 font-bold text-emerald-700">
                        {formatMoney(approvedAmount)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-slate-600">
                        {formatDate(
                          application.application_date ||
                            application.created_at
                        )}
                      </td>
                      <td className="px-4 py-4">
                        <StatusBadge status={status} />
                      </td>
                      <td className="px-4 py-4">
                        <button
                          type="button"
                          onClick={() => setActiveModal("loan-processing")}
                          className="whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <div className="border-t border-slate-100 bg-slate-50 px-4 py-3">
        <p className="text-xs text-slate-500">
          Showing {applications.length} applications
        </p>
      </div>
    </section>
  );

  /* =======================================================
     QUICK ACTIONS
  ======================================================= */

  const renderQuickActions = () => {
    const actions = [
      {
        id: "plans",
        label: "Loan Plans",
        icon: "▤",
        detail: "Create and manage schemes",
      },
      {
        id: "groups",
        label: "Create Group",
        icon: "♧",
        detail: "Register borrower groups",
      },
      {
        id: "members",
        label: "Members",
        icon: "♙",
        detail: "Manage group members",
      },
      {
        id: "kyc",
        label: "KYC Verification",
        icon: "✓",
        detail: "Review customer documents",
      },
      {
        id: "loan-processing",
        label: "Loan Processing",
        icon: "₹",
        detail: "Review, approve and disburse",
      },
      {
        id: "loan-collections",
        label: "Collections",
        icon: "⇄",
        detail: "Record repayments",
      },
      {
        id: "reports",
        label: "Reports",
        icon: "▥",
        detail: "View loan reports",
      },
    ];

    return (
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <div className="mb-4">
          <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
            Quick Actions
          </p>
          <h2 className="mt-1 text-lg font-extrabold text-slate-900">
            Group Loan Operations
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Open an operation without leaving this Overview page.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {actions.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === "groups") {
                  setShowGroupForm(true);
                }
                if (item.id === "loan-collections") {
                  setSelectedCollectionGroup(null);
                }
                setActiveModal(item.id);
              }}
              className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3 text-left transition hover:border-blue-300 hover:bg-blue-50 active:scale-[0.99] sm:p-4"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-lg font-bold text-blue-700 shadow-sm">
                {item.icon}
              </span>
              <span className="mt-3 block break-words text-xs font-extrabold text-slate-800 sm:text-sm">
                {item.label}
              </span>
              <span className="mt-1 hidden text-[11px] leading-4 text-slate-500 sm:block">
                {item.detail}
              </span>
            </button>
          ))}
        </div>
      </section>
    );
  };

  /* =======================================================
     PAGE CONTENT
  ======================================================= */

  const renderContent = () => {
    if (loading) return <LoadingState />;
    if (error && plans.length === 0 && groups.length === 0) {
      return <ErrorState error={error} onRetry={() => loadData(true)} />;
    }

    return (
      <div className="space-y-5 sm:space-y-6">
        {error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            {error}
          </div>
        )}

        <GroupLoanStats
          plans={plans}
          groups={groups}
          loading={refreshing}
        />

        {renderQuickActions()}

        <GroupLoanPlanList
          plans={plans.slice(0, 5)}
          onCreate={openPlanCreate}
          onEdit={openPlanEdit}
        />

        {renderGroups()}

        {renderApplications()}
      </div>
    );
  };

  /* =======================================================
     WORKFLOW MODALS
  ======================================================= */

  const renderWorkflowModal = () => {
    if (!activeModal) return null;

    let title = "";
    let content = null;

    if (activeModal === "plans") {
      title = showPlanForm
        ? editingPlan
          ? "Edit Loan Plan"
          : "Create Loan Plan"
        : "Loan Plans";

      content = showPlanForm ? (
        <GroupLoanPlanForm
          editingPlan={editingPlan}
          onSaved={async () => {
            await savedPlan();
            setActiveModal(null);
          }}
          onCancel={closeActiveModal}
        />
      ) : (
        <GroupLoanPlanList
          plans={plans}
          onCreate={openPlanCreate}
          onEdit={openPlanEdit}
        />
      );
    } else if (activeModal === "groups") {
      title = "Create Group";
      content = (
        <GroupCreateForm
          plans={plans}
          onSaved={async () => {
            await savedGroup();
            setActiveModal(null);
          }}
          onCancel={closeActiveModal}
        />
      );
    } else if (activeModal === "members") {
      title = "Group Members";
      content = <GroupMemberManager groups={groups} />;
    } else if (activeModal === "kyc") {
      title = "KYC Verification";
      content = (
        <div className="space-y-5">
          <KYCVerification />
          <GroupKYCVerification groups={groups} />
        </div>
      );
    } else if (activeModal === "loan-processing") {
      title = "Loan Processing";
      content = <GroupLoanWorkflow groups={groups} />;
    } else if (activeModal === "loan-collections") {
      title = "Loan Collections & Repayments";
      content = (
        <GroupLoanCollection
          groups={groups}
          selectedGroup={selectedCollectionGroup}
        />
      );
    } else if (activeModal === "reports") {
      title = "Group Loan Reports";
      content = <GroupLoanReports groups={groups} plans={plans} />;
    }

    if (!content) return null;

    return (
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-2 backdrop-blur-sm sm:p-5"
        onClick={closeActiveModal}
        role="presentation"
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="flex h-[94dvh] max-h-[94dvh] w-full max-w-[1500px] flex-col overflow-hidden rounded-2xl bg-slate-50 shadow-2xl sm:h-auto sm:max-h-[94vh]"
          onClick={(event) => event.stopPropagation()}
        >
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
                Group Lending
              </p>
              <h2 className="mt-1 truncate text-base font-extrabold text-slate-900 sm:text-lg">
                {title}
              </h2>
            </div>
            <button
              type="button"
              onClick={closeActiveModal}
              aria-label="Close dialog"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-2xl text-slate-600 hover:bg-slate-100"
            >
              ×
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5">
            {content}
          </div>
        </section>
      </div>
    );
  };

  /* =======================================================
     MAIN UI
  ======================================================= */

  return (
    <div className="min-h-full w-full overflow-x-hidden bg-slate-50 text-slate-800">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur-xl">
        <div className="mx-auto max-w-[1800px] px-3 sm:px-5 lg:px-8">
          <div className="flex min-h-[66px] items-center justify-between gap-3 sm:min-h-[76px]">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-indigo-950 text-xl font-black text-white shadow-md sm:h-12 sm:w-12 sm:rounded-2xl">
                S
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
                  SMLNEXGEN
                </h2>
                <p className="hidden text-[10px] font-medium tracking-wide text-slate-500 sm:block sm:text-xs">
                  MICROFINANCE MANAGEMENT SYSTEM
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <div className="hidden text-right md:block">
                <p className="text-sm font-bold text-slate-800">
                  Group Lending
                </p>
                <p className="text-[11px] text-slate-500">
                  Loan Administration
                </p>
              </div>
              <div className="hidden h-9 w-px bg-slate-200 md:block" />
              <button
                type="button"
                onClick={() => loadData(false)}
                disabled={refreshing}
                aria-label="Refresh group loan data"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50 sm:px-4"
              >
                <span className={refreshing ? "animate-spin" : ""}>↻</span>
                <span className="hidden sm:inline">
                  {refreshing ? "Refreshing..." : "Refresh"}
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1800px] px-3 py-5 sm:px-5 sm:py-7 lg:px-8 lg:py-8">
        <div className="mb-5 flex flex-col gap-4 sm:mb-7 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />
              <span className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
                Overview
              </span>
            </div>
            <h1 className="break-words text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl lg:text-[32px]">
              Group Loan Overview
            </h1>
            <p className="mt-2 max-w-3xl text-xs leading-6 text-slate-500 sm:text-sm">
              Monitor groups, loan plans, applications and repayments from one
              workspace.
            </p>
          </div>

          <div className="flex w-fit shrink-0 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-50" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span className="text-[10px] font-extrabold tracking-wide text-emerald-700">
              GROUP LENDING
            </span>
          </div>
        </div>

        <div className="min-w-0">{renderContent()}</div>
        {renderWorkflowModal()}

        <footer className="mt-8 flex flex-col gap-2 border-t border-slate-200 py-5 text-center sm:mt-10 sm:flex-row sm:items-center sm:justify-between sm:text-left">
          <p className="text-[11px] leading-5 text-slate-500">
            © {new Date().getFullYear()}{" "}
            <span className="font-extrabold text-slate-700">SMLNEXGEN</span>.
            All rights reserved.
          </p>
          <p className="text-[11px] font-medium text-slate-400">
            Microfinance Management System · Group Loan Administration
          </p>
        </footer>
      </main>
    </div>
  );
}
