<script setup lang="ts">
import { ref, watch } from 'vue';
import { parseTimeString, unitToShortString } from '../utils/timeUtils';
import TimePickerModal from './TimePickerModal.vue';

const props = defineProps<{
    modelValue: number;
    label: string;
    // --- WHAT CHANGED: Added unit and constraint props ---
    unit?: 'seconds' | 'minutes' | 'days'; 
    min?: number;
    max?: number;
}>();

const emit = defineEmits(['update:modelValue']);

const displayString = ref("");


const isModalOpen = ref(false);

// Keep string in sync if the parent changes the value externally
watch(() => props.modelValue, (newVal) => {
    displayString.value = unitToShortString(newVal || 0, props.unit || 'seconds');
}, { immediate: true });

// When user finishes typing in the text box
function handleBlur() {
    // Parse using the specific unit scale (e.g., typing "30s" in minutes mode results in 0.5)
    let value = parseTimeString(displayString.value, props.unit || 'seconds');

    // Apply constraints in the scaled unit
    if (props.min !== undefined && value < props.min) value = props.min;
    if (props.max !== undefined && props.max > 0 && value > props.max) value = props.max;

    displayString.value = unitToShortString(value, props.unit || 'seconds');
    emit('update:modelValue', value);
}

// When user saves from the advanced modal
function handleModalSave(seconds: number) {
    emit('update:modelValue', seconds);
}
</script>

<template>
    <div class="form-group time-field">
        <label>{{ label }}</label>
        <div class="input-with-icon">
            <input 
  v-model="displayString" 
  @blur="handleBlur" 
  @keyup.enter.stop="(e) => { 
    handleBlur(); 
    (e.target as HTMLInputElement).blur(); 
  }"
  :placeholder="'e.g. 1h 30m'" 
/>
            <!-- The Clock Button -->
            <button type="button" class="clock-btn" @click="isModalOpen = true" title="Advanced Picker" tabindex="-1">
                <span class="material-icons">schedule</span>
            </button>
        </div>

        <TimePickerModal :is-open="isModalOpen" :initial-seconds="modelValue" :title="'Edit ' + label"
            @save="handleModalSave" @close="isModalOpen = false" />
    </div>
</template>

<style scoped>
.form-group {
    display: flex;
    flex-direction: column;
    width: 100%;
}

label {
    font-size: 0.85rem;
    color: var(--text-secondary);
    margin-bottom: 6px;
}

.input-with-icon {
    display: flex;
    align-items: center;
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    border-radius: 6px;
    padding-right: 6px;
    transition: border-color 0.2s;
}

.input-with-icon:focus-within {
    border-color: var(--accent-primary);
}

.input-with-icon input {
    border: none;
    flex: 1;
    background: transparent;
    padding: 10px;
    color: var(--text-primary);
    outline: none;
    width: 100%;
}

.clock-btn {
    background: transparent;
    border: none;
    color: var(--accent-primary);
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 4px;
    border-radius: 4px;
}

.clock-btn:hover {
    background: rgba(255, 255, 255, 0.1);
}
</style>