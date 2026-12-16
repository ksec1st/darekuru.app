
/**************************************************
 * だれくる｜管理者専用 JavaScript
 **************************************************/

const API_URL =
  "https://script.google.com/macros/s/AKfycbxQ3y-i2Y3WMtXM58xrrWoIjPQ7t0gNudo_YO6hRMg9zF2AyoqrTnZ7Yj_T35nbAJ6zRA/exec";

let adminPin = "";
let members = [];
let events = [];
let participants = [];
let statistics = [];
let absenceReports = [];
let notificationLogs = [];
let selectedNotificationDates = [];
let activeTab = "members";
let busy = false;

const $ = id => document.getElementById(id);

/* ==================================================
   初期化
================================================== */

document.addEventListener("DOMContentLoaded", () => {
  setupEvents();
  setupBulkAttendance();
  setupCouncilAdmin();
});

function setupEvents() {

  $("login-form").addEventListener("submit", loginAdmin);

  $("logout-button").addEventListener("click", logoutAdmin);

  $("member-add-form").addEventListener(
    "submit", addMember
  );

  $("member-edit-form").addEventListener(
    "submit", updateMember
  );

  $("member-search").addEventListener(
    "input", renderMembers
  );

  $("member-filter").addEventListener(
    "change", renderMembers
  );

  $("stats-refresh").addEventListener(
    "click", loadStatistics
  );

  $("stats-affiliation").addEventListener(
    "change", renderStatistics
  );

  $("stats-sort").addEventListener(
    "change", renderStatistics
  );

  $("add-event-button").addEventListener(
    "click", () => openEventModal()
  );

  $("event-form").addEventListener(
    "submit", saveEvent
  );

  $("event-date").addEventListener(
    "change", updateEventDeadline
  );

  $("event-deadline-manual").addEventListener(
    "change", updateEventDeadline
  );

  $("event-deadline").addEventListener(
    "change", updateEventDeadline
  );

  $("notification-enabled").addEventListener(
    "change", updateNotificationVisibility
  );

  $("add-notification-date").addEventListener(
    "click", () => {
      addNotificationDate(
        $("notification-date").value
      );
    }
  );

  $("absence-refresh").addEventListener(
    "click", () => runTask(loadAbsenceReports)
  );

  $("history-refresh").addEventListener(
    "click", () => runTask(loadNotificationHistory)
  );

  document.querySelectorAll("[data-tab]")
    .forEach(button => {
      button.addEventListener("click", () => {
        switchTab(button.dataset.tab);
      });
    });

  document.querySelectorAll("[data-close]")
    .forEach(button => {
      button.addEventListener("click", () => {
        $(button.dataset.close).close();
      });
    });

  document.querySelectorAll("[data-offset]")
    .forEach(button => {
      button.addEventListener("click", () => {
        const eventDate = $("event-date").value;

        if (!eventDate) {
          alert("先に開催日を選択してください。");
          return;
        }

        addNotificationDate(
          shiftDate(
            eventDate,
            Number(button.dataset.offset)
          )
        );
      });
    });

  document.querySelectorAll("[data-period]")
    .forEach(button => {
      button.addEventListener("click", () => {
        setStatisticsPeriod(button.dataset.period);
      });
    });
}

/* ==================================================
   API通信
================================================== */

async function apiPost(data) {

  const response = await fetch(API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify(data),
    cache: "no-store"
  });

  if (!response.ok) {
    throw new Error("サーバーとの通信に失敗しました。");
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(
      "APIの応答が正しくありません。GASのデプロイ設定を確認してください。"
    );
  }

  if (!result.success) {
    throw new Error(
      result.message || "処理に失敗しました。"
    );
  }

  return result;
}

async function adminApi(action, data = {}) {

  if (!adminPin) {
    throw new Error("管理者ログインが必要です。");
  }

  return apiPost({
    ...data,
    action,
    pin: adminPin
  });
}

/* ==================================================
   管理者ログイン
================================================== */

async function loginAdmin(event) {
  event.preventDefault();

  const pin = $("admin-pin").value.trim();

  if (!pin || busy) return;

  clearMessage("login-message");

  setLoading(true);

  try {

    await apiPost({
      action: "adminLogin",
      pin
    });

    adminPin = pin;

    await refreshDashboard();

    $("admin-pin").value = "";

    $("login-section").classList.add("hidden");
    $("dashboard").classList.remove("hidden");
    $("logout-button").classList.remove("hidden");

    switchTab("members");

  } catch (error) {

    adminPin = "";

    showMessage(
      error.message,
      "error",
      "login-message"
    );

  } finally {
    setLoading(false);
  }
}

function logoutAdmin() {

  if (busy) return;

  adminPin = "";
  $("sc-list").replaceChildren();
  $("sc-form").reset();
  $("sc-id").value = "";

  bulkSelectedMembers.clear();

$("bulk-event").replaceChildren();
$("bulk-member-list").replaceChildren();
$("bulk-selected-count").textContent = "0人選択中";

  members = [];
  events = [];
  participants = [];
  statistics = [];
  absenceReports = [];
  notificationLogs = [];
  selectedNotificationDates = [];

  document.querySelectorAll("dialog[open]")
    .forEach(dialog => dialog.close());

  [
    "member-list",
    "statistics-list",
    "event-list",
    "absence-list",
    "notification-history",
    "selected-notification-dates"
  ].forEach(id => {
    $(id).replaceChildren();
  });

  document.querySelectorAll("form")
    .forEach(form => form.reset());

  [
    "total-members",
    "total-events",
    "total-attendance",
    "total-absence",
    "average-participation",
    "average-response"
  ].forEach(id => {
    $(id).textContent = "—";
  });

  $("dashboard").classList.add("hidden");
  $("logout-button").classList.add("hidden");
  $("login-section").classList.remove("hidden");

  clearMessage("admin-message");
  clearMessage("login-message");

  $("admin-pin").focus();
}

