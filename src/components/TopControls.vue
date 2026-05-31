<script setup lang="ts">
import { computed } from 'vue';
import { useTaskStore } from '../stores/taskStore';
import { useSettingsStore } from '../stores/settingsStore';
import { formatMMSS,  formatSlackTime} from '../utils/timeUtils';
import { useCoachStore } from '../stores/coachStore';

const taskStore = useTaskStore();
const settingsStore = useSettingsStore();




// --- TEST FUNCTION ---





const coach = useCoachStore();


// Find the single active Pomodoro task (if any)
const activePomodoroInfo = computed(() => {
    const id = taskStore.focusedPomodoroId;
   
    if (!id) return null;

    const inst = taskStore.instances[id];
    const temp = taskStore.templates[inst?.templateId];
   
    if (inst && temp) return { instance: inst, template: temp };

    return null;
});



// Locked formatting logic
function formatSessionTime(remaining: number, initialTotal: number): string {
    const s = Math.max(0, remaining);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');

    // If the template was originally >= 1 hour, ALWAYS show the hour digit
    if (initialTotal >= 3600) return `${h}:${m}:${sec}`;
    // Otherwise, just MM:SS
    return `${m}:${sec}`;
}

const isRunningPomodoro = computed(() => {
    const id = taskStore.focusedPomodoroId;
    return id ? taskStore.activeInstanceIds.includes(id) : false;
});

function handleStartBreak() {
    const info = activePomodoroInfo.value;
    if (info) taskStore.forceStartBreak(info.instance.id);
}


const todayMetrics = computed(() => {
    return taskStore.dailyMetrics[taskStore.currentLogicalDate] || { slack: 0, longBreak: 0 };
});

const graceTimeRemaining = computed(() => {
    const limit = settingsStore.config.gracePeriodMinutes * 60;
    return Math.max(0, limit - taskStore.graceAccumulator);
});

</script>




<template>
    <div class="top-controls-bar">
        
        <div class="pomodoro-controls">
            <!-- 1. TASK AREA (Always visible if a task is focused) -->
            <template v-if="activePomodoroInfo">
                
                <!-- PLAY/PAUSE -->
                <button class="ctrl-btn round" @click="taskStore.toggleTimer(activePomodoroInfo.instance.id)"
                    :title="isRunningPomodoro ? 'Pause Task' : 'Resume Task'">
                    <span class="material-icons" :style="{ color: isRunningPomodoro ? 'var(--accent-primary)' : '' }">
                        {{ isRunningPomodoro ? 'pause' : 'play_arrow' }}
                    </span>
                </button>

                <!-- TASK TITLE -->
                <div class="focused-task-title" :title="activePomodoroInfo.template.title">
                    {{ activePomodoroInfo.template.title }}
                </div>

                <!-- COUNTDOWN (Visible only when running) -->
                <div v-if="isRunningPomodoro" class="countdown-display" :class="activePomodoroInfo.instance.pomodoroPhase">
                    <span class="phase-label">{{ activePomodoroInfo.instance.pomodoroPhase?.charAt(0).toUpperCase() }}</span>
                    <span class="time" v-if="activePomodoroInfo.instance.pomodoroPhase === 'work'">
                        {{ formatSessionTime(activePomodoroInfo.instance.sessionRemaining || 0, activePomodoroInfo.template.workSessionDuration) }}
                    </span>
                    <span class="time" v-else-if="activePomodoroInfo.instance.pomodoroPhase?.startsWith('prompt')">WAITING</span>
                    <span class="time" v-else>ON BREAK</span>
                </div>

                <!-- REPLAY / RESET (RESTORED) -->
                <button class="ctrl-btn round" @click="taskStore.resetPomodoro()" title="Reset Session">
                    <span class="material-icons">replay</span> 
                </button>

                <!-- FORCE BREAK (RESTORED) -->
                <button class="ctrl-btn round" :disabled="!isRunningPomodoro" @click="handleStartBreak"
                    title="Force Start Break Now">
                    <span class="material-icons">coffee</span>
                </button>
            </template>


        </div>

        <!-- 3. GLOBAL ACTIONS (Right Side) -->
        <div class="global-actions">
                        <!-- 2. GLOBAL TRACKER AREA (Visible BESIDE the task when it is paused) -->
            <template v-if="!isRunningPomodoro">
                <div v-if="taskStore.trackerStatus === 'grace'" class="global-status grace">
                    <span class="material-icons icon">hourglass_empty</span>
                    <span class="text">Slack in {{ formatMMSS(graceTimeRemaining) }}</span>
                </div>

                <div v-else-if="taskStore.trackerStatus === 'slack'" class="global-status slack">
                    <span class="material-icons icon">warning</span>
                    <span class="text">Slacking:  <br> {{ formatSlackTime(taskStore.sessionSlackTime) }}</span>
                    <span class="sub-text">Total: <br> {{ formatSlackTime(todayMetrics.slack) }}</span>
                </div>

                <div v-else-if="taskStore.trackerStatus === 'long_break'" class="global-status break">
                    <span class="material-icons icon">coffee</span>
                    <span class="text">Long Break: {{ formatSlackTime(todayMetrics.longBreak) }}</span>
                </div>
            </template>
             
            <button class="ctrl-btn round danger" @click="taskStore.stopAllTasks()"
                :disabled="taskStore.activeInstanceIds.length === 0" title="Stop All Running Tasks">
                <span class="material-icons">stop</span>
            </button>

            <button class="ctrl-btn round slack-toggle" :class="{ active: settingsStore.isSlackMonitorActive }"
                @click="settingsStore.toggleSlackMonitor()"
                :title="settingsStore.isSlackMonitorActive ? 'Disable Slack Monitor' : 'Enable Slack Monitor'">
                <span class="material-icons">
                    {{ settingsStore.isSlackMonitorActive ? 'visibility' : 'visibility_off' }}
                </span>
            </button>

             <button 
                class="ctrl-btn round" 
                :class="{ active: taskStore.trackerStatus === 'long_break' }"
                @click="taskStore.setTrackerStatus('long_break')" 
                title="Manual Long Break"
            >
                <span class="material-icons">coffee</span>
            </button>

            <button 
                class="ctrl-btn round danger" 
                :class="{ active: taskStore.trackerStatus === 'slack' }"
                @click="taskStore.setTrackerStatus('slack')" 
                title="Manual Slack"
            >
                <span class="material-icons">warning</span>
            </button>
        </div>
    </div>
