<script setup lang="ts">
import type { TaskTemplate } from '../stores/taskStore';
import TimeInputField from './TimeInputField.vue';

import { watch } from 'vue';
import { useSettingsStore } from '../stores/settingsStore';

const settingsStore = useSettingsStore();



// We receive the formData object from the parent. 
// Because it's an object, changing values here automatically updates it in the parent.
const props = defineProps<{
    formData: Partial<TaskTemplate>;
}>();


// Watch for changes in the formData to auto-fill the co-dependent Pomodoro fields
watch(() => props.formData.workSessionDuration, (newVal) => {
    // If Work Session is set to > 0, and Break is currently 0
    if (newVal && newVal > 0 && !props.formData.breakDuration) {
        props.formData.breakDuration = settingsStore.getDefaultBreakSeconds();
    }
});

watch(() => props.formData.breakDuration, (newVal) => {
    // If Break is set to > 0, and Work Session is currently 0
    if (newVal && newVal > 0 && !props.formData.workSessionDuration) {
        props.formData.workSessionDuration = settingsStore.getDefaultWorkSeconds();
    }
});

const weekDays = [
    { label: 'Sun', value: 0 }, { label: 'Mon', value: 1 }, { label: 'Tue', value: 2 },
    { label: 'Wed', value: 3 }, { label: 'Thu', value: 4 }, { label: 'Fri', value: 5 }, { label: 'Sat', value: 6 }
];

/**
 * Toggles a specific day of the week in the recurrenceDays array.
 */
function toggleDay(dayNumber: number) {
    const days = props.formData.recurrenceDays || [];
    if (days.includes(dayNumber)) {
        props.formData.recurrenceDays = days.filter(d => d !== dayNumber);
    } else {
        props.formData.recurrenceDays = [...days, dayNumber].sort();
    }
}
</script>

<template>
    <div class="form-fields-container">
        <!-- Replace the old v-model lines with these "Safe" bindings -->


         <div class="form-row">
            <TimeInputField :model-value="formData.estimatedTime ?? 0"
                @update:model-value="formData.estimatedTime = $event" label="Estimate" />
        </div>
        
        <div class="form-group">
            <label>Timer Type</label>
            <select v-model="formData.timerType">
                <option value="stopwatch">Stopwatch (Counts Up)</option>
                <option value="pomodoro">Pomodoro (Work & Break Sessions)</option>
            </select>
        </div>
       
        <div class="form-row" v-if="formData.timerType === 'pomodoro'">
            <TimeInputField :model-value="formData.workSessionDuration ?? 0"
                @update:model-value="formData.workSessionDuration = $event" label="Work Session" />
            <TimeInputField :model-value="formData.breakDuration ?? 0"
                @update:model-value="formData.breakDuration = $event" label="Break" />
        </div>

        <div class="form-group">
            <label>Schedule / Recurrence</label>
            <select v-model="formData.recurrenceType">
                <option value="ghost">Ghost / Backlog (Floating)</option>
                <option value="none">One Time (On Specific Date)</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="every_x_days">Every X Days</option>
            </select>
        </div>

        <div class="form-group"
            v-if="formData.recurrenceType === 'every_x_days' || formData.recurrenceType === 'weekly'">
            <label>Repeat Interval (e.g., Every 2 weeks)</label>
            <input v-model.number="formData.recurrenceInterval" type="number" min="1" />
        </div>

        <div class="form-group" v-if="formData.recurrenceType === 'weekly'">
            <label>Days of the Week</label>
            <div class="day-toggles">
                <button v-for="day in weekDays" :key="day.value" type="button" class="day-btn"
                    :class="{ active: formData.recurrenceDays?.includes(day.value) }" @click="toggleDay(day.value)">
                    {{ day.label }}
                </button>
            </div>
        </div>

        <div class="form-group" v-if="formData.recurrenceType !== 'ghost'">
            <label>Date (Specific date or Start of recurrence)</label>
            <input v-model="formData.scheduledDate" type="date" />
        </div>

        <div class="form-group" v-if="formData.recurrenceType === 'ghost'">
            <label>Pin to Day View? (Show Coach this task today)</label>
            <button type="button" class="pin-toggle-btn" :class="{ active: formData.isPinned }"
                @click="formData.isPinned = !formData.isPinned">
                <span class="material-icons">{{ formData.isPinned ? 'push_pin' : 'blur_on' }}</span>
                {{ formData.isPinned ? 'Pinned' : 'Unpinned' }}
            </button>
        </div>
    </div>
</template>

<style scoped>
/* These are the exact styles extracted from the old Modal */
.form-fields-container {
    display: flex;
    flex-direction: column;
    gap: 15px;
}

.form-group {
    display: flex;
    flex-direction: column;
}

.form-row {
    display: flex;
    flex-wrap: wrap;
    gap: 15px;
}

.form-row .form-group {
    flex: 1 1 30%;
    min-width: 120px;
}

label {
    font-size: 0.85em;
    color: var(--text-secondary);
    margin-bottom: 5px;
}

input,
select {
    padding: 10px;
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    border-radius: 6px;
}

.day-toggles {
    display: flex;
    gap: 5px;
}

.day-btn {
    padding: 8px;
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-secondary);
    border-radius: 4px;
    cursor: pointer;
}

.day-btn.active {
    background: var(--accent-primary);
    color: #000;
    border-color: var(--accent-primary);
}

.pin-toggle-btn {
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-secondary);
    padding: 10px 14px;
    border-radius: 6px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    font-size: 0.95rem;
    transition: all 0.2s ease;
}

.pin-toggle-btn.active {
    background: var(--accent-primary);
    color: #000;
    border-color: var(--accent-primary);
    font-weight: bold;
}

.pin-toggle-btn .material-icons {
    font-size: 20px;
}
</style>