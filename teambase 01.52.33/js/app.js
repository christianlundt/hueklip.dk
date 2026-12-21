import {
  addChecklistItem,
  addShift,
  clockIn,
  clockOut,
  completeChecklistItem,
  uncompleteChecklistItem,
  updateJobColor,
  createAndClockIn,
  createDepartment,
  deleteChecklistItem,
  deleteDepartment,
  deleteOpeningHourJob,
  addAllowance,
  addDepartmentJob,
  deleteAllowance,
  deleteSchedule,
  deleteShift,
  generateSchedule,
  removeDepartmentJob,
  saveHourlyRate,
  insertOpeningHourJob,
  updateOpeningHourJob,
  loadMessages,
  loadOpeningHourJobs,
  loadOpeningHours,
  markNotificationRead,
  offerShift,
  renameDepartment,
  respondToTransfer,
  saveOpeningHours,
  sendMessage,
  setContentAccess,
  setScheduleActive,
  setScheduleStatus,
  signedImageUrl,
  toggleUnavailability,
  updateChecklistItem,
  updateShift,
  uploadOrganisationLogo,
} from "./api.js";
import {
  canEditProfile,
  checklistDepartments,
  colleague,
  contentEnabled,
  conversationTitle,
  createGroupConversation,
  createJob,
  createOrganisation,
  currentOrganisation,
  departmentName,
  allowancesFor,
  departmentsFor,
  hasCompleted,
  hourlyRate,
  jobsForDepartment,
  inviteEmployee,
  isManager,
  jobColor,
  jobName,
  jobsFor,
  lastMessagePreview,
  mySchedules,
  openDirectConversation,
  refreshAll,
  selectOrganisation,
  session,
  setDepartmentMembership,
  setJobMembership,
  signIn,
  signOut,
  signUp,
  bootstrap,
  unreadNotificationCount,
  updateEmployeeProfile,
  updateProfile,
  updateProfileSettings,
  visiblePhone,
  tenureText,
  conversationIsUnread,
  markConversationRead,
  renameGroupConversation,
  addGroupMember,
  removeGroupMember,
  organisationLogoUrl,
  saveOrganisationLogos,
  workplace,
} from "./session.js";
import {
  addDays,
  dateKey,
  day,
  decimalHours,
  displayName,
  duration,
  firstName,
  hoursMinutes,
  initials,
  money,
  shiftPay,
  isComputer,
  isoWeekday,
  monthTitle,
  relativeDay,
  sameDay,
  statusTitle,
  time,
  toLocalInput,
  weekday,
} from "./format.js";

const state = {
  route: parseRoute(),
  modal: null,
  error: null,
  chatMessages: [],
  chatDraft: "",
  chatFile: null,
  imageUrls: {},
  openingHours: [],
  openingJobs: [],
  hoursBaseline: null,
  hoursActionsDirty: false,
  checklistDepartmentId: null,
  checklistWeekday: 1,
  checklistHistoryOffset: 0,
  checklistDate: null,
  hoursFrom: null,
  hoursTo: null,
  hoursPeriod: "month",
  scheduleQuery: "",
  showNewJob: false,
  lightbox: null,
  tick: Date.now(),
};

function parseRoute() {
  const hash = location.hash.replace(/^#/, "") || "/home";
  const [path, query = ""] = hash.split("?");
  const parts = path.split("/").filter(Boolean);
  return { name: parts[0] || "home", id: parts[1] || null, section: parts[2] || null, query };
}

function go(path) {
  location.hash = path;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function avatarHtml(person, large = false) {
  if (person?.avatar_url) {
    return `<div class="avatar ${large ? "lg" : ""}"><img src="${escapeHtml(person.avatar_url)}" alt=""></div>`;
  }
  return `<div class="avatar ${large ? "lg" : ""}">${escapeHtml(initials(person))}</div>`;
}

function nextShift() {
  if (session.openTimeEntry?.shift_id) {
    return session.shifts.find((shift) => shift.id === session.openTimeEntry.shift_id) ?? null;
  }
  return session.myShifts
    .filter((shift) => new Date(shift.ends_at) >= new Date() && !hasCompleted(shift))
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))[0] ?? null;
}

function pendingTransfers() {
  return session.transfers.filter((transfer) =>
    transfer.to_user_id === session.profile?.id
    || (transfer.to_user_id == null && transfer.from_user_id !== session.profile?.id)
  );
}

function setError(error) {
  state.error = error?.message || String(error);
  render();
}

async function run(action) {
  try {
    state.error = null;
    await action();
    render();
  } catch (error) {
    setError(error);
  }
}

function renderAuth() {
  const signUpMode = state.route.name === "signup";
  return `
    <div class="auth-wrap">
      <form class="auth-card stack" id="auth-form">
        <h1>${signUpMode ? "Opret konto" : "Log ind"}</h1>
        ${signUpMode ? `<label>Fulde navn<input name="fullName" required></label>` : ""}
        <label>E-mail<input name="email" type="email" required></label>
        <label>Adgangskode<input name="password" type="password" required></label>
        ${session.needsEmailConfirmation ? `<p>Tjek din e-mail for at bekræfte kontoen, og log derefter ind.</p>` : ""}
        ${session.errorMessage ? `<p class="error">${escapeHtml(session.errorMessage)}</p>` : ""}
        <div class="auth-actions">
          <button class="btn" type="submit">${signUpMode ? "Opret konto" : "Log ind"}</button>
          <button class="btn-secondary" type="button" data-go="${signUpMode ? "/login" : "/signup"}">
            ${signUpMode ? "Log ind" : "Opret konto"}
          </button>
        </div>
      </form>
    </div>
  `;
}

function renderOnboarding() {
  return `
    <div class="onboard-wrap">
      <form class="auth-card stack" id="onboard-form">
        <h1>Velkommen</h1>
        <label>Fulde navn<input name="fullName" value="${escapeHtml(session.profile?.full_name || "")}" required></label>
        <label>Virksomhedsnavn<input name="organisationName" required></label>
        <label>Første arbejdssted<input name="workplaceName" required></label>
        <label>Adresse<input name="address"></label>
        <p class="muted">Hvis du er inviteret af en chef, så log ud og ind igen, når invitationen er sendt til din e-mail.</p>
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
        <button class="btn" type="submit">Kom i gang</button>
        <button class="btn-danger" type="button" id="logout-btn">Log ud</button>
      </form>
    </div>
  `;
}

function navIcon(name) {
  const paths = {
    home: `<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/>`,
    chat: `<path d="M5 6h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9l-4 3v-3H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z"/>`,
    people: `<path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm6 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM4 19c.4-2.4 2.4-4 5-4s4.6 1.6 5 4H4zm10 .2c.2-1.5 1.1-2.8 2.4-3.5 1.6.3 2.9 1.5 3.4 3.3H14z"/>`,
    calendar: `<path d="M7 3v2H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2V3h-2v2H9V3zm11 7H6v8h12z"/>`,
    clock: `<path d="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zm1 4v4.2l2.6 1.6-1 1.6L11 13V8z"/>`,
    bell: `<path d="M12 3a5 5 0 0 0-5 5v2.2L5.3 13A1 1 0 0 0 6 14.5h12a1 1 0 0 0 .7-1.7L17 10.2V8a5 5 0 0 0-5-5zm0 18a2.5 2.5 0 0 0 2.4-2h-4.8A2.5 2.5 0 0 0 12 21z"/>`,
    check: `<path d="M6 4h12a1 1 0 0 1 1 1v14l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1zm3 5 1.2 1.2L13.5 7 15 8.5l-4.8 4.8L9 11.1z"/>`,
    book: `<path d="M5 4h6a3 3 0 0 1 3 3v13H8a3 3 0 0 0-3 3zm14 0h-6v16h6a3 3 0 0 1 3 3V7a3 3 0 0 0-3-3z"/>`,
    course: `<path d="M12 3 3 8l9 5 7-3.9V16h2V8zm-6 9.2V16c0 1.8 2.7 3 6 3s6-1.2 6-3v-3.8l-6 3.3z"/>`,
    survey: `<path d="M7 3h10a1 1 0 0 1 1 1v16l-2-1.2L14 20l-2-1.2L10 20l-2-1.2L6 20V4a1 1 0 0 1 1-1zm2 5h6v2H9zm0 4h6v2H9z"/>`,
    profile: `<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8c.6-3 3.1-5 7-5s6.4 2 7 5z"/>`,
    settings: `<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm8.2 3.2-1.7-.4a6.8 6.8 0 0 0-.6-1.4l.9-1.5-1.7-1.7-1.5.9a6.8 6.8 0 0 0-1.4-.6L13.8 4h-2.4l-.4 1.7a6.8 6.8 0 0 0-1.4.6l-1.5-.9-1.7 1.7.9 1.5c-.3.4-.5.9-.6 1.4l-1.7.4v2.4l1.7.4c.1.5.3 1 .6 1.4l-.9 1.5 1.7 1.7 1.5-.9c.4.3.9.5 1.4.6l.4 1.7h2.4l.4-1.7c.5-.1 1-.3 1.4-.6l1.5.9 1.7-1.7-.9-1.5c.3-.4.5-.9.6-1.4l1.7-.4z"/>`,
  };
  return `<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || ""}</svg>`;
}

function navButton(path, label, active, icon) {
  return `<button class="nav-btn ${active ? "active" : ""}" data-go="${path}">${navIcon(icon)}<span>${label}</span></button>`;
}

function renderShell(content) {
  const route = state.route.name;
  return `
    <div class="shell">
      <aside class="sidebar">
        ${organisationLogoUrl(true) ? `<img class="brand-logo" src="${escapeHtml(organisationLogoUrl(true))}" alt="${escapeHtml(currentOrganisation()?.name || "Logo")}">` : `<div class="brand">${escapeHtml(currentOrganisation()?.name || "")}</div>`}
        <div class="muted" style="padding:0 10px">${escapeHtml(currentOrganisation()?.name || "")}</div>
        <div class="nav-group">
          ${navButton("/home", "Hjem", route === "home" || route === "shift", "home")}
          ${navButton("/chats", "Chats", route === "chats" || route === "chat", "chat")}
          ${navButton("/employees", "Medarbejdere", route === "employees" || route === "employee", "people")}
          ${navButton("/schedules", "Vagtplaner", route === "schedules" || route === "schedule", "calendar")}
          ${navButton("/hours", "Dine timer", route === "hours", "clock")}
          ${navButton("/notifications", `Beskeder${unreadNotificationCount() ? ` (${unreadNotificationCount()})` : ""}`, route === "notifications", "bell")}
        </div>
        <div class="nav-group">
          <div class="nav-label">Indhold</div>
          ${canSeeContent("checklists") ? navButton("/checklists", "Tjeklister", route === "checklists", "check") : ""}
          ${canSeeContent("handbooks") ? navButton("/handbooks", "Håndbøger", route === "handbooks", "book") : ""}
          ${canSeeContent("courses") ? navButton("/courses", "Kurser", route === "courses", "course") : ""}
          ${canSeeContent("surveys") ? navButton("/surveys", "Spørgeskemaer", route === "surveys", "survey") : ""}
        </div>
        <div class="nav-group">
          ${navButton("/profile", "Din profil", route === "profile", "profile")}
          ${navButton("/settings", "Indstillinger", route === "settings" || route === "org-settings" || route === "opening-hours", "settings")}
        </div>
      </aside>
      <main class="content">${content}</main>
    </div>
    ${state.modal ? renderModal() : ""}
    ${state.lightbox ? renderLightbox() : ""}
  `;
}

