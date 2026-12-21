import { supabase } from "./client.js";
import { displayName, previewText } from "./format.js";

export const session = {
  bootstrapping: true,
  authenticated: false,
  needsEmailConfirmation: false,
  errorMessage: null,
  profile: null,
  memberships: [],
  currentMembership: null,
  colleagues: [],
  colleagueRoles: {},
  colleagueJoinedAt: {},
  ownAddress: "",
  conversations: [],
  conversationMembers: [],
  lastMessages: {},
  workplaces: [],
  departments: [],
  departmentMemberships: [],
  jobMemberships: [],
  jobs: [],
  schedules: [],
  shifts: [],
  myShifts: [],
  unavailabilities: [],
  transfers: [],
  timeEntries: [],
  openTimeEntry: null,
  notifications: [],
  contentAccess: [],
  checklistItems: [],
  checklistCompletions: [],
  departmentJobs: [],
  employeePay: [],
  employeePayAllowances: [],
};

export function currentOrganisation() {
  return session.currentMembership?.organisations ?? null;
}

export function organisationLogoUrl(preferDark = false) {
  const organisation = currentOrganisation();
  const light = organisation?.logo_url?.trim() || "";
  const dark = organisation?.logo_url_dark?.trim() || "";
  if (preferDark) return dark || light;
  return light || dark;
}

export function isManager() {
  return ["owner", "admin", "manager"].includes(session.currentMembership?.role);
}

export function unreadNotificationCount() {
  return session.notifications.filter((item) => !item.read_at).length;
}

export function workplace(id) {
  return session.workplaces.find((item) => item.id === id) ?? null;
}

export function colleague(id) {
  if (!id) return null;
  if (session.profile?.id === id) return session.profile;
  return session.colleagues.find((item) => item.id === id) ?? null;
}

export function jobName(id) {
  return session.jobs.find((item) => item.id === id)?.name ?? null;
}

export function roleFor(userId) {
  if (userId === session.profile?.id) return session.currentMembership?.role ?? "employee";
  return session.colleagueRoles[userId] ?? "employee";
}

export function isBoss(userId) {
  return ["owner", "admin", "manager"].includes(roleFor(userId));
}

export function canEditProfile(userId) {
  return isManager() && (userId === session.profile?.id || !isBoss(userId));
}

export function jobColor(shift) {
  const byId = session.jobs.find((item) => item.id === shift.job_id)?.color;
  if (byId) return byId;
  const byName = session.jobs.find((item) => item.name === shift.position_label)?.color;
  return byName || "#34C759";
}

export function departmentName(workplaceId) {
  const departmentId = workplace(workplaceId)?.department_id;
  return session.departments.find((item) => item.id === departmentId)?.name ?? "Uden afdeling";
}

export function departmentsFor(userId) {
  const ids = new Set(session.departmentMemberships.filter((item) => item.user_id === userId).map((item) => item.department_id));
  return session.departments.filter((item) => ids.has(item.id));
}

export function jobsFor(userId) {
  const ids = new Set(session.jobMemberships.filter((item) => item.user_id === userId).map((item) => item.job_id));
  return session.jobs.filter((item) => ids.has(item.id));
}

export function mySchedules() {
  const userId = session.profile?.id;
  if (!userId) return [];
  const myDepartmentIds = new Set(session.departmentMemberships.filter((item) => item.user_id === userId).map((item) => item.department_id));
  const assignedScheduleIds = new Set(session.shifts.filter((shift) => shift.assigned_user_id === userId).map((shift) => shift.schedule_id).filter(Boolean));
  return session.schedules.filter((schedule) => {
    if (assignedScheduleIds.has(schedule.id)) return true;
    const departmentId = workplace(schedule.workplace_id)?.department_id;
    return departmentId ? myDepartmentIds.has(departmentId) : false;
  }).sort((a, b) => a.year - b.year || a.month - b.month);
}