/* ==================================================
   ダッシュボード
================================================== */

async function refreshDashboard() {

  const result = await adminApi("getAdminData");

  members = result.members || [];
  events = result.dates || [];
  participants = result.participants || [];

  $("total-members").textContent = members.length;
  $("total-events").textContent = events.length;

  $("total-attendance").textContent =
    participants.reduce((total, person) => {
      return total +
        Object.keys(person.answers || {}).length;
    }, 0);

  renderMembers();
renderEvents();
renderBulkAttendance();

  const results = await Promise.allSettled([
    loadAbsenceReports(),
    loadNotificationHistory()
  ]);

  if (results[0].status === "rejected") {
    $("total-absence").textContent = "—";
    $("absence-list").innerHTML =
      emptyState("欠席連絡を取得できませんでした。");
  }

  if (results[1].status === "rejected") {
    $("notification-history").innerHTML =
      emptyState("通知履歴を取得できませんでした。");
  }
}

async function switchTab(tab) {

  if (!adminPin) return;

  activeTab = tab;

  document.querySelectorAll(".tab-button")
    .forEach(button => {
      const selected = button.dataset.tab === tab;

      button.classList.toggle("active", selected);
      button.setAttribute(
        "aria-pressed",
        String(selected)
      );
    });

  document.querySelectorAll(".tab-panel")
    .forEach(panel => {
      panel.classList.toggle(
        "hidden",
        panel.id !== `tab-${tab}`
      );
    });

  clearMessage("admin-message");

  if (tab === "council") await runTask(loadCouncilAdmin);

  if (tab === "statistics") {
    await loadStatistics();
  }

  if (tab === "events") {
    await runTask(loadNotificationHistory);
  }

  if (tab === "attendance") {

  await runTask(async () => {

    // 最新の回答状況を取得
    const result = await adminApi("getAdminData");

    members = result.members || [];
    events = result.dates || [];
    participants = result.participants || [];

    renderBulkAttendance();

  });

}

if (tab === "absence") {
  await runTask(loadAbsenceReports);
}
}

/* ==================================================
   生徒管理
================================================== */

function renderMembers() {

  const keyword = $("member-search")
    .value.trim().toLowerCase();

  const affiliation = $("member-filter").value;

  const filtered = members.filter(member => {

    const matchesName = String(member.name || "")
      .toLowerCase()
      .includes(keyword);

    const matchesAffiliation =
      !affiliation ||
      normalizeAffiliation(member.affiliation) === affiliation;

    return matchesName && matchesAffiliation;
  });

  $("member-list-count").textContent =
    `${filtered.length}人`;

  const container = $("member-list");

  if (!filtered.length) {
    container.innerHTML =
      emptyState("該当する生徒がいません。");
    return;
  }

  container.innerHTML = filtered.map((member, index) => `
    <div class="member-item">

      <div class="member-profile">
        <div class="member-avatar">👤</div>
        <div>
          <div class="member-name">
            ${escapeHtml(member.name)}
          </div>
          <div class="member-affiliation">
            ${escapeHtml(
              normalizeAffiliation(member.affiliation)
            )}
          </div>
        </div>
      </div>

      <div class="item-actions">
        <button class="button outline"
          data-edit-member="${index}">
          編集
        </button>
        <button class="button danger"
          data-delete-member="${index}">
          削除
        </button>
      </div>

    </div>
  `).join("");

  container.querySelectorAll("[data-edit-member]")
    .forEach(button => {
      button.addEventListener("click", () => {
        openMemberModal(
          filtered[Number(button.dataset.editMember)]
        );
      });
    });

  container.querySelectorAll("[data-delete-member]")
    .forEach(button => {
      button.addEventListener("click", () => {
        deleteMember(
          filtered[Number(button.dataset.deleteMember)]
        );
      });
    });
}

async function addMember(event) {
  event.preventDefault();

  const name = $("new-member-name").value.trim();

  const affiliation =
    $("new-member-affiliation").value;

  if (!name) return;

  await runTask(async () => {

    await adminApi("addMember", {
      name,
      affiliation
    });

    $("new-member-name").value = "";

    await refreshDashboard();

    showMessage("生徒を追加しました。");

  });
}

function openMemberModal(member) {

  $("edit-member-old-name").value = member.name;
  $("edit-member-name").value = member.name;

  $("edit-member-affiliation").value =
    ["生徒会", "KSV"].includes(member.affiliation)
      ? member.affiliation
      : "";

  $("member-modal").showModal();
}

async function updateMember(event) {
  event.preventDefault();

  const oldName = $("edit-member-old-name").value;
  const name = $("edit-member-name").value.trim();
  const affiliation = $("edit-member-affiliation").value;

  if (!name || !affiliation) {
    alert("名前と所属を入力してください。");
    return;
  }

  await runTask(async () => {

    await adminApi("updateMember", {
      oldName,
      name,
      affiliation
    });

    $("member-modal").close();

    await refreshDashboard();

    showMessage("生徒情報を更新しました。");

  }, true);
}

async function deleteMember(member) {

  const confirmed = confirm(
    `${member.name} さんを登録一覧から削除しますか？\n\n` +
    "過去の出欠データはFirebaseに保持されます。"
  );

  if (!confirmed) return;

  await runTask(async () => {

    await adminApi("deleteMember", {
      name: member.name
    });

    await refreshDashboard();

    showMessage("生徒を削除しました。");

  });
}

