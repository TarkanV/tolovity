<script setup lang="ts">
import { ref } from 'vue';
import { useTaskStore } from '../stores/taskStore';

const props = defineProps<{
    isOpen: boolean;
    templateId: string | null;
}>();

const emit = defineEmits(['close']);
const taskStore = useTaskStore();

const date = ref(taskStore.currentLogicalDate);
const autocomplete = ref(false);
console.log("New Instance");

function handleConfirm() {
    if (props.templateId && date.value) {
        taskStore.scheduleManualInstance(props.templateId, date.value, taskStore.lastManualAutocomplete);
        emit('close');
    }
}
</script>



<!-- IN: src/components/ScheduleModal.vue -->

<template>
    <div v-if="isOpen" class="modal-overlay" @click.self="emit('close')">
        <!-- WHAT CHANGED: Added modal-content wrapper and structure matching PomodoroModal -->
        <div class="schedule-modal">
            <div class="modal-header">
                <h3>Schedule Task</h3>
            </div>
            
            <div class="modal-body">
                <div class="form-group">
                    <label>Target Date</label>
                    <input type="date" v-model="date" class="control-input" />
                </div>

                <div class="form-group checkbox-row">
                    <label class="custom-checkbox">
                        <input type="checkbox" v-model="taskStore.lastManualAutocomplete" />
                        <span class="checkmark"></span>
                        Mark as Completed
                    </label>
                </div>
            </div>

            <div class="modal-footer">
                <button class="btn-secondary" @click="emit('close')">Cancel</button>
                <button class="btn-primary" @click="handleConfirm">Schedule</button>
            </div>
        </div>
    </div>
</template>

<style scoped>
.modal-overlay {
    position: fixed;
    top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0, 0, 0, 0.85);
    display: flex;
    justify-content: center;
    align-items: center;
    z-index: 3000;
}

.schedule-modal {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-top: 4px solid var(--accent-primary); /* MATCH: Design accent */
    border-radius: 12px;
    width: 380px;
    max-width: 90vw;
    box-shadow: 0 15px 35px rgba(0, 0, 0, 0.5);
    overflow: hidden;
}

.modal-header {
    background: var(--bg-primary);
    padding: 16px;
    text-align: center;
    border-bottom: 1px solid var(--border-color);
}

.modal-header h3 {
    margin: 0;
    font-size: 1.1rem;
    color: var(--text-primary);
}

.modal-body {
    padding: 24px;
    display: flex;
    flex-direction: column;
    gap: 20px;
}

/* FORM STYLING: Matching TaskFormFields.vue */
.form-group {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

label {
    font-size: 0.85rem;
    color: var(--text-secondary);
}

.control-input {
    width: 100%;
    padding: 10px;
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    border-radius: 6px;
    outline: none;
}

.control-input:focus {
    border-color: var(--accent-primary);
}

/* CHECKBOX STYLING: Matching Sidebar */
.checkbox-row {
    flex-direction: row;
    align-items: center;
}

.custom-checkbox {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    font-size: 0.9rem;
    color: var(--text-primary);
}

/* BUTTONS: Exact copy of GlobalDialog.vue logic */
.modal-footer {
    padding: 16px 24px;
    background: rgba(0, 0, 0, 0.1);
    display: flex;
    justify-content: flex-end;
    gap: 12px;
}

button {
    padding: 10px 20px;
    border-radius: 8px;
    cursor: pointer;
    font-weight: 600;
    border: none;
    font-family: inherit;
    transition: all 0.2s;
}

.btn-secondary {
    background: transparent;
    color: var(--text-primary);
}

.btn-secondary:hover {
    background: rgba(255, 255, 255, 0.05);
}

.btn-primary {
    background: var(--accent-primary);
    color: #000;
}

.btn-primary:hover {
    opacity: 0.9;
    transform: translateY(-1px);
}
</style>