export function hasCompleted(shift) {
  const userId = session.profile?.id;
  return session.timeEntries.some((entry) => entry.user_id === userId && entry.shift_id === shift.id && entry.clock_out_at);
}

export function conversationTitle(conversation) {
  if (conversation.is_group) return conversation.title || "Gruppe";
  const otherId = session.conversationMembers.find((item) => item.conversation_id === conversation.id && item.user_id !== session.profile?.id)?.user_id;
  return displayName(colleague(otherId));
}

export function lastMessagePreview(conversationId) {
  return previewText(session.lastMessages[conversationId]);
}

function clearAccount() {
  session.profile = null;
  session.memberships = [];
  session.currentMembership = null;
  session.colleagues = [];
  session.colleagueRoles = {};
  session.colleagueJoinedAt = {};
  session.ownAddress = "";
  session.conversations = [];
  session.conversationMembers = [];
  session.lastMessages = {};
  session.workplaces = [];
  session.departments = [];
  session.departmentMemberships = [];
  session.jobMemberships = [];
  session.jobs = [];
  session.schedules = [];
  session.shifts = [];
  session.myShifts = [];
  session.unavailabilities = [];
  session.transfers = [];
  session.timeEntries = [];
  session.openTimeEntry = null;
  session.notifications = [];
  session.contentAccess = [];
  session.checklistItems = [];
  session.checklistCompletions = [];
  session.departmentJobs = [];
  session.employeePay = [];
  session.employeePayAllowances = [];
}

async function reloadMemberships() {
  const userId = session.profile?.id;
  if (!userId) {
    session.memberships = [];
    return;
  }
  const { data, error } = await supabase
    .from("organisation_members")
    .select("id, organisation_id, user_id, role, organisations(id, name, logo_url, logo_url_dark)")
    .eq("user_id", userId);
  if (error) throw error;
  session.memberships = data ?? [];
}

async function loadColleagues() {
  const organisationId = currentOrganisation()?.id;
  if (!organisationId) return;
  const { data, error } = await supabase
    .from("organisation_members")
    .select("user_id, role, joined_at, users(id, full_name, phone, avatar_url, is_active, bio, show_phone, show_tenure, vacation_mode)")
    .eq("organisation_id", organisationId);
  if (error) throw error;
  session.colleagues = (data ?? []).map((row) => row.users).filter(Boolean).sort((a, b) => displayName(a).localeCompare(displayName(b), "da"));
  session.colleagueRoles = Object.fromEntries((data ?? []).map((row) => [row.user_id, row.role]));
  session.colleagueJoinedAt = Object.fromEntries((data ?? []).map((row) => [row.user_id, row.joined_at]));
  if (session.profile?.id) {
    const mine = session.colleagues.find((person) => person.id === session.profile.id);
    if (mine) session.profile = { ...session.profile, ...mine };
    const privateRow = await supabase.from("user_private_data").select("address").eq("user_id", session.profile.id).maybeSingle();
    if (privateRow.error) throw privateRow.error;
    session.ownAddress = privateRow.data?.address || "";
  }
}

export function visiblePhone(person) {
  const phone = person?.phone?.trim() || "";
  if (!phone) return "";
  if (person.id !== session.profile?.id && person.show_phone === false) return "";
  return phone;
}

export function tenureText(userId) {
  const person = colleague(userId);
  if (person?.show_tenure === false) return "";
  const joined = session.colleagueJoinedAt[userId];
  if (!joined) return "";
  const start = new Date(joined);
  const now = new Date();
  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  if (months < 1) return "Ansat i under en måned";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (years === 0) return rest === 1 ? "Ansat i 1 måned" : `Ansat i ${rest} måneder`;
  if (rest === 0) return years === 1 ? "Ansat i 1 år" : `Ansat i ${years} år`;
  return `Ansat i ${years === 1 ? "1 år" : `${years} år`} og ${rest === 1 ? "1 måned" : `${rest} måneder`}`;
}