function renderHome() {
  const shift = nextShift();
  const upcoming = session.myShifts
    .filter((item) => new Date(item.ends_at) >= new Date() && item.id !== shift?.id && !hasCompleted(item))
    .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
    .slice(0, 5);
  const transfers = pendingTransfers();
  return `
    <div class="page">
      <div class="page-header">
        <h1>${escapeHtml(displayName(session.profile))}</h1>
        <div class="row">
          <button class="btn-secondary" data-go="/notifications">Beskeder</button>
          <button class="btn" data-modal="adhoc">Ny vagt</button>
        </div>
      </div>
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      ${transfers.length ? `
        <section class="card stack">
          <h2>Vagter til overtagelse</h2>
          ${transfers.map((transfer) => `
            <div class="spread">
              <span>${escapeHtml(displayName(colleague(transfer.from_user_id)))}</span>
              <div class="row">
                <button class="btn" data-transfer="${transfer.id}" data-accept="1">Tag</button>
                ${transfer.to_user_id ? `<button class="btn-secondary" data-transfer="${transfer.id}" data-accept="0">Afvis</button>` : ""}
              </div>
            </div>
          `).join("")}
        </section>
      ` : ""}
      <section class="card" style="margin-top:16px">
        <div class="muted">Næste vagt</div>
        ${shift ? `
          <button class="list-item" data-go="/shift/${shift.id}">
            <div>
              <strong>${session.openTimeEntry ? "Stemplet ind" : relativeDay(shift.starts_at)}</strong>
              <div>${session.openTimeEntry ? duration(state.tick - new Date(session.openTimeEntry.clock_in_at).getTime()) : weekday(shift.starts_at)}</div>
              <div>${time(shift.starts_at)} - ${time(shift.ends_at)} · ${escapeHtml(shift.position_label || jobName(shift.job_id) || "Vagt")}</div>
            </div>
          </button>
          ${session.openTimeEntry ? `<button class="btn" data-modal="clockout">Stempel ud</button>` : `<button class="btn" data-clockin="${shift.id}">Stempel ind</button>`}
        ` : session.openTimeEntry ? `
          <p>Stemplet ind</p>
          <p>${duration(state.tick - new Date(session.openTimeEntry.clock_in_at).getTime())}</p>
          <button class="btn" data-modal="clockout">Stempel ud</button>
        ` : `<p class="muted">Ingen kommende vagt</p>`}
      </section>
      <section class="card" style="margin-top:16px">
        <h2>Dine vagter</h2>
        ${upcoming.length ? upcoming.map((item) => `
          <button class="shift-row" data-go="/shift/${item.id}">
            <div>
              <strong>${day(item.starts_at)}</strong>
              <div class="muted">${escapeHtml(item.position_label || "Vagt")} · ${escapeHtml(workplace(item.workplace_id)?.name || "")}</div>
            </div>
            <div>${time(item.starts_at)} - ${time(item.ends_at)}</div>
          </button>
        `).join("") : `<p class="muted">Ingen kommende vagter</p>`}
      </section>
      <section class="card" style="margin-top:16px">
        <h2>Vagtplaner</h2>
        ${mySchedules().slice(0, 4).map((schedule) => `
          <button class="list-item" data-go="/schedule/${schedule.id}">
            ${scheduleIcon(schedule)}
            <div>
              <strong>${monthTitle(schedule.year, schedule.month)}</strong>
              <div class="muted">${escapeHtml(departmentName(schedule.workplace_id))}</div>
            </div>
            <div>${statusTitle(schedule.status)}</div>
          </button>
        `).join("") || `<p class="muted">Ingen vagtplaner endnu</p>`}
        <button class="btn-secondary" data-go="/schedules">Se alle vagtplaner</button>
      </section>
    </div>
  `;
}

function renderShift() {
  const shift = session.shifts.find((item) => item.id === state.route.id);
  if (!shift) return `<p>Vagten blev ikke fundet.</p>`;
  const person = colleague(shift.assigned_user_id);
  const mine = shift.assigned_user_id === session.profile.id;
  const clockedHere = session.openTimeEntry?.shift_id === shift.id;
  const others = session.shifts.filter((other) =>
    other.id !== shift.id
    && other.assigned_user_id
    && new Date(other.starts_at) < new Date(shift.ends_at)
    && new Date(other.ends_at) > new Date(shift.starts_at)
    && other.workplace_id === shift.workplace_id
  );
  return `
    <div class="page stack">
      <button class="btn-secondary" data-go="/home">Tilbage</button>
      <section class="card">
        <div class="spread">
          <div>
            <h1>${escapeHtml(displayName(person) || "Ledig vagt")}</h1>
            <p>${escapeHtml(shift.position_label || jobName(shift.job_id) || "Vagt")} · ${escapeHtml(workplace(shift.workplace_id)?.name || "")}</p>
            <p>${time(shift.starts_at)} - ${time(shift.ends_at)}</p>
          </div>
          ${avatarHtml(person, true)}
        </div>
      </section>
      ${mine ? `
        <div class="row">
          <button class="btn" data-clock="${clockedHere ? "out" : "in"}" data-shift="${shift.id}" ${session.openTimeEntry && !clockedHere ? "disabled" : ""}>
            ${clockedHere ? "Stempel ud" : "Stempel ind"}
          </button>
          <button class="btn-secondary" data-modal="offer" data-shift="${shift.id}">Læg vagt ud / send til kollega</button>
        </div>
      ` : ""}
      ${isManager() ? `<button class="btn-secondary" data-modal="edit-shift" data-shift="${shift.id}">Ret vagt</button>` : ""}
      <section class="card">
        <h2>Kollegaer på arbejde</h2>
        ${others.length ? others.map((other) => `
          <div class="person-row">
            ${avatarHtml(colleague(other.assigned_user_id))}
            <div>
              <strong>${escapeHtml(displayName(colleague(other.assigned_user_id)))}</strong>
              <div class="muted">${escapeHtml(other.position_label || "Vagt")}</div>
            </div>
            <div>${time(other.starts_at)} - ${time(other.ends_at)}</div>
          </div>
        `).join("") : `<p class="muted">Ingen andre kollegaer på denne vagt</p>`}
      </section>
    </div>
  `;
}

function isoWeek(date) {
  const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  return Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
}

function monthWeeks(year, month) {
  const last = new Date(year, month, 0).getDate();
  const groups = {};
  for (let dayNum = 1; dayNum <= last; dayNum += 1) {
    const date = new Date(year, month - 1, dayNum);
    const week = isoWeek(date);
    groups[week] ||= [];
    groups[week].push(date);
  }
  return Object.keys(groups).sort((a, b) => a - b).map((week) => ({ weekNumber: Number(week), days: groups[week] }));
}

function scheduleMatches(schedule, query) {
  if (!query) return true;
  const haystack = [
    monthTitle(schedule.year, schedule.month),
    departmentName(schedule.workplace_id),
    workplace(schedule.workplace_id)?.name,
    statusTitle(schedule.status),
  ].join(" ").toLowerCase();
  return haystack.includes(query.toLowerCase());
}

function scheduleTone(schedule, archived = false) {
  if (archived || schedule.is_active === false) return "gray";
  if (schedule.status === "collecting_wishes") return "red";
  const now = new Date();
  const current = schedule.year === now.getFullYear() && schedule.month === now.getMonth() + 1;
  if (current) return "green";
  const upcoming = schedule.year > now.getFullYear() || (schedule.year === now.getFullYear() && schedule.month > now.getMonth() + 1);
  return upcoming ? "blue" : "gray";
}

function scheduleIcon(schedule, archived = false) {
  return `
    <span class="schedule-icon ${scheduleTone(schedule, archived)}" aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d="M7 3h2v2h6V3h2v2h3v16H4V5h3V3zm12 7H5v9h14v-9zM5 8h14V7H5v1z"/></svg>
    </span>
  `;
}

function scheduleRow(schedule, archived = false) {
  return `
    <button class="list-item" data-go="/schedule/${schedule.id}">
      ${scheduleIcon(schedule, archived)}
      <div>
        <strong>${monthTitle(schedule.year, schedule.month)}</strong>
        <div class="muted">${escapeHtml(workplace(schedule.workplace_id)?.name || "")} · ${statusTitle(schedule.status)}</div>
      </div>
    </button>
  `;
}

function renderSchedules() {
  const query = state.scheduleQuery.trim();
  const visible = session.schedules.filter((schedule) => (isManager() || schedule.is_active !== false) && scheduleMatches(schedule, query));
  const active = visible.filter((schedule) => schedule.is_active !== false);
  const archived = isManager() ? visible.filter((schedule) => schedule.is_active === false) : [];
  const groups = {};
  for (const schedule of active) {
    const name = departmentName(schedule.workplace_id);
    groups[name] ||= [];
    groups[name].push(schedule);
  }
  for (const name of Object.keys(groups)) {
    groups[name].sort((a, b) => a.year - b.year || a.month - b.month);
  }
  archived.sort((a, b) => a.year - b.year || a.month - b.month);
  return `
    <div class="page">
      <div class="page-header">
        <h1>Vagtplaner</h1>
        ${isManager() ? `<button class="btn" data-modal="new-schedule">Ny</button>` : ""}
      </div>
      <label>Søg<input id="schedule-search" value="${escapeHtml(state.scheduleQuery)}" placeholder="Afdeling, måned eller status"></label>
      ${Object.keys(groups).sort().map((name) => `
        <section class="card" style="margin:16px 0">
          <h2>${escapeHtml(name)}</h2>
          ${groups[name].map(scheduleRow).join("")}
        </section>
      `).join("") || `<p class="muted">Ingen vagtplaner endnu</p>`}
      ${isManager() ? `
        <section class="card" style="margin-top:24px">
          <h2>Arkiv</h2>
          ${archived.length ? archived.map((schedule) => scheduleRow(schedule, true)).join("") : `<p class="muted">Ingen inaktive vagtplaner</p>`}
        </section>
      ` : ""}
    </div>
  `;
}

function renderSchedule() {
  const schedule = session.schedules.find((item) => item.id === state.route.id);
  if (!schedule) return `<p>Vagtplanen blev ikke fundet.</p>`;
  const wishMode = schedule.status === "collecting_wishes" && !isManager();
  const shifts = session.shifts.filter((shift) => shift.schedule_id === schedule.id);
  return `
    <div class="page">
      <div class="page-header">
        <div>
          <button class="btn-secondary" data-go="/schedules">Tilbage</button>
          <h1>${monthTitle(schedule.year, schedule.month)}</h1>
          <p class="muted">${escapeHtml(departmentName(schedule.workplace_id))} · ${statusTitle(schedule.status)}</p>
        </div>
      </div>
      ${wishMode ? `<p>Markér vagter du ikke kan arbejde.</p>` : ""}
      ${isManager() ? `
        <div class="row" style="margin-bottom:16px">
          ${schedule.status === "draft" ? `<button class="btn-secondary" data-status="collecting_wishes">Læg ud til ønsker</button>` : ""}
          ${schedule.status !== "published" ? `<button class="btn" data-status="published">Publicer vagtplan</button>` : ""}
          <label class="toggle-btn"><input type="checkbox" id="schedule-active" ${schedule.is_active === false ? "" : "checked"}><span>Aktiv</span></label>
          <button class="btn-danger" id="delete-draft">${schedule.status === "draft" ? "Slet kladde" : "Slet vagtplan"}</button>
        </div>
      ` : ""}
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
      <div class="weeks">
        ${monthWeeks(schedule.year, schedule.month).map((week) => `
          <section>
            <h2>Uge ${week.weekNumber}</h2>
            <div class="days">
              ${week.days.map((date) => {
                const dayShifts = shifts.filter((shift) => sameDay(shift.starts_at, date));
                return `
                  <article class="day-card">
                    ${isManager() ? `<button class="icon-btn day-add" data-add-day="${date.toISOString()}" title="Tilføj vagt">+</button>` : ""}
                    <strong>${weekday(date)}</strong>
                    <div class="muted">${day(date)}</div>
                    ${dayShifts.length ? dayShifts.map((shift) => {
                      const person = colleague(shift.assigned_user_id);
                      const unavailable = session.unavailabilities.some((item) => item.shift_id === shift.id && item.user_id === session.profile.id);
                      return `
                        <div class="shift-chip ${wishMode && unavailable ? "unavailable" : ""}" data-shift-open="${shift.id}" data-wish="${wishMode ? "1" : "0"}" style="${wishMode ? "" : `background:${jobColor(shift)}33`}">
                          <div class="row">
                            ${avatarHtml(person)}
                            <div>
                              <strong><span class="job-dot" style="background:${jobColor(shift)}"></span>${escapeHtml(firstName(person) || "Ledig")} ${escapeHtml(shift.position_label || jobName(shift.job_id) || "Vagt")}</strong>
                              <div class="muted">${time(shift.starts_at)} - ${time(shift.ends_at)}</div>
                            </div>
                          </div>
                        </div>
                      `;
                    }).join("") : `<p class="muted">Ingen vagter på dagen</p>`}
                  </article>
                `;
              }).join("")}
            </div>
          </section>
        `).join("")}
      </div>
    </div>
  `;
}

