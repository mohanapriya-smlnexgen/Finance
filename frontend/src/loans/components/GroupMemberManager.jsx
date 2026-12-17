
import { useEffect, useState } from "react";
import { loanApi } from "../loanApi";

const inputClass =
  "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-blue-500 focus:ring-4 focus:ring-blue-100";

const initialCustomer = {
  first_name: "",
  last_name: "",
  date_of_birth: "",
  gender: "male",
  mobile_number: "",
  email: "",
  occupation: "",
  monthly_income: "",
  present_address: "",
  permanent_address: "",
};

function SectionTitle({ number, title, description }) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-extrabold text-blue-700">
        {number}
      </div>
      <div>
        <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, icon }) {
  return (
    <div className="rounded-xl border border-blue-100 bg-white p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {label}
        </p>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-sm text-blue-700">
          {icon}
        </span>
      </div>
      <p className="mt-2 text-xl font-extrabold text-slate-900">{value}</p>
    </div>
  );
}

function CustomerField({ label, name, value, onChange, required = false, type = "text", placeholder = "" }) {
  return (
    <label className="block text-sm font-semibold text-slate-700">
      {label}
      <input
        type={type}
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        placeholder={placeholder}
        className={`${inputClass} mt-2`}
      />
    </label>
  );
}

export default function GroupMemberManager({ groups = [] }) {
  const [groupId, setGroupId] = useState("");
  const [members, setMembers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerId, setCustomerId] = useState("");
  const [search, setSearch] = useState("");
  const [leader, setLeader] = useState(false);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // New customer form
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState(initialCustomer);

  const selectedGroup = groups.find(
    (group) => String(group.id) === String(groupId)
  );

  const loadMembers = async () => {
    if (!groupId) {
      setMembers([]);
      return;
    }

    try {
      setLoading(true);
      const data = await loanApi.getMembers(groupId);
      setMembers(
        Array.isArray(data) ? data : data.results || []
      );
    } catch (err) {
      setError(err.message || "Unable to load members.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMembers();
  }, [groupId]);

  const searchCustomers = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    try {
      const data = await loanApi.getCustomers(search);
      const result = Array.isArray(data) ? data : data.results || [];

      setCustomers(result);
      setCustomerId("");

      if (result.length === 0) {
        setSuccess("No customers found. You can create a new customer.");
      }
    } catch (err) {
      setError(err.message || "Unable to search customers.");
    }
  };

  // Add existing customer to group
  const addMember = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!groupId || !customerId) {
      setError("Select a group and customer first.");
      return;
    }

    try {
      setSaving(true);

      await loanApi.addMember(groupId, customerId, leader);

      setSuccess("Customer added to group successfully.");
      setCustomerId("");
      setLeader(false);

      await loadMembers();
    } catch (err) {
      setError(err.message || "Unable to add member.");
    } finally {
      setSaving(false);
    }
  };

  // Update new customer form fields
  const handleNewCustomerChange = (e) => {
    const { name, value } = e.target;

    setNewCustomer((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Create customer and add to selected group
  const createAndAddMember = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!groupId) {
      setError("Please select a group first.");
      return;
    }

    try {
      setSaving(true);

      // Step 1: Create customer
      const customer = await loanApi.createCustomer(newCustomer);

      if (!customer || !customer.id) {
        throw new Error(
          "Customer creation response did not contain a customer ID."
        );
      }

      // Step 2: Add created customer to group
      try {
        await loanApi.addMember(groupId, customer.id, leader);
      } catch (memberError) {
        throw new Error(
          `Customer created successfully (ID: ${customer.id}), but adding to group failed. ${memberError.message || ""}`
        );
      }

      setSuccess("New customer created and added to group successfully.");

      setNewCustomer(initialCustomer);
      setLeader(false);
      setShowNewCustomer(false);
      setCustomers([]);
      setCustomerId("");
      setSearch("");

      await loadMembers();
    } catch (err) {
      setError(err.message || "Unable to create customer.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-6 pb-8">

      {/* PAGE HEADER */}
      <div>
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
          <span className="h-2 w-2 rounded-full bg-blue-600" />
          SMLNEXGEN / Group Loans
        </div>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          Group Member Management
        </h1>

        <p className="mt-1 text-sm text-slate-500">
          Add existing or new customers to borrower groups.
        </p>
      </div>

      {/* ALERT MESSAGES */}
      {error && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <span className="whitespace-pre-line">{error}</span>
          <button
            type="button"
            onClick={() => setError("")}
            className="rounded-lg px-2 font-bold hover:bg-red-100"
          >
            ✕
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          <span>{success}</span>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="rounded-lg px-2 font-bold hover:bg-emerald-100"
          >
            ✕
          </button>
        </div>
      )}

      {/* 01 - GROUP SELECTION */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 bg-gradient-to-r from-blue-50/80 to-white p-5 sm:p-6">
          <SectionTitle
            number="01"
            title="Select Borrower Group"
            description="Choose the group where you want to add or view members."
          />

          <label className="block max-w-2xl text-sm font-semibold text-slate-700">
            Select Group
            <select
              className={`${inputClass} mt-2`}
              value={groupId}
              onChange={(e) => {
                setGroupId(e.target.value);
                setSuccess("");
                setError("");
                setCustomers([]);
                setCustomerId("");
                setShowNewCustomer(false);
              }}
            >
              <option value="">Choose a group</option>

              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name} ({group.group_code})
                </option>
              ))}
            </select>
          </label>
        </div>

        {selectedGroup ? (
          <div className="grid grid-cols-1 gap-3 p-5 sm:grid-cols-3 sm:p-6">
            <StatCard
              label="Selected Group"
              value={selectedGroup.name}
              icon="⌂"
            />

            <StatCard
              label="Current Members"
              value={members.length}
              icon="♙"
            />

            <StatCard
              label="Plan Member Limit"
              value={
                selectedGroup.plan_details
                  ? selectedGroup.plan_details.max_members
                  : "See selected plan"
              }
              icon="▤"
            />
          </div>
        ) : (
          <div className="p-5 text-sm text-slate-500 sm:p-6">
            Select a borrower group to manage its members.
          </div>
        )}
      </section>

      {/* 02 - EXISTING CUSTOMER SEARCH */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5 sm:p-6">
          <SectionTitle
            number="02"
            title="Find Existing Customers"
            description="Search registered customers using their name, mobile number or email."
          />

          <form
            onSubmit={searchCustomers}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input
              className={inputClass}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name, mobile number or email"
            />

            <button
              type="submit"
              disabled={!groupId || saving}
              className="rounded-xl bg-blue-700 px-6 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              Search Customers
            </button>
          </form>
        </div>

        {customers.length > 0 && (
          <form onSubmit={addMember} className="space-y-5 p-5 sm:p-6">
            <label className="block text-sm font-semibold text-slate-700">
              Select Customer
              <select
                className={`${inputClass} mt-2`}
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                required
              >
                <option value="">Choose a customer</option>

                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    #{customer.id} — {customer.first_name}{" "}
                    {customer.last_name} — {customer.mobile_number}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={leader}
                  onChange={(e) => setLeader(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-blue-600"
                />

                <span>
                  <span className="block text-sm font-bold text-slate-800">
                    Mark as Group Leader
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Assign this customer as the group leader.
                  </span>
                </span>
              </label>

              <button
                type="submit"
                disabled={!groupId || !customerId || saving}
                className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? "Adding..." : "+ Add Member"}
              </button>
            </div>
          </form>
        )}

        {groupId && (
          <div className="border-t border-slate-100 p-5 sm:px-6">
            <button
              type="button"
              onClick={() => {
                setShowNewCustomer((prev) => !prev);
                setError("");
                setSuccess("");
              }}
              className="rounded-xl border border-blue-200 bg-blue-50 px-5 py-3 text-sm font-bold text-blue-700 hover:bg-blue-100"
            >
              {showNewCustomer ? "− Close New Customer Form" : "+ Add New Customer"}
            </button>
          </div>
        )}
      </section>

      {/* 03 - NEW CUSTOMER FORM */}
      {showNewCustomer && (
        <section className="overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
          <div className="border-b border-blue-100 bg-blue-50/60 p-5 sm:p-6">
            <SectionTitle
              number="03"
              title="Register New Customer"
              description="Enter customer details. The new customer will automatically be added to the selected group."
            />
          </div>

          <form
            onSubmit={createAndAddMember}
            className="space-y-6 p-5 sm:p-6"
          >
            {/* PERSONAL DETAILS */}
            <div>
              <h3 className="mb-4 text-sm font-bold text-slate-800">
                Personal Details
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <CustomerField
                  label="First Name"
                  name="first_name"
                  value={newCustomer.first_name}
                  onChange={handleNewCustomerChange}
                  required
                  placeholder="Enter first name"
                />

                <CustomerField
                  label="Last Name"
                  name="last_name"
                  value={newCustomer.last_name}
                  onChange={handleNewCustomerChange}
                  required
                  placeholder="Enter last name"
                />

                <CustomerField
                  label="Date of Birth"
                  name="date_of_birth"
                  type="date"
                  value={newCustomer.date_of_birth}
                  onChange={handleNewCustomerChange}
                  required
                />

                <label className="block text-sm font-semibold text-slate-700">
                  Gender
                  <select
                    name="gender"
                    value={newCustomer.gender}
                    onChange={handleNewCustomerChange}
                    className={`${inputClass} mt-2`}
                    required
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <CustomerField
                  label="Mobile Number"
                  name="mobile_number"
                  value={newCustomer.mobile_number}
                  onChange={handleNewCustomerChange}
                  required
                  placeholder="Enter mobile number"
                />

                <CustomerField
                  label="Email"
                  name="email"
                  type="email"
                  value={newCustomer.email}
                  onChange={handleNewCustomerChange}
                  placeholder="Enter email (optional)"
                />

                <CustomerField
                  label="Occupation"
                  name="occupation"
                  value={newCustomer.occupation}
                  onChange={handleNewCustomerChange}
                  placeholder="Enter occupation"
                />

                <CustomerField
                  label="Monthly Income"
                  name="monthly_income"
                  type="number"
                  value={newCustomer.monthly_income}
                  onChange={handleNewCustomerChange}
                  required
                  placeholder="Enter monthly income"
                />
              </div>
            </div>

            {/* ADDRESS DETAILS */}
            <div>
              <h3 className="mb-4 text-sm font-bold text-slate-800">
                Address Details
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-sm font-semibold text-slate-700">
                  Present Address
                  <textarea
                    name="present_address"
                    value={newCustomer.present_address}
                    onChange={handleNewCustomerChange}
                    className={`${inputClass} mt-2 min-h-24`}
                    placeholder="Enter present address"
                    required
                  />
                </label>

                <label className="block text-sm font-semibold text-slate-700">
                  Permanent Address
                  <textarea
                    name="permanent_address"
                    value={newCustomer.permanent_address}
                    onChange={handleNewCustomerChange}
                    className={`${inputClass} mt-2 min-h-24`}
                    placeholder="Enter permanent address"
                    required
                  />
                </label>
              </div>
            </div>

            {/* GROUP LEADER */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={leader}
                  onChange={(e) => setLeader(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-blue-600"
                />

                <span>
                  <span className="block text-sm font-bold text-slate-800">
                    Mark as Group Leader
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">
                    Make this new customer the leader of the selected group.
                  </span>
                </span>
              </label>
            </div>

            {/* ACTION BUTTONS */}
            <div className="flex flex-col justify-end gap-3 sm:flex-row">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setShowNewCustomer(false);
                  setNewCustomer(initialCustomer);
                  setLeader(false);
                }}
                className="rounded-xl border border-slate-200 px-6 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving || !groupId}
                className="rounded-xl bg-blue-700 px-7 py-3 text-sm font-bold text-white shadow-sm hover:bg-blue-800 disabled:opacity-50"
              >
                {saving ? "Creating Customer..." : "Create & Add to Group"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* 04 - CURRENT MEMBERS */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h3 className="font-extrabold text-slate-900">
              Current Members
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Members assigned to the selected group
            </p>
          </div>

          {groupId && (
            <span className="w-fit rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
              {members.length} Members
            </span>
          )}
        </div>

        {!groupId ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Select a group first to view members.
          </div>
        ) : loading ? (
          <div className="p-12 text-center text-sm text-slate-500">
            Loading members...
          </div>
        ) : members.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-700">
              No members added yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Search for an existing customer or create a new customer.
            </p>
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-6 py-4">Customer ID</th>
                    <th className="px-6 py-4">Customer Name</th>
                    <th className="px-6 py-4">Mobile Number</th>
                    <th className="px-6 py-4">Role</th>
                    <th className="px-6 py-4">Status</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {members.map((member) => (
                    <tr key={member.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4 font-semibold text-slate-700">
                        #{member.customer}
                      </td>

                      <td className="px-6 py-4 font-semibold text-slate-800">
                        {member.customer_name || "—"}
                      </td>

                      <td className="px-6 py-4 text-slate-600">
                        {member.mobile_number || "—"}
                      </td>

                      <td className="px-6 py-4">
                        {member.is_leader ? (
                          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                            ★ Leader
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                            Member
                          </span>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-bold ${
                            member.is_active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {member.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* MOBILE CARDS */}
            <div className="space-y-3 p-4 md:hidden">
              {members.map((member) => (
                <div
                  key={member.id}
                  className="rounded-xl border border-slate-200 p-4"
                >
                  <p className="text-sm font-bold text-slate-900">
                    {member.customer_name || "—"}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Customer ID: #{member.customer}
                  </p>

                  <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                    <div>
                      <p className="text-xs text-slate-400">Mobile</p>
                      <p className="mt-1 text-sm text-slate-700">
                        {member.mobile_number || "—"}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-400">Role</p>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {member.is_leader ? "★ Group Leader" : "Member"}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`mt-3 inline-block rounded-full px-3 py-1 text-xs font-bold ${
                      member.is_active
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {member.is_active ? "Active" : "Inactive"}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