export function conversationIsUnread(conversationId) {
  const last = session.lastMessages[conversationId];
  if (!last || last.sender_id === session.profile?.id) return false;
  const member = session.conversationMembers.find((item) => item.conversation_id === conversationId && item.user_id === session.profile?.id);
  if (!member?.last_read_at) return true;
  return new Date(last.created_at) > new Date(member.last_read_at);
}

export async function loadConversations() {
  const organisationId = currentOrganisation()?.id;
  const userId = session.profile?.id;
  if (!organisationId || !userId) return;
  const members = await supabase.from("conversation_members").select("*").eq("organisation_id", organisationId);
  if (members.error) throw members.error;
  session.conversationMembers = members.data ?? [];
  const myIds = new Set(session.conversationMembers.filter((item) => item.user_id === userId).map((item) => item.conversation_id));
  const conversations = await supabase.from("conversations").select("*").eq("organisation_id", organisationId).order("created_at", { ascending: false });
  if (conversations.error) throw conversations.error;
  session.conversations = (conversations.data ?? []).filter((item) => myIds.has(item.id));
  if (myIds.size === 0) {
    session.lastMessages = {};
    return;
  }
  const messages = await supabase
    .from("messages")
    .select("*")
    .eq("organisation_id", organisationId)
    .in("conversation_id", [...myIds])
    .order("created_at", { ascending: false });
  if (messages.error) throw messages.error;
  const latest = {};
  for (const message of messages.data ?? []) {
    if (!latest[message.conversation_id]) latest[message.conversation_id] = message;
  }
  session.lastMessages = latest;
}

async function loadOrganisationData() {
  if (!currentOrganisation()) return;
  await loadColleagues();
  await loadWorkplaces();
  await loadDepartments();
  await loadJobs();
  await loadSchedules();
  await loadShifts();
  await loadUnavailabilities();
  await loadTransfers();
  await loadTimeEntries();
  await loadNotifications();
  await loadConversations();
  await loadContentAccess();
  await loadChecklists();
  await loadDepartmentJobs();
  await loadPay();
}

export async function loadDepartmentJobs() {
  const { data, error } = await supabase.from("department_jobs").select("*").eq("organisation_id", currentOrganisation().id);
  if (error) throw error;
  session.departmentJobs = data ?? [];
}

export async function loadPay() {
  const organisationId = currentOrganisation().id;
  const pay = await supabase.from("employee_pay").select("*").eq("organisation_id", organisationId);
  if (pay.error) throw pay.error;
  session.employeePay = pay.data ?? [];
  const allowances = await supabase.from("employee_pay_allowances").select("*").eq("organisation_id", organisationId);
  if (allowances.error) throw allowances.error;
  session.employeePayAllowances = allowances.data ?? [];
}

export function jobsForDepartment(departmentId) {
  const ids = new Set(session.departmentJobs.filter((item) => item.department_id === departmentId).map((item) => item.job_id));
  return session.jobs.filter((job) => ids.has(job.id)).sort((a, b) => a.name.localeCompare(b.name, "da"));
}

export function hourlyRate(userId) {
  return Number(session.employeePay.find((item) => item.user_id === userId)?.hourly_rate ?? 0);
}

export function allowancesFor(userId) {
  return session.employeePayAllowances.filter((item) => item.user_id === userId);
}

export async function loadContentAccess() {
  const { data, error } = await supabase.from("department_content_access").select("*").eq("organisation_id", currentOrganisation().id);
  if (error) throw error;
  session.contentAccess = data ?? [];
}

export async function loadChecklists() {
  const organisationId = currentOrganisation().id;
  const items = await supabase.from("checklist_items").select("*").eq("organisation_id", organisationId).order("weekday").order("sort_order");
  if (items.error) throw items.error;
  session.checklistItems = items.data ?? [];
  const completions = await supabase.from("checklist_completions").select("*").eq("organisation_id", organisationId);
  if (completions.error) throw completions.error;
  session.checklistCompletions = completions.data ?? [];
}