/* ==================================================
   参加率集計
================================================== */


async function loadStatistics() {

  const from = $("stats-from").value;
  const to = $("stats-to").value;

  const includeUpcoming =
    $("stats-event-scope").value === "all";

  if (from && to && from > to) {
    showMessage(
      "集計開始日は終了日以前にしてください。",
      "error"
    );
    return;
  }

  await runTask(async () => {

    const result = await adminApi(
      "getMemberStatistics",
      {
        from,
        to,
        includeUpcoming
      }
    );

    statistics = result.statistics || [];

    renderStatistics();

  });

}

function setStatisticsPeriod(period) {

  const today = japanToday();

  if (period === "all") {
    $("stats-from").value = "";
    $("stats-to").value = "";
  }

  if (period === "year") {
    $("stats-from").value =
      `${today.slice(0,4)}-01-01`;

    $("stats-to").value = today;
  }

  if (period === "month") {
    $("stats-from").value =
      `${today.slice(0,7)}-01`;

    $("stats-to").value = today;
  }

  loadStatistics();
}

function renderStatistics() {

  const affiliation =
    $("stats-affiliation").value;

  const sort = $("stats-sort").value;

  const filtered = statistics.filter(person =>
    !affiliation ||
    normalizeAffiliation(person.affiliation) === affiliation
  );

  filtered.sort((a, b) => {

    if (sort === "name") {
      return a.name.localeCompare(b.name, "ja");
    }

    if (sort === "unanswered") {
      return b.unanswered - a.unanswered;
    }

    if (sort === "response") {
      return (b.responseRate ?? -1) -
        (a.responseRate ?? -1);
    }

    if (a.participationRate == null &&
        b.participationRate != null) return 1;

    if (b.participationRate == null &&
        a.participationRate != null) return -1;

    if (sort === "low") {
      return (a.participationRate ?? 0) -
        (b.participationRate ?? 0);
    }

    return (b.participationRate ?? 0) -
      (a.participationRate ?? 0);
  });

  const totals = filtered.reduce((sum, person) => {

    sum.total += Number(person.total) || 0;
    sum.yes += Number(person.yes) || 0;
    sum.no += Number(person.no) || 0;

    return sum;

  }, {
    total: 0,
    yes: 0,
    no: 0
  });

  $("average-participation").textContent =
    totals.total
      ? `${Math.round(totals.yes / totals.total * 100)}%`
      : "—";

  $("average-response").textContent =
    totals.total
      ? `${Math.round(
          (totals.yes + totals.no) /
          totals.total * 100
        )}%`
      : "—";

  const container = $("statistics-list");

  if (!filtered.length) {
    container.innerHTML =
      emptyState("集計対象の生徒がいません。");
    return;
  }

  container.innerHTML = filtered.map(person => {

    const total = Number(person.total) || 0;

    const yesWidth = total
      ? Number(person.yes) / total * 100
      : 0;

    const noWidth = total
      ? Number(person.no) / total * 100
      : 0;

    const emptyWidth = total
      ? Number(person.unanswered) / total * 100
      : 0;

    return `
      <div class="statistics-item">

        <div class="statistics-heading">
          <div>
            <div class="member-name">
              ${escapeHtml(person.name)}
            </div>
            <div class="member-affiliation">
              ${escapeHtml(
                normalizeAffiliation(person.affiliation)
              )}
            </div>
          </div>

          <div class="statistics-rate">
            ${person.participationRate == null
              ? "—"
              : `${Number(person.participationRate)}%`}
          </div>
        </div>

        <div class="statistics-bar">
          <div class="bar-yes"
            style="width:${yesWidth}%"></div>
          <div class="bar-no"
            style="width:${noWidth}%"></div>
          <div class="bar-empty"
            style="width:${emptyWidth}%"></div>
        </div>

        <div class="statistics-details">
          <span>対象 ${total}回</span>
          <span>参加 ${Number(person.yes)}回</span>
          <span>不参加 ${Number(person.no)}回</span>
          <span>未回答 ${Number(person.unanswered)}回</span>
          <span>回答率 ${
            person.responseRate == null
              ? "—"
              : `${Number(person.responseRate)}%`
          }</span>
        </div>

        ${total === 0
          ? '<p class="small-note">集計対象の日程がありません。</p>'
          : ""}

      </div>
    `;

  }).join("");
}

/* ==================================================
   日程管理
================================================== */

