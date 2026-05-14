<script setup lang="ts">
import { computed } from 'vue';
import { useTaskStore } from '../stores/taskStore';

const taskStore = useTaskStore();

// Look for the active Pomodoro task
const activePomodoroInfo = computed(() => {
    for (const id of taskStore.activeInstanceIds) {
        const inst = taskStore.instances[id];
        const temp = taskStore.templates[inst?.templateId];
        if (temp && temp.workSessionDuration > 0) {
            return { instance: inst, template: temp };
        }
    }
    return null;
});

// The modal is ONLY open if we are in Prompt or Break phase
const isOpen = computed(() => {
    const phase = activePomodoroInfo.value?.instance.pomodoroPhase;
    return phase === 'prompt' || phase === 'break';
});

// Format the break timer
function formatBreakTime(remaining: number): string {
    const s = Math.max(0, remaining);
    const m = Math.floor(s / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${m}:${sec}`;
}

// --- ACTIONS ---

function handleStartBreak() {
    if (activePomodoroInfo.value) {
        taskStore.forceStartBreak(activePomodoroInfo.value.instance.id);
    }
}

function handleSkipBreak() {
    if (activePomodoroInfo.value) {
        taskStore.startWorkSession(activePomodoroInfo.value.instance.id);
    }
}

function handleStopTask() {
    if (activePomodoroInfo.value) {
        taskStore.stopPomodoro(activePomodoroInfo.value.instance.id); // Uses new reset action
    }
}
</script>

<template>
    <div v-if="isOpen && activePomodoroInfo" class="pomodoro-overlay">
        <div class="pomodoro-modal">

            <!-- HEADER -->
            <div class="modal-header">
                <span class="task-name">{{ activePomodoroInfo.template.title }}</span>
            </div>

            <!-- CONTENT STATE 1: THE PROMPT -->
            <div v-if="activePomodoroInfo.instance.pomodoroPhase === 'prompt'" class="modal-body">
                <h2>Work Session Complete!</h2>
                <p>Great job. It's time to take a break.</p>

                <div class="action-grid prompt-actions">
                    <button class="btn-primary" @click="handleStartBreak">
                        <span class="material-icons">coffee</span> Yes, Start Break
                    </button>
                    <button class="btn-secondary" @click="handleSkipBreak">
                        <span class="material-icons">skip_next</span> Skip Break
                    </button>
                    <button class="btn-danger" @click="handleStopTask">
                        <span class="material-icons">stop</span> Stop Task
                    </button>
                </div>
            </div>

            <!-- CONTENT STATE 2: THE BREAK -->
            <div v-if="activePomodoroInfo.instance.pomodoroPhase === 'break'" class="modal-body">
                <h2>Break Time</h2>

                <div class="break-timer">
                    {{ formatBreakTime(activePomodoroInfo.instance.sessionRemaining || 0) }}
                </div>

                <div class="action-grid break-actions">
                    <button class="btn-secondary" @click="handleSkipBreak">
                        <span class="material-icons">skip_next</span> Skip Break
                    </button>
                    <button class="btn-danger" @click="handleStopTask">
                        <span class="material-icons">stop</span> Stop Task
                    </button>
                </div>
            </div>

        </div>
    </div>
</template>

<style scoped>
.pomodoro-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.85);
    /* Very dark to force focus */
    z-index: 2000;
    /* Above everything */
    display: flex;
    justify-content: center;
    align-items: center;
}

.pomodoro-modal {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-top: 4px solid var(--accent-primary);
    border-radius: 12px;
    width: 400px;
    max-width: 90vw;
    text-align: center;
    box-shadow: 0 15px 35px rgba(0, 0, 0, 0.5);
    overflow: hidden;
}

.modal-header {
    background: var(--bg-primary);
    padding: 10px;
    font-size: 0.85rem;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 1px;
}

.modal-body {
    padding: 30px;
}

.modal-body h2 {
    margin: 0 0 10px 0;
    color: var(--text-primary);
}

.modal-body p {
    margin: 0 0 25px 0;
    color: var(--text-secondary);
}

.break-timer {
    font-family: monospace;
    font-size: 4rem;
    font-weight: bold;
    color: #9ece6a;
    /* Green for rest */
    margin: 20px 0 30px 0;
    text-shadow: 0 0 20px rgba(158, 206, 106, 0.2);
}

.action-grid {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.action-grid button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 12px;
    border-radius: 8px;
    font-weight: bold;
    font-size: 1rem;
    cursor: pointer;
    border: none;
    transition: all 0.2s;
}

.btn-primary {
    background: var(--accent-primary);
    color: #000;
}

.btn-primary:hover {
    opacity: 0.9;
    transform: translateY(-1px);
}

.btn-secondary {
    background: var(--bg-primary);
    color: var(--text-primary);
    border: 1px solid var(--border-color);
}

.btn-secondary:hover {
    background: rgba(255, 255, 255, 0.05);
}

.btn-danger {
    background: transparent;
    color: #f7768e;
    border: 1px solid rgba(247, 118, 142, 0.3);
}

.btn-danger:hover {
    background: rgba(247, 118, 142, 0.1);
}
</style>