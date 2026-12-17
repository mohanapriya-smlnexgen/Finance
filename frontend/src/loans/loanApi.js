
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

async function request(path, options = {}) {
  const token =
    localStorage.getItem("access") ||
    localStorage.getItem("access_token") ||
    localStorage.getItem("token") ||
    localStorage.getItem("authToken");

  const headers = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const message =
      typeof data === "string"
        ? data
        : data?.detail ||
          Object.entries(data || {})
            .map(
              ([key, value]) =>
                `${key}: ${
                  typeof value === "object"
                    ? JSON.stringify(value)
                    : value
                }`
            )
            .join("\n");

    throw new Error(
      message || `Request failed (${response.status})`
    );
  }

  return data;
}

const json = (method, body) => ({
  method,
  body: JSON.stringify(body),
});

export const loanApi = {
  // =====================================
  // PLANS
  // =====================================

  getPlans: () =>
    request("/api/group-loan/plans/"),

  createPlan: (data) =>
    request("/api/group-loan/plans/", json("POST", data)),

  updatePlan: (id, data) =>
    request(`/api/group-loan/plans/${id}/`, json("PATCH", data)),

  // =====================================
  // GROUPS
  // =====================================

  getGroups: () =>
    request("/api/group-loan/groups/"),

  createGroup: (data) =>
    request("/api/group-loan/groups/", json("POST", data)),

  updateGroup: (id, data) =>
    request(`/api/group-loan/groups/${id}/`, json("PATCH", data)),

  // =====================================
  // MEMBERS AND CUSTOMERS
  // =====================================

  
  // =====================================
  // MEMBERS AND CUSTOMERS
  // =====================================

  getMembers: (groupId) =>
    request(`/api/group-loan/groups/${groupId}/members/`),

  addMember: (groupId, customerId, isLeader = false) => {
    const id = Number(customerId);

    if (!groupId || !Number.isInteger(id) || id <= 0) {
      throw new Error("Invalid group ID or customer ID.");
    }

    return request(
      `/api/group-loan/groups/${groupId}/members/`,
      json("POST", {
        customer: id,
        is_leader: Boolean(isLeader),
      })
    );
  },

  getCustomers: (query = "") => {
    const params = new URLSearchParams();

    if (query.trim()) {
      // Supports DRF SearchFilter and custom q filters.
      params.set("search", query.trim());
      params.set("q", query.trim());
    }

    return request(
      `/api/customer/${params.toString() ? `?${params}` : ""}`
    );
  },

  // =====================================
  // LOAN APPLICATIONS
  // =====================================

  getApplications: (params = {}) => {
    const query = new URLSearchParams(params).toString();

    return request(
      `/api/group-loan/applications/${query ? `?${query}` : ""}`
    );
  },

  createApplication: (data) =>
    request("/api/group-loan/applications/", json("POST", data)),

  // =====================================
  // APPROVAL / REJECTION
  // =====================================

  decideApplication: (id, data) =>
    request(
      `/api/group-loan/applications/${id}/decision/`,
      json("PATCH", data)
    ),

  // =====================================
  // EMI CALCULATION AND SCHEDULE
  // =====================================

  generateSchedule: (id, firstDueDate) =>
    request(
      `/api/group-loan/applications/${id}/generate-schedule/`,
      json("POST", {
        ...(firstDueDate
          ? { first_due_date: firstDueDate }
          : {}),
      })
    ),

  getSchedule: (applicationId) =>
    request(
      `/api/group-loan/applications/${applicationId}/installments/`
    ),

  // =====================================
  // LOAN DISBURSEMENT
  // =====================================

  disburseLoan: (id, data = {}) =>
    request(
      `/api/group-loan/applications/${id}/disburse/`,
      json("POST", data)
    ),

  // =====================================
  // GROUP LOAN COLLECTIONS
  // =====================================

  // Get member-wise EMI balances and collection history
  getCollections: (applicationId) =>
    request(
      `/api/group-loan/applications/${applicationId}/collections/`
    ),

  // Create member-wise collection payment
  createCollection: (applicationId, data) =>
    request(
      `/api/group-loan/applications/${applicationId}/collections/`,
      json("POST", data)
    ),


// GROUP LOAN REPORTS

getGroupLoanReports: (params = {}) => {
  const query = new URLSearchParams(params).toString();

  return request(
    `/api/group-loan/reports/${query ? `?${query}` : ""}`
  );
},

  // =====================================
  // INDIVIDUAL INSTALLMENT PAYMENTS
  // =====================================

  recordPayment: (installmentId, data) =>
    request(
      `/api/group-loan/installments/${installmentId}/payments/`,
      json("POST", data)
    ),
};

