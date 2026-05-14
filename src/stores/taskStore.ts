import { defineStore } from "pinia";
import { ref, computed } from 'vue';
import { useNoticeStore } from "./noticeStore";
import { useCoachStore } from "./coachStore";
import { WebviewWindow } from '@tauri-apps/api/webviewWindow'; 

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
}


export interface TaskInstance {
  id: string; // "templateId_YYYY-MM-DD"
  templateId: string;
  date: string;
  status: TaskStatus;
  timeSpent: number;

  pomodoroPhase?: 'work' | 'prompt' | 'break';
  sessionRemaining?: number;
}


export const useTaskStore = defineStore('task', () => {

    const categories = ref<Record<string, Category>>({});
    const templates = ref<Record<string, TaskTemplate>>({});
    const instances = ref<Record<string, TaskInstance>>({});


    const activeInstanceIds = ref<string[]>([]);
    const focusedPomodoroId = ref<string | null>(null);

    const selectedCategoryId = ref<string | null>(null);

    const dayResetHour = ref(4);
    
    const coachStore = useCoachStore(); 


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
        return d.toISOString().split('T')[0];
    }

    // Calculates the NEXT upcoming date for a task (up to 365 days in the future)
    function getNextOccurrence(template: TaskTemplate): string | null {
        if (template.recurrenceType === 'ghost') return null; // Ghosts have no scheduled future

        const today = getLogicalDate();

        // If it's a one-time task, just check if the date hasn't passed
        if (template.recurrenceType === 'none') {
            return (template.scheduledDate && template.scheduledDate >= today) ? template.scheduledDate : null;
        }

        // For recurring tasks, we scan forward until we hit a match. 
        // Because the math is O(1), scanning a whole year takes less than a millisecond.
        let checkDate = new Date(today);
        for (let i = 0; i < 365; i++) {
            const dateStr = checkDate.toISOString().split('T')[0];
            if (shouldTemplateSpawnOnDate(template, dateStr)) {
                return dateStr;
            }
            checkDate.setDate(checkDate.getDate() + 1);
        }
        return null; // Won't happen in the next year
    }


    // The JIT Generator Math
    function shouldTemplateSpawnOnDate(template: TaskTemplate, targetDateStr: string): boolean {

        
        console.log("reccurence : ", template.recurrenceType);

        if (template.recurrenceType === 'ghost') return false; 
        if (template.scheduledDate === targetDateStr) return true;
        if (template.recurrenceType === 'none') return false;

        const targetDate = new Date(targetDateStr);
        const anchorDate = new Date(template.createdAt);
        
        // Normalize to noon to safely avoid Daylight Savings Time / Midnight offset bugs
        targetDate.setHours(12,0,0,0);
        anchorDate.setHours(12,0,0,0);

        const msPerDay = 1000 * 60 * 60 * 24;
        const diffTime = targetDate.getTime() - anchorDate.getTime();
        const diffDays = Math.round(diffTime / msPerDay);

        if (diffDays < 0) return false; // Target date is BEFORE the task was created

        if (template.recurrenceType === 'daily') return true;

        if (template.recurrenceType === 'every_x_days') {
            const interval = template.recurrenceInterval || 1;
            return diffDays % interval === 0;
        }

        if (template.recurrenceType === 'weekly') {
            // Step 1: Find the Sunday boundary of both the anchor week and target week
            const anchorSunday = new Date(anchorDate);
            anchorSunday.setDate(anchorDate.getDate() - anchorDate.getDay());
            
            const targetSunday = new Date(targetDate);
            targetSunday.setDate(targetDate.getDate() - targetDate.getDay());
            
            // Step 2: Calculate the difference in whole weeks
            const diffWeeks = Math.round((targetSunday.getTime() - anchorSunday.getTime()) / (msPerDay * 7));
            
            // Step 3: Check if this week is a valid interval (e.g., every 2 weeks)
            const interval = template.recurrenceInterval || 1;
            if (diffWeeks % interval !== 0) return false;
            
            // Step 4: Check if today's specific day-of-the-week is selected
            const targetDayOfWeek = targetDate.getDay();
            if (template.recurrenceDays && template.recurrenceDays.length > 0) {
                return template.recurrenceDays.includes(targetDayOfWeek);
            } else {
                // Fallback: If they didn't pick days, repeat on the same weekday it was created
                return targetDayOfWeek === anchorDate.getDay();
            }
        }

        return false;
    }


    // --- ACTIONS ---

    function addTemplate(title: string, options: Partial<TaskTemplate> = {}) {
        const id = crypto.randomUUID();
        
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
            recurrenceDays: options.recurrenceDays ||[],
            requireSurvey: options.requireSurvey ?? true,
            createdAt: Date.now(),
            workSessionDuration: options.workSessionDuration || 0,
            breakDuration: options.breakDuration || 0
        };

        // Add to the dictionary (O(1))
        templates.value[id] = newTemplate;

        // If it belongs on the calendar, check if it should spawn for today
        if (newTemplate.recurrenceType !== 'ghost') {
            const today = getLogicalDate();
            if (shouldTemplateSpawnOnDate(newTemplate, today)) {
                createInstance(id, today);
            }
        }
        
        return id;
    }

    function deleteTemplate(templateId: string) {
        // 1. Remove all instances associated with this template
        Object.keys(instances.value).forEach(instId => {
            if (instId.startsWith(templateId)) {
                delete instances.value[instId];
                // Also stop the timer if it was running
                const index = activeInstanceIds.value.indexOf(instId);
                if (index > -1) activeInstanceIds.value.splice(index, 1);

                if (instId === focusedPomodoroId.value) {
                focusedPomodoroId.value = null;
            }
            }
        });
        // 2. Remove the template itself
        delete templates.value[templateId];
    }

    /**
     * Updates a template and synchronizes today's instances (Spawn or Cleanup).
     */
    function updateTemplate(templateId: string, updates: Partial<TaskTemplate>) {
        console.log("Trying to update...");
        if (templates.value[templateId]) {
            // 1. Apply the updates
            templates.value[templateId] = { 
                ...templates.value[templateId], 
                ...updates 
            };

            const today = getLogicalDate();
            const instanceId = `${templateId}_${today}`;
            const inst = instances.value[instanceId];
            
            // Check if the NEW rules say this task belongs on today's list
            const shouldSpawnToday = shouldTemplateSpawnOnDate(templates.value[templateId], today);

            console.log("Is inst : ", !!inst);
            console.log(shouldSpawnToday);
            // A: The Cleanup Logic (If it shouldn't be there anymore)
            if (inst && inst.status === 'todo' && inst.timeSpent === 0 && !shouldSpawnToday) {
                delete instances.value[instanceId];
            } 
            
            // B: The Materialization Logic (The missing part you requested)
            // If it SHOULD be there today, but doesn't exist yet...
           

            else if (!inst && shouldSpawnToday) {
                createInstance(templateId, today);
            }
        }
    }

    function createInstance(templateId: string, date: string): TaskInstance | undefined {
        const instanceId = `${templateId}_${date}`;
        
        // O(1) Instant Lookup - No more .some() or .find()
        if (instances.value[instanceId]) {
            return instances.value[instanceId];
        }

        const newInstance: TaskInstance = {
        id: instanceId,
        templateId,
        date,
        status: 'todo',
        timeSpent: 0
        };
         instances.value[instanceId] = newInstance;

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

    //Perso : I feel like we could use dictionaries for a lot of those search operation 
    // and just hash match with instance complexity or are those find operation that cheap here?

    // Materialize: Turns a Ghost Task into a real Instance
    function materializeTask(templateId: string) {
        const today = getLogicalDate();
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

    

    function setInstanceStatus(instanceId: string, status: TaskStatus) {
        if (instances.value[instanceId]) {
            instances.value[instanceId].status = status;
        }
        if (status !== 'todo') {
            const index = activeInstanceIds.value.indexOf(instanceId);
            if (index > -1) activeInstanceIds.value.splice(index, 1);
            
            // CLEAR MEMORY
            if (focusedPomodoroId.value === instanceId) {
                focusedPomodoroId.value = null;
            }
        }
    }


    // The Sweep: Marks missed tasks as overdue
    function runRolloverSweep() {
        const today = getLogicalDate();
        Object.values(instances.value).forEach(inst => {
            if (inst.date < today && inst.status === 'todo') {
                inst.status = 'overdue';
            }
        });
    }

    // --- COMPUTED RETRIEVALS ---

    const getDailyInstances = computed(() => (date: string) => {
        return Object.values(instances.value).filter(inst => {
            const isMatch = inst.date === date;
            if (!selectedCategoryId.value) return isMatch;
            const template = templates.value[inst.templateId];
            return isMatch && template?.categoryId === selectedCategoryId.value;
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

    // Stops all running tasks
    function stopAllTasks() {
        activeInstanceIds.value =[];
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

    
    
     // --- THE TICKER ---
     setInterval(() => {
        // Removed async/await from inside this loop to prevent freezing!
        activeInstanceIds.value.forEach(id => {
            const active = instances.value[id];
            if (!active) return;
            const template = templates.value[active.templateId];

            if (template.timerType !== 'pomodoro') {
                active.timeSpent++;
                return;
            }

            if (active.pomodoroPhase === 'work') {
                active.timeSpent++;
                if (active.sessionRemaining !== undefined) {
                    active.sessionRemaining--;
                    
                    if (active.sessionRemaining <= 0) {
                        active.pomodoroPhase = 'prompt';
                        checkFocusAndSummonCoach(); // Fire and forget
                    }
                }
            } 
            else if (active.pomodoroPhase === 'break') {
                if (active.sessionRemaining !== undefined) {
                    active.sessionRemaining--;
                    
                    // Format time and send to Coach Window
                    const m = Math.floor(active.sessionRemaining / 60).toString().padStart(2, '0');
                    const s = (active.sessionRemaining % 60).toString().padStart(2, '0');
                    coachStore.updateTimer(`${m}:${s}`);

                    if (active.sessionRemaining <= 0) {
                        active.pomodoroPhase = 'work';
                        active.sessionRemaining = template.workSessionDuration;
                        coachStore.banish(); // Break is over, hide coach
                    }
                }
            }
        });
    }, 1000);
    

    return {
        categories,
        templates,
        instances,
        activeInstanceIds,
        focusedPomodoroId,
        selectedCategoryId,
        getLogicalDate,
        getNextOccurrence,
        addTemplate,
        deleteTemplate,
        updateTemplate,
        updateInstanceTime,
        loadAndSpawnInstancesForDate,
        materializeTask,
        togglePin,
        setCategoryFilter,
        toggleTimer,
        setInstanceStatus,
        runRolloverSweep,
        getDailyInstances,
        getPinnedGhosts,
        getOverdueInstances,
        forceStartBreak,
        startWorkSession,
        stopAllTasks,
        stopPomodoro,
    }
}, {
    persist: true,
})