function renderEvents() {

  const container = $("event-list");

  if (!events.length) {
    container.innerHTML =
      emptyState("登録済みの日程がありません。");
    return;
  }

  container.innerHTML = events.map((event, index) => {

    const settings = event.notifications || {};

    const dates = Array.isArray(settings.dates)
      ? settings.dates
      : [];

    const deadline = event.deadline || shiftDate(event.date, -7);
    const eligibleAffiliations = Array.isArray(event.eligibleAffiliations)
      ? event.eligibleAffiliations
      : ["生徒会", "KSV"];
    const audienceLabel = eligibleAffiliations.length === 1
      ? `${eligibleAffiliations[0]}のみ`
      : "生徒会・KSV（両方）";

    const notificationRows = dates.map(date => {

      const sent = notificationLogs.some(log =>
        log.eventId === event.id &&
        log.type === "automatic" &&
        log.date === date &&
        log.sent === true
      );

      let statusClass = "pending";
      let statusLabel = "送信予定";

      if (sent) {
        statusClass = "sent";
        statusLabel = "送信済み";
      } else if (!settings.enabled) {
        statusLabel = "停止中";
      } else if (date < japanToday()) {
        statusClass = "missed";
        statusLabel = "送信記録なし";
      }

      return `
        <div class="event-notification-row">
          <span>
            ${escapeHtml(formatDate(date))}
            ${escapeHtml(settings.time || "09:00")}
          </span>
          <span class="status ${statusClass}">
            ${statusLabel}
          </span>
        </div>
      `;

    }).join("");

    return `
      <article class="event-item">

        <h3>${escapeHtml(event.title)}</h3>

        <div class="event-meta">
          開催日：${escapeHtml(formatDate(event.date))}
          <br>
          出欠締切：${escapeHtml(formatDate(deadline))} 23:59
          <br>
          回答対象：${escapeHtml(audienceLabel)}
        </div>

        <div class="event-notifications">

          <h4>🔔 Google Chat通知
            （${settings.enabled ? "有効" : "無効"}）
          </h4>

          ${notificationRows ||
            '<div class="small-note">通知日の登録なし</div>'}

        </div>

        <div class="item-actions">

          <button class="button outline"
            data-edit-event="${index}">
            編集
          </button>

          <button class="button outline"
            data-send-event="${index}">
            今すぐ通知
          </button>

          <button class="button danger"
            data-delete-event="${index}">
            削除
          </button>

        </div>

      </article>
    `;

  }).join("");

  container.querySelectorAll("[data-edit-event]")
    .forEach(button => {
      button.addEventListener("click", () => {
        openEventModal(
          events[Number(button.dataset.editEvent)]
        );
      });
    });

  container.querySelectorAll("[data-delete-event]")
    .forEach(button => {
      button.addEventListener("click", () => {
        deleteEvent(
          events[Number(button.dataset.deleteEvent)]
        );
      });
    });

  container.querySelectorAll("[data-send-event]")
    .forEach(button => {
      button.addEventListener("click", () => {
        sendManualNotification(
          events[Number(button.dataset.sendEvent)]
        );
      });
    });
}

/* ==================================================
   日程追加・編集
================================================== */

function openEventModal(event = null) {

  $("event-form").reset();

  $("event-modal-title").textContent =
    event ? "日程を編集" : "新規日程追加";

  $("edit-event-id").value = event?.id || "";
  $("event-title").value = event?.title || "";
  $("event-date").value = event?.date || "";

  const eligibleAffiliations = Array.isArray(event?.eligibleAffiliations)
    ? event.eligibleAffiliations
    : ["生徒会", "KSV"];
  $("event-eligible-affiliation").value =
    eligibleAffiliations.length === 1
      ? eligibleAffiliations[0]
      : "both";

  const automaticDeadline = event?.date
    ? shiftDate(event.date, -7)
    : "";
  const savedDeadline = event?.deadline || automaticDeadline;
  const hasManualDeadline = !!event &&
    !!event.deadline && event.deadline !== automaticDeadline;

  $("event-deadline-manual").checked = hasManualDeadline;
  $("event-deadline").value = savedDeadline;
  $("event-deadline").disabled = !hasManualDeadline;

  $("notification-enabled").checked =
    event
      ? event.notifications?.enabled === true
      : true;

  $("notification-time").value =
    event?.notifications?.time || "09:00";

  selectedNotificationDates =
    Array.isArray(event?.notifications?.dates)
      ? [...new Set(event.notifications.dates)].sort()
      : [];

  $("notification-date").value = "";

  updateEventDeadline();
  updateNotificationVisibility();
  renderNotificationDates();

  $("event-modal").showModal();
}

function updateEventDeadline() {

  const eventDate = $("event-date").value;
  const manual = $("event-deadline-manual").checked;
  const deadlineInput = $("event-deadline");

  $("notification-date").max = eventDate;
  deadlineInput.max = eventDate;
  deadlineInput.disabled = !manual;

  if (!eventDate) {
    $("event-deadline-preview").textContent =
      "開催日を選択してください";
    if (!manual) deadlineInput.value = "";
    return;
  }

  const automaticDeadline = shiftDate(eventDate, -7);

  if (!manual) {
    deadlineInput.value = automaticDeadline;
  } else if (!deadlineInput.value) {
    deadlineInput.value = automaticDeadline;
  }

  const selectedDeadline = deadlineInput.value || automaticDeadline;
  const label = manual ? "手動設定" : "自動設定（7日前）";

  $("event-deadline-preview").textContent =
    `${formatDate(selectedDeadline)} 23:59まで（${label}）`;

  renderNotificationDates();
}

function updateNotificationVisibility() {

  const enabled = $("notification-enabled").checked;

  $("notification-options").classList.toggle(
    "hidden",
    !enabled
  );
}

function addNotificationDate(date) {

  const eventDate = $("event-date").value;

  if (!eventDate) {
    alert("先に開催日を選択してください。");
    return;
  }

  if (!date) {
    alert("通知日を選択してください。");
    return;
  }

  if (date > eventDate) {
    alert("通知日は開催日以前にしてください。");
    return;
  }

  if (date < japanToday()) {
    alert("過去の日付には新規通知を設定できません。");
    return;
  }

  if (selectedNotificationDates.includes(date)) {
    alert("この通知日はすでに登録されています。");
    return;
  }

  selectedNotificationDates.push(date);
  selectedNotificationDates.sort();

  $("notification-date").value = "";

  renderNotificationDates();
}

