import { defineStore } from "pinia";
import { ref, computed } from 'vue';
import { useNoticeStore } from "./noticeStore";
import { useCoachStore } from "./coachStore";
import { useSettingsStore } from "./settingsStore";
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { getLocalDateString, parseLocalDateAtNoon } from "../utils/timeUtils";

// --- TYPES & INTERFACES ---
export type TimerType = 'stopwatch' | 'pomodoro' | 'tabata';
export type TaskStatus = 'todo' | 'completed' | 'overdue' | 'failed';
export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'every_x_days' | 'ghost';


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
    estimatedTime: number; // in seconds

    //isUnscheduled: boolean; // TRUE = Ghost Task (Backlog)
    isPinned: boolean;  // TRUE = Appears on Day View

    scheduledDate: string | null; // "YYYY-MM-DD" for one-time future tasks
    recurrenceType: RecurrenceType;
    recurrenceInterval: number;
    recurrenceDays: number[];

    requireSurvey: boolean;
    createdAt: number;

    // Basic Pomodoro / Break Logic (in seconds)
    workSessionDuration: number; // e.g., 25 mins = 1500 (0 means disabled)
    breakDuration: number;       // e.g., 5 mins = 300

    isArchived?: boolean;    // Hides completed ghosts from Planner
    lenientMode?: boolean;   // If true, task ignores overdue logic
    keepInstances?: boolean; // If lenient is true: keep past tasks as 'todo', else delete them
}


export interface TaskInstance {
    id: string; // "templateId_YYYY-MM-DD"
    templateId: string;
    date: string;
    status: TaskStatus;
    timeSpent: number;

    pomodoroPhase?: 'work' | 'prompt' | 'break';
    sessionRemaining?: number;
    wasSurveyed?: boolean;
}