function renderChats() {
  return `
    <div class="page">
      <div class="page-header">
        <h1>Chats</h1>
        <button class="btn" data-modal="new-chat">Ny chat</button>
      </div>
      <section class="card">
        ${session.conversations.length ? session.conversations.map((conversation) => `
          <button class="chat-row" data-go="/chat/${conversation.id}">
            <div class="avatar">${conversation.is_group ? "G" : escapeHtml(initials(colleague(session.conversationMembers.find((item) => item.conversation_id === conversation.id && item.user_id !== session.profile.id)?.user_id)))}</div>
            <div>
              <strong>${escapeHtml(conversationTitle(conversation))}</strong>
              <div class="muted">${escapeHtml(lastMessagePreview(conversation.id))}</div>
            </div>
            ${conversationIsUnread(conversation.id) ? `<span class="unread-dot" aria-label="Ulæst"></span>` : ""}
          </button>
        `).join("") : `<p class="muted">Ingen chats endnu</p>`}
      </section>
    </div>
  `;
}

function isVideoMessage(message) {
  return message?.media_kind === "video" || /\.(mp4|mov|webm)$/i.test(message?.image_path || "");
}

function mediaHtml(message) {
  const url = state.imageUrls[message.id];
  if (!message.image_path || !url) return "";
  if (isVideoMessage(message)) return `<video src="${escapeHtml(url)}" controls></video>`;
  return `<img src="${escapeHtml(url)}" alt="" data-enlarge="${escapeHtml(url)}">`;
}

function renderChat() {
  const conversation = session.conversations.find((item) => item.id === state.route.id);
  if (!conversation) return `<p>Chatten blev ikke fundet.</p>`;
  return `
    <div class="page chat-layout">
      <div>
        <div class="page-header">
          <h1>${escapeHtml(conversationTitle(conversation))}</h1>
          <div class="row">
            <button class="btn-secondary" data-go="/chat/${conversation.id}/info">Info</button>
            <button class="btn-secondary" data-go="/chats">Tilbage</button>
          </div>
        </div>
        <div class="messages">
          ${state.chatMessages.map((message) => `
            <div class="bubble ${message.sender_id === session.profile.id ? "mine" : ""}">
              ${message.sender_id !== session.profile.id ? `<div class="muted">${escapeHtml(firstName(colleague(message.sender_id)))}</div>` : ""}
              ${mediaHtml(message)}
              ${message.body ? `<div class="bubble-body">${escapeHtml(message.body)}</div>` : ""}
              <div class="muted">${time(message.created_at)}</div>
            </div>
          `).join("")}
        </div>
      </div>
      <form class="composer" id="chat-form">
        <input type="file" accept="image/*,video/*" id="chat-file">
        <textarea name="body" id="chat-body" rows="1" placeholder="Skriv en besked" style="flex:1">${escapeHtml(state.chatDraft)}</textarea>
        <button class="btn" type="submit">Send</button>
      </form>
    </div>
  `;
}

function renderChatInfo() {
  const conversation = session.conversations.find((item) => item.id === state.route.id);
  if (!conversation) return `<p>Chatten blev ikke fundet.</p>`;
  const members = session.conversationMembers.filter((item) => item.conversation_id === conversation.id);
  const isAdmin = members.some((item) => item.user_id === session.profile.id && item.is_admin);
  const media = state.chatMessages.filter((message) => message.image_path);
  const memberIds = new Set(members.map((item) => item.user_id));
  const addable = session.colleagues.filter((person) => !memberIds.has(person.id));
  return `
    <div class="page stack">
      <div class="row">
        <button class="btn-secondary" data-go="/chat/${conversation.id}">Tilbage</button>
      </div>
      <h1>${escapeHtml(conversationTitle(conversation))}</h1>
      ${conversation.is_group && isAdmin ? `
        <form class="card stack" id="rename-group-form">
          <h2>Gruppenavn</h2>
          <input name="title" value="${escapeHtml(conversation.title || "")}">
          <button class="btn" type="submit">Gem navn</button>
        </form>
      ` : ""}
      ${conversation.is_group ? `
        <section class="card">
          <h2>Medlemmer</h2>
          ${members.map((member) => {
            const person = colleague(member.user_id);
            return `
              <div class="member-row">
                <div>
                  <strong>${escapeHtml(displayName(person))}</strong>
                  ${member.is_admin ? `<div class="muted">Admin</div>` : ""}
                </div>
                ${isAdmin && member.user_id !== session.profile.id ? `<button class="btn-danger" data-remove-member="${member.user_id}">Fjern</button>` : ""}
              </div>
            `;
          }).join("")}
          ${isAdmin ? `
            <label>Tilføj medlem
              <select id="add-group-member">
                <option value="">Vælg</option>
                ${addable.map((person) => `<option value="${person.id}">${escapeHtml(displayName(person))}</option>`).join("")}
              </select>
            </label>
          ` : ""}
        </section>
      ` : ""}
      <section class="card">
        <h2>Medier</h2>
        ${media.length ? `<div class="media-grid">${media.map((message) => mediaHtml(message)).join("")}</div>` : `<p class="muted">Ingen medier endnu</p>`}
      </section>
      ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
    </div>
  `;
}

function renderEmployees() {
  return `
    <div class="page">
      <div class="page-header">
        <h1>Medarbejdere</h1>
        ${isManager() ? `<button class="btn" data-go="/invite">Inviter medarbejder</button>` : ""}
      </div>
      <section class="card">
        ${session.colleagues.map((person) => {
          const departments = departmentsFor(person.id).map((item) => item.name).join(", ");
          return `
            <button class="person-row" data-go="/employee/${person.id}">
              ${avatarHtml(person)}
              <div>
                <strong>${escapeHtml(displayName(person))}${departments ? ` · ${escapeHtml(departments)}` : ""}</strong>
                ${person.id === session.profile.id ? `<div class="muted">Dig</div>` : ""}
              </div>
            </button>
          `;
        }).join("")}
      </section>
    </div>
  `;
}

function renderInvite() {
  return `
    <div class="page stack">
      <button class="btn-secondary" data-go="/employees">Tilbage</button>
      <form class="card stack" id="invite-form">
        <h1>Inviter medarbejder</h1>
        <label>E-mail<input name="email" type="email" required></label>
        <label>Rolle
          <select name="role">
            <option value="employee">Medarbejder</option>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        <button class="btn" type="submit">Send invitation</button>
      </form>
    </div>
  `;
}