function renderNotificationDates() {

  $("notification-date-count").textContent =
    `${selectedNotificationDates.length}件`;

  const container = $("selected-notification-dates");

  if (!selectedNotificationDates.length) {
    container.innerHTML =
      emptyState("通知日が選択されていません。");
    return;
  }

  const eventDate = $("event-date").value;

  container.innerHTML =
    selectedNotificationDates.map((date, index) => `
      <div class="notification-date-item">
        <div>
          📅 ${escapeHtml(formatDate(date))}
          ${eventDate && date > eventDate
            ? '<span class="status missed">開催日より後</span>'
            : ""}
        </div>
        <button type="button" class="button danger"
          data-remove-notification="${index}">
          削除
        </button>
      </div>
    `).join("");

  container
    .querySelectorAll("[data-remove-notification]")
    .forEach(button => {
      button.addEventListener("click", () => {

        selectedNotificationDates.splice(
          Number(button.dataset.removeNotification),
          1
        );

        renderNotificationDates();

      });
    });
}

async function saveEvent(event) {
  event.preventDefault();

  const id = $("edit-event-id").value;
  const title = $("event-title").value.trim();
  const date = $("event-date").value;
  const deadline = $("event-deadline").value || shiftDate(date, -7);
  const audience = $("event-eligible-affiliation").value;
  const eligibleAffiliations = audience === "both"
    ? ["生徒会", "KSV"]
    : [audience];

  const enabled = $("notification-enabled").checked;

  const time =
    $("notification-time").value || "09:00";

  if (!title || !date) {
    alert("イベント名と開催日を入力してください。");
    return;
  }

  if (!deadline) {
    alert("投票締切日を設定してください。");
    return;
  }

  if (deadline > date) {
    alert("投票締切日は開催日以前に設定してください。");
    return;
  }

  if (selectedNotificationDates.some(day => day > date)) {
    alert("開催日より後の通知日を削除してください。");
    return;
  }

  if (enabled && !selectedNotificationDates.length) {
    alert("通知日を1件以上選択してください。");
    return;
  }

  await runTask(async () => {

    await adminApi(
      id ? "updateDate" : "addDate",
      {
        id,
        title,
        date,
        deadline,
        eligibleAffiliations,
        notifications: {
          enabled,
          time,
          dates: [...selectedNotificationDates]
        }
      }
    );

    $("event-modal").close();

    await refreshDashboard();

    showMessage(
      id
        ? "日程を更新しました。"
        : "新規日程を追加しました。"
    );

  }, true);
}

async function deleteEvent(event) {

  const confirmed = confirm(
    `「${event.title}」を削除しますか？\n\n` +
    "一般画面から非表示になり、自動通知も停止します。\n" +
    "過去の回答データはFirebaseに保持されます。"
  );

  if (!confirmed) return;

  await runTask(async () => {

    await adminApi("deleteDate", {
      id: event.id
    });

    await refreshDashboard();

    showMessage("日程を削除しました。");

  });
}

/* ==================================================
   Google Chat手動通知
================================================== */

async function sendManualNotification(event) {

  const confirmed = confirm(
    `「${event.title}」の回答状況をGoogle Chatへ送信しますか？\n\n` +
    "未回答者の氏名一覧も送信されます。"
  );

  if (!confirmed) return;

  await runTask(async () => {

    await adminApi("sendNotification", {
      id: event.id
    });

    showMessage(
      "Google Chatに通知を送信しました。"
    );

    try {
      await loadNotificationHistory();
    } catch {
      showMessage(
        "通知は送信されましたが、履歴の再取得に失敗しました。",
        "error"
      );
    }

  });
}

/* ==================================================
   通知履歴
================================================== */

async function loadNotificationHistory() {

  const result = await adminApi(
    "getNotificationHistory"
  );

  notificationLogs = result.logs || [];

  renderNotificationHistory();
  renderEvents();
}

function renderNotificationHistory() {

  const container = $("notification-history");

  if (!notificationLogs.length) {
    container.innerHTML =
      emptyState("通知履歴はありません。");
    return;
  }

  container.innerHTML =
    notificationLogs.map(log => `
      <div class="history-item">

        <div>
          <strong>
            ${escapeHtml(
              log.eventTitle || "イベント"
            )}
          </strong>

          <span class="muted">
            ${escapeHtml(
              formatTimestamp(log.sentAt || log.date)
            )}
          </span>

          <br>

          <span>
            ${log.type === "manual"
              ? "手動通知"
              : "自動通知"}
          </span>
        </div>

        <span class="status ${
          log.sent ? "sent" : "missed"
        }">
          ${log.sent ? "送信済み" : "未確認"}
        </span>

      </div>
    `).join("");
}

/* ==================================================
   当日欠席連絡
================================================== */

async function loadAbsenceReports() {

  const result = await adminApi(
    "getAbsenceReports"
  );

  absenceReports = result.reports || [];

  $("total-absence").textContent =
    absenceReports.length;

  renderAbsenceReports();
}


