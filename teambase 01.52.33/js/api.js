import { supabase } from "./client.js";
import { SUPABASE_URL } from "./config.js";
import {
  currentOrganisation,
  loadConversations,
  loadNotifications,
  loadSchedules,
  loadShifts,
  loadTimeEntries,
  loadTransfers,
  loadUnavailabilities,
  loadContentAccess,
  loadChecklists,
  loadDepartmentJobs,
  loadPay,
  loadJobs,
  refreshAll,
  session,
} from "./session.js";

export async function generateSchedule(workplaceId, year, month) {
  const { data, error } = await supabase.rpc("generate_shift_schedule", {
    org_id: currentOrganisation().id,
    target_workplace_id: workplaceId,
    target_year: year,
    target_month: month,
  });
  if (error) throw error;
  await loadSchedules();
  await loadShifts();
  return data;
}

export async function setScheduleStatus(scheduleId, status) {
  const { error } = await supabase.rpc("set_shift_schedule_status", {
    target_schedule_id: scheduleId,
    new_status: status,
  });
  if (error) throw error;
  await loadSchedules();
  await loadShifts();
  await loadNotifications();
}

export async function loadOpeningHours(workplaceId) {
  const { data, error } = await supabase.from("workplace_opening_hours").select("*").eq("workplace_id", workplaceId).order("weekday");
  if (error) throw error;
  return data ?? [];
}

export async function loadOpeningHourJobs(workplaceId) {
  const { data, error } = await supabase.from("opening_hour_jobs").select("*").eq("workplace_id", workplaceId).order("weekday").order("starts_at");
  if (error) throw error;
  return data ?? [];
}

export async function saveOpeningHours(hours) {
  for (const hour of hours) {
    const { error } = await supabase.from("workplace_opening_hours").update({
      opens_at: hour.opens_at,
      closes_at: hour.closes_at,
      is_closed: hour.is_closed,
    }).eq("id", hour.id);
    if (error) throw error;
  }
}

export async function insertOpeningHourJob(job) {
  const { error } = await supabase.from("opening_hour_jobs").insert(job);
  if (error) throw error;
}

export async function deleteOpeningHourJob(id) {
  const { error } = await supabase.from("opening_hour_jobs").delete().eq("id", id);
  if (error) throw error;
}

export async function updateOpeningHourJob(id, startsAt, endsAt) {
  const { error } = await supabase.from("opening_hour_jobs").update({
    starts_at: startsAt,
    ends_at: endsAt,
  }).eq("id", id);
  if (error) throw error;
}

function assertSameDay(startsAt, endsAt) {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  if (!(end > start)) throw new Error("Sluttid skal være efter starttid.");
  if (start.toDateString() !== end.toDateString()) throw new Error("Vagter må ikke gå hen over midnat.");
}

export async function setScheduleActive(scheduleId, isActive) {
  const { error } = await supabase.from("shift_schedules").update({ is_active: isActive }).eq("id", scheduleId);
  if (error) throw error;
  await loadSchedules();
}

export async function addShift(schedule, startsAt, endsAt, jobId) {
  assertSameDay(startsAt, endsAt);
  const job = session.jobs.find((item) => item.id === jobId);
  const { error } = await supabase.from("shifts").insert({
    organisation_id: schedule.organisation_id,
    schedule_id: schedule.id,
    workplace_id: schedule.workplace_id,
    assigned_user_id: null,
    job_id: jobId || null,
    position_label: job?.name || null,
    starts_at: startsAt,
    ends_at: endsAt,
  });
  if (error) throw error;
  await loadShifts();
}

export async function updateShift(shift) {
  assertSameDay(shift.starts_at, shift.ends_at);
  const { error } = await supabase.from("shifts").update({
    assigned_user_id: shift.assigned_user_id,
    job_id: shift.job_id,
    position_label: shift.position_label,
    starts_at: shift.starts_at,
    ends_at: shift.ends_at,
    notes: shift.notes,
  }).eq("id", shift.id);
  if (error) throw error;
  await loadShifts();
  await loadNotifications();
}

export async function deleteShift(shiftId) {
  const { error } = await supabase.from("shifts").delete().eq("id", shiftId);
  if (error) throw error;
  await loadShifts();
}

export async function toggleUnavailability(shift) {
  const existing = session.unavailabilities.find((item) => item.shift_id === shift.id && item.user_id === session.profile.id);
  if (existing) {
    const { error } = await supabase.from("shift_unavailabilities").delete().eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("shift_unavailabilities").insert({
      organisation_id: shift.organisation_id,
      shift_id: shift.id,
      user_id: session.profile.id,
    });
    if (error) throw error;
  }
  await loadUnavailabilities();
}

export async function offerShift(shift, toUserId) {
  const { error } = await supabase.from("shift_transfers").insert({
    organisation_id: shift.organisation_id,
    shift_id: shift.id,
    from_user_id: session.profile.id,
    to_user_id: toUserId,
  });
  if (error) throw error;
  await loadTransfers();
}