function renderEmployee() {
  const person = colleague(state.route.id);
  if (!person) return `<p>Personen blev ikke fundet.</p>`;
  const departments = departmentsFor(person.id);
  const jobs = jobsFor(person.id);
  const phone = visiblePhone(person);
  const tenure = tenureText(person.id);
  return `
    <div class="page stack">
      <div class="row">
        <button class="btn-secondary" data-go="/employees">Tilbage</button>
        ${canEditProfile(person.id) ? `<button class="btn-soft-yellow" data-go="/employee/${person.id}/edit">Ret profil</button>` : ""}
        ${person.id !== session.profile.id ? `<button class="btn" data-chat-user="${person.id}">Skriv besked</button>` : ""}
      </div>
      <section class="card">
        <div class="row">
          ${avatarHtml(person, true)}
          <div class="profile-identity">
            <h1>${escapeHtml(displayName(person))}</h1>
            ${phone ? `<a href="tel:${escapeHtml(phone)}">${escapeHtml(phone)}</a>` : `<p class="muted">Intet telefonnummer</p>`}
            ${tenure ? `<p class="muted">${escapeHtml(tenure)}</p>` : ""}
            ${person.vacation_mode ? `<p>På ferie</p>` : ""}
            ${person.bio ? `<p>${escapeHtml(person.bio)}</p>` : ""}
          </div>
        </div>
      </section>
      <div class="profile-grid-2">
        <section class="card">
          <h2>Afdeling</h2>
          ${departments.map((item) => `<p>${escapeHtml(item.name)}</p>`).join("") || `<p class="muted">Ingen afdeling</p>`}
        </section>
        <section class="card">
          <h2>Jobs</h2>
          ${jobs.map((item) => `<p><span class="job-dot" style="background:${escapeHtml(item.color || "#34C759")}"></span>${escapeHtml(item.name)}</p>`).join("") || `<p class="muted">Ingen jobs</p>`}
        </section>
      </div>
    </div>
  `;
}

function renderEmployeeEdit() {
  const person = colleague(state.route.id);
  if (!person || !canEditProfile(person.id)) return `<p>Du kan ikke rette denne profil.</p>`;
  const assignedDepartments = departmentsFor(person.id);
  const availableDepartments = session.departments.filter((item) => !assignedDepartments.some((assigned) => assigned.id === item.id));
  const assignedJobs = jobsFor(person.id);
  const availableJobs = session.jobs.filter((item) => !assignedJobs.some((assigned) => assigned.id === item.id));
  return `
    <div class="page stack">
      <button class="btn-secondary" data-go="/employee/${person.id}">Tilbage</button>
      <h1>Ret profil</h1>
      <div class="profile-grid">
        <form class="card stack" id="edit-profile-form">
          <h2>Personoplysninger</h2>
          <label>Fulde navn<input name="fullName" value="${escapeHtml(person.full_name || "")}"></label>
          <label>Telefon<input name="phone" value="${escapeHtml(person.phone || "")}"></label>
          <label>Bio<textarea name="bio" rows="3">${escapeHtml(person.bio || "")}</textarea></label>
          <button class="btn" type="submit">Gem profil</button>
        </form>
        <section class="card stack">
          <h2>Afdelinger</h2>
          ${assignedDepartments.map((item) => `
            <div class="spread"><span>${escapeHtml(item.name)}</span><button class="btn-danger" data-remove-department="${item.id}">Fjern</button></div>
          `).join("") || `<p class="muted">Ingen afdelinger</p>`}
          <label>Tilføj afdeling
            <select id="add-department">
              <option value="">Vælg</option>
              ${availableDepartments.map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("")}
            </select>
          </label>
        </section>
        <section class="card stack">
          <h2>Jobtyper</h2>
          <div class="capsule-row">
            ${assignedJobs.map((item) => `
              <button class="job-capsule" type="button" data-remove-job="${item.id}">
                <span class="capsule-face"><span class="job-dot" style="background:${escapeHtml(item.color || "#34C759")}"></span>${escapeHtml(item.name)}</span>
                <span class="capsule-remove">Fjern</span>
              </button>
            `).join("") || `<p class="muted">Ingen jobtyper</p>`}
          </div>
          <label>Tilføj jobtype
            <select id="add-job">
              <option value="">Vælg</option>
              ${availableJobs.map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("")}
            </select>
          </label>
        </section>
        <section class="card stack">
          <h2>Løn</h2>
          <form class="stack" id="pay-form">
            <label>Timeløn<input name="hourlyRate" value="${hourlyRate(person.id)}"></label>
            <button class="btn" type="submit">Gem timeløn</button>
          </form>
          ${allowancesFor(person.id).map((allowance) => `
            <div class="spread">
              <span>${escapeHtml(allowance.name)} · ${money(allowance.amount)} / ${allowance.unit === "hour" ? `time · ${String(allowance.starts_at || "").slice(0, 5)}-${String(allowance.ends_at || "").slice(0, 5)}` : "vagt"}</span>
              <button class="btn-danger" data-delete-allowance="${allowance.id}">Fjern</button>
            </div>
          `).join("") || `<p class="muted">Ingen tillæg</p>`}
          <button class="btn-secondary" data-modal="add-allowance">Tilføj tillæg</button>
        </section>
      </div>
    </div>
  `;
}

function hoursRange() {
  const today = new Date();
  if (!state.hoursTo) state.hoursTo = dateKey(today);
  if (!state.hoursFrom) {
    const start = new Date(today.getFullYear(), today.getMonth(), 1);
    state.hoursFrom = dateKey(start);
  }
  return { from: state.hoursFrom, to: state.hoursTo };
}

function applyHoursPeriod(period) {
  const today = new Date();
  state.hoursPeriod = period;
  state.hoursTo = dateKey(today);
  if (period === "week") {
    const start = new Date(today);
    const weekdayNumber = start.getDay() === 0 ? 7 : start.getDay();
    start.setDate(start.getDate() - weekdayNumber + 1);
    state.hoursFrom = dateKey(start);
  } else if (period === "month") {
    state.hoursFrom = dateKey(new Date(today.getFullYear(), today.getMonth(), 1));
  } else if (period === "year") {
    state.hoursFrom = dateKey(new Date(today.getFullYear(), 0, 1));
  } else {
    const dates = session.timeEntries.filter((entry) => entry.user_id === session.profile.id && entry.clock_out_at).map((entry) => entry.clock_in_at).sort();
    state.hoursFrom = dates[0] ? dateKey(dates[0]) : dateKey(today);
  }
}

function entryPay(entry) {
  if (entry.pay_amount != null) return Number(entry.pay_amount);
  return shiftPay(entry.clock_in_at, entry.clock_out_at, hourlyRate(session.profile.id), allowancesFor(session.profile.id));
}

function renderHours() {
  const range = hoursRange();
  const entries = session.timeEntries.filter((entry) => {
    if (entry.user_id !== session.profile.id || !entry.clock_out_at) return false;
    const key = dateKey(entry.clock_in_at);
    return key >= range.from && key <= range.to;
  });
  const comments = session.timeEntries.filter((entry) => entry.employee_comment && entry.clock_out_at);
  const daysWorked = new Set(entries.map((entry) => dateKey(entry.clock_in_at))).size;
  const totalMs = entries.reduce((sum, entry) => sum + (new Date(entry.clock_out_at) - new Date(entry.clock_in_at)), 0);
  const totalPay = entries.reduce((sum, entry) => sum + entryPay(entry), 0);
  return `
    <div class="page stack">
      <h1>Dine timer</h1>
      <section class="card stack">
        <div class="hours-toolbar">
          <input type="date" id="hours-from" value="${range.from}" aria-label="Fra">
          <input type="date" id="hours-to" value="${range.to}" aria-label="Til">
          ${[["week", "Denne uge"], ["month", "Denne måned"], ["year", "Dette år"], ["always", "Altid"]].map(([id, label]) => `
            <button class="${state.hoursPeriod === id ? "btn" : "btn-secondary"}" data-hours-period="${id}">${label}</button>
          `).join("")}
        </div>
      </section>
      <div class="stat-grid">
        <section class="card stat-box"><div class="muted">Dage</div><strong>${daysWorked}</strong></section>
        <section class="card stat-box"><div class="muted">Timer</div><strong>${decimalHours(totalMs)}</strong></section>
        <section class="card stat-box"><div class="muted">Løn</div><strong>${money(totalPay)}</strong></section>
      </div>
      <section class="card">
        ${entries.length ? entries.map((entry) => {
          const ms = new Date(entry.clock_out_at) - new Date(entry.clock_in_at);
          return `
            <div class="list-item">
              <div>
                <strong>${day(entry.clock_in_at)}</strong>
                <div>${time(entry.clock_in_at)} - ${time(entry.clock_out_at)}</div>
                <div class="muted">${hoursMinutes(ms)} · ${decimalHours(ms)}</div>
                <div>${money(entryPay(entry))}</div>
                ${entry.employee_comment ? `<div>${escapeHtml(entry.employee_comment)}</div>` : ""}
              </div>
            </div>
          `;
        }).join("") : `<p class="muted">Ingen registrerede timer i perioden</p>`}
      </section>
      ${isManager() ? `
        <section class="card" style="margin-top:16px">
          <h2>Medarbejderkommentarer</h2>
          ${comments.map((entry) => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(displayName(colleague(entry.user_id)))}</strong>
                <div>${escapeHtml(entry.employee_comment)}</div>
                <div class="muted">${day(entry.clock_in_at)}</div>
              </div>
            </div>
          `).join("") || `<p class="muted">Ingen kommentarer</p>`}
        </section>
      ` : ""}
    </div>
  `;
}

function renderNotifications() {
  return `
    <div class="page">
      <h1>Beskeder</h1>
      <section class="card">
        ${session.notifications.map((item) => `
          <button class="list-item" data-read="${item.id}">
            <div>
              <strong>${escapeHtml(item.title)}</strong>
              <div class="muted">${escapeHtml(item.body)}</div>
            </div>
            ${item.read_at ? "" : `<span class="unread-dot" aria-label="Ulæst"></span>`}
          </button>
        `).join("") || `<p class="muted">Ingen beskeder</p>`}
      </section>
    </div>
  `;
}

function renderProfile() {
  return `
    <form class="page card stack" id="profile-form">
      <h1>Din profil</h1>
      <label>Fulde navn<input name="fullName" value="${escapeHtml(session.profile?.full_name || "")}"></label>
      <label>Telefon<input name="phone" value="${escapeHtml(session.profile?.phone || "")}"></label>
      <label>Bio<textarea name="bio" rows="3">${escapeHtml(session.profile?.bio || "")}</textarea></label>
        <button class="btn" type="submit">Gem</button>
        ${isManager() ? `<button class="btn-secondary" type="button" data-go="/employee/${session.profile.id}/edit">Ret afdelinger, jobtyper og løn</button>` : ""}
    </form>
  `;
}

function canSeeContent(contentKey) {
  return departmentsFor(session.profile.id).some((department) => contentEnabled(department.id, contentKey));
}

function renderSettings() {
  return `
    <div class="page stack">
      <div class="page-header">
        <h1>Indstillinger</h1>
        <button class="btn-danger" id="logout-btn">Log ud</button>
      </div>
      ${session.memberships.length > 1 ? `
        <section class="card stack">
          <h2>Organisation</h2>
          ${session.memberships.map((membership) => `
            <button class="btn-secondary" data-org="${membership.id}">${escapeHtml(membership.organisations?.name || "Organisation")}</button>
          `).join("")}
        </section>
      ` : ""}
      ${isManager() && isComputer() ? `
        <section class="card stack">
          <h2>Organisations indstillinger</h2>
          <p class="muted">Afdelinger, åbningstider og hvilket indhold hver afdeling har adgang til.</p>
          <button class="btn" data-go="/org-settings">Åbn organisationsindstillinger</button>
        </section>
      ` : ""}
      <section class="card stack">
        <h2>Profil</h2>
        <label class="toggle-row"><input type="checkbox" id="show-phone" ${session.profile?.show_phone === false ? "" : "checked"}><span>Vis telefonnummer på profilen</span></label>
        <label class="toggle-row"><input type="checkbox" id="show-tenure" ${session.profile?.show_tenure === false ? "" : "checked"}><span>Vis hvor længe du har været ansat</span></label>
        <label class="toggle-row"><input type="checkbox" id="vacation-mode" ${session.profile?.vacation_mode ? "checked" : ""}><span>Ferietilstand</span></label>
        <p class="muted">Ferietilstand slår notifikationer fra og vises på din profil.</p>
      </section>
    </div>
  `;
}

function renderOrgSettings() {
  return `
    <div class="page stack">
      <button class="btn-secondary" data-go="/settings">Tilbage</button>
      <h1>Organisations indstillinger</h1>
      <section class="card stack">
        <h2>Logo</h2>
        <div class="logo-grid">
          <div class="stack">
            <strong>Light mode</strong>
            ${organisationLogoUrl(false) ? `<img class="logo-preview" src="${escapeHtml(currentOrganisation()?.logo_url || organisationLogoUrl(false))}" alt="Light mode logo">` : `<p class="muted">Intet logo</p>`}
            <label>Upload<input type="file" id="logo-light-file" accept="image/*"></label>
            <label>Logo URL<input id="logo-light-url" value="${escapeHtml(currentOrganisation()?.logo_url || "")}" placeholder="https://"></label>
          </div>
          <div class="stack">
            <strong>Dark mode</strong>
            ${currentOrganisation()?.logo_url_dark ? `<img class="logo-preview dark" src="${escapeHtml(currentOrganisation().logo_url_dark)}" alt="Dark mode logo">` : `<p class="muted">Intet logo</p>`}
            <label>Upload<input type="file" id="logo-dark-file" accept="image/*"></label>
            <label>Logo URL<input id="logo-dark-url" value="${escapeHtml(currentOrganisation()?.logo_url_dark || "")}" placeholder="https://"></label>
          </div>
        </div>
        <button class="btn" id="save-logos">Gem logoer</button>
      </section>
      <h2>Afdelinger</h2>
      <div class="department-grid">
        ${session.departments.map((department) => `
          <button class="card department-card" data-department-settings="${department.id}">
            <strong>${escapeHtml(department.name)}</strong>
            <div class="muted">${jobsForDepartment(department.id).length} jobtyper</div>
          </button>
        `).join("")}
        <button class="card department-card add-card" data-modal="add-department">
          <strong>Tilføj afdeling</strong>
        </button>
      </div>
    </div>
  `;
}

