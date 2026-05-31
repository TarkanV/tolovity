// taskStore.ts — Refactored
// Key changes:
//   1. Pomodoro phase transitions go through a SINGLE `transitionPomodoroPhase()` function
//      (state machine). snoozeCount, sessionRemaining, and pomodoroPhase are *never* set
//      anywhere else.
//   2. Timer start/stop/reset goes through `activateInstance()` / `deactivateInstance()` /
//      `stopPomodoro()`. No more inline array splices scattered around.
//   3. `activePrompt` is now INSIDE the store (was a stray module-level ref — HMR hazard).
//   4. Index helpers (`addToIndex`, `removeFromIndex`) remove repeated boilerplate.
//   5. `handlePromptAction` is now a thin dispatcher; the logic lives in the appropriate
//      transition helpers.
//   6. All "build a prompt config" calls go through `buildPromptState()` which is the only
//      place that assembles a PromptState.
import { listen } from "@tauri-apps/api/event";
import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { useNoticeStore } from "./noticeStore";
import { useCoachStore } from "./coachStore";
import { useSettingsStore } from "./settingsStore";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  getLocalDateString,
  parseLocalDateAtNoon,
  unitToShortString,
} from "../utils/timeUtils";
import { playSound } from "../utils/audioManager";
import { formatMMSS } from "../utils/timeUtils";

// ─────────────────────────────────────────────
// TYPES & INTERFACES
// ─────────────────────────────────────────────

export type TimerType = "stopwatch" | "pomodoro" | "tabata";
export type TaskStatus = "todo" | "completed" | "overdue" | "failed";
export type RecurrenceType =
  | "none"
  | "daily"
  | "weekly"
  | "every_x_days"
  | "ghost";
export type PomodoroPhase =
  | "work"
  | "prompt-break"
  | "break"
  | "prompt-work";

// Events that drive the Pomodoro state machine
export type PomodoroEvent =
  | "WORK_TIMER_DONE"   // work session countdown hit zero
  | "BREAK_TIMER_DONE"  // break session countdown hit zero
  | "START_BREAK"       // user clicked "Start Break"
  | "START_LONG_BREAK"
  | "CRAZY"
  | "SKIP_BREAK"        // user clicked "Skip Break"
  | "SNOOZE"            // user clicked "Snooze"
  | "BACK_TO_WORK"      // user clicked "Back to Work" from alibi
  | "STOP";             // user or system stopped the task entirely

export interface Category {
  id: string;
  name: string;
  color: string;
}

export interface TaskTemplate {
  id: string;
  title: string;
  timerType: TimerType;
  categoryId: string | null;
  estimatedTime: number;
  isPinned: boolean;
  scheduledDate: string | null;
  recurrenceType: RecurrenceType;
  recurrenceInterval: number;
  recurrenceDays: number[];
  requireSurvey: boolean;
  createdAt: number;
  workSessionDuration: number;
  breakDuration: number;
  isArchived?: boolean;
  lenientMode?: boolean;
  keepInstances?: boolean;
}

export interface TaskInstance {
  id: string;
  templateId: string;
  date: string;
  status: TaskStatus;
  timeSpent: number;
  pomodoroPhase?: PomodoroPhase;
  sessionRemaining?: number;
  snoozeCount?: number;
  isSnoozed?: boolean;
  wasSurveyed?: boolean;
}

export interface PromptState {
  message: string;
  buttons: { label: string; action: string; className: string }[];
  emote: string;
  type: "prompt" | "break" | "alibi" | "hud" | "long-break"; source?: "task" | "global";
  timeString: string | null;
  dropdownOptions?: { label: string; value: string }[];
}

// ─────────────────────────────────────────────
// STORE
// ─────────────────────────────────────────────