export const useTaskStore = defineStore('task', () => {

    const categories = ref<Record<string, Category>>({});
    const templates = ref<Record<string, TaskTemplate>>({});
    const instances = ref<Record<string, TaskInstance>>({});

    const todoInstancesByDate = ref<Record<string, string[]>>({});
    const instancesByDate = ref<Record<string, string[]>>({});
    const instancesByTemplate = ref<Record<string, string[]>>({});


    const activeInstanceIds = ref<string[]>([]);
    const focusedPomodoroId = ref<string | null>(null);

    const selectedCategoryId = ref<string | null>(null);

    const dayResetHour = ref(4);
    const currentLogicalDate = ref(getLogicalDate());

    const coachStore = useCoachStore();
    const settingsStore = useSettingsStore();

    const lastManualAutocomplete = ref(false);

    const activeTemplates = computed(() => {
        return Object.values(templates.value).filter(t => !t.isArchived);
    });

    const archivedTemplates = computed(() => {
        return Object.values(templates.value).filter(t => t.isArchived);
    });



    // --- UTILITIES & MATH ---

    /**

    * Calculates the "Logical Workday" string (YYYY-MM-DD).
    * If it's 2 AM and reset is 4 AM, this returns YESTERDAY'S date.
    */
    function getLogicalDate(targetDate: Date = new Date()): string {
        const d = new Date(targetDate);
        if (d.getHours() < dayResetHour.value) {
            d.setDate(d.getDate() - 1);
        }
        return getLocalDateString(d);
    }

    // Calculates the NEXT upcoming date for a task (up to 365 days in the future)
    
    function getNextOccurrence(template: TaskTemplate): string | null {
        if (template.recurrenceType === 'ghost' || template.isArchived) return null; 

        const today = currentLogicalDate.value;
        
        // --- WHAT CHANGED: Define "Tomorrow" as the start of our search ---
        const tomorrowObj = parseLocalDateAtNoon(today);
        tomorrowObj.setDate(tomorrowObj.getDate() + 1);
        const tomorrow = getLocalDateString(tomorrowObj);

        // 1. Check for manual instances planned for TOMORROW or later
        const manualIds = instancesByTemplate.value[template.id] || [];
        const manualDates = manualIds
            .map(id => instances.value[id])
            // --- WHAT CHANGED: Only look at future dates (date >= tomorrow) ---
            .filter(inst => inst && inst.date >= tomorrow && inst.status === 'todo')
            .map(inst => inst.date)
            .sort();
        const earliestManual = manualDates[0] || null;

        // 2. Check for mathematical recurrence starting from TOMORROW
        let earliestMath: string | null = null;
        if (template.recurrenceType === 'none') {
            // One-time task: Only return it if its single date is in the future
            earliestMath = (template.scheduledDate && template.scheduledDate >= tomorrow) ? template.scheduledDate : null;
        } else {
            // Search loop starting from tomorrow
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

        if (earliestManual && earliestMath) return earliestManual < earliestMath ? earliestManual : earliestMath;
        return earliestManual || earliestMath;
    }


    // The JIT Generator Math
    function shouldTemplateSpawnOnDate(template: TaskTemplate, targetDateStr: string): boolean {
        if (template.recurrenceType === 'ghost' || template.isArchived) return false;

        if (template.recurrenceType === 'none') {
            return template.scheduledDate === targetDateStr;
        }

        const anchorDateStr = template.scheduledDate || getLocalDateString(new Date(template.createdAt));
        
        // --- WHAT CHANGED: No need for manual normalization ---
        // These dates are already created at 12:00 PM noon by the helper function.
        const anchorDate = parseLocalDateAtNoon(anchorDateStr);
        const targetDate = parseLocalDateAtNoon(targetDateStr);

        // --- DELETED: The following two lines were redundant ---
        // targetDate.setHours(12, 0, 0, 0);
        // anchorDate.setHours(12, 0, 0, 0);

        const msPerDay = 1000 * 60 * 60 * 24;
        const diffDays = Math.round((targetDate.getTime() - anchorDate.getTime()) / msPerDay);

        if (diffDays < 0) return false;

        if (template.recurrenceType === 'daily') return true;

        if (template.recurrenceType === 'every_x_days') {
            const interval = template.recurrenceInterval || 1;
            return diffDays % interval === 0;
        }

        if (template.recurrenceType === 'weekly') {
            const anchorSunday = new Date(anchorDate);
            anchorSunday.setDate(anchorDate.getDate() - anchorDate.getDay());

            const targetSunday = new Date(targetDate);
            targetSunday.setDate(targetDate.getDate() - targetDate.getDay());

            const diffWeeks = Math.round((targetSunday.getTime() - anchorSunday.getTime()) / (msPerDay * 7));
            const interval = template.recurrenceInterval || 1;
            if (diffWeeks % interval !== 0) return false;

            const targetDayOfWeek = targetDate.getDay();
            if (template.recurrenceDays && template.recurrenceDays.length > 0) {
                return template.recurrenceDays.includes(targetDayOfWeek);
            } else {
                return targetDayOfWeek === anchorDate.getDay();
            }
        }

        return false;
    }


    // --- ACTIONS ---

    function addTemplate(title: string, options: Partial<TaskTemplate> = {}) {
        const id = crypto.randomUUID();
        const isPom = options.timerType === 'pomodoro';

        const newTemplate: TaskTemplate = {
            id,
            title,
            timerType: options.timerType || 'stopwatch',
            categoryId: options.categoryId || null,
            estimatedTime: options.estimatedTime || 0,
            isPinned: options.isPinned ?? false,
            scheduledDate: options.scheduledDate || null,
            recurrenceType: options.recurrenceType || 'none',
            recurrenceInterval: options.recurrenceInterval || 1,
            recurrenceDays: options.recurrenceDays || [],
            requireSurvey: options.requireSurvey ?? true,
            createdAt: Date.now(),
            breakDuration: isPom ? options.breakDuration || settingsStore.getDefaultBreakSeconds() : 0,
            workSessionDuration: isPom ? options.workSessionDuration || settingsStore.getDefaultWorkSeconds() : 0,
            isArchived: false,
            lenientMode: options.lenientMode ?? false,
            keepInstances: options.keepInstances ?? false,
        };

        // Add to the dictionary (O(1))
        templates.value[id] = newTemplate;

        // 2. REVISED SPAWNING LOGIC:
        const today = currentLogicalDate.value;
        const scheduled = newTemplate.scheduledDate;

        if (newTemplate.recurrenceType !== 'ghost') {
            // A: If it's a one-time task for a specific date (past, present, or future)
            if (scheduled) {
                if (shouldTemplateSpawnOnDate(newTemplate, scheduled)) {
                    createInstance(id, scheduled);
                }
            }
            // B: If it's a recurring task, ensure it spawns for Today
            else if (shouldTemplateSpawnOnDate(newTemplate, today)) {
                createInstance(id, today);
            }
        }

        return id;
    }

    function deleteTemplate(templateId: string) {
        // Use our new index to find only the relevant instances
        const ids = [...(instancesByTemplate.value[templateId] || [])];

        // Wipe all instances associated with this template
        ids.forEach(id => deleteInstance(id));

        // Clean up the template itself
        delete instancesByTemplate.value[templateId];
        delete templates.value[templateId];
    }

    function deleteInstance(instanceId: string) {
        const inst = instances.value[instanceId];
        if (!inst) return;

        // 1. Clean Indices
        if (instancesByDate.value[inst.date]) {
            instancesByDate.value[inst.date] = instancesByDate.value[inst.date].filter(id => id !== instanceId);
        }
        if (instancesByTemplate.value[inst.templateId]) {
            instancesByTemplate.value[inst.templateId] = instancesByTemplate.value[inst.templateId].filter(id => id !== instanceId);
        }

        // 2. Stop Active Timers (PRESERVING YOUR LOGIC)
        const activeIdx = activeInstanceIds.value.indexOf(instanceId);
        if (activeIdx > -1) activeInstanceIds.value.splice(activeIdx, 1);

        if (instanceId === focusedPomodoroId.value) {
            focusedPomodoroId.value = null;
        }


        if (todoInstancesByDate.value[inst.date]) {
            todoInstancesByDate.value[inst.date] = todoInstancesByDate.value[inst.date].filter(id => id !== instanceId);
            if (todoInstancesByDate.value[inst.date].length === 0) delete todoInstancesByDate.value[inst.date];
        }

        // 3. Remove Data
        delete instances.value[instanceId];
    }


    // 1. ADD this helper to find past records
    function getInstancesForTemplate(templateId: string) {
        const ids = instancesByTemplate.value[templateId] || [];
        // We only map and sort the small subset of IDs belonging to this task
        return ids.map(id => instances.value[id])
            .filter(Boolean) // Safety check
            .sort((a, b) => a.date.localeCompare(b.date));
    }
    /**
     * Updates a template and synchronizes today's instances (Spawn or Cleanup).
     */
    function updateTemplate(templateId: string, updates: Partial<TaskTemplate>, mode: 'merge' | 'overwrite-last' | 'overwrite-all' = 'merge') {
        console.log("Trying to update...");
        if (templates.value[templateId]) {
            // 1. APPLY UPDATES (Your existing Merged logic)
            const merged = { ...templates.value[templateId], ...updates };
            const isPom = templates.value[templateId].timerType === 'pomodoro';

            if (isPom) {
                merged.breakDuration = merged.breakDuration || settingsStore.getDefaultBreakSeconds();
                merged.workSessionDuration = merged.workSessionDuration || settingsStore.getDefaultWorkSeconds();
            }

            templates.value[templateId] = merged;

            // 2. HISTORICAL RECONCILIATION (New Logic)
            if (mode === 'overwrite-all') {
                const all = getInstancesForTemplate(templateId);
                all.forEach(inst => deleteInstance(inst.id));
            }
            else if (mode === 'overwrite-last') {
                const all = getInstancesForTemplate(templateId);
                if (all.length > 0) deleteInstance(all[all.length - 1].id);
            }

            // 3. TODAY SYNC (Your existing logic)
            const today = currentLogicalDate.value;
            const instanceId = `${templateId}_${today}`;
            const inst = instances.value[instanceId];
            const shouldSpawnToday = shouldTemplateSpawnOnDate(templates.value[templateId], today);

            if (inst && inst.status === 'todo' && inst.timeSpent === 0 && !shouldSpawnToday) {
                deleteInstance(instanceId);
            }
            else if (!inst && shouldSpawnToday) {
                createInstance(templateId, today);
            }

            // 4. NEW DATE SYNC (Ensures the specific chosen date gets an instance if it's not today)
            const scheduled = merged.scheduledDate;
            if (scheduled && scheduled !== today && !instances.value[`${templateId}_${scheduled}`]) {
                if (shouldTemplateSpawnOnDate(merged, scheduled)) {
                    createInstance(templateId, scheduled);
                }
            }
        }
    }

    function createInstance(templateId: string, date: string): TaskInstance | undefined {
        const instanceId = `${templateId}_${date}`;


        if (instances.value[instanceId]) {
            return instances.value[instanceId];
        }

          const template = templates.value[templateId];
        if (!template) return;

         const initialStatus = calculateStatusForDate(template, date);

        // O(1) Instant Lookup - No more .some() or .find()

        const newInstance: TaskInstance = {
            id: instanceId,
            templateId,
            date,
            status: initialStatus,
            timeSpent: 0,
            wasSurveyed: false,
        };
        instances.value[instanceId] = newInstance;



        if (!instancesByDate.value[date]) instancesByDate.value[date] = [];


        if (!instancesByDate.value[date].includes(instanceId)) {
            instancesByDate.value[date].push(instanceId);
        }


        // INDEX: Incomplete/Todo (Restored includes check)
        if (initialStatus === 'todo' || initialStatus === 'overdue') {
            if (!todoInstancesByDate.value[date]) todoInstancesByDate.value[date] = [];
            if (!todoInstancesByDate.value[date].includes(instanceId)) {
                todoInstancesByDate.value[date].push(instanceId);
            }
        }


        /*
        if (newInstance.status === 'todo' || newInstance.status === 'overdue') {
            if (!todoInstancesByDate.value[date]) todoInstancesByDate.value[date] = [];
            todoInstancesByDate.value[date].push(instanceId);
        }
            */

        // INDEX 2: By Template (NEW)
        if (!instancesByTemplate.value[templateId]) instancesByTemplate.value[templateId] = [];
        if (!instancesByTemplate.value[templateId].includes(instanceId)) {
            instancesByTemplate.value[templateId].push(instanceId);
        }


        return newInstance;
    }

    function updateInstanceTime(instanceId: string, newTimeInSeconds: number) {
        if (instances.value[instanceId]) {
            instances.value[instanceId].timeSpent = Math.max(0, newTimeInSeconds);
        }
    }

    // Called when changing the Day View to dynamically spawn tasks

    function loadAndSpawnInstancesForDate(dateStr: string) {
        // Object.values() converts the dictionary back to an array so we can loop over it
        Object.values(templates.value).forEach(template => {
            if (shouldTemplateSpawnOnDate(template, dateStr)) {
                createInstance(template.id, dateStr);
            }
        });
    }



    // Materialize: Turns a Ghost Task into a real Instance
    function materializeTask(templateId: string) {
        const today = currentLogicalDate.value;
        const instance = createInstance(templateId, today);

        const template = templates.value[templateId];
        // O(1) Lookup
        if (template) {
            template.isPinned = false;
        }
        return instance;
    }

    function togglePin(templateId: string) {
        if (templates.value[templateId]) {
            templates.value[templateId].isPinned = !templates.value[templateId].isPinned;
        }
    }

    function setCategoryFilter(categoryId: string | null) {
        selectedCategoryId.value = categoryId;
    }

    //Here the logic is removing and adding so I imagine it must automatically pause instances not in this 
    function toggleTimer(instanceId: string) {
        const index = activeInstanceIds.value.indexOf(instanceId);
        if (index > -1) {
            activeInstanceIds.value.splice(index, 1);
            return;
        }

        const instToPlay = instances.value[instanceId];
        const templateToPlay = templates.value[instToPlay.templateId];

        // Much cleaner check!
        const isNewTaskPomodoro = templateToPlay.timerType === 'pomodoro';

        if (isNewTaskPomodoro && !instToPlay.pomodoroPhase) {
            instToPlay.pomodoroPhase = 'work';
            instToPlay.sessionRemaining = templateToPlay.workSessionDuration;
        }

        if (isNewTaskPomodoro) {
            // Find running pomodoro
            const runningPomodoroId = activeInstanceIds.value.find(id => {
                const t = templates.value[instances.value[id].templateId];
                return t.timerType === 'pomodoro';
            });

            if (runningPomodoroId) {
                // AUTO-SWITCH: Just pause the old one silently
                const oldIdx = activeInstanceIds.value.indexOf(runningPomodoroId);
                activeInstanceIds.value.splice(oldIdx, 1);
            }
            // Set focus memory
            focusedPomodoroId.value = instanceId;
        }

        activeInstanceIds.value.push(instanceId);
    }


     function calculateStatusForDate(template: TaskTemplate, date: string): TaskStatus {
        const today = currentLogicalDate.value;
        
        // 1. Future or Today tasks are always 'todo'
        if (date >= today) return 'todo';
        
        // 2. Lenient tasks stay as 'todo' even in the past
        if (template.lenientMode) return 'todo';

        // 3. Strict tasks calculate if they have crossed the failure threshold
        const todayMs = parseLocalDateAtNoon(today).getTime();
        const instDateMs = parseLocalDateAtNoon(date).getTime();
        const daysPast = Math.floor((todayMs - instDateMs) / (1000 * 3600 * 24));

        return (daysPast > settingsStore.config.overdueThresholdDays) ? 'failed' : 'overdue';
    }

    function setInstanceStatus(instanceId: string, status: TaskStatus) {
        // --- WHAT CHANGED: Get instance and old status upfront for comparison ---
        const inst = instances.value[instanceId];
        if (!inst) return;
        const oldStatus = inst.status;

        // This is your original primary action
        inst.status = status;

        // --- WHAT CHANGED: New block to maintain the 'todoInstancesByDate' index ---
        // These booleans check if the task is moving into or out of a 'finished' state.
        const isNowFinished = (status === 'completed' || status === 'failed');
        const wasFinished = (oldStatus === 'completed' || oldStatus === 'failed');

        if (isNowFinished && !wasFinished) {
            // A task was just completed/failed, so REMOVE it from the 'todo' index.
            if (todoInstancesByDate.value[inst.date]) {
                todoInstancesByDate.value[inst.date] = todoInstancesByDate.value[inst.date].filter(id => id !== instanceId);
                if (todoInstancesByDate.value[inst.date].length === 0) {
                    delete todoInstancesByDate.value[inst.date];
                }
            }
        } else if (!isNowFinished && wasFinished) {
            // A task was un-completed, so ADD it back to the 'todo' index.
            if (!todoInstancesByDate.value[inst.date]) todoInstancesByDate.value[inst.date] = [];
            if (!todoInstancesByDate.value[inst.date].includes(instanceId)) {
                todoInstancesByDate.value[inst.date].push(instanceId);
            }
        }

        // --- NO CHANGE: Your original Ghost archiving logic is preserved exactly. ---
        if (status === 'completed') {
            const temp = templates.value[inst.templateId];
            if (temp && temp.recurrenceType === 'ghost') {
                temp.isArchived = true;
                temp.isPinned = false;
            }
        }

        // --- NO CHANGE: Your original timer cleanup logic is preserved exactly. ---
        if (status !== 'todo') {
            const index = activeInstanceIds.value.indexOf(instanceId);
            if (index > -1) activeInstanceIds.value.splice(index, 1);

            if (focusedPomodoroId.value === instanceId) {
                focusedPomodoroId.value = null;
            }
        }
    }


    // The Sweep: Marks missed tasks as overdue
    // IN: src/stores/taskStore.ts -> runRolloverSweep()

    // IN: src/stores/taskStore.ts
    // Replace your existing runRolloverSweep function with this commented version.

    /**
     * Efficiently sweeps for past, unfinished tasks and updates their status.
     * This function is designed to run once when the app starts or when the day rolls over.
     * It uses the `todoInstancesByDate` index for performance, ensuring it only checks
     * dates that actually have unfinished work, rather than scanning the entire history.
     */
    function runRolloverSweep() {
        // Get the current date from our reactive state, which is the single source of truth.
        const today = currentLogicalDate.value;
        const todayMs = parseLocalDateAtNoon(today).getTime(); // Convert to milliseconds for date math.

        // Get an array of all date strings that we know have unfinished ('todo' or 'overdue') tasks.
        // This is the core performance optimization. Instead of thousands of instances, we might
        // only have a handful of dates to check.
        const datesWithUnfinishedTasks = Object.keys(todoInstancesByDate.value);

        // Loop through each specific date that has leftovers.
        datesWithUnfinishedTasks.forEach(unfinishedDateString => {

            // The core filter: We only process dates that are strictly in the past.
            if (unfinishedDateString < today) {

                // Get the list of specific task IDs for this past date.
                // Create a copy `[...]` so we can safely modify the original index inside the loop.
                const instanceIds = [...todoInstancesByDate.value[unfinishedDateString]];

                instanceIds.forEach(id => {
                    const inst = instances.value[id];
                    const template = templates.value[inst?.templateId];

                    // Safety check in case a template was deleted but an instance remained.
                    if (!inst || !template) return;

                    if (template.lenientMode && !template.keepInstances) {
                        // Special case: Delete if lenient and user doesn't want history clutter
                        deleteInstance(id);
                    } else {
                        // Calculate status and apply it
                        const newStatus = calculateStatusForDate(template, inst.date);
                        
                        // Use setInstanceStatus so indices stay in sync if it becomes 'failed'
                        if (newStatus !== inst.status) {
                            setInstanceStatus(id, newStatus);
                        }
                    }
                });
            }
        });
    }

    // --- COMPUTED RETRIEVALS ---

    const getDailyInstances = computed(() => (date: string) => {
        // O(1) Dictionary Lookup instead of looping over thousands of tasks

        const idsForDate = instancesByDate.value[date] || [];
        return idsForDate.map(id => instances.value[id]).filter(inst => {
            if (!inst) return false;
            if (!selectedCategoryId.value) return true;
            const template = templates.value[inst.templateId];
            return template?.categoryId === selectedCategoryId.value;
        });
    });


    const getPinnedGhosts = computed(() => () => {
        return Object.values(templates.value).filter(t => {
            const isMatch = t.recurrenceType == 'ghost' && t.isPinned;
            if (!selectedCategoryId.value) return isMatch;
            return isMatch && t.categoryId === selectedCategoryId.value;
        });
    });

    const getOverdueInstances = computed(() => () => {
        return Object.values(instances.value).filter(inst => {
            const isMatch = inst.status === 'overdue';
            if (!selectedCategoryId.value) return isMatch;
            const template = templates.value[inst.templateId];
            return isMatch && template?.categoryId === selectedCategoryId.value;
        });
    });

    // --- BREAK LOGIC ---

    // Starts a break immediately (skipping the prompt)
    function forceStartBreak(instanceId: string) {
        const inst = instances.value[instanceId];
        const template = templates.value[inst?.templateId];
        if (inst && template) {
            inst.pomodoroPhase = 'break';
            inst.sessionRemaining = template.breakDuration;
        }
    }

    // Skips the break/prompt and starts a new work session
    function startWorkSession(instanceId: string) {
        const inst = instances.value[instanceId];
        const template = templates.value[inst?.templateId];
        if (inst && template) {
            inst.pomodoroPhase = 'work';
            inst.sessionRemaining = template.workSessionDuration;
        }
    }

    function scheduleManualInstance(templateId: string, date: string, autocomplete: boolean) {
        const inst = createInstance(templateId, date);
        if (inst && autocomplete) {
            setInstanceStatus(inst.id, 'completed');
        }
    }

    // Stops all running tasks
    function stopAllTasks() {
        activeInstanceIds.value = [];
        if (focusedPomodoroId.value) stopPomodoro(focusedPomodoroId.value);
        coachStore.banish();
    }

    // Completely stops the task and resets it to a fresh Work session
    function stopPomodoro(instanceId: string) {
        const inst = instances.value[instanceId];
        const template = templates.value[inst?.templateId];

        // Remove from running array
        const index = activeInstanceIds.value.indexOf(instanceId);
        if (index > -1) activeInstanceIds.value.splice(index, 1);

        // Reset state
        if (inst && template) {
            inst.pomodoroPhase = 'work';
            inst.sessionRemaining = template.workSessionDuration;
        }
    }

    function resetPomodoro() {
        if (focusedPomodoroId.value) {
            const pomodoroInstance = instances.value[focusedPomodoroId.value];
            const pomodoroTemplate = templates.value[pomodoroInstance.templateId];
            pomodoroInstance.pomodoroPhase = 'work';
            pomodoroInstance.sessionRemaining = pomodoroTemplate.workSessionDuration;
        }
    }

    async function checkFocusAndSummonCoach() {
        //const windows = await getAllWindows();
        const mainWin = await WebviewWindow.getByLabel('main');
        const isAppFocused = mainWin ? await mainWin.isFocused() : true;

        if (!isAppFocused) {
            coachStore.summon(
                "It is time to take a break!",
                [
                    { label: "Yes", action: "start-break", color: "#b5d8b6" },
                    { label: "Skip", action: "skip-break", color: "#f2cb6c" },
                    { label: "Stop", action: "stop-task", color: "#f26c6c" }
                ],
                'jekky-coach',
            );
        }
    }




    // --- THE TICKER (Delta-Time Accuracy + HMR Safe) ---
    const fractionalSeconds = ref<Record<string, number>>({});
    let lastTick = Date.now();
    //const lastTick = ref(Date.now()); //Work even if app closed : Don't forget .value and return if you decise to implement that again

    // HMR memory leak protection during development
    const win = window as any;
    if (win.__TOLOVITY_TICKER) clearInterval(win.__TOLOVITY_TICKER);

    // IN: src/stores/taskStore.ts (Bottom of file)

    win.__TOLOVITY_TICKER = setInterval(() => {
        // 1. Handle Day Rollover (Calculated every 100ms, but only updates state if changed)
        const newLogicalDate = getLogicalDate();
        if (newLogicalDate !== currentLogicalDate.value) {
            console.log("NEW DAY!");
            currentLogicalDate.value = newLogicalDate;
            runRolloverSweep();
        }

        const now = Date.now();
        const deltaSecs = (now - lastTick) / 1000;
        lastTick = now;

        if (activeInstanceIds.value.length === 0) return;

        activeInstanceIds.value.forEach(id => {
            const active = instances.value[id];
            if (!active) return;
            const template = templates.value[active.templateId];

            if (fractionalSeconds.value[id] === undefined) fractionalSeconds.value[id] = 0;

            // Accumulate the precise delta
            fractionalSeconds.value[id] += deltaSecs;

            // 2. THE GUARD: Only apply whole seconds to the reactive state
            const secsToApply = Math.floor(fractionalSeconds.value[id]);

            if (secsToApply >= 1) {
                // Subtract the whole seconds we are about to apply
                fractionalSeconds.value[id] -= secsToApply;

                // UPDATE UI STATE (Only happens once per second)
                if (template.timerType !== 'pomodoro') {
                    active.timeSpent += secsToApply;
                } else {
                    if (active.pomodoroPhase === 'work') {
                        active.timeSpent += secsToApply;
                        if (active.sessionRemaining !== undefined) {
                            active.sessionRemaining = Math.max(0, active.sessionRemaining - secsToApply);
                            if (active.sessionRemaining <= 0) {
                                active.sessionRemaining = 0;
                                active.pomodoroPhase = 'prompt';
                                checkFocusAndSummonCoach();
                            }
                        }
                    }
                    else if (active.pomodoroPhase === 'break') {
                        if (active.sessionRemaining !== undefined) {
                            active.sessionRemaining = Math.max(0, active.sessionRemaining - secsToApply);

                            if (active.sessionRemaining <= 0) {
                                active.sessionRemaining = template.workSessionDuration;
                                active.pomodoroPhase = 'work';
                                coachStore.banish();
                            } else {
                                // IPC SYNC: Only sends data once per second
                                coachStore.syncTimer(active.sessionRemaining);
                            }
                        }
                    }
                }
            }
        });
    }, 100); // 100ms = 10Hz sampling. Accurate enough to be humanly perfect.



    return {
        categories,
        templates,
        instances,
        todoInstancesByDate,
        activeInstanceIds,
        activeTemplates,
        archivedTemplates,
        focusedPomodoroId,
        selectedCategoryId,
        currentLogicalDate,
        //lastTick,
        getLogicalDate,
        getNextOccurrence,
        addTemplate,
        deleteTemplate,
        deleteInstance,
        updateTemplate,
        updateInstanceTime,
        loadAndSpawnInstancesForDate,
        materializeTask,
        togglePin,
        setCategoryFilter,
        toggleTimer,
        setInstanceStatus,
        runRolloverSweep,
        instancesByTemplate,
        instancesByDate,
        dayResetHour,
        getDailyInstances,
        getPinnedGhosts,
        getOverdueInstances,
        forceStartBreak,
        startWorkSession,
        scheduleManualInstance,
        stopAllTasks,
        stopPomodoro,
        resetPomodoro,
        lastManualAutocomplete,
    }
}, {
    persist: true,
})