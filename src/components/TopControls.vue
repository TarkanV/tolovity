<script setup lang="ts">
import { computed } from 'vue';
import { useTaskStore } from '../stores/taskStore';
import { useSettingsStore } from '../stores/settingsStore';
import { emit } from '@tauri-apps/api/event';
import { getAllWindows } from '@tauri-apps/api/window';// Import the specific window object
import { useCoachStore } from '../stores/coachStore';

const taskStore = useTaskStore();
const settingsStore = useSettingsStore();




// --- TEST FUNCTION ---





const coach = useCoachStore();

async function handleTestCoach() {
    await coach.summon(
        "Get back to work, fresh meat!", 
        [
            { label: "Okay...", action: "confirm", color: "#b5d8b6" },
            { label: "No!", action: "reject", color: "#f26c6c" }
        ],
        "jekky-coach" // Testing a specific emote from our library
    );
}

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
</script>

<!-- Inside src/components/TopControls.vue -->
<template>
    <div class="top-controls-bar">

        <div class="pomodoro-controls">
            <template v-if="activePomodoroInfo">

                <!-- TASK NAME -->
                <div class="focused-task-title" :title="activePomodoroInfo.template.title">
                    {{ activePomodoroInfo.template.title }}
                </div>

                <!-- COUNTDOWN -->
                <div class="countdown-display" :class="activePomodoroInfo.instance.pomodoroPhase">
                    <span class="phase-label">{{ activePomodoroInfo.instance.pomodoroPhase?.charAt(0).toUpperCase()
                        }}</span>
                    <span class="time" v-if="activePomodoroInfo.instance.pomodoroPhase === 'work'">
                        {{ formatSessionTime(activePomodoroInfo.instance.sessionRemaining || 0,
                            activePomodoroInfo.template.workSessionDuration) }}
                    </span>
                    <span class="time" v-else-if="activePomodoroInfo.instance.pomodoroPhase === 'prompt'">WAITING</span>
                    <span class="time" v-else>ON BREAK</span>
                </div>

                <!-- PLAY/PAUSE BUTTON -->
                <button class="ctrl-btn round" @click="taskStore.toggleTimer(activePomodoroInfo.instance.id)"
                    :title="isRunningPomodoro ? 'Pause Task' : 'Resume Task'">
                    <span class="material-icons" :style="{ color: isRunningPomodoro ? 'var(--accent-primary)' : '' }">
                        {{ isRunningPomodoro ? 'pause' : 'play_arrow' }}
                    </span>
                </button>
                <button class="ctrl-btn round" @click="taskStore.resetPomodoro()">
                    <span class="material-icons" :style="{ color: isRunningPomodoro ? 'var(--accent-primary)' : '' }">
                        replay
                    </span> 
                </button>

                <!-- FORCE BREAK BUTTON -->
                <button class="ctrl-btn round" :disabled="!isRunningPomodoro" @click="handleStartBreak"
                    title="Force Start Break Now">
                    <span class="material-icons">coffee</span>
                </button>
            </template>

            <div v-else class="no-pomodoro-placeholder">
                <span class="material-icons" style="font-size: 20px; opacity: 0.3;">timer_off</span>
                <span style="margin-left: 8px; font-size: 0.85rem; opacity: 0.5;">No active session</span>
            </div>
        </div>

        <div class="global-actions">

             <button 
                class="ctrl-btn round" 
                @click="handleTestCoach" 
                title="Test Coach Window"
            >
                <span class="material-icons" style="color: #f7c5a0;">bug_report</span>
            </button>
            <!-- Icon Only: Stop All -->
            <button class="ctrl-btn round danger" @click="taskStore.stopAllTasks()"
                :disabled="taskStore.activeInstanceIds.length === 0" title="Stop All Running Tasks">
                <span class="material-icons">stop</span>
            </button>

            <!-- Icon Only: Slack Monitor -->
            <button class="ctrl-btn round slack-toggle" :class="{ active: settingsStore.isSlackMonitorActive }"
                @click="settingsStore.toggleSlackMonitor()"
                :title="settingsStore.isSlackMonitorActive ? 'Disable Slack Monitor' : 'Enable Slack Monitor'">
                <span class="material-icons">
                    {{ settingsStore.isSlackMonitorActive ? 'visibility' : 'visibility_off' }}
                </span>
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
</style>