function renderDepartmentSettingsModal() {
  const department = session.departments.find((item) => item.id === state.modalData?.departmentId);
  if (!department) return "";
  const workplaceRow = session.workplaces.find((item) => item.department_id === department.id);
  return `
    <div class="modal-backdrop"><div class="modal stack">
      <div class="spread">
        <h2>${escapeHtml(department.name)}</h2>
        ${workplaceRow ? `<button class="btn-secondary" data-go="/opening-hours?workplace=${workplaceRow.id}">Åbningstider</button>` : `<span></span>`}
      </div>
      <form class="name-row" data-rename-department="${department.id}">
        <input name="name" value="${escapeHtml(department.name)}" aria-label="Navn">
        <button class="btn-secondary" type="submit">Gem navn</button>
      </form>
      <h3>Jobtyper</h3>
      ${jobsForDepartment(department.id).map((job) => {
        const link = session.departmentJobs.find((item) => item.department_id === department.id && item.job_id === job.id);
        return `
          <div class="spread">
            <span>${escapeHtml(job.name)}</span>
            <label class="color-circle" style="background:${escapeHtml(job.color || "#34C759")}">
              <input type="color" data-job-color="${job.id}" value="${escapeHtml(job.color || "#34C759")}">
            </label>
            <button class="btn-danger" data-remove-department-job="${link?.id || ""}">Fjern</button>
          </div>
        `;
      }).join("") || `<p class="muted">Ingen jobtyper endnu.</p>`}
      ${state.showNewJob ? `
        <form class="stack" data-add-department-job="${department.id}">
          <label>Ny jobtype<input name="name" required autofocus></label>
          <button class="btn-secondary" type="submit">Tilføj jobtype</button>
        </form>
      ` : `<button class="btn-secondary" id="show-new-job">Ny jobtype</button>`}
      <div class="spread department-actions">
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
        <button class="btn-danger" data-delete-department="${department.id}">Slet afdeling</button>
      </div>
    </div></div>
  `;
}

function checklistDayRows(departmentId, offset, { includeCompleted, carriedOnlyOpen }) {
  const date = addDays(new Date(), -offset);
  const due = dateKey(date);
  const weekdayNumber = isoWeekday(date);
  return session.checklistItems
    .filter((item) => item.department_id === departmentId && item.weekday === weekdayNumber)
    .sort((a, b) => a.sort_order - b.sort_order)
    .flatMap((item) => {
      const completion = session.checklistCompletions.find((entry) => entry.item_id === item.id && entry.due_on === due);
      if (carriedOnlyOpen && completion) return [];
      if (!includeCompleted && completion) return [];
      return [{ item, due, carried: offset > 0 && Number(state.checklistHistoryOffset) === 0, completion, date }];
    });
}

function selectedChecklistDate() {
  return state.checklistDate ? new Date(`${state.checklistDate}T12:00:00`) : new Date();
}

function checklistOccurrences(departmentId) {
  const selected = selectedChecklistDate();
  const todayKey = dateKey(new Date());
  const selectedKey = dateKey(selected);
  if (selectedKey === todayKey) {
    const rows = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      rows.push(...checklistDayRows(departmentId, offset, { includeCompleted: offset === 0, carriedOnlyOpen: offset > 0 }));
    }
    return rows.map((row) => ({ ...row, canToggle: true }));
  }
  const offset = Math.round((new Date(`${todayKey}T12:00:00`) - selected) / 86400000);
  const canToggle = offset >= 0 && offset <= 6;
  return checklistDayRows(departmentId, offset, { includeCompleted: true, carriedOnlyOpen: false }).map((row) => ({ ...row, canToggle }));
}

function renderChecklistDateStrip() {
  const selectedKey = dateKey(selectedChecklistDate());
  const cards = [];
  for (let offset = -7; offset <= 7; offset += 1) {
    const date = addDays(new Date(), offset);
    const key = dateKey(date);
    cards.push(`
      <button class="date-card ${key === selectedKey ? "selected" : ""}" data-checklist-date="${key}" id="checklist-date-${key}">
        <span>${weekday(date).slice(0, 3)}</span>
        <strong>${date.getDate()}</strong>
      </button>
    `);
  }
  return `<div class="date-strip" id="checklist-date-strip">${cards.join("")}</div>`;
}

function renderChecklists() {
  const departments = checklistDepartments();
  const departmentId = state.checklistDepartmentId && departments.some((item) => item.id === state.checklistDepartmentId)
    ? state.checklistDepartmentId
    : departments[0]?.id;
  return `
    <div class="page stack">
      <div class="page-header">
        <h1>Tjeklister</h1>
        ${isManager() && isComputer() && departmentId ? `<button class="btn" data-modal="edit-checklist">Rediger tjekliste</button>` : ""}
      </div>
      ${departments.length ? `
        ${renderChecklistDateStrip()}
        ${departments.map((department) => {
          const occurrences = checklistOccurrences(department.id);
          return `
            <section class="card">
              <h2>${escapeHtml(department.name)}</h2>
              ${occurrences.length ? occurrences.map((row) => `
                <label class="checklist-item">
                  <input type="checkbox" data-complete-item="${row.item.id}" data-due="${row.due}" ${row.completion ? "checked" : ""} ${row.canToggle ? "" : "disabled"}>
                  <span class="checklist-copy">
                    <span class="checklist-title">${escapeHtml(row.item.title)}</span>
                    ${row.carried ? `<span class="checklist-meta">Overført fra ${day(row.date)}</span>` : ""}
                    ${row.completion ? `<span class="checklist-meta">${escapeHtml(displayName(colleague(row.completion.completed_by)))}</span>` : ""}
                  </span>
                </label>
              `).join("") : `<p class="muted">Ingen punkter.</p>`}
            </section>
          `;
        }).join("")}
      ` : `<p class="muted">Du har ingen afdeling med adgang til tjeklister.</p>`}
    </div>
  `;
}

