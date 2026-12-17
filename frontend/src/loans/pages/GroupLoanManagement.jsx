
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loanApi } from "../loanApi";

import GroupLoanPlanForm from "../components/GroupLoanPlanForm";
import GroupLoanPlanList from "../components/GroupLoanPlanList";
import GroupCreateForm from "../components/GroupCreateForm";
import GroupLoanReports from "../components/GroupLoanReports";
import GroupLoanCollection from "../components/GroupLoanCollection";
import GroupLoanWorkflow from "../components/GroupLoanWorkflow";

/* ----------------------------- Helpers ----------------------------- */

const normalizeList = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.results)) return data.data.results;
  return [];
};

const formatMoney = (value) =>
  `₹${(Number(value) || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN");
};

const getGroupName = (application) => {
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
};

const getLoanStatus = (item) =>
  item?.loan_process_status ||
  item?.process_status ||
  item?.loan_status ||
  item?.status ||
  "not_started";

const getMemberCount = (group) =>
  Number(
    group?.active_member_count ??
      group?.member_count ??
      group?.total_members ??
      0
  );

const isFormingGroup = (group) =>
  String(group?.status || "")
    .toLowerCase()
    .replaceAll(" ", "_") === "forming";

const getCustomerId = (member) =>
  member?.customer?.id ??
  member?.customer_id ??
  (typeof member?.customer === "object"
    ? null
    : member?.customer);

function StatusBadge({ status, type = "loan" }) {
  const value = String(
    status || (type === "group" ? "forming" : "not_started")
  )
    .toLowerCase()
    .replaceAll(" ", "_");

  const groupStyles = {
    active: "bg-emerald-50 text-emerald-700",
    forming: "bg-amber-50 text-amber-700",
    pending: "bg-blue-50 text-blue-700",
    closed: "bg-slate-100 text-slate-600",
    inactive: "bg-slate-100 text-slate-600",
  };

  const loanStyles = {
    not_started: "bg-slate-100 text-slate-600",
    applied: "bg-blue-50 text-blue-700",
    submitted: "bg-blue-50 text-blue-700",
    under_review: "bg-amber-50 text-amber-700",
    pending: "bg-amber-50 text-amber-700",
    approved: "bg-indigo-50 text-indigo-700",
    disbursed: "bg-emerald-50 text-emerald-700",
    active: "bg-emerald-50 text-emerald-700",
    closed: "bg-slate-100 text-slate-600",
    rejected: "bg-red-50 text-red-700",
  };

  const styles = type === "group" ? groupStyles : loanStyles;

  return (
    <span
      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[10px] font-extrabold ${
        styles[value] || "bg-slate-100 text-slate-600"
      }`}
    >
      {value.replaceAll("_", " ").toUpperCase()}
    </span>
  );
}

function StatCard({ icon, label, value, tone = "blue", helper }) {
  const tones = {
    blue: "bg-blue-50 text-blue-700",
    green: "bg-emerald-50 text-emerald-700",
    purple: "bg-violet-50 text-violet-700",
    teal: "bg-teal-50 text-teal-700",
  };

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-xl border border-slate-100 bg-white p-4 shadow-sm">
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xl font-black ${tones[tone]}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="truncate text-[11px] font-semibold text-slate-500">
          {label}
        </p>
        <p className="mt-1 truncate text-xl font-extrabold text-slate-900">
          {value}
        </p>
        {helper && (
          <p className="mt-0.5 text-[10px] text-slate-400">{helper}</p>
        )}
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="flex min-h-[250px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white">
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-700" />
      <p className="mt-3 text-sm font-bold text-slate-700">
        Loading group loan data...
      </p>
    </div>
  );
}

/* --------------------------- Main component -------------------------- */