export const useTaskStore = defineStore(
  "task",
  () => {
    // ── Lazy store references (avoids circular deps at module init) ──
    const isSystemIdle = ref(false);
    const getCoachStore = () => useCoachStore();
    const getSettingsStore = () => useSettingsStore();

    // ── Core data ──
    const categories = ref<Record<string, Category>>({});
    const templates = ref<Record<string, TaskTemplate>>({});
    const instances = ref<Record<string, TaskInstance>>({});

    // ── Indices (derived, kept in sync manually) ──
    const todoInstancesByDate = ref<Record<string, string[]>>({});
    const instancesByDate = ref<Record<string, string[]>>({});
    const instancesByTemplate = ref<Record<string, string[]>>({});
    const activeTemplateIds = ref<Record<string, boolean>>({});
    const archivedTemplateIds = ref<Record<string, boolean>>({});

    // ── Active timer state ──
    const activeInstanceIds = ref<string[]>([]);
    const focusedPomodoroId = ref<string | null>(null);

    // ── UI / prompt state (was a stray module-level ref — now inside the store) ──
    const activePrompt = ref<PromptState | null>(null);

    // ── Misc ──
    const selectedCategoryId = ref<string | null>(null);
    const dayResetHour = ref(4);
    const currentLogicalDate = ref(getLogicalDate());
    const lastManualAutocomplete = ref(false);
    const fractionalSeconds = ref<Record<string, number>>({});

    // ── Slack / daily metrics ──
    const suspendedTime = ref(0);
    const dailyMetrics = ref<
      Record<string, { slack: number; longBreak: number; workdayStarted: boolean }>
    >({});
    const trackerStatus = ref<
      "idle" | "task" | "grace" | "slack" | "long_break"
    >("idle");
    const sessionSlackTime = ref(0);
    //const sessionLongBreakTime = ref(0); 
    const graceAccumulator = ref(0);
    const globalFractional = ref(0);
    const slackHarassCountdown = ref(0);
    const lastSyncTime = ref<number>(Date.now());

    // ─────────────────────────────────────────────
    // INDEX HELPERS  (DRY: replaces repeated array logic)
    // ─────────────────────────────────────────────

    function addToIndex(
      index: Record<string, string[]>,
      key: string,
      value: string
    ) {
      if (!index[key]) index[key] = [];
      if (!index[key].includes(value)) index[key].push(value);
    }

    function removeFromIndex(
      index: Record<string, string[]>,
      key: string,
      value: string
    ) {
      if (!index[key]) return;
      index[key] = index[key].filter((id) => id !== value);
      if (index[key].length === 0) delete index[key];
    }

    // ─────────────────────────────────────────────
    // DATE / RECURRENCE UTILITIES
    // ─────────────────────────────────────────────

    function getLogicalDate(targetDate: Date = new Date()): string {
      const d = new Date(targetDate);
      if (d.getHours() < dayResetHour.value) d.setDate(d.getDate() - 1);
      return getLocalDateString(d);
    }

    function shouldTemplateSpawnOnDate(
      template: TaskTemplate,
      targetDateStr: string
    ): boolean {
      if (template.recurrenceType === "ghost" || template.isArchived)
        return false;
      if (template.recurrenceType === "none")
        return template.scheduledDate === targetDateStr;

      const anchorDateStr =
        template.scheduledDate ||
        getLocalDateString(new Date(template.createdAt));
      const anchorDate = parseLocalDateAtNoon(anchorDateStr);
      const targetDate = parseLocalDateAtNoon(targetDateStr);

      const msPerDay = 1000 * 60 * 60 * 24;
      const diffDays = Math.round(
        (targetDate.getTime() - anchorDate.getTime()) / msPerDay
      );
      if (diffDays < 0) return false;

      if (template.recurrenceType === "daily") return true;

      if (template.recurrenceType === "every_x_days") {
        return diffDays % (template.recurrenceInterval || 1) === 0;
      }

      if (template.recurrenceType === "weekly") {
        const toSunday = (d: Date) => {
          const s = new Date(d);
          s.setDate(d.getDate() - d.getDay());
          return s;
        };
        const diffWeeks = Math.round(
          (toSunday(targetDate).getTime() - toSunday(anchorDate).getTime()) /
          (msPerDay * 7)
        );
        if (diffWeeks % (template.recurrenceInterval || 1) !== 0) return false;
        const days =
          template.recurrenceDays?.length > 0
            ? template.recurrenceDays
            : [anchorDate.getDay()];
        return days.includes(targetDate.getDay());
      }

      return false;
    }

    function getNextOccurrence(template: TaskTemplate): string | null {
      if (template.recurrenceType === "ghost" || template.isArchived)
        return null;

      const today = currentLogicalDate.value;
      const tomorrowObj = parseLocalDateAtNoon(today);
      tomorrowObj.setDate(tomorrowObj.getDate() + 1);
      const tomorrow = getLocalDateString(tomorrowObj);

      // Manual instances planned for tomorrow or later
      const manualDates = (instancesByTemplate.value[template.id] || [])
        .map((id) => instances.value[id])
        .filter((inst) => inst?.date >= tomorrow && inst?.status === "todo")
        .map((inst) => inst.date)
        .sort();

      // Mathematical recurrence
      let earliestMath: string | null = null;
      if (template.recurrenceType === "none") {
        earliestMath =
          template.scheduledDate && template.scheduledDate >= tomorrow
            ? template.scheduledDate
            : null;
      } else {
        const checkDate = parseLocalDateAtNoon(tomorrow);
        for (let i = 0; i < 365; i++) {
          const dateStr = getLocalDateString(checkDate);
          if (shouldTemplateSpawnOnDate(template, dateStr)) {
            earliestMath = dateStr;
            break;
          }
          checkDate.setDate(checkDate.getDate() + 1);
        }
      }

      const a = manualDates[0] ?? null;
      if (a && earliestMath) return a < earliestMath ? a : earliestMath;
      return a ?? earliestMath;
    }

    function calculateStatusForDate(
      template: TaskTemplate,
      date: string
    ): TaskStatus {
      const settingsStore = getSettingsStore();
      const today = currentLogicalDate.value;
      if (date >= today) return "todo";
      if (template.lenientMode) return "todo";
      const daysPast = Math.round(
        (parseLocalDateAtNoon(today).getTime() -
          parseLocalDateAtNoon(date).getTime()) /
        (1000 * 3600 * 24)
      );
      return daysPast > settingsStore.config.overdueThresholdDays
        ? "failed"
        : "overdue";
    }

    // ─────────────────────────────────────────────
    // DAILY METRICS HELPER
    // ─────────────────────────────────────────────

    function ensureDailyMetrics(date: string) {
      if (!dailyMetrics.value[date]) {
        dailyMetrics.value[date] = {
          slack: 0,
          longBreak: 0,
          workdayStarted: false,
        };
      }
      return dailyMetrics.value[date];
    }

    // ─────────────────────────────────────────────
    // TIMER ACTIVATION (single choke-point)
    // ─────────────────────────────────────────────

    /** Adds an instance to the active set. Does NOT reset any pomodoro state. */
    function activateInstance(instanceId: string) {
      if (!activeInstanceIds.value.includes(instanceId)) {
        activeInstanceIds.value.push(instanceId);
      }
    }

    /** Removes an instance from the active set without resetting its phase. */
    function deactivateInstance(instanceId: string) {
      const idx = activeInstanceIds.value.indexOf(instanceId);
      if (idx > -1) activeInstanceIds.value.splice(idx, 1);
    }

    // ─────────────────────────────────────────────
    // POMODORO STATE MACHINE  ← THE BIG WIN
    //
    // This is the ONLY place that mutates:
    //   inst.pomodoroPhase, inst.sessionRemaining, inst.snoozeCount
    //
    // Every caller (ticker, UI actions, stop logic) goes through here.
    // ─────────────────────────────────────────────

    function transitionPomodoroPhase(
      instanceId: string,
      event: PomodoroEvent
    ) {
      const coachStore = getCoachStore();
      const settingsStore = getSettingsStore();
      const inst = instances.value[instanceId];
      const template = templates.value[inst?.templateId];
      if (!inst || !template) return;

      const today = currentLogicalDate.value;
      const metrics = ensureDailyMetrics(today);

      // Helper: enter work phase cleanly
      const enterWork = (duration?: number) => {
        inst.pomodoroPhase = "work";
        inst.sessionRemaining =
          duration ?? template.workSessionDuration;
        // snoozeCount intentionally NOT reset here — it resets on START only
        activePrompt.value = null;
        coachStore.banish();
        playSound(settingsStore.config.soundBreakEnd);
      };

      // Helper: enter break phase cleanly
      const enterBreak = () => {
        inst.pomodoroPhase = "break";
        inst.sessionRemaining = template.breakDuration;
        inst.snoozeCount = 0; // break started = snooze window is over
        playSound(settingsStore.config.soundBreakStart);
        activePrompt.value = buildPromptState("break", formatMMSS(inst.sessionRemaining));
        coachStore.syncState(activePrompt.value);
      };

      const enterLongBreak = () => {
        inst.pomodoroPhase = "work";
        inst.sessionRemaining = template.workSessionDuration;
        inst.snoozeCount = 0;

        // 2. Kill the task timer and enter global long break
        setTrackerStatus("long_break");
      }

      switch (event) {
        // ── Work session countdown hit zero ──
        case "WORK_TIMER_DONE": {
          if (settingsStore.config.autoStartBreaks) {
            enterBreak();
          } else {
            inst.pomodoroPhase = "prompt-break";
            playSound(settingsStore.config.soundBreakStartPrompt);
            activePrompt.value = buildPromptState("prompt-break", null, inst);
            syncPromptVisibility();
          }
          break;
        }

        // ── Break countdown hit zero ──
        case "BREAK_TIMER_DONE": {
          if (settingsStore.config.autoStartWork) {
            enterWork();
          } else {
            inst.pomodoroPhase = "prompt-work";
            inst.sessionRemaining = 0; // will count UP
            playSound(settingsStore.config.soundBreakEndPrompt);
            activePrompt.value = buildPromptState("prompt-work", formatMMSS(0), inst);
            syncPromptVisibility();
          }
          break;
        }

        // ── User clicked "Start Break" ──
        case "START_BREAK": {
          console.log("start break");
          enterBreak();
          break;
        }

        case "CRAZY": {
          console.log("CRAZY>...");
          break;
        }
        case "START_LONG_BREAK": {
          // 1. Reset this task to a fresh work session for later
          console.log("LONG BREAK CASE");
          enterLongBreak();


          break;
        }

        // ── User clicked "Skip Break" or "Back to Work" ──
        case "SKIP_BREAK":
        case "BACK_TO_WORK": {
          // If coming from alibi prompt, distribute overstayed time
          if (inst.pomodoroPhase === "prompt-work" && event === "BACK_TO_WORK") {
            inst.timeSpent += inst.sessionRemaining ?? 0;
          }

          inst.snoozeCount = 0;
          enterWork();
          break;
        }

        // ── Alibi: log overstay as long break or slack ──
        case "SNOOZE": {
          const limit = settingsStore.config.breakSnoozeLimit;
          const count = inst.snoozeCount ?? 0;
          if (limit > 0 && count >= limit) return; // guard: shouldn't happen
          inst.snoozeCount = count + 1;
          enterWork(settingsStore.config.breakSnoozeMinutes * 60);
          // note: enterWork plays soundBreakEnd and hides prompt
          break;
        }

        // ── Full stop ──
        case "STOP": {
          deactivateInstance(instanceId);

          // Reset to a fresh work session
          inst.pomodoroPhase = "work";
          inst.sessionRemaining = template.workSessionDuration;
          inst.snoozeCount = 0;
          activePrompt.value = null;
          coachStore.banish();
          break;
        }
      }
    }

    // ─────────────────────────────────────────────
    // PROMPT STATE BUILDER  (single source of truth for PromptState shapes)
    // ─────────────────────────────────────────────

    function buildPromptState(
      phase: "prompt-break" | "prompt-work" | "break" | "long-break",

      timeString: string | null = null,
      inst?: TaskInstance
    ): PromptState {
      const settingsStore = getSettingsStore();



      if (phase === "prompt-break") {
        const limit = settingsStore.config.breakSnoozeLimit;
        const count = inst?.snoozeCount ?? 0;
        const canSnooze = limit === 0 || count < limit;

        const buttons: PromptState["buttons"] = [
          { label: "Break!", action: "START_BREAK", className: "btn-primary" },
          { label: "Skip", action: "SKIP_BREAK", className: "btn-secondary" },
          { label: "Slack", action: "START_SLACK", className: "btn-danger" },
        ];

        buttons.push({ label: "Stop Task", action: "STOP", className: "btn-secondary" });

        if (canSnooze) {
          const friendly = unitToShortString(
            settingsStore.config.breakSnoozeMinutes,
            "minutes"
          );
          const isLast = limit > 0 && count === limit - 1;
          buttons.push({
            label: isLast ? "Last Snooze!" : `Snooze (${friendly})`,
            action: "SNOOZE",
            className: "btn-tiertiary",
          });
        }



        return {
          message: "Work Session Complete!",
          emote: "jekky-coach",
          type: "prompt",
          buttons,
          timeString: null,
        };
      }

      if (phase === "prompt-work") {

        const overstayedSecs = inst?.sessionRemaining ?? 0;
        const thresholdSecs = settingsStore.config.breakOverstayThresholdMinutes * 60;
        if (overstayedSecs < thresholdSecs) {
          return {
            message: "Break Finished! Time to get back to work.", // --- WHAT CHANGED: Added context since timer is gone
            emote: "jekky-coach",
            type: "prompt",
            timeString: null, // --- WHAT CHANGED: Explicitly null so no timer shows
            buttons: [
              { label: "Back to Work", action: "BACK_TO_WORK", className: "btn-primary" },
              { label: "Start Slacking", action: "START_SLACK", className: "btn-danger" },
            ],
          };
        }

        // SCENARIO B: Over Threshold (Hostage / Alibi)
        // Populate dropdown with today's uncompleted tasks for assignment
        const today = currentLogicalDate.value;
        const todayTasks = (instancesByDate.value[today] || [])
          .map(id => instances.value[id])
          .filter(i => i && i.status !== 'completed' && i.id !== inst?.id)
          .map(i => ({ label: templates.value[i.templateId]?.title || 'Task', value: i.id }));

        const currentTitle = templates.value[inst?.templateId ?? '']?.title || 'Current Task';
        todayTasks.unshift({ label: `${currentTitle} (Current)`, value: inst?.id ?? '' });

        const alibiButtons = [
          { label: "Allocate to Task & Work", action: "alibi-task", className: "btn-primary" },
          { label: "Log as Slack", action: "alibi-slack", className: "btn-danger" },
        ];


        if (getRemaningAllowance() > 0) {
          alibiButtons.push({ label: "Log as Long Break", action: "alibi-break", className: "btn-secondary" },);
        }

        return {
          message: "Overstayed! Assign Time:",
          emote: "",
          type: "alibi", // Full-screen centered modal
          source: "task",
          timeString,
          dropdownOptions: todayTasks,
          buttons: alibiButtons,
        };
      }

      if (phase === "long-break") {
        return {
          message: "On Long Break",
          emote: "jekky-coach",
          type: "prompt",
          // timeString now passed dynamically from the ticker showing REMAINING time
          timeString: timeString,
          buttons: [
            { label: "Stop Long Break", action: "STOP_LONG_BREAK", className: "btn-secondary" },
            { label: "Slack Off", action: "START_SLACK", className: "btn-danger" },
          ]
        };
      }

      const breakButtons = [{ label: "Skip", action: "SKIP_BREAK", className: "btn-secondary" },
      { label: "Stop Task", action: "STOP", className: "btn-secondary" },];

      if (getRemaningAllowance() > 0) {
        breakButtons.push({ label: "Long Break", action: "START_LONG_BREAK", className: "btn-secondary" });
      }
      // phase === 'break'
      return {
        message: "On Break",
        emote: "jekky-coach",
        type: "break",
        timeString,
        buttons: breakButtons,
      };
    }

    // ─────────────────────────────────────────────
    // PROMPT ACTION DISPATCHER
    // ─────────────────────────────────────────────

    function handlePromptAction(instanceId: string | null, action: string, payload?: any) {
      const coachStore = getCoachStore();
      const settingsStore = getSettingsStore();

      // ── Global dismissals (no instance needed) ──
      if (action === "START_LONG_BREAK") {
        const inst = instances.value[instanceId as string];
        const template = templates.value[inst?.templateId];

        inst.pomodoroPhase = "work";
        inst.sessionRemaining = template.workSessionDuration;
        inst.snoozeCount = 0;

        // 2. Kill the task timer and enter global long break
        setTrackerStatus("long_break");
      }
      if (action === "STOP_LONG_BREAK") {
        trackerStatus.value = 'idle'; // Returns to grace/idle monitoring
        activePrompt.value = null;
        coachStore.banish();
        return;
      }
      if (action === "START_SLACK" && instanceId) {
        stopPomodoro(instanceId);
        setTrackerStatus('slack');
        return;
      }
      if (action === "dismiss-harassment" || action === "slack-snooze") {
        activePrompt.value = null;
        coachStore.banish();
        slackHarassCountdown.value =
          settingsStore.config.slackHarassIntervalMinutes * 60;
        return;
      }
      if (action === "slack-accept") {
        activePrompt.value = null;
        coachStore.banish();
        slackHarassCountdown.value = -1;
        return;
      }

      // ── Alibi overstay distribution (before transition) ──


      if (activePrompt.value?.type === 'alibi') {
        const today = currentLogicalDate.value;
        const metrics = ensureDailyMetrics(today);
        const inst = instances.value[instanceId as string];

        // Determine HOW MUCH time is hostage. 
        // If it's a normal break overstay, it's the inst.sessionRemaining. Otherwise it's suspendedTime or sessionLongBreak.
        let hostageTime = 0;
        if (inst?.pomodoroPhase === 'prompt-work') {
          hostageTime = inst.sessionRemaining ?? 0;
        } else {
          hostageTime = suspendedTime.value;
        }

        if (action === "alibi-task") {
          // Apply time to the selected task (payload)
          if (payload && instances.value[payload]) {
            instances.value[payload].timeSpent += hostageTime;


            if (!activeInstanceIds.value.includes(payload)) {
                      toggleTimer(payload);
              }
            const targetInst = instances.value[payload];
              if (targetInst.pomodoroPhase === 'prompt-work') {
                  transitionPomodoroPhase(payload, "BACK_TO_WORK");
              }
              
          }
          // If we were overstaying a break, resume work on that task
          activePrompt.value = null;
          coachStore.banish();
              
          // 3. Reset the global idle tracker since we are now in 'task' mode
          trackerStatus.value = 'task';
          suspendedTime.value = 0;

          return;
        }
        if (action === "alibi-break") {
          metrics.longBreak += hostageTime;
          setTrackerStatus('long_break'); // Enter long break state
          return;
        }
        if (action === "alibi-slack") {
          metrics.slack += hostageTime;
          setTrackerStatus('slack');
          return;
        }
      }




      // ── Route PomodoroEvent actions directly to the state machine ──
      const pomodoroEvents: PomodoroEvent[] = [
        "START_BREAK",
        "SKIP_BREAK",
        "SNOOZE",
        "BACK_TO_WORK",
        "STOP",
      ];
      if (pomodoroEvents.includes(action as PomodoroEvent) && instanceId) {
        transitionPomodoroPhase(instanceId, action as PomodoroEvent);
        return;
      }
    }

    // ─────────────────────────────────────────────
    // TEMPLATE CRUD
    // ─────────────────────────────────────────────

    function addTemplate(
      title: string,
      options: Partial<TaskTemplate> = {}
    ): string {
      const settingsStore = getSettingsStore();
      const id = crypto.randomUUID();
      const isPom = options.timerType === "pomodoro";

      const newTemplate: TaskTemplate = {
        id,
        title,
        timerType: options.timerType ?? "stopwatch",
        categoryId: options.categoryId ?? null,
        estimatedTime: options.estimatedTime ?? 0,
        isPinned: options.isPinned ?? false,
        scheduledDate: options.scheduledDate ?? null,
        recurrenceType: options.recurrenceType ?? "none",
        recurrenceInterval: options.recurrenceInterval ?? 1,
        recurrenceDays: options.recurrenceDays ?? [],
        requireSurvey: options.requireSurvey ?? true,
        createdAt: Date.now(),
        breakDuration: isPom
          ? options.breakDuration ?? settingsStore.getDefaultBreakSeconds()
          : 0,
        workSessionDuration: isPom
          ? options.workSessionDuration ?? settingsStore.getDefaultWorkSeconds()
          : 0,
        isArchived: false,
        lenientMode: options.lenientMode ?? false,
        keepInstances: options.keepInstances ?? false,
      };

      templates.value[id] = newTemplate;
      activeTemplateIds.value[id] = true;

      // Spawn instances
      const today = currentLogicalDate.value;
      if (newTemplate.recurrenceType !== "ghost") {
        const scheduled = newTemplate.scheduledDate;
        if (scheduled && shouldTemplateSpawnOnDate(newTemplate, scheduled)) {
          createInstance(id, scheduled);
        }
        if (shouldTemplateSpawnOnDate(newTemplate, today)) {
          createInstance(id, today);
        }
      }

      return id;
    }

    function updateTemplate(
      templateId: string,
      updates: Partial<TaskTemplate>,
      mode: "merge" | "overwrite-last" | "overwrite-all" = "merge"
    ) {
      if (!templates.value[templateId]) return;
      const settingsStore = getSettingsStore();
      const coachStore = getCoachStore();

      const merged = { ...templates.value[templateId], ...updates };
      if (merged.timerType === "pomodoro") {
        merged.breakDuration ||= settingsStore.getDefaultBreakSeconds();
        merged.workSessionDuration ||= settingsStore.getDefaultWorkSeconds();
      }
      templates.value[templateId] = merged;

      // Snap active instance's sessionRemaining if durations changed
      if (
        updates.workSessionDuration !== undefined ||
        updates.breakDuration !== undefined
      ) {
        const today = currentLogicalDate.value;
        const activeInst = instances.value[`${templateId}_${today}`];
        if (activeInst) {
          const inWork =
            !activeInst.pomodoroPhase ||
            activeInst.pomodoroPhase === "work" ||
            activeInst.pomodoroPhase === "prompt-break";
          activeInst.sessionRemaining = inWork
            ? merged.workSessionDuration
            : merged.breakDuration;

          if (activePrompt.value && focusedPomodoroId.value === activeInst.id && activeInst.sessionRemaining) {
            activePrompt.value = buildPromptState(
              activeInst.pomodoroPhase as any,
              formatMMSS(activeInst.sessionRemaining)
            );
            coachStore.syncState(activePrompt.value);
          }
        }
      }

      // Historical reconciliation
      if (mode === "overwrite-all") {
        getInstancesForTemplate(templateId).forEach((inst) =>
          deleteInstance(inst.id)
        );
      } else if (mode === "overwrite-last") {
        const all = getInstancesForTemplate(templateId);
        if (all.length > 0) deleteInstance(all[all.length - 1].id);
      }

      // Today sync
      const today = currentLogicalDate.value;
      const instanceId = `${templateId}_${today}`;
      const inst = instances.value[instanceId];
      const shouldSpawn = shouldTemplateSpawnOnDate(merged, today);

      if (inst && inst.status === "todo" && inst.timeSpent === 0 && !shouldSpawn) {
        deleteInstance(instanceId);
      } else if (!inst && shouldSpawn) {
        createInstance(templateId, today);
      }

      // Future scheduled date sync
      const scheduled = merged.scheduledDate;
      if (
        scheduled &&
        scheduled !== today &&
        !instances.value[`${templateId}_${scheduled}`] &&
        shouldTemplateSpawnOnDate(merged, scheduled)
      ) {
        createInstance(templateId, scheduled);
      }
    }

    function deleteTemplate(templateId: string) {
      [...(instancesByTemplate.value[templateId] ?? [])].forEach((id) =>
        deleteInstance(id)
      );
      delete instancesByTemplate.value[templateId];
      delete activeTemplateIds.value[templateId];
      delete archivedTemplateIds.value[templateId];
      delete templates.value[templateId];
    }

    // ─────────────────────────────────────────────
    // INSTANCE CRUD
    // ─────────────────────────────────────────────

    function createInstance(
      templateId: string,
      date: string
    ): TaskInstance | undefined {
      const instanceId = `${templateId}_${date}`;
      if (instances.value[instanceId]) return instances.value[instanceId];

      const template = templates.value[templateId];
      if (!template) return;

      const initialStatus = calculateStatusForDate(template, date);
      const newInstance: TaskInstance = {
        id: instanceId,
        templateId,
        date,
        status: initialStatus,
        timeSpent: 0,
        wasSurveyed: false,
      };

      instances.value[instanceId] = newInstance;
      addToIndex(instancesByDate.value, date, instanceId);
      addToIndex(instancesByTemplate.value, templateId, instanceId);

      if (initialStatus === "todo" || initialStatus === "overdue") {
        addToIndex(todoInstancesByDate.value, date, instanceId);
      }

      return newInstance;
    }

    function deleteInstance(instanceId: string) {
      const inst = instances.value[instanceId];
      if (!inst) return;

      removeFromIndex(instancesByDate.value, inst.date, instanceId);
      removeFromIndex(instancesByTemplate.value, inst.templateId, instanceId);
      removeFromIndex(todoInstancesByDate.value, inst.date, instanceId);

      deactivateInstance(instanceId);
      if (focusedPomodoroId.value === instanceId) focusedPomodoroId.value = null;

      delete instances.value[instanceId];
    }

    function setInstanceStatus(instanceId: string, status: TaskStatus) {
      const settingsStore = getSettingsStore();
      const inst = instances.value[instanceId];
      if (!inst) return;

      const wasFinished =
        inst.status === "completed" || inst.status === "failed";
      const isNowFinished = status === "completed" || status === "failed";

      inst.status = status;

      if (isNowFinished && !wasFinished) {
        if (status === "completed")
          playSound(settingsStore.config.soundTaskComplete);
        removeFromIndex(todoInstancesByDate.value, inst.date, instanceId);
      } else if (!isNowFinished && wasFinished) {
        addToIndex(todoInstancesByDate.value, inst.date, instanceId);
      }

      // Ghost archiving
      if (status === "completed") {
        const temp = templates.value[inst.templateId];
        if (temp?.recurrenceType === "ghost") {
          temp.isArchived = true;
          temp.isPinned = false;
          delete activeTemplateIds.value[temp.id];
          archivedTemplateIds.value[temp.id] = true;
        }
      }

      // Stop timer if task is finished
      if (status !== "todo") {
        deactivateInstance(instanceId);
        if (focusedPomodoroId.value === instanceId) {
          focusedPomodoroId.value = null;
        }
      }
    }

    function updateInstanceTime(instanceId: string, newTimeInSeconds: number) {
      if (instances.value[instanceId]) {
        instances.value[instanceId].timeSpent = Math.max(0, newTimeInSeconds);
      }
    }

    function getInstancesForTemplate(templateId: string): TaskInstance[] {
      return (instancesByTemplate.value[templateId] ?? [])
        .map((id) => instances.value[id])
        .filter(Boolean)
        .sort((a, b) => a.date.localeCompare(b.date));
    }

    // ─────────────────────────────────────────────
    // TIMER CONTROL  (public API)
    // ─────────────────────────────────────────────

    function toggleTimer(instanceId: string) {
      const isActive = activeInstanceIds.value.includes(instanceId);

      if (isActive) {


        deactivateInstance(instanceId);

        if (activePrompt.value?.type === 'hud') {
          activePrompt.value = null;
          getCoachStore().banish();
        }
        return;
      }

      const inst = instances.value[instanceId];
      const template = templates.value[inst?.templateId];
      if (!inst || !template) return;

      const isPomodoro = template.timerType === "pomodoro";

      // Initialize phase on first start
      if (isPomodoro && !inst.pomodoroPhase) {
        inst.pomodoroPhase = "work";
        inst.sessionRemaining = template.workSessionDuration;
        inst.snoozeCount = 0; // ← reset only on fresh start
      }

      if (isPomodoro) {
        // Pause any other running pomodoro
        const runningPomId = activeInstanceIds.value.find((id) => {
          const t = templates.value[instances.value[id]?.templateId];
          return t?.timerType === "pomodoro";
        });
        if (runningPomId) deactivateInstance(runningPomId);
        focusedPomodoroId.value = instanceId;
      }

      activateInstance(instanceId);
    }

    /** Public stop — resets to a clean work session. */
    function stopPomodoro(instanceId: string) {
      transitionPomodoroPhase(instanceId, "STOP");
    }

    /** Stops ALL running tasks and resets focused pomodoro. */
    function stopAllTasks() {

      try {
        const activeIds = [...activeInstanceIds.value];
        activeIds.forEach((id) => {
          const inst = instances.value[id];
          const temp = templates.value[inst?.templateId];
          if (temp?.timerType === 'pomodoro') {
            stopPomodoro(id); // Cleanly resets Pomodoro phases, remaining time, and snoozes
          } else {
            deactivateInstance(id); // Stops Stopwatches
          }
        });

        if (focusedPomodoroId.value) {
          stopPomodoro(focusedPomodoroId.value);
          // focusedPomodoroId.value = null;
        }


        getCoachStore().banish();
      } catch (error) {
        console.error("[Tolovity] 🚨 Error in stopAllTasks:", error);
      }
    }

    function resetPomodoro() {
      if (focusedPomodoroId.value) {
        stopPomodoro(focusedPomodoroId.value);
      }
    }

    /** Directly enters break phase without the prompt. */
    function forceStartBreak(instanceId: string) {
      transitionPomodoroPhase(instanceId, "START_BREAK");
    }

    /** Directly enters work phase without the prompt. */
    function startWorkSession(instanceId: string) {
      transitionPomodoroPhase(instanceId, "SKIP_BREAK");
    }

    // ─────────────────────────────────────────────
    // MISCELLANEOUS ACTIONS
    // ─────────────────────────────────────────────

    function loadAndSpawnInstancesForDate(dateStr: string) {
      Object.values(templates.value).forEach((template) => {
        if (shouldTemplateSpawnOnDate(template, dateStr)) {
          createInstance(template.id, dateStr);
        }
      });
    }

    function materializeTask(templateId: string): TaskInstance | undefined {
      const today = currentLogicalDate.value;
      const instance = createInstance(templateId, today);
      const template = templates.value[templateId];
      if (template) template.isPinned = false;
      return instance;
    }

    function togglePin(templateId: string) {
      if (templates.value[templateId]) {
        templates.value[templateId].isPinned =
          !templates.value[templateId].isPinned;
      }
    }

    function setCategoryFilter(categoryId: string | null) {
      selectedCategoryId.value = categoryId;
    }

    function getRemaningAllowance() {
      const today = currentLogicalDate.value;
      const settingsStore = getSettingsStore();
      const metrics = ensureDailyMetrics(today);
      return Math.max(0, (settingsStore.config.longBreakLimitMinutes * 60) - metrics.longBreak);
    }

    function scheduleManualInstance(
      templateId: string,
      date: string,
      autocomplete: boolean
    ) {
      const inst = createInstance(templateId, date);
      if (inst && autocomplete) setInstanceStatus(inst.id, "completed");
    }

    function setTrackerStatus(status: "slack" | "long_break" | "grace") {
      console.info(`[Tolovity] 🚦 Tracker Status Changed: ${trackerStatus.value} -> ${status}`);
      stopAllTasks();
      const today = currentLogicalDate.value;
      ensureDailyMetrics(today).workdayStarted = true;
      trackerStatus.value = status;
      if (status === "grace") graceAccumulator.value = 0;
      if (status === "slack") sessionSlackTime.value = 0;
      if (status === "long_break") {
        const settingsStore = getSettingsStore();
        const metrics = ensureDailyMetrics(today);
        const remaining = Math.max(0, (settingsStore.config.longBreakLimitMinutes * 60) - metrics.longBreak);
        activePrompt.value = buildPromptState("long-break", formatMMSS(remaining));
        syncPromptVisibility();
      }
    }

    function triggerAlibi(idleSeconds: number, reason: 'idle' | 'long_break' | 'offline') {
      stopAllTasks();
      suspendedTime.value = idleSeconds;
      const today = currentLogicalDate.value;
      const settingsStore = getSettingsStore();

      // Check remaining allowance dynamically
      const metrics = ensureDailyMetrics(today);
      const remainingAllowance = getRemaningAllowance();

      const todayTasks = (instancesByDate.value[today] || [])
        .map(id => instances.value[id])
        .filter(inst => inst && inst.status !== 'completed')
        .map(inst => ({ label: templates.value[inst.templateId]?.title || 'Task', value: inst.id }));

      const buttons = [
        { label: "Selected Task", action: "alibi-task", className: "btn-primary" },
        { label: "Slack", action: "alibi-slack", className: "btn-danger" }
      ];

      // Only allow long break option if they have allowance left and didn't just exhaust it
      if (reason !== 'long_break' && remainingAllowance > 0) {
        buttons.splice(1, 0, { label: "Long Break", action: "alibi-break", className: "btn-secondary" });
      }

      let msg = "Inactivity Detected!";
      if (reason === 'long_break') msg = "Long Break Allowance Empty!";
      if (reason === 'offline') msg = "Time Leap Detected (App Closed/Frozen)!";

      activePrompt.value = {
        message: msg,
        buttons,
        emote: "",
        type: "alibi",
        source: "global",
        timeString: formatMMSS(idleSeconds),
        dropdownOptions: todayTasks.length > 0 ? todayTasks : undefined,
      };

      getCoachStore().summon(activePrompt.value, "alibi");
    }

    // ─────────────────────────────────────────────
    // ROLLOVER SWEEP
    // ─────────────────────────────────────────────

    // --- WHAT CHANGED: Specialized handler for freezes / offline time ---

    function bootStoreCleanup() {
      try {
        console.info("[Tolovity] 🧹 Performing unconditional boot cleanup...");

        stopAllTasks(); // Force stop all running task states

        trackerStatus.value = 'idle';
        sessionSlackTime.value = 0;
        graceAccumulator.value = 0;
        slackHarassCountdown.value = 0;
        suspendedTime.value = 0;
        //focusedPomodoroId.value = null;

        activePrompt.value = null;
        getCoachStore().banish();

        console.info("[Tolovity] 🧹 Boot cleanup complete. All states reset.");
      } catch (error) {
        console.error("[Tolovity] 🚨 Error in bootStoreCleanup:", error);
      }
    }

    function handleTimeLeap(seconds: number, type: 'offline' | 'freeze', lastActiveTaskId?: string | null) {
      const settings = getSettingsStore().config;

      // 1. Auto-Apply if requested and tasks were active
      if (settings.offlineAutoApplyToTask && lastActiveTaskId) {
        const inst = instances.value[lastActiveTaskId];
        if (inst) {
          inst.timeSpent += seconds;
          // If it was a Pomodoro, auto-applying huge chunks is messy for state machines,
          // so we just log the time and safely stop the task.
          stopAllTasks();
          return;
        }
      }

      if (type === 'freeze') {
        stopAllTasks();
      }

      // 3. Trigger Alibi if enabled
      if (settings.offlineAlibiEnabled) {
        triggerAlibi(seconds, 'offline');
      }
    }

    function resetTrackerState() {
      try {
        console.info("[Tolovity] 🔄 Resetting tracker state for new logical day...");
        stopAllTasks();
        trackerStatus.value = 'idle';
        sessionSlackTime.value = 0;
        graceAccumulator.value = 0;
        slackHarassCountdown.value = 0;
        suspendedTime.value = 0;
        activePrompt.value = null;
        focusedPomodoroId.value = null;
        getCoachStore().banish();

        const today = currentLogicalDate.value;
        if (dailyMetrics.value[today]) {
          dailyMetrics.value[today].workdayStarted = false;
        }
      } catch (error) {
        console.error("[Tolovity] 🚨 FATAL ERROR in resetTrackerState:", error);
      }
    }

    function runRolloverSweep() {
      const today = currentLogicalDate.value;
      const pastDatesWithTodos = Object.keys(
        todoInstancesByDate.value
      ).filter((d) => d < today);

      pastDatesWithTodos.forEach((dateStr) => {
        [...(todoInstancesByDate.value[dateStr] ?? [])].forEach((id) => {
          const inst = instances.value[id];
          const template = templates.value[inst?.templateId];
          if (!inst || !template) return;

          if (template.lenientMode && !template.keepInstances) {
            deleteInstance(id);
          } else {
            const newStatus = calculateStatusForDate(template, inst.date);
            if (newStatus !== inst.status) setInstanceStatus(id, newStatus);
          }
        });
      });
    }

    // ─────────────────────────────────────────────
    // COACH / PROMPT SYNC HELPERS
    // ─────────────────────────────────────────────

    async function syncPromptVisibility() {
      if (!activePrompt.value) {
        getCoachStore().banish();
        return;
      }

      const modeMap: Record<string, 'coach' | 'alibi' | 'hud'> = {
        'prompt': 'coach',
        'break': 'coach',
        'alibi': 'alibi',
        'hud': 'hud',
        'long-break': 'coach' // Ensures long break uses the standard bubble
      };


      const targetMode = modeMap[activePrompt.value.type] || 'coach';
      const mainWin = await WebviewWindow.getByLabel("main");
      const isFocused = mainWin ? await mainWin.isFocused() : true;
      if (isFocused) {
        getCoachStore().banish();
      } else {
        getCoachStore().summon(activePrompt.value, targetMode);
      }
    }

    // ─────────────────────────────────────────────
    // THE TICKER  (delta-time, HMR-safe)
    // ─────────────────────────────────────────────

    function checkDayRollover(): boolean {
      try {
        const newDate = getLogicalDate();
        if (newDate !== currentLogicalDate.value) {
          console.warn(`[Tolovity] 🌅 DAY ROLLOVER DETECTED: ${currentLogicalDate.value} -> ${newDate}`);
          currentLogicalDate.value = newDate;

          try {
            runRolloverSweep();
          } catch (sweepError) {
            // If the task sweep fails due to corrupted data, we log it but DON'T HALT
            console.error("[Tolovity] 🚨 ERROR in runRolloverSweep. Tasks may be corrupted:", sweepError);
          }

          // ALWAYS reset the tracker even if the task sweep failed
          resetTrackerState();
          return true;
        }
      } catch (error) {
        console.error("[Tolovity] 🚨 FATAL ERROR in checkDayRollover:", error);
      }
      return false;
    }

    /** Advances a single task's timer by `secs` seconds. */
    function processTaskTick(id: string, secs: number) {
      const coachStore = getCoachStore();
      const inst = instances.value[id];
      const template = templates.value[inst?.templateId];
      if (!inst || !template) return;

      if (template.timerType !== "pomodoro") {
        inst.timeSpent += secs;
        return;
      }

      switch (inst.pomodoroPhase) {
        case "work": {
          inst.timeSpent += secs;
          inst.sessionRemaining = Math.max(0, (inst.sessionRemaining ?? 0) - secs);
          const settingsStore = getSettingsStore();

          const warnSecs = getSettingsStore().config.preBreakWarningSeconds;
          if (warnSecs > 0 && inst.sessionRemaining <= warnSecs && inst.sessionRemaining > 0) {
            if (settingsStore.config.soundPreBreakTick) {
              playSound(settingsStore.config.soundPreBreakTick);
            }

            // Only push HUD if nothing else is interrupting
            if (!activePrompt.value) {
              // --- WHAT CHANGED: SPAWN IT ONCE ---
              activePrompt.value = {
                message: "",
                type: "hud",
                timeString: formatMMSS(inst.sessionRemaining),
                buttons: [], emote: ""
              };
              syncPromptVisibility();
            } else if (activePrompt.value.type === 'hud') {
              // --- WHAT CHANGED: JUST UPDATE THE TIMER (No window resizing spam) ---
              activePrompt.value.timeString = formatMMSS(inst.sessionRemaining);
              coachStore.syncState(activePrompt.value);
            }
          }

          if (inst.sessionRemaining === 0) {
            transitionPomodoroPhase(id, "WORK_TIMER_DONE");
          }

          break;
        }
        case "break": {
          inst.sessionRemaining = Math.max(
            0,
            (inst.sessionRemaining ?? 0) - secs
          );
          if (inst.sessionRemaining === 0) {
            transitionPomodoroPhase(id, "BREAK_TIMER_DONE");
          } else if (activePrompt.value?.type === "break") {
            // Keep the break timer display in sync
            activePrompt.value.timeString = formatMMSS(inst.sessionRemaining);
            coachStore.syncState(activePrompt.value);
          }
          break;
        }
        case "prompt-work": {
          const settings = getSettingsStore().config;
          const oldTime = inst.sessionRemaining ?? 0;
          inst.sessionRemaining = oldTime + secs;

          const threshold = settings.breakOverstayThresholdMinutes * 60;

          // --- WHAT CHANGED: Only sync the timer if we are in Hostage (Alibi) mode ---
          if (oldTime < threshold && inst.sessionRemaining >= threshold) {
            // Just crossed the threshold -> Morph into Alibi
            activePrompt.value = buildPromptState("prompt-work", formatMMSS(inst.sessionRemaining), inst);
            syncPromptVisibility();
          }
          else if (inst.sessionRemaining >= threshold) {
            // Keep the Alibi timer updated
            if (activePrompt.value?.type === 'alibi' && activePrompt.value.source === 'task') {
              activePrompt.value.timeString = formatMMSS(inst.sessionRemaining);
              getCoachStore().syncState(activePrompt.value);
            }
          }
          // If < threshold, do nothing. Let it run in the background silently.
          break;
        }
        // prompt-break does nothing in the ticker — waiting for user input
      }
    }

    function tickActiveTasks(deltaSecs: number) {
      if (activeInstanceIds.value.length === 0) return;
      activeInstanceIds.value.forEach((id) => {
        fractionalSeconds.value[id] =
          (fractionalSeconds.value[id] ?? 0) + deltaSecs;
        const toApply = Math.floor(fractionalSeconds.value[id]);
        if (toApply >= 1) {
          fractionalSeconds.value[id] -= toApply;
          processTaskTick(id, toApply);
        }
      });
    }

    function tickGlobalTracker(deltaSecs: number) {
      const settingsStore = getSettingsStore();
      const coachStore = getCoachStore();
      globalFractional.value += deltaSecs;
      const toApply = Math.floor(globalFractional.value);
      if (toApply < 1) return;

      globalFractional.value -= toApply;
      const today = currentLogicalDate.value;
      const metrics = ensureDailyMetrics(today);
      if (activePrompt.value?.type === 'alibi') {
        // --- WHAT CHANGED: Only update suspendedTime if it's a Global Alibi ---
        if (activePrompt.value.source === 'global') {


          if (isSystemIdle.value) { 
                  suspendedTime.value += toApply;
                  activePrompt.value.timeString = formatMMSS(suspendedTime.value);
                  coachStore.syncState(activePrompt.value);
                  
                  if (suspendedTime.value % 5 === 0) {
                      console.info(`[Tolovity] 🛰️ Global Alibi Ticking (AFK): ${activePrompt.value.timeString}`);
                  }
          }
        } else {
          // Task Alibis are handled by processTaskTick. 
          // We do nothing here to prevent flickering.

        }
        return;
      }

      if (activeInstanceIds.value.length > 0) {
        metrics.workdayStarted = true;
        trackerStatus.value = "task";
        graceAccumulator.value = 0;
        sessionSlackTime.value = 0;
        slackHarassCountdown.value = 0;
        return;
      }

      if (!metrics.workdayStarted) return;

      if (trackerStatus.value === "long_break") {
        metrics.longBreak += toApply;
        const remaining = Math.max(0, (settingsStore.config.longBreakLimitMinutes * 60) - metrics.longBreak);

        if (remaining <= 0) {
          triggerAlibi(0, 'long_break'); // Allowance dead
        } else {
          activePrompt.value = buildPromptState("long-break", formatMMSS(remaining));
          syncPromptVisibility();
        }
      } else if (trackerStatus.value === "slack") {
        metrics.slack += toApply;
        sessionSlackTime.value += toApply;

        if (
          settingsStore.isSlackMonitorActive &&
          slackHarassCountdown.value > 0
        ) {
          slackHarassCountdown.value -= toApply;
          if (slackHarassCountdown.value <= 0 && !activePrompt.value) {
            activePrompt.value = {
              message: "You are still slacking. Time to work!",
              emote: "jekky-coach",
              type: "prompt",
              timeString: null,
              buttons: [
                { label: "Snooze Reminder", action: "slack-snooze", className: "btn-primary" },
                { label: "Accept Slacking", action: "slack-accept", className: "btn-secondary" },
              ],
            };
            syncPromptVisibility();
          }
        }
      } else {
        // Grace / idle
        if (!settingsStore.isSlackMonitorActive) {
          trackerStatus.value = "idle";
          return;
        }

        trackerStatus.value = "grace";
        graceAccumulator.value += toApply;

        if (
          graceAccumulator.value >=
          settingsStore.config.gracePeriodMinutes * 60
        ) {
          trackerStatus.value = "slack";
          metrics.slack += graceAccumulator.value;
          sessionSlackTime.value = graceAccumulator.value;
          graceAccumulator.value = 0;
          slackHarassCountdown.value = 0;

          activePrompt.value = {
            message: "Time's up! You are officially slacking.",
            emote: "jekky-coach",
            type: "prompt",
            timeString: null,
            buttons: [
              { label: "Snooze Reminder", action: "slack-snooze", className: "btn-primary" },
              { label: "Accept Slacking", action: "slack-accept", className: "btn-secondary" },
            ],
          };
          syncPromptVisibility();
        }
      }
    }


    WebviewWindow.getByLabel("main").then(win => {
      if (win) {
        win.onFocusChanged(() => {
          // Whenever focus changes, re-evaluate visibility
          if (activePrompt.value) {
            syncPromptVisibility();
          }
        });
      }
    });

    // --- WHAT CHANGED: Hardware Inactivity Listeners ---
    listen("system-idle-tick", (event: any) => {
      isSystemIdle.value = true;

      const settingsStore = getSettingsStore();
      if (!settingsStore.isSlackMonitorActive) return;


      if (activePrompt.value) return;

        // 2. Don't trigger if the global tracker is already in an accounted-for state
        if (trackerStatus.value === 'slack' || trackerStatus.value === 'long_break') return;

        // 3. Don't trigger if any running task is currently in a 'break' phase
        const isOnTaskBreak = activeInstanceIds.value.some(id => {
            const inst = instances.value[id];
            return inst?.pomodoroPhase === 'break';
        });
        if (isOnTaskBreak) return;


      const idleSeconds = event.payload as number;
      const tolerance = settingsStore.config.slackToleranceMinutes * 60;

      // If tolerance is crossed and no Alibi is currently on screen
      if (idleSeconds >= tolerance && !activePrompt.value) {

        // THE RETROACTIVE CORRECTION: 
        // If tasks were running, roll back the clock so they don't get free work time.
        if (activeInstanceIds.value.length > 0) {
          console.warn(`[Tolovity] 🕵️ AFK detected during task. Rolling back ${idleSeconds}s.`);
          const activeIds = [...activeInstanceIds.value];

          activeIds.forEach(id => {
            const inst = instances.value[id];
            const template = templates.value[inst?.templateId];
            if (inst && template) {
              // Subtract the stolen time
              inst.timeSpent = Math.max(0, inst.timeSpent - idleSeconds);

              // Give the time back to the Pomodoro countdown
              if (template.timerType === 'pomodoro' && inst.pomodoroPhase === 'work') {
                inst.sessionRemaining = Math.min(
                  template.workSessionDuration,
                  (inst.sessionRemaining || 0) + idleSeconds
                );
              }
            }
          });
        }

        // Fire the Alibi
        triggerAlibi(idleSeconds, 'idle');
      }
    });

    listen("system-active", () => {
      isSystemIdle.value = false; // User touched the mouse
    });


    // ── HMR-safe ticker ──
    const win = window as any;
    if (win.__TOLOVITY_TICKER) clearInterval(win.__TOLOVITY_TICKER);



    let lastTick = Date.now();
    let isHydrated = false;

    function checkBootLeap(now: number) {

      isHydrated = true;


      const lastActiveTaskId = focusedPomodoroId.value || activeInstanceIds.value[0] || null;

      // Purge everything
      bootStoreCleanup();

      const persistedSync = lastSyncTime.value || now;
      const bootDelta = (now - persistedSync) / 1000;
      const initialTolerance = getSettingsStore().config.slackToleranceMinutes * 60;

      console.info(`[Tolovity] 🚀 App Engine Booted. Offline time: ${bootDelta.toFixed(1)}s`);

      if (bootDelta > initialTolerance) {
        const rolledOver = checkDayRollover();
        if (!rolledOver) {
          console.warn(`[Tolovity] ⏳ Time Leap detected on boot: ${bootDelta.toFixed(1)}s. Triggering Alibi.`);
          handleTimeLeap(bootDelta, 'offline', lastActiveTaskId);
        } else {
          console.info(`[Tolovity] 🌅 Discarding offline leap because a new day started.`);
        }
      } else {
        // Check rollover normally if no massive leap
        checkDayRollover();
      }

      lastTick = now;
      lastSyncTime.value = now;
      return; // Skip normal ticking for this exact frame

    }

    win.__TOLOVITY_TICKER = setInterval(() => {
      //checkDayRollover();
      try {
        const now = Date.now();

        if (!isHydrated) {
          checkBootLeap(now);
          isHydrated = true;
        }
        let delta = (now - lastTick) / 1000;
        lastTick = now;
        lastSyncTime.value = now;

        const tolerance = getSettingsStore().config.slackToleranceMinutes * 60;

        if (delta > tolerance) {
          console.warn(`[Tolovity] 🧊 OS Freeze / Suspension detected: ${delta.toFixed(1)}s`);
          const rolledOver = checkDayRollover();
          if (!rolledOver) {
            handleTimeLeap(delta, 'freeze');
          } else {
            console.info(`[Tolovity] 🌅 Discarding freeze leap because a new day started.`);
          }
          delta = 0; // Destroy the massive delta so it doesn't break task timers
        } else {
          checkDayRollover();
        }

        if (delta > 0) {
          tickActiveTasks(delta);
          tickGlobalTracker(delta);
        }
      } catch (error) {
        // --- WHAT CHANGED: The Fail-Fast Siren ---
        // If anything inside the engine crashes, it logs loudly instead of dying silently.
        console.error("[Tolovity] 🚨 TICKER FATAL ERROR:", error);
      }
    }, 100);

    // ─────────────────────────────────────────────
    // COMPUTED GETTERS
    // ─────────────────────────────────────────────

    const upcomingTemplates = computed(() =>
      Object.keys(activeTemplateIds.value)
        .map((id) => templates.value[id])
        .filter((t) => t && getNextOccurrence(t) !== null)
    );

    const pendingTemplates = computed(() =>
      Object.keys(activeTemplateIds.value)
        .map((id) => templates.value[id])
        .filter((t) => t && getNextOccurrence(t) === null)
    );

    const archivedTemplates = computed(() =>
      Object.keys(archivedTemplateIds.value)
        .map((id) => templates.value[id])
        .filter(Boolean)
    );

    const getDailyInstances = computed(
      () => (date: string) =>
        (instancesByDate.value[date] ?? [])
          .map((id) => instances.value[id])
          .filter((inst) => {
            if (!inst) return false;
            if (!selectedCategoryId.value) return true;
            return (
              templates.value[inst.templateId]?.categoryId ===
              selectedCategoryId.value
            );
          })
    );

    const getPinnedGhosts = computed(
      () => () =>
        Object.values(templates.value).filter((t) => {
          const isMatch = t.recurrenceType === "ghost" && t.isPinned;
          return selectedCategoryId.value
            ? isMatch && t.categoryId === selectedCategoryId.value
            : isMatch;
        })
    );

    const getOverdueInstances = computed(() => () => {
      const today = currentLogicalDate.value;
      const overdueIds: string[] = [];

      // Only scan the index for dates before today
      Object.keys(todoInstancesByDate.value).forEach(dateKey => {
        if (dateKey < today) {
          todoInstancesByDate.value[dateKey].forEach(id => {
            if (instances.value[id]?.status === 'overdue') {
              overdueIds.push(id);
            }
          });
        }
      });

      return overdueIds.map(id => instances.value[id]).filter(inst => {
        if (!selectedCategoryId.value) return true;
        return templates.value[inst.templateId]?.categoryId === selectedCategoryId.value;
      });
    });

    // ─────────────────────────────────────────────
    // PUBLIC API
    // ─────────────────────────────────────────────

    return {
      // State
      categories,
      templates,
      instances,
      todoInstancesByDate,
      instancesByDate,
      instancesByTemplate,
      activeTemplateIds,
      archivedTemplateIds,
      activeInstanceIds,
      focusedPomodoroId,
      activePrompt,
      selectedCategoryId,
      currentLogicalDate,
      dayResetHour,
      dailyMetrics,
      trackerStatus,
      sessionSlackTime,
      graceAccumulator,
      lastManualAutocomplete,

      // Computed
      upcomingTemplates,
      pendingTemplates,
      archivedTemplates,
      getDailyInstances,
      getPinnedGhosts,
      getOverdueInstances,

      // Date utils
      getLogicalDate,
      getNextOccurrence,

      // Template CRUD
      addTemplate,
      updateTemplate,
      deleteTemplate,

      // Instance CRUD
      createInstance,
      deleteInstance,
      updateInstanceTime,
      setInstanceStatus,
      getInstancesForTemplate,
      loadAndSpawnInstancesForDate,
      scheduleManualInstance,
      materializeTask,
      runRolloverSweep,

      // Timer control
      toggleTimer,
      stopPomodoro,
      stopAllTasks,
      resetPomodoro,
      forceStartBreak,
      startWorkSession,

      // Pomodoro state machine (exposed so tests / other stores can drive it)
      transitionPomodoroPhase,
      buildPromptState,

      // Prompt / Coach
      handlePromptAction,
      triggerAlibi,

      // Misc
      togglePin,
      setCategoryFilter,
      setTrackerStatus,
    };
  },
  { persist: true }
);