function renderAbsenceReports() {

  const container = $("absence-list");

  if (!absenceReports.length) {

    container.innerHTML =
      emptyState("現在、欠席連絡はありません。");

    return;

  }

  container.innerHTML = absenceReports.map(
    (report, index) => `

    <article class="absence-item">

      <div class="section-heading">

        <h3>
          ${escapeHtml(report.name || "氏名不明")}
        </h3>

        <button
          type="button"
          class="button danger"
          data-delete-absence="${index}"
        >
          🗑 削除
        </button>

      </div>

      <div class="event-meta">

        所属：${escapeHtml(
          report.affiliation ||
          members.find(m =>
            m.id === report.memberId
          )?.affiliation ||
          "未設定"
        )}

        <br>

        日程：${escapeHtml(
          report.eventTitle || ""
        )}

        <br>

        開催日：${escapeHtml(
          formatDate(report.eventDate)
        )}

        <br>

        送信日時：${escapeHtml(
          formatTimestamp(report.submittedAt)
        )}

      </div>

      <strong>欠席理由</strong>

      <div class="absence-reason">
        ${escapeHtml(report.reason || "記載なし")}
      </div>

    </article>

  `).join("");

  // 削除ボタンのイベント設定
  container
    .querySelectorAll("[data-delete-absence]")
    .forEach(button => {

      button.addEventListener("click", () => {

        const index = Number(
          button.dataset.deleteAbsence
        );

        const report = absenceReports[index];

        if (report) {
          deleteAbsenceReport(report);
        }

      });

    });

}

/* ==================================================
   共通処理
================================================== */

async function runTask(callback, modalError = false) {

  if (busy) return;

  setLoading(true);

  try {

    await callback();

  } catch (error) {

    if (modalError) {
      alert(error.message || "処理に失敗しました。");
    } else {
      showMessage(
        error.message || "処理に失敗しました。",
        "error"
      );
    }

  } finally {

    setLoading(false);

  }
}

function setLoading(enabled) {

  busy = enabled;

  $("loading-overlay").classList.toggle(
    "hidden",
    !enabled
  );

  document.querySelectorAll("button")
    .forEach(button => {

      if (enabled) {

        button.dataset.previousDisabled =
          String(button.disabled);

        button.disabled = true;

      } else {

        if ("previousDisabled" in button.dataset) {

          button.disabled =
            button.dataset.previousDisabled === "true";

          delete button.dataset.previousDisabled;
        }

      }
    });
}

function showMessage(
  message,
  type = "success",
  id = "admin-message"
) {

  const element = $(id);

  element.textContent = message;
  element.className = `message ${type}`;
}

function clearMessage(id) {

  $(id).textContent = "";
  $(id).className = "message";
}

function emptyState(message) {

  return `
    <div class="empty-state">
      ${escapeHtml(message)}
    </div>
  `;
}

function normalizeAffiliation(value) {

  return ["生徒会", "KSV"].includes(value)
    ? value
    : "未設定";
}

function japanToday() {

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());

  const get = type =>
    parts.find(part => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function shiftDate(date, days) {

  if (!date) return "";

  const value = new Date(
    `${date}T00:00:00Z`
  );

  if (Number.isNaN(value.getTime())) return "";

  value.setUTCDate(
    value.getUTCDate() + Number(days)
  );

  return value.toISOString().slice(0,10);
}

function formatDate(date) {

  if (!date) return "—";

  const value = new Date(
    `${String(date).slice(0,10)}T00:00:00Z`
  );

  if (Number.isNaN(value.getTime())) {
    return String(date);
  }

  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short"
  }).format(value);
}

function formatTimestamp(value) {

  if (!value) return "日時不明";

  const text = String(value);

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return formatDate(text);
  }

  if (!/(Z|[+-]\d{2}:\d{2})$/.test(text)) {
    return text;
  }

  const date = new Date(text);

  if (Number.isNaN(date.getTime())) {
    return text;
  }

  return new Intl.DateTimeFormat("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).format(date);
}