export function contentEnabled(departmentId, contentKey) {
  const row = session.contentAccess.find((item) => item.department_id === departmentId && item.content_key === contentKey);
  return row ? row.is_enabled : true;
}

export function checklistDepartments() {
  return departmentsFor(session.profile.id).filter((department) => contentEnabled(department.id, "checklists"));
}

async function loadWorkplaces() {
  const { data, error } = await supabase.from("workplaces").select("*").eq("organisation_id", currentOrganisation().id).order("name");
  if (error) throw error;
  session.workplaces = data ?? [];
}

async function loadDepartments() {
  const organisationId = currentOrganisation().id;
  const departments = await supabase.from("departments").select("*").eq("organisation_id", organisationId).order("name");
  if (departments.error) throw departments.error;
  session.departments = departments.data ?? [];
  const departmentMembers = await supabase.from("department_members").select("*").eq("organisation_id", organisationId);
  if (departmentMembers.error) throw departmentMembers.error;
  session.departmentMemberships = departmentMembers.data ?? [];
  const jobMembers = await supabase.from("job_members").select("*").eq("organisation_id", organisationId);
  if (jobMembers.error) throw jobMembers.error;
  session.jobMemberships = jobMembers.data ?? [];
}

export async function loadJobs() {
  const { data, error } = await supabase.from("jobs").select("*").eq("organisation_id", currentOrganisation().id).order("name");
  if (error) throw error;
  session.jobs = data ?? [];
}

export async function loadSchedules() {
  const { data, error } = await supabase.from("shift_schedules").select("*").eq("organisation_id", currentOrganisation().id).order("year", { ascending: true }).order("month", { ascending: true });
  if (error) throw error;
  session.schedules = data ?? [];
}

export async function loadShifts() {
  const organisationId = currentOrganisation().id;
  const userId = session.profile.id;
  const { data, error } = await supabase.from("shifts").select("*").eq("organisation_id", organisationId).order("starts_at");
  if (error) throw error;
  session.shifts = data ?? [];
  const published = new Set(session.schedules.filter((item) => item.status === "published").map((item) => item.id));
  session.myShifts = session.shifts.filter((shift) => shift.assigned_user_id === userId && (!shift.schedule_id || published.has(shift.schedule_id)));
}

export async function loadUnavailabilities() {
  const { data, error } = await supabase.from("shift_unavailabilities").select("*").eq("organisation_id", currentOrganisation().id);
  if (error) throw error;
  session.unavailabilities = data ?? [];
}

export async function loadTransfers() {
  const { data, error } = await supabase.from("shift_transfers").select("*").eq("organisation_id", currentOrganisation().id).eq("status", "pending");
  if (error) throw error;
  session.transfers = data ?? [];
}

export async function loadTimeEntries() {
  const organisationId = currentOrganisation().id;
  const userId = session.profile.id;
  let query = supabase.from("time_entries").select("*").eq("organisation_id", organisationId).order("clock_in_at", { ascending: false });
  if (!isManager()) query = query.eq("user_id", userId);
  const { data, error } = await query;
  if (error) throw error;
  session.timeEntries = data ?? [];
  session.openTimeEntry = session.timeEntries.find((entry) => entry.user_id === userId && !entry.clock_out_at) ?? null;
}

export async function loadNotifications() {
  const { data, error } = await supabase.from("notifications").select("*").eq("user_id", session.profile.id).order("created_at", { ascending: false });
  if (error) throw error;
  session.notifications = data ?? [];
}

async function loadAccount(userId) {
  await supabase.rpc("accept_pending_invitations");
  const profile = await supabase.from("users").select("*").eq("id", userId).single();
  if (profile.error) throw profile.error;
  session.profile = profile.data;
  await reloadMemberships();
  if (!session.currentMembership) {
    session.currentMembership = session.memberships[0] ?? null;
  } else {
    session.currentMembership = session.memberships.find((item) => item.organisation_id === session.currentMembership.organisation_id) ?? session.memberships[0] ?? null;
  }
  if (session.currentMembership) await loadOrganisationData();
}

