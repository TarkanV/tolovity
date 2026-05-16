<script setup lang="ts">
import { computed } from 'vue';
import { useTaskStore } from '../stores/taskStore';
import { useUiStore } from '../stores/uiStore';
import { formatFriendlyDate } from '../utils/timeUtils';

// 1. DEFINE PROPS: What data does this component receive?
const props = defineProps<{
    instanceId?: string; // Passed if it's an active/overdue task
    templateId?: string; // Passed if it's a Ghost task
}>();


const emit = defineEmits(['edit', 'schedule']);

const taskStore = useTaskStore();
const ui = useUiStore();

const todayDate = taskStore.currentLogicalDate;

// 2. SMART COMPUTEDS: Figure out what we are looking at

// The Ghost definition: It is unscheduled and has no fixed date
const isGhost = computed(() => template.value?.recurrenceType === 'ghost');

const nextOccurrence = computed(() => {
    if (!template.value || isGhost.value) return null;
    return taskStore.getNextOccurrence(template.value);
});

/*
const instance = computed(() => {
    if (props.instanceId) return taskStore.instances[props.instanceId];
    return null;
});
*/

const template = computed(() => {
    if (props.templateId) return taskStore.templates[props.templateId];
    if (props.instanceId) return taskStore.templates[taskStore.instances[props.instanceId]?.templateId];
    return null;
});


// The Smart Instance Finder
const displayInstance = computed(() => {
    // 1. If we are in the Day View, use the exact instance passed to us
    if (props.instanceId) return taskStore.instances[props.instanceId];

    // 2. If we are in the Planner View, check if this template spawned an instance for TODAY
    if (template.value) {
        const todayInstanceId = `${template.value.id}_${todayDate}`;
        return taskStore.instances[todayInstanceId] || null;
    }
    return null;
});


// 3. UI HELPERS

// Check if it's running based on our display instance
const isRunning = computed(() => {
    if (!displayInstance.value) return false;
    return taskStore.activeInstanceIds.includes(displayInstance.value.id);
});

// Logic: Can we interact with the timer/completion right now?
const canInteract = computed(() => {
    return !!displayInstance.value || isGhost.value;
});

function formatTime(seconds: number): string {
    if (!seconds) return "00:00:00";
    const hours = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const mins = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const secs = (seconds % 60).toString().padStart(2, '0');
    return `${hours}:${mins}:${secs}`;
}

// 4. ACTIONS

async function handleDelete() {
    if (!template.value) return;

    // Call the custom dialog and wait for the result
    const confirmed = await ui.confirm({
        title: 'Delete Task?',
        message: `Are you sure you want to delete "${template.value.title}"? This cannot be undone.`,
        confirmText: 'Delete',
        isDanger: true
    });

    if (confirmed) {
        taskStore.deleteTemplate(template.value.id);
    }
}

function handlePlayClick() {
    if (isGhost.value && template.value) {
        // Materialize the ghost task!
        const newInstance = taskStore.materializeTask(template.value.id);
        if (newInstance)
            taskStore.toggleTimer(newInstance.id);
    } else if (displayInstance.value) {
        // Just toggle the existing instance
        taskStore.toggleTimer(displayInstance.value.id);
    }
}

function handleComplete() {
    if (isGhost.value && template.value) {
        // Materialize and immediately complete
        const newInstance = taskStore.materializeTask(template.value.id);
        if (newInstance)
            taskStore.setInstanceStatus(newInstance.id, 'completed');
    } else if (displayInstance.value) {
        taskStore.setInstanceStatus(displayInstance.value.id, 'completed');
    }
}

</script>