function escapeHtml(value) {

  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


/* ==================================================
   管理者専用・一括出欠登録
================================================== */

let bulkSelectedMembers = new Set();


/* 初期化 */

function setupBulkAttendance() {

  $("bulk-event").addEventListener(
    "change",
    () => {

      bulkSelectedMembers.clear();
      renderBulkMembers();

    }
  );

  $("bulk-select-all").addEventListener(
    "click",
    () => {

      const event = events.find(item => item.id === $("bulk-event").value);
      const eligible = getAdminEventEligibleAffiliations(event);
      bulkSelectedMembers = new Set(
        members
          .filter(member => eligible.includes(member.affiliation))
          .map(member => member.id)
      );

      renderBulkMembers();

    }
  );

  $("bulk-select-none").addEventListener(
    "click",
    () => {

      bulkSelectedMembers.clear();
      renderBulkMembers();

    }
  );

  $("bulk-select-unanswered").addEventListener(
    "click",
    () => {

      const eventId = $("bulk-event").value;

      if (!eventId) {
        showMessage(
          "イベントを選択してください。",
          "error"
        );
        return;
      }

      bulkSelectedMembers = new Set(

        members
          .filter(member =>
            getAdminEventEligibleAffiliations(
              events.find(item => item.id === eventId)
            ).includes(member.affiliation) &&
            !getBulkCurrentAnswer(member.id, eventId)
          )
          .map(member => member.id)

      );

      renderBulkMembers();

    }
  );

  $("bulk-answer").addEventListener(
    "change",
    updateBulkAnswerVisibility
  );

  $("bulk-submit").addEventListener(
    "click",
    submitBulkAttendance
  );

  $("stats-event-scope").addEventListener(
    "change",
    loadStatistics
  );

}


/* 対象イベント一覧 */

function renderBulkAttendance() {

  const select = $("bulk-event");
  const previousValue = select.value;
  const today = japanToday();

  select.replaceChildren();

  const placeholder =
    document.createElement("option");

  placeholder.value = "";
  placeholder.textContent =
    "イベントを選択してください";

  select.appendChild(placeholder);

  events.forEach(event => {

    const option =
      document.createElement("option");

    option.value = event.id;

    const completed =
      event.date < today
        ? "【終了済み】"
        : event.date === today
          ? "【本日開催】"
          : "【開催予定】";

    option.textContent =
      `${completed} ${event.date} ${event.title}`;

    select.appendChild(option);

  });

  if (
    events.some(event =>
      event.id === previousValue
    )
  ) {
    select.value = previousValue;
  } else {
    bulkSelectedMembers.clear();
  }

  // 削除済み生徒の選択を除外
  const validIds = new Set(
    members.map(member => member.id)
  );

  bulkSelectedMembers = new Set(
    [...bulkSelectedMembers].filter(id =>
      validIds.has(id)
    )
  );

  renderBulkMembers();
  updateBulkAnswerVisibility();

}


/* 現在の出欠回答を取得 */

function getBulkCurrentAnswer(memberId, eventId) {

  const person = participants.find(
    item => item.id === memberId
  );

  return person?.answers?.[eventId] || "";

}


/* 回答表示ラベル */

function getBulkAnswerLabel(answer) {

  if (answer.startsWith("○")) {

    const time = answer.split("|")[1] || "終日";

    return {
      label: `○ 参加可能・${time}`,
      className: "yes"
    };

  }

  if (answer === "×") {

    return {
      label: "× 参加不可",
      className: "no"
    };

  }

  return {
    label: "未回答",
    className: "empty"
  };

}


/* イベントごとの回答対象所属 */
function getAdminEventEligibleAffiliations(event) {
  if (!Array.isArray(event?.eligibleAffiliations) || !event.eligibleAffiliations.length) {
    return ["生徒会", "KSV"];
  }
  const result = event.eligibleAffiliations.filter(value => ["生徒会", "KSV"].includes(value));
  return result.length ? result : ["生徒会", "KSV"];
}

/* 所属別生徒一覧 */

function renderBulkMembers() {

  const container = $("bulk-member-list");
  const eventId = $("bulk-event").value;

  container.replaceChildren();

  if (!eventId) {

    container.innerHTML =
      emptyState("対象イベントを選択してください。");

    updateBulkSelectionCount();
    return;

  }

  if (!members.length) {

    container.innerHTML =
      emptyState("登録済み生徒がいません。");

    updateBulkSelectionCount();
    return;

  }

  const selectedEvent = events.find(event => event.id === eventId);
  const eligibleAffiliations = getAdminEventEligibleAffiliations(selectedEvent);
  const groups = eligibleAffiliations;

  groups.forEach(group => {

    const groupMembers = members.filter(
      member =>
        normalizeAffiliation(member.affiliation) === group
    );

    if (!groupMembers.length) return;

    const groupClass =
      group === "生徒会"
        ? "student"
        : group === "KSV"
          ? "ksv"
          : "";

    const section =
      document.createElement("div");

    section.className = "bulk-group";

    const allSelected = groupMembers.every(
      member =>
        bulkSelectedMembers.has(member.id)
    );

    section.innerHTML = `
      <div class="bulk-group-header ${groupClass}">

        <strong>
          ${escapeHtml(group)}
          （${groupMembers.length}人）
        </strong>

        <label>
          <input type="checkbox"
            class="bulk-group-checkbox"
            ${allSelected ? "checked" : ""}>
          所属全員
        </label>

      </div>

      <div class="bulk-group-members"></div>
    `;

    const groupCheckbox =
      section.querySelector(
        ".bulk-group-checkbox"
      );

    groupCheckbox.indeterminate =
      !allSelected &&
      groupMembers.some(member =>
        bulkSelectedMembers.has(member.id)
      );

    groupCheckbox.addEventListener(
      "change",
      () => {

        groupMembers.forEach(member => {

          if (groupCheckbox.checked) {
            bulkSelectedMembers.add(member.id);
          } else {
            bulkSelectedMembers.delete(member.id);
          }

        });

        renderBulkMembers();

      }
    );

    const list = section.querySelector(
      ".bulk-group-members"
    );

    groupMembers.forEach(member => {

      const currentAnswer =
        getBulkCurrentAnswer(
          member.id,
          eventId
        );

      const status =
        getBulkAnswerLabel(currentAnswer);

      const selected =
        bulkSelectedMembers.has(member.id);

      const label =
        document.createElement("label");

      label.className =
        `bulk-member-option${selected ? " selected" : ""}`;

      label.innerHTML = `
        <input type="checkbox"
          ${selected ? "checked" : ""}>

        <div class="bulk-member-info">

          <span class="bulk-member-name">
            ${escapeHtml(member.name)}
          </span>

          <span class="bulk-current-answer ${status.className}">
            ${escapeHtml(status.label)}
          </span>

        </div>
      `;

      const checkbox =
        label.querySelector("input");

      checkbox.addEventListener(
        "change",
        () => {

          if (checkbox.checked) {
            bulkSelectedMembers.add(member.id);
          } else {
            bulkSelectedMembers.delete(member.id);
          }

          renderBulkMembers();

        }
      );

      list.appendChild(label);

    });

    container.appendChild(section);

  });

  updateBulkSelectionCount();

}


/* 選択人数表示 */

function updateBulkSelectionCount() {

  const count = bulkSelectedMembers.size;
  const hasEvent = !!$("bulk-event").value;

  $("bulk-selected-count").textContent =
    `${count}人選択中`;

  $("bulk-submit").textContent =
    `${count}人の出欠を一括登録`;

  const disabled = !hasEvent || count === 0;

  $("bulk-submit").disabled = disabled;

  // 読み込み終了時にも正しい状態を維持
  if (busy) {
    $("bulk-submit").dataset.previousDisabled =
      String(disabled);
    $("bulk-submit").disabled = true;
  }

}


/* 参加可能時間の表示切り替え */

function updateBulkAnswerVisibility() {

  const yes =
    $("bulk-answer").value === "yes";

  $("bulk-time-area").classList.toggle(
    "hidden",
    !yes
  );

}


/* 一括出欠登録 */

async function submitBulkAttendance() {

  if (busy) return;

  const eventId = $("bulk-event").value;

  const event = events.find(
    item => item.id === eventId
  );

  if (!event) {

    showMessage(
      "イベントを選択してください。",
      "error"
    );

    return;

  }

  const memberIds = [
    ...bulkSelectedMembers
  ];

  if (!memberIds.length) {

    showMessage(
      "対象生徒を選択してください。",
      "error"
    );

    return;

  }

  const answerType =
    $("bulk-answer").value;

  let answer = "";
  let answerLabel = "未回答に戻す";

  if (answerType === "yes") {

    const time = $("bulk-time").value;

    answer = `○|${time}`;
    answerLabel = `○ 参加可能（${time}）`;

  } else if (answerType === "no") {

    answer = "×";
    answerLabel = "× 参加不可";

  }

  const selectedNames = members
    .filter(member =>
      memberIds.includes(member.id)
    )
    .map(member => member.name)
    .join("、");

  const confirmed = window.confirm(

    "以下の内容で一括登録しますか？\n\n" +

    `イベント：${event.title}\n` +
    `開催日：${event.date}\n` +
    `対象人数：${memberIds.length}人\n` +
    `対象生徒：${selectedNames}\n` +
    `登録内容：${answerLabel}\n\n` +

    "選択した生徒の回答が上書きされます。"

  );

  if (!confirmed) return;

  await runTask(async () => {

    const result = await adminApi(
      "adminBulkAttendance",
      {
        eventId,
        memberIds,
        answer
      }
    );

    bulkSelectedMembers.clear();

    try {

      // 最新のデータを再取得
      await refreshDashboard();

      showMessage(
        result.message ||
        "一括出欠登録が完了しました。"
      );

    } catch (error) {

      showMessage(
        "登録は完了しましたが、画面の更新に失敗しました。" +
        "ページを再読み込みしてください。",
        "error"
      );

    }

  });

  updateBulkSelectionCount();

}


/* ==================================================
   当日欠席連絡削除
================================================== */

async function deleteAbsenceReport(report) {

  if (busy) return;

  if (!report || !report.id) {

    showMessage(
      "欠席連絡IDが見つかりません。",
      "error"
    );

    return;

  }

  // 削除確認
  const confirmed = window.confirm(

    "以下の欠席連絡を削除しますか？\n\n" +

    `氏名：${report.name || "氏名不明"}\n` +

    `日程：${report.eventTitle || "日程不明"}\n` +

    `開催日：${report.eventDate || ""}\n` +

    `欠席理由：${report.reason || "記載なし"}\n\n` +

    "削除した欠席連絡は元に戻せません。"

  );

  if (!confirmed) return;

  await runTask(async () => {

    // 管理者専用APIで削除
    const result = await adminApi(
      "deleteAbsenceReport",
      {
        id: report.id
      }
    );

    // 画面上のデータからも削除
    absenceReports = absenceReports.filter(
      item => item.id !== report.id
    );

    // 欠席連絡件数を更新
    $("total-absence").textContent =
      absenceReports.length;

    // 一覧を再描画
    renderAbsenceReports();

    try {

      // Firebaseから最新データを取得
      await loadAbsenceReports();

      showMessage(
        result.message ||
        "欠席連絡を削除しました。"
      );

    } catch (error) {

      showMessage(
        "削除は完了しましたが、" +
        "最新データの取得に失敗しました。" +
        "ページを再読み込みしてください。",
        "error"
      );

    }

  });

}

// STEP14 生徒会予定管理
function setupCouncilAdmin(){
  $("sc-reset").onclick=()=>{$("sc-form").reset();$("sc-id").value="";};
  $("sc-form").onsubmit=async e=>{e.preventDefault();if(busy)return;const data={};for(const k of ["id","title","date","startTime","endTime","location","description"])data[k]=$("sc-"+k).value;await runTask(async()=>{const r=await adminApi("councilSave",data);$("sc-form").reset();$("sc-id").value="";await loadCouncilAdmin();showMessage(r.message);});};
}
async function loadCouncilAdmin(){
  const list=$("sc-list");list.replaceChildren();const r=await adminApi("councilAdminList");
  if(!r.events.length){list.textContent="予定はありません。";return;}
  for(const e of r.events){const card=document.createElement("article");card.className="sub-card";
    const title=document.createElement("h3");title.textContent=e.title;card.append(title);
    const detail=document.createElement("p");detail.className="sc-detail";detail.textContent=`${e.date} ${e.startTime} ～ ${e.endTime}\n場所：${e.location}\n${e.description||""}`;card.append(detail);
    const edit=document.createElement("button");edit.type="button";edit.className="button outline";edit.textContent="編集";edit.onclick=()=>{for(const k of ["id","title","date","startTime","endTime","location","description"])$("sc-"+k).value=e[k]||"";$("sc-form").scrollIntoView({behavior:"smooth"});};
    const del=document.createElement("button");del.type="button";del.className="button danger";del.textContent="削除";del.onclick=()=>{if(confirm(e.title+" を削除しますか？"))runTask(async()=>{const r=await adminApi("councilDelete",{id:e.id});$("sc-form").reset();$("sc-id").value="";await loadCouncilAdmin();showMessage(r.message);});};card.append(edit," ",del);list.append(card);
  }
}