export async function bootstrap(onChange) {
  session.bootstrapping = true;
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session) {
      session.authenticated = true;
      await loadAccount(data.session.user.id);
    } else {
      session.authenticated = false;
      clearAccount();
    }
  } catch (error) {
    session.authenticated = false;
    session.errorMessage = error.message;
    clearAccount();
  } finally {
    session.bootstrapping = false;
    onChange();
  }

  supabase.auth.onAuthStateChange(async (event, authSession) => {
    if (event === "SIGNED_OUT") {
      session.authenticated = false;
      clearAccount();
      onChange();
      return;
    }
    if (authSession && session.profile?.id !== authSession.user.id) {
      session.authenticated = true;
      try {
        await loadAccount(authSession.user.id);
      } catch (error) {
        session.errorMessage = error.message;
      }
      onChange();
    }
  });
}

export async function signIn(email, password) {
  session.errorMessage = null;
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    session.errorMessage = error.message;
    return;
  }
  const { data } = await supabase.auth.getSession();
  session.authenticated = true;
  await loadAccount(data.session.user.id);
}

export async function signUp(fullName, email, password) {
  session.errorMessage = null;
  session.needsEmailConfirmation = false;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName } },
  });
  if (error) {
    session.errorMessage = error.message;
    return;
  }
  if (!data.session) {
    session.needsEmailConfirmation = true;
    return;
  }
  session.authenticated = true;
  await loadAccount(data.user.id);
  await updateProfile(fullName, session.profile?.phone);
}

export async function signOut() {
  await supabase.auth.signOut();
  session.authenticated = false;
  clearAccount();
}

export async function refreshAll() {
  try {
    await loadOrganisationData();
  } catch (error) {
    session.errorMessage = error.message;
  }
}

export async function updateProfile(fullName, phone) {
  await updateEmployeeProfile(session.profile.id, fullName, phone);
}

export async function saveOrganisationLogos(lightUrl, darkUrl) {
  const { error } = await supabase.from("organisations").update({
    logo_url: lightUrl || null,
    logo_url_dark: darkUrl || null,
  }).eq("id", currentOrganisation().id);
  if (error) throw error;
  await reloadMemberships();
  session.currentMembership = session.memberships.find((item) => item.organisation_id === session.currentMembership?.organisation_id) ?? session.memberships[0] ?? null;
}

export async function updateEmployeeProfile(userId, fullName, phone, bio) {
  const payload = { full_name: fullName, phone };
  if (bio !== undefined) payload.bio = bio ?? "";
  const { data, error } = await supabase.from("users").update(payload).eq("id", userId).select().single();
  if (error) throw error;
  if (userId === session.profile.id) session.profile = data;
  await loadColleagues();
}

export async function updateProfileSettings({ showPhone, showTenure, vacationMode }) {
  const { data, error } = await supabase.from("users").update({
    show_phone: showPhone,
    show_tenure: showTenure,
    vacation_mode: vacationMode,
  }).eq("id", session.profile.id).select().single();
  if (error) throw error;
  session.profile = data;
  await loadColleagues();
}

export async function updateOwnAddress(address) {
  const { error } = await supabase.from("user_private_data").update({ address, updated_at: new Date().toISOString() }).eq("user_id", session.profile.id);
  if (error) throw error;
  session.ownAddress = address || "";
}

export async function markConversationRead(conversationId) {
  const { error } = await supabase.rpc("mark_conversation_read", { target_conversation_id: conversationId });
  if (error) throw error;
  const member = session.conversationMembers.find((item) => item.conversation_id === conversationId && item.user_id === session.profile.id);
  if (member) member.last_read_at = new Date().toISOString();
}