<template>
    <div class="task-item" :class="{ 'is-running': isRunning, 'is-ghost': isGhost }">

        <div class="task-info">
            <div style="display: flex; align-items: center; gap: 8px;">
                <span v-if="template?.timerType === 'pomodoro'" class="pomodoro-badge" title="Pomodoro Task">P</span>
                <span class="task-title">{{ template?.title }}</span>

                <span v-if="!props.instanceId && displayInstance" class="today-badge">Today</span>

                <!-- NEW: Next Occurrence Indicator (Only visible if it's not a ghost, and not happening today) -->
                 <span v-if="nextOccurrence" class="next-date-badge">
                    <span class="material-icons" style="font-size: 14px; margin-right: 4px;">event</span>
                    <!-- WHAT CHANGED: Human friendly format -->
                    Next > {{ formatFriendlyDate(nextOccurrence) }}
                </span>
            </div>

            <!-- Show timer if it's a Ghost OR if an instance exists for today -->
            <div class="task-time" v-if="displayInstance || isGhost">
                <span v-if="displayInstance">{{ formatTime(displayInstance.timeSpent) }}</span>
                <span v-else>00:00:00</span>
                <span class="estimate-label" v-if="template?.estimatedTime"> / {{ formatTime(template.estimatedTime)
                    }}</span>
            </div>
            <div class="estimate-label" v-else-if="template?.estimatedTime">
                Est: {{ formatTime(template.estimatedTime) }}
            </div>
        </div>

        <div class="task-controls">
            <!-- Only show Play/Complete if it's a Ghost or belongs to Today -->
            <template v-if="canInteract">
                <button class="icon-btn" @click="handlePlayClick" title="Play/Pause">
                    <span class="material-icons" :style="{ color: isRunning ? 'var(--accent-primary)' : '' }">
                        {{ isRunning ? 'pause' : 'play_arrow' }}
                    </span>
                </button>

                <button class="icon-btn success-btn" @click="handleComplete" title="Mark Completed">
                    <span class="material-icons">check</span>
                </button>
            </template>

            <!--  Unpin Button (Only for Ghosts) -->
            <button v-if="isGhost" class="icon-btn danger-btn" @click="taskStore.togglePin(template!.id)"
                title="Unpin from Day View">
                <span class="material-icons">push_pin</span>
            </button>


            <!-- Edit Button -->
            <button class="icon-btn"
                @click="emit('edit', { templateId: template?.id, instanceId: displayInstance?.id })">
                <span class="material-icons">edit</span>
            </button>

            <!-- Schedule Manually -->
             <button v-if="!props.instanceId" class="icon-btn" @click="emit('schedule', template!.id)" title="Schedule Manually">
                <span class="material-icons">event_available</span>
            </button>

            <!-- Delete Button -->
            <button class="icon-btn delete-btn" @click="handleDelete">
                <span class="material-icons">delete</span>
            </button>
            

        </div>

    </div>
</template>

<style scoped>
.task-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 12px 16px;
    background-color: var(--bg-secondary);
    border-radius: 8px;
    margin-bottom: 10px;
    border: 1px solid var(--border-color);
    /* Subtle border, no white glow */
    transition: border-color 0.2s;
}

.task-item.is-running {
    border-color: var(--accent-primary);
}

.task-item.is-ghost {
    border-style: dashed;
    opacity: 0.7;
}

.task-info {
    display: flex;
    flex-direction: column;
}

.task-title {
    font-weight: 600;
    font-size: 1.05rem;
}

.task-controls {
    display: flex;
    align-items: center;
    gap: 8px;
}

.task-time {
    font-family: monospace;
    font-size: 1.1rem;
    font-weight: bold;
    margin-right: 12px;
    color: var(--text-primary);
}

.estimate-label {
    color: var(--text-secondary);
    font-size: 0.9rem;
    font-weight: normal;
}

/* Consolidated Button Style: No backgrounds, no borders */
.icon-button,
.icon-btn {
    background: transparent !important;
    border: none !important;
    outline: none !important;
    color: var(--text-secondary);
    cursor: pointer;
    padding: 6px;
    display: flex;
    align-items: center;
    transition: color 0.2s, background-color 0.2s;
    border-radius: 6px;
}

.icon-button:hover,
.icon-btn:hover {
    color: var(--text-primary);
    background-color: rgba(255, 255, 255, 0.08) !important;
}

.icon-button.success:hover {
    color: #9ece6a !important;
}

.delete-btn:hover {
    color: #f7768e !important;
}

/* Specifically color the Play icon so it stands out */
.material-icons {
    font-size: 24px;
}

.task-controls .material-icons:first-child {
    color: var(--accent-primary);
}

.pomodoro-badge {
  background: var(--accent-primary);
  color: #000;
  font-size: 0.65rem;
  font-weight: 900;
  width: 18px;
  height: 18px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
}

.today-badge {
    background: var(--accent-primary);
    color: #000;
    font-size: 0.65rem;
    font-weight: bold;
    padding: 2px 6px;
    border-radius: 4px;
    text-transform: uppercase;
}

.next-date-badge {
    display: flex;
    align-items: center;
    background: rgba(255, 255, 255, 0.1);
    color: var(--text-secondary);
    font-size: 0.75rem;
    padding: 2px 8px;
    border-radius: 12px;
    font-family: monospace;
}
</style>