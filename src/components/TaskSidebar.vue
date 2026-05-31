<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from 'vue';
import { useTaskStore, type TaskTemplate } from '../stores/taskStore';
import TaskFormFields from './TaskFormFields.vue';
import { useUiStore } from '../stores/uiStore';

import TimeInputField from './TimeInputField.vue';

const props = defineProps<{
    isOpen: boolean;
    templateId: string | null;
    instanceId?: string | null; // Passed from Day View so we can edit Time Spent
}>();

const emit = defineEmits(['close']);
const taskStore = useTaskStore();
const ui = useUiStore();
// --- STATE ---
const formData = ref<Partial<TaskTemplate>>({});
const instanceTimeSpent = ref(0); // Tracks the actual instance time


// --- LIFECYCLE & SYNC ---
watch(() => props.isOpen, (newVal) => {
    if (newVal && props.templateId) {
        // 1. Sync Template
        const original = taskStore.templates[props.templateId];
        if (original) {
            // 1. Clone the original template
            const clone = JSON.parse(JSON.stringify(original));

            // 2. IMPORTANT: Ensure these are numbers. 
            // We REMOVE the "/ 60" math because TimeInputField handles that now!
            clone.estimatedTime = clone.estimatedTime || 0;
            clone.workSessionDuration = clone.workSessionDuration || 0;
            clone.breakDuration = clone.breakDuration || 0;

            formData.value = clone;
        }
        // 2. Sync Instance (If editing from Day View)
        if (props.instanceId && taskStore.instances[props.instanceId]) {
            instanceTimeSpent.value = taskStore.instances[props.instanceId].timeSpent;
            //spentInputStr.value = secondsToShortString(instanceTimeSpent.value);
        } else {
            instanceTimeSpent.value = 0;
            //spentInputStr.value = "";
        }
    }
});

// Global Keyboard Shortcuts (Esc = Close, Enter = Save)
function handleGlobalKeydown(e: KeyboardEvent) {
    if (!props.isOpen) return;
    // Esc always closes
    if (e.key === 'Escape') {
        emit('close');
        return;
    }
    // Handle the Global Save (Enter)
    if (e.key === 'Enter') {
        const active = document.activeElement as HTMLElement;
        
        // If the user is currently typing in an INPUT or SELECT,
        if (active.tagName === 'INPUT' || active.tagName === 'SELECT') {
            return; 
        }
        // If the user is NOT in an input, they are ready to save the whole task.
        handleSave();
    }
}
onMounted(() => document.addEventListener('keydown', handleGlobalKeydown));
onUnmounted(() => document.removeEventListener('keydown', handleGlobalKeydown));

// --- TIME HANDLING ---



// --- SAVE LOGIC ---
async function handleSave() {
    if (!props.templateId) return;

    if (formData.value.recurrenceType === 'ghost') formData.value.scheduledDate = null;

    const today = taskStore.currentLogicalDate;
    const newDate = formData.value.scheduledDate;
    let mode: 'merge' | 'overwrite-last' | 'overwrite-all' = 'merge';
    
    if (newDate && newDate < today) {
        // DRY/Optimized: Use the index instead of filtering the whole global list
        const historyCount = (taskStore.instancesByTemplate[props.templateId] || []).length;

        if (historyCount > 0) {
            const choice = await ui.showDialog({
                title: 'Past Schedule Conflict',
                message: 'This task has history. Since you are setting a start date in the past, how should we handle existing instances?',
                isDanger: true,
                buttons: [
                     { label: 'Cancel', value: 'cancel', className: 'btn-secondary', isCancel: true },
                    { label: 'Keep History', value: 'merge', className: 'btn-primary' },
                    { label: 'Replace Last', value: 'overwrite-last', className: 'btn-primary', isDefault: true },
                    { label: 'Wipe All', value: 'overwrite-all', className: 'btn-danger' }
                ]
            });
            if (choice === 'cancel') return;
            mode = choice;
        }
    }

    taskStore.updateTemplate(props.templateId, formData.value, mode);

    if (props.instanceId) {
        taskStore.updateInstanceTime(props.instanceId, instanceTimeSpent.value);
    }

    emit('close');
}
</script>