export async function renameGroupConversation(conversationId, title) {
  const { error } = await supabase.rpc("rename_group_conversation", { target_conversation_id: conversationId, new_title: title });
  if (error) throw error;
  await loadConversations();
}

export async function addGroupMember(conversationId, userId) {
  const { error } = await supabase.rpc("add_group_member", { target_conversation_id: conversationId, target_user_id: userId });
  if (error) throw error;
  await loadConversations();
}

export async function removeGroupMember(conversationId, userId) {
  const { error } = await supabase.rpc("remove_group_member", { target_conversation_id: conversationId, target_user_id: userId });
  if (error) throw error;
  await loadConversations();
}

export async function createOrganisation(name, workplaceName, address) {
  const organisation = await supabase.from("organisations").insert({ name }).select().single();
  if (organisation.error) throw organisation.error;
  const workplaceRow = await supabase.from("workplaces").insert({
    organisation_id: organisation.data.id,
    name: workplaceName,
    address,
  }).select().single();
  if (workplaceRow.error) throw workplaceRow.error;
  const rows = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    organisation_id: organisation.data.id,
    workplace_id: workplaceRow.data.id,
    weekday,
    opens_at: weekday === 7 ? null : "11:30:00",
    closes_at: weekday === 7 ? null : "21:00:00",
    is_closed: weekday === 7,
  }));
  const hours = await supabase.from("workplace_opening_hours").insert(rows);
  if (hours.error) throw hours.error;
  await reloadMemberships();
  session.currentMembership = session.memberships.find((item) => item.organisation_id === organisation.data.id) ?? session.memberships[0];
  await loadOrganisationData();
}

export async function selectOrganisation(membership) {
  session.currentMembership = membership;
  await loadOrganisationData();
}

export async function inviteEmployee(email, role) {
  const { error } = await supabase.rpc("invite_organisation_member", {
    org_id: currentOrganisation().id,
    invite_email: email,
    invite_role: role,
  });
  if (error) throw error;
  await loadColleagues();
}

export async function setDepartmentMembership(userId, departmentId, isMember) {
  if (isMember) {
    const { error } = await supabase.from("department_members").insert({
      organisation_id: currentOrganisation().id,
      department_id: departmentId,
      user_id: userId,
    });
    if (error) throw error;
  } else {
    const membership = session.departmentMemberships.find((item) => item.user_id === userId && item.department_id === departmentId);
    if (membership) {
      const { error } = await supabase.from("department_members").delete().eq("id", membership.id);
      if (error) throw error;
    }
  }
  await loadDepartments();
}

export async function setJobMembership(userId, jobId, isMember) {
  if (isMember) {
    const { error } = await supabase.from("job_members").insert({
      organisation_id: currentOrganisation().id,
      job_id: jobId,
      user_id: userId,
    });
    if (error) throw error;
  } else {
    const membership = session.jobMemberships.find((item) => item.user_id === userId && item.job_id === jobId);
    if (membership) {
      const { error } = await supabase.from("job_members").delete().eq("id", membership.id);
      if (error) throw error;
    }
  }
  await loadDepartments();
}

export async function createJob(name) {
  const { data, error } = await supabase.from("jobs").insert({
    organisation_id: currentOrganisation().id,
    name,
  }).select().single();
  if (error) throw error;
  await loadJobs();
  return data;
}

export async function openDirectConversation(userId) {
  const { data, error } = await supabase.rpc("get_or_create_direct_conversation", {
    org_id: currentOrganisation().id,
    other_user_id: userId,
  });
  if (error) throw error;
  await loadConversations();
  return data;
}

export async function createGroupConversation(title, memberIds) {
  const { data, error } = await supabase.rpc("create_group_conversation", {
    org_id: currentOrganisation().id,
    group_title: title,
    member_ids: memberIds,
  });
  if (error) throw error;
  await loadConversations();
  return data;
}