</template>

<style scoped>
.top-controls-bar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: var(--bg-secondary);
    padding: 0 20px;
    border-radius: 12px;
    border: 1px solid var(--border-color);
    margin-bottom: 10px;

    /* FIXED HEIGHT: Prevents layout jumping */
    height: 70px;
    box-sizing: border-box;
    position : sticky;
    top : 0;
    width: 100%;
}


.global-actions {
    display: flex;
    align-items: center;
    gap: 12px;
}


.pomodoro-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 60%; /* Prevents long titles from pushing the right-side buttons off screen */
}

.focused-task-title {
  font-weight: 600;
  font-size: 0.95rem;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 150px; /* Truncates long names like "Design Dashboard..." */
  border-right: 1px solid var(--border-color);
  padding-right: 12px;
}

.countdown-display {
    display: flex;
    align-items: center;
    gap: 8px;
    background: var(--bg-primary);
    padding: 8px 14px;
    border-radius: 10px;
    font-family: monospace;
    font-size: 1.1rem;
    font-weight: bold;
    min-width: 100px;
    justify-content: center;
}

.phase-label {
    font-size: 0.8rem;
    color: var(--text-secondary);
    background: rgba(255, 255, 255, 0.05);
    padding: 2px 6px;
    border-radius: 4px;
}

/* CIRCULAR BUTTONS */
.ctrl-btn.round {
    width: 44px;
    height: 44px;
    border-radius: 50%;
    /* Perfect Circle */
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    cursor: pointer;
    transition: all 0.2s ease;
}

.ctrl-btn.round:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.1);
    border-color: var(--accent-primary);
}

.ctrl-btn.round:disabled {
    opacity: 0.2;
    cursor: not-allowed;
}

.ctrl-btn.danger:hover:not(:disabled) {
    color: #f7768e;
    border-color: #f7768e;
    background: rgba(247, 118, 142, 0.1);
}

.slack-toggle.active {
    background: var(--accent-primary) !important;
    color: #000 !important;
    border-color: var(--accent-primary);
}

.no-pomodoro-placeholder {
    display: flex;
    align-items: center;
    height: 44px;
}

/* Colors for phases */
.countdown-display.work {
    color: var(--accent-primary);
    border-left: 3px solid var(--accent-primary);
}

.countdown-display.break {
    color: #9ece6a;
    border-left: 3px solid #9ece6a;
}

.countdown-display.prompt {
    color: #f7c5a0;
    border-left: 3px solid #f7c5a0;
    animation: pulse 1s infinite;
}

@keyframes pulse {
    50% {
        opacity: 0.6;
    }
}


.global-status {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border-radius: 10px;
    font-weight: bold;
    font-family: monospace;
    font-size: 1.1rem;
    height: 44px; /* Matches buttons */
}

.global-status .icon { font-size: 18px; }
.global-status .sub-text { font-size: 0.8rem; opacity: 0.7; margin-left: 8px; font-weight: normal; }

.global-status.idle { color: var(--text-secondary); background: rgba(255, 255, 255, 0.05); }
.global-status.grace { color: #f2cb6c; background: rgba(242, 203, 108, 0.1); border-left: 3px solid #f2cb6c; }
.global-status.slack { color: #f7768e; background: rgba(247, 118, 142, 0.1); border-left: 3px solid #f7768e; animation: pulse 2s infinite; }
.global-status.break { color: #9ece6a; background: rgba(158, 206, 106, 0.1); border-left: 3px solid #9ece6a; }

.ctrl-btn.active {
    background: rgba(255, 255, 255, 0.15);
    border-color: var(--text-primary);
}

.task-mini-control {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-right: 15px;
    border-right: 1px solid var(--border-color);
}

.pomodoro-controls {
    display: flex;
    align-items: center;
    gap: 10px; /* Space between Task Info and Slack Status */
    flex-grow: 1;
}

.global-status {
    /* Make it a bit more compact so it fits beside the task */
    min-width: 80px;
}

</style>