<template>
    <div>
        <!-- Overlay -->
        <div v-if="isOpen" class="sidebar-overlay" @click.self="emit('close')"></div>

        <!-- Sliding Sidebar -->
        <div class="sidebar-panel" :class="{ 'is-open': isOpen }">
            <div class="sidebar-header">
                <h2>Edit Task</h2>
                <button class="close-btn" @click="emit('close')"><span class="material-icons">close</span></button>
            </div>
            <div class="sidebar-content">
                <div class="form-group title-group">
                    <label>Title</label>
                    <input v-model="formData.title" type="text" class="title-input" />
                </div>

                <!-- The Quick Time Inputs -->
                <div class="time-inputs-row">
                    <!-- Time Spent (Only visible if editing from Day View) -->
                    <div style="flex: 1;" v-if="instanceId">
                        <TimeInputField v-model="instanceTimeSpent" label="Time Spent (Actual)" />
                    </div>
                    <!-- Notice: We removed "Estimate" from here because it's now back inside TaskFormFields where it belongs! -->
                </div>

                <hr class="divider" v-if="instanceId" />

                <!-- Existing Recurrence & Schedule Logic (Which now includes Estimate, Work, and Break!) -->
                <TaskFormFields :formData="formData" />
            </div>

            <div class="sidebar-footer">
                <button class="btn-cancel" @click="emit('close')">Cancel (Esc)</button>
                <button class="btn-save" @click="handleSave">Save (Enter)</button>
            </div>
        </div>

      
    </div>
</template>

<style scoped>
.sidebar-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    z-index: 999;
}

.sidebar-panel {
    position: fixed;
    top: 0;
    right: 0;
    bottom: 0;
    width: 550px;
    max-width: 90vw;
    background: var(--bg-secondary);
    border-left: 1px solid var(--border-color);
    box-shadow: -5px 0 25px rgba(0, 0, 0, 0.5);
    z-index: 1000;
    display: flex;
    flex-direction: column;
    transform: translateX(100%);
    transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.sidebar-panel.is-open {
    transform: translateX(0);
}

.sidebar-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 20px 24px;
    border-bottom: 1px solid var(--border-color);
}

.sidebar-header h2 {
    margin: 0;
    font-size: 1.2rem;
}

.close-btn {
    background: transparent;
    border: none;
    color: var(--text-secondary);
    cursor: pointer;
}

.close-btn:hover {
    color: var(--text-primary);
}

.sidebar-content {
    padding: 24px;
    overflow-y: auto;
    flex-grow: 1;
    display: flex;
    flex-direction: column;
    gap: 20px;
}

.form-group {
    display: flex;
    flex-direction: column;
}

label {
    font-size: 0.85rem;
    color: var(--text-secondary);
    margin-bottom: 6px;
}

input {
    padding: 10px;
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    color: var(--text-primary);
    border-radius: 6px;
    outline: none;
}

input:focus {
    border-color: var(--accent-primary);
}

.time-inputs-row {
    display: flex;
    gap: 16px;
}

.time-field {
    flex: 1;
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

.divider {
    border: none;
    border-top: 1px solid var(--border-color);
    margin: 10px 0;
}

.sidebar-footer {
    padding: 20px 24px;
    border-top: 1px solid var(--border-color);
    display: flex;
    justify-content: flex-end;
    gap: 12px;
    background: var(--bg-secondary);
}

.btn-cancel {
    background: transparent;
    color: var(--text-secondary);
    border: none;
    padding: 10px 16px;
    cursor: pointer;
    border-radius: 6px;
}

.btn-cancel:hover {
    background: rgba(255, 255, 255, 0.05);
    color: var(--text-primary);
}

.btn-save {
    background: var(--accent-primary);
    color: #000;
    border: none;
    padding: 10px 20px;
    cursor: pointer;
    border-radius: 6px;
    font-weight: bold;
}
</style>