function renderChecklistEditorModal() {
  const departments = checklistDepartments();
  const departmentId = state.checklistDepartmentId && departments.some((item) => item.id === state.checklistDepartmentId)
    ? state.checklistDepartmentId
    : departments[0]?.id;
  const names = ["", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag", "Søndag"];
  return `
    <div class="modal-backdrop"><div class="modal stack">
      <h2>Rediger tjekliste</h2>
      <label>Afdeling
        <select id="checklist-department">
          ${departments.map((department) => `<option value="${department.id}" ${department.id === departmentId ? "selected" : ""}>${escapeHtml(department.name)}</option>`).join("")}
        </select>
      </label>
      <label>Ugedag
        <select id="checklist-weekday">
          ${[1,2,3,4,5,6,7].map((dayNum) => `<option value="${dayNum}" ${dayNum === Number(state.checklistWeekday) ? "selected" : ""}>${names[dayNum]}</option>`).join("")}
        </select>
      </label>
      ${session.checklistItems.filter((item) => item.department_id === departmentId && item.weekday === Number(state.checklistWeekday)).map((item) => `
        <form class="spread" data-edit-checklist="${item.id}">
          <input name="title" value="${escapeHtml(item.title)}">
          <button class="btn-secondary" type="submit">Gem</button>
          <button class="btn-danger" type="button" data-delete-checklist="${item.id}">Slet</button>
        </form>
      `).join("") || `<p class="muted">Ingen punkter på denne ugedag.</p>`}
      <form class="stack" id="add-checklist-form">
        <label>Nyt punkt<input name="title" required></label>
        <button class="btn" type="submit">Tilføj punkt</button>
      </form>
      <button class="btn-secondary" type="button" data-close-modal>Luk</button>
    </div></div>
  `;
}

function renderLightbox() {
  return `
    <div class="lightbox" id="lightbox">
      <button class="lightbox-close" id="lightbox-close">×</button>
      <img id="lightbox-image" src="${escapeHtml(state.lightbox.url)}" alt="" style="transform: translate(${state.lightbox.x}px, ${state.lightbox.y}px) scale(${state.lightbox.scale})">
    </div>
  `;
}

function renderOpeningHours() {
  const names = ["", "Mandag", "Tirsdag", "Onsdag", "Torsdag", "Fredag", "Lørdag", "Søndag"];
  const workplaceId = new URLSearchParams(state.route.query).get("workplace");
  const workplaceRow = session.workplaces.find((item) => item.id === workplaceId) || session.workplaces[0];
  return `
    <div class="page stack">
      ${hoursActionsHtml()}
      <h1>Åbningstider${workplaceRow ? ` · ${escapeHtml(workplaceRow.name)}` : ""}</h1>
      <div class="hours-grid">
      ${state.openingHours.map((hour) => {
        const firstJob = state.openingJobs.find((job) => job.weekday === hour.weekday && job.name === "1. person");
        const extraStaff = state.openingJobs
          .filter((job) => job.weekday === hour.weekday && job.name !== "1. person" && !job.removed)
          .sort((a, b) => a.name.localeCompare(b.name, "da"));
        const firstStart = (firstJob?.starts_at || hour.opens_at || "11:30:00").slice(0, 5);
        const firstEnd = (firstJob?.ends_at || hour.closes_at || "21:00:00").slice(0, 5);
        return `
        <section class="card stack">
          <div class="spread">
            <h2>${names[hour.weekday]}</h2>
            <label class="row open-toggle"><input type="checkbox" data-open="${hour.id}" ${hour.is_closed ? "" : "checked"}> Åbent</label>
          </div>
          ${hour.is_closed ? "" : `
            <div class="staff-block">
              <strong>1. person</strong>
              <div class="staff-times">
                <select data-first-start="${hour.weekday}">${timeOptions(firstStart)}</select>
                <select data-first-end="${hour.weekday}">${timeOptions(firstEnd)}</select>
              </div>
            </div>
            ${extraStaff.map((job) => `
              <div class="staff-block">
                <div class="spread">
                  <strong>${escapeHtml(job.name)}</strong>
                  <button class="staff-remove" type="button" data-remove-staff="${job.id}" title="Fjern">-</button>
                </div>
                <div class="staff-times">
                  <select data-job-start="${job.id}">${timeOptions(job.starts_at.slice(0, 5))}</select>
                  <select data-job-end="${job.id}">${timeOptions(job.ends_at.slice(0, 5))}</select>
                </div>
              </div>
            `).join("")}
            <button class="btn-secondary" type="button" data-add-staff="${hour.weekday}">Tilføj personale</button>
          `}
        </section>
      `;
      }).join("")}
      </div>
    </div>
  `;
}

function rememberHoursBaseline() {
  state.hoursBaseline = {
    hours: structuredClone(state.openingHours),
    jobs: structuredClone(state.openingJobs),
  };
}

function hoursAreDirty() {
  const baseline = state.hoursBaseline;
  if (!baseline) return false;
  const hourKey = (hour) => `${hour.id}:${hour.is_closed ? 1 : 0}:${String(hour.opens_at || "").slice(0, 5)}:${String(hour.closes_at || "").slice(0, 5)}`;
  const jobKey = (job) => `${job.weekday}:${job.name}:${String(job.starts_at || "").slice(0, 5)}:${String(job.ends_at || "").slice(0, 5)}`;
  const hoursNow = state.openingHours.map(hourKey).join("|");
  const hoursWas = baseline.hours.map(hourKey).join("|");
  const jobsNow = state.openingJobs.filter((job) => !job.removed).map(jobKey).sort().join("|");
  const jobsWas = baseline.jobs.map(jobKey).sort().join("|");
  return hoursNow !== hoursWas || jobsNow !== jobsWas;
}

function hoursActionsHtml() {
  const dirty = hoursAreDirty();
  const animate = dirty !== state.hoursActionsDirty;
  state.hoursActionsDirty = dirty;
  if (!dirty) {
    return `<div class="hours-actions" id="hours-actions"><button class="btn-secondary ${animate ? "hours-action-in" : ""}" data-go="/org-settings">Tilbage</button></div>`;
  }
  return `
    <div class="hours-actions" id="hours-actions">
      <button class="btn ${animate ? "hours-action-in" : ""}" id="save-hours">Gem og gå tilbage</button>
      <button class="btn-secondary ${animate ? "hours-action-in" : ""}" id="discard-hours">Slet ændringer</button>
    </div>
  `;
}

function syncHoursActions() {
  const host = document.getElementById("hours-actions");
  if (!host) return;
  const dirty = hoursAreDirty();
  if (dirty === state.hoursActionsDirty) return;
  host.outerHTML = hoursActionsHtml();
  bindHoursActions();
}

function bindHoursActions() {
  document.querySelector("#hours-actions [data-go]")?.addEventListener("click", () => go("/org-settings"));
  document.getElementById("discard-hours")?.addEventListener("click", () => {
    if (!state.hoursBaseline) return;
    state.openingHours = structuredClone(state.hoursBaseline.hours);
    state.openingJobs = structuredClone(state.hoursBaseline.jobs);
    render();
  });
  document.getElementById("save-hours")?.addEventListener("click", async () => {
    captureOpeningHoursForm();
    const workplaceId = new URLSearchParams(state.route.query).get("workplace") || session.workplaces[0]?.id;
    const hours = state.openingHours.map((hour) => ({ ...hour }));
    await run(async () => {
      await saveOpeningHours(hours);
      const departmentId = workplace(workplaceId)?.department_id;
      for (const job of state.openingJobs.filter((item) => item.removed && !item.pending)) {
        await deleteOpeningHourJob(job.id);
      }
      for (const hour of hours) {
        if (hour.is_closed) continue;
        const first = state.openingJobs.find((job) => job.weekday === hour.weekday && job.name === "1. person" && !job.removed);
        if (first) {
          await updateOpeningHourJob(first.id, hour.opens_at, hour.closes_at);
        } else if (workplaceId) {
          await insertOpeningHourJob({
            id: crypto.randomUUID(),
            organisation_id: currentOrganisation().id,
            workplace_id: workplaceId,
            weekday: hour.weekday,
            name: "1. person",
            job_id: session.jobs.find((job) => job.name === "1. person")?.id || null,
            starts_at: hour.opens_at,
            ends_at: hour.closes_at,
          });
        }
        for (const job of state.openingJobs.filter((item) => item.weekday === hour.weekday && item.name !== "1. person" && !item.removed)) {
          if (departmentId && !jobsForDepartment(departmentId).some((item) => item.name === job.name)) {
            await addDepartmentJob(departmentId, job.name);
          }
          if (job.pending) {
            await insertOpeningHourJob({
              id: job.id,
              organisation_id: job.organisation_id,
              workplace_id: job.workplace_id,
              weekday: job.weekday,
              name: job.name,
              job_id: session.jobs.find((item) => item.name === job.name)?.id || job.job_id || null,
              starts_at: job.starts_at,
              ends_at: job.ends_at,
            });
          } else {
            await updateOpeningHourJob(job.id, job.starts_at, job.ends_at);
          }
        }
      }
    });
    if (!state.error) go("/org-settings");
  });
}

function captureOpeningHoursForm() {
  for (const hour of state.openingHours) {
    const open = document.querySelector(`[data-open="${hour.id}"]`);
    if (open) hour.is_closed = !open.checked;
    const start = document.querySelector(`[data-first-start="${hour.weekday}"]`)?.value;
    const end = document.querySelector(`[data-first-end="${hour.weekday}"]`)?.value;
    if (start) hour.opens_at = `${start}:00`;
    if (end) hour.closes_at = `${end}:00`;
    const first = state.openingJobs.find((job) => job.weekday === hour.weekday && job.name === "1. person");
    if (first && start && end) {
      first.starts_at = `${start}:00`;
      first.ends_at = `${end}:00`;
    }
    for (const job of state.openingJobs.filter((item) => item.weekday === hour.weekday && item.name !== "1. person")) {
      const jobStart = document.querySelector(`[data-job-start="${job.id}"]`)?.value;
      const jobEnd = document.querySelector(`[data-job-end="${job.id}"]`)?.value;
      if (jobStart) job.starts_at = `${jobStart}:00`;
      if (jobEnd) job.ends_at = `${jobEnd}:00`;
    }
  }
}

function timeOptions(selected) {
  const current = String(selected || "11:30").slice(0, 5);
  const options = [];
  for (let hour = 0; hour < 24; hour += 1) {
    for (const minute of [0, 15, 30, 45]) {
      const value = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
      options.push(`<option value="${value}" ${value === current ? "selected" : ""}>${value}</option>`);
    }
  }
  return options.join("");
}

function scheduleJobs(schedule = session.schedules.find((item) => item.id === state.route.id)) {
  const workplaceRow = workplace(schedule?.workplace_id);
  const departmentId = workplaceRow?.department_id
    || session.departments.find((department) => department.name === workplaceRow?.name)?.id;
  return departmentId ? jobsForDepartment(departmentId) : [];
}

function jobPicker(jobs, selectedId) {
  return `
    <select name="jobId">
      ${jobs.map((job) => `<option value="${job.id}" ${job.id === selectedId ? "selected" : ""}>${escapeHtml(job.name)}</option>`).join("")}
    </select>
  `;
}

function renderPlaceholder(title) {
  return `<div class="page card"><h1>${title}</h1><p class="muted">Kommer snart.</p></div>`;
}

function renderModal() {
  if (state.modal === "clockout") {
    return `
      <div class="modal-backdrop"><form class="modal stack" id="clockout-form">
        <h2>Stempel ud</h2>
        <label>Kommentar til chefen<textarea name="comment"></textarea></label>
        <button class="btn" type="submit">Afslut vagt</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "adhoc") {
    const departments = isManager() ? session.departments : departmentsFor(session.profile.id);
    const selectedDepartment = state.modalData?.departmentId || departments[0]?.id;
    const people = [...session.colleagues].sort((a, b) => {
      const aIn = departmentsFor(a.id).some((item) => item.id === selectedDepartment) ? 0 : 1;
      const bIn = departmentsFor(b.id).some((item) => item.id === selectedDepartment) ? 0 : 1;
      return aIn - bIn || displayName(a).localeCompare(displayName(b), "da");
    });
    const selectedUser = isManager() ? (state.modalData?.userId || session.profile.id) : session.profile.id;
    const jobs = [...session.jobs].sort((a, b) => {
      const aMine = jobsFor(selectedUser).some((item) => item.id === a.id) ? 0 : 1;
      const bMine = jobsFor(selectedUser).some((item) => item.id === b.id) ? 0 : 1;
      return aMine - bMine || a.name.localeCompare(b.name, "da");
    });
    const start = toLocalInput(new Date());
    const end = toLocalInput(new Date(Date.now() + 8 * 3600000));
    return `
      <div class="modal-backdrop"><form class="modal stack" id="adhoc-form">
        <h2>Ny vagt</h2>
        <label>Afdeling
          <select name="departmentId" ${isManager() ? "" : "disabled"}>
            ${departments.map((item) => `<option value="${item.id}" ${item.id === selectedDepartment ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}
          </select>
        </label>
        <label>Person
          <select name="userId" ${isManager() ? "" : "disabled"}>
            ${people.map((person) => `<option value="${person.id}" ${person.id === selectedUser ? "selected" : ""}>${escapeHtml(displayName(person))}</option>`).join("")}
          </select>
        </label>
        <label>Jobtype
          <select name="jobId">${jobs.map((job) => `<option value="${job.id}">${escapeHtml(job.name)}</option>`).join("")}</select>
        </label>
        <label>Start<input type="datetime-local" name="startsAt" value="${start}"></label>
        <label>Slut<input type="datetime-local" name="endsAt" value="${end}"></label>
        <button class="btn" type="submit">${selectedUser === session.profile.id ? "Opret vagt og stemple ind" : "Opret vagt"}</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "new-chat") {
    return `
      <div class="modal-backdrop"><form class="modal stack" id="new-chat-form">
        <h2>Ny chat</h2>
        <label>Type
          <select name="mode" id="chat-mode">
            <option value="direct">Direkte</option>
            <option value="group">Gruppe</option>
          </select>
        </label>
        <label>Kollega
          <select name="userId">${session.colleagues.filter((person) => person.id !== session.profile.id).map((person) => `<option value="${person.id}">${escapeHtml(displayName(person))}</option>`).join("")}</select>
        </label>
        <label>Gruppenavn<input name="title"></label>
        <div class="stack">
          ${session.colleagues.filter((person) => person.id !== session.profile.id).map((person) => `
            <label class="row"><input type="checkbox" name="members" value="${person.id}"> ${escapeHtml(displayName(person))}</label>
          `).join("")}
        </div>
        <button class="btn" type="submit">Opret</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "new-schedule") {
    const now = new Date();
    return `
      <div class="modal-backdrop"><form class="modal stack" id="schedule-form">
        <h2>Ny vagtplan</h2>
        <label>Arbejdssted
          <select name="workplaceId">${session.workplaces.map((item) => `<option value="${item.id}">${escapeHtml(item.name)}</option>`).join("")}</select>
        </label>
        <label>År<input type="number" name="year" value="${now.getFullYear()}"></label>
        <label>Måned
          <select name="month">
            ${["Januar","Februar","Marts","April","Maj","Juni","Juli","August","September","Oktober","November","December"].map((name, index) => `
              <option value="${index + 1}" ${index === now.getMonth() ? "selected" : ""}>${name}</option>
            `).join("")}
          </select>
        </label>
        <button class="btn" type="submit">Opret fra åbningstider</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "add-shift") {
    const dayDate = state.modalData?.day ? new Date(state.modalData.day) : new Date();
    const start = new Date(dayDate);
    start.setHours(11, 30, 0, 0);
    const end = new Date(dayDate);
    end.setHours(21, 0, 0, 0);
    return `
      <div class="modal-backdrop"><form class="modal stack" id="add-shift-form">
        <h2>Ny vagt</h2>
        <label>Start<input type="datetime-local" name="startsAt" value="${toLocalInput(start)}"></label>
        <label>Slut<input type="datetime-local" name="endsAt" value="${toLocalInput(end)}"></label>
        <label>Jobtype${jobPicker(scheduleJobs(session.schedules.find((item) => item.id === state.route.id)), scheduleJobs(session.schedules.find((item) => item.id === state.route.id))[0]?.id || "")}</label>
        <button class="btn" type="submit">Tilføj</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "edit-shift") {
    const shift = session.shifts.find((item) => item.id === state.modalData?.shiftId);
    if (!shift) return "";
    return `
      <div class="modal-backdrop"><form class="modal stack" id="edit-shift-form">
        <h2>Ret vagt</h2>
        <label>Start<input type="datetime-local" name="startsAt" value="${toLocalInput(shift.starts_at)}"></label>
        <label>Slut<input type="datetime-local" name="endsAt" value="${toLocalInput(shift.ends_at)}"></label>
        <label>Jobtype${jobPicker(scheduleJobs(session.schedules.find((item) => item.id === shift.schedule_id)), shift.job_id || "")}</label>
        <label>Medarbejder
          <select name="assignedUserId">
            <option value="">Ikke tildelt</option>
            ${session.colleagues.map((person) => `<option value="${person.id}" ${person.id === shift.assigned_user_id ? "selected" : ""}>${escapeHtml(displayName(person))}</option>`).join("")}
          </select>
        </label>
        <button class="btn" type="submit">Gem rettelse</button>
        <button class="btn-danger" type="button" id="delete-shift">Slet vagt</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "add-department") {
    return `
      <div class="modal-backdrop"><form class="modal stack" id="add-department-form">
        <h2>Tilføj afdeling</h2>
        <label>Navn<input name="name" required></label>
        <button class="btn" type="submit">Tilføj afdeling</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "department-settings") return renderDepartmentSettingsModal();
  if (state.modal === "edit-checklist") return renderChecklistEditorModal();
  if (state.modal === "add-allowance") {
    return `
      <div class="modal-backdrop"><form class="modal stack" id="allowance-form">
        <h2>Tilføj tillæg</h2>
        <label>Tillæg<input name="name" required></label>
        <label>Beløb<input name="amount" required></label>
        <label>Type
          <select name="unit" id="allowance-unit">
            <option value="hour">Pr. time</option>
            <option value="shift">Pr. vagt</option>
          </select>
        </label>
        <label>Fra<input type="time" name="startsAt" value="18:30"></label>
        <label>Til<input type="time" name="endsAt" value="19:30"></label>
        <button class="btn" type="submit">Tilføj tillæg</button>
        <button class="btn-secondary" type="button" data-close-modal>Luk</button>
      </form></div>
    `;
  }
  if (state.modal === "offer") {
    return `
      <div class="modal-backdrop"><div class="modal stack">
        <h2>Overdrag vagt</h2>
        <button class="btn" data-offer="">Læg vagten ud til alle kollegaer</button>
        ${session.colleagues.filter((person) => person.id !== session.profile.id).map((person) => `
          <button class="btn-secondary" data-offer="${person.id}">${escapeHtml(displayName(person))}</button>
        `).join("")}
        <button class="btn-secondary" data-close-modal>Luk</button>
      </div></div>
    `;
  }
  return "";
}

function currentPage() {
  switch (state.route.name) {
    case "home": return renderHome();
    case "shift": return renderShift();
    case "schedules": return renderSchedules();
    case "schedule": return renderSchedule();
    case "chats": return renderChats();
    case "chat": return state.route.section === "info" ? renderChatInfo() : renderChat();
    case "employees": return renderEmployees();
    case "invite": return isManager() ? renderInvite() : renderEmployees();
    case "employee": return state.route.query.includes("edit") || location.hash.endsWith("/edit") ? renderEmployeeEdit() : renderEmployee();
    case "hours": return renderHours();
    case "notifications": return renderNotifications();
    case "profile": return renderProfile();
    case "settings": return renderSettings();
    case "org-settings": return isManager() && isComputer() ? renderOrgSettings() : renderSettings();
    case "opening-hours": return isManager() && isComputer() ? renderOpeningHours() : renderSettings();
    case "checklists": return renderChecklists();
    case "handbooks": return renderPlaceholder("Håndbøger");
    case "courses": return renderPlaceholder("Kurser");
    case "surveys": return renderPlaceholder("Spørgeskemaer");
    default: return renderHome();
  }
}

function render() {
  const root = document.getElementById("app");
  if (session.bootstrapping) {
    root.innerHTML = `<div class="auth-wrap"><p>Indlæser...</p></div>`;
    return;
  }
  if (!session.authenticated) {
    root.innerHTML = renderAuth();
    bind();
    return;
  }
  if (!session.memberships.length) {
    root.innerHTML = renderOnboarding();
    bind();
    return;
  }
  if (state.route.name === "employee" && location.hash.endsWith("/edit")) {
    root.innerHTML = renderShell(renderEmployeeEdit());
  } else {
    root.innerHTML = renderShell(currentPage());
  }
  bind();
}

async function loadChatIfNeeded() {
  if (state.route.name !== "chat" || !state.route.id) return;
  await markConversationRead(state.route.id);
  state.chatMessages = await loadMessages(state.route.id);
  for (const message of state.chatMessages) {
    if (message.image_path && !state.imageUrls[message.id]) {
      try {
        state.imageUrls[message.id] = await signedImageUrl(message.image_path);
      } catch {}
    }
  }
}

async function loadHoursIfNeeded() {
  if (state.route.name !== "opening-hours") return;
  const workplaceId = new URLSearchParams(state.route.query).get("workplace") || session.workplaces[0]?.id;
  if (!workplaceId) return;
  state.openingHours = await loadOpeningHours(workplaceId);
  state.openingJobs = await loadOpeningHourJobs(workplaceId);
  rememberHoursBaseline();
}

function bind() {
  document.querySelectorAll("[data-go]").forEach((element) => {
    element.addEventListener("click", () => go(element.dataset.go));
  });
  document.querySelectorAll("[data-close-modal]").forEach((element) => {
    element.addEventListener("click", () => { state.modal = null; render(); });
  });
  document.querySelectorAll("[data-modal]").forEach((element) => {
    element.addEventListener("click", () => {
      state.modal = element.dataset.modal;
      state.modalData = { shiftId: element.dataset.shift };
      render();
    });
  });
  document.querySelectorAll("[data-add-day]").forEach((element) => {
    element.addEventListener("click", (event) => {
      event.stopPropagation();
      state.modal = "add-shift";
      state.modalData = { day: element.dataset.addDay };
      render();
    });
  });
  document.getElementById("auth-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    if (state.route.name === "signup") await signUp(data.get("fullName"), data.get("email"), data.get("password"));
    else await signIn(data.get("email"), data.get("password"));
    render();
  });
  document.getElementById("onboard-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    await run(async () => {
      await updateProfile(data.get("fullName"), session.profile?.phone);
      await createOrganisation(data.get("organisationName"), data.get("workplaceName"), data.get("address"));
    });
  });
  document.getElementById("logout-btn")?.addEventListener("click", async () => {
    await signOut();
    go("/login");
    render();
  });
  document.querySelectorAll("[data-clockin]").forEach((element) => {
    element.addEventListener("click", () => run(() => clockIn(session.shifts.find((shift) => shift.id === element.dataset.clockin))));
  });
  document.querySelectorAll("[data-clock]").forEach((element) => {
    element.addEventListener("click", () => {
      if (element.dataset.clock === "out") {
        state.modal = "clockout";
        render();
      } else {
        run(() => clockIn(session.shifts.find((shift) => shift.id === element.dataset.shift)));
      }
    });
  });
  document.getElementById("clockout-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const comment = new FormData(event.target).get("comment");
    state.modal = null;
    run(() => clockOut(comment));
  });
  document.getElementById("adhoc-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    const userId = data.get("userId") || session.profile.id;
    const departmentId = data.get("departmentId") || departmentsFor(session.profile.id)[0]?.id;
    state.modal = null;
    run(() => createAndClockIn(userId, departmentId, data.get("jobId"), new Date(data.get("startsAt")).toISOString(), new Date(data.get("endsAt")).toISOString()));
  });
  document.querySelector("#adhoc-form [name=departmentId]")?.addEventListener("change", (event) => {
    state.modalData = { ...(state.modalData || {}), departmentId: event.target.value };
    render();
  });
  document.querySelector("#adhoc-form [name=userId]")?.addEventListener("change", (event) => {
    state.modalData = { ...(state.modalData || {}), userId: event.target.value };
    render();
  });
  document.querySelectorAll("[data-transfer]").forEach((element) => {
    element.addEventListener("click", () => run(() => respondToTransfer(element.dataset.transfer, element.dataset.accept === "1")));
  });
  document.querySelectorAll("[data-shift-open]").forEach((element) => {
    element.addEventListener("click", () => {
      const shift = session.shifts.find((item) => item.id === element.dataset.shiftOpen);
      if (element.dataset.wish === "1") run(() => toggleUnavailability(shift));
      else if (isManager()) {
        state.modal = "edit-shift";
        state.modalData = { shiftId: shift.id };
        render();
      } else go(`/shift/${shift.id}`);
    });
  });
  document.querySelectorAll("[data-status]").forEach((element) => {
    element.addEventListener("click", () => run(() => setScheduleStatus(state.route.id, element.dataset.status)));
  });
  document.getElementById("schedule-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    state.modal = null;
    run(() => generateSchedule(data.get("workplaceId"), Number(data.get("year")), Number(data.get("month"))));
  });
  document.getElementById("add-shift-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    const schedule = session.schedules.find((item) => item.id === state.route.id);
    state.modal = null;
    const job = session.jobs.find((item) => item.id === data.get("jobId"));
    run(() => addShift(schedule, new Date(data.get("startsAt")).toISOString(), new Date(data.get("endsAt")).toISOString(), job?.id));
  });
  document.getElementById("edit-shift-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    const shift = session.shifts.find((item) => item.id === state.modalData.shiftId);
    const job = session.jobs.find((item) => item.id === data.get("jobId"));
    state.modal = null;
    run(() => updateShift({
      ...shift,
      starts_at: new Date(data.get("startsAt")).toISOString(),
      ends_at: new Date(data.get("endsAt")).toISOString(),
      job_id: job?.id || null,
      position_label: job?.name || shift.position_label,
      assigned_user_id: data.get("assignedUserId") || null,
    }));
  });
  document.getElementById("schedule-search")?.addEventListener("input", (event) => {
    state.scheduleQuery = event.target.value;
    render();
    document.getElementById("schedule-search")?.focus();
  });
  document.getElementById("schedule-active")?.addEventListener("change", (event) => {
    run(() => setScheduleActive(state.route.id, event.target.checked));
  });
  document.querySelectorAll("[data-open]").forEach((element) => {
    element.addEventListener("change", () => {
      captureOpeningHoursForm();
      const hour = state.openingHours.find((item) => item.id === element.dataset.open);
      if (hour) hour.is_closed = !element.checked;
      render();
    });
  });
  document.querySelectorAll("[data-first-start], [data-first-end], [data-job-start], [data-job-end]").forEach((element) => {
    element.addEventListener("change", () => {
      captureOpeningHoursForm();
      syncHoursActions();
    });
  });
  document.querySelectorAll("[data-remove-staff]").forEach((element) => {
    element.addEventListener("click", () => {
      captureOpeningHoursForm();
      const job = state.openingJobs.find((item) => item.id === element.dataset.removeStaff);
      if (!job) return;
      if (job.pending) state.openingJobs = state.openingJobs.filter((item) => item.id !== job.id);
      else job.removed = true;
      render();
    });
  });
  document.getElementById("show-new-job")?.addEventListener("click", () => {
    state.showNewJob = true;
    render();
  });
  document.getElementById("delete-shift")?.addEventListener("click", () => {
    const shift = session.shifts.find((item) => item.id === state.modalData.shiftId);
    const held = shift && new Date(shift.ends_at) < new Date();
    if (!confirm(held ? "Vagten er allerede afholdt. Vil du slette den?" : "Vil du slette vagten?")) return;
    state.modal = null;
    run(() => deleteShift(state.modalData.shiftId));
  });
  document.getElementById("delete-draft")?.addEventListener("click", () => {
    const schedule = session.schedules.find((item) => item.id === state.route.id);
    const published = schedule?.status === "published";
    if (!confirm(published ? "Vil du slette den offentliggjorte vagtplan?" : "Vil du slette vagtplanen?")) return;
    run(async () => {
      await deleteSchedule(state.route.id);
      go("/schedules");
    });
  });
  document.querySelectorAll("[data-offer]").forEach((element) => {
    element.addEventListener("click", () => {
      const shift = session.shifts.find((item) => item.id === state.modalData.shiftId);
      state.modal = null;
      run(() => offerShift(shift, element.dataset.offer || null));
    });
  });
  const chatBody = document.getElementById("chat-body");
  chatBody?.addEventListener("input", (event) => {
    state.chatDraft = event.target.value;
  });
  chatBody?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      document.getElementById("chat-form")?.requestSubmit();
    }
  });
  document.getElementById("chat-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const body = new FormData(event.target).get("body") || "";
    const file = document.getElementById("chat-file")?.files?.[0] || null;
    if (!String(body).trim() && !file) return;
    run(async () => {
      await sendMessage(state.route.id, body, file);
      state.chatDraft = "";
      await loadChatIfNeeded();
    });
  });
  document.getElementById("new-chat-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    state.modal = null;
    run(async () => {
      const conversation = data.get("mode") === "group"
        ? await createGroupConversation(data.get("title"), data.getAll("members"))
        : await openDirectConversation(data.get("userId"));
      go(`/chat/${conversation.id}`);
    });
  });
  document.querySelectorAll("[data-chat-user]").forEach((element) => {
    element.addEventListener("click", () => run(async () => {
      const conversation = await openDirectConversation(element.dataset.chatUser);
      go(`/chat/${conversation.id}`);
    }));
  });
  document.getElementById("invite-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    run(async () => {
      await inviteEmployee(data.get("email"), data.get("role"));
      go("/employees");
    });
  });
  document.getElementById("pay-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const rate = Number(String(new FormData(event.target).get("hourlyRate")).replace(",", "."));
    run(() => saveHourlyRate(state.route.id, rate));
  });
  document.getElementById("allowance-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    state.modal = null;
    run(() => addAllowance(
      state.route.id,
      data.get("name"),
      Number(String(data.get("amount")).replace(",", ".")),
      data.get("unit"),
      data.get("startsAt"),
      data.get("endsAt"),
    ));
  });
  document.querySelectorAll("[data-delete-allowance]").forEach((element) => {
    element.addEventListener("click", () => run(() => deleteAllowance(element.dataset.deleteAllowance)));
  });
  document.querySelectorAll("[data-add-department-job]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = new FormData(form).get("name")?.trim();
      if (name) {
        state.showNewJob = false;
        run(() => addDepartmentJob(form.dataset.addDepartmentJob, name));
      }
    });
  });
  document.querySelectorAll("[data-remove-department-job]").forEach((element) => {
    element.addEventListener("click", () => {
      if (element.dataset.removeDepartmentJob) run(() => removeDepartmentJob(element.dataset.removeDepartmentJob));
    });
  });
  document.getElementById("checklist-older")?.addEventListener("click", () => {
    state.checklistHistoryOffset = Math.min(6, Number(state.checklistHistoryOffset) + 1);
    render();
  });
  document.getElementById("checklist-newer")?.addEventListener("click", () => {
    state.checklistHistoryOffset = Math.max(0, Number(state.checklistHistoryOffset) - 1);
    render();
  });
  document.querySelectorAll("[data-enlarge]").forEach((element) => {
    element.addEventListener("click", () => {
      state.lightbox = { url: element.dataset.enlarge, scale: 1, x: 0, y: 0 };
      render();
    });
  });
  document.getElementById("lightbox-close")?.addEventListener("click", () => {
    state.lightbox = null;
    render();
  });
  document.getElementById("lightbox")?.addEventListener("click", (event) => {
    if (event.target.id === "lightbox") {
      state.lightbox = null;
      render();
    }
  });
  const lightboxImage = document.getElementById("lightbox-image");
  lightboxImage?.addEventListener("wheel", (event) => {
    event.preventDefault();
    const next = Math.min(6, Math.max(1, state.lightbox.scale + (event.deltaY < 0 ? 0.2 : -0.2)));
    state.lightbox.scale = next;
    lightboxImage.style.transform = `translate(${state.lightbox.x}px, ${state.lightbox.y}px) scale(${next})`;
  }, { passive: false });
  let drag = null;
  lightboxImage?.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX - state.lightbox.x, y: event.clientY - state.lightbox.y };
    lightboxImage.setPointerCapture(event.pointerId);
  });
  lightboxImage?.addEventListener("pointermove", (event) => {
    if (!drag) return;
    state.lightbox.x = event.clientX - drag.x;
    state.lightbox.y = event.clientY - drag.y;
    lightboxImage.style.transform = `translate(${state.lightbox.x}px, ${state.lightbox.y}px) scale(${state.lightbox.scale})`;
  });
  lightboxImage?.addEventListener("pointerup", () => { drag = null; });
  document.getElementById("profile-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    run(() => updateEmployeeProfile(session.profile.id, data.get("fullName"), data.get("phone"), data.get("bio")));
  });
  document.getElementById("edit-profile-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.target);
    run(() => updateEmployeeProfile(state.route.id, data.get("fullName"), data.get("phone"), data.get("bio")));
  });
  document.getElementById("add-department")?.addEventListener("change", (event) => {
    if (event.target.value) run(() => setDepartmentMembership(state.route.id, event.target.value, true));
  });
  document.getElementById("add-job")?.addEventListener("change", (event) => {
    if (event.target.value) run(() => setJobMembership(state.route.id, event.target.value, true));
  });
  document.querySelectorAll("[data-remove-department]").forEach((element) => {
    element.addEventListener("click", () => run(() => setDepartmentMembership(state.route.id, element.dataset.removeDepartment, false)));
  });
  document.querySelectorAll("[data-remove-job]").forEach((element) => {
    element.addEventListener("click", () => run(() => setJobMembership(state.route.id, element.dataset.removeJob, false)));
  });
  document.getElementById("new-job-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = new FormData(event.target).get("name")?.trim();
    if (!name) return;
    run(async () => {
      const job = await createJob(name);
      await setJobMembership(state.route.id, job.id, true);
    });
  });
  document.querySelectorAll("[data-read]").forEach((element) => {
    element.addEventListener("click", () => {
      const notification = session.notifications.find((item) => item.id === element.dataset.read);
      run(() => markNotificationRead(notification));
    });
  });
  const saveSettings = () => run(() => updateProfileSettings({
    showPhone: document.getElementById("show-phone")?.checked !== false,
    showTenure: document.getElementById("show-tenure")?.checked !== false,
    vacationMode: document.getElementById("vacation-mode")?.checked === true,
  }));
  document.getElementById("show-phone")?.addEventListener("change", saveSettings);
  document.getElementById("show-tenure")?.addEventListener("change", saveSettings);
  document.getElementById("vacation-mode")?.addEventListener("change", saveSettings);
  document.getElementById("rename-group-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = new FormData(event.target).get("title");
    run(() => renameGroupConversation(state.route.id, title));
  });
  document.getElementById("add-group-member")?.addEventListener("change", (event) => {
    if (event.target.value) run(() => addGroupMember(state.route.id, event.target.value));
  });
  document.querySelectorAll("[data-remove-member]").forEach((element) => {
    element.addEventListener("click", () => run(() => removeGroupMember(state.route.id, element.dataset.removeMember)));
  });
  document.querySelectorAll("[data-org]").forEach((element) => {
    element.addEventListener("click", () => {
      const membership = session.memberships.find((item) => item.id === element.dataset.org);
      run(() => selectOrganisation(membership));
    });
  });
  bindHoursActions();
  document.querySelectorAll("[data-add-staff]").forEach((element) => {
    element.addEventListener("click", () => {
      captureOpeningHoursForm();
      const weekdayNumber = Number(element.dataset.addStaff);
      const workplaceId = new URLSearchParams(state.route.query).get("workplace") || session.workplaces[0]?.id;
      const names = new Set(state.openingJobs.filter((job) => job.weekday === weekdayNumber && !job.removed).map((job) => job.name));
      names.add("1. person");
      let next = 2;
      while (names.has(`${next}. person`)) next += 1;
      const name = `${next}. person`;
      const hour = state.openingHours.find((item) => item.weekday === weekdayNumber);
      state.openingJobs.push({
        id: crypto.randomUUID(),
        organisation_id: currentOrganisation().id,
        workplace_id: workplaceId,
        weekday: weekdayNumber,
        name,
        job_id: session.jobs.find((job) => job.name === name)?.id || null,
        starts_at: hour?.opens_at || "11:30:00",
        ends_at: hour?.closes_at || "21:00:00",
        pending: true,
      });
      render();
    });
  });
  document.getElementById("add-department-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const name = new FormData(event.target).get("name")?.trim();
    if (name) {
      state.modal = null;
      run(() => createDepartment(name));
    }
  });
  document.querySelectorAll("[data-rename-department]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = new FormData(form).get("name")?.trim();
      if (name) run(() => renameDepartment(form.dataset.renameDepartment, name));
    });
  });
  document.querySelectorAll("[data-delete-department]").forEach((element) => {
    element.addEventListener("click", () => run(() => deleteDepartment(element.dataset.deleteDepartment)));
  });
  document.querySelectorAll("[data-content-access]").forEach((element) => {
    element.addEventListener("change", () => run(() => setContentAccess(element.dataset.contentAccess, element.checked)));
  });
  document.getElementById("checklist-department")?.addEventListener("change", (event) => {
    state.checklistDepartmentId = event.target.value;
    render();
  });
  document.getElementById("checklist-weekday")?.addEventListener("change", (event) => {
    state.checklistWeekday = Number(event.target.value);
    render();
  });
  document.querySelectorAll("[data-complete-item]").forEach((element) => {
    element.addEventListener("change", () => {
      if (element.checked) run(() => completeChecklistItem(element.dataset.completeItem, element.dataset.due));
      else run(() => uncompleteChecklistItem(element.dataset.completeItem, element.dataset.due));
    });
  });
  document.querySelectorAll("[data-checklist-date]").forEach((element) => {
    element.addEventListener("click", () => {
      state.checklistDate = element.dataset.checklistDate;
      render();
    });
  });
  document.getElementById(`checklist-date-${dateKey(selectedChecklistDate())}`)?.scrollIntoView({ inline: "center", block: "nearest" });
  document.getElementById("save-logos")?.addEventListener("click", () => {
    run(async () => {
      let lightUrl = document.getElementById("logo-light-url")?.value?.trim() || "";
      let darkUrl = document.getElementById("logo-dark-url")?.value?.trim() || "";
      const lightFile = document.getElementById("logo-light-file")?.files?.[0];
      const darkFile = document.getElementById("logo-dark-file")?.files?.[0];
      if (lightFile) lightUrl = await uploadOrganisationLogo(lightFile, "light");
      if (darkFile) darkUrl = await uploadOrganisationLogo(darkFile, "dark");
      await saveOrganisationLogos(lightUrl, darkUrl);
    });
  });
  document.querySelectorAll("[data-department-settings]").forEach((element) => {
    element.addEventListener("click", () => {
      state.modal = "department-settings";
      state.modalData = { departmentId: element.dataset.departmentSettings };
      render();
    });
  });
  document.querySelectorAll("[data-job-color]").forEach((element) => {
    element.addEventListener("change", () => run(() => updateJobColor(element.dataset.jobColor, element.value)));
  });
  document.querySelectorAll("[data-hours-period]").forEach((element) => {
    element.addEventListener("click", () => {
      applyHoursPeriod(element.dataset.hoursPeriod);
      render();
    });
  });
  document.getElementById("hours-from")?.addEventListener("change", (event) => {
    state.hoursFrom = event.target.value;
    state.hoursPeriod = "custom";
    render();
  });
  document.getElementById("hours-to")?.addEventListener("change", (event) => {
    state.hoursTo = event.target.value;
    state.hoursPeriod = "custom";
    render();
  });
  document.getElementById("add-checklist-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const title = new FormData(event.target).get("title")?.trim();
    const departmentId = document.getElementById("checklist-department")?.value;
    if (title && departmentId) run(() => addChecklistItem(departmentId, Number(state.checklistWeekday), title));
  });
  document.querySelectorAll("[data-edit-checklist]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const title = new FormData(form).get("title")?.trim();
      if (title) run(() => updateChecklistItem(form.dataset.editChecklist, title));
    });
  });
  document.querySelectorAll("[data-delete-checklist]").forEach((element) => {
    element.addEventListener("click", () => run(() => deleteChecklistItem(element.dataset.deleteChecklist)));
  });
}

async function onRoute() {
  state.route = parseRoute();
  state.modal = null;
  try {
    if (session.authenticated && session.memberships.length) {
      await refreshAll();
      await loadChatIfNeeded();
      await loadHoursIfNeeded();
    }
  } catch (error) {
    state.error = error.message;
  }
  render();
}

window.addEventListener("hashchange", onRoute);
setInterval(() => {
  if (session.openTimeEntry) {
    state.tick = Date.now();
    if (state.route.name === "home") render();
  }
}, 1000);

await bootstrap(render);
await onRoute();