export async function respondToTransfer(transferId, accept) {
  const { error } = await supabase.rpc("respond_to_shift_transfer", {
    transfer_id: transferId,
    accept_transfer: accept,
  });
  if (error) throw error;
  await loadTransfers();
  await loadShifts();
  await loadNotifications();
}

export async function createAndClockIn(userId, departmentId, jobId, startsAt, endsAt) {
  assertSameDay(startsAt, endsAt);
  const { error } = await supabase.rpc("create_and_clock_in_shift", {
    target_user_id: userId,
    target_department_id: departmentId,
    target_job_id: jobId,
    shift_starts_at: startsAt,
    shift_ends_at: endsAt,
  });
  if (error) throw error;
  await loadShifts();
  await loadTimeEntries();
}

export async function clockIn(shift) {
  const { error } = await supabase.from("time_entries").insert({
    organisation_id: currentOrganisation().id,
    shift_id: shift?.id ?? null,
    workplace_id: shift?.workplace_id ?? session.workplaces[0]?.id ?? null,
    user_id: session.profile.id,
  });
  if (error) throw error;
  await loadTimeEntries();
}

export async function clockOut(comment) {
  if (!session.openTimeEntry) return;
  const trimmed = comment?.trim() ?? "";
  const { error } = await supabase.from("time_entries").update({
    clock_out_at: new Date().toISOString(),
    employee_comment: trimmed || null,
  }).eq("id", session.openTimeEntry.id);
  if (error) throw error;
  await loadTimeEntries();
}

export async function markNotificationRead(notification) {
  const { error } = await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", notification.id);
  if (error) throw error;
  await loadNotifications();
}

export async function loadMessages(conversationId) {
  const { data, error } = await supabase.from("messages").select("*").eq("conversation_id", conversationId).order("created_at");
  if (error) throw error;
  return data ?? [];
}

async function compressImage(file) {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.58));
  return blob || file;
}

export async function sendMessage(conversationId, body, file) {
  const trimmed = body.trim();
  if (!trimmed && !file) return;
  let imagePath = null;
  let mediaKind = null;
  if (file) {
    const isVideo = file.type.startsWith("video/");
    if (file.size > 52_428_800) throw new Error("Filen er for stor. Maksimum er 50 MB.");
    const extension = isVideo ? (file.type === "video/quicktime" ? "mov" : file.type === "video/webm" ? "webm" : "mp4") : "jpg";
    const payload = isVideo ? file : await compressImage(file);
    imagePath = `${currentOrganisation().id}/${conversationId}/${crypto.randomUUID()}.${extension}`;
    const upload = await supabase.storage.from("chat-images").upload(imagePath, payload, { contentType: isVideo ? (file.type || "video/mp4") : "image/jpeg" });
    if (upload.error) throw upload.error;
    mediaKind = isVideo ? "video" : "image";
  }
  const { error } = await supabase.from("messages").insert({
    organisation_id: currentOrganisation().id,
    conversation_id: conversationId,
    sender_id: session.profile.id,
    body: trimmed,
    image_path: imagePath,
    media_kind: mediaKind,
  });
  if (error) throw error;
  await loadConversations();
}

export async function createDepartment(name) {
  const organisationId = currentOrganisation().id;
  const department = await supabase.from("departments").insert({ organisation_id: organisationId, name }).select().single();
  if (department.error) throw department.error;
  const workplace = await supabase.from("workplaces").insert({
    organisation_id: organisationId,
    department_id: department.data.id,
    name,
  }).select().single();
  if (workplace.error) throw workplace.error;
  const hours = [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
    organisation_id: organisationId,
    workplace_id: workplace.data.id,
    weekday,
    opens_at: weekday === 7 ? null : "11:30:00",
    closes_at: weekday === 7 ? null : "21:00:00",
    is_closed: weekday === 7,
  }));
  const inserted = await supabase.from("workplace_opening_hours").insert(hours);
  if (inserted.error) throw inserted.error;
  for (const jobName of ["1. person", "2. person"]) {
    let job = session.jobs.find((item) => item.name === jobName);
    if (!job) {
      const created = await supabase.from("jobs").insert({ organisation_id: organisationId, name: jobName }).select().single();
      if (created.error) throw created.error;
      job = created.data;
    }
    const linked = await supabase.from("department_jobs").insert({
      organisation_id: organisationId,
      department_id: department.data.id,
      job_id: job.id,
    });
    if (linked.error) throw linked.error;
  }
  await refreshAll();
  await loadContentAccess();
  await loadDepartmentJobs();
  return department.data;
}

export async function renameDepartment(departmentId, name) {
  const { error } = await supabase.from("departments").update({ name }).eq("id", departmentId);
  if (error) throw error;
  const workplace = session.workplaces.find((item) => item.department_id === departmentId);
  if (workplace) {
    const updated = await supabase.from("workplaces").update({ name }).eq("id", workplace.id);
    if (updated.error) throw updated.error;
  }
  await refreshAll();
}