export default function GroupLoanManagement() {
  const [activeTab, setActiveTab] = useState("groups");
  const [activeModal, setActiveModal] = useState(null);

  const [plans, setPlans] = useState([]);
  const [groups, setGroups] = useState([]);
  const [applications, setApplications] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [applicationsError, setApplicationsError] = useState("");

  const [groupSearch, setGroupSearch] = useState("");
  const [groupStatusFilter, setGroupStatusFilter] = useState("all");

  // Group details modal state
  const [viewingGroup, setViewingGroup] = useState(null);
  const [groupMembers, setGroupMembers] = useState([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState("");

  // Add members tab - independent state
  const [selectedAddGroup, setSelectedAddGroup] = useState(null);
  const [addGroupMembers, setAddGroupMembers] = useState([]);
  const [addMembersLoading, setAddMembersLoading] = useState(false);

  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerSearchLoading, setCustomerSearchLoading] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [memberActionError, setMemberActionError] = useState("");
  const [memberActionSuccess, setMemberActionSuccess] = useState("");

  const [editingPlan, setEditingPlan] = useState(null);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [selectedCollectionGroup, setSelectedCollectionGroup] = useState(null);
const [reportSummary, setReportSummary] = useState({
  total_collection: 0,
  repayment_rate: 0,
});

  const requestIdRef = useRef(0);
  const memberRequestIdRef = useRef(0);
  const addGroupRequestIdRef = useRef(0);

  /* ----------------------------- API loading ----------------------------- */

  const loadData = useCallback(async (initial = false) => {
    const requestId = ++requestIdRef.current;

    if (initial) setLoading(true);
    else setRefreshing(true);

    setError("");
    setApplicationsError("");

    try {
      const [planResult, groupResult, applicationResult, reportResult,] =
        await Promise.allSettled([
          loanApi.getPlans(),
          loanApi.getGroups(),
          loanApi.getApplications(),
          loanApi.getGroupLoanReports({ period: "overall" }),
        ]);
      if (reportResult.status === "fulfilled") {
  console.log("GROUP LOAN REPORT:", reportResult.value);

  setReportSummary({
    total_collection: Number(
      reportResult.value?.summary?.total_collection || 0
    ),
    repayment_rate: Number(
      reportResult.value?.summary?.repayment_rate || 0
    ),
  });
} else {
  console.error(
    "Report summary error:",
    reportResult.reason
  );
}
      if (requestId !== requestIdRef.current) return;

      const errors = [];

      if (planResult.status === "fulfilled") {
        setPlans(normalizeList(planResult.value));
      } else {
        errors.push(
          `Plans: ${planResult.reason?.message || "Unable to load plans."}`
        );
      }

      if (groupResult.status === "fulfilled") {
        const groupList = normalizeList(groupResult.value);
        console.log("GROUP API RESPONSE:", groupResult.value);
        console.log("NORMALIZED GROUPS:", groupList);

        setGroups(groupList);

        // Keep selected group synchronized after refresh.
        setSelectedAddGroup((previous) => {
          if (!previous) return null;
          return (
            groupList.find(
              (group) => String(group.id) === String(previous.id)
            ) || null
          );
        });
      } else {
        errors.push(
          `Groups: ${groupResult.reason?.message || "Unable to load groups."}`
        );
      }

      if (applicationResult.status === "fulfilled") {
        setApplications(normalizeList(applicationResult.value));
      } else {
        setApplicationsError(
          applicationResult.reason?.message ||
            "Unable to load applications."
        );
      }

      setError(errors.join("\n"));
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    loadData(true);

    return () => {
      requestIdRef.current += 1;
      memberRequestIdRef.current += 1;
      addGroupRequestIdRef.current += 1;
    };
  }, [loadData]);

  /* ----------------------------- Statistics ----------------------------- */

  const totalMembers = useMemo(
    () => groups.reduce((sum, group) => sum + getMemberCount(group), 0),
    [groups]
  );

const totalCollection = reportSummary.total_collection;

 const repaymentRate =
  `${reportSummary.repayment_rate.toFixed(2)}%`;

  const filteredGroups = useMemo(() => {
    const search = groupSearch.trim().toLowerCase();

    return groups.filter((group) => {
      const matchesSearch =
        !search ||
        [
          group?.name,
          group?.group_code,
          group?.contact_number,
          group?.phone,
          group?.mobile,
        ].some((value) =>
          String(value || "").toLowerCase().includes(search)
        );

      const status = String(group?.status || "forming")
        .toLowerCase()
        .replaceAll(" ", "_");

      const matchesStatus =
        groupStatusFilter === "all" ||
        status === groupStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [groups, groupSearch, groupStatusFilter]);

  const formingGroups = useMemo(
    () => groups.filter(isFormingGroup),
    [groups]
  );

  /* ----------------------------- Modal helpers ----------------------------- */

  const closeModal = () => {
    setActiveModal(null);
    setShowPlanForm(false);
    setEditingPlan(null);
    setSelectedCollectionGroup(null);
  };

  const openCreatePlan = () => {
    setEditingPlan(null);
    setShowPlanForm(true);
    setActiveModal("plans");
  };

  const openEditPlan = (plan) => {
    setEditingPlan(plan);
    setShowPlanForm(true);
    setActiveModal("plans");
  };

  const handlePlanSaved = async () => {
    setShowPlanForm(false);
    setEditingPlan(null);
    await loadData(false);
    setActiveModal(null);
  };

  const handleGroupSaved = async () => {
    await loadData(false);
    setActiveModal(null);
  };

  /* ----------------------------- Group details ----------------------------- */

  const resetAddMember = () => {
    setCustomerSearch("");
    setCustomerResults([]);
    setSelectedCustomer(null);
    setMemberActionError("");
    setMemberActionSuccess("");
  };

  const openGroupView = async (group) => {
    const requestId = ++memberRequestIdRef.current;

    setViewingGroup(group);
    setGroupMembers([]);
    setMembersError("");
    setMembersLoading(true);
    resetAddMember();

    try {
      const response = await loanApi.getMembers(group.id);

      if (requestId === memberRequestIdRef.current) {
        setGroupMembers(normalizeList(response));
      }
    } catch (err) {
      if (requestId === memberRequestIdRef.current) {
        setMembersError(
          err.message || "Unable to load group members."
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
    resetAddMember();
  };

  /* ----------------------------- Add members tab ----------------------------- */

  const handleAddGroupChange = async (groupId) => {
    const requestId = ++addGroupRequestIdRef.current;

    const group =
      groups.find(
        (item) => String(item.id) === String(groupId)
      ) || null;

    setSelectedAddGroup(group);
    setAddGroupMembers([]);
    setAddMembersLoading(false);
    resetAddMember();

    if (!group) return;

    setAddMembersLoading(true);

    try {
      const response = await loanApi.getMembers(group.id);

      if (requestId === addGroupRequestIdRef.current) {
        setAddGroupMembers(normalizeList(response));
      }
    } catch (err) {
      if (requestId === addGroupRequestIdRef.current) {
        setMemberActionError(
          err.message || "Unable to load group members."
        );
      }
    } finally {
      if (requestId === addGroupRequestIdRef.current) {
        setAddMembersLoading(false);
      }
    }
  };

  const searchCustomers = async () => {
    if (!selectedAddGroup?.id) {
      setMemberActionError("Please choose a group first.");
      return;
    }

    if (!customerSearch.trim()) {
      setMemberActionError(
        "Enter customer name or mobile number."
      );
      return;
    }

    setCustomerSearchLoading(true);
    setCustomerResults([]);
    setSelectedCustomer(null);
    setMemberActionError("");
    setMemberActionSuccess("");

    try {
      const response = await loanApi.getCustomers(
        customerSearch.trim()
      );

      const customers = normalizeList(response);

      const existingIds = new Set(
        addGroupMembers.map((member) =>
          String(getCustomerId(member) ?? "")
        )
      );

      const available = customers.filter(
        (customer) =>
          !existingIds.has(String(customer.id))
      );

      setCustomerResults(available);

      if (!available.length) {
        setMemberActionError(
          "No available customers found. They may already be members of this group."
        );
      }
    } catch (err) {
      setMemberActionError(
        err.message || "Unable to search customers."
      );
    } finally {
      setCustomerSearchLoading(false);
    }
  };

  const handleAddMember = async () => {
    if (!selectedAddGroup?.id || !selectedCustomer?.id) {
      setMemberActionError(
        "Please select a group and customer first."
      );
      return;
    }

    if (!isFormingGroup(selectedAddGroup)) {
      setMemberActionError(
        "Members can only be added while the group is forming."
      );
      return;
    }

    setAddingMember(true);
    setMemberActionError("");
    setMemberActionSuccess("");

    try {
      await loanApi.addMember(
        selectedAddGroup.id,
        selectedCustomer.id,
        false
      );

      const response = await loanApi.getMembers(
        selectedAddGroup.id
      );

      setAddGroupMembers(normalizeList(response));
      setCustomerSearch("");
      setCustomerResults([]);
      setSelectedCustomer(null);
      setMemberActionSuccess("Member added successfully.");

      // Refresh group counts in the main group list.
      await loadData(false);
    } catch (err) {
      setMemberActionError(
        err.message || "Unable to add member."
      );
    } finally {
      setAddingMember(false);
    }
  };

  /* ----------------------------- Collection ----------------------------- */

  const openCollection = (group = null) => {
    setSelectedCollectionGroup(group);
    setActiveModal("collections");
  };

  /* ----------------------------- Group details data ----------------------------- */

  const groupDetails = viewingGroup
    ? [
        ["Group Code", viewingGroup.group_code],
        [
          "Contact Number",
          viewingGroup.contact_number ||
            viewingGroup.phone ||
            viewingGroup.mobile,
        ],
        [
          "Loan Plan",
          viewingGroup.plan_name ||
            (typeof viewingGroup.plan === "object"
              ? viewingGroup.plan?.name
              : viewingGroup.plan),
        ],
        [
          "Members",
          viewingGroup.active_member_count ??
            viewingGroup.member_count ??
            groupMembers.length,
        ],
        [
          "Group Leader",
          viewingGroup.leader_name ||
            viewingGroup.leader?.name,
        ],
        ["Created Date", formatDate(viewingGroup.created_at)],
      ]
    : [];

  /* ----------------------------- Group details modal ----------------------------- */

  const renderGroupDetails = () => {
    if (!viewingGroup) return null;

    return (
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            closeGroupView();
          }
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label="Group details"
          className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
          <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
                Group Details
              </p>
              <h2 className="mt-1 truncate text-lg font-extrabold text-slate-900">
                {viewingGroup.name || "Unnamed Group"}
              </h2>
            </div>

            <button
              type="button"
              onClick={closeGroupView}
              className="flex h-9 w-9 items-center justify-center rounded-lg border text-xl text-slate-500 hover:bg-slate-50"
              aria-label="Close"
            >
              ×
            </button>
          </header>

          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-extrabold text-slate-800">
                Basic Information
              </p>
              <StatusBadge status={viewingGroup.status} type="group" />
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {groupDetails.map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    {label}
                  </p>
                  <p className="mt-1 break-words text-sm font-bold text-slate-800">
                    {value === null || value === undefined || value === ""
                      ? "—"
                      : String(value)}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Group Members
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Add existing customers to this group.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">
                    {groupMembers.length} Members
                  </span>

                  {isFormingGroup(viewingGroup) && (
                    <button
                      type="button"
                      onClick={() => {
                        const group = viewingGroup;
                        closeGroupView();
                        setSelectedAddGroup(group);
                        setActiveTab("add-members");
                      }}
                      className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800"
                    >
                      + Add Member
                    </button>
                  )}
                </div>
              </div>

              {membersLoading ? (
                <div className="rounded-xl border border-slate-200 py-8 text-center text-sm text-slate-500">
                  Loading members...
                </div>
              ) : membersError ? (
                <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
                  {membersError}
                  <button
                    type="button"
                    onClick={() => openGroupView(viewingGroup)}
                    className="ml-2 font-bold underline"
                  >
                    Retry
                  </button>
                </div>
              ) : groupMembers.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">
                  No members added yet.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[650px] text-left text-sm">
                    <thead className="bg-slate-50 text-[10px] uppercase text-slate-500">
                      <tr>
                        {[
                          "#",
                          "Member",
                          "Mobile",
                          "Customer ID",
                          "Role",
                          "Status",
                        ].map((heading) => (
                          <th
                            key={heading}
                            className="px-4 py-3 font-extrabold"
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
                          getCustomerId(member) ?? "—";

                        const name =
                          member.customer_name ||
                          member.name ||
                          customer?.full_name ||
                          customer?.name ||
                          "—";

                        const mobile =
                          member.mobile_number ||
                          customer?.mobile_number ||
                          customer?.phone_number ||
                          "—";

                        return (
                          <tr
                            key={member.id || customerId || index}
                          >
                            <td className="px-4 py-3 text-slate-500">
                              {index + 1}
                            </td>
                            <td className="px-4 py-3 font-bold text-slate-800">
                              {name}
                            </td>
                            <td className="px-4 py-3">{mobile}</td>
                            <td className="px-4 py-3">{customerId}</td>
                            <td className="px-4 py-3">
                              {member.is_leader
                                ? "Group Leader"
                                : "Member"}
                            </td>
                            <td className="px-4 py-3">
                              <StatusBadge
                                status={
                                  member.is_active
                                    ? "active"
                                    : "inactive"
                                }
                                type="group"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <footer className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
            <button
              type="button"
              onClick={closeGroupView}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
            >
              Close
            </button>

            <button
              type="button"
              onClick={() => {
                const group = viewingGroup;
                closeGroupView();
                openCollection(group);
              }}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
            >
              Collect Payment
            </button>
          </footer>
        </section>
      </div>
    );
  };

  /* ----------------------------- Stats ----------------------------- */

  const renderStats = () => (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <StatCard
        icon="👥"
        label="Total Groups"
        value={groups.length}
        tone="blue"
      />
      <StatCard
        icon="♟"
        label="Total Members"
        value={totalMembers}
        tone="green"
      />
      <StatCard
        icon="₹"
        label="Total Collection"
        value={totalCollection ? formatMoney(totalCollection) : "—"}
        tone="purple"
        helper="Based on group collection totals returned by API"
      />
      <StatCard
        icon="✓"
        label="Repayment Rate"
        value={repaymentRate}
        tone="teal"
      />
    </div>
  );

  /* ----------------------------- Tabs ----------------------------- */

  const renderTabs = () => {
    const tabs = [
      { id: "groups", label: "Groups List", icon: "▦" },
      { id: "add-members", label: "Add Members", icon: "♟" },
      { id: "reports", label: "Reports", icon: "▥" },
    ];

    return (
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 sm:px-5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-4 text-xs font-extrabold transition ${
              activeTab === tab.id
                ? "border-blue-700 text-blue-700"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            <span>{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>
    );
  };

  /* ----------------------------- Groups table ----------------------------- */

  const renderGroupTable = () => (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Group Names
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            View group members and manage loan activities.
          </p>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={groupSearch}
            onChange={(event) => setGroupSearch(event.target.value)}
            placeholder="Search group..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-blue-500 sm:w-52"
          />

          <select
            value={groupStatusFilter}
            onChange={(event) =>
              setGroupStatusFilter(event.target.value)
            }
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-blue-500"
          >
            <option value="all">All Status</option>
            <option value="forming">Forming</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="closed">Closed</option>
          </select>

          <button
            type="button"
            onClick={() => setActiveModal("create-group")}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800"
          >
            + Create New Group
          </button>
        </div>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="px-5 py-12 text-center">
          <p className="font-bold text-slate-700">No groups found</p>
          <p className="mt-1 text-xs text-slate-500">
            Create a group or change your search filter.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-slate-50">
              <tr>
                {[
                  "#",
                  "Group Name",
                  "Members",
                  "Loan Status",
                  "Next EMI",
                  "Group Status",
                  "Actions",
                ].map((heading) => (
                  <th
                    key={heading}
                    className="whitespace-nowrap px-4 py-3 text-[10px] font-extrabold uppercase tracking-wide text-slate-500"
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredGroups.map((group, index) => {
                const nextEmiAmount =
                  group.next_emi_amount ??
                  group.next_emi ??
                  group.next_installment_amount;

                const nextEmiDate =
                  group.next_emi_date ?? group.next_due_date;

                return (
                  <tr
                    key={group.id}
                    className="hover:bg-blue-50/40"
                  >
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {index + 1}
                    </td>

                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">
                        {group.name || "Unnamed Group"}
                      </p>
                      <p className="mt-0.5 text-[10px] text-slate-400">
                        {group.group_code || `ID: ${group.id}`}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <span className="rounded-md bg-blue-50 px-2.5 py-1 font-bold text-blue-700">
                        {getMemberCount(group)}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      <StatusBadge status={getLoanStatus(group)} />
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                      {nextEmiAmount !== undefined &&
                      nextEmiAmount !== null
                        ? `${formatMoney(nextEmiAmount)}${
                            nextEmiDate
                              ? ` · ${formatDate(nextEmiDate)}`
                              : ""
                          }`
                        : "—"}
                    </td>

                    <td className="px-4 py-3">
                      <StatusBadge
                        status={group.status}
                        type="group"
                      />
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openGroupView(group)}
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          View
                        </button>

                        {isFormingGroup(group) ? (
                          <button
                            type="button"
                            onClick={() => {
                              openGroupView(group);
                              setActiveTab("groups");
                            }}
                            className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100"
                          >
                            Add Member
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCollection(group)}
                            className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[10px] font-bold text-blue-700 hover:bg-blue-100"
                          >
                            Collect Payment
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCollectionGroup(group);
                            setActiveModal("loan-processing");
                          }}
                          className="whitespace-nowrap rounded-md bg-emerald-600 px-2.5 py-1.5 text-[10px] font-bold text-white hover:bg-emerald-700"
                        >
                          {["active", "disbursed"].includes(
                            String(getLoanStatus(group)).toLowerCase()
                          )
                            ? "Collect"
                            : "Process Loan"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-3">
        <span className="text-xs text-slate-500">
          Showing {filteredGroups.length} groups
        </span>
        <span className="text-xs font-extrabold text-slate-700">
          Total: {groups.length}
        </span>
      </div>
    </section>
  );

  /* ----------------------------- Add members UI ----------------------------- */

  const renderAddMembers = () => (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 font-black text-blue-700">
          +
        </span>

        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            Add Members to Group
          </h2>
          <p className="text-xs text-slate-500">
            Choose a group and add an existing customer.
          </p>
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_1fr_auto]">
        <select
          value={selectedAddGroup?.id || ""}
          onChange={(event) =>
            handleAddGroupChange(event.target.value)
          }
          className="min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500"
        >
          <option value="">Choose Group...</option>

          {formingGroups.map((group) => (
            <option key={group.id} value={group.id}>
              {group.name || group.group_code || `Group ${group.id}`}
              {group.group_code ? ` (${group.group_code})` : ""}
            </option>
          ))}
        </select>

        <input
          value={customerSearch}
          onChange={(event) => setCustomerSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") searchCustomers();
          }}
          placeholder="Search customer name or mobile number"
          disabled={!selectedAddGroup || addMembersLoading}
          className="min-w-0 rounded-lg border border-slate-200 px-3 py-3 text-sm outline-none focus:border-blue-500 disabled:bg-slate-50"
        />

        <button
          type="button"
          onClick={searchCustomers}
          disabled={
            !selectedAddGroup ||
            addMembersLoading ||
            customerSearchLoading
          }
          className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {customerSearchLoading ? "Searching..." : "Search Customer"}
        </button>
      </div>

      {!formingGroups.length && (
        <p className="mt-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-700">
          No forming groups available. Create a group or check the group status.
        </p>
      )}

      {selectedAddGroup && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-50 p-3">
          <p className="text-xs text-slate-600">
            Selected group:{" "}
            <strong className="text-blue-800">
              {selectedAddGroup.name || selectedAddGroup.group_code}
            </strong>
          </p>

          <span className="text-xs font-bold text-blue-700">
            {addGroupMembers.length} Existing Members
          </span>
        </div>
      )}

      {addMembersLoading && (
        <p className="mt-3 text-center text-xs text-slate-500">
          Loading group members...
        </p>
      )}

      {memberActionError && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs font-medium text-red-700">
          {memberActionError}
        </p>
      )}

      {memberActionSuccess && (
        <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-700">
          {memberActionSuccess}
        </p>
      )}

      {customerResults.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="text-xs font-bold text-slate-600">
            Search Results ({customerResults.length})
          </p>

          {customerResults.map((customer) => {
            const name =
              customer.full_name ||
              customer.name ||
              `${customer.first_name || ""} ${
                customer.last_name || ""
              }`.trim() ||
              "Unnamed Customer";

            const selected =
              String(selectedCustomer?.id) ===
              String(customer.id);

            return (
              <button
                key={customer.id}
                type="button"
                onClick={() => setSelectedCustomer(customer)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left ${
                  selected
                    ? "border-blue-500 bg-blue-50"
                    : "border-slate-200 hover:border-blue-300"
                }`}
              >
                <span>
                  <span className="block text-sm font-bold text-slate-800">
                    {name}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Mobile:{" "}
                    {customer.mobile_number ||
                      customer.phone_number ||
                      "—"}{" "}
                    · Customer ID: {customer.id}
                  </span>
                </span>

                <span className="text-xs font-bold text-blue-700">
                  {selected ? "Selected ✓" : "Select"}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={handleAddMember}
            disabled={!selectedCustomer || addingMember}
            className="w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {addingMember
              ? "Adding Member..."
              : `Add ${
                  selectedCustomer
                    ? "Selected Customer"
                    : "Member to Group"
                }`}
          </button>
        </div>
      )}
    </section>
  );

  /* ----------------------------- Applications ----------------------------- */

  const renderApplications = () => (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-100 p-5">
        <h2 className="font-extrabold text-slate-900">
          Group Loan Applications
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Track application status and loan amounts.
        </p>
      </div>

      {applicationsError ? (
        <div className="p-4 text-sm text-red-700">
          {applicationsError}
          <button
            type="button"
            onClick={() => loadData(false)}
            className="ml-2 font-bold underline"
          >
            Retry
          </button>
        </div>
      ) : applications.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-500">
          No loan applications found.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-slate-50">
              <tr>
                {[
                  "Application",
                  "Group",
                  "Requested Amount",
                  "Approved Amount",
                  "Date",
                  "Status",
                  "Action",
                ].map((item) => (
                  <th
                    key={item}
                    className="px-4 py-3 text-[10px] font-extrabold uppercase text-slate-500"
                  >
                    {item}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {applications.map((application) => (
                <tr key={application.id}>
                  <td className="px-4 py-3 font-bold">
                    {application.application_number ||
                      application.application_code ||
                      `APP-${application.id}`}
                  </td>

                  <td className="px-4 py-3">
                    {getGroupName(application)}
                  </td>

                  <td className="px-4 py-3 font-bold">
                    {formatMoney(
                      application.requested_amount ??
                        application.loan_amount ??
                        application.amount
                    )}
                  </td>

                  <td className="px-4 py-3 font-bold text-emerald-700">
                    {formatMoney(
                      application.approved_amount ??
                        application.sanctioned_amount
                    )}
                  </td>

                  <td className="px-4 py-3">
                    {formatDate(
                      application.application_date ||
                        application.created_at
                    )}
                  </td>

                  <td className="px-4 py-3">
                    <StatusBadge
                      status={
                        application.status ||
                        application.application_status ||
                        "applied"
                      }
                    />
                  </td>

                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setActiveModal("loan-processing")
                      }
                      className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );

  /* ----------------------------- Other modals ----------------------------- */

  const renderModal = () => {
    if (!activeModal) return null;

    let title = "";
    let content = null;

    if (activeModal === "create-group") {
      title = "Create New Group";
      content = (
        <GroupCreateForm
          plans={plans}
          onSaved={handleGroupSaved}
          onCancel={closeModal}
        />
      );
    } else if (activeModal === "plans") {
      title = showPlanForm
        ? editingPlan
          ? "Edit Loan Plan"
          : "Create Loan Plan"
        : "Loan Plans";

      content = showPlanForm ? (
        <GroupLoanPlanForm
          editingPlan={editingPlan}
          onSaved={handlePlanSaved}
          onCancel={closeModal}
        />
      ) : (
        <GroupLoanPlanList
          plans={plans}
          onCreate={openCreatePlan}
          onEdit={openEditPlan}
        />
      );
    } else if (activeModal === "loan-processing") {
      title = "Process Group Loan";
      content = <GroupLoanWorkflow groups={groups} />;
    } else if (activeModal === "collections") {
      title = "Collect Group Loan Payment";
      content = (
        <GroupLoanCollection
          groups={groups}
          selectedGroup={selectedCollectionGroup}
        />
      );
    } else if (activeModal === "reports") {
      title = "Group Loan Reports";
      content = (
        <GroupLoanReports groups={groups} plans={plans} />
      );
    }

    if (!content) return null;

    return (
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}
      >
        <section
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        >
          <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
                Group Lending
              </p>
              <h2 className="mt-1 text-base font-extrabold text-slate-900">
                {title}
              </h2>
            </div>

            <button
              type="button"
              onClick={closeModal}
              aria-label="Close"
              className="flex h-9 w-9 items-center justify-center rounded-lg border text-xl text-slate-500 hover:bg-slate-50"
            >
              ×
            </button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-4 sm:p-5">
            {content}
          </div>
        </section>
      </div>
    );
  };

  /* ----------------------------- Loading / error ----------------------------- */

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
        <LoadingState />
      </div>
    );
  }

  if (error && !groups.length && !plans.length) {
    return (
      <div className="min-h-screen bg-slate-50 p-5">
        <div className="mx-auto max-w-3xl rounded-xl border border-red-200 bg-white p-5">
          <h2 className="font-extrabold text-slate-900">
            Unable to load Group Loan
          </h2>

          <p className="mt-2 whitespace-pre-line text-sm text-red-700">
            {error}
          </p>

          <button
            type="button"
            onClick={() => loadData(true)}
            className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  /* ----------------------------- Main UI ----------------------------- */

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-[#f4f7fc] text-slate-800">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#082b70] text-lg font-black text-white">
              S
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-base font-extrabold text-slate-900">
                SMLNEXGEN
              </h1>
              <p className="text-[10px] font-semibold tracking-wide text-slate-500">
                MICROFINANCE MANAGEMENT SYSTEM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-bold text-slate-800">
                Group Lending
              </p>
              <p className="text-[10px] text-slate-500">
                Group Loan Administration
              </p>
            </div>

            <button
              type="button"
              onClick={() => loadData(false)}
              disabled={refreshing}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              {refreshing ? "Refreshing..." : "↻ Refresh"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] space-y-5 px-3 py-5 sm:px-6 sm:py-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-blue-700">
              Group Loan Management
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Manage Groups
            </h2>
            <p className="mt-1 text-xs text-slate-500 sm:text-sm">
              Create groups, add members, process loans and collect repayments.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal("create-group")}
            className="w-fit rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-800"
          >
            + Create New Group
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            {error}
          </div>
        )}

        {renderStats()}

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          {renderTabs()}

          <div className="space-y-4 bg-[#f8faff] p-3 sm:p-5">
            {activeTab === "groups" && (
              <>
                {renderGroupTable()}
                {renderApplications()}
              </>
            )}

            {activeTab === "add-members" && renderAddMembers()}

            {activeTab === "reports" && (
              <GroupLoanReports groups={groups} plans={plans} />
            )}
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3">
          <div className="text-xs">
            <span className="font-extrabold text-slate-800">
              Loan Process Flow:
            </span>
            <span className="ml-2 text-slate-600">1. Add Members</span>
            <span className="mx-2 text-blue-500">→</span>
            <span className="text-slate-600">2. Verify & Approve</span>
            <span className="mx-2 text-blue-500">→</span>
            <span className="text-slate-600">3. Disburse Loan</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openCreatePlan}
              className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
            >
              Loan Plans
            </button>

            <button
              type="button"
              onClick={() => openCollection(null)}
              className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800"
            >
              View Collections
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("reports")}
              className="rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50"
            >
              View Reports
            </button>
          </div>
        </div>

        <footer className="border-t border-slate-200 py-4 text-center text-[10px] text-slate-400 sm:text-left">
          © {new Date().getFullYear()}{" "}
          <strong className="text-slate-600">SMLNEXGEN</strong>. Microfinance
          Management System.
        </footer>
      </main>

      {renderGroupDetails()}
      {renderModal()}
    </div>
  );
}