export async function deleteDepartment(departmentId) {
  const { error } = await supabase.from("departments").delete().eq("id", departmentId);
  if (error) throw error;
  await refreshAll();
}

export async function setContentAccess(accessId, isEnabled) {
  const { error } = await supabase.from("department_content_access").update({ is_enabled: isEnabled }).eq("id", accessId);
  if (error) throw error;
  await loadContentAccess();
}

export async function addChecklistItem(departmentId, weekday, title) {
  const sortOrder = session.checklistItems.filter((item) => item.department_id === departmentId && item.weekday === weekday).length;
  const { error } = await supabase.from("checklist_items").insert({
    organisation_id: currentOrganisation().id,
    department_id: departmentId,
    weekday,
    title,
    sort_order: sortOrder,
  });
  if (error) throw error;
  await loadChecklists();
}

export async function updateChecklistItem(itemId, title) {
  const { error } = await supabase.from("checklist_items").update({ title }).eq("id", itemId);
  if (error) throw error;
  await loadChecklists();
}

export async function deleteChecklistItem(itemId) {
  const { error } = await supabase.from("checklist_items").delete().eq("id", itemId);
  if (error) throw error;
  await loadChecklists();
}

export async function completeChecklistItem(itemId, dueOn) {
  const { error } = await supabase.from("checklist_completions").insert({
    organisation_id: currentOrganisation().id,
    item_id: itemId,
    due_on: dueOn,
    completed_by: session.profile.id,
  });
  if (error) throw error;
  await loadChecklists();
}

export async function uploadOrganisationLogo(file, variant) {
  const organisationId = currentOrganisation().id;
  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : file.type === "image/svg+xml" ? "svg" : "jpg";
  const path = `${organisationId}/${variant}-${crypto.randomUUID()}.${extension}`;
  const upload = await supabase.storage.from("org-logos").upload(path, file, { contentType: file.type || "image/jpeg", upsert: true });
  if (upload.error) throw upload.error;
  return `${SUPABASE_URL}/storage/v1/object/public/org-logos/${path}`;
}

export async function deleteSchedule(scheduleId) {
  const { error } = await supabase.from("shift_schedules").delete().eq("id", scheduleId);
  if (error) throw error;
  await refreshAll();
}

export async function addDepartmentJob(departmentId, name) {
  const organisationId = currentOrganisation().id;
  let job = session.jobs.find((item) => item.name.toLowerCase() === name.toLowerCase());
  if (!job) {
    const created = await supabase.from("jobs").insert({ organisation_id: organisationId, name }).select().single();
    if (created.error) throw created.error;
    job = created.data;
  }
  const linked = await supabase.from("department_jobs").insert({
    organisation_id: organisationId,
    department_id: departmentId,
    job_id: job.id,
  });
  if (linked.error) throw linked.error;
  await loadJobs();
  await loadDepartmentJobs();
}

export async function removeDepartmentJob(departmentJobId) {
  const { error } = await supabase.from("department_jobs").delete().eq("id", departmentJobId);
  if (error) throw error;
  await loadDepartmentJobs();
}

export async function saveHourlyRate(userId, hourlyRate) {
  const organisationId = currentOrganisation().id;
  const existing = session.employeePay.find((item) => item.user_id === userId);
  if (existing) {
    const { error } = await supabase.from("employee_pay").update({ hourly_rate: hourlyRate, updated_at: new Date().toISOString() }).eq("id", existing.id);
    if (error) throw error;
  } else {
    const { error } = await supabase.from("employee_pay").insert({
      organisation_id: organisationId,
      user_id: userId,
      hourly_rate: hourlyRate,
    });
    if (error) throw error;
  }
  await loadPay();
}

export async function addAllowance(userId, name, amount, unit, startsAt, endsAt) {
  const { error } = await supabase.from("employee_pay_allowances").insert({
    organisation_id: currentOrganisation().id,
    user_id: userId,
    name,
    amount,
    unit,
    starts_at: unit === "hour" ? startsAt : null,
    ends_at: unit === "hour" ? endsAt : null,
  });
  if (error) throw error;
  await loadPay();
}

export async function updateJobColor(jobId, color) {
  const { error } = await supabase.from("jobs").update({ color }).eq("id", jobId);
  if (error) throw error;
  await loadJobs();
}

export async function uncompleteChecklistItem(itemId, dueOn) {
  const { error } = await supabase.from("checklist_completions").delete().eq("item_id", itemId).eq("due_on", dueOn);
  if (error) throw error;
  await loadChecklists();
}

export async function deleteAllowance(allowanceId) {
  const { error } = await supabase.from("employee_pay_allowances").delete().eq("id", allowanceId);
  if (error) throw error;
  await loadPay();
}

export async function signedImageUrl(path) {
  const { data, error } = await supabase.storage.from("chat